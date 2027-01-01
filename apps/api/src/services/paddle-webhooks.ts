import type { corge } from "@corgelabs/corge";
import type { EmailLocale } from "@ledgertray/emails";
import { formatPlanLabel, hasProAccess, type BillingTarget } from "@ledgertray/shared";
import { toPaymentCustomerId } from "@config/billing";
import { accountStore } from "./account-store";
import { recordAnalyticsEvent, type AnalyticsMetricKey } from "./analytics";
import { isLiveGcp } from "./demo-auth";
import { sendBillingStatusEmail, sendProActivatedEmail } from "./email-dispatcher";
import { invalidateBillingCache } from "./entitlements";
import { workspacePulse } from "./workspace-pulse";

const COL_BILLING_EVENTS = "lt_billing_webhook_events";
const inMemoryProcessedEvents = new Set<string>();

export const resetInMemoryPaddleEvents = (): void => {
  inMemoryProcessedEvents.clear();
};

const safeEventDocId = (raw: string): string =>
  raw.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 180) || `evt_${Date.now()}`;

const claimBillingEvent = async (
  ctx: typeof corge | undefined,
  eventId: string,
  eventType: string,
): Promise<boolean> => {
  const docId = safeEventDocId(eventId);
  if (isLiveGcp && ctx) {
    const db = ctx.db.firestore();
    const ref = db.collection(COL_BILLING_EVENTS).doc(docId);
    return db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (snap.exists) return false;
      tx.set(ref, { eventId, eventType, processedAt: new Date().toISOString() });
      return true;
    });
  }
  if (inMemoryProcessedEvents.has(docId)) return false;
  inMemoryProcessedEvents.add(docId);
  return true;
};

const asRecord = (val: unknown): Record<string, unknown> =>
  val && typeof val === "object" && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : {};

const resolveWorkspaceIdFromPaddleData = async (
  ctx: typeof corge | undefined,
  data: Record<string, unknown>,
): Promise<string | null> => {
  const customData = asRecord(data.custom_data);
  const directWsId =
    typeof customData.workspaceId === "string" && customData.workspaceId.trim()
      ? customData.workspaceId.trim()
      : undefined;
  if (directWsId) return directWsId;

  const rawUserId =
    typeof customData.userId === "string" && customData.userId.trim()
      ? customData.userId.trim()
      : undefined;
  const customerId =
    typeof data.customer_id === "string" && data.customer_id.trim()
      ? data.customer_id.trim()
      : undefined;

  if (rawUserId) {
    if (isLiveGcp && ctx) {
      try {
        const snap = await ctx.db
          .firestore()
          .collection("payment_customer")
          .doc(toPaymentCustomerId(rawUserId))
          .get();
        const storedWs = (snap.data() as { workspaceId?: string } | undefined)?.workspaceId;
        if (storedWs) return storedWs;
      } catch {
        // fallback below
      }
    }
    return rawUserId.startsWith("google_")
      ? `google:${rawUserId.slice("google_".length)}`
      : rawUserId;
  }

  if (customerId && isLiveGcp && ctx) {
    try {
      const snap = await ctx.db
        .firestore()
        .collection("payment_customer")
        .where("paddleCustomerId", "==", customerId)
        .limit(1)
        .get();
      const doc = snap.docs[0];
      if (doc) {
        const d = doc.data() as { workspaceId?: string; id?: string };
        if (d.workspaceId) return d.workspaceId;
        const id = d.id ?? doc.id;
        return id.startsWith("google_") ? `google:${id.slice("google_".length)}` : id;
      }
    } catch {
      // ignore lookup error
    }
  }

  return null;
};

const getPriceIdMap = (isDev: boolean) => ({
  lifetime:
    (isDev
      ? process.env.PADDLE_SANDBOX_PRICE_PRO_LIFETIME ?? process.env.PADDLE_SANDBOX_PRICE_SUPPORTER
      : process.env.PADDLE_PRICE_PRO_LIFETIME ?? process.env.PADDLE_PRICE_SUPPORTER)?.trim() ?? "",
  yearly:
    (isDev ? process.env.PADDLE_SANDBOX_PRICE_PRO_YEARLY : process.env.PADDLE_PRICE_PRO_YEARLY)?.trim() ?? "",
  monthly:
    (isDev ? process.env.PADDLE_SANDBOX_PRICE_PRO_MONTHLY : process.env.PADDLE_PRICE_PRO_MONTHLY)?.trim() ?? "",
});

const resolveTargetFromPaddleData = (
  data: Record<string, unknown>,
  isDev: boolean,
): BillingTarget | null => {
  const customData = asRecord(data.custom_data);
  if (customData.target === "pro_lifetime" || customData.productId === "pro_lifetime") {
    return "pro_lifetime";
  }
  if (customData.target === "pro_yearly" || customData.planId === "pro_yearly") {
    return "pro_yearly";
  }
  if (customData.target === "pro_monthly" || customData.planId === "pro_monthly") {
    return "pro_monthly";
  }

  const priceMap = getPriceIdMap(isDev);
  const items = Array.isArray(data.items) ? data.items : [];
  for (const item of items) {
    const rec = asRecord(item);
    const price = asRecord(rec.price);
    const priceId =
      typeof price.id === "string"
        ? price.id
        : typeof rec.price_id === "string"
          ? rec.price_id
          : "";
    if (!priceId) continue;
    if (priceMap.lifetime && priceId === priceMap.lifetime) return "pro_lifetime";
    if (priceMap.yearly && priceId === priceMap.yearly) return "pro_yearly";
    if (priceMap.monthly && priceId === priceMap.monthly) return "pro_monthly";
  }
  return null;
};

const extractDateOnly = (raw: unknown): string | undefined =>
  typeof raw === "string" && raw.trim() ? raw.slice(0, 10) : undefined;

const emitBillingPulse = (ctx: typeof corge | undefined, workspaceId: string): void => {
  invalidateBillingCache(workspaceId);
  if (ctx) {
    workspacePulse.emit(ctx, {
      workspaceId,
      eventType: "billing.updated",
      source: "billing",
    });
  }
};

export const processPaddleBusinessEvent = async (
  ctx: typeof corge | undefined,
  input: {
    eventId: string;
    eventType: string;
    data: Record<string, unknown>;
    isDev: boolean;
  },
): Promise<{ handled: boolean; deduplicated?: boolean; action?: string }> => {
  const { eventId, eventType, data, isDev } = input;

  // Resolve workspace before claiming eventId so transient/unmatched lookups do not permanently burn the event.
  const workspaceId = await resolveWorkspaceIdFromPaddleData(ctx, data);
  if (!workspaceId) {
    return { handled: false, action: "workspace_not_found" };
  }

  const claimed = await claimBillingEvent(ctx, eventId, eventType);
  if (!claimed) {
    return { handled: true, deduplicated: true };
  }

  await accountStore.hydrateWorkspace(workspaceId, ctx, { force: true });
  let profile = accountStore.getProfile(workspaceId);
  const customerId =
    typeof data.customer_id === "string" && data.customer_id.trim()
      ? data.customer_id.trim()
      : undefined;
  const emailPrefs = accountStore.getEmailPreferences(workspaceId);
  const canEmail = Boolean(profile.email && emailPrefs.productAlerts);
  const locale = (profile.locale || "en") as EmailLocale;

  if (eventType === "transaction.completed") {
    const target = resolveTargetFromPaddleData(data, isDev);
    if (!target) {
      if (customerId && customerId !== profile.paddleCustomerId) {
        accountStore.updateProfile(workspaceId, { paddleCustomerId: customerId });
        await accountStore.flush(workspaceId);
      }
      return { handled: false, action: "unrecognized_price" };
    }

    const isRecurringRenewal = data.origin === "subscription_recurring";
    const prevProLifetime = Boolean(profile.proLifetime);
    const prevHasPro = hasProAccess(profile.planId, prevProLifetime);
    const isLifetime = target === "pro_lifetime";

    profile = accountStore.updateProfile(workspaceId, {
      billingProvider: "paddle",
      ...(customerId ? { paddleCustomerId: customerId } : {}),
      ...(isLifetime
        ? { proLifetime: true }
        : { planId: target, cancelAtPeriodEnd: false, cancelEmailSentAt: undefined }),
    });
    await accountStore.flush(workspaceId);
    emitBillingPulse(ctx, workspaceId);

    if (!isRecurringRenewal) {
      const metrics: AnalyticsMetricKey[] = [];
      if (!prevHasPro) metrics.push("billing_pro_activated");
      if (isLifetime && !prevProLifetime) metrics.push("billing_pro_lifetime_activated");
      if (metrics.length > 0) recordAnalyticsEvent(ctx, metrics);

      if (!prevHasPro && !profile.proActivatedEmailSentAt && canEmail && profile.email) {
        accountStore.updateProfile(workspaceId, {
          proActivatedEmailSentAt: new Date().toISOString(),
        });
        await accountStore.flush(workspaceId);
        await sendProActivatedEmail(ctx, {
          email: profile.email,
          name: profile.name,
          locale,
          planLabel: formatPlanLabel(target),
          isLifetime,
        }).catch((err) => {
          console.error("[paddle-webhook] pro_activated email failed:", err);
        });
      }
    }
    return {
      handled: true,
      action: isLifetime ? "pro_lifetime_activated" : "subscription_transaction_completed",
    };
  }

  if (eventType === "subscription.activated" || eventType === "subscription.updated") {
    const target = resolveTargetFromPaddleData(data, isDev);
    const scheduled = asRecord(data.scheduled_change);
    const scheduledCancel = scheduled.action === "cancel";
    const statusStr = typeof data.status === "string" ? data.status.toLowerCase() : "";
    const nextPlanId =
      statusStr === "canceled"
        ? "free"
        : target && target !== "pro_lifetime"
          ? target
          : profile.planId;

    const shouldSendCancelEmail =
      scheduledCancel && !profile.cancelEmailSentAt && canEmail && Boolean(profile.email);
    profile = accountStore.updateProfile(workspaceId, {
      planId: nextPlanId,
      billingProvider: "paddle",
      cancelAtPeriodEnd: scheduledCancel,
      ...(scheduledCancel
        ? shouldSendCancelEmail
          ? { cancelEmailSentAt: new Date().toISOString() }
          : {}
        : { cancelEmailSentAt: undefined }),
      ...(customerId ? { paddleCustomerId: customerId } : {}),
    });
    await accountStore.flush(workspaceId);
    emitBillingPulse(ctx, workspaceId);

    if (shouldSendCancelEmail && profile.email) {
      await sendBillingStatusEmail(ctx, {
        email: profile.email,
        name: profile.name,
        locale,
        event: "subscription_canceled",
        planLabel: formatPlanLabel(nextPlanId),
        effectiveAt: extractDateOnly(scheduled.effective_at),
      }).catch((err) => {
        console.error("[paddle-webhook] scheduled cancel email failed:", err);
      });
    }
    return { handled: true, action: eventType };
  }

  if (eventType === "subscription.canceled") {
    const shouldSendCancelEmail =
      !profile.cancelEmailSentAt && canEmail && Boolean(profile.email);
    const prevPlanLabel = formatPlanLabel(profile.planId !== "free" ? profile.planId : "pro_monthly");
    profile = accountStore.updateProfile(workspaceId, {
      planId: "free",
      cancelAtPeriodEnd: false,
      cancelEmailSentAt: undefined,
      ...(profile.proLifetime ? {} : { proActivatedEmailSentAt: undefined }),
      ...(customerId ? { paddleCustomerId: customerId } : {}),
    });
    await accountStore.flush(workspaceId);
    emitBillingPulse(ctx, workspaceId);
    recordAnalyticsEvent(ctx, "billing_subscription_canceled");

    if (shouldSendCancelEmail && profile.email) {
      await sendBillingStatusEmail(ctx, {
        email: profile.email,
        name: profile.name,
        locale,
        event: "subscription_canceled",
        planLabel: prevPlanLabel,
      }).catch((err) => {
        console.error("[paddle-webhook] canceled email failed:", err);
      });
    }
    return { handled: true, action: "subscription_canceled" };
  }

  if (eventType === "subscription.past_due") {
    const target = resolveTargetFromPaddleData(data, isDev);
    recordAnalyticsEvent(ctx, "billing_subscription_past_due");
    if (ctx) {
      workspacePulse.emit(ctx, {
        workspaceId,
        eventType: "billing.updated",
        source: "billing",
      });
    }
    if (canEmail && profile.email) {
      await sendBillingStatusEmail(ctx, {
        email: profile.email,
        name: profile.name,
        locale,
        event: "subscription_past_due",
        planLabel: formatPlanLabel(target ?? profile.planId),
      }).catch((err) => {
        console.error("[paddle-webhook] past_due email failed:", err);
      });
    }
    return { handled: true, action: "subscription_past_due" };
  }

  if (eventType === "adjustment.created") {
    const action = typeof data.action === "string" ? data.action.toLowerCase() : "";
    const status = typeof data.status === "string" ? data.status.toLowerCase() : "";
    if (action === "refund" && (!status || status === "approved")) {
      const isFullRefund = data.type === "full";
      const prevPlan = profile.proLifetime ? "pro_lifetime" : profile.planId;
      recordAnalyticsEvent(ctx, "billing_payment_refunded");
      if (profile.proLifetime && isFullRefund) {
        profile = accountStore.updateProfile(workspaceId, {
          proLifetime: false,
          proActivatedEmailSentAt: undefined,
        });
        await accountStore.flush(workspaceId);
        if (isLiveGcp && ctx) {
          await ctx.db
            .firestore()
            .collection("payment_customer")
            .doc(toPaymentCustomerId(workspaceId))
            .set({ credits: 0, updatedAt: new Date() }, { merge: true })
            .catch((err) => {
              console.error("[paddle-webhook] failed to zero payment_customer credits:", err);
            });
        }
        emitBillingPulse(ctx, workspaceId);
      }
      if (canEmail && profile.email) {
        await sendBillingStatusEmail(ctx, {
          email: profile.email,
          name: profile.name,
          locale,
          event: "payment_refunded",
          planLabel: formatPlanLabel(prevPlan),
        }).catch((err) => {
          console.error("[paddle-webhook] refund email failed:", err);
        });
      }
      return { handled: true, action: "payment_refunded" };
    }
  }

  return { handled: false, action: "ignored_event" };
};

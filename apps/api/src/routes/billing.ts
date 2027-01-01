import { corge, z } from "@corgelabs/corge";
import type { EmailLocale } from "@ledgertray/emails";
import { formatPlanLabel } from "@ledgertray/shared";
import {
  buildEntitlements,
  getPaddleClientToken,
  hasProAccess,
  isPaddleConfigured,
  toPaymentCustomerId,
} from "@config/billing";
import { supportedLocaleSchema } from "@config/collections";
import { accountStore } from "../services/account-store";
import { recordAnalyticsEvent, type AnalyticsMetricKey } from "../services/analytics";
import { getCallerMode, getCallerWorkspaceId, isLiveGcp } from "../services/demo-auth";
import { sendBillingStatusEmail } from "../services/email-dispatcher";
import { invalidateBillingCache, resolveWorkspaceBilling } from "../services/entitlements";
import { getAppLocaleUrl, getWebBaseUrl } from "../services/google-oauth";
import { createLocalPaddleCheckout } from "../services/local-billing-checkout";
import {
  createPaddlePortalSession,
  getPaddleApiConfig,
  lookupPaddleCustomerByEmail,
  verifyPaddleWebhookSignature,
} from "../services/paddle-api";
import { processPaddleBusinessEvent } from "../services/paddle-webhooks";
import { workspacePulse } from "../services/workspace-pulse";

const checkoutInput = z.strictObject({
  target: z.enum(["pro_monthly", "pro_yearly", "pro_lifetime"]),
  locale: supportedLocaleSchema.default("en"),
});

const appendLocaleIfMissing = (url: string, locale: string): string => {
  if (/[?&]locale=/.test(url)) return url;
  return `${url}${url.includes("?") ? "&" : "?"}locale=${encodeURIComponent(locale)}`;
};

/**
 * Ensures `payment_customer/{workspaceId}` has real email/name before calling
 * `ctx.payments.*` so Corge never falls back to `google:<sub>@customer.local`.
 */
const syncPaymentCustomerIdentity = async (
  ctx: typeof corge,
  paymentUserId: string,
  workspaceId: string,
  profile: { email?: string; name?: string },
): Promise<void> => {
  if (!isLiveGcp || !profile.email) return;
  try {
    const db = ctx.db.firestore();
    const ref = db.collection("payment_customer").doc(paymentUserId);
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const now = new Date();
      if (!snap.exists) {
        tx.set(ref, {
          id: paymentUserId,
          userId: paymentUserId,
          workspaceId,
          email: profile.email,
          ...(profile.name ? { name: profile.name } : {}),
          planId: "free",
          subscriptionStatus: "none",
          cancelAtPeriodEnd: false,
          bonusAiTokens: 0,
          credits: 0,
          bonusMetrics: {},
          deleted: false,
          createdAt: now,
          updatedAt: now,
        });
      } else {
        tx.set(
          ref,
          {
            workspaceId,
            email: profile.email,
            ...(profile.name ? { name: profile.name } : {}),
            updatedAt: now,
          },
          { merge: true },
        );
      }
    });
  } catch (err) {
    console.error("[billing] payment_customer identity sync failed:", err);
  }
};

export const billingRoutes = {
  "billing-status": corge.define.route({
    mode: "rest",
    method: "GET",
    path: "/billing/status",
    auth: "user",
    scopes: ["invoices:read"],
    description:
      "Return workspace subscription tier, Paddle configuration status, and entitlements.",
    mcp: false,
    handler: async ({ callerAuth, corge: ctx, c }) => {
      const workspaceId = getCallerWorkspaceId(callerAuth);
      const mode = getCallerMode(callerAuth);
      const isDev = Boolean(c.env?.isDev);
      const billing = await resolveWorkspaceBilling(ctx, workspaceId, mode, {
        fresh: true,
      });
      const profile = accountStore.getProfile(workspaceId);
      const canManagePortal =
        mode === "live" &&
        isPaddleConfigured(isDev) &&
        Boolean(profile.paddleCustomerId || billing.hasProAccess || billing.planId !== "free");

      return {
        mode,
        planId: billing.planId,
        proLifetime: billing.proLifetime,
        hasProAccess: billing.hasProAccess,
        cancelAtPeriodEnd: billing.cancelAtPeriodEnd,
        canManagePortal,
        primaryProvider: "paddle",
        activeProvider: billing.activeProvider ?? "paddle",
        paddleConfigured: isPaddleConfigured(isDev),
        paddleClientToken: getPaddleClientToken(isDev),
        entitlements: billing.entitlements,
      };
    },
  }),

  "billing-checkout": corge.define.route({
    mode: "rest",
    method: "POST",
    path: "/billing/checkout",
    auth: "user",
    scopes: ["invoices:decide"],
    description:
      "Create a Paddle checkout session via corge.payments.",
    mcp: false,
    input: checkoutInput,
    handler: async ({ input, callerAuth, corge: ctx, c }) => {
      const workspaceId = getCallerWorkspaceId(callerAuth);
      const mode = getCallerMode(callerAuth);
      const isDev = Boolean(c.env?.isDev);
      const hasLiveBilling = isPaddleConfigured(isDev);
      const returnUrl =
        mode === "demo"
          ? `${getWebBaseUrl()}/${input.locale}/demo?billing=success`
          : getAppLocaleUrl(input.locale, "billing=success");
      const cancelUrl = `${getWebBaseUrl()}/${input.locale}/pricing?billing=cancel`;

      if (mode === "live" && !hasLiveBilling) {
        return ctx.errors.httpError(
          503,
          "Billing provider is not configured on this server.",
          "BILLING_NOT_CONFIGURED",
        );
      }

      if (mode === "demo") {
        if (input.target === "pro_lifetime") {
          accountStore.updateProfile(workspaceId, {
            proLifetime: true,
            billingProvider: "paddle",
          });
        } else {
          accountStore.updateProfile(workspaceId, {
            planId: input.target,
            billingProvider: "paddle",
          });
        }
        const profile = accountStore.getProfile(workspaceId);
        const proLifetime = Boolean(profile.proLifetime);
        invalidateBillingCache(workspaceId);
        workspacePulse.emit(ctx, {
          workspaceId,
          eventType: "billing.updated",
          source: "billing",
        });
        recordAnalyticsEvent(ctx, "demo_checkout_started");
        return {
          ok: true,
          sandbox: true,
          provider: "paddle",
          checkoutUrl: returnUrl,
          planId: profile.planId,
          proLifetime,
          hasProAccess: hasProAccess(profile.planId, proLifetime),
          entitlements: buildEntitlements(profile.planId, proLifetime),
        };
      }

      if (!isLiveGcp) {
        const profile = accountStore.getProfile(workspaceId);
        let res: Awaited<ReturnType<typeof createLocalPaddleCheckout>>;
        try {
          res = await createLocalPaddleCheckout({
            target: input.target,
            workspaceId,
            locale: input.locale,
            returnUrl,
            email: profile.email,
            name: profile.name,
            isDev,
          });
        } catch (err) {
          console.error("[billing-checkout] local Paddle checkout failed:", err instanceof Error ? err.message : err);
          return ctx.errors.httpError(
            502,
            "Could not start checkout right now. Please try again.",
            "BILLING_CHECKOUT_FAILED",
          );
        }
        accountStore.updateProfile(workspaceId, {
          billingProvider: res.provider,
        });
        recordAnalyticsEvent(ctx, [
          "billing_checkout_started",
          `billing_checkout_${input.target}` as AnalyticsMetricKey,
        ]);
        return {
          ok: true,
          sandbox: false,
          provider: res.provider,
          checkoutId: res.checkoutId,
          checkoutUrl: res.checkoutUrl,
          ...(res.provider === "paddle"
            ? { paddleClientToken: getPaddleClientToken(isDev) }
            : {}),
        };
      }

      const profile = accountStore.getProfile(workspaceId);
      const paymentUserId = toPaymentCustomerId(workspaceId);
      await syncPaymentCustomerIdentity(ctx, paymentUserId, workspaceId, profile);

      try {
        if (input.target === "pro_lifetime") {
          const res = await ctx.payments.createCheckout(
            {
              product: "pro_lifetime",
              successUrl: returnUrl,
              cancelUrl,
            },
            { userId: paymentUserId },
          );
          recordAnalyticsEvent(ctx, [
            "billing_checkout_started",
            "billing_checkout_pro_lifetime",
          ]);
          return {
            ok: true,
            sandbox: false,
            provider: res.provider,
            checkoutUrl:
              res.provider === "paddle"
                ? appendLocaleIfMissing(res.url, input.locale)
                : res.url,
            ...(res.provider === "paddle"
              ? { paddleClientToken: getPaddleClientToken(isDev) }
              : {}),
          };
        }

        const res = await ctx.payments.subscribe(
          {
            plan: input.target,
            returnUrl,
          },
          { userId: paymentUserId },
        );
        recordAnalyticsEvent(ctx, [
          "billing_checkout_started",
          `billing_checkout_${input.target}` as AnalyticsMetricKey,
        ]);
        const rawUrl = res.checkoutUrl ?? returnUrl;
        return {
          ok: true,
          sandbox: false,
          provider: res.provider,
          checkoutUrl:
            res.provider === "paddle"
              ? appendLocaleIfMissing(rawUrl, input.locale)
              : rawUrl,
          ...(res.provider === "paddle"
            ? { paddleClientToken: getPaddleClientToken(isDev) }
            : {}),
        };
      } catch (err) {
        console.error(
          "[billing-checkout] live MoR checkout failed:",
          err instanceof Error ? err.message : err,
        );
        return ctx.errors.httpError(
          502,
          "Could not start checkout right now. Please try again.",
          "BILLING_CHECKOUT_FAILED",
        );
      }
    },
  }),

  "billing-cancel": corge.define.route({
    mode: "rest",
    method: "POST",
    path: "/billing/cancel",
    auth: "user",
    scopes: ["invoices:decide"],
    description: "Cancel active Pro subscription and revert workspace to Free Core.",
    mcp: false,
    handler: async ({ callerAuth, corge: ctx, c }) => {
      const workspaceId = getCallerWorkspaceId(callerAuth);
      const mode = getCallerMode(callerAuth);
      const isDev = Boolean(c.env?.isDev);

      if (mode === "live" && !isLiveGcp) {
        return ctx.errors.httpError(
          503,
          "Subscription cancellation requires live billing sync.",
          "BILLING_NOT_CONFIGURED",
        );
      }

      if (mode === "live" && isLiveGcp) {
        if (isPaddleConfigured(isDev)) {
          const paymentUserId = toPaymentCustomerId(workspaceId);
          try {
            await ctx.payments.cancelSubscription(
              { immediately: false },
              { userId: paymentUserId },
            );
          } catch (err) {
            console.error("[billing-cancel] Failed to cancel subscription with provider", err);
            return ctx.errors.httpError(
              502,
              "Could not cancel subscription with the billing provider. Please try again.",
              "BILLING_CANCEL_FAILED",
            );
          }
        }
        const prevProfile = accountStore.getProfile(workspaceId);
        const canEmail = Boolean(
          prevProfile.email &&
            accountStore.getEmailPreferences(workspaceId).productAlerts &&
            !prevProfile.cancelEmailSentAt,
        );
        const updated = accountStore.updateProfile(workspaceId, {
          cancelAtPeriodEnd: true,
          ...(canEmail ? { cancelEmailSentAt: new Date().toISOString() } : {}),
        });
        await accountStore.flush(workspaceId);
        invalidateBillingCache(workspaceId);
        workspacePulse.emit(ctx, {
          workspaceId,
          eventType: "billing.updated",
          source: "billing",
        });
        recordAnalyticsEvent(ctx, "billing_subscription_canceled");
        if (canEmail && prevProfile.email) {
          void sendBillingStatusEmail(ctx, {
            email: prevProfile.email,
            name: prevProfile.name,
            locale: (prevProfile.locale || "en") as EmailLocale,
            event: "subscription_canceled",
            planLabel: formatPlanLabel(
              prevProfile.planId !== "free" ? prevProfile.planId : "pro_monthly",
            ),
          }).catch((err) => {
            console.error("[billing-cancel] cancel email failed:", err);
          });
        }
        return {
          ok: true,
          planId: updated.planId,
          cancelAtPeriodEnd: true,
          entitlements: buildEntitlements(updated.planId, Boolean(updated.proLifetime)),
        };
      }

      const updated = accountStore.updateProfile(workspaceId, {
        planId: "free",
        cancelAtPeriodEnd: false,
      });
      invalidateBillingCache(workspaceId);
      workspacePulse.emit(ctx, {
        workspaceId,
        eventType: "billing.updated",
        source: "billing",
      });
      return {
        ok: true,
        planId: updated.planId,
        cancelAtPeriodEnd: false,
        entitlements: buildEntitlements(updated.planId, Boolean(updated.proLifetime)),
      };
    },
  }),

  "billing-portal-session": corge.define.route({
    mode: "rest",
    method: "POST",
    path: "/billing/portal-session",
    auth: "user",
    scopes: ["invoices:decide"],
    description:
      "Create a Paddle Customer Portal session URL for invoices, VAT ID, and payment method updates.",
    mcp: false,
    handler: async ({ callerAuth, corge: ctx, c }) => {
      if (getCallerMode(callerAuth) !== "live") {
        return ctx.errors.httpError(
          403,
          "Customer billing portal is only available for live accounts.",
          "DEMO_ONLY",
        );
      }
      const isDev = Boolean(c.env?.isDev);
      if (!isPaddleConfigured(isDev)) {
        return ctx.errors.httpError(
          503,
          "Billing provider is not configured on this server.",
          "BILLING_NOT_CONFIGURED",
        );
      }
      const workspaceId = getCallerWorkspaceId(callerAuth);
      const paymentUserId = toPaymentCustomerId(workspaceId);
      const profile = accountStore.getProfile(workspaceId);

      let paddleCustomerId = profile.paddleCustomerId;
      let subscriptionId: string | undefined;

      if (isLiveGcp) {
        try {
          const snap = await ctx.db
            .firestore()
            .collection("payment_customer")
            .doc(paymentUserId)
            .get();
          const data = snap.data() as
            | { paddleCustomerId?: string; subscriptionId?: string }
            | undefined;
          if (!paddleCustomerId && data?.paddleCustomerId) {
            paddleCustomerId = data.paddleCustomerId;
          }
          if (data?.subscriptionId) subscriptionId = data.subscriptionId;
        } catch (err) {
          console.error("[billing-portal] payment_customer lookup failed:", err);
        }
      }

      if (!paddleCustomerId && profile.email) {
        const lookedUp = await lookupPaddleCustomerByEmail(profile.email, isDev);
        if (lookedUp) {
          paddleCustomerId = lookedUp;
          accountStore.updateProfile(workspaceId, { paddleCustomerId: lookedUp });
          await accountStore.flush(workspaceId);
        }
      }

      if (!paddleCustomerId) {
        return ctx.errors.httpError(
          404,
          "No billing customer record found for this account yet.",
          "NO_BILLING_CUSTOMER",
        );
      }

      const portal = await createPaddlePortalSession({
        customerId: paddleCustomerId,
        subscriptionIds: subscriptionId ? [subscriptionId] : undefined,
        isDev,
      });
      if (!portal.ok) {
        return ctx.errors.httpError(
          portal.status as 404 | 502 | 503,
          portal.error,
          "BILLING_PORTAL_FAILED",
        );
      }
      return { ok: true, url: portal.url };
    },
  }),

  "billing-webhook-paddle": corge.define.route({
    mode: "rest",
    method: "POST",
    path: "/billing/webhooks/paddle",
    auth: "public",
    rawBody: true,
    description:
      "Receive verified Paddle webhooks, reconcile Corge payment state, send transactional billing emails, and record analytics.",
    mcp: false,
    handler: async ({ c, corge: ctx, rawBody }) => {
      const isDev = Boolean(c.env?.isDev);
      const bodyStr = typeof rawBody === "string" ? rawBody : await c.req.text();
      const headers: Record<string, string> = {};
      c.req.raw.headers.forEach((value, key) => {
        headers[key.toLowerCase()] = value;
      });

      const { webhookSecret } = getPaddleApiConfig(isDev);
      const sigCheck = verifyPaddleWebhookSignature(
        bodyStr,
        headers["paddle-signature"],
        webhookSecret,
      );
      if (!sigCheck.ok) {
        return ctx.errors.httpError(401, sigCheck.error, "INVALID_WEBHOOK_SIGNATURE");
      }

      if (isLiveGcp) {
        try {
          await ctx.internals.payments.verifyAndProcessWebhook("paddle", bodyStr, headers);
        } catch (err) {
          console.error("[paddle-webhook] Corge reconciliation warning:", err instanceof Error ? err.message : err);
        }
      }

      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(bodyStr) as Record<string, unknown>;
      } catch {
        return ctx.errors.httpError(400, "Invalid JSON payload.", "INVALID_JSON");
      }

      const eventType = String(parsed.event_type ?? parsed.type ?? "");
      const eventId = String(parsed.event_id ?? parsed.id ?? `evt_${Date.now()}`);
      const data =
        parsed.data && typeof parsed.data === "object" && !Array.isArray(parsed.data)
          ? (parsed.data as Record<string, unknown>)
          : {};

      const outcome = await processPaddleBusinessEvent(ctx, {
        eventId,
        eventType,
        data,
        isDev,
      });

      return {
        received: true,
        eventId,
        handled: outcome.handled,
        ...(outcome.deduplicated ? { deduplicated: true } : {}),
        ...(outcome.action ? { action: outcome.action } : {}),
      };
    },
  }),
};

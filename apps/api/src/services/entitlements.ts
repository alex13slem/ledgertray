import { LRUCache } from "lru-cache";
import type { corge } from "@corgelabs/corge";
import {
  buildEntitlements,
  hasProAccess,
  toPaymentCustomerId,
  type PlanId,
  type WorkspaceEntitlements,
} from "@config/billing";
import { accountStore } from "./account-store";
import { recordAnalyticsEvent, type AnalyticsMetricKey } from "./analytics";
import { sendProActivatedEmail } from "./email-dispatcher";
import type { EmailLocale } from "@ledgertray/emails";
import { isLiveGcp, type WorkspaceMode } from "./demo-auth";

export interface ResolvedWorkspaceBilling {
  planId: PlanId;
  proLifetime: boolean;
  hasProAccess: boolean;
  cancelAtPeriodEnd: boolean;
  activeProvider?: "paddle";
  entitlements: WorkspaceEntitlements;
}

const CACHE_TTL_MS = 30_000;
const billingCache = new LRUCache<string, ResolvedWorkspaceBilling>({
  max: 500,
  ttl: CACHE_TTL_MS,
});

const normalizePlanId = (
  raw: string | undefined,
  status: string | undefined,
): PlanId => {
  if (status && status !== "active" && status !== "trialing") {
    return "free";
  }
  if (raw === "pro_monthly" || raw === "pro_yearly") return raw;
  return "free";
};

export const invalidateBillingCache = (workspaceId?: string): void => {
  if (workspaceId) {
    billingCache.delete(workspaceId);
  } else {
    billingCache.clear();
  }
};

export const resolveWorkspaceBilling = async (
  ctx: typeof corge | undefined,
  workspaceId: string,
  mode: WorkspaceMode,
  options?: { fresh?: boolean },
): Promise<ResolvedWorkspaceBilling> => {
  const cached = billingCache.get(workspaceId);
  if (!options?.fresh && mode === "live" && isLiveGcp && cached) {
    return cached;
  }

  let profile = accountStore.getProfile(workspaceId);
  let liveCheckSucceeded = false;

  if (mode === "live" && isLiveGcp && ctx) {
    try {
      const summary = await ctx.payments.getSubscription(toPaymentCustomerId(workspaceId));
      liveCheckSucceeded = true;
      const nextPlanId = normalizePlanId(summary.planId, summary.status);
      const nextProLifetime = summary.credits > 0 || Boolean(profile.proLifetime);
      const nextCancelAtPeriodEnd = Boolean(summary.cancelAtPeriodEnd);
      const nextProvider =
        summary.activeProvider === "paddle" ? "paddle" : profile.billingProvider;

      const prevProLifetime = Boolean(profile.proLifetime);
      const prevHasPro = hasProAccess(profile.planId, prevProLifetime);

      if (
        nextPlanId !== profile.planId ||
        nextProLifetime !== prevProLifetime ||
        nextCancelAtPeriodEnd !== Boolean(profile.cancelAtPeriodEnd) ||
        nextProvider !== profile.billingProvider
      ) {
        profile = accountStore.updateProfile(workspaceId, {
          planId: nextPlanId,
          proLifetime: nextProLifetime,
          cancelAtPeriodEnd: nextCancelAtPeriodEnd,
          billingProvider: nextProvider,
        });
        await accountStore.flush(workspaceId);

        const nextHasPro = hasProAccess(nextPlanId, nextProLifetime);
        const activationEvents: AnalyticsMetricKey[] = [];
        if (!prevHasPro && nextHasPro) {
          activationEvents.push("billing_pro_activated");
        }
        if (!prevProLifetime && nextProLifetime) {
          activationEvents.push("billing_pro_lifetime_activated");
        }
        if (activationEvents.length > 0) {
          recordAnalyticsEvent(ctx, activationEvents);
        }
        if (
          !prevHasPro &&
          nextHasPro &&
          !profile.proActivatedEmailSentAt &&
          profile.email &&
          accountStore.getEmailPreferences(workspaceId).productAlerts
        ) {
          const planLabel = nextProLifetime
            ? "Pro Lifetime"
            : nextPlanId === "pro_yearly"
              ? "Pro Yearly"
              : "Pro Monthly";
          accountStore.updateProfile(workspaceId, {
            proActivatedEmailSentAt: new Date().toISOString(),
          });
          await accountStore.flush(workspaceId);
          void sendProActivatedEmail(ctx, {
            email: profile.email,
            name: profile.name,
            locale: profile.locale as EmailLocale,
            planLabel,
            isLifetime: nextProLifetime,
          }).catch((err) => {
            console.error("[emails] pro_activated email failed:", err);
          });
        }
      }
    } catch (err) {
      console.error("[entitlements] live subscription check failed:", err);
    }
  }

  const proLifetime = Boolean(profile.proLifetime);
  const resolved: ResolvedWorkspaceBilling = {
    planId: profile.planId,
    proLifetime,
    hasProAccess: hasProAccess(profile.planId, proLifetime),
    cancelAtPeriodEnd: Boolean(profile.cancelAtPeriodEnd),
    activeProvider: profile.billingProvider,
    entitlements: buildEntitlements(profile.planId, proLifetime),
  };

  if (mode === "live" && isLiveGcp && liveCheckSucceeded) {
    billingCache.set(workspaceId, resolved);
  }

  return resolved;
};

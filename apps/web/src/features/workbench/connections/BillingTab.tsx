"use client";

import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Badge, Button, Icon } from "@ledgertray/ui";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import {
  cancelBillingSubscription,
  createBillingPortalSession,
  startBillingCheckout,
  type AuthContext,
} from "../api";
import { isSafeHttpsUrl } from "../demo-data";
import { getUserErrorMessage } from "../error-messages";
import { extractPaddleTxnId, openPaddleCheckout } from "../paddle-checkout";
import { workbenchKeys, workbenchQueries } from "../queries";

export interface BillingTabProps {
  authCtx: AuthContext;
  locale: AppLocale;
  onLocalBillingMutation?: () => void;
  onFeedback: (msg: string) => void;
  onError: (msg: string | null) => void;
}

const PLAN_LABEL_KEYS: Record<"free" | "pro_monthly" | "pro_yearly", string> = {
  free: "connections.planFree",
  pro_monthly: "connections.planProMonthly",
  pro_yearly: "connections.planProYearly",
};

export function BillingTab({
  authCtx,
  locale,
  onLocalBillingMutation,
  onFeedback,
  onError,
}: BillingTabProps) {
  const t = useTranslations();
  const queryClient = useQueryClient();
  const [confirmCancel, setConfirmCancel] = useState(false);

  const { data: status } = useSuspenseQuery(workbenchQueries.billing(authCtx));

  const formatPlanLabel = (planId?: string, proLifetime?: boolean) => {
    if (proLifetime) return t("connections.planProLifetime");
    if (planId === "pro_yearly") return t("connections.planProYearly");
    if (planId === "pro_monthly") return t("connections.planProMonthly");
    return t("connections.planFree");
  };

  const checkoutMutation = useMutation({
    mutationFn: (target: "pro_monthly" | "pro_yearly" | "pro_lifetime") =>
      startBillingCheckout(authCtx, target, locale),
    onMutate: () => {
      onError(null);
      onLocalBillingMutation?.();
    },
    onSuccess: (res, target) => {
      if (res.sandbox) {
        void queryClient.invalidateQueries({
          queryKey: workbenchKeys.billing(authCtx),
        });
        void queryClient.invalidateQueries({
          queryKey: workbenchKeys.settings(authCtx),
        });
        void queryClient.invalidateQueries({
          queryKey: workbenchKeys.automations(authCtx),
        });
        onFeedback(
          t("connections.billingUpdatedToast", {
            plan: formatPlanLabel(
              target === "pro_lifetime" ? undefined : res.planId,
              res.proLifetime,
            ),
          }),
        );
        return;
      }

      if (res.provider === "paddle") {
        const token = res.paddleClientToken || status.paddleClientToken;
        const txnId = extractPaddleTxnId(res.checkoutUrl);
        if (token && txnId) {
          const theme =
            typeof document !== "undefined" &&
            document.documentElement.classList.contains("dark")
              ? "dark"
              : "light";
          void openPaddleCheckout({
            transactionId: txnId,
            token,
            locale,
            theme,
            onCompleted: () => {
              void queryClient.invalidateQueries({
                queryKey: workbenchKeys.billing(authCtx),
              });
              void queryClient.invalidateQueries({
                queryKey: workbenchKeys.settings(authCtx),
              });
              void queryClient.invalidateQueries({
                queryKey: workbenchKeys.automations(authCtx),
              });
              onFeedback(
                t("connections.billingUpdatedToast", {
                  plan: formatPlanLabel(
                    target === "pro_lifetime" ? undefined : target,
                    target === "pro_lifetime",
                  ),
                }),
              );
            },
          }).catch(() => {
            onError(t("pricing.checkoutError"));
          });
          return;
        }
      }

      if (isSafeHttpsUrl(res.checkoutUrl)) {
        window.location.href = res.checkoutUrl;
      } else {
        onError(t("pricing.checkoutError"));
      }
    },
    onError: (err) => {
      onError(getUserErrorMessage(err, t, "pricing.checkoutError"));
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () => cancelBillingSubscription(authCtx),
    onMutate: () => {
      onError(null);
      onLocalBillingMutation?.();
    },
    onSuccess: () => {
      setConfirmCancel(false);
      void queryClient.invalidateQueries({
        queryKey: workbenchKeys.billing(authCtx),
      });
      void queryClient.invalidateQueries({
        queryKey: workbenchKeys.settings(authCtx),
      });
      void queryClient.invalidateQueries({
        queryKey: workbenchKeys.automations(authCtx),
      });
      onFeedback(
        t("connections.billingUpdatedToast", {
          plan: t("connections.planFree"),
        }),
      );
    },
    onError: (err) => {
      onError(getUserErrorMessage(err, t, "errors.billingCancelFailed"));
    },
  });

  const portalMutation = useMutation({
    mutationFn: () => createBillingPortalSession(authCtx),
    onMutate: () => onError(null),
    onSuccess: (res) => {
      if (isSafeHttpsUrl(res.url)) {
        window.open(res.url, "_blank", "noopener,noreferrer");
      } else {
        onError(t("connections.billingPortalError"));
      }
    },
    onError: (err) => {
      onError(getUserErrorMessage(err, t, "connections.billingPortalError"));
    },
  });

  const anyPending =
    checkoutMutation.isPending || cancelMutation.isPending || portalMutation.isPending;
  const activeCheckoutTarget = checkoutMutation.isPending
    ? checkoutMutation.variables
    : null;
  const isDemo = authCtx.mode === "demo";
  const hasLiveBilling = status.paddleConfigured;
  const checkoutDisabled = anyPending || (!isDemo && !hasLiveBilling);

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 text-start">
        <p className="text-ink-muted">{t("connections.billingSubtitle")}</p>
        <div className="flex flex-wrap items-center gap-1.5">
          {status.proLifetime ? (
            <Badge tone="approved">{t("connections.planProLifetime")}</Badge>
          ) : null}
          {status.planId !== "free" ? (
            <Badge tone="approved">{t(PLAN_LABEL_KEYS[status.planId])}</Badge>
          ) : !status.proLifetime ? (
            <Badge tone="neutral">{t("connections.planFree")}</Badge>
          ) : null}
          {status.cancelAtPeriodEnd && status.planId !== "free" ? (
            <Badge tone="review">{t("connections.cancelsAtPeriodEnd")}</Badge>
          ) : null}
        </div>
      </div>

      {!status.hasProAccess ? (
        <div className="rounded-[var(--radius-control)] border border-line bg-canvas p-3.5 text-start space-y-2">
          <p className="font-semibold text-ink">{t("connections.proBenefitsTitle")}</p>
          <ul className="space-y-1.5 text-ink-muted">
            {(["proF2", "proF3", "proF4", "proF5"] as const).map((key) => (
              <li key={key} className="flex items-start gap-2">
                <Icon name="check" className="mt-0.5 size-3.5 shrink-0 text-approved" />
                <span>{t(`pricing.${key}`)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {!isDemo && !hasLiveBilling ? (
        <p className="rounded-[var(--radius-control)] border border-review/35 bg-review-bg px-3 py-2 text-[11px] text-review text-start">
          {t("connections.billingUnavailableNote")}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {!status.proLifetime && status.planId !== "pro_yearly" ? (
          <Button
            variant="primary"
            size="sm"
            disabled={checkoutDisabled}
            onClick={() => checkoutMutation.mutate("pro_yearly")}
          >
            {activeCheckoutTarget === "pro_yearly" ? (
              <Icon name="loader-2" className="size-3.5 motion-safe:animate-spin" />
            ) : null}
            <span>{t("connections.upgradeYearly")}</span>
          </Button>
        ) : null}

        {!status.proLifetime && status.planId !== "pro_monthly" ? (
          <Button
            variant="secondary"
            size="sm"
            disabled={checkoutDisabled}
            onClick={() => checkoutMutation.mutate("pro_monthly")}
          >
            {activeCheckoutTarget === "pro_monthly" ? (
              <Icon name="loader-2" className="size-3.5 motion-safe:animate-spin" />
            ) : null}
            <span>{t("connections.upgradeMonthly")}</span>
          </Button>
        ) : null}

        {!status.proLifetime ? (
          <Button
            variant="secondary"
            size="sm"
            disabled={checkoutDisabled}
            onClick={() => checkoutMutation.mutate("pro_lifetime")}
          >
            {activeCheckoutTarget === "pro_lifetime" ? (
              <Icon name="loader-2" className="size-3.5 motion-safe:animate-spin" />
            ) : null}
            <span>{t("connections.buyLifetime")}</span>
          </Button>
        ) : null}

        {!isDemo && (status.canManagePortal || status.hasProAccess || status.planId !== "free") ? (
          <Button
            variant="secondary"
            size="sm"
            disabled={anyPending}
            onClick={() => portalMutation.mutate()}
          >
            {portalMutation.isPending ? (
              <Icon name="loader-2" className="size-3.5 motion-safe:animate-spin" />
            ) : (
              <Icon name="external-link" className="size-3.5" />
            )}
            <span>{t("connections.manageBillingPortal")}</span>
          </Button>
        ) : null}

        {status.planId !== "free" ? (
          confirmCancel ? (
            <div className="flex items-center gap-1.5">
              <Button
                variant="danger"
                size="sm"
                disabled={anyPending}
                onClick={() => cancelMutation.mutate()}
              >
                {cancelMutation.isPending ? (
                  <Icon name="loader-2" className="size-3.5 motion-safe:animate-spin" />
                ) : null}
                <span>{t("connections.cancelPlanConfirm")}</span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setConfirmCancel(false)}
              >
                {t("connections.cancel")}
              </Button>
            </div>
          ) : (
            <Button
              variant="danger"
              size="sm"
              disabled={anyPending}
              onClick={() => setConfirmCancel(true)}
            >
              <span>{t("connections.cancelPlan")}</span>
            </Button>
          )
        ) : null}
      </div>

      <p className="text-[11px] leading-relaxed text-ink-muted text-start">
        {t("connections.billingMorNote")}{" "}
        <Link href="/terms" className="text-accent underline underline-offset-2">
          {t("connections.termsLink")}
        </Link>{" "}
        ·{" "}
        <Link href="/privacy" className="text-accent underline underline-offset-2">
          {t("connections.privacyLink")}
        </Link>{" "}
        ·{" "}
        <Link href="/refunds" className="text-accent underline underline-offset-2">
          {t("connections.refundLink")}
        </Link>{" "}
        ·{" "}
        <Link href="/pricing" className="text-accent underline underline-offset-2">
          {t("marketing.viewPricing")}
        </Link>
      </p>
    </div>
  );
}

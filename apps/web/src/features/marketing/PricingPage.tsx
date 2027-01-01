"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { Badge, BidiText, Button, Icon, Panel, SegmentGroup } from "@ledgertray/ui";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { getAppHref } from "@/config/brand";
import { startBillingCheckout } from "@/features/workbench/api";
import { getUserErrorMessage } from "@/features/workbench/error-messages";
import { workbenchQueries } from "@/features/workbench/queries";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { MarketingFooter } from "./MarketingFooter";
import { MarketingHeader } from "./MarketingHeader";

export function PricingPage({ locale }: { locale: AppLocale }) {
  const t = useTranslations();
  const [annual, setAnnual] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const appHref = getAppHref(locale, "app");

  const sessionQuery = useQuery({
    ...workbenchQueries.session(),
    retry: false,
  });
  const authenticated = Boolean(sessionQuery.data?.authenticated);

  const checkoutMutation = useMutation({
    mutationFn: (target: "pro_monthly" | "pro_yearly" | "pro_lifetime") =>
      startBillingCheckout(null, target, locale),
    onSuccess: (res) => {
      window.location.href = res.checkoutUrl;
    },
    onError: (err) => {
      setError(getUserErrorMessage(err, t, "pricing.checkoutError"));
    },
  });

  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        checkoutMutation.reset();
      }
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, [checkoutMutation]);

  const busy = checkoutMutation.isPending ? checkoutMutation.variables : null;

  const handleCheckout = (target: "pro_monthly" | "pro_yearly" | "pro_lifetime") => {
    if (!authenticated) {
      window.location.href = `${appHref}?intent=billing`;
      return;
    }
    setError(null);
    checkoutMutation.mutate(target);
  };

  return (
    <div className="flex min-h-svh flex-col bg-canvas text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-[var(--radius-control)] focus:bg-accent focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-accent-fg"
      >
        {t("nav.skipToContent")}
      </a>

      <MarketingHeader locale={locale} />

      <main id="main-content" className="mx-auto w-full max-w-6xl flex-1 px-4 py-12 sm:px-6 sm:py-16">
        <div className="mx-auto max-w-2xl text-center space-y-3">
          <h1 className="text-balance text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
            {t("pricing.title")}
          </h1>
          <p className="text-sm leading-relaxed text-ink-muted sm:text-base">
            {t("pricing.subtitle")}
          </p>

          <SegmentGroup
            value={annual ? "yearly" : "monthly"}
            onValueChange={(next) => setAnnual(next === "yearly")}
            ariaLabel={t("pricing.title")}
            className="mt-2"
            options={[
              { value: "monthly", label: t("pricing.monthly") },
              { value: "yearly", label: t("pricing.yearly") },
            ]}
          />
        </div>

        {error ? (
          <div role="alert" className="mx-auto mt-6 flex max-w-lg items-center justify-between gap-3 rounded-[var(--radius-control)] border border-rejected/40 bg-rejected-bg px-4 py-2.5 text-xs text-rejected">
            <span>{error}</span>
            <button
              type="button"
              aria-label={t("nav.dismiss")}
              onClick={() => setError(null)}
              className="inline-flex size-6 shrink-0 items-center justify-center rounded-[3px] hover:bg-rejected/10 cursor-pointer"
            >
              <Icon name="x" className="size-3.5" />
            </button>
          </div>
        ) : null}

        <div className="mt-10 grid grid-cols-1 gap-5 lg:grid-cols-3">
          {/* Free Core */}
          <Panel className="flex flex-col p-6 text-start">
            <h2 className="text-lg font-semibold text-ink">{t("pricing.freeName")}</h2>
            <p className="mt-1 text-xs text-ink-muted">{t("pricing.freeDesc")}</p>
            <div className="mt-5 flex items-baseline gap-1.5">
              <span className="text-3xl font-semibold tabular-nums text-ink">
                <BidiText>{t("pricing.freePrice")}</BidiText>
              </span>
              <span className="text-xs text-ink-muted">{t("pricing.freePeriod")}</span>
            </div>
            <ul className="mt-6 flex-1 space-y-2.5 text-xs text-ink">
              {(["freeF1", "freeF2", "freeF3", "freeF4"] as const).map((k) => (
                <li key={k} className="flex items-start gap-2">
                  <Icon name="check" className="mt-0.5 size-3.5 shrink-0 text-approved" />
                  <span>{t(`pricing.${k}`)}</span>
                </li>
              ))}
            </ul>
            <Button variant="secondary" size="md" asChild className="mt-6 w-full">
              <a href={appHref}>{t("pricing.freeCta")}</a>
            </Button>
          </Panel>

          {/* Pro */}
          <Panel className="flex flex-col border-accent/60 bg-paper p-6 text-start ring-1 ring-accent/20">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-ink">{t("pricing.proName")}</h2>
              <Badge tone="approved">{t("pricing.proBadge")}</Badge>
            </div>
            <p className="mt-1 text-xs text-ink-muted">{t("pricing.proDesc")}</p>
            <div className="mt-5 flex items-baseline gap-1.5">
              <span className="text-3xl font-semibold tabular-nums text-ink">
                <BidiText>
                  {annual ? t("pricing.proYearlyPrice") : t("pricing.proMonthlyPrice")}
                </BidiText>
              </span>
              <span className="text-xs text-ink-muted">
                {annual ? t("pricing.proYearlyPeriod") : t("pricing.proMonthlyPeriod")}
              </span>
            </div>
            <ul className="mt-6 flex-1 space-y-2.5 text-xs text-ink">
              {(["proF1", "proF2", "proF3", "proF4", "proF5"] as const).map((k) => (
                <li key={k} className="flex items-start gap-2">
                  <Icon name="check" className="mt-0.5 size-3.5 shrink-0 text-approved" />
                  <span>{t(`pricing.${k}`)}</span>
                </li>
              ))}
            </ul>
            <Button
              variant="primary"
              size="md"
              disabled={busy !== null}
              onClick={() => void handleCheckout(annual ? "pro_yearly" : "pro_monthly")}
              className="mt-6 w-full"
            >
              {busy === "pro_yearly" || busy === "pro_monthly" ? (
                <Icon name="loader-2" className="size-4 motion-safe:animate-spin" />
              ) : null}
              <span>{t("pricing.proCta")}</span>
            </Button>
          </Panel>

          {/* Pro Lifetime */}
          <Panel className="flex flex-col p-6 text-start">
            <h2 className="text-lg font-semibold text-ink">{t("pricing.lifetimeName")}</h2>
            <p className="mt-1 text-xs text-ink-muted">{t("pricing.lifetimeDesc")}</p>
            <div className="mt-5 flex items-baseline gap-1.5">
              <span className="text-3xl font-semibold tabular-nums text-ink">
                <BidiText>{t("pricing.lifetimePrice")}</BidiText>
              </span>
              <span className="text-xs text-ink-muted">{t("pricing.lifetimePeriod")}</span>
            </div>
            <ul className="mt-6 flex-1 space-y-2.5 text-xs text-ink">
              {(["lifetimeF1", "lifetimeF2", "lifetimeF3"] as const).map((k) => (
                <li key={k} className="flex items-start gap-2">
                  <Icon name="check" className="mt-0.5 size-3.5 shrink-0 text-approved" />
                  <span>{t(`pricing.${k}`)}</span>
                </li>
              ))}
            </ul>
            <Button
              variant="secondary"
              size="md"
              disabled={busy !== null}
              onClick={() => void handleCheckout("pro_lifetime")}
              className="mt-6 w-full"
            >
              {busy === "pro_lifetime" ? (
                <Icon name="loader-2" className="size-4 motion-safe:animate-spin" />
              ) : null}
              <span>{t("pricing.lifetimeCta")}</span>
            </Button>
          </Panel>
        </div>

        <div className="mx-auto mt-8 flex max-w-2xl flex-col items-center gap-3 text-center">
          <a
            href="/samples/ledgertray-sample-report.pdf"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:underline underline-offset-2"
          >
            <Icon name="file-text" className="size-3.5" />
            <span>{t("samplePdf.ctaLabel")}</span>
            <Icon name="external-link" className="size-3" />
          </a>
          <p className="text-xs leading-relaxed text-ink-muted">
            {t("pricing.morNote")}{" "}
            <Link href="/terms" className="font-medium text-accent underline underline-offset-2">
              {t("nav.terms")}
            </Link>
            {" · "}
            <Link href="/privacy" className="font-medium text-accent underline underline-offset-2">
              {t("nav.privacy")}
            </Link>
            {" · "}
            <Link href="/refunds" className="font-medium text-accent underline underline-offset-2">
              {t("pricing.refundLink")}
            </Link>
            .
          </p>
        </div>
      </main>

      <MarketingFooter locale={locale} />
    </div>
  );
}

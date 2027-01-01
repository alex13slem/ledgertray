"use client";

import { Badge, Button, Icon, Panel, type IconName } from "@ledgertray/ui";
import { useTranslations } from "next-intl";
import { getAppHref } from "@/config/brand";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { HeroReceiptShowcase } from "./HeroReceiptShowcase";
import { LandingFaq } from "./LandingFaq";
import { MarketingFooter } from "./MarketingFooter";
import { NewsletterBanner } from "./NewsletterBanner";
import { MarketingHeader } from "./MarketingHeader";

const MARKET_ROWS: ReadonlyArray<{
  code: "IL" | "AE" | "OM" | "SA" | "DE" | "ES" | "GB" | "US";
  currency: string;
  vat: string;
  decimals3?: boolean;
  isSalesTax?: boolean;
}> = [
  { code: "IL", currency: "ILS (₪)", vat: "18%" },
  { code: "AE", currency: "AED (د.إ)", vat: "5%" },
  { code: "OM", currency: "OMR (ر.ع.)", vat: "5%", decimals3: true },
  { code: "SA", currency: "SAR (ر.س)", vat: "15%" },
  { code: "DE", currency: "EUR (€)", vat: "19% / 7%" },
  { code: "ES", currency: "EUR (€)", vat: "21% / 10%" },
  { code: "GB", currency: "GBP (£)", vat: "20% / 5%" },
  { code: "US", currency: "USD ($)", vat: "0%", isSalesTax: true },
];

export function LandingPage({ locale }: { locale: AppLocale }) {
  const t = useTranslations();
  const appHref = getAppHref(locale, "app");

  return (
    <div className="flex min-h-svh flex-col bg-canvas text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-[var(--radius-control)] focus:bg-accent focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-accent-fg"
      >
        {t("nav.skipToContent")}
      </a>

      <MarketingHeader locale={locale} />

      <main id="main-content" className="flex-1">
        {/* Hero */}
        <section className="border-b border-line bg-surface/50">
          <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7 text-start">
              <h1 className="max-w-[18ch] text-balance text-3xl font-semibold leading-[1.12] tracking-tight text-ink sm:text-5xl">
                {t("marketing.heroTitle")}
              </h1>

              <p className="max-w-[54ch] text-base leading-relaxed text-ink-muted sm:text-lg">
                {t("marketing.heroSubtitle")}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button variant="primary" size="md" asChild className="h-11 px-5 text-sm">
                  <a href={appHref}>{t("marketing.heroPrimaryCta")}</a>
                </Button>
                <Button variant="secondary" size="md" asChild className="h-11 px-5 text-sm">
                  <Link href="/demo">{t("marketing.heroSecondaryCta")}</Link>
                </Button>
              </div>

              <p className="text-xs font-medium text-ink-muted">
                {t("marketing.heroTrust")}
              </p>
            </div>

            {/* Interactive 4-Market Archival Receipt Tray */}
            <div className="lg:col-span-5">
              <HeroReceiptShowcase />
            </div>
          </div>
        </section>

        {/* 01 / 02 / 03 Genuine Sequence */}
        <section id="how" className="scroll-mt-14 mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
          <h2 className="text-balance text-2xl font-semibold tracking-tight text-ink text-start">
            {t("marketing.howTitle")}
          </h2>

          <ol className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
            {(
              [
                {
                  num: "01",
                  icon: "message-square" as IconName,
                  title: t("marketing.step1Title"),
                  body: t("marketing.step1Body"),
                },
                {
                  num: "02",
                  icon: "key-round" as IconName,
                  title: t("marketing.step2Title"),
                  body: t("marketing.step2Body"),
                },
                {
                  num: "03",
                  icon: "table-2" as IconName,
                  title: t("marketing.step3Title"),
                  body: t("marketing.step3Body"),
                },
              ]
            ).map((step) => (
              <li
                key={step.num}
                className="rounded-[var(--radius-pane)] border border-line bg-surface p-5 text-start"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-accent tabular-nums">
                    {step.num}
                  </span>
                  <Icon name={step.icon} className="size-4 text-ink-muted" />
                </div>
                <h3 className="mt-3 text-base font-semibold text-ink">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                  {step.body}
                </p>
              </li>
            ))}
          </ol>
        </section>

        {/* Regional Tax & Currency Matrix */}
        <section className="border-y border-line bg-surface/60">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
            <div className="max-w-2xl text-start">
              <h2 className="text-balance text-2xl font-semibold tracking-tight text-ink">
                {t("marketing.marketsTitle")}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                {t("marketing.marketsSubtitle")}
              </p>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {MARKET_ROWS.map((row) => (
                <div
                  key={row.code}
                  className="flex flex-col justify-between gap-1.5 rounded-[var(--radius-control)] border border-line bg-paper p-3.5 text-start"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-accent">
                      {row.code}
                    </span>
                    <Badge tone="neutral">
                      {row.isSalesTax ? (
                        t("marketing.marketSalesTax")
                      ) : row.decimals3 ? (
                        <>
                          <bdi dir="ltr">{row.vat}</bdi> · {t("marketing.marketDecimals3")}
                        </>
                      ) : (
                        <bdi dir="ltr">{row.vat}</bdi>
                      )}
                    </Badge>
                  </div>
                  <p className="text-sm font-semibold text-ink">
                    <bdi dir="ltr">{row.currency}</bdi>
                  </p>
                  <p className="text-xs text-ink-muted" dir="auto">
                    {t(`taxLabels.${row.code}`)} · {t(`taxIdLabels.${row.code}`)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Ownership & Architecture */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
            <div className="space-y-2.5 text-start lg:col-span-5">
              <h2 className="text-balance text-2xl font-semibold tracking-tight text-ink">
                {t("marketing.ownershipTitle")}
              </h2>
              <p className="text-sm leading-relaxed text-ink-muted">
                {t("marketing.ownershipBody")}
              </p>
              <div className="pt-1">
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
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
              <Panel className="p-5 text-start space-y-2">
                <Icon name="folder-open" className="size-4 text-accent" />
                <h3 className="text-sm font-semibold text-ink">
                  {t("marketing.ownershipCard1Title")}
                </h3>
                <p className="text-xs leading-relaxed text-ink-muted">
                  {t("marketing.ownershipCard1Body")}
                </p>
              </Panel>
              <Panel className="p-5 text-start space-y-2">
                <Icon name="shield-check" className="size-4 text-approved" />
                <h3 className="text-sm font-semibold text-ink">
                  {t("marketing.ownershipCard2Title")}
                </h3>
                <p className="text-xs leading-relaxed text-ink-muted">
                  {t("marketing.ownershipCard2Body")}
                </p>
              </Panel>
            </div>
          </div>
        </section>

        <LandingFaq locale={locale} />

        {/* Pricing Preview CTA */}
        <section className="border-t border-line bg-surface">
          <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-5 px-4 py-12 sm:flex-row sm:items-center sm:px-6">
            <div className="max-w-xl text-start">
              <h2 className="text-xl font-semibold tracking-tight text-ink">
                {t("marketing.pricingPreviewTitle")}
              </h2>
              <p className="mt-1.5 text-sm text-ink-muted">
                {t("marketing.pricingPreviewBody")}
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Button variant="secondary" size="md" asChild>
                <Link href="/pricing">{t("marketing.viewPricing")}</Link>
              </Button>
            </div>
          </div>
        </section>

        <NewsletterBanner locale={locale} />
      </main>

      <MarketingFooter locale={locale} />
    </div>
  );
}

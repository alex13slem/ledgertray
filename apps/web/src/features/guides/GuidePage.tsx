"use client";

import { Button, Icon, Panel } from "@ledgertray/ui";
import { useTranslations } from "next-intl";
import { getAppHref } from "@/config/brand";
import { MarketingFooter } from "@/features/marketing/MarketingFooter";
import { MarketingHeader } from "@/features/marketing/MarketingHeader";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import type { GuideDoc } from "./types";

export interface GuidePageProps {
  locale: AppLocale;
  guide: GuideDoc;
  relatedGuides: GuideDoc[];
}

export function GuidePage({ locale, guide, relatedGuides }: GuidePageProps) {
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

      <main id="main-content" className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6 sm:py-12">
        <nav aria-label="Breadcrumb" className="mb-5 flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
          <Link href="/" className="hover:text-ink hover:underline">
            {t("nav.home")}
          </Link>
          <span aria-hidden="true">/</span>
          <span className="text-ink-muted">{t("guides.breadcrumbLabel")}</span>
          <span aria-hidden="true">/</span>
          <span className="text-ink font-medium truncate max-w-[260px] sm:max-w-none">
            {guide.metaTitle}
          </span>
        </nav>

        <Panel
          className="bg-paper p-6 sm:p-8 text-start"
          style={{ boxShadow: "var(--shadow-paper)" }}
        >
          <header className="border-b border-line pb-5 space-y-3">
            <h1 className="text-balance text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              {guide.title}
            </h1>
            <p className="max-w-[68ch] text-sm leading-relaxed text-ink-muted sm:text-base">
              {guide.summary}
            </p>
            <p className="text-xs text-ink-muted">
              {guide.readTime} · {t("guides.updatedLabel")}: {guide.updatedDate}
            </p>
          </header>

          <article className="mt-6 space-y-7">
            {guide.sections.map((section) => (
              <section key={section.heading} className="space-y-3">
                <h2 className="text-lg font-semibold tracking-tight text-ink">
                  {section.heading}
                </h2>
                {section.paragraphs.map((paragraph, idx) => (
                  <p
                    key={idx}
                    className="max-w-[70ch] text-sm leading-relaxed text-ink-muted"
                  >
                    {paragraph}
                  </p>
                ))}
                {section.bullets && section.bullets.length > 0 ? (
                  <ul className="list-disc space-y-2 ps-5 text-sm leading-relaxed text-ink">
                    {section.bullets.map((bullet, idx) => (
                      <li key={idx} className="max-w-[68ch]">
                        {bullet}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {section.steps && section.steps.length > 0 ? (
                  <ol className="list-decimal space-y-2 ps-5 text-sm leading-relaxed text-ink">
                    {section.steps.map((step, idx) => (
                      <li key={idx} className="max-w-[68ch]">
                        {step}
                      </li>
                    ))}
                  </ol>
                ) : null}
                {section.downloads && section.downloads.length > 0 ? (
                  <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-2">
                    {section.downloads.map((dl) => (
                      <div
                        key={dl.href}
                        className="flex flex-col justify-between gap-3 rounded-[var(--radius-control)] border border-line bg-canvas p-3.5"
                      >
                        <div className="min-w-0 space-y-1 text-start">
                          <p className="text-sm font-semibold text-ink">
                            {dl.label}
                          </p>
                          <p className="text-xs leading-relaxed text-ink-muted">
                            {dl.meta}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <a
                            href={dl.href}
                            download
                            className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-accent/40 bg-paper px-2.5 py-1.5 text-[11px] font-medium text-accent transition-colors hover:border-accent hover:bg-surface"
                          >
                            <Icon name="download" className="size-3.5" />
                            <span>{dl.primaryLabel ?? t("guides.downloadCsvLabel")}</span>
                          </a>
                          {dl.secondaryHref && dl.secondaryLabel ? (
                            <a
                              href={dl.secondaryHref}
                              download
                              className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-line bg-paper px-2.5 py-1.5 text-[11px] font-medium text-ink-muted transition-colors hover:border-accent/50 hover:text-ink"
                            >
                              <Icon name="download" className="size-3.5" />
                              <span>{dl.secondaryLabel}</span>
                            </a>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}
                {section.externalLink ? (
                  <div className="pt-1">
                    <a
                      href={section.externalLink.href}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-accent underline underline-offset-2 hover:opacity-80"
                    >
                      <span>{section.externalLink.label}</span>
                      <Icon name="external-link" className="size-3" />
                    </a>
                  </div>
                ) : null}
                {section.internalLink ? (
                  <div className="pt-1">
                    <Link
                      href={section.internalLink.href}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-accent underline underline-offset-2 hover:opacity-80"
                    >
                      <span>{section.internalLink.label}</span>
                      <Icon name="arrow-right" className="size-3 rtl:rotate-180" />
                    </Link>
                  </div>
                ) : null}
                {section.code ? (
                  <pre
                    dir="ltr"
                    className="overflow-x-auto rounded-[var(--radius-control)] border border-line bg-canvas p-4 font-mono text-xs leading-relaxed text-ink"
                  >
                    {section.code}
                  </pre>
                ) : null}
              </section>
            ))}
          </article>

          <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-line pt-6">
            <Button variant="primary" size="md" asChild>
              <a href={appHref}>{t("marketing.heroPrimaryCta")}</a>
            </Button>
            <Button variant="secondary" size="md" asChild>
              <Link href="/demo">{t("marketing.heroSecondaryCta")}</Link>
            </Button>
            <Button variant="ghost" size="md" asChild>
              <a
                href="/samples/ledgertray-sample-report.pdf"
                target="_blank"
                rel="noreferrer"
              >
                <Icon name="file-text" className="size-4" />
                <span>{t("samplePdf.ctaLabel")}</span>
              </a>
            </Button>
          </div>
        </Panel>

        <section className="mt-8 space-y-3 text-start">
          <h2 className="text-sm font-semibold text-ink">
            {t("guides.moreGuidesTitle")}
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {relatedGuides.map((item) => (
              <Link
                key={item.slug}
                href={`/guides/${item.slug}`}
                className="group rounded-[var(--radius-pane)] border border-line bg-surface p-4 transition-colors hover:border-accent/50"
              >
                <p className="text-sm font-semibold text-ink group-hover:text-accent">
                  {item.metaTitle}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-ink-muted line-clamp-2">
                  {item.metaDescription}
                </p>
              </Link>
            ))}
          </div>
        </section>
      </main>

      <MarketingFooter locale={locale} />
    </div>
  );
}

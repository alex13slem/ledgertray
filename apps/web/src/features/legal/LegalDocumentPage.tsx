"use client";

import { Button, Icon, Panel, ThemeToggle, cn } from "@ledgertray/ui";
import { useTranslations } from "next-intl";
import { LocaleSwitcher } from "@/components/LocaleSwitcher";
import { useTheme } from "@/features/theme/ThemeProvider";
import { Link } from "@/i18n/navigation";
import { type AppLocale } from "@/i18n/routing";
import { LEGAL_CONTENT, type LegalDocKind } from "./legal-content";

export interface LegalDocumentPageProps {
  locale: AppLocale;
  kind: LegalDocKind;
}

export function LegalDocumentPage({ locale, kind }: LegalDocumentPageProps) {
  const t = useTranslations();
  const doc = LEGAL_CONTENT[locale][kind];
  const { theme, setTheme } = useTheme();

  return (
    <div className="flex min-h-svh flex-col bg-canvas">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-[var(--radius-control)] focus:bg-accent focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-accent-fg"
      >
        {t("nav.skipToContent")}
      </a>
      <header className="sticky top-0 z-20 border-b border-line bg-surface/95 backdrop-blur-sm">
        <div className="mx-auto flex min-h-14 max-w-4xl flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-6">
          <Button variant="ghost" size="sm" asChild className="px-1.5 shrink-0">
            <Link href="/">
              <Icon name="arrow-left" className="size-4 shrink-0 rtl:rotate-180" />
              <span className="truncate max-w-[140px] sm:max-w-none">{doc.backLabel}</span>
            </Link>
          </Button>

          <div className="flex items-center gap-1.5 shrink-0">
            <LocaleSwitcher locale={locale} size="xs" />

            <ThemeToggle
              value={theme}
              onChange={setTheme}
              compact
              labels={{
                group: t("theme.group"),
                light: t("theme.light"),
                dark: t("theme.dark"),
                system: t("theme.system"),
              }}
            />
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6">
        <div className="mb-5 flex flex-wrap items-center gap-2">
          <Link
            href="/privacy"
            className={cn(
              "rounded-[var(--radius-control)] border px-3 py-1.5 text-xs font-medium transition-colors",
              kind === "privacy"
                ? "border-accent bg-accent text-accent-fg"
                : "border-line bg-surface text-ink-muted hover:text-ink",
            )}
          >
            {doc.switchPrivacyLabel}
          </Link>
          <Link
            href="/terms"
            className={cn(
              "rounded-[var(--radius-control)] border px-3 py-1.5 text-xs font-medium transition-colors",
              kind === "terms"
                ? "border-accent bg-accent text-accent-fg"
                : "border-line bg-surface text-ink-muted hover:text-ink",
            )}
          >
            {doc.switchTermsLabel}
          </Link>
          <Link
            href="/refunds"
            className={cn(
              "rounded-[var(--radius-control)] border px-3 py-1.5 text-xs font-medium transition-colors",
              kind === "refunds"
                ? "border-accent bg-accent text-accent-fg"
                : "border-line bg-surface text-ink-muted hover:text-ink",
            )}
          >
            {doc.switchRefundsLabel}
          </Link>
        </div>

        <Panel
          className="bg-paper p-6 sm:p-8"
          style={{ boxShadow: "var(--shadow-paper)" }}
        >
          <div className="border-b border-line pb-5 text-start">
            <h1 className="text-2xl font-semibold tracking-tight text-ink">
              {doc.title}
            </h1>
            <p className="mt-2 max-w-[68ch] text-sm leading-relaxed text-ink-muted">
              {doc.subtitle}
            </p>
            <p className="mt-3 text-xs text-ink-muted">
              {doc.updatedLabel}: {doc.updatedDate}
            </p>
          </div>

          <section className="mt-5 rounded-[var(--radius-control)] border border-line bg-canvas p-4 text-start">
            <h2 className="text-xs font-semibold text-ink">
              {doc.controllerTitle}
            </h2>
            <ul className="mt-2 space-y-1 text-xs leading-relaxed text-ink-muted">
              {doc.controllerLines.map((line) => (
                <li key={line} dir="auto">
                  {line}
                </li>
              ))}
            </ul>
          </section>

          <div className="mt-6 space-y-6 text-start">
            {doc.sections.map((section) => (
              <section key={section.heading} className="space-y-2">
                <h2 className="text-base font-semibold text-ink">
                  {section.heading}
                </h2>
                {section.body.map((paragraph, idx) => (
                  <p
                    key={idx}
                    className="max-w-[70ch] text-sm leading-relaxed text-ink-muted"
                  >
                    {paragraph}
                  </p>
                ))}
              </section>
            ))}
          </div>
        </Panel>
      </main>
    </div>
  );
}

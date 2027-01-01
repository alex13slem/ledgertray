"use client";

import { Button, Icon, Popover, ThemeToggle } from "@ledgertray/ui";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { BrandMark } from "@/components/BrandMark";
import { LocaleSwitcher } from "@/components/LocaleSwitcher";
import { getAppHref } from "@/config/brand";
import { useTheme } from "@/features/theme/ThemeProvider";
import { Link, usePathname } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";

export function MarketingHeader({ locale }: { locale: AppLocale }) {
  const t = useTranslations();
  const pathname = usePathname();
  const isHome = pathname === "/";
  const { theme, setTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const appHref = getAppHref(locale, "app");

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link
            href="/"
            className="flex items-center gap-2 rounded-[var(--radius-control)] py-0.5 text-ink"
          >
            <BrandMark />
            <span
              translate="no"
              className="text-sm font-semibold tracking-tight text-ink"
            >
              {t("brand.name")}
            </span>
          </Link>

          <nav
            aria-label={t("nav.primaryNav")}
            className="hidden items-center gap-5 text-xs font-medium text-ink-muted md:flex"
          >
            {isHome ? (
              <a href="#how" className="hover:text-ink transition-colors">
                {t("nav.features")}
              </a>
            ) : (
              <Link href="/#how" className="hover:text-ink transition-colors">
                {t("nav.features")}
              </Link>
            )}
            <Link href="/pricing" className="hover:text-ink transition-colors">
              {t("nav.pricing")}
            </Link>
            <Link href="/demo" className="hover:text-ink transition-colors">
              {t("nav.demo")}
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <LocaleSwitcher locale={locale} className="hidden sm:inline-flex" />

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

          <Button variant="primary" size="sm" asChild>
            <a href={appHref}>{t("nav.openApp")}</a>
          </Button>

          <div className="md:hidden">
            <Popover
              open={menuOpen}
              onOpenChange={setMenuOpen}
              placement="bottom-end"
              contentClassName="w-64 space-y-3"
              trigger={
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={t("nav.menu")}
                  className="w-8 px-0 text-ink"
                >
                  <Icon name="menu" className="size-4" />
                </Button>
              }
            >
              <nav aria-label={t("nav.primaryNav")} className="flex flex-col gap-1">
                {isHome ? (
                  <a
                    href="#how"
                    onClick={() => setMenuOpen(false)}
                    className="rounded-[var(--radius-control)] px-2.5 py-2 text-xs font-medium text-ink hover:bg-subtle"
                  >
                    {t("nav.features")}
                  </a>
                ) : (
                  <Link
                    href="/#how"
                    onClick={() => setMenuOpen(false)}
                    className="rounded-[var(--radius-control)] px-2.5 py-2 text-xs font-medium text-ink hover:bg-subtle"
                  >
                    {t("nav.features")}
                  </Link>
                )}
                <Link
                  href="/pricing"
                  onClick={() => setMenuOpen(false)}
                  className="rounded-[var(--radius-control)] px-2.5 py-2 text-xs font-medium text-ink hover:bg-subtle"
                >
                  {t("nav.pricing")}
                </Link>
                <Link
                  href="/demo"
                  onClick={() => setMenuOpen(false)}
                  className="rounded-[var(--radius-control)] px-2.5 py-2 text-xs font-medium text-ink hover:bg-subtle"
                >
                  {t("nav.demo")}
                </Link>
              </nav>

              <div className="space-y-1.5 border-t border-line pt-3 sm:hidden">
                <p className="text-[11px] font-medium text-ink-muted text-start">
                  {t("nav.language")}
                </p>
                <LocaleSwitcher
                  locale={locale}
                  size="xs"
                  fullWidth
                  onSwitched={() => setMenuOpen(false)}
                />
              </div>
            </Popover>
          </div>
        </div>
      </div>
    </header>
  );
}

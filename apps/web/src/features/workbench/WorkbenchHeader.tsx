"use client";

import { Button, Icon, Popover, ThemeToggle, cn } from "@ledgertray/ui";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { BrandMark } from "@/components/BrandMark";
import { LocaleSwitcher } from "@/components/LocaleSwitcher";
import { getSiteHref } from "@/config/brand";
import { getAppHref } from "@/config/brand";
import { usePwaInstall } from "@/features/pwa/PwaInstallProvider";
import { useTheme } from "@/features/theme/ThemeProvider";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import type { WorkbenchMode } from "./api";

export interface WorkbenchHeaderProps {
  locale: AppLocale;
  mode: WorkbenchMode;
  userEmail?: string;
  hasGoogleConnected: boolean;
  hasAiConnected: boolean;
  canExport: boolean;
  onOpenExport: () => void;
  onOpenConnections: () => void;
  onBrandClick: () => void;
  onReset: () => void;
  onSettingsOpenChange?: (open: boolean) => void;
  onOpenFeedback: () => void;
  onOpenDeleteAccount?: () => void;
  onLogout?: () => void;
}

export function WorkbenchHeader({
  locale,
  mode,
  userEmail,
  hasGoogleConnected,
  hasAiConnected,
  canExport,
  onOpenExport,
  onOpenConnections,
  onBrandClick,
  onReset,
  onSettingsOpenChange,
  onOpenFeedback,
  onOpenDeleteAccount,
  onLogout,
}: WorkbenchHeaderProps) {
  const t = useTranslations();
  const { theme, setTheme } = useTheme();
  const { canInstall, triggerInstall } = usePwaInstall();
  const [settingsOpen, setSettingsOpen] = useState(false);

  const handleSettingsOpenChange = (open: boolean) => {
    setSettingsOpen(open);
    onSettingsOpenChange?.(open);
  };

  const allReady =
    mode === "demo" ? hasAiConnected : hasGoogleConnected && hasAiConnected;
  const dotHint =
    mode === "demo"
      ? hasAiConnected
        ? t("connections.sandboxPreviewBadge")
        : t("connections.aiMissingHint")
      : allReady
        ? t("nav.connectionsReadyHint")
        : hasGoogleConnected && !hasAiConnected
          ? t("connections.aiMissingHint")
          : t("nav.connectionsSetupHint");

  const brandContent = (
    <>
      <BrandMark />
      <div className="min-w-0">
        <span
          translate="no"
          className="block text-sm font-semibold leading-tight tracking-tight"
        >
          {t("brand.name")}
        </span>
        <span className="hidden text-[11px] leading-tight text-ink-muted sm:block">
          {userEmail || t("brand.subtitle")}
        </span>
      </div>
    </>
  );

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur-sm">
      {mode === "demo" ? (
        <div className="border-b border-review/30 bg-review-bg px-3 py-1.5 text-[11px] font-medium text-review">
          <div className="mx-auto flex max-w-[1480px] flex-wrap items-center justify-between gap-2 sm:px-2">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <Link
                href="/"
                className="inline-flex items-center gap-1 font-semibold hover:opacity-80"
              >
                <Icon name="arrow-left" className="size-3 rtl:rotate-180" />
                <span>{t("demo.backToSite")}</span>
              </Link>
              <span
                aria-hidden="true"
                className="hidden h-3 w-px bg-review/30 sm:inline-block"
              />
              <span>{t("demo.ribbon")}</span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onReset}
                className="inline-flex items-center gap-1 font-medium hover:opacity-80 cursor-pointer"
              >
                <Icon name="rotate-ccw" className="size-3" />
                <span>{t("inspector.resetDemo")}</span>
              </button>
              <a
                href={getAppHref(locale, "app")}
                className="font-semibold underline underline-offset-2 hover:opacity-80"
              >
                {t("demo.switchToLive")}
              </a>
            </div>
          </div>
        </div>
      ) : null}

      <div className="mx-auto flex h-[54px] max-w-[1480px] items-center justify-between gap-2 px-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          {mode === "demo" ? (
            <Link
              href="/"
              title={t("demo.backToSite")}
              className="flex shrink-0 items-center gap-2 rounded-[var(--radius-control)] py-0.5 text-ink text-start hover:opacity-85"
            >
              {brandContent}
            </Link>
          ) : (
            <button
              type="button"
              onClick={onBrandClick}
              className="flex shrink-0 items-center gap-2 rounded-[var(--radius-control)] py-0.5 text-ink text-start cursor-pointer hover:opacity-85"
            >
              {brandContent}
            </button>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {canExport ? (
            <Button
              variant="ghost"
              size="sm"
              aria-label={t("nav.exportReport")}
              title={t("nav.exportReport")}
              onClick={onOpenExport}
              className="px-2 text-ink"
            >
              <Icon name="download" className="size-3.5" />
              <span className="hidden md:inline">{t("nav.exportReport")}</span>
            </Button>
          ) : null}

          <Button
            variant="secondary"
            size="sm"
            aria-label={t("nav.connections")}
            title={dotHint}
            onClick={onOpenConnections}
            className="hidden px-2.5 xl:inline-flex"
          >
            <span
              aria-hidden="true"
              className={cn(
                "size-2 shrink-0 rounded-full",
                allReady ? "bg-approved" : "bg-review",
              )}
            />
            <span>{t("nav.connections")}</span>
          </Button>

          <Popover
            open={settingsOpen}
            onOpenChange={handleSettingsOpenChange}
            placement="bottom-end"
            contentClassName="space-y-3"
            trigger={
              <Button
                variant="ghost"
                size="sm"
                aria-label={t("nav.settings")}
                title={t("nav.settings")}
                className="w-8 px-0 text-ink"
              >
                <Icon name="settings" className="size-4" />
              </Button>
            }
          >
            <div className="space-y-1.5">
              <p className="font-medium text-ink-muted text-start">
                {t("nav.language")}
              </p>
              <LocaleSwitcher
                locale={locale}
                size="xs"
                fullWidth
                onSwitched={() => handleSettingsOpenChange(false)}
              />
            </div>

            <div className="space-y-1.5">
              <p className="font-medium text-ink-muted text-start">
                {t("theme.group")}
              </p>
              <ThemeToggle
                value={theme}
                onChange={setTheme}
                labels={{
                  group: t("theme.group"),
                  light: t("theme.light"),
                  dark: t("theme.dark"),
                  system: t("theme.system"),
                }}
              />
            </div>

            {mode === "live" && canInstall ? (
              <div className="border-t border-line pt-2.5">
                <button
                  type="button"
                  onClick={() => {
                    handleSettingsOpenChange(false);
                    void triggerInstall();
                  }}
                  className="flex w-full items-center gap-2 rounded-[var(--radius-control)] px-2 py-1.5 text-start text-xs font-medium text-ink hover:bg-subtle cursor-pointer"
                >
                  <Icon name="smartphone" className="size-3.5 text-accent" />
                  <span>{t("pwa.installApp")}</span>
                </button>
              </div>
            ) : null}

            <div className="border-t border-line pt-2.5 space-y-1">
              <button
                type="button"
                onClick={() => {
                  handleSettingsOpenChange(false);
                  onOpenFeedback();
                }}
                className="flex w-full items-center gap-2 rounded-[var(--radius-control)] px-2 py-1.5 text-start text-xs font-medium text-ink hover:bg-subtle cursor-pointer"
              >
                <Icon name="message-square" className="size-3.5 text-accent" />
                <span>{t("feedback.menuLabel")}</span>
              </button>

              {mode === "live" && onLogout ? (
                <button
                  type="button"
                  onClick={() => {
                    handleSettingsOpenChange(false);
                    onLogout();
                  }}
                  className="flex w-full items-center gap-2 rounded-[var(--radius-control)] px-2 py-1.5 text-start text-xs font-medium text-ink hover:bg-subtle cursor-pointer"
                >
                  <Icon name="log-out" className="size-3.5 text-ink-muted" />
                  <span>{t("nav.logout")}</span>
                </button>
              ) : null}

              {mode === "live" && onOpenDeleteAccount ? (
                <button
                  type="button"
                  onClick={() => {
                    handleSettingsOpenChange(false);
                    onOpenDeleteAccount();
                  }}
                  className="flex w-full items-center gap-2 rounded-[var(--radius-control)] px-2 py-1.5 text-start text-xs font-medium text-rejected hover:bg-rejected-bg cursor-pointer"
                >
                  <Icon name="trash-2" className="size-3.5" />
                  <span>{t("deleteAccount.menuLabel")}</span>
                </button>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5 text-[11px] text-ink-muted">
              <a
                href={getSiteHref(locale)}
                onClick={() => handleSettingsOpenChange(false)}
                className="hover:text-ink hover:underline"
              >
                {t("nav.home")}
              </a>
              <Link
                href="/privacy"
                onClick={() => handleSettingsOpenChange(false)}
                className="hover:text-ink hover:underline"
              >
                {t("nav.privacy")}
              </Link>
              <Link
                href="/terms"
                onClick={() => handleSettingsOpenChange(false)}
                className="hover:text-ink hover:underline"
              >
                {t("nav.terms")}
              </Link>
              <Link
                href="/refunds"
                onClick={() => handleSettingsOpenChange(false)}
                className="hover:text-ink hover:underline"
              >
                {t("nav.refunds")}
              </Link>
            </div>
          </Popover>
        </div>
      </div>
    </header>
  );
}

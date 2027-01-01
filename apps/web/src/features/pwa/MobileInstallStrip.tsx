"use client";

import { Button, Icon } from "@ledgertray/ui";
import { useTranslations } from "next-intl";
import { usePwaInstall } from "./PwaInstallProvider";

export interface MobileInstallStripProps {
  onInstalled?: () => void;
}

export function MobileInstallStrip({ onInstalled }: MobileInstallStripProps) {
  const t = useTranslations();
  const { canInstall, stripDismissed, triggerInstall, dismissStrip } =
    usePwaInstall();

  if (!canInstall || stripDismissed) return null;

  const handleInstall = async () => {
    const result = await triggerInstall();
    if (result === "accepted") onInstalled?.();
  };

  return (
    <div
      role="region"
      aria-label={t("pwa.installApp")}
      className="mt-3 flex items-center justify-between gap-2 rounded-[var(--radius-pane)] border border-line bg-surface px-3.5 py-2.5 text-xs xl:hidden"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <Icon name="smartphone" className="size-4 shrink-0 text-accent" />
        <span className="truncate font-medium text-ink text-start">
          {t("pwa.mobileStripText")}
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void handleInstall()}
        >
          {t("pwa.installShort")}
        </Button>
        <button
          type="button"
          onClick={dismissStrip}
          aria-label={t("nav.dismiss")}
          className="inline-flex size-7 items-center justify-center rounded-[var(--radius-control)] text-ink-muted hover:bg-subtle hover:text-ink cursor-pointer"
        >
          <Icon name="x" className="size-3.5" />
        </button>
      </div>
    </div>
  );
}

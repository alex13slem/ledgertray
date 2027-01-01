"use client";

import { Badge, Button, Icon } from "@ledgertray/ui";
import { useTranslations } from "next-intl";
import { usePwaInstall } from "./PwaInstallProvider";

export interface PwaInstallCardProps {
  onInstalled?: () => void;
}

export function PwaInstallCard({ onInstalled }: PwaInstallCardProps) {
  const t = useTranslations();
  const { isInstalled, canInstall, triggerInstall } = usePwaInstall();

  const handleInstall = async () => {
    const result = await triggerInstall();
    if (result === "accepted") onInstalled?.();
  };

  return (
    <div className="space-y-2.5 rounded-[var(--radius-control)] border border-line bg-canvas p-3.5 text-start">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
          <Icon name="smartphone" className="size-4 text-accent" />
          <span>{t("pwa.phoneAppTitle")}</span>
        </span>
        <Badge tone="approved">
          {isInstalled ? t("pwa.installedBadge") : t("connections.emailFreeBadge")}
        </Badge>
      </div>
      <p className="text-ink-muted leading-relaxed">
        {t("pwa.phoneAppSubtitle")}
      </p>
      {isInstalled ? null : canInstall ? (
        <div>
          <Button
            variant="primary"
            size="sm"
            onClick={() => void handleInstall()}
          >
            <Icon name="smartphone" className="size-3.5" />
            <span>{t("pwa.installApp")}</span>
          </Button>
        </div>
      ) : (
        <p className="text-[11px] text-ink-muted">{t("pwa.phoneAppHint")}</p>
      )}
    </div>
  );
}

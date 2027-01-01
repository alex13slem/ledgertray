"use client";

import { Icon } from "@ledgertray/ui";
import { useTranslations } from "next-intl";
import { toBcp47, type AppLocale } from "@/i18n/routing";
import { formatDate, type DemoInvoice } from "./demo-data";

export interface InvoiceHistoryPanelProps {
  invoice: DemoInvoice;
  locale: AppLocale;
}

export function InvoiceHistoryPanel({
  invoice,
  locale,
}: InvoiceHistoryPanelProps) {
  const t = useTranslations();
  const bcp47 = toBcp47(locale);

  return (
    <div className="space-y-4">
      {invoice.driveFolderPath ? (
        <div className="space-y-1 border-b border-line pb-3 text-xs text-start">
          <p className="inline-flex items-center gap-1.5 text-ink-muted">
            <Icon name="folder-open" className="size-3.5" />
            <span>{t("connections.googleTab")}</span>
          </p>
          <p className="break-all font-mono text-[11px] text-ink" dir="ltr">
            {invoice.driveFolderPath}
          </p>
        </div>
      ) : null}

      <div>
        <h3 className="text-xs font-semibold text-ink text-start">
          {t("inspector.auditTitle")}
        </h3>
        {invoice.audit.length === 0 ? (
          <p className="mt-2 text-xs text-ink-muted">{t("inspector.noAudit")}</p>
        ) : (
          <ul className="mt-1.5 divide-y divide-line border-y border-line">
            {invoice.audit.map((entry) => {
              const channelKey =
                entry.channel === "telegram" || entry.channel === "whatsapp"
                  ? entry.channel
                  : "web";
              return (
                <li key={entry.id} className="space-y-1 py-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                      {entry.outcome === "denied" ? (
                        <Icon name="shield-alert" className="size-3.5 text-rejected" />
                      ) : (
                        <Icon name="check-circle-2" className="size-3.5 text-approved" />
                      )}
                      <span>{t(`channels.${channelKey}`)}</span>
                    </span>
                    <span className="text-[11px] text-ink-muted tabular-nums">
                      {formatDate(entry.timestamp.slice(0, 10), bcp47)}
                    </span>
                  </div>
                  <p className="text-ink-muted text-start">
                    {entry.action[locale] ?? entry.action.en}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

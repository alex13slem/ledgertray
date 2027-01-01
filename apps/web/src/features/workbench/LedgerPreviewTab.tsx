"use client";

import {
  Badge,
  BidiText,
  TabsContent,
  TabsList,
  TabsRoot,
  TabsTrigger,
} from "@ledgertray/ui";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import type { LedgerPreviewData, WorkbenchMode } from "./api";
import { formatMoney, type CurrencyCode } from "./demo-data";

export interface LedgerPreviewTabProps {
  preview: LedgerPreviewData | undefined;
  bcp47: string;
  mode: WorkbenchMode;
}

export function LedgerPreviewTab({ preview, bcp47, mode }: LedgerPreviewTabProps) {
  const t = useTranslations();
  const [ledgerSubTab, setLedgerSubTab] = useState("invoices");

  const summaryByMonthCurrency = useMemo(() => {
    const map = new Map<
      string,
      { month: string; currency: string; count: number; approved: number; tax: number }
    >();
    for (const row of preview?.rows ?? []) {
      if (row.status !== "approved") continue;
      const month = (row.invoiceDate || row.dueDate || "").slice(0, 7) || "—";
      const key = `${month}::${row.currency}`;
      const cur = map.get(key) ?? {
        month,
        currency: row.currency,
        count: 0,
        approved: 0,
        tax: 0,
      };
      cur.count += 1;
      cur.approved += row.amountMillis;
      cur.tax += row.taxMillis ?? 0;
      map.set(key, cur);
    }
    return [...map.values()].sort(
      (a, b) =>
        b.month.localeCompare(a.month) || a.currency.localeCompare(b.currency),
    );
  }, [preview?.rows]);

  const badgeLabel = preview?.isLive
    ? t("connections.liveConnectedBadge")
    : mode === "demo"
      ? t("connections.sandboxPreviewBadge")
      : t("connections.notConnectedBadge");

  return (
    <div className="space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 text-start">
        <p className="text-ink-muted font-medium">
          {preview?.spreadsheetName ?? "LedgerTray Ledger"}
        </p>
        <Badge tone={preview?.isLive ? "approved" : "neutral"}>{badgeLabel}</Badge>
      </div>

      <p className="rounded-[var(--radius-control)] border border-line bg-canvas px-3 py-2 text-[11px] text-ink-muted text-start">
        {t("ledgerPreview.folderCaption")}
      </p>

      <TabsRoot
        value={ledgerSubTab}
        onValueChange={(details) => setLedgerSubTab(details.value)}
      >
        <TabsList>
          <TabsTrigger value="invoices" className="text-xs">
            {t("ledgerPreview.invoicesTab")}
          </TabsTrigger>
          <TabsTrigger value="summary" className="text-xs">
            {t("ledgerPreview.summaryTab")}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="invoices" className="pt-2.5">
          <div className="max-h-56 overflow-auto rounded-[var(--radius-control)] border border-line bg-paper">
            <table className="w-full min-w-[480px] border-collapse text-[11px]">
              <thead className="bg-accent text-accent-fg">
                <tr>
                  <th className="px-2.5 py-1.5 text-start font-medium">
                    {t("ledgerPreview.colNumber")}
                  </th>
                  <th className="px-2.5 py-1.5 text-start font-medium">
                    {t("ledgerPreview.colVendor")}
                  </th>
                  <th className="px-2.5 py-1.5 text-start font-medium">
                    {t("ledgerPreview.colTaxId")}
                  </th>
                  <th className="px-2.5 py-1.5 text-end font-medium">
                    {t("ledgerPreview.colTotal")}
                  </th>
                  <th className="px-2.5 py-1.5 text-start font-medium">
                    {t("ledgerPreview.colStatus")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {(preview?.rows ?? []).length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-2.5 py-6 text-center text-ink-muted"
                    >
                      {t("queue.empty")}
                    </td>
                  </tr>
                ) : (
                  (preview?.rows ?? []).map((row) => (
                    <tr key={row.id}>
                      <td className="px-2.5 py-1.5 text-ink">
                        <BidiText mono>{row.invoiceNumber}</BidiText>
                      </td>
                      <td className="px-2.5 py-1.5 text-ink">
                        <BidiText dir="auto">{row.vendorName}</BidiText>
                      </td>
                      <td className="px-2.5 py-1.5 text-ink-muted">
                        <BidiText mono>{row.supplierTaxId ?? "-"}</BidiText>
                      </td>
                      <td className="px-2.5 py-1.5 text-end text-ink tabular-nums">
                        <BidiText mono>
                          {formatMoney(
                            row.amountMillis,
                            row.currency as CurrencyCode,
                            bcp47,
                          )}
                        </BidiText>
                      </td>
                      <td className="px-2.5 py-1.5 text-ink-muted">
                        {t(`status.${row.status}`)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </TabsContent>

        <TabsContent value="summary" className="pt-2.5">
          <div className="max-h-56 overflow-auto rounded-[var(--radius-control)] border border-line bg-paper">
            <table className="w-full min-w-[400px] border-collapse text-[11px]">
              <thead className="bg-accent text-accent-fg">
                <tr>
                  <th className="px-2.5 py-1.5 text-start font-medium">
                    {t("ledgerPreview.colMonth")}
                  </th>
                  <th className="px-2.5 py-1.5 text-start font-medium">
                    {t("inspector.currency")}
                  </th>
                  <th className="px-2.5 py-1.5 text-end font-medium">
                    {t("ledgerPreview.colCount")}
                  </th>
                  <th className="px-2.5 py-1.5 text-end font-medium">
                    {t("ledgerPreview.colTax")}
                  </th>
                  <th className="px-2.5 py-1.5 text-end font-medium">
                    {t("ledgerPreview.colApproved")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {summaryByMonthCurrency.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-2.5 py-6 text-center text-ink-muted"
                    >
                      {t("queue.empty")}
                    </td>
                  </tr>
                ) : (
                  summaryByMonthCurrency.map((bucket) => (
                    <tr key={`${bucket.month}-${bucket.currency}`}>
                      <td className="px-2.5 py-1.5 font-mono text-ink-muted">
                        {bucket.month}
                      </td>
                      <td className="px-2.5 py-1.5 font-medium text-ink">
                        <BidiText mono>{bucket.currency}</BidiText>
                      </td>
                      <td className="px-2.5 py-1.5 text-end font-mono text-ink-muted tabular-nums">
                        {bucket.count}
                      </td>
                      <td className="px-2.5 py-1.5 text-end text-ink-muted tabular-nums">
                        <BidiText mono>
                          {formatMoney(bucket.tax, bucket.currency as CurrencyCode, bcp47)}
                        </BidiText>
                      </td>
                      <td className="px-2.5 py-1.5 text-end text-approved tabular-nums">
                        <BidiText mono>
                          {formatMoney(bucket.approved, bucket.currency as CurrencyCode, bcp47)}
                        </BidiText>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </TabsContent>
      </TabsRoot>
    </div>
  );
}

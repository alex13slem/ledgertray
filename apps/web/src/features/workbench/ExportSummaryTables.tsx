"use client";

import { BidiText } from "@ledgertray/ui";
import { useTranslations } from "next-intl";
import type { AccountantExportResponse } from "./api";
import { formatMoney, formatTaxRateBps } from "./demo-data";

export interface ExportSummaryTablesProps {
  report: AccountantExportResponse;
  bcp47: string;
}

export function ExportSummaryTables({
  report,
  bcp47,
}: ExportSummaryTablesProps) {
  const t = useTranslations();

  if (report.summary.byCurrency.length === 0) {
    return (
      <p className="rounded-[var(--radius-control)] border border-line bg-canvas p-5 text-center text-ink-muted">
        {t("exportModal.emptyPeriod")}
      </p>
    );
  }

  const isVatRegistered = report.meta?.vatRegistered !== false;
  const cc = report.meta?.countryCode;
  const taxColLabel =
    (cc && t.has(`taxLabels.${cc}`) ? t(`taxLabels.${cc}`) : report.meta?.taxLabel) ||
    t("exportModal.vatCol");

  return (
    <>
      <div className="overflow-x-auto rounded-[var(--radius-control)] border border-line">
        <table className="w-full text-start text-xs">
          <thead className="bg-canvas text-ink-muted">
            <tr>
              <th className="px-3 py-2 font-medium text-start">
                {t("exportModal.currencyCol")}
              </th>
              <th className="px-3 py-2 font-medium text-end">
                {t("exportModal.countCol")}
              </th>
              {isVatRegistered ? (
                <>
                  <th className="px-3 py-2 font-medium text-end">
                    {t("exportModal.netCol")}
                  </th>
                  <th className="px-3 py-2 font-medium text-end">{taxColLabel}</th>
                </>
              ) : null}
              <th className="px-3 py-2 font-medium text-end">
                {t("exportModal.totalCol")}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line bg-surface">
            {report.summary.byCurrency.map((row) => (
              <tr key={row.currency}>
                <td className="px-3 py-2 font-mono font-semibold text-ink">
                  {row.currency}
                </td>
                <td className="px-3 py-2 text-end tabular-nums text-ink-muted">
                  {row.count}
                </td>
                {isVatRegistered ? (
                  <>
                    <td className="px-3 py-2 text-end">
                      <BidiText mono className="tabular-nums text-ink">
                        {formatMoney(row.subtotalMillis, row.currency, bcp47)}
                      </BidiText>
                    </td>
                    <td className="px-3 py-2 text-end">
                      <BidiText mono className="tabular-nums text-ink-muted">
                        {formatMoney(row.taxMillis, row.currency, bcp47)}
                      </BidiText>
                    </td>
                  </>
                ) : null}
                <td className="px-3 py-2 text-end">
                  <BidiText mono className="font-semibold tabular-nums text-ink">
                    {formatMoney(row.totalMillis, row.currency, bcp47)}
                  </BidiText>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {isVatRegistered && report.summary.byTaxRate.length > 0 ? (
        <div className="space-y-1.5">
          <h3 className="text-[11px] font-semibold text-ink-muted text-start">
            {t("exportModal.taxByRate", { tax: taxColLabel })}
          </h3>
          <div className="overflow-x-auto rounded-[var(--radius-control)] border border-line">
            <table className="w-full text-start text-xs">
              <thead className="bg-canvas text-ink-muted">
                <tr>
                  <th className="px-3 py-1.5 font-medium text-start">
                    {t("exportModal.currencyCol")}
                  </th>
                  <th className="px-3 py-1.5 font-medium text-end">
                    {t("exportModal.rateCol")}
                  </th>
                  <th className="px-3 py-1.5 font-medium text-end">
                    {t("exportModal.countCol")}
                  </th>
                  <th className="px-3 py-1.5 font-medium text-end">
                    {t("exportModal.netCol")}
                  </th>
                  <th className="px-3 py-1.5 font-medium text-end">
                    {taxColLabel}
                  </th>
                  <th className="px-3 py-1.5 font-medium text-end">
                    {t("exportModal.totalCol")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line bg-surface">
                {report.summary.byTaxRate.map((row) => (
                  <tr key={`${row.currency}-${row.taxRateBps}`}>
                    <td className="px-3 py-1.5 font-mono font-medium text-ink">
                      {row.currency}
                    </td>
                    <td className="px-3 py-1.5 text-end font-mono tabular-nums text-ink-muted">
                      {formatTaxRateBps(row.taxRateBps)}
                    </td>
                    <td className="px-3 py-1.5 text-end tabular-nums text-ink-muted">
                      {row.count}
                    </td>
                    <td className="px-3 py-1.5 text-end">
                      <BidiText mono className="tabular-nums text-ink">
                        {formatMoney(row.subtotalMillis, row.currency, bcp47)}
                      </BidiText>
                    </td>
                    <td className="px-3 py-1.5 text-end">
                      <BidiText mono className="tabular-nums text-ink-muted">
                        {formatMoney(row.taxMillis, row.currency, bcp47)}
                      </BidiText>
                    </td>
                    <td className="px-3 py-1.5 text-end">
                      <BidiText mono className="font-semibold tabular-nums text-ink">
                        {formatMoney(row.totalMillis, row.currency, bcp47)}
                      </BidiText>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {report.summary.byCategory && report.summary.byCategory.length > 0 ? (
        <div className="space-y-1.5">
          <h3 className="text-[11px] font-semibold text-ink-muted text-start">
            {t("exportModal.categorySummary")}
          </h3>
          <div className="overflow-x-auto rounded-[var(--radius-control)] border border-line">
            <table className="w-full text-start text-xs">
              <thead className="bg-canvas text-ink-muted">
                <tr>
                  <th className="px-3 py-1.5 font-medium text-start">
                    {t("exportModal.categoryCol")}
                  </th>
                  <th className="px-3 py-1.5 font-medium text-start">
                    {t("exportModal.currencyCol")}
                  </th>
                  <th className="px-3 py-1.5 font-medium text-end">
                    {t("exportModal.countCol")}
                  </th>
                  <th className="px-3 py-1.5 font-medium text-end">
                    {t("exportModal.totalCol")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line bg-surface">
                {report.summary.byCategory.map((row) => (
                  <tr key={`${row.currency}-${row.category}`}>
                    <td className="px-3 py-1.5 text-ink">
                      {t.has(`categories.${row.category}`)
                        ? t(`categories.${row.category}`)
                        : row.category}
                    </td>
                    <td className="px-3 py-1.5 font-mono text-ink-muted">
                      {row.currency}
                    </td>
                    <td className="px-3 py-1.5 text-end tabular-nums text-ink-muted">
                      {row.count}
                    </td>
                    <td className="px-3 py-1.5 text-end">
                      <BidiText mono className="font-semibold tabular-nums text-ink">
                        {formatMoney(row.totalMillis, row.currency, bcp47)}
                      </BidiText>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </>
  );
}

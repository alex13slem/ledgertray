import {
  neutralizeSpreadsheetFormula,
  resolveSubtotalMillis,
  type AccountantCategoryBucket,
  type AccountantCurrencyTotal,
  type AccountantSummary,
  type AccountantTaxBucket,
} from "@ledgertray/shared";
import type { StoredInvoice } from "./demo-store";
import { bpsToPercent, millisToNumber } from "./money";

export {
  resolveSubtotalMillis,
  type AccountantCategoryBucket,
  type AccountantCurrencyTotal,
  type AccountantSummary,
  type AccountantTaxBucket,
};

export const filterInvoicesForPeriod = (
  invoices: StoredInvoice[],
  filters: {
    fromDate?: string;
    toDate?: string;
    status?: "all" | "approved" | "in_review" | "returned";
    category?: string;
  },
): StoredInvoice[] =>
  invoices.filter((inv) => {
    const docDate = (inv.invoiceDate || inv.dueDate || "").slice(0, 10);
    if (filters.status && filters.status !== "all" && inv.status !== filters.status) {
      return false;
    }
    if (filters.category && inv.category !== filters.category) {
      return false;
    }
    if (filters.fromDate && docDate < filters.fromDate) {
      return false;
    }
    if (filters.toDate && docDate > filters.toDate) {
      return false;
    }
    return true;
  });

export const buildAccountantSummary = (
  invoices: StoredInvoice[],
  options?: { vatRegistered?: boolean },
): AccountantSummary => {
  const isVatRegistered = options?.vatRegistered !== false;
  const byStatus = { approved: 0, in_review: 0, returned: 0 };
  const currencyMap = new Map<string, AccountantCurrencyTotal>();
  const taxMap = new Map<string, AccountantTaxBucket>();
  const categoryMap = new Map<string, AccountantCategoryBucket>();

  for (const inv of invoices) {
    byStatus[inv.status] += 1;
    const total = inv.amountMillis;
    const sub = isVatRegistered ? resolveSubtotalMillis(inv) : total;
    const tax = isVatRegistered ? (inv.taxMillis ?? 0) : 0;
    const rate = isVatRegistered ? (inv.taxRateBps ?? 0) : 0;

    const cBucket = currencyMap.get(inv.currency) ?? {
      currency: inv.currency,
      count: 0,
      subtotalMillis: 0,
      taxMillis: 0,
      totalMillis: 0,
    };
    cBucket.count += 1;
    cBucket.subtotalMillis += sub;
    cBucket.taxMillis += tax;
    cBucket.totalMillis += total;
    currencyMap.set(inv.currency, cBucket);

    if (isVatRegistered) {
      const taxKey = `${inv.currency}::${rate}`;
      const tBucket = taxMap.get(taxKey) ?? {
        currency: inv.currency,
        taxRateBps: rate,
        count: 0,
        subtotalMillis: 0,
        taxMillis: 0,
        totalMillis: 0,
      };
      tBucket.count += 1;
      tBucket.subtotalMillis += sub;
      tBucket.taxMillis += tax;
      tBucket.totalMillis += total;
      taxMap.set(taxKey, tBucket);
    }

    const catKey = `${inv.currency}::${inv.category}`;
    const catBucket = categoryMap.get(catKey) ?? {
      currency: inv.currency,
      category: inv.category,
      count: 0,
      subtotalMillis: 0,
      taxMillis: 0,
      totalMillis: 0,
    };
    catBucket.count += 1;
    catBucket.subtotalMillis += sub;
    catBucket.taxMillis += tax;
    catBucket.totalMillis += total;
    categoryMap.set(catKey, catBucket);
  }

  return {
    totalCount: invoices.length,
    byStatus,
    byCurrency: [...currencyMap.values()].sort((a, b) =>
      a.currency.localeCompare(b.currency),
    ),
    byTaxRate: [...taxMap.values()].sort(
      (a, b) => a.currency.localeCompare(b.currency) || a.taxRateBps - b.taxRateBps,
    ),
    byCategory: [...categoryMap.values()].sort(
      (a, b) =>
        a.currency.localeCompare(b.currency) || a.category.localeCompare(b.category),
    ),
  };
};

const csvCell = (raw: string | number | undefined): string => {
  const str = typeof raw === "number" ? String(raw) : neutralizeSpreadsheetFormula(raw ?? "");
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

const csvRow = (cells: Array<string | number | undefined>): string =>
  cells.map(csvCell).join(",");

export const buildAccountantCsv = (
  invoices: StoredInvoice[],
  summary: AccountantSummary,
  meta: {
    businessName: string;
    businessTaxId?: string;
    fromDate: string;
    toDate: string;
    status: string;
    countryName?: string;
    taxLabel?: string;
    vatRegistered?: boolean;
    nonVatNote?: string;
  },
): string => {
  const isVatRegistered = meta.vatRegistered !== false;
  const taxLabel = meta.taxLabel?.trim() || "VAT";
  const taxProfileSummary = [
    meta.countryName,
    !isVatRegistered
      ? meta.nonVatNote || "Non-VAT / exempt"
      : meta.taxLabel,
  ]
    .filter(Boolean)
    .join(" - ");

  const lines: string[] = [
    csvRow(["LedgerTray Accountant & Tax Summary"]),
    csvRow(["Business", meta.businessName]),
    ...(meta.businessTaxId ? [csvRow(["Business Tax ID", meta.businessTaxId])] : []),
    ...(taxProfileSummary ? [csvRow(["Tax Profile", taxProfileSummary])] : []),
    csvRow(["Period", `${meta.fromDate} to ${meta.toDate}`]),
    csvRow(["Status Filter", meta.status]),
    csvRow(["Generated At", new Date().toISOString()]),
    csvRow([
      "Disclaimer",
      "Informational bookkeeping summary only - not an official tax filing, certified accounting record, or tax advice. Verify all figures and original supplier documents before filing.",
    ]),
    "",
    csvRow(
      isVatRegistered
        ? [
            "Invoice Date",
            "Invoice #",
            "Vendor",
            "Supplier Tax ID",
            "Category",
            "Currency",
            "Subtotal",
            `${taxLabel} %`,
            `${taxLabel} Amount`,
            "Total",
            "Status",
            "Source",
            "Notes",
            "Drive Link",
          ]
        : [
            "Invoice Date",
            "Invoice #",
            "Vendor",
            "Supplier Tax ID",
            "Category",
            "Currency",
            "Total",
            "Status",
            "Source",
            "Notes",
            "Drive Link",
          ],
    ),
  ];

  for (const inv of invoices) {
    const sub = resolveSubtotalMillis(inv);
    lines.push(
      csvRow(
        isVatRegistered
          ? [
              inv.invoiceDate || inv.dueDate,
              inv.invoiceNumber,
              inv.vendorName,
              inv.supplierTaxId ?? "",
              inv.category,
              inv.currency,
              millisToNumber(sub, inv.currency),
              bpsToPercent(inv.taxRateBps ?? 0),
              millisToNumber(inv.taxMillis ?? 0, inv.currency),
              millisToNumber(inv.amountMillis, inv.currency),
              inv.status,
              inv.source,
              inv.notes ?? "",
              inv.driveFileUrl ?? "",
            ]
          : [
              inv.invoiceDate || inv.dueDate,
              inv.invoiceNumber,
              inv.vendorName,
              inv.supplierTaxId ?? "",
              inv.category,
              inv.currency,
              millisToNumber(inv.amountMillis, inv.currency),
              inv.status,
              inv.source,
              inv.notes ?? "",
              inv.driveFileUrl ?? "",
            ],
      ),
    );
  }

  lines.push("");
  lines.push(csvRow(["Summary by Category & Currency"]));
  lines.push(
    csvRow(
      isVatRegistered
        ? ["Currency", "Category", "Count", "Subtotal", `${taxLabel} Amount`, "Total"]
        : ["Currency", "Category", "Count", "Total"],
    ),
  );
  for (const cat of summary.byCategory) {
    lines.push(
      csvRow(
        isVatRegistered
          ? [
              cat.currency,
              cat.category,
              cat.count,
              millisToNumber(cat.subtotalMillis, cat.currency),
              millisToNumber(cat.taxMillis, cat.currency),
              millisToNumber(cat.totalMillis, cat.currency),
            ]
          : [
              cat.currency,
              cat.category,
              cat.count,
              millisToNumber(cat.totalMillis, cat.currency),
            ],
      ),
    );
  }

  if (isVatRegistered) {
    lines.push("");
    lines.push(csvRow([`${taxLabel} Summary by Currency & Rate`]));
    lines.push(
      csvRow(["Currency", `${taxLabel} %`, "Count", "Subtotal", `${taxLabel} Amount`, "Total"]),
    );
    for (const bucket of summary.byTaxRate) {
      lines.push(
        csvRow([
          bucket.currency,
          bpsToPercent(bucket.taxRateBps),
          bucket.count,
          millisToNumber(bucket.subtotalMillis, bucket.currency),
          millisToNumber(bucket.taxMillis, bucket.currency),
          millisToNumber(bucket.totalMillis, bucket.currency),
        ]),
      );
    }
  }

  lines.push("");
  lines.push(csvRow(["Totals by Currency"]));
  lines.push(
    csvRow(
      isVatRegistered
        ? ["Currency", "Count", "Subtotal", `${taxLabel} Amount`, "Total"]
        : ["Currency", "Count", "Total"],
    ),
  );
  for (const tot of summary.byCurrency) {
    lines.push(
      csvRow(
        isVatRegistered
          ? [
              tot.currency,
              tot.count,
              millisToNumber(tot.subtotalMillis, tot.currency),
              millisToNumber(tot.taxMillis, tot.currency),
              millisToNumber(tot.totalMillis, tot.currency),
            ]
          : [
              tot.currency,
              tot.count,
              millisToNumber(tot.totalMillis, tot.currency),
            ],
      ),
    );
  }

  return `\uFEFF${lines.join("\r\n")}\r\n`;
};

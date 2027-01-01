import type { InvoiceStatus } from "./types";

export const BRAND_NAME = "LedgerTray";
export const DRIVE_ROOT_FOLDER = "LedgerTray";
export const SHEET_TITLE_PREFIX = "LedgerTray Ledger";

export const DRIVE_STATUS_FOLDERS: Record<InvoiceStatus, string> = {
  in_review: "In Review",
  approved: "Approved",
  returned: "Returned",
};

export const INVOICES_TAB = "Invoices & Expenses";
export const SUMMARY_TAB = "Monthly Summary";

export const INVOICE_SHEET_HEADERS = [
  "Invoice ID",
  "Invoice #",
  "Invoice Date",
  "Due Date",
  "Vendor",
  "Supplier Tax ID",
  "Category",
  "Currency",
  "Subtotal",
  "Tax %",
  "Tax Amount",
  "Total",
  "Status",
  "Notes",
  "Source",
  "Drive Link",
  "Updated At",
  "Vendor Email",
] as const;

export const MONTHLY_SUMMARY_HEADERS = [
  "Month",
  "Currency",
  "Approved Count",
  "Net Approved",
  "Tax Approved",
  "Total Approved",
] as const;

export const neutralizeSpreadsheetFormula = (value: string): string =>
  /^[\s\u0000-\u001f]*[=+\-@]/.test(value) ? `'${value}` : value;

export interface MonthlySummaryFormulaOptions {
  invoicesTab?: string;
  approvedStatus?: string;
  emptyLabel?: string;
  argSep?: "," | ";";
  colSep?: "," | "\\";
}

export const buildMonthlySummaryFormula = (
  options?: MonthlySummaryFormulaOptions,
): string => {
  const tab = (options?.invoicesTab ?? INVOICES_TAB).replace(/'/g, "''");
  const status = (options?.approvedStatus ?? "Approved").replace(/'/g, "''");
  const empty = (options?.emptyLabel ?? "No approved receipts yet").replace(/"/g, '""');
  const argSep = options?.argSep ?? ",";
  const colSep = options?.colSep ?? ",";
  const a = `${argSep} `;
  const c = colSep === "," ? ", " : " \\ ";
  const ref = (col: string) => `'${tab}'!${col}2:${col}`;

  const dateCol = `IF(ISNUMBER(${ref("C")})${a}TEXT(${ref("C")}${a}"yyyy-mm")${a}LEFT(${ref("C")}${a}7))`;
  const cols = [dateCol, ref("H"), ref("A"), ref("I"), ref("K"), ref("L"), ref("M")].join(c);
  const query = `SELECT Col1, Col2, COUNT(Col3), SUM(Col4), SUM(Col5), SUM(Col6) WHERE Col7 = '${status}' GROUP BY Col1, Col2 ORDER BY Col1 DESC, Col2 ASC LABEL Col1 '', Col2 '', COUNT(Col3) '', SUM(Col4) '', SUM(Col5) '', SUM(Col6) ''`;

  return `=IFERROR(QUERY(ARRAYFORMULA({${cols}})${a}"${query}"${a}0)${a}"${empty}")`;
};

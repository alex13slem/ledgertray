import {
  buildMonthlySummaryFormula,
  INVOICE_SHEET_HEADERS,
  INVOICES_TAB,
  MONTHLY_SUMMARY_HEADERS,
  neutralizeSpreadsheetFormula,
  SUMMARY_TAB,
} from "@ledgertray/shared";
import { currencyCodeSchema } from "../config/collections";
import type { CurrencyCode } from "../config/tax-profiles";
import {
  EXPENSE_CATEGORIES,
  type ExpenseCategory,
  type InvoiceSource,
  type InvoiceStatus,
  type StoredInvoice,
} from "./demo-store";
import { bpsToPercent, decimalToMillis, millisToNumber, percentToBps } from "./money";

export {
  buildMonthlySummaryFormula,
  INVOICE_SHEET_HEADERS,
  INVOICES_TAB,
  MONTHLY_SUMMARY_HEADERS,
  SUMMARY_TAB,
};

const statusLabel = (status: InvoiceStatus): string =>
  status === "approved"
    ? "Approved"
    : status === "returned"
      ? "Returned"
      : "In Review";

const parseStatus = (raw: string): InvoiceStatus => {
  const lower = raw.trim().toLowerCase();
  if (lower === "approved") return "approved";
  if (lower === "returned") return "returned";
  return "in_review";
};

const parseSource = (raw: string): InvoiceSource => {
  const lower = raw.trim().toLowerCase();
  if (lower === "gmail" || lower === "email") return "email";
  if (lower === "telegram" || lower === "whatsapp" || lower === "upload") {
    return lower;
  }
  return "upload";
};

const parseCategory = (raw: string): ExpenseCategory =>
  (EXPENSE_CATEGORIES as readonly string[]).includes(raw.trim())
    ? (raw.trim() as ExpenseCategory)
    : "Other";

const sanitizeSheetText = neutralizeSpreadsheetFormula;

export const extractDriveFileIdFromUrl = (url?: string): string | undefined => {
  if (!url) return undefined;
  const pathMatch = /\/file\/d\/([a-zA-Z0-9_-]+)/.exec(url);
  if (pathMatch?.[1]) return pathMatch[1];
  const queryMatch = /[?&]id=([a-zA-Z0-9_-]+)/.exec(url);
  return queryMatch?.[1];
};

export const invoiceToRow = (invoice: StoredInvoice): Array<string | number> => [
  sanitizeSheetText(invoice.id),
  sanitizeSheetText(invoice.invoiceNumber),
  sanitizeSheetText(invoice.invoiceDate || invoice.dueDate),
  sanitizeSheetText(invoice.dueDate),
  sanitizeSheetText(invoice.vendorName),
  sanitizeSheetText(invoice.supplierTaxId ?? ""),
  invoice.category,
  invoice.currency,
  millisToNumber(invoice.subtotalMillis ?? invoice.amountMillis, invoice.currency),
  bpsToPercent(invoice.taxRateBps ?? 0),
  millisToNumber(invoice.taxMillis ?? 0, invoice.currency),
  millisToNumber(invoice.amountMillis, invoice.currency),
  statusLabel(invoice.status),
  sanitizeSheetText(invoice.notes ?? ""),
  invoice.source,
  sanitizeSheetText(invoice.driveFileUrl ?? ""),
  new Date().toISOString().slice(0, 19).replace("T", " "),
  sanitizeSheetText(invoice.vendorEmail ?? ""),
];

const SHEETS_EPOCH_MS = Date.UTC(1899, 11, 30);
const MS_PER_DAY = 86_400_000;
const SERIAL_NUMBER_RE = /^\d{4,6}(\.\d+)?$/;

export const parseSheetDateCell = (val: unknown): string | undefined => {
  if (typeof val === "number" && Number.isFinite(val) && val > 0 && val < 100_000) {
    return new Date(SHEETS_EPOCH_MS + Math.floor(val) * MS_PER_DAY)
      .toISOString()
      .slice(0, 10);
  }
  const str = String(val ?? "").trim();
  if (!str) return undefined;
  if (SERIAL_NUMBER_RE.test(str)) {
    const num = Number(str);
    if (Number.isFinite(num) && num > 0 && num < 100_000) {
      return new Date(SHEETS_EPOCH_MS + Math.floor(num) * MS_PER_DAY)
        .toISOString()
        .slice(0, 10);
    }
  }
  return str;
};

export const parseSheetTimestampCell = (val: unknown): string | undefined => {
  if (typeof val === "number" && Number.isFinite(val) && val > 0 && val < 100_000) {
    return new Date(SHEETS_EPOCH_MS + Math.round(val * MS_PER_DAY)).toISOString();
  }
  const str = String(val ?? "").trim();
  if (!str) return undefined;
  if (SERIAL_NUMBER_RE.test(str)) {
    const num = Number(str);
    if (Number.isFinite(num) && num > 0 && num < 100_000) {
      return new Date(SHEETS_EPOCH_MS + Math.round(num * MS_PER_DAY)).toISOString();
    }
  }
  return str;
};

const parseCellNumber = (val: unknown): number => {
  if (typeof val === "number") return val;
  const cleaned = String(val ?? "0")
    .trim()
    .replace(/[^\d.,-]/g, "");
  if (!cleaned) return 0;
  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");
  let normalized = cleaned;
  if (lastComma > -1 && lastDot > -1) {
    normalized =
      lastComma > lastDot
        ? cleaned.replace(/\./g, "").replace(",", ".")
        : cleaned.replace(/,/g, "");
  } else if (lastComma > -1) {
    const afterComma = cleaned.length - lastComma - 1;
    normalized =
      afterComma >= 1 && afterComma <= 3 && cleaned.indexOf(",") === lastComma
        ? cleaned.replace(",", ".")
        : cleaned.replace(/,/g, "");
  }
  return Number.parseFloat(normalized);
};

/**
 * Parses rows from the user's Google Sheet (`Invoices & Expenses`) back into
 * `StoredInvoice[]` so Google Sheets acts as the primary customer database.
 */
export const sheetRowsToInvoices = (
  rows: Array<Array<string | number | undefined>>,
  workspaceId: string,
  workspaceName: string,
): StoredInvoice[] => {
  const results: StoredInvoice[] = [];
  for (let i = 0; i < rows.length; i += 1) {
    const r = rows[i] ?? [];
    const id = String(r[0] ?? "").trim();
    const invoiceNumber = String(r[1] ?? "").trim();
    if (!id && !invoiceNumber) continue;

    const invoiceDate = parseSheetDateCell(r[2]) ?? new Date().toISOString().slice(0, 10);
    const dueDate = parseSheetDateCell(r[3]) ?? invoiceDate;
    const vendorName = String(r[4] ?? "").trim() || "Unknown Vendor";
    const supplierTaxId = String(r[5] ?? "").trim() || undefined;
    const category = parseCategory(String(r[6] ?? "Other"));
    const rawCurrency = String(r[7] ?? "USD").trim().toUpperCase();
    const parsedCurrency = currencyCodeSchema.safeParse(rawCurrency);
    const currency: CurrencyCode = parsedCurrency.success ? parsedCurrency.data : "USD";

    const rawSub = parseCellNumber(r[8]);
    const rawTaxPct = parseCellNumber(r[9]);
    const rawTax = parseCellNumber(r[10]);
    const rawTotal = parseCellNumber(r[11]);

    const amountMillis = Number.isFinite(rawTotal) ? decimalToMillis(rawTotal) : 0;
    const taxMillis = Number.isFinite(rawTax) ? decimalToMillis(rawTax) : 0;
    const subtotalMillis = Number.isFinite(rawSub)
      ? decimalToMillis(rawSub)
      : amountMillis - taxMillis;
    const taxRateBps = Number.isFinite(rawTaxPct) ? percentToBps(rawTaxPct) : 0;

    const status = parseStatus(String(r[12] ?? ""));
    const notes = String(r[13] ?? "").trim() || undefined;
    const source = parseSource(String(r[14] ?? "upload"));
    const driveFileUrl = String(r[15] ?? "").trim() || undefined;
    const driveFileId = extractDriveFileIdFromUrl(driveFileUrl);
    const updatedAt = parseSheetTimestampCell(r[16]) ?? new Date().toISOString();
    const vendorEmail = String(r[17] ?? "").trim();

    results.push({
      id: id || `sheet-row-${i + 2}`,
      tenantId: workspaceId,
      tenantName: workspaceName,
      invoiceNumber: invoiceNumber || id,
      vendorName,
      vendorEmail,
      supplierTaxId,
      documentLocale: "en",
      currency,
      subtotalMillis,
      taxRateBps,
      taxMillis,
      amountMillis,
      invoiceDate,
      dueDate,
      ocrConfidence: 1,
      status,
      category,
      source,
      driveFileId,
      driveFileUrl,
      sheetRowNumber: i + 2,
      notes,
      lineItems: [
        {
          id: `li-${id || i}`,
          description: {
            en: `${vendorName} (${invoiceNumber || id})`,
            he: `${vendorName} (${invoiceNumber || id})`,
            ar: `${vendorName} (${invoiceNumber || id})`,
            es: `${vendorName} (${invoiceNumber || id})`,
            de: `${vendorName} (${invoiceNumber || id})`,
          },
          quantity: 1,
          unitPriceMillis: subtotalMillis,
        },
      ],
      workflow: [
        { id: `wf-${id}-1`, labelKey: "ocrScan", status: "done", durationMs: 0 },
        { id: `wf-${id}-2`, labelKey: "duplicateCheck", status: "done", durationMs: 0 },
        {
          id: `wf-${id}-3`,
          labelKey: "ledgerEntry",
          status: status === "returned" ? "rolled_back" : "done",
          durationMs: 0,
        },
      ],
      audit: [
        {
          id: `au-${id}`,
          channel:
            source === "telegram" || source === "whatsapp"
              ? source
              : "web",
          actor: "google-sheets",
          action: {
            en: "Loaded directly from your Google Sheet",
            he: "נטען ישירות מ-Google Sheets שלך",
            ar: "تم التحميل مباشرة من Google Sheets الخاص بك",
            es: "Cargado directamente desde tu Google Sheet",
            de: "Direkt aus deinem Google Sheet geladen",
          },
          outcome: "ok",
          httpStatus: 200,
          timestamp: updatedAt,
        },
      ],
    });
  }
  return results.reverse();
};

export const buildMonthlySummarySheetRows = (): string[][] => [
  [...MONTHLY_SUMMARY_HEADERS],
  [buildMonthlySummaryFormula(), "", "", "", "", ""],
];

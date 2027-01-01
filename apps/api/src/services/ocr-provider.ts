import { createHash } from "node:crypto";
import { corge } from "@corgelabs/corge";
import { BRAND_NAME } from "../config/brand";
import {
  getDefaultCurrencyForLocale,
  TAX_PROFILES,
} from "../config/tax-profiles";
import { accountStore } from "./account-store";
import {
  extractWithByokProvider,
  guessExpenseCategory,
  InvalidDocumentError,
} from "./ai-ocr-providers";
import {
  EXPENSE_CATEGORIES,
  type AppLocale,
  type CurrencyCode,
  type ExpenseCategory,
  type InvoiceLineItem,
} from "./demo-store";
import {
  computeTaxFromTotalMillis,
  decimalToMillis,
  percentToBps,
  validateSignedTaxSplit,
} from "./money";
import { isValidIsoDate } from "./validation";

export type OcrMode = "live" | "demo";

export interface OcrStatus {
  mode: OcrMode;
  provider: string;
  source: "byok" | "none";
}

export interface ExtractedInvoiceData {
  invoiceNumber: string;
  vendorName: string;
  vendorEmail: string;
  supplierTaxId?: string;
  currency: CurrencyCode;
  subtotalMillis: number;
  taxRateBps: number;
  taxMillis: number;
  amountMillis: number;
  invoiceDate: string;
  dueDate: string;
  documentLocale: AppLocale;
  category: ExpenseCategory;
  ocrConfidence: number;
  lineItems: InvoiceLineItem[];
}

export interface OcrExtractInput {
  fileName: string;
  mimeType: string;
  contentBase64: string;
  locale: AppLocale;
  tenantId?: string;
  manualEntry?: boolean;
  fallbackToManual?: boolean;
  category?: ExpenseCategory;
}

const VALID_CURRENCIES = new Set<string>([
  "ILS", "AED", "OMR", "SAR", "QAR", "KWD", "EUR", "GBP", "CHF", "USD", "CAD", "AUD",
]);
const VALID_LOCALES = new Set<string>(["en", "he", "ar", "es", "de"]);
const VALID_CATEGORIES = new Set<string>(EXPENSE_CATEGORIES);

const hashHex = (input: string): string =>
  createHash("sha256").update(input).digest("hex").slice(0, 6);

const sameLine = (id: string, text: string, unitPriceMillis: number): InvoiceLineItem => ({
  id,
  description: { en: text, he: text, ar: text, es: text, de: text },
  quantity: 1,
  unitPriceMillis,
});

export const getOcrStatus = (workspaceId?: string): OcrStatus => {
  if (workspaceId) {
    const byok = accountStore.getAi(workspaceId);
    if (byok) {
      return { mode: "live", provider: byok.provider, source: "byok" };
    }
  }
  return { mode: "demo", provider: "no-ai-key", source: "none" };
};

const getDefaultTaxRateBps = (workspaceId?: string): number => {
  if (!workspaceId) return 0;
  const profile = accountStore.getProfile(workspaceId);
  if (!profile.vatRegistered) return 0;
  return TAX_PROFILES[profile.countryCode].defaultVatRateBps;
};

const parseKeyValues = (text: string): Record<string, string> => {
  const map: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const idx = line.indexOf(":");
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const val = line.slice(idx + 1).trim();
    if (val) map[key] = val;
  }
  return map;
};

const buildManualDraft = (input: OcrExtractInput): ExtractedInvoiceData => {
  const baseName = input.fileName
    .replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ")
    .trim();
  const suffix = hashHex(`${input.fileName}:${Date.now()}`).toUpperCase();
  const today = new Date().toISOString().slice(0, 10);
  const currency = input.tenantId
    ? accountStore.getProfile(input.tenantId, input.locale).defaultCurrency
    : getDefaultCurrencyForLocale(input.locale);

  return {
    invoiceNumber: `REC-MAN-${suffix}`,
    vendorName: baseName || "Uploaded Receipt",
    vendorEmail: "",
    currency,
    subtotalMillis: 0,
    taxRateBps: getDefaultTaxRateBps(input.tenantId),
    taxMillis: 0,
    amountMillis: 0,
    invoiceDate: today,
    dueDate: today,
    documentLocale: input.locale,
    category: input.category ?? guessExpenseCategory(baseName),
    ocrConfidence: 0,
    lineItems: [sameLine(`li-${hashHex(suffix)}`, input.fileName, 0)],
  };
};

const parseStructuredTextInvoice = (input: OcrExtractInput): ExtractedInvoiceData => {
  const text = Buffer.from(input.contentBase64, "base64").toString("utf8");
  const kv = parseKeyValues(text);
  const docLocale = (
    kv.locale && VALID_LOCALES.has(kv.locale.toLowerCase())
      ? kv.locale.toLowerCase()
      : input.locale
  ) as AppLocale;
  const rawCurrency = kv.currency?.toUpperCase() ?? "";
  const currency = (
    VALID_CURRENCIES.has(rawCurrency)
      ? rawCurrency
      : getDefaultCurrencyForLocale(docLocale)
  ) as CurrencyCode;
  const rawAmountStr = (kv.amount ?? "").replace(/[^0-9.-]/g, "");
  const parsedAmount = Number.parseFloat(rawAmountStr);

  if (!kv.invoice && !kv.vendor && !Number.isFinite(parsedAmount)) {
    return corge.errors.httpError(
      422,
      "Structured text file is missing recognizable Invoice, Vendor, or Amount fields.",
      "OCR_PARSE_FAILED",
    );
  }

  const amountMillis = Number.isFinite(parsedAmount)
    ? decimalToMillis(parsedAmount)
    : 0;
  const rawVatPct = Number.parseFloat((kv.taxrate ?? kv.vat ?? "").replace(/[^0-9.]/g, ""));
  const taxRateBps = Number.isFinite(rawVatPct)
    ? percentToBps(rawVatPct)
    : getDefaultTaxRateBps(input.tenantId);
  const split = computeTaxFromTotalMillis(amountMillis, taxRateBps, currency);
  const lineLabel = kv.item ?? `Receipt line from ${input.fileName}`;
  const today = new Date().toISOString().slice(0, 10);
  const invoiceDate = kv.date && isValidIsoDate(kv.date) ? kv.date : today;
  const dueDate =
    kv.due && isValidIsoDate(kv.due) && kv.due >= invoiceDate
      ? kv.due
      : new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10);
  const category = (
    input.category
      ? input.category
      : kv.category && VALID_CATEGORIES.has(kv.category)
        ? kv.category
        : guessExpenseCategory(`${kv.vendor ?? ""} ${lineLabel}`)
  ) as ExpenseCategory;

  return {
    invoiceNumber: kv.invoice ?? `INV-TXT-${hashHex(input.fileName).toUpperCase()}`,
    vendorName: kv.vendor ?? "Uploaded Vendor",
    vendorEmail: kv.email ?? "",
    supplierTaxId: kv.taxid || kv.trn || kv.vatid || undefined,
    currency,
    subtotalMillis: split.subtotalMillis,
    taxRateBps,
    taxMillis: split.taxMillis,
    amountMillis,
    invoiceDate,
    dueDate,
    documentLocale: docLocale,
    category,
    ocrConfidence: 0.97,
    lineItems: [
      {
        id: `li-${hashHex(input.fileName)}`,
        description: {
          en: lineLabel,
          he: kv.item_he ?? lineLabel,
          ar: kv.item_ar ?? lineLabel,
          es: kv.item_es ?? lineLabel,
          de: kv.item_de ?? lineLabel,
        },
        quantity: 1,
        unitPriceMillis: split.subtotalMillis,
      },
    ],
  };
};

export const extractInvoiceWithProvider = async (
  ctx: typeof corge,
  input: OcrExtractInput,
): Promise<ExtractedInvoiceData> => {
  if (input.manualEntry) {
    return buildManualDraft(input);
  }
  const isText =
    input.mimeType.startsWith("text/") ||
    input.fileName.toLowerCase().endsWith(".txt");

  if (!isText) {
    if (input.tenantId) {
      const rec = accountStore.getAi(input.tenantId);
      const apiKey = accountStore.getDecryptedAiKey(input.tenantId);
      if (rec && apiKey) {
        let out: Awaited<ReturnType<typeof extractWithByokProvider>>;
        try {
          out = await extractWithByokProvider({
            provider: rec.provider,
            apiKey,
            model: rec.model,
            mimeType: input.mimeType,
            contentBase64: input.contentBase64,
            fileName: input.fileName,
          });
        } catch (err) {
          if (err instanceof InvalidDocumentError) {
            console.warn("[ocr] invalid document:", err.code, err.message);
            const safeMessage =
              err.code === "PDF_UNSUPPORTED_BY_PROVIDER"
                ? "PDF scanning is not supported by the selected AI provider."
                : "This file is unreadable or corrupted.";
            return ctx.errors.httpError(422, safeMessage, err.code);
          }
          const rec = err as { code?: string; status?: number; name?: string } | null;
          const rawMsg = err instanceof Error ? err.message : String(err);
          console.error("[ocr] BYOK extraction failed:", rawMsg.slice(0, 300));
          if (rec?.name === "TimeoutError" || /timeout/i.test(rawMsg)) {
            return ctx.errors.httpError(504, "AI extraction timed out. Please try again.", "AI_TIMEOUT");
          }
          if (rec?.status === 401 || rec?.status === 403 || rec?.code === "AI_KEY_INVALID") {
            return ctx.errors.httpError(422, "Your AI API key was rejected. Please check it in Connections.", "AI_KEY_INVALID");
          }
          if (rec?.status === 429 || rec?.code === "AI_RATE_LIMITED") {
            return ctx.errors.httpError(429, "AI provider rate limit reached. Wait a moment and retry.", "AI_RATE_LIMITED");
          }
          return ctx.errors.httpError(
            502,
            "AI extraction failed. Check your API key or try again.",
            "AI_PROVIDER_ERROR",
          );
        }
        if (
          !out.isReceipt ||
          (out.ocrConfidence < 0.25 && out.amount === 0 && out.invoiceNumber === "INV-UNKNOWN")
        ) {
          return ctx.errors.httpError(
            422,
            "This file does not look like a receipt or invoice. Please upload a clear receipt photo or PDF.",
            "NOT_A_RECEIPT",
          );
        }
        const amountMillis = decimalToMillis(out.amount);
        const vatRegistered = input.tenantId
          ? accountStore.getProfile(input.tenantId).vatRegistered
          : true;
        const taxRateBps = !vatRegistered
          ? 0
          : typeof out.taxRatePercent === "number"
            ? percentToBps(out.taxRatePercent)
            : getDefaultTaxRateBps(input.tenantId);
        const fallbackSplit = computeTaxFromTotalMillis(
          amountMillis,
          taxRateBps,
          out.currency,
        );
        const rawSubtotal =
          typeof out.subtotal === "number"
            ? decimalToMillis(out.subtotal)
            : undefined;
        const rawTax =
          typeof out.taxAmount === "number"
            ? decimalToMillis(out.taxAmount)
            : undefined;
        const reconciled =
          vatRegistered &&
          rawSubtotal !== undefined &&
          rawTax !== undefined &&
          validateSignedTaxSplit(amountMillis, rawSubtotal, rawTax, out.currency);
        const subtotalMillis = !vatRegistered
          ? amountMillis
          : reconciled
            ? rawSubtotal
            : fallbackSplit.subtotalMillis;
        const taxMillis = !vatRegistered
          ? 0
          : reconciled
            ? rawTax
            : fallbackSplit.taxMillis;

        const dueDate =
          out.dueDate && out.dueDate >= out.invoiceDate
            ? out.dueDate
            : out.invoiceDate;

        return {
          invoiceNumber: out.invoiceNumber,
          vendorName: out.vendorName,
          vendorEmail: out.vendorEmail,
          supplierTaxId: out.supplierTaxId,
          currency: out.currency,
          subtotalMillis,
          taxRateBps,
          taxMillis,
          amountMillis,
          invoiceDate: out.invoiceDate,
          dueDate,
          documentLocale: out.documentLocale,
          category: input.category ?? out.category,
          ocrConfidence: out.ocrConfidence,
          lineItems: [sameLine(`li-${hashHex(out.invoiceNumber)}`, out.description, subtotalMillis)],
        };
      }
    }

    if (input.fallbackToManual) {
      return buildManualDraft(input);
    }

    return ctx.errors.httpError(
      422,
      `${BRAND_NAME} is an infrastructure aggregator and does not host AI models. Connect your own API key (free Google Gemini, OpenAI, Claude, or OpenRouter) to scan PDF/photos, or continue manually.`,
      "OCR_KEY_REQUIRED",
    );
  }

  return parseStructuredTextInvoice(input);
};

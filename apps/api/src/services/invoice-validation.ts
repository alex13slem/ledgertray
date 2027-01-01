import { z } from "@corgelabs/corge";
import { currencyCodeSchema, supportedLocaleSchema } from "@config/collections";
import {
  hasDuplicateIdentityChanged,
  hasDuplicateInvoiceForVendor,
} from "@ledgertray/shared";
import {
  demoStore,
  EXPENSE_CATEGORIES,
  type StoredInvoice,
} from "./demo-store";
import { listWorkspaceInvoices } from "./ledger-repository";
import { computeTaxFromTotalMillis, validateSignedTaxSplit } from "./money";
import { validIsoDateSchema } from "./validation";

export { hasDuplicateInvoiceForVendor };

export const categorySchema = z.enum(EXPENSE_CATEGORIES);
export const MAX_INLINE_PREVIEW_BYTES = 1_500_000;
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const MAX_AMOUNT_MILLIS = 1_000_000_000_000;

export const allowedUploadMimeSchema = z.enum([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
  "application/pdf",
  "text/plain",
]);

export const base64Schema = z
  .string()
  .min(1)
  .max(7_000_000)
  .refine((val) => {
    const cleaned = val.replace(/\s+/g, "");
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(cleaned) || cleaned.length % 4 !== 0) {
      return false;
    }
    return Buffer.from(cleaned, "base64").byteLength <= MAX_UPLOAD_BYTES;
  }, "Invalid or oversized file content (max 5 MB).");

export const invoiceExtractInput = z.strictObject({
  fileName: z.string().min(1).max(200).optional(),
  mimeType: allowedUploadMimeSchema.optional(),
  contentBase64: base64Schema.optional(),
  locale: supportedLocaleSchema.default("en"),
  manualEntry: z.boolean().optional(),
  category: categorySchema.optional(),
  simulateLedgerFailure: z.boolean().optional(),
});

export const sanitizeFileName = (raw: string): string =>
  raw
    .replace(/[\r\n\t\x00-\x1f<>]/g, "")
    .replace(/^[=+\-@]+/, "")
    .trim()
    .slice(0, 120) || "receipt";

export const invoiceUpdateInput = z.strictObject({
  invoiceId: z.string().min(1),
  vendorName: z.string().trim().min(1).max(200).optional(),
  invoiceNumber: z.string().trim().min(1).max(100).optional(),
  supplierTaxId: z.string().max(80).optional(),
  invoiceDate: validIsoDateSchema.optional(),
  dueDate: validIsoDateSchema.optional(),
  subtotalMillis: z.number().int().min(-MAX_AMOUNT_MILLIS).max(MAX_AMOUNT_MILLIS).optional(),
  taxRateBps: z.number().int().min(0).max(10000).optional(),
  taxMillis: z.number().int().min(-MAX_AMOUNT_MILLIS).max(MAX_AMOUNT_MILLIS).optional(),
  amountMillis: z.number().int().min(-MAX_AMOUNT_MILLIS).max(MAX_AMOUNT_MILLIS).optional(),
  currency: currencyCodeSchema.optional(),
  category: categorySchema.optional(),
  notes: z.string().max(1000).optional(),
});

export const invoiceDecideInput = z.strictObject({
  invoiceId: z.string().min(1),
  decision: z.enum(["approved", "returned"]),
  notes: z.string().max(1000).optional(),
  channel: z.literal("web").default("web"),
  vendorName: z.string().trim().min(1).max(200).optional(),
  invoiceNumber: z.string().trim().min(1).max(100).optional(),
  supplierTaxId: z.string().max(80).optional(),
  invoiceDate: validIsoDateSchema.optional(),
  dueDate: validIsoDateSchema.optional(),
  subtotalMillis: z.number().int().min(-MAX_AMOUNT_MILLIS).max(MAX_AMOUNT_MILLIS).optional(),
  taxRateBps: z.number().int().min(0).max(10000).optional(),
  taxMillis: z.number().int().min(-MAX_AMOUNT_MILLIS).max(MAX_AMOUNT_MILLIS).optional(),
  amountMillis: z.number().int().min(-MAX_AMOUNT_MILLIS).max(MAX_AMOUNT_MILLIS).optional(),
  currency: currencyCodeSchema.optional(),
  category: categorySchema.optional(),
});

export const invoiceListQuerySchema = z.strictObject({
  status: z.enum(["all", "in_review", "approved", "returned"]).optional(),
  fromDate: validIsoDateSchema.optional(),
  toDate: validIsoDateSchema.optional(),
  category: categorySchema.optional(),
});

export const resolveAndValidateTaxPatch = (
  existing: StoredInvoice,
  input: {
    subtotalMillis?: number;
    taxRateBps?: number;
    taxMillis?: number;
    amountMillis?: number;
    currency?: StoredInvoice["currency"];
  },
):
  | {
      ok: true;
      subtotalMillis?: number;
      taxMillis?: number;
      amountMillis?: number;
      taxRateBps?: number;
    }
  | { ok: false } => {
  const touchesSubtotalOrTax =
    input.subtotalMillis !== undefined || input.taxMillis !== undefined;
  const touchesTotalOrRate =
    input.amountMillis !== undefined || input.taxRateBps !== undefined;

  if (!touchesSubtotalOrTax && !touchesTotalOrRate) {
    return { ok: true };
  }

  const nextCurrency = input.currency ?? existing.currency;
  const nextTotal = input.amountMillis ?? existing.amountMillis;
  const nextRateBps = input.taxRateBps ?? existing.taxRateBps;

  if (touchesSubtotalOrTax) {
    const nextSubtotal = input.subtotalMillis ?? existing.subtotalMillis;
    const nextTax = input.taxMillis ?? existing.taxMillis;
    if (!validateSignedTaxSplit(nextTotal, nextSubtotal, nextTax, nextCurrency)) {
      return { ok: false };
    }
    return {
      ok: true,
      subtotalMillis: nextSubtotal,
      taxMillis: nextTax,
      amountMillis: nextTotal,
      taxRateBps: nextRateBps,
    };
  }

  const split = computeTaxFromTotalMillis(nextTotal, nextRateBps, nextCurrency);
  return {
    ok: true,
    subtotalMillis: split.subtotalMillis,
    taxMillis: split.taxMillis,
    amountMillis: nextTotal,
    taxRateBps: nextRateBps,
  };
};

export const hasDuplicateInvoiceNumber = async (
  tenantId: string,
  mode: "live" | "demo",
  vendorName: string,
  invoiceNumber: string,
  excludeInvoiceId?: string,
  supplierTaxId?: string,
): Promise<boolean> => {
  if (mode === "demo") {
    return hasDuplicateInvoiceForVendor(
      demoStore.listByTenant(tenantId),
      vendorName,
      invoiceNumber,
      excludeInvoiceId,
      supplierTaxId,
    );
  }
  const list = await listWorkspaceInvoices(tenantId, mode, { fresh: true });
  return hasDuplicateInvoiceForVendor(
    list.invoices,
    vendorName,
    invoiceNumber,
    excludeInvoiceId,
    supplierTaxId,
  );
};

export const hasDuplicateOnInvoicePatch = async (input: {
  tenantId: string;
  mode: "live" | "demo";
  existing: StoredInvoice;
  vendorName?: string;
  invoiceNumber?: string;
  supplierTaxId?: string;
}): Promise<boolean> => {
  const nextTaxId =
    input.supplierTaxId !== undefined
      ? input.supplierTaxId.trim() || undefined
      : input.existing.supplierTaxId;
  if (
    !hasDuplicateIdentityChanged(input.existing, {
      vendorName: input.vendorName,
      invoiceNumber: input.invoiceNumber,
      supplierTaxId: input.supplierTaxId !== undefined ? nextTaxId ?? "" : undefined,
    })
  ) {
    return false;
  }
  return hasDuplicateInvoiceNumber(
    input.tenantId,
    input.mode,
    input.vendorName ?? input.existing.vendorName,
    input.invoiceNumber ?? input.existing.invoiceNumber,
    input.existing.id,
    nextTaxId,
  );
};

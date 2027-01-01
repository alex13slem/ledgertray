import type { InvoiceEditPayload } from "./api";
import {
  computeTaxFromTotalMillis,
  getCurrencyDecimals,
  MILLIS_PER_UNIT,
  validateSignedTaxSplit,
  type CurrencyCode,
  type DemoInvoice,
  type ExpenseCategory,
} from "./demo-data";

export interface EditableDraft {
  vendorName: string;
  invoiceNumber: string;
  supplierTaxId: string;
  invoiceDate: string;
  dueDate: string;
  amount: string;
  subtotal: string;
  taxAmount: string;
  taxRatePct: string;
  manualTaxOverride: boolean;
  currency: CurrencyCode;
  category: ExpenseCategory;
  notes: string;
}

export const fmtMillis = (millis: number, currency: string): string =>
  (millis / MILLIS_PER_UNIT).toFixed(getCurrencyDecimals(currency));

export const invoiceToDraft = (
  invoice: DemoInvoice,
  vatRegistered: boolean,
): EditableDraft => ({
  vendorName: invoice.vendorName,
  invoiceNumber: invoice.invoiceNumber,
  supplierTaxId: invoice.supplierTaxId ?? "",
  invoiceDate: invoice.invoiceDate || invoice.dueDate,
  dueDate: invoice.dueDate,
  amount: fmtMillis(invoice.amountMillis, invoice.currency),
  subtotal: fmtMillis(
    vatRegistered ? invoice.subtotalMillis : invoice.amountMillis,
    invoice.currency,
  ),
  taxAmount: fmtMillis(vatRegistered ? invoice.taxMillis : 0, invoice.currency),
  taxRatePct: vatRegistered ? String((invoice.taxRateBps ?? 0) / 100) : "0",
  manualTaxOverride: false,
  currency: invoice.currency,
  category: invoice.category,
  notes: invoice.notes ?? "",
});

export const applyDraftPatch = (
  prev: EditableDraft,
  patch: Partial<EditableDraft>,
  vatRegistered: boolean,
): EditableDraft => {
  const next: EditableDraft = { ...prev, ...patch };
  if (vatRegistered && !next.manualTaxOverride) {
    const parsedTotal = Number.parseFloat(next.amount);
    const parsedRate = Number.parseFloat(next.taxRatePct);
    if (
      Number.isFinite(parsedTotal) &&
      Number.isFinite(parsedRate) &&
      parsedRate >= 0 &&
      parsedRate <= 100
    ) {
      const split = computeTaxFromTotalMillis(
        Math.round(parsedTotal * MILLIS_PER_UNIT),
        Math.round(parsedRate * 100),
        next.currency,
      );
      next.subtotal = fmtMillis(split.subtotalMillis, next.currency);
      next.taxAmount = fmtMillis(split.taxMillis, next.currency);
    }
  }
  return next;
};

export const draftToPatch = (
  draft: EditableDraft,
  vatRegistered: boolean,
): InvoiceEditPayload => {
  const parsedAmount = Number.parseFloat(draft.amount);
  const amountMillis = Number.isFinite(parsedAmount)
    ? Math.round(parsedAmount * MILLIS_PER_UNIT)
    : undefined;
  const parsedRate = Number.parseFloat(draft.taxRatePct);
  const taxRateBps =
    vatRegistered && Number.isFinite(parsedRate) && parsedRate >= 0
      ? Math.round(parsedRate * 100)
      : 0;

  let subtotalMillis: number | undefined;
  let taxMillis: number | undefined;

  if (!vatRegistered) {
    subtotalMillis = amountMillis;
    taxMillis = 0;
  } else if (draft.manualTaxOverride) {
    const parsedSub = Number.parseFloat(draft.subtotal);
    const parsedTax = Number.parseFloat(draft.taxAmount);
    if (Number.isFinite(parsedSub) && Number.isFinite(parsedTax)) {
      subtotalMillis = Math.round(parsedSub * MILLIS_PER_UNIT);
      taxMillis = Math.round(parsedTax * MILLIS_PER_UNIT);
    }
  } else if (amountMillis !== undefined) {
    const split = computeTaxFromTotalMillis(amountMillis, taxRateBps, draft.currency);
    subtotalMillis = split.subtotalMillis;
    taxMillis = split.taxMillis;
  }

  return {
    ...(draft.vendorName.trim() ? { vendorName: draft.vendorName.trim() } : {}),
    ...(draft.invoiceNumber.trim()
      ? { invoiceNumber: draft.invoiceNumber.trim() }
      : {}),
    supplierTaxId: draft.supplierTaxId.trim(),
    ...(/^\d{4}-\d{2}-\d{2}$/.test(draft.invoiceDate)
      ? { invoiceDate: draft.invoiceDate }
      : {}),
    ...(/^\d{4}-\d{2}-\d{2}$/.test(draft.dueDate)
      ? { dueDate: draft.dueDate }
      : {}),
    ...(amountMillis !== undefined ? { amountMillis } : {}),
    ...(subtotalMillis !== undefined && taxMillis !== undefined
      ? { subtotalMillis, taxMillis, taxRateBps }
      : {}),
    currency: draft.currency,
    category: draft.category,
    notes: draft.notes,
  };
};

export const isDraftDirty = (
  draft: EditableDraft,
  invoice: DemoInvoice,
  vatRegistered: boolean,
  isApproved: boolean,
): boolean => {
  const initial = invoiceToDraft(invoice, vatRegistered);
  if (isApproved) {
    return draft.notes !== initial.notes;
  }
  return (
    draft.vendorName !== initial.vendorName ||
    draft.invoiceNumber !== initial.invoiceNumber ||
    draft.supplierTaxId !== initial.supplierTaxId ||
    draft.invoiceDate !== initial.invoiceDate ||
    draft.dueDate !== initial.dueDate ||
    draft.amount !== initial.amount ||
    draft.subtotal !== initial.subtotal ||
    draft.taxAmount !== initial.taxAmount ||
    draft.taxRatePct !== initial.taxRatePct ||
    draft.currency !== initial.currency ||
    draft.category !== initial.category ||
    draft.notes !== initial.notes
  );
};

export const validateInvoiceDraft = (
  draft: EditableDraft,
  isApproved: boolean,
  vatRegistered: boolean,
  t: (key: string) => string,
): string | null => {
  if (isApproved) return null;
  if (!draft.vendorName.trim()) return t("inspector.validationVendor");
  if (!draft.invoiceNumber.trim()) return t("inspector.validationInvoiceNumber");
  const parsedAmount = Number.parseFloat(draft.amount);
  if (!Number.isFinite(parsedAmount)) {
    return t("inspector.validationAmount");
  }
  const parsedRate = Number.parseFloat(draft.taxRatePct);
  if (
    vatRegistered &&
    (!Number.isFinite(parsedRate) || parsedRate < 0 || parsedRate > 100)
  ) {
    return t("inspector.validationTaxRate");
  }
  if (vatRegistered && draft.manualTaxOverride) {
    const sub = Number.parseFloat(draft.subtotal);
    const tax = Number.parseFloat(draft.taxAmount);
    if (
      !Number.isFinite(sub) ||
      !Number.isFinite(tax) ||
      !validateSignedTaxSplit(
        Math.round(parsedAmount * MILLIS_PER_UNIT),
        Math.round(sub * MILLIS_PER_UNIT),
        Math.round(tax * MILLIS_PER_UNIT),
        draft.currency,
      )
    ) {
      return t("errors.invalidTaxMath");
    }
  }
  if (draft.dueDate && draft.invoiceDate && draft.dueDate < draft.invoiceDate) {
    return t("inspector.validationDateRange");
  }
  return null;
};

import type { InvoiceRecord } from "./types";

const foldTypography = (value: string): string =>
  value
    .normalize("NFKC")
    .replace(/[\u05F4\u201C\u201D\u201E\u201F\u00AB\u00BB]/g, '"')
    .replace(/[\u05F3\u2018\u2019\u201A\u201B]/g, "'")
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");

export const normalizeVendorKey = (value: string): string =>
  foldTypography(value);

export const normalizeInvoiceNumberKey = (value: string): string =>
  foldTypography(value.replace(/^[\s#№\uFF03]+/, ""));

export const normalizeTaxIdKey = (value?: string): string =>
  (value ?? "")
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/[\s./\-\u2010-\u2015\u2212]+/g, "");

export const hasDuplicateIdentityChanged = (
  existing: Pick<InvoiceRecord, "vendorName" | "invoiceNumber"> & {
    supplierTaxId?: string;
  },
  next: {
    vendorName?: string;
    invoiceNumber?: string;
    supplierTaxId?: string;
  },
): boolean =>
  (next.invoiceNumber !== undefined &&
    normalizeInvoiceNumberKey(next.invoiceNumber) !==
      normalizeInvoiceNumberKey(existing.invoiceNumber)) ||
  (next.vendorName !== undefined &&
    normalizeVendorKey(next.vendorName) !==
      normalizeVendorKey(existing.vendorName)) ||
  (next.supplierTaxId !== undefined &&
    normalizeTaxIdKey(next.supplierTaxId) !==
      normalizeTaxIdKey(existing.supplierTaxId));

export const findDuplicateInvoiceForVendor = <
  T extends Pick<InvoiceRecord, "id" | "vendorName" | "invoiceNumber"> & {
    supplierTaxId?: string;
  },
>(
  invoices: ReadonlyArray<T>,
  vendorName: string,
  invoiceNumber: string,
  excludeInvoiceId?: string,
  supplierTaxId?: string,
): T | undefined => {
  const normNumber = normalizeInvoiceNumberKey(invoiceNumber);
  if (!normNumber) return undefined;
  const normVendor = normalizeVendorKey(vendorName);
  const normTaxId = normalizeTaxIdKey(supplierTaxId);
  const canMatchTaxId = normTaxId.length >= 5 && /\d/.test(normTaxId);
  return invoices.find((item) => {
    if (item.id === excludeInvoiceId) return false;
    if (normalizeInvoiceNumberKey(item.invoiceNumber) !== normNumber) return false;
    if (normalizeVendorKey(item.vendorName) === normVendor) return true;
    return (
      canMatchTaxId &&
      Boolean(item.supplierTaxId) &&
      normalizeTaxIdKey(item.supplierTaxId) === normTaxId
    );
  });
};

export const hasDuplicateInvoiceForVendor = (
  invoices: ReadonlyArray<
    Pick<InvoiceRecord, "id" | "vendorName" | "invoiceNumber"> & {
      supplierTaxId?: string;
    }
  >,
  vendorName: string,
  invoiceNumber: string,
  excludeInvoiceId?: string,
  supplierTaxId?: string,
): boolean =>
  Boolean(
    findDuplicateInvoiceForVendor(
      invoices,
      vendorName,
      invoiceNumber,
      excludeInvoiceId,
      supplierTaxId,
    ),
  );

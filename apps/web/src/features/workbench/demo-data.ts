import {
  CURRENCY_OPTIONS,
  DEMO_TENANTS,
  EXPENSE_CATEGORIES,
  MILLIS_PER_UNIT,
  TAX_PROFILES,
  computeTaxFromTotalMillis,
  createEphemeralDemoWorkspaceId,
  formatMoney,
  formatTaxRateBps,
  getCurrencyDecimals,
  getCurrencyStepMillis,
  isEphemeralDemoWorkspaceId,
  validateSignedTaxSplit,
  type AuditEntry,
  type CountryCode,
  type CurrencyCode,
  type DemoInvoice,
  type DemoRole,
  type DemoTenantId,
  type ExpenseCategory,
  type InvoiceLineItem,
  type InvoiceSource,
  type InvoiceStatus,
  type TaxProfile,
  type WorkflowStep,
} from "@ledgertray/shared";

export {
  CURRENCY_OPTIONS,
  DEMO_TENANTS,
  EXPENSE_CATEGORIES,
  MILLIS_PER_UNIT,
  TAX_PROFILES as CLIENT_TAX_PROFILES,
  TAX_PROFILES,
  computeTaxFromTotalMillis,
  formatMoney,
  formatTaxRateBps,
  getCurrencyDecimals,
  getCurrencyStepMillis,
  validateSignedTaxSplit,
  type AuditEntry,
  type CountryCode,
  type CurrencyCode,
  type DemoInvoice,
  type DemoRole,
  type DemoTenantId,
  type ExpenseCategory,
  type InvoiceLineItem,
  type InvoiceSource,
  type InvoiceStatus,
  type TaxProfile,
  type WorkflowStep,
};

const DEMO_TENANT_STORAGE_KEY = "ledgertray:demo-tenant-id";

export function getOrCreateBrowserDemoTenantId(): DemoTenantId {
  if (typeof window === "undefined") return DEMO_TENANTS.northstar;
  try {
    const stored = window.localStorage.getItem(DEMO_TENANT_STORAGE_KEY)?.trim();
    if (isEphemeralDemoWorkspaceId(stored)) return stored;
    const created = createEphemeralDemoWorkspaceId();
    window.localStorage.setItem(DEMO_TENANT_STORAGE_KEY, created);
    return created;
  } catch {
    return createEphemeralDemoWorkspaceId();
  }
}

export function isSafeHttpsUrl(
  url?: string,
  allowedHosts?: ReadonlySet<string>,
): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== "https:") return false;
    if (allowedHosts && !allowedHosts.has(parsed.hostname.toLowerCase())) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function formatDate(isoDate: string, bcp47Locale: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  const date = match
    ? new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
    : new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat(bcp47Locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(date);
}

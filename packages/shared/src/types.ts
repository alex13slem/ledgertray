export const APP_LOCALES = ["en", "he", "ar", "es", "de"] as const;
export type AppLocale = (typeof APP_LOCALES)[number];

export const isRtlLocale = (locale: AppLocale): boolean =>
  locale === "he" || locale === "ar";

export type ByokAiProvider = "gemini" | "openai" | "anthropic" | "openrouter";

export const FEEDBACK_CATEGORIES = ["bug", "feature", "question"] as const;
export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number];
export type FeedbackMode = "live" | "demo" | "public";

export type CountryCode =
  | "IL"
  | "AE"
  | "OM"
  | "SA"
  | "DE"
  | "AT"
  | "CH"
  | "ES"
  | "GB"
  | "US"
  | "OTHER";

export type CurrencyCode =
  | "ILS"
  | "AED"
  | "OMR"
  | "SAR"
  | "QAR"
  | "KWD"
  | "EUR"
  | "GBP"
  | "CHF"
  | "USD"
  | "CAD"
  | "AUD";

export type InvoiceStatus = "in_review" | "approved" | "returned";
export type InvoiceSource = "upload" | "email" | "telegram" | "whatsapp" | "seed";
export type DemoRole = "client" | "manager" | "admin";

export const EXPENSE_CATEGORIES = [
  "Supplies",
  "Software & Cloud",
  "Meals & Entertainment",
  "Marketing & Ads",
  "Hardware & Equipment",
  "Rent & Studio",
  "Utilities",
  "Professional Services",
  "Travel & Transport",
  "Bank & Insurance",
  "Other",
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const CURRENCY_OPTIONS: Array<{ value: CurrencyCode; label: string }> = [
  { value: "ILS", label: "ILS (₪)" },
  { value: "AED", label: "AED (د.إ)" },
  { value: "OMR", label: "OMR (ر.ع.)" },
  { value: "SAR", label: "SAR (ر.س)" },
  { value: "QAR", label: "QAR (ر.ق)" },
  { value: "KWD", label: "KWD (د.ك)" },
  { value: "EUR", label: "EUR (€)" },
  { value: "GBP", label: "GBP (£)" },
  { value: "CHF", label: "CHF" },
  { value: "USD", label: "USD ($)" },
  { value: "CAD", label: "CAD ($)" },
  { value: "AUD", label: "AUD ($)" },
];

export interface TaxProfile {
  code: CountryCode;
  name: string;
  defaultCurrency: CurrencyCode;
  defaultVatRateBps: number;
  ratePresetsBps: readonly number[];
  taxLabel: string;
  taxIdLabel: string;
  nonVatNote?: string;
}

export interface InvoiceLineItem {
  id: string;
  description: Record<AppLocale, string>;
  quantity: number;
  unitPriceMillis: number;
}

export interface WorkflowStep {
  id: string;
  labelKey: "ocrScan" | "duplicateCheck" | "ledgerEntry";
  status: "done" | "pending" | "waiting" | "rolled_back";
  durationMs: number;
}

export interface AuditEntry {
  id: string;
  channel: "web" | "mcp" | "telegram" | "whatsapp";
  actor: string;
  action: Record<AppLocale, string>;
  outcome: "ok" | "denied";
  httpStatus: number;
  timestamp: string;
}

export interface InvoiceRecord {
  id: string;
  tenantId: string;
  tenantName: string;
  invoiceNumber: string;
  vendorName: string;
  vendorEmail: string;
  supplierTaxId?: string;
  documentLocale: AppLocale;
  currency: CurrencyCode;
  subtotalMillis: number;
  taxRateBps: number;
  taxMillis: number;
  amountMillis: number;
  invoiceDate: string;
  dueDate: string;
  ocrConfidence: number;
  status: InvoiceStatus;
  category: ExpenseCategory;
  source: InvoiceSource;
  inboundMessageId?: string;
  driveFileId?: string;
  driveFileUrl?: string;
  driveFolderPath?: string;
  sheetRowNumber?: number;
  previewDataUrl?: string;
  previewMimeType?: string;
  notes?: string;
  lineItems: InvoiceLineItem[];
  workflow: WorkflowStep[];
  audit: AuditEntry[];
}

export type StoredInvoice = InvoiceRecord;
export type DemoInvoice = InvoiceRecord;

export interface AccountantCurrencyTotal {
  currency: string;
  count: number;
  subtotalMillis: number;
  taxMillis: number;
  totalMillis: number;
}

export interface AccountantTaxBucket {
  currency: string;
  taxRateBps: number;
  count: number;
  subtotalMillis: number;
  taxMillis: number;
  totalMillis: number;
}

export interface AccountantCategoryBucket {
  currency: string;
  category: string;
  count: number;
  subtotalMillis: number;
  taxMillis: number;
  totalMillis: number;
}

export interface AccountantSummary {
  totalCount: number;
  byStatus: {
    approved: number;
    in_review: number;
    returned: number;
  };
  byCurrency: AccountantCurrencyTotal[];
  byTaxRate: AccountantTaxBucket[];
  byCategory: AccountantCategoryBucket[];
}

export type WorkspacePulseEventType =
  | "receipt.received"
  | "receipt.updated"
  | "receipt.decided"
  | "receipt.deleted"
  | "billing.updated"
  | "messaging.linked"
  | "workspace.reset";

export type WorkspacePulseSource =
  | "upload"
  | "email"
  | "telegram"
  | "whatsapp"
  | "mcp"
  | "billing"
  | "web";

export interface WorkspacePulseEvent {
  workspaceId: string;
  seq: number;
  eventId: string;
  eventType: WorkspacePulseEventType;
  source: WorkspacePulseSource;
  invoiceId?: string;
  vendorName?: string;
  invoiceNumber?: string;
  count?: number;
  updatedAt: string;
}

export interface LedgerPreviewRow {
  id: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  vendorName: string;
  supplierTaxId?: string;
  category: ExpenseCategory;
  currency: string;
  subtotalMillis: number;
  taxRateBps: number;
  taxMillis: number;
  amountMillis: number;
  status: InvoiceStatus;
  source: string;
  driveFolderPath: string;
  driveFileUrl?: string;
}

export interface LedgerPreviewData {
  driveRootPath: string;
  spreadsheetName: string;
  invoicesTabName: string;
  summaryTabName: string;
  isLive: boolean;
  rootFolderUrl?: string;
  spreadsheetUrl?: string;
  rows: LedgerPreviewRow[];
}

export interface EmailNotificationPreferences {
  productAlerts: boolean;
  monthlyReminders: boolean;
  marketingOptIn: boolean;
  marketingOptInAt?: string;
  marketingOptInSource?: "settings" | "newsletter_double_opt_in";
  unsubscribedAt?: string;
}

export const DEFAULT_EMAIL_PREFERENCES: Pick<
  EmailNotificationPreferences,
  "productAlerts" | "monthlyReminders" | "marketingOptIn"
> = {
  productAlerts: true,
  monthlyReminders: false,
  marketingOptIn: false,
};

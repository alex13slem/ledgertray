import type {
  ByokAiProvider,
  FeedbackCategory,
  LedgerPreviewData,
  PlanId,
  WorkspacePulseEvent,
  WorkspacePulseEventType,
  WorkspacePulseSource,
} from "@ledgertray/shared";
import type { AppLocale } from "@/i18n/routing";
import type {
  CountryCode,
  CurrencyCode,
  DemoInvoice,
  DemoRole,
  DemoTenantId,
  ExpenseCategory,
  InvoiceStatus,
  TaxProfile,
} from "./demo-data";

export type {
  ByokAiProvider,
  LedgerPreviewData,
  PlanId,
  WorkspacePulseEvent,
  WorkspacePulseEventType,
  WorkspacePulseSource,
};
export type WorkbenchMode = "demo" | "live";

export interface AuthContext {
  mode: WorkbenchMode;
  role: DemoRole;
  tenantId: DemoTenantId;
}

export interface SessionResponse {
  authenticated: boolean;
  mode: "live" | "anon";
  googleOAuthConfigured: boolean;
  googleConnected?: boolean;
  user?: { id: string; email: string; name: string; picture?: string };
  settings?: WorkspaceSettings;
  taxProfiles: TaxProfile[];
}

export interface WorkspaceSettings {
  email?: string;
  name?: string;
  picture?: string;
  businessName: string;
  businessTaxId?: string;
  countryCode: CountryCode;
  vatRegistered: boolean;
  defaultCurrency: CurrencyCode;
  locale: AppLocale;
  planId: PlanId;
  billingProvider?: "paddle";
  cancelAtPeriodEnd?: boolean;
  proLifetime?: boolean;
  telegramChatId?: string;
  telegramUsername?: string;
  whatsappPhone?: string;
  inboundEmailToken?: string;
}

export interface OcrStatus {
  mode: "live" | "demo";
  provider: string;
  source?: "byok" | "none";
}

export interface LedgerCategorySummary {
  category: ExpenseCategory;
  count: number;
  approvedMillis: number;
  taxApprovedMillis: number;
  inReviewMillis: number;
  returnedMillis: number;
}

export interface ConnectionsStatusResponse {
  ai: {
    connected: boolean;
    provider?: ByokAiProvider;
    model?: string;
    keyMask?: string;
    verifiedAt?: string;
  };
  google: {
    oauthConfigured: boolean;
    connected: boolean;
    email?: string;
    rootFolderUrl?: string;
    spreadsheetUrl?: string;
    connectedAt?: string;
  };
  ledgerPreview: LedgerPreviewData;
}

export interface MessagingStatusResponse {
  telegram: { configured: boolean; linked: boolean; username?: string; botUsername: string };
  whatsapp: { configured: boolean; linked: boolean; phone?: string; publicNumber: string };
  email: { configured: boolean; address: string; tokenMasked: string };
}

export interface BillingStatusResponse {
  mode: WorkbenchMode;
  planId: PlanId;
  proLifetime: boolean;
  hasProAccess: boolean;
  cancelAtPeriodEnd?: boolean;
  canManagePortal?: boolean;
  primaryProvider: "paddle";
  activeProvider: string;
  paddleConfigured: boolean;
  paddleClientToken?: string;
  entitlements: {
    telegramBot: boolean;
    whatsappBot: boolean;
    accountantExport: boolean;
    outboundWebhooks: boolean;
    mcpAccess: boolean;
  };
}

export type WebhookEventType =
  | "receipt.received"
  | "receipt.approved"
  | "receipt.returned";

export interface WebhookDeliveryRecord {
  id: string;
  event: WebhookEventType | "webhook.test";
  status: "delivered" | "failed";
  httpStatus?: number;
  error?: string;
  attemptCount: number;
  deliveredAt: string;
}

export interface WebhookStatus {
  enabled: boolean;
  url: string;
  events: WebhookEventType[];
  secretMask: string;
  deliveries: WebhookDeliveryRecord[];
  updatedAt?: string;
}

export type McpTokenScope = "read" | "read_write";

export interface McpTokenRecord {
  id: string;
  name: string;
  tokenPrefix: string;
  scope: McpTokenScope;
  createdAt: string;
  lastUsedAt?: string;
}

export interface AutomationsStatusResponse {
  mode: WorkbenchMode;
  proEnabled: boolean;
  webhook: WebhookStatus;
  availableEvents: WebhookEventType[];
  mcp: {
    endpointUrl: string;
    maxTokens: number;
    tokens: McpTokenRecord[];
  };
}

export interface AccountantSummary {
  totalCount: number;
  byStatus: { approved: number; in_review: number; returned: number };
  byCurrency: Array<{
    currency: string;
    count: number;
    subtotalMillis: number;
    taxMillis: number;
    totalMillis: number;
  }>;
  byTaxRate: Array<{
    currency: string;
    taxRateBps: number;
    count: number;
    subtotalMillis: number;
    taxMillis: number;
    totalMillis: number;
  }>;
  byCategory: Array<{
    currency: string;
    category: string;
    count: number;
    subtotalMillis: number;
    taxMillis: number;
    totalMillis: number;
  }>;
}

export interface AccountantExportMeta {
  businessName: string;
  businessTaxId?: string;
  fromDate: string;
  toDate: string;
  status: "approved" | "all";
  generatedAt: string;
  countryCode: CountryCode;
  countryName: string;
  vatRegistered: boolean;
  taxLabel: string;
  taxIdLabel: string;
  nonVatNote?: string;
}

export interface AccountantExportRow {
  id: string;
  invoiceDate: string;
  invoiceNumber: string;
  vendorName: string;
  supplierTaxId: string;
  category: string;
  currency: string;
  subtotalMillis: number;
  taxRateBps: number;
  taxMillis: number;
  amountMillis: number;
  status: InvoiceStatus;
  source: string;
  driveFileUrl: string;
  notes: string;
}

export interface AccountantExportResponse {
  fileName: string;
  pdfFileName: string;
  csv: string;
  meta: AccountantExportMeta;
  summary: AccountantSummary;
  count: number;
  rows: AccountantExportRow[];
}

export interface InvoiceEditPayload {
  vendorName?: string;
  invoiceNumber?: string;
  supplierTaxId?: string;
  invoiceDate?: string;
  dueDate?: string;
  subtotalMillis?: number;
  taxRateBps?: number;
  taxMillis?: number;
  amountMillis?: number;
  currency?: CurrencyCode;
  category?: ExpenseCategory;
  notes?: string;
}

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

function combineSignals(signal?: AbortSignal, timeoutMs = 25_000): AbortSignal {
  const timeoutSignal =
    typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
      ? AbortSignal.timeout(timeoutMs)
      : undefined;
  if (signal && timeoutSignal && typeof AbortSignal.any === "function") {
    return AbortSignal.any([signal, timeoutSignal]);
  }
  return signal ?? timeoutSignal ?? new AbortController().signal;
}

export function getDemoHeaders(auth: AuthContext | null): Record<string, string> {
  if (auth?.mode !== "demo") return {};
  return {
    "x-demo-mode": "true",
    "x-demo-role": auth.role,
    "x-demo-tenant": auth.tenantId,
  };
}

async function requestJson<T>(
  path: string,
  auth: AuthContext | null,
  options: {
    method?: "GET" | "POST";
    body?: Record<string, unknown>;
    signal?: AbortSignal;
    timeoutMs?: number;
  } = {},
): Promise<T> {
  const headers: Record<string, string> = getDemoHeaders(auth);
  const method = options.method ?? "GET";
  if (options.body || method === "POST") {
    headers["content-type"] = "application/json";
  }
  if (method === "POST") {
    headers["x-requested-with"] = "XMLHttpRequest";
  }

  const res = await fetch(`/api/ledgertray/${path}`, {
    method,
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
    credentials: auth?.mode === "demo" ? "omit" : "include",
    cache: "no-store",
    signal: combineSignals(options.signal, options.timeoutMs),
  });

  let payload: unknown = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }

  if (!res.ok) {
    const rec = payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {};
    const errObj = rec.error;
    const code =
      errObj && typeof errObj === "object" && "code" in errObj
        ? String((errObj as { code?: unknown }).code ?? "REQUEST_FAILED")
        : String(rec.code ?? "REQUEST_FAILED");
    const message =
      errObj && typeof errObj === "object" && "message" in errObj
        ? String((errObj as { message?: unknown }).message ?? res.statusText)
        : typeof errObj === "string"
          ? errObj
          : String(rec.message ?? (res.statusText || "Request failed"));
    throw new ApiError(res.status, code, message);
  }
  return payload as T;
}

export const fetchSession = (signal?: AbortSignal) =>
  requestJson<SessionResponse>("session", null, { signal });
export const startGoogleSignIn = (locale: AppLocale, returnTo?: string) => {
  const params = new URLSearchParams({ locale });
  if (returnTo) params.set("returnTo", returnTo);
  return requestJson<{ url: string }>(`session/google/start?${params.toString()}`, null);
};
export const logoutSession = () => requestJson<{ ok: boolean }>("session/logout", null, { method: "POST" });

export interface WorkspaceSettingsResponse {
  mode: WorkbenchMode;
  settings: WorkspaceSettings;
  taxProfile: TaxProfile;
}

export interface InvoicesResponse {
  mode: WorkbenchMode;
  tenantId: string;
  tenantName: string;
  storageSource: string;
  requiresGoogleConnect: boolean;
  ocrStatus: OcrStatus;
  invoices: DemoInvoice[];
}

export const fetchWorkspaceSettings = (auth: AuthContext, signal?: AbortSignal) =>
  requestJson<WorkspaceSettingsResponse>("workspace/settings", auth, { signal });
export const updateWorkspaceSettings = (
  auth: AuthContext,
  patch: Partial<Pick<WorkspaceSettings, "businessName" | "businessTaxId" | "countryCode" | "vatRegistered" | "defaultCurrency">>,
) =>
  requestJson<{ ok: boolean; settings: WorkspaceSettings; taxProfile: TaxProfile }>(
    "workspace/settings",
    auth,
    { method: "POST", body: patch },
  );

export const fetchInvoices = (auth: AuthContext, signal?: AbortSignal) =>
  requestJson<InvoicesResponse>("invoices", auth, { signal });

export const fetchInvoiceFilePreview = (
  auth: AuthContext,
  invoiceId: string,
  signal?: AbortSignal,
) =>
  requestJson<{ previewDataUrl: string; previewMimeType: string }>(
    `invoices/file?invoiceId=${encodeURIComponent(invoiceId)}`,
    auth,
    { signal },
  );

export const extractInvoice = (
  auth: AuthContext,
  input: {
    fileName?: string;
    mimeType?: string;
    contentBase64?: string;
    locale: AppLocale;
    manualEntry?: boolean;
    category?: ExpenseCategory;
  },
) =>
  requestJson<{ invoice: DemoInvoice }>("invoices/extract", auth, {
    method: "POST",
    body: input,
    timeoutMs: 60_000,
  });

export const updateInvoice = (auth: AuthContext, invoiceId: string, edits: InvoiceEditPayload) =>
  requestJson<{ invoice: DemoInvoice }>("invoices/update", auth, {
    method: "POST",
    body: { invoiceId, ...edits },
  });

export const decideInvoice = (
  auth: AuthContext,
  input: { invoiceId: string; decision: "approved" | "returned" } & InvoiceEditPayload,
) => requestJson<{ invoice: DemoInvoice }>("invoices/decide", auth, { method: "POST", body: { ...input } });

export const deleteInvoice = (auth: AuthContext, invoiceId: string) =>
  requestJson<{ deleted: boolean; invoiceId: string }>("invoices/delete", auth, {
    method: "POST",
    body: { invoiceId },
  });

export const reopenInvoice = (auth: AuthContext, invoiceId: string) =>
  requestJson<{ invoice: DemoInvoice }>("invoices/reopen", auth, {
    method: "POST",
    body: { invoiceId },
  });

export const fetchConnectionsStatus = (auth: AuthContext, signal?: AbortSignal) =>
  requestJson<ConnectionsStatusResponse>("connections/status", auth, { signal });
export const saveAiConnection = (
  auth: AuthContext,
  input: { provider: ByokAiProvider; apiKey: string; model?: string },
) =>
  requestJson<ConnectionsStatusResponse>("connections/ai", auth, {
    method: "POST",
    body: input,
    timeoutMs: 35_000,
  });
export const disconnectAiConnection = (auth: AuthContext) =>
  requestJson<ConnectionsStatusResponse>("connections/ai/disconnect", auth, { method: "POST" });
export const getGoogleAuthUrl = (auth: AuthContext, locale: AppLocale) =>
  requestJson<{ url: string }>(
    `connections/google/auth-url?locale=${encodeURIComponent(locale)}`,
    auth,
  );
export const disconnectGoogle = (auth: AuthContext) =>
  requestJson<ConnectionsStatusResponse>("connections/google/disconnect", auth, { method: "POST" });

export const fetchMessagingStatus = (auth: AuthContext, signal?: AbortSignal) =>
  requestJson<MessagingStatusResponse>("messaging/status", auth, { signal });
export const rotateInboundEmail = (auth: AuthContext) =>
  requestJson<{ ok: boolean; email: MessagingStatusResponse["email"] }>(
    "messaging/email/rotate",
    auth,
    { method: "POST" },
  );
export const issueMessagingLinkCode = (auth: AuthContext) =>
  requestJson<{ code: string; expiresAt: string; telegramDeepLink: string; whatsappDeepLink: string }>(
    "messaging/link-code",
    auth,
    { method: "POST" },
  );
export const disconnectMessaging = (auth: AuthContext, channel: "telegram" | "whatsapp") =>
  requestJson<{ ok: boolean }>("messaging/disconnect", auth, { method: "POST", body: { channel } });
export const simulateMessagingReceipt = (
  auth: AuthContext,
  channel: "telegram" | "whatsapp" | "email",
  locale: AppLocale,
) =>
  requestJson<{ ok: boolean; invoice: DemoInvoice; replyText: string }>(
    "messaging/simulate",
    auth,
    { method: "POST", body: { channel, locale } },
  );

export const exportAccountantReport = (
  auth: AuthContext,
  input: { fromDate: string; toDate: string; status: "approved" | "all" },
  signal?: AbortSignal,
) =>
  requestJson<AccountantExportResponse>("exports/accountant", auth, {
    method: "POST",
    body: input,
    signal,
  });

export const fetchAutomationsStatus = (auth: AuthContext, signal?: AbortSignal) =>
  requestJson<AutomationsStatusResponse>("automations/status", auth, { signal });
export const saveWebhookConfig = (
  auth: AuthContext,
  input: { enabled: boolean; url: string; events: WebhookEventType[] },
) =>
  requestJson<{ ok: boolean; webhook: WebhookStatus; signingSecret?: string }>(
    "automations/webhook",
    auth,
    { method: "POST", body: input },
  );
export const rotateWebhookSecret = (auth: AuthContext) =>
  requestJson<{ ok: boolean; webhook: WebhookStatus; signingSecret: string }>(
    "automations/webhook/rotate-secret",
    auth,
    { method: "POST" },
  );
export const testWebhookDelivery = (auth: AuthContext, demoSimulate?: boolean) =>
  requestJson<{ ok: boolean; delivery: WebhookDeliveryRecord; webhook: WebhookStatus }>(
    "automations/webhook/test",
    auth,
    { method: "POST", body: demoSimulate ? { demoSimulate: true } : {} },
  );
export const createMcpToken = (
  auth: AuthContext,
  input: { name: string; scope: McpTokenScope },
) =>
  requestJson<{
    ok: boolean;
    token: string;
    record: McpTokenRecord;
    tokens: McpTokenRecord[];
  }>("automations/mcp/tokens", auth, { method: "POST", body: input });
export const revokeMcpToken = (auth: AuthContext, tokenId: string) =>
  requestJson<{ ok: boolean; tokens: McpTokenRecord[] }>(
    "automations/mcp/tokens/revoke",
    auth,
    { method: "POST", body: { tokenId } },
  );

export const fetchBillingStatus = (auth: AuthContext, signal?: AbortSignal) =>
  requestJson<BillingStatusResponse>("billing/status", auth, { signal });
export const startBillingCheckout = (
  auth: AuthContext | null,
  target: "pro_monthly" | "pro_yearly" | "pro_lifetime",
  locale: AppLocale,
) =>
  requestJson<{
    ok: boolean;
    sandbox: boolean;
    provider: string;
    checkoutUrl: string;
    paddleClientToken?: string;
    planId?: string;
    proLifetime?: boolean;
    hasProAccess?: boolean;
  }>("billing/checkout", auth, { method: "POST", body: { target, locale } });
export const cancelBillingSubscription = (auth: AuthContext) =>
  requestJson<{ ok: boolean; planId: string }>("billing/cancel", auth, { method: "POST" });

export const resetDemoData = (auth: AuthContext) =>
  requestJson<{ ok: boolean; ocrStatus: OcrStatus; invoices: DemoInvoice[] }>("demo/reset", auth, {
    method: "POST",
  });

export type RealtimeBootstrapResponse =
  | {
      transport: "firestore";
      collection: "workspacePulse";
      docId: string;
      databaseId: string;
      customToken: string;
      latestPulse: WorkspacePulseEvent | null;
    }
  | {
      transport: "sse";
      ssePath: string;
      latestPulse: WorkspacePulseEvent | null;
    };

export const fetchRealtimeBootstrap = (auth: AuthContext, signal?: AbortSignal) =>
  requestJson<RealtimeBootstrapResponse>("workspace/realtime", auth, { signal });

export interface EmailPreferencesState {
  productAlerts: boolean;
  monthlyReminders: boolean;
  marketingOptIn: boolean;
  marketingOptInAt?: string;
  marketingOptInSource?: "settings" | "newsletter_double_opt_in";
  unsubscribedAt?: string;
}

export interface EmailPreferencesResponse {
  mode: WorkbenchMode;
  deliveryConfigured: boolean;
  preferences: EmailPreferencesState;
}

export const fetchEmailPreferences = (auth: AuthContext, signal?: AbortSignal) =>
  requestJson<EmailPreferencesResponse>("emails/preferences", auth, { signal });

export const updateEmailPreferences = (
  auth: AuthContext,
  patch: Partial<
    Pick<EmailPreferencesState, "productAlerts" | "monthlyReminders" | "marketingOptIn">
  >,
) =>
  requestJson<{
    ok: boolean;
    deliveryConfigured: boolean;
    preferences: EmailPreferencesState;
  }>("emails/preferences", auth, { method: "POST", body: patch });

export const subscribeNewsletter = (
  email: string,
  locale: AppLocale,
  turnstileToken: string,
  website?: string,
) =>
  requestJson<{ ok: boolean; pendingConfirmation: boolean }>(
    "emails/newsletter/subscribe",
    null,
    {
      method: "POST",
      body: {
        email,
        locale,
        turnstileToken,
        ...(website ? { website } : {}),
      },
    },
  );

export const confirmNewsletterToken = (token: string) =>
  requestJson<{ ok: boolean; locale: AppLocale }>(
    "emails/newsletter/confirm",
    null,
    { method: "POST", body: { token } },
  );

export const unsubscribeEmailToken = (token: string) =>
  requestJson<{ ok: boolean; locale: AppLocale }>("emails/unsubscribe", null, {
    method: "POST",
    body: { token },
  });

export const createBillingPortalSession = (auth: AuthContext) =>
  requestJson<{ ok: boolean; url: string }>("billing/portal-session", auth, {
    method: "POST",
  });

export const formatGoogleSheet = (auth: AuthContext) =>
  requestJson<{ ok: boolean; spreadsheetUrl?: string; styleVersion?: number }>(
    "connections/google/format-sheet",
    auth,
    { method: "POST" },
  );

export const deleteWorkspaceAccount = (auth: AuthContext) =>
  requestJson<{ ok: boolean }>("account/delete", auth, {
    method: "POST",
    body: { confirm: "DELETE" },
  });

export const submitFeedback = (
  auth: AuthContext,
  input: {
    category: FeedbackCategory;
    message: string;
    replyEmail?: string;
    locale: AppLocale;
    pageUrl?: string;
  },
) =>
  requestJson<{ ok: boolean; delivered: boolean }>("feedback", auth, {
    method: "POST",
    body: input,
  });

export const submitPublicContact = (input: {
  category: FeedbackCategory;
  replyEmail: string;
  message: string;
  locale: AppLocale;
  turnstileToken: string;
  website?: string;
  pageUrl?: string;
}) =>
  requestJson<{ ok: boolean; delivered: boolean }>("contact", null, {
    method: "POST",
    body: input,
  });

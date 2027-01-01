import { ApiError } from "./api";

type TranslateFn = (key: string) => string;

const ERROR_CODE_KEYS: Record<string, string> = {
  UNAUTHORIZED: "errors.sessionExpired",
  TENANT_FORBIDDEN: "errors.forbidden",
  FORBIDDEN: "errors.forbidden",
  DEMO_ONLY: "errors.forbidden",
  NOT_FOUND: "errors.notFound",
  DUPLICATE_INVOICE: "errors.duplicateInvoice",
  RECEIPT_LOCKED: "inspector.approvedLockedHint",
  ALREADY_DECIDED: "errors.alreadyDecided",
  INVALID_STATUS_TRANSITION: "errors.alreadyDecided",
  AI_KEY_INVALID: "errors.aiKeyInvalid",
  AI_RATE_LIMITED: "errors.aiRateLimited",
  AI_TIMEOUT: "errors.aiTimeout",
  AI_PROVIDER_ERROR: "errors.aiProviderError",
  OCR_KEY_REQUIRED: "errors.ocrKeyRequired",
  OCR_PARSE_FAILED: "errors.invalidDocument",
  NOT_A_RECEIPT: "errors.notAReceipt",
  INVALID_DOCUMENT: "errors.invalidDocument",
  PDF_UNSUPPORTED_BY_PROVIDER: "errors.pdfUnsupportedByProvider",
  GOOGLE_OAUTH_NOT_CONFIGURED: "auth.oauthNotConfigured",
  INVALID_OAUTH_CALLBACK: "queue.googleErrorToast",
  INVALID_OAUTH_STATE: "queue.googleErrorToast",
  BILLING_NOT_CONFIGURED: "errors.billingUnavailable",
  BILLING_CANCEL_FAILED: "errors.billingCancelFailed",
  NO_BILLING_CUSTOMER: "errors.noBillingCustomer",
  BILLING_PORTAL_FAILED: "connections.billingPortalError",
  PRO_REQUIRED: "errors.proRequired",
  INVALID_WEBHOOK_URL: "errors.invalidWebhookUrl",
  WEBHOOK_URL_BLOCKED: "errors.webhookUrlBlocked",
  MCP_TOKEN_LIMIT: "errors.mcpTokenLimit",
  CAPTCHA_FAILED: "contact.captchaError",
  RATE_LIMITED: "errors.rateLimited",
  PAYLOAD_TOO_LARGE: "errors.payloadTooLarge",
  INVALID_DATE_RANGE: "inspector.validationDateRange",
  INVALID_TAX_MATH: "errors.invalidTaxMath",
  VALIDATION_ERROR: "errors.validationFailed",
  INVALID_JSON: "errors.validationFailed",
  API_UNAVAILABLE: "errors.serviceUnavailable",
  INTERNAL_SERVER_ERROR: "errors.serverError",
};

export function isUnauthorizedError(err: unknown): boolean {
  return err instanceof ApiError && (err.status === 401 || err.code === "UNAUTHORIZED");
}

/**
 * Strictly maps API, timeout, and network errors to concise localized messages.
 * Never exposes raw server exception text, stack details, or internal error codes.
 */
export function getUserErrorMessage(
  err: unknown,
  t: TranslateFn,
  fallbackKey = "errors.generic",
): string {
  if (err instanceof ApiError) {
    const mapped = ERROR_CODE_KEYS[err.code];
    if (mapped) return t(mapped);
    if (err.status === 401) return t("errors.sessionExpired");
    if (err.status === 403) return t("errors.forbidden");
    if (err.status === 404) return t("errors.notFound");
    if (err.status === 413) return t("errors.payloadTooLarge");
    if (err.status === 429) return t("errors.rateLimited");
    if (err.status === 400) return t("errors.validationFailed");
    if (err.status === 502 || err.status === 503 || err.status === 504) {
      return t("errors.serviceUnavailable");
    }
    if (err.status >= 500) return t("errors.serverError");
    return t(fallbackKey);
  }
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return t("errors.networkOffline");
  }
  if (err instanceof Error && err.name === "TimeoutError") {
    return t("errors.requestTimeout");
  }
  if (err instanceof TypeError) {
    return t("errors.networkOffline");
  }
  return t(fallbackKey);
}

import { randomUUID } from "node:crypto";
import { corge } from "@corgelabs/corge";
import { findDuplicateInvoiceForVendor } from "@ledgertray/shared";
import { accountStore } from "./account-store";
import { recordAnalyticsEvent } from "./analytics";
import type { WorkspaceMode } from "./demo-auth";
import {
  demoStore,
  getWorkspaceName,
  type AppLocale,
  type StoredInvoice,
} from "./demo-store";
import { getValidGoogleAccessToken } from "./google-oauth";
import { syncInvoiceUploadToGoogle } from "./google-workspace";
import { formatAmountForLocale } from "./invoice-decisions";
import { listWorkspaceInvoices } from "./ledger-repository";
import { extractInvoiceWithProvider } from "./ocr-provider";
import { dispatchWorkspaceWebhook } from "./outbound-webhooks";
import { workspacePulse } from "./workspace-pulse";

export type MessagingChannel = "telegram" | "whatsapp" | "email";

const MAX_INLINE_PREVIEW_BYTES = 1_500_000;
const ALLOWED_MESSENGER_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
  "application/pdf",
  "text/plain",
]);

export const extractLinkCodeFromText = (text: string): string | null => {
  const match = /(?:^|\s)(LT-[A-Za-z0-9_-]{22})(?=\s|$)/.exec(text);
  return match ? match[1]! : null;
};

export const formatIntakeConfirmation = (
  locale: AppLocale,
  invoice: StoredInvoice,
): string => {
  const formatted = formatAmountForLocale(
    invoice.amountMillis,
    invoice.currency,
    locale,
  );
  switch (locale) {
    case "he":
      return `נוספה לבדיקה: ${invoice.vendorName} (${invoice.invoiceNumber}) — ${formatted}`;
    case "ar":
      return `تمت الإضافة للمراجعة: ${invoice.vendorName} (${invoice.invoiceNumber}) - ${formatted}`;
    case "es":
      return `Añadido para revisión: ${invoice.vendorName} (${invoice.invoiceNumber}) - ${formatted}`;
    case "de":
      return `Zur Prüfung hinzugefügt: ${invoice.vendorName} (${invoice.invoiceNumber}) - ${formatted}`;
    default:
      return `Added for review: ${invoice.vendorName} (${invoice.invoiceNumber}) - ${formatted}`;
  }
};

export const ingestMessengerReceipt = async (input: {
  workspaceId: string;
  mode: WorkspaceMode;
  channel: MessagingChannel;
  senderLabel: string;
  fileName: string;
  mimeType: string;
  contentBase64: string;
  inboundMessageId?: string;
  locale?: AppLocale;
  ctx: typeof corge;
}): Promise<{ invoice: StoredInvoice; replyText: string }> => {
  const normalizedMime = input.mimeType.split(";")[0]?.trim().toLowerCase() ?? "";
  if (!ALLOWED_MESSENGER_MIMES.has(normalizedMime)) {
    return corge.errors.httpError(
      400,
      "Unsupported file type. Send a JPG, PNG, WebP, HEIC photo, or PDF.",
      "UNSUPPORTED_MIME",
    );
  }
  if (input.mode === "live") {
    const google = accountStore.getGoogle(input.workspaceId);
    const accessToken = google ? await getValidGoogleAccessToken(input.workspaceId) : null;
    if (!google || !accessToken) {
      return corge.errors.httpError(
        422,
        "Connect your Google account before forwarding receipts.",
        "GOOGLE_NOT_CONNECTED",
      );
    }
  }

  const profile = accountStore.getProfile(input.workspaceId, input.locale);
  const locale = input.locale ?? profile.locale;
  const workspaceName = getWorkspaceName(input.workspaceId, profile.businessName);

  const extracted = await extractInvoiceWithProvider(input.ctx, {
    fileName: input.fileName,
    mimeType: normalizedMime,
    contentBase64: input.contentBase64,
    locale,
    tenantId: input.workspaceId,
    fallbackToManual: true,
  });

  if (input.mode === "demo") {
    const dup = findDuplicateInvoiceForVendor(
      demoStore.listByTenant(input.workspaceId),
      extracted.vendorName,
      extracted.invoiceNumber,
      undefined,
      extracted.supplierTaxId,
    );
    if (dup) {
      return corge.errors.httpError(409, "Receipt already exists.", "DUPLICATE_INVOICE", {
        details: { existingInvoiceId: dup.id },
      });
    }
  } else {
    const list = await listWorkspaceInvoices(input.workspaceId, "live", { fresh: true });
    const dup = findDuplicateInvoiceForVendor(
      list.invoices,
      extracted.vendorName,
      extracted.invoiceNumber,
      undefined,
      extracted.supplierTaxId,
    );
    if (dup) {
      return corge.errors.httpError(409, "Receipt already exists.", "DUPLICATE_INVOICE", {
        details: { existingInvoiceId: dup.id },
      });
    }
  }

  const approxBytes = Math.floor((input.contentBase64.length * 3) / 4);
  const canPreview =
    approxBytes <= MAX_INLINE_PREVIEW_BYTES &&
    (normalizedMime.startsWith("image/") || normalizedMime === "application/pdf");

  const invoiceId = `inv-${randomUUID().slice(0, 8)}`;
  const channelLabel =
    input.channel === "telegram"
      ? "Telegram"
      : input.channel === "whatsapp"
        ? "WhatsApp"
        : "Email";
  const auditChannel: "web" | "telegram" | "whatsapp" =
    input.channel === "email" ? "web" : input.channel;
  const record: StoredInvoice = {
    id: invoiceId,
    tenantId: input.workspaceId,
    tenantName: workspaceName,
    invoiceNumber: extracted.invoiceNumber,
    vendorName: extracted.vendorName,
    vendorEmail: extracted.vendorEmail,
    supplierTaxId: extracted.supplierTaxId,
    documentLocale: extracted.documentLocale,
    currency: extracted.currency,
    subtotalMillis: extracted.subtotalMillis,
    taxRateBps: extracted.taxRateBps,
    taxMillis: extracted.taxMillis,
    amountMillis: extracted.amountMillis,
    invoiceDate: extracted.invoiceDate,
    dueDate: extracted.dueDate,
    ocrConfidence: extracted.ocrConfidence,
    status: "in_review",
    category: extracted.category,
    source: input.channel,
    ...(input.inboundMessageId ? { inboundMessageId: input.inboundMessageId } : {}),
    previewDataUrl: canPreview
      ? `data:${normalizedMime};base64,${input.contentBase64}`
      : undefined,
    previewMimeType: canPreview ? normalizedMime : undefined,
    lineItems: extracted.lineItems,
    workflow: [
      { id: `wf-${randomUUID().slice(0, 6)}`, labelKey: "ocrScan", status: "done", durationMs: 260 },
      { id: `wf-${randomUUID().slice(0, 6)}`, labelKey: "duplicateCheck", status: "done", durationMs: 24 },
      { id: `wf-${randomUUID().slice(0, 6)}`, labelKey: "ledgerEntry", status: "done", durationMs: 88 },
    ],
    audit: [
      {
        id: `au-${randomUUID().slice(0, 8)}`,
        channel: auditChannel,
        actor: `${input.channel} (${input.senderLabel})`,
        action: {
          en: `Received receipt via ${channelLabel}`,
          he: `התקבלה קבלה דרך ${channelLabel}`,
          ar: `تم استلام إيصال عبر ${channelLabel}`,
          es: `Recibo recibido por ${channelLabel}`,
          de: `Beleg über ${channelLabel} empfangen`,
        },
        outcome: "ok",
        httpStatus: 201,
        timestamp: new Date().toISOString(),
      },
    ],
  };

  const synced = await syncInvoiceUploadToGoogle({
    tenantId: input.workspaceId,
    mode: input.mode,
    invoice: record,
    fileName: input.fileName,
    mimeType: normalizedMime,
    contentBase64: input.contentBase64,
  });

  const stored: StoredInvoice = {
    ...record,
    driveFileId: synced.driveFileId,
    driveFileUrl: synced.driveFileUrl,
    driveFolderPath: synced.driveFolderPath,
    sheetRowNumber: synced.sheetRowNumber,
  };

  if (input.mode === "demo") {
    demoStore.create(stored);
  }

  workspacePulse.emit(input.ctx, {
    workspaceId: input.workspaceId,
    eventType: "receipt.received",
    source: input.channel,
    invoiceId: stored.id,
    vendorName: stored.vendorName,
    invoiceNumber: stored.invoiceNumber,
  });
  recordAnalyticsEvent(
    input.ctx,
    input.mode === "demo"
      ? "demo_receipt_extracted"
      : input.channel === "telegram"
        ? "receipt_extracted_telegram"
        : "receipt_extracted_email",
  );
  dispatchWorkspaceWebhook(input.ctx, {
    workspaceId: input.workspaceId,
    mode: input.mode,
    event: "receipt.received",
    invoice: stored,
  });

  return {
    invoice: stored,
    replyText: formatIntakeConfirmation(locale, stored),
  };
};

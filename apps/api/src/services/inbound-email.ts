import { createHmac, timingSafeEqual } from "node:crypto";
import type { corge } from "@corgelabs/corge";
import { isDemoWorkspaceId } from "@ledgertray/shared";
import { accountStore } from "./account-store";
import { sendInboundFailedEmail } from "./email-dispatcher";
import type { EmailLocale } from "@ledgertray/emails";
import { ingestMessengerReceipt } from "./messaging-intake";

const MAX_INBOUND_FILE_BYTES = 5 * 1024 * 1024;
const MAX_INBOUND_ATTACHMENTS = 5;
const MAX_INBOUND_TEXT_BYTES = 256 * 1024;
const MAX_INBOUND_CLOCK_SKEW_SECONDS = 300;
const ALLOWED_EMAIL_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
  "application/pdf",
  "text/plain",
]);

export const getInboundEmailDomain = (): string =>
  (process.env.INBOUND_EMAIL_DOMAIN?.trim() || "ledgertray.com").toLowerCase();

export const getInboundEmailAddress = (token: string): string =>
  `receipts+${token.toLowerCase()}@${getInboundEmailDomain()}`;

export const maskInboundToken = (token: string): string => {
  if (token.length <= 6) return "••••••";
  return `${token.slice(0, 3)}••••${token.slice(-3)}`;
};

export const isInboundEmailConfigured = (): boolean =>
  Boolean(process.env.INBOUND_EMAIL_WEBHOOK_SECRET?.trim());

export const verifyInboundEmailSignature = (
  rawBody: string,
  signatureHeader: string | undefined,
  timestampHeader: string | undefined,
): boolean => {
  const secret = process.env.INBOUND_EMAIL_WEBHOOK_SECRET?.trim();
  if (!secret || !signatureHeader || !timestampHeader) return false;
  const trimmedTs = timestampHeader.trim();
  if (!/^\d{10,13}$/.test(trimmedTs)) return false;
  const numericTs = Number(trimmedTs);
  const tsSeconds = trimmedTs.length === 13 ? numericTs / 1000 : numericTs;
  const nowSeconds = Date.now() / 1000;
  if (!Number.isFinite(tsSeconds) || Math.abs(nowSeconds - tsSeconds) > MAX_INBOUND_CLOCK_SKEW_SECONDS) {
    return false;
  }
  const cleaned = signatureHeader.startsWith("sha256=")
    ? signatureHeader.slice("sha256=".length).trim().toLowerCase()
    : signatureHeader.trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(cleaned)) return false;
  const expected = createHmac("sha256", secret)
    .update(`${trimmedTs}.${rawBody}`, "utf8")
    .digest("hex")
    .toLowerCase();
  return timingSafeEqual(
    Buffer.from(cleaned, "hex"),
    Buffer.from(expected, "hex"),
  );
};

export const extractInboundTokenFromRecipient = (
  recipient: string,
): string | null => {
  const trimmed = recipient.trim();
  const angleMatch = /<([^>]+)>/.exec(trimmed);
  const email = (angleMatch?.[1] ?? trimmed).trim().toLowerCase();
  const match = /^receipts\+([a-z0-9]{8,32})@/.exec(email);
  return match?.[1] ?? null;
};

export interface InboundEmailAttachment {
  fileName?: string;
  mimeType?: string;
  contentBase64?: string;
}

export interface InboundEmailPayload {
  to?: string;
  from?: string;
  subject?: string;
  messageId?: string;
  text?: string;
  attachments?: InboundEmailAttachment[];
}

export const handleInboundEmailWebhook = async (
  payload: InboundEmailPayload,
  ctx: typeof corge,
): Promise<{
  ok: boolean;
  action: string;
  imported: number;
  skipped: number;
  invoiceIds: string[];
}> => {
  const recipient = payload.to?.trim() ?? "";
  const token = extractInboundTokenFromRecipient(recipient);
  if (!token) {
    return { ok: true, action: "invalid_recipient", imported: 0, skipped: 0, invoiceIds: [] };
  }

  const workspaceId = await accountStore.findWorkspaceByInboundEmailTokenAsync(token, ctx);
  if (!workspaceId) {
    return { ok: true, action: "unknown_token", imported: 0, skipped: 0, invoiceIds: [] };
  }

  const messageId = payload.messageId?.trim() ?? "";
  if (messageId) {
    const seen = accountStore.getImportedEmailMessageIds(workspaceId);
    if (seen.includes(messageId)) {
      return { ok: true, action: "duplicate", imported: 0, skipped: 1, invoiceIds: [] };
    }
  }

  const isDemo = isDemoWorkspaceId(workspaceId);
  const senderLabel = (payload.from?.trim() || "forwarded email").slice(0, 80);
  const validAttachments = (payload.attachments ?? [])
    .filter((att) => {
      const mime = (att.mimeType ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
      if (!ALLOWED_EMAIL_MIMES.has(mime) || !att.contentBase64) return false;
      const bytes = Buffer.from(att.contentBase64, "base64").byteLength;
      return bytes > 0 && bytes <= MAX_INBOUND_FILE_BYTES;
    })
    .slice(0, MAX_INBOUND_ATTACHMENTS);

  const boundedText =
    typeof payload.text === "string" && payload.text.trim()
      ? payload.text.trim().slice(0, MAX_INBOUND_TEXT_BYTES)
      : "";

  const targets: Array<{ fileName: string; mimeType: string; contentBase64: string }> =
    validAttachments.length > 0
      ? validAttachments.map((att, idx) => ({
          fileName: (att.fileName?.trim() || `email-receipt-${idx + 1}.pdf`).slice(0, 120),
          mimeType: (att.mimeType ?? "application/pdf").split(";")[0]!.trim().toLowerCase(),
          contentBase64: att.contentBase64!,
        }))
      : boundedText
        ? [
            {
              fileName: `email-body-${Date.now()}.txt`,
              mimeType: "text/plain",
              contentBase64: Buffer.from(
                [payload.subject ? `Subject: ${payload.subject.slice(0, 200)}` : "", boundedText]
                  .filter(Boolean)
                  .join("\n"),
                "utf8",
              ).toString("base64"),
            },
          ]
        : [];

  if (targets.length === 0) {
    if (!isDemo) {
      const profile = accountStore.getProfile(workspaceId);
      if (profile.email && accountStore.getEmailPreferences(workspaceId).productAlerts) {
        const hadAttachment = (payload.attachments ?? []).length > 0;
        const oversized = (payload.attachments ?? []).some((att) => {
          if (!att.contentBase64) return false;
          return Buffer.from(att.contentBase64, "base64").byteLength > MAX_INBOUND_FILE_BYTES;
        });
        void sendInboundFailedEmail(ctx, {
          email: profile.email,
          locale: profile.locale as EmailLocale,
          reason: oversized
            ? "file_too_large"
            : hadAttachment
              ? "unsupported_type"
              : "no_supported_content",
          subject: payload.subject?.slice(0, 140),
        }).catch((err) => {
          console.error("[emails] inbound_failed email failed:", err);
        });
      }
    }
    return { ok: true, action: "no_supported_content", imported: 0, skipped: 0, invoiceIds: [] };
  }

  const invoiceIds: string[] = [];
  let skipped = 0;

  for (let i = 0; i < targets.length; i += 1) {
    const item = targets[i]!;
    try {
      const { invoice } = await ingestMessengerReceipt({
        workspaceId,
        mode: isDemo ? "demo" : "live",
        channel: "email",
        senderLabel,
        fileName: item.fileName,
        mimeType: item.mimeType,
        contentBase64: item.contentBase64,
        inboundMessageId: messageId ? (targets.length > 1 ? `${messageId}#${i}` : messageId) : undefined,
        ctx,
      });
      invoiceIds.push(invoice.id);
    } catch (err) {
      console.error("[inbound-email] ingest skipped:", err instanceof Error ? err.message : err);
      skipped += 1;
    }
  }

  if (messageId && invoiceIds.length > 0) {
    accountStore.addImportedEmailMessageId(workspaceId, messageId);
  }

  return {
    ok: true,
    action: invoiceIds.length > 0 ? "ingested" : "skipped",
    imported: invoiceIds.length,
    skipped,
    invoiceIds,
  };
};

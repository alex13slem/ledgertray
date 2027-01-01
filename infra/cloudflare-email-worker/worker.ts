/**
 * Cloudflare Email Routing Worker for LedgerTray inbound receipts.
 * Subaddressing (RFC 5233) on receipts+<token>@ledgertray.com -> parses MIME with postal-mime -> HMAC-SHA256 POST
 * to LEDGERTRAY_INBOUND_WEBHOOK_URL (/api/webhooks/inbound-email).
 *
 * Required worker secrets / vars:
 *   - LEDGERTRAY_INBOUND_WEBHOOK_URL (e.g. https://api.ledgertray.com/api/webhooks/inbound-email)
 *   - INBOUND_EMAIL_WEBHOOK_SECRET (matching API env)
 *
 * Dependency in worker deployment: postal-mime
 */
import PostalMime from "postal-mime";

export interface Env {
  LEDGERTRAY_INBOUND_WEBHOOK_URL: string;
  INBOUND_EMAIL_WEBHOOK_SECRET: string;
}

interface ForwardableEmailMessage {
  readonly from: string;
  readonly to: string;
  readonly raw: ReadableStream<Uint8Array>;
  readonly rawSize: number;
  setReject(reason: string): void;
}

const MAX_RAW_EMAIL_BYTES = 15 * 1024 * 1024;
const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;
const MAX_ATTACHMENTS = 5;
const MAX_TEXT_CHARS = 256 * 1024;
const ALLOWED_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
  "application/pdf",
  "text/plain",
]);

const toBase64 = (bytes: Uint8Array): string => {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
};

const signBodyHex = async (secret: string, rawBody: string): Promise<string> => {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(rawBody));
  return [...new Uint8Array(sig)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
};

export default {
  async email(message: ForwardableEmailMessage, env: Env): Promise<void> {
    if (!/^receipts\+[a-z0-9]{8,32}@/i.test(message.to.trim())) {
      message.setReject("Invalid recipient");
      return;
    }
    if (message.rawSize > MAX_RAW_EMAIL_BYTES) {
      message.setReject("Message too large");
      return;
    }

    const rawBytes = await new Response(message.raw).arrayBuffer();
    const parsed = await new PostalMime().parse(rawBytes);

    const attachments = (parsed.attachments ?? [])
      .map((att) => {
        const mimeType = (att.mimeType ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
        const content =
          att.content instanceof ArrayBuffer
            ? new Uint8Array(att.content)
            : typeof att.content === "string"
              ? new TextEncoder().encode(att.content)
              : new Uint8Array(att.content);
        if (!ALLOWED_MIMES.has(mimeType) || content.byteLength === 0 || content.byteLength > MAX_ATTACHMENT_BYTES) {
          return null;
        }
        return {
          fileName: att.filename || "receipt.pdf",
          mimeType,
          contentBase64: toBase64(content),
        };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item))
      .slice(0, MAX_ATTACHMENTS);

    const bodyJson = JSON.stringify({
      to: message.to,
      from: message.from,
      subject: (parsed.subject ?? "").slice(0, 200),
      messageId: parsed.messageId ?? "",
      text: (parsed.text ?? "").slice(0, MAX_TEXT_CHARS),
      attachments,
    });

    const timestamp = String(Math.floor(Date.now() / 1000));
    const sig = await signBodyHex(
      env.INBOUND_EMAIL_WEBHOOK_SECRET,
      `${timestamp}.${bodyJson}`,
    );
    const res = await fetch(env.LEDGERTRAY_INBOUND_WEBHOOK_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-ledgertray-timestamp": timestamp,
        "x-ledgertray-signature": `sha256=${sig}`,
      },
      body: bodyJson,
    });

    if (!res.ok) {
      throw new Error(`Inbound webhook returned ${res.status}`);
    }
  },
};

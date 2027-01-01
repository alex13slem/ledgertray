import { createHmac, timingSafeEqual } from "node:crypto";
import { LRUCache } from "lru-cache";
import type { corge } from "@corgelabs/corge";
import { isDemoWorkspaceId } from "@ledgertray/shared";
import { accountStore } from "./account-store";
import { resolveWorkspaceBilling } from "./entitlements";
import {
  extractLinkCodeFromText,
  ingestMessengerReceipt,
} from "./messaging-intake";
import { workspacePulse } from "./workspace-pulse";

const GRAPH_VERSION = "v22.0";
const MAX_WHATSAPP_FILE_BYTES = 5 * 1024 * 1024;
const BOT_FETCH_TIMEOUT_MS = 15_000;
const TRUSTED_META_HOST_SUFFIXES = [
  ".fbsbx.com",
  ".facebook.com",
  ".fbcdn.net",
  ".whatsapp.net",
];
const DEDUP_TTL_MS = 15 * 60 * 1000;
const DEDUP_MAX_SIZE = 2000;
const seenWhatsappMessages = new LRUCache<string, true>({
  max: DEDUP_MAX_SIZE,
  ttl: DEDUP_TTL_MS,
});

const markSeenMessage = (id: string): boolean => {
  if (seenWhatsappMessages.has(id)) return false;
  seenWhatsappMessages.set(id, true);
  return true;
};

const isTrustedMetaMediaUrl = (rawUrl: string): boolean => {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return TRUSTED_META_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix));
  } catch {
    return false;
  }
};

export const isWhatsappConfigured = (): boolean =>
  Boolean(
    process.env.WHATSAPP_ACCESS_TOKEN?.trim() &&
      process.env.WHATSAPP_PHONE_NUMBER_ID?.trim(),
  );

export const getWhatsappDeepLink = (code: string): string => {
  const number = (process.env.WHATSAPP_PUBLIC_NUMBER?.trim() || "").replace(/\D+/g, "");
  const text = encodeURIComponent(`LINK ${code}`);
  return number ? `https://wa.me/${number}?text=${text}` : `https://wa.me/?text=${text}`;
};

export const verifyWhatsappChallengeToken = (
  mode: string | undefined,
  token: string | undefined,
): boolean => {
  const expected = process.env.WHATSAPP_VERIFY_TOKEN?.trim();
  if (mode !== "subscribe" || !expected || !token) return false;
  const a = Buffer.from(token.trim());
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
};

export const verifyWhatsappSignature = (
  rawBody: string,
  signatureHeader: string | undefined,
): boolean => {
  const secret = process.env.WHATSAPP_APP_SECRET?.trim();
  if (!secret) return false;
  if (!signatureHeader?.startsWith("sha256=")) return false;
  const provided = signatureHeader.slice("sha256=".length).trim().toLowerCase();
  const expected = createHmac("sha256", secret)
    .update(rawBody, "utf8")
    .digest("hex")
    .toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(provided)) return false;
  return timingSafeEqual(
    Buffer.from(provided, "hex"),
    Buffer.from(expected, "hex"),
  );
};

const sendWhatsappText = async (to: string, body: string): Promise<void> => {
  const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  if (!token || !phoneNumberId) return;
  await fetch(
    `https://graph.facebook.com/${GRAPH_VERSION}/${phoneNumberId}/messages`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to,
        type: "text",
        text: { body },
      }),
      signal: AbortSignal.timeout(BOT_FETCH_TIMEOUT_MS),
    },
  ).catch(() => {});
};

const downloadWhatsappMedia = async (
  mediaId: string,
): Promise<
  | { ok: true; contentBase64: string; mimeType: string }
  | { ok: false; reason: "too_large" | "failed" }
> => {
  const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  if (!token) return { ok: false, reason: "failed" };
  const metaRes = await fetch(
    `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(mediaId)}`,
    {
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(BOT_FETCH_TIMEOUT_MS),
    },
  );
  if (!metaRes.ok) return { ok: false, reason: "failed" };
  const meta = (await metaRes.json()) as {
    url?: string;
    mime_type?: string;
    file_size?: number;
  };
  if (!meta.url || !isTrustedMetaMediaUrl(meta.url)) {
    return { ok: false, reason: "failed" };
  }
  if (typeof meta.file_size === "number" && meta.file_size > MAX_WHATSAPP_FILE_BYTES) {
    return { ok: false, reason: "too_large" };
  }
  const dlRes = await fetch(meta.url, {
    headers: { authorization: `Bearer ${token}` },
    redirect: "error",
    signal: AbortSignal.timeout(BOT_FETCH_TIMEOUT_MS),
  });
  if (!dlRes.ok) return { ok: false, reason: "failed" };
  const contentLength = Number(dlRes.headers.get("content-length") ?? "0");
  if (contentLength > MAX_WHATSAPP_FILE_BYTES) {
    return { ok: false, reason: "too_large" };
  }
  if (!dlRes.body) return { ok: false, reason: "failed" };
  const reader = dlRes.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_WHATSAPP_FILE_BYTES) {
        await reader.cancel().catch(() => {});
        return { ok: false, reason: "too_large" };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const buf = Buffer.concat(chunks, totalBytes);
  return {
    ok: true,
    contentBase64: buf.toString("base64"),
    mimeType: meta.mime_type ?? "image/jpeg",
  };
};

interface WhatsappWebhookPayload {
  entry?: Array<{
    changes?: Array<{
      value?: {
        messages?: Array<{
          id?: string;
          from?: string;
          type?: string;
          text?: { body?: string };
          image?: { id?: string; mime_type?: string; caption?: string };
          document?: { id?: string; filename?: string; mime_type?: string; caption?: string };
        }>;
      };
    }>;
  }>;
}

export const handleWhatsappWebhook = async (
  payload: WhatsappWebhookPayload,
  ctx: typeof corge,
): Promise<{ ok: boolean; processed: number }> => {
  let processed = 0;
  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      for (const msg of change.value?.messages ?? []) {
        const from = msg.from?.trim();
        if (!from) continue;
        if (msg.id && !markSeenMessage(msg.id)) continue;

        const textBody = (
          msg.text?.body ??
          msg.image?.caption ??
          msg.document?.caption ??
          ""
        ).trim();
        const code = extractLinkCodeFromText(textBody);
        if (code) {
          if (accountStore.isLinkRateLimited(from)) {
            await sendWhatsappText(
              from,
              "Too many invalid link attempts. Wait 15 minutes and try again.",
            );
            continue;
          }
          const workspaceId = await accountStore.consumeLinkCodeAsync(code, ctx);
          if (!workspaceId) {
            accountStore.recordFailedLinkAttempt(from);
            await sendWhatsappText(
              from,
              "Code expired or invalid. Generate a new code in LedgerTray → Connections → WhatsApp.",
            );
            continue;
          }
          accountStore.clearLinkRateLimit(from);
          const { previousPhone } = accountStore.linkWhatsappPhone(workspaceId, from);
          workspacePulse.emit(ctx, {
            workspaceId,
            eventType: "messaging.linked",
            source: "whatsapp",
          });
          if (previousPhone && previousPhone !== from) {
            await sendWhatsappText(
              previousPhone,
              "Your LedgerTray workspace was linked to another WhatsApp number. Open LedgerTray → Connections → WhatsApp if this wasn't you.",
            );
          }
          await sendWhatsappText(
            from,
            "Connected to LedgerTray. Forward any receipt photo or PDF here to file it automatically.",
          );
          processed += 1;
          continue;
        }

        const workspaceId = await accountStore.findWorkspaceByWhatsappPhoneAsync(from, ctx);
        if (!workspaceId) {
          await sendWhatsappText(
            from,
            "Open LedgerTray → Connections → WhatsApp to get your linking code first.",
          );
          continue;
        }

        const mediaId = msg.document?.id ?? msg.image?.id;
        if (!mediaId) continue;

        const isDemo = isDemoWorkspaceId(workspaceId);
        if (!isDemo) {
          const billing = await resolveWorkspaceBilling(ctx, workspaceId, "live");
          if (!billing.entitlements.whatsappBot) {
            await sendWhatsappText(
              from,
              "WhatsApp receipt intake requires LedgerTray Pro. Upgrade in LedgerTray → Connections → Billing.",
            );
            continue;
          }
        }

        const media = await downloadWhatsappMedia(mediaId);
        if (!media.ok) {
          await sendWhatsappText(
            from,
            media.reason === "too_large"
              ? "File is too large (max 5 MB). Please send a smaller photo or PDF."
              : "Could not download attachment from WhatsApp.",
          );
          continue;
        }

        const mimeType =
          msg.document?.mime_type ?? msg.image?.mime_type ?? media.mimeType;
        const fileName =
          msg.document?.filename ??
          `whatsapp-${Date.now()}.${mimeType.includes("pdf") ? "pdf" : "jpg"}`;
        try {
          const { replyText } = await ingestMessengerReceipt({
            workspaceId,
            mode: isDemo ? "demo" : "live",
            channel: "whatsapp",
            senderLabel: from,
            fileName,
            mimeType,
            contentBase64: media.contentBase64,
            ctx,
          });
          await sendWhatsappText(from, replyText);
          processed += 1;
        } catch (err) {
          console.error("[whatsapp] receipt ingest failed:", err instanceof Error ? err.message : err);
          await sendWhatsappText(
            from,
            "Could not save this receipt right now. Please check your LedgerTray connections and try again.",
          );
        }
      }
    }
  }
  return { ok: true, processed };
};

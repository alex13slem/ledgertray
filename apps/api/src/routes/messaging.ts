import { corge, z } from "@corgelabs/corge";
import { supportedLocaleSchema } from "@config/collections";
import { accountStore } from "../services/account-store";
import { getCallerMode, getCallerWorkspaceId, isDeployedEnv } from "../services/demo-auth";
import {
  getInboundEmailAddress,
  handleInboundEmailWebhook,
  isInboundEmailConfigured,
  maskInboundToken,
  verifyInboundEmailSignature,
} from "../services/inbound-email";
import { ingestMessengerReceipt } from "../services/messaging-intake";
import { getClientIp, isRateLimited } from "../services/rate-limit";
import {
  getTelegramBotUsername,
  getTelegramDeepLink,
  handleTelegramUpdate,
  isTelegramConfigured,
  verifyTelegramSecretToken,
} from "../services/telegram-bot";
import {
  getWhatsappDeepLink,
  handleWhatsappWebhook,
  isWhatsappConfigured,
  verifyWhatsappChallengeToken,
  verifyWhatsappSignature,
} from "../services/whatsapp-bot";

const disconnectInput = z.strictObject({
  channel: z.enum(["telegram", "whatsapp"]),
});

const simulateInput = z.strictObject({
  channel: z.enum(["telegram", "whatsapp", "email"]),
  locale: supportedLocaleSchema.default("en"),
});

export const messagingRoutes = {
  "messaging-status": corge.define.route({
    mode: "rest",
    method: "GET",
    path: "/messaging/status",
    auth: "user",
    scopes: ["invoices:read"],
    description: "Return Telegram, WhatsApp, and personal inbound email forwarding status.",
    mcp: false,
    handler: async ({ callerAuth, corge: ctx }) => {
      if (getCallerMode(callerAuth) === "demo" && isDeployedEnv()) {
        return ctx.errors.httpError(
          403,
          "Messaging channel management requires a signed-in account.",
          "DEMO_ONLY",
        );
      }
      const workspaceId = getCallerWorkspaceId(callerAuth);
      await accountStore.hydrateWorkspace(workspaceId, ctx, { force: true });
      const profile = accountStore.getProfile(workspaceId);
      const emailToken = accountStore.getOrCreateInboundEmailToken(workspaceId);
      if (!profile.inboundEmailToken) {
        await accountStore.flush(workspaceId);
      }
      return {
        telegram: {
          configured: isTelegramConfigured(),
          linked: Boolean(profile.telegramChatId),
          username: profile.telegramUsername,
          botUsername: getTelegramBotUsername(),
        },
        whatsapp: {
          configured: isWhatsappConfigured(),
          linked: Boolean(profile.whatsappPhone),
          phone: profile.whatsappPhone,
          publicNumber: process.env.WHATSAPP_PUBLIC_NUMBER?.trim() || "",
        },
        email: {
          configured: isInboundEmailConfigured(),
          address: getInboundEmailAddress(emailToken),
          tokenMasked: maskInboundToken(emailToken),
        },
      };
    },
  }),

  "messaging-email-rotate": corge.define.route({
    mode: "rest",
    method: "POST",
    path: "/messaging/email/rotate",
    auth: "user",
    scopes: ["invoices:decide"],
    description: "Rotate the workspace personal inbound email forwarding address.",
    mcp: false,
    handler: async ({ callerAuth, corge: ctx }) => {
      if (getCallerMode(callerAuth) === "demo" && isDeployedEnv()) {
        return ctx.errors.httpError(
          403,
          "Messaging channel management requires a signed-in account.",
          "DEMO_ONLY",
        );
      }
      const workspaceId = getCallerWorkspaceId(callerAuth);
      await accountStore.hydrateWorkspace(workspaceId, ctx, { force: true });
      const nextToken = accountStore.rotateInboundEmailToken(workspaceId);
      await accountStore.flush(workspaceId);
      return {
        ok: true,
        email: {
          configured: isInboundEmailConfigured(),
          address: getInboundEmailAddress(nextToken),
          tokenMasked: maskInboundToken(nextToken),
        },
      };
    },
  }),

  "messaging-link-code": corge.define.route({
    mode: "rest",
    method: "POST",
    path: "/messaging/link-code",
    auth: "user",
    scopes: ["invoices:decide"],
    description: "Generate a 15-minute one-time linking code for Telegram and WhatsApp.",
    mcp: false,
    handler: async ({ callerAuth, corge: ctx }) => {
      if (getCallerMode(callerAuth) === "demo" && isDeployedEnv()) {
        return ctx.errors.httpError(
          403,
          "Messaging channel management requires a signed-in account.",
          "DEMO_ONLY",
        );
      }
      const workspaceId = getCallerWorkspaceId(callerAuth);
      const entry = accountStore.issueLinkCode(workspaceId);
      await accountStore.flush(workspaceId);
      return {
        code: entry.code,
        expiresAt: new Date(entry.expiresAtMs).toISOString(),
        telegramDeepLink: getTelegramDeepLink(entry.code),
        whatsappDeepLink: getWhatsappDeepLink(entry.code),
      };
    },
  }),

  "messaging-disconnect": corge.define.route({
    mode: "rest",
    method: "POST",
    path: "/messaging/disconnect",
    auth: "user",
    scopes: ["invoices:decide"],
    description: "Unlink Telegram chat or WhatsApp phone from this workspace.",
    mcp: false,
    input: disconnectInput,
    handler: async ({ input, callerAuth, corge: ctx }) => {
      if (getCallerMode(callerAuth) === "demo" && isDeployedEnv()) {
        return ctx.errors.httpError(
          403,
          "Messaging channel management requires a signed-in account.",
          "DEMO_ONLY",
        );
      }
      const workspaceId = getCallerWorkspaceId(callerAuth);
      await accountStore.hydrateWorkspace(workspaceId, ctx, { force: true });
      if (input.channel === "telegram") {
        accountStore.unlinkTelegramChat(workspaceId);
      } else {
        accountStore.unlinkWhatsappPhone(workspaceId);
      }
      await accountStore.flush(workspaceId);
      return { ok: true };
    },
  }),

  "messaging-simulate": corge.define.route({
    mode: "rest",
    method: "POST",
    path: "/messaging/simulate",
    auth: "user",
    scopes: ["invoices:submit"],
    description:
      "Simulate forwarding a receipt via Telegram or WhatsApp for demo/local testing.",
    mcp: false,
    input: simulateInput,
    handler: async ({ input, callerAuth, c, corge: ctx }) => {
      const workspaceId = getCallerWorkspaceId(callerAuth);
      const mode = getCallerMode(callerAuth);
      if (mode !== "demo") {
        return ctx.errors.httpError(
          403,
          "Simulated messenger receipts are only available in demo mode.",
          "DEMO_ONLY",
        );
      }
      if (isRateLimited(`simulate-ip:${getClientIp(c)}`, 20, 5 * 60 * 1000)) {
        return ctx.errors.httpError(
          429,
          "Too many simulated receipt requests. Please wait a few minutes.",
          "RATE_LIMITED",
        );
      }
      const suffix = String(Math.floor(1000 + Math.random() * 8999));
      const isTg = input.channel === "telegram";
      const isEmail = input.channel === "email";
      const prefix = isTg ? "TG" : isEmail ? "EM" : "WA";
      const vendor = isTg
        ? "Corner Coffee & Bakery"
        : isEmail
          ? "Cloud Hosting Europe"
          : "City Express Courier";
      const category = isTg
        ? "Travel & Transport"
        : isEmail
          ? "Software & Cloud"
          : "Supplies";
      const itemLabel = isTg
        ? "Client meeting receipt"
        : isEmail
          ? "Monthly hosting invoice"
          : "Same-day studio delivery";
      const senderLabel = isTg
        ? "@demo_bot"
        : isEmail
          ? "billing@cloudhost.example"
          : "+972 •••• 0192";

      const sampleText = [
        `Invoice: ${prefix}-2027-${suffix}`,
        `Vendor: ${vendor}`,
        "Email: receipts@vendor.example",
        `Currency: ${input.locale === "he" ? "ILS" : input.locale === "ar" ? "SAR" : input.locale === "de" || input.locale === "es" ? "EUR" : "USD"}`,
        `Amount: ${input.locale === "he" ? "118.00" : input.locale === "ar" ? "230.00" : "48.50"}`,
        `TaxRate: ${input.locale === "he" ? "18" : input.locale === "ar" ? "15" : input.locale === "de" ? "19" : input.locale === "es" ? "21" : "0"}`,
        `Date: ${new Date().toISOString().slice(0, 10)}`,
        `Locale: ${input.locale}`,
        `Category: ${category}`,
        `Item: ${itemLabel}`,
      ].join("\n");

      const { invoice, replyText } = await ingestMessengerReceipt({
        workspaceId,
        mode,
        channel: input.channel,
        senderLabel,
        fileName: `${input.channel}-receipt-${suffix}.txt`,
        mimeType: "text/plain",
        contentBase64: Buffer.from(sampleText, "utf8").toString("base64"),
        locale: input.locale,
        ctx,
      });
      return { ok: true, invoice, replyText };
    },
  }),

  "webhook-telegram": corge.define.route({
    mode: "rest",
    method: "POST",
    path: "/webhooks/telegram",
    auth: "public",
    description: "Telegram Bot API webhook for receipt photos/PDFs and /start linking.",
    mcp: false,
    handler: async ({ c, corge: ctx }) => {
      const secretHeader = c.req.header("x-telegram-bot-api-secret-token");
      if (!verifyTelegramSecretToken(secretHeader)) {
        return ctx.errors.httpError(401, "Invalid Telegram secret token", "UNAUTHORIZED");
      }
      const update = await c.req.json().catch(() => ({}));
      return handleTelegramUpdate(update, ctx);
    },
  }),

  "webhook-whatsapp-verify": corge.define.route({
    mode: "rest",
    method: "GET",
    path: "/webhooks/whatsapp",
    auth: "public",
    description: "Meta WhatsApp Cloud API webhook verification handshake.",
    mcp: false,
    handler: ({ c, corge: ctx }) => {
      const mode = c.req.query("hub.mode");
      const token = c.req.query("hub.verify_token");
      const challenge = c.req.query("hub.challenge") ?? "";
      if (!verifyWhatsappChallengeToken(mode, token)) {
        return ctx.errors.httpError(403, "Invalid WhatsApp verify token", "FORBIDDEN");
      }
      return c.text(challenge, 200);
    },
  }),

  "webhook-whatsapp-receive": corge.define.route({
    mode: "rest",
    method: "POST",
    path: "/webhooks/whatsapp",
    auth: "public",
    rawBody: true,
    description: "Meta WhatsApp Cloud API webhook for forwarded receipt photos and PDFs.",
    mcp: false,
    handler: async ({ c, corge: ctx, rawBody }) => {
      const bodyStr = typeof rawBody === "string" ? rawBody : await c.req.text();
      const sig = c.req.header("x-hub-signature-256");
      if (!verifyWhatsappSignature(bodyStr, sig)) {
        return ctx.errors.httpError(401, "Invalid WhatsApp HMAC signature", "INVALID_SIGNATURE");
      }
      let payload = {};
      try {
        payload = bodyStr ? JSON.parse(bodyStr) : {};
      } catch {
        return ctx.errors.httpError(400, "Invalid JSON payload", "INVALID_JSON");
      }
      return handleWhatsappWebhook(payload, ctx);
    },
  }),

  "webhook-inbound-email": corge.define.route({
    mode: "rest",
    method: "POST",
    path: "/webhooks/inbound-email",
    auth: "public",
    rawBody: true,
    description: "HMAC-signed inbound email webhook from Cloudflare Email Worker.",
    mcp: false,
    handler: async ({ c, corge: ctx, rawBody }) => {
      const bodyStr = typeof rawBody === "string" ? rawBody : await c.req.text();
      const sig = c.req.header("x-ledgertray-signature");
      const timestamp = c.req.header("x-ledgertray-timestamp");
      if (!verifyInboundEmailSignature(bodyStr, sig, timestamp)) {
        return ctx.errors.httpError(
          401,
          "Invalid inbound email signature",
          "INVALID_SIGNATURE",
        );
      }
      let payload = {};
      try {
        payload = bodyStr ? JSON.parse(bodyStr) : {};
      } catch {
        return ctx.errors.httpError(400, "Invalid JSON payload", "INVALID_JSON");
      }
      return handleInboundEmailWebhook(payload, ctx);
    },
  }),
};

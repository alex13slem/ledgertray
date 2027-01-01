import { AsyncLocalStorage } from "node:async_hooks";
import { timingSafeEqual } from "node:crypto";
import { Bot, type Context, type Transformer } from "grammy";
import type { Update } from "grammy/types";
import type { corge } from "@corgelabs/corge";
import { isDemoWorkspaceId } from "@ledgertray/shared";
import { accountStore } from "./account-store";
import { recordAnalyticsEvent } from "./analytics";
import { getWorkspaceName, type AppLocale } from "./demo-store";
import { resolveWorkspaceBilling } from "./entitlements";
import { listWorkspaceInvoices } from "./ledger-repository";
import { extractLinkCodeFromText, ingestMessengerReceipt } from "./messaging-intake";
import {
  googleNotConnectedView,
  handleTelegramCallback,
  handleTelegramCommand,
  handleTelegramSearch,
} from "./telegram-commands";
import {
  formatTelegramHelp,
  getTelegramMessage,
  getTelegramUi,
  resolveTelegramLocale,
} from "./telegram-i18n";
import {
  ensureTelegramBotSetupSynced,
  syncTelegramBotCommandsWithBot,
  syncTelegramWebhookAllowedUpdatesWithBot,
} from "./telegram-setup";
import {
  buildActionLinkKeyboard,
  getLedgerUrl,
  renderConnectedView,
  renderDuplicateReceiptView,
  renderHomeView,
  renderReceiptDetailView,
  renderUnlinkedView,
  type TelegramView,
} from "./telegram-ui";
import { workspacePulse } from "./workspace-pulse";

export const DEFAULT_TELEGRAM_BOT_USERNAME = "ledgertray_bot";
const MAX_TELEGRAM_FILE_BYTES = 5 * 1024 * 1024;
const BOT_FETCH_TIMEOUT_MS = 15_000;
const DEDUP_TTL_MS = 15 * 60 * 1000;
const DEDUP_MAX_SIZE = 2000;
const seenTelegramUpdates = new Map<string, number>();

export interface TelegramHandleResult {
  ok: boolean;
  action: string;
  invoiceId?: string;
}

type RequestStore = { corge: typeof corge; outcome: TelegramHandleResult };
const requestStorage = new AsyncLocalStorage<RequestStore>();

const markSeenUpdate = (key: string): boolean => {
  const now = Date.now();
  if (seenTelegramUpdates.size > DEDUP_MAX_SIZE) {
    for (const [k, exp] of seenTelegramUpdates) {
      if (exp <= now) seenTelegramUpdates.delete(k);
    }
  }
  const prev = seenTelegramUpdates.get(key);
  if (prev && prev > now) return false;
  seenTelegramUpdates.set(key, now + DEDUP_TTL_MS);
  return true;
};

export const isTelegramConfigured = (): boolean =>
  Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim());

export const getTelegramBotUsername = (): string =>
  process.env.TELEGRAM_BOT_USERNAME?.trim() || DEFAULT_TELEGRAM_BOT_USERNAME;

export const getTelegramDeepLink = (code: string): string =>
  `https://t.me/${getTelegramBotUsername().replace(/^@/, "")}?start=${encodeURIComponent(code)}`;

export const verifyTelegramSecretToken = (headerValue: string | undefined): boolean => {
  const expected = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  if (!expected || !headerValue) return false;
  const a = Buffer.from(headerValue.trim());
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
};

const replyView = async (ctx: Context, view: TelegramView): Promise<void> => {
  await ctx.reply(view.text, {
    ...(view.parseMode ? { parse_mode: view.parseMode } : {}),
    ...(view.replyMarkup ? { reply_markup: view.replyMarkup } : {}),
    link_preview_options: { is_disabled: true },
  });
};

const editView = async (ctx: Context, view: TelegramView): Promise<boolean> => {
  try {
    await ctx.editMessageText(view.text, {
      ...(view.parseMode ? { parse_mode: view.parseMode } : {}),
      ...(view.replyMarkup ? { reply_markup: view.replyMarkup } : {}),
      link_preview_options: { is_disabled: true },
    });
    return true;
  } catch (err) {
    return err instanceof Error && err.message.includes("message is not modified");
  }
};

const resolveStatusView = async (
  ctx: Context,
  statusMessageId: number | undefined,
  view: TelegramView,
): Promise<void> => {
  if (statusMessageId !== undefined && ctx.chat?.id !== undefined) {
    try {
      await ctx.api.editMessageText(ctx.chat.id, statusMessageId, view.text, {
        ...(view.parseMode ? { parse_mode: view.parseMode } : {}),
        ...(view.replyMarkup ? { reply_markup: view.replyMarkup } : {}),
        link_preview_options: { is_disabled: true },
      });
      return;
    } catch {
      // Fallback to sending a new message if placeholder cannot be edited
    }
  }
  await replyView(ctx, view);
};

const upgradeRequiredView = (locale: AppLocale): TelegramView => ({
  text: getTelegramMessage("upgradeRequired", locale),
  replyMarkup: buildActionLinkKeyboard(
    getTelegramUi(locale).upgradePro,
    getLedgerUrl(locale, false, "tab=billing"),
  ),
});

const getSenderLabel = (ctx: Context, chatId: string): string =>
  ctx.from?.username ? `@${ctx.from.username}` : ctx.from?.first_name ?? chatId;

const resolveBoundWorkspace = async (chatId: string, corgeCtx: typeof corge) => {
  const workspaceId = await accountStore.findWorkspaceByTelegramChatAsync(chatId, corgeCtx);
  if (!workspaceId) return null;
  return { workspaceId, isDemo: isDemoWorkspaceId(workspaceId) };
};

const ensureProAllowed = async (
  corgeCtx: typeof corge,
  workspaceId: string,
  isDemo: boolean,
): Promise<boolean> => {
  if (isDemo) return true;
  const billing = await resolveWorkspaceBilling(corgeCtx, workspaceId, "live");
  return billing.entitlements.telegramBot;
};

const downloadFileBytes = async (
  ctx: Context,
  fileId: string,
  token: string,
): Promise<{ ok: true; contentBase64: string } | { ok: false; reason: "too_large" | "failed" }> => {
  const file = await ctx.api.getFile(fileId).catch(() => null);
  if (!file?.file_path) return { ok: false, reason: "failed" };
  if (file.file_size && file.file_size > MAX_TELEGRAM_FILE_BYTES) return { ok: false, reason: "too_large" };
  const dlRes = await fetch(
    `https://api.telegram.org/file/bot${token}/${file.file_path}`,
    { signal: AbortSignal.timeout(BOT_FETCH_TIMEOUT_MS) },
  ).catch(() => null);
  if (!dlRes?.ok) return { ok: false, reason: "failed" };
  if (Number(dlRes.headers.get("content-length") ?? "0") > MAX_TELEGRAM_FILE_BYTES) {
    return { ok: false, reason: "too_large" };
  }
  const buf = Buffer.from(await dlRes.arrayBuffer());
  if (buf.byteLength > MAX_TELEGRAM_FILE_BYTES) return { ok: false, reason: "too_large" };
  return { ok: true, contentBase64: buf.toString("base64") };
};

const buildBot = (token: string): Bot => {
  const bot = new Bot(token, {
    botInfo: {
      id: 0,
      is_bot: true,
      first_name: "LedgerTray",
      username: getTelegramBotUsername(),
      can_join_groups: false,
      can_read_all_group_messages: false,
      supports_inline_queries: false,
      can_connect_to_business: false,
      has_main_web_app: false,
      has_topics_enabled: false,
      allows_users_to_create_topics: false,
      supports_guest_queries: false,
      needs_inline_query_location: false,
      has_topic_sidebar: false,
      can_manage_bots: false,
      supports_join_request_queries: false,
    },
    client: {
      timeoutSeconds: 15,
    },
  });

  if (testApiTransformer) {
    bot.api.config.use(testApiTransformer);
  } else if (token === "__unconfigured__") {
    bot.api.config.use(async () => ({ ok: true, result: true }) as never);
  }

  const setOutcome = (res: TelegramHandleResult) => {
    const store = requestStorage.getStore();
    if (store) store.outcome = res;
  };
  const getCorge = () => requestStorage.getStore()!.corge;

  bot.catch(async (err) => {
    const ctx = err.ctx;
    const locale = resolveTelegramLocale(ctx.from?.language_code);
    console.error("[telegram] unhandled update error:", err.error instanceof Error ? err.error.message : err.error);
    const msg = getTelegramMessage("commandFailed", locale);
    if (ctx.callbackQuery) {
      await ctx.answerCallbackQuery({ text: msg.slice(0, 195) }).catch(() => {});
    } else if (ctx.chat?.type === "private") {
      await ctx.reply(msg).catch(() => {});
    }
    setOutcome({ ok: true, action: "error" });
  });

  // Private chats only + deduplication
  bot.use(async (ctx, next) => {
    const chat = ctx.chat ?? ctx.callbackQuery?.message?.chat;
    if (!chat?.id) return setOutcome({ ok: true, action: "ignored" });
    if (chat.type !== "private") {
      if (ctx.callbackQuery) await ctx.answerCallbackQuery().catch(() => {});
      return setOutcome({ ok: true, action: "ignored_non_private" });
    }
    const cbId = ctx.callbackQuery?.id;
    const dedupKey = cbId
      ? `cb:${cbId}`
      : ctx.update.update_id
        ? `u:${ctx.update.update_id}`
        : ctx.message?.message_id
          ? `m:${chat.id}:${ctx.message.message_id}`
          : "";
    if (dedupKey && !markSeenUpdate(dedupKey)) {
      if (cbId) await ctx.answerCallbackQuery().catch(() => {});
      return setOutcome({ ok: true, action: "duplicate" });
    }
    await next();
  });

  bot.on("callback_query:data", async (ctx) => {
    const chatId = String(ctx.callbackQuery.message!.chat.id);
    const data = ctx.callbackQuery.data.trim();
    const senderLocale = resolveTelegramLocale(ctx.from?.language_code);
    const corgeCtx = getCorge();
    const bound = await resolveBoundWorkspace(chatId, corgeCtx);
    if (!bound) {
      const view = renderUnlinkedView(senderLocale);
      await ctx.answerCallbackQuery({ text: view.text.slice(0, 195) }).catch(() => {});
      await editView(ctx, view);
      return setOutcome({ ok: true, action: "unlinked" });
    }
    const locale = resolveTelegramLocale(ctx.from?.language_code, accountStore.getProfile(bound.workspaceId).locale);
    if (data !== "noop" && !(await ensureProAllowed(corgeCtx, bound.workspaceId, bound.isDemo))) {
      const view = upgradeRequiredView(locale);
      await ctx.answerCallbackQuery({ text: view.text.slice(0, 195) }).catch(() => {});
      await editView(ctx, view);
      return setOutcome({ ok: true, action: "upgrade_required" });
    }
    const result = await handleTelegramCallback({ data, ...bound, chatId, locale, ctx: corgeCtx });
    await ctx.answerCallbackQuery(result.toast ? { text: result.toast.slice(0, 195) } : undefined).catch(() => {});
    if (result.view && !(await editView(ctx, result.view))) {
      await replyView(ctx, result.view);
    }
    setOutcome({ ok: true, action: result.action, invoiceId: result.invoiceId });
  });

  // One-time LT-... linking codes (from `/start LT-...` or plain text/caption)
  bot.on("message", async (ctx, next) => {
    const text = (ctx.message.text ?? ctx.message.caption ?? "").trim();
    const code = extractLinkCodeFromText(text);
    if (!code) return next();

    const chatId = String(ctx.chat.id);
    const senderLocale = resolveTelegramLocale(ctx.from?.language_code);
    const corgeCtx = getCorge();
    if (accountStore.isLinkRateLimited(chatId)) {
      await ctx.reply(getTelegramMessage("rateLimited", senderLocale));
      return setOutcome({ ok: true, action: "rate_limited" });
    }
    const workspaceId = await accountStore.consumeLinkCodeAsync(code, corgeCtx);
    if (!workspaceId) {
      accountStore.recordFailedLinkAttempt(chatId);
      await replyView(ctx, {
        text: getTelegramMessage("invalidCode", senderLocale),
        replyMarkup: renderUnlinkedView(senderLocale).replyMarkup,
      });
      return setOutcome({ ok: true, action: "invalid_code" });
    }
    accountStore.clearLinkRateLimit(chatId);
    const { previousChatId } = accountStore.linkTelegramChat(workspaceId, chatId, getSenderLabel(ctx, chatId));
    await accountStore.flush();
    if (!isDemoWorkspaceId(workspaceId)) recordAnalyticsEvent(corgeCtx, "connection_telegram_linked");
    workspacePulse.emit(corgeCtx, { workspaceId, eventType: "messaging.linked", source: "telegram" });

    const wsLocale = accountStore.getProfile(workspaceId).locale;
    if (previousChatId && previousChatId !== chatId) {
      await ctx.api.sendMessage(previousChatId, getTelegramMessage("relinkedElsewhere", wsLocale)).catch(() => {});
    }
    await replyView(ctx, renderConnectedView(resolveTelegramLocale(ctx.from?.language_code, wsLocale), isDemoWorkspaceId(workspaceId)));
    setOutcome({ ok: true, action: "linked" });
  });

  bot.on(["message:photo", "message:document"], async (ctx) => {
    const chatId = String(ctx.chat.id);
    const senderLocale = resolveTelegramLocale(ctx.from?.language_code);
    const corgeCtx = getCorge();
    const bound = await resolveBoundWorkspace(chatId, corgeCtx);
    if (!bound) {
      await replyView(ctx, renderUnlinkedView(senderLocale));
      return setOutcome({ ok: true, action: "unlinked" });
    }
    const locale = resolveTelegramLocale(ctx.from?.language_code, accountStore.getProfile(bound.workspaceId).locale);
    if (!(await ensureProAllowed(corgeCtx, bound.workspaceId, bound.isDemo))) {
      await replyView(ctx, upgradeRequiredView(locale));
      return setOutcome({ ok: true, action: "upgrade_required" });
    }

    const doc = ctx.message.document;
    const photo = ctx.message.photo?.length
      ? [...ctx.message.photo].sort((a, b) => (b.file_size ?? 0) - (a.file_size ?? 0))[0]
      : undefined;
    const declaredSize = doc?.file_size ?? photo?.file_size;
    if (declaredSize && declaredSize > MAX_TELEGRAM_FILE_BYTES) {
      await ctx.reply(getTelegramMessage("fileTooLarge", locale));
      return setOutcome({ ok: true, action: "file_too_large" });
    }

    await ctx.replyWithChatAction("typing").catch(() => {});
    const statusMsg = await ctx.reply(getTelegramUi(locale).scanningReceipt).catch(() => null);
    const statusMsgId = statusMsg?.message_id;

    const downloaded = await downloadFileBytes(ctx, doc?.file_id ?? photo!.file_id, token);
    if (!downloaded.ok) {
      await resolveStatusView(ctx, statusMsgId, {
        text: getTelegramMessage(downloaded.reason === "too_large" ? "fileTooLarge" : "downloadFailed", locale),
      });
      return setOutcome({ ok: false, action: downloaded.reason === "too_large" ? "file_too_large" : "download_failed" });
    }

    const caption = ctx.message.caption?.trim();
    const fileName = doc?.file_name
      ? doc.file_name
      : caption && !caption.startsWith("/")
        ? `${caption.slice(0, 80)}.jpg`
        : "Telegram Receipt.jpg";
    const mimeType = doc?.mime_type ?? (fileName.toLowerCase().endsWith(".pdf") ? "application/pdf" : "image/jpeg");

    try {
      const { invoice } = await ingestMessengerReceipt({
        workspaceId: bound.workspaceId,
        mode: bound.isDemo ? "demo" : "live",
        channel: "telegram",
        senderLabel: getSenderLabel(ctx, chatId),
        fileName,
        mimeType,
        contentBase64: downloaded.contentBase64,
        locale,
        ctx: corgeCtx,
      });
      await resolveStatusView(ctx, statusMsgId, renderReceiptDetailView({
        invoice,
        locale,
        isDemo: bound.isDemo,
        vatRegistered: accountStore.getProfile(bound.workspaceId).vatRegistered !== false,
        backStatus: "r",
        backPage: 0,
        headingOverride: getTelegramUi(locale).addedForReview,
      }));
      setOutcome({ ok: true, action: "ingested", invoiceId: invoice.id });
    } catch (err) {
      const errCode = (err as { code?: string } | null)?.code;
      if (errCode === "DUPLICATE_INVOICE") {
        const body = corgeCtx.errors.extractHttpErrorBody(err);
        const existingId =
          typeof (body?.details as { existingInvoiceId?: unknown } | undefined)?.existingInvoiceId === "string"
            ? (body!.details as { existingInvoiceId: string }).existingInvoiceId
            : undefined;
        await resolveStatusView(ctx, statusMsgId, renderDuplicateReceiptView({
          existingId,
          locale,
          isDemo: bound.isDemo,
        }));
        return setOutcome({ ok: true, action: "duplicate_invoice" });
      }
      if (errCode === "UNSUPPORTED_MIME") {
        await resolveStatusView(ctx, statusMsgId, {
          text: getTelegramMessage("unsupportedFileType", locale),
        });
        return setOutcome({ ok: true, action: "unsupported_mime" });
      }
      if (errCode === "GOOGLE_NOT_CONNECTED") {
        await resolveStatusView(ctx, statusMsgId, googleNotConnectedView(locale));
        return setOutcome({ ok: true, action: "google_not_connected" });
      }
      console.error("[telegram] receipt ingest failed:", err instanceof Error ? err.message : err);
      await resolveStatusView(ctx, statusMsgId, {
        text: getTelegramMessage("ingestFailed", locale),
      });
      setOutcome({ ok: true, action: "ingest_failed" });
    }
  });

  bot.on("message:text", async (ctx) => {
    const text = ctx.message.text.trim();
    const match = /^\/([a-zA-Z0-9_]+)(?:@[A-Za-z0-9_]+)?(?:\s+([\s\S]*))?$/.exec(text);
    const chatId = String(ctx.chat.id);
    const senderLocale = resolveTelegramLocale(ctx.from?.language_code);
    const corgeCtx = getCorge();

    const command = match?.[1]?.toLowerCase();
    const args = (match?.[2] ?? "").trim();

    const bound = await resolveBoundWorkspace(chatId, corgeCtx);
    if (command === "help") {
      const locale = bound
        ? resolveTelegramLocale(ctx.from?.language_code, accountStore.getProfile(bound.workspaceId).locale)
        : senderLocale;
      await replyView(ctx, {
        text: formatTelegramHelp(locale, Boolean(bound)),
        replyMarkup: bound ? renderConnectedView(locale, bound.isDemo).replyMarkup : renderUnlinkedView(locale).replyMarkup,
      });
      return setOutcome({ ok: true, action: "command_help" });
    }
    if (!bound) {
      await replyView(ctx, renderUnlinkedView(senderLocale));
      return setOutcome({ ok: true, action: "unlinked" });
    }
    if (!match || !command) {
      const locale = resolveTelegramLocale(ctx.from?.language_code, accountStore.getProfile(bound.workspaceId).locale);
      if (!(await ensureProAllowed(corgeCtx, bound.workspaceId, bound.isDemo))) {
        await replyView(ctx, upgradeRequiredView(locale));
        return setOutcome({ ok: true, action: "upgrade_required" });
      }
      const search = await handleTelegramSearch({ query: text, ...bound, locale });
      await replyView(ctx, search.view);
      return setOutcome({ ok: true, action: search.action, invoiceId: search.invoiceId });
    }

    const locale = resolveTelegramLocale(ctx.from?.language_code, accountStore.getProfile(bound.workspaceId).locale);

    if (command === "start") {
      if (!(await ensureProAllowed(corgeCtx, bound.workspaceId, bound.isDemo))) {
        await replyView(ctx, upgradeRequiredView(locale));
        return setOutcome({ ok: true, action: "upgrade_required" });
      }
      const list = await listWorkspaceInvoices(bound.workspaceId, bound.isDemo ? "demo" : "live");
      if (list.requiresGoogleConnect) {
        await replyView(ctx, googleNotConnectedView(locale));
        return setOutcome({ ok: true, action: "google_not_connected" });
      }
      const wsName = getWorkspaceName(bound.workspaceId, accountStore.getProfile(bound.workspaceId).businessName);
      await replyView(ctx, renderHomeView({ workspaceName: wsName, invoices: list.invoices, locale, isDemo: bound.isDemo }));
      return setOutcome({ ok: true, action: "already_linked" });
    }

    if (!["list", "summary", "approve", "return", "decide"].includes(command)) {
      await replyView(ctx, {
        text: getTelegramMessage("unknownCommand", locale),
        replyMarkup: renderConnectedView(locale, bound.isDemo).replyMarkup,
      });
      return setOutcome({ ok: true, action: "unknown_command" });
    }

    if (!(await ensureProAllowed(corgeCtx, bound.workspaceId, bound.isDemo))) {
      await replyView(ctx, upgradeRequiredView(locale));
      return setOutcome({ ok: true, action: "upgrade_required" });
    }
    const result = await handleTelegramCommand({ command, args, ...bound, chatId, locale, ctx: corgeCtx });
    await replyView(ctx, result.view);
    setOutcome({ ok: true, action: result.action, invoiceId: result.invoiceId });
  });

  return bot;
};

let cachedBot: { token: string; bot: Bot } | null = null;
let testApiTransformer: Transformer | null = null;

export const setTelegramApiTransformerForTests = (transformer: Transformer | null): void => {
  testApiTransformer = transformer;
  cachedBot = null;
};

const getBot = (token: string): Bot => {
  if (!cachedBot || cachedBot.token !== token) {
    cachedBot = { token, bot: buildBot(token) };
  }
  return cachedBot.bot;
};

export const syncTelegramWebhookAllowedUpdates = (): Promise<boolean> =>
  syncTelegramWebhookAllowedUpdatesWithBot(getBot);

export const syncTelegramBotCommands = (): Promise<boolean> =>
  syncTelegramBotCommandsWithBot(getBot);

export const handleTelegramUpdate = async (
  update: unknown,
  ctx: typeof corge,
): Promise<TelegramHandleResult> => {
  ensureTelegramBotSetupSynced(isTelegramConfigured(), getBot);
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim() || "__unconfigured__";
  const store: RequestStore = { corge: ctx, outcome: { ok: true, action: "ignored" } };
  await requestStorage.run(store, async () => {
    await getBot(token).handleUpdate(update as Update);
  });
  return store.outcome;
};

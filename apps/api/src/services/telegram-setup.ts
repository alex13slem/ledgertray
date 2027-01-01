import type { Bot } from "grammy";
import { isLiveGcp } from "./demo-auth";
import type { AppLocale } from "./demo-store";
import { TELEGRAM_BOT_COMMANDS } from "./telegram-i18n";

const REQUIRED_TELEGRAM_UPDATES = ["message", "callback_query"] as const;

let botSetupSynced = false;
let botSetupSyncPromise: Promise<void> | null = null;

export const syncTelegramWebhookAllowedUpdatesWithBot = async (
  getBot: (token: string) => Bot,
): Promise<boolean> => {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const secretToken = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  if (!token || !secretToken) return false;
  const bot = getBot(token);
  try {
    const info = await bot.api.getWebhookInfo();
    if (!info.url) return false;
    const alreadySynced =
      Array.isArray(info.allowed_updates) &&
      REQUIRED_TELEGRAM_UPDATES.every((u) => info.allowed_updates!.includes(u));
    if (alreadySynced) return true;
    await bot.api.setWebhook(info.url, {
      secret_token: secretToken,
      allowed_updates: [...REQUIRED_TELEGRAM_UPDATES],
    });
    return true;
  } catch (err) {
    console.error("[telegram] setWebhook allowed_updates failed:", err instanceof Error ? err.message : err);
    return false;
  }
};

export const syncTelegramBotCommandsWithBot = async (
  getBot: (token: string) => Bot,
): Promise<boolean> => {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return false;
  const bot = getBot(token);
  const targets: Array<{ lang?: Exclude<AppLocale, "en">; commands: typeof TELEGRAM_BOT_COMMANDS.en }> = [
    { commands: TELEGRAM_BOT_COMMANDS.en },
    { lang: "he", commands: TELEGRAM_BOT_COMMANDS.he },
    { lang: "ar", commands: TELEGRAM_BOT_COMMANDS.ar },
    { lang: "es", commands: TELEGRAM_BOT_COMMANDS.es },
    { lang: "de", commands: TELEGRAM_BOT_COMMANDS.de },
  ];
  let allOk = true;
  for (const target of targets) {
    try {
      await bot.api.setMyCommands(
        target.commands,
        target.lang ? { language_code: target.lang } : undefined,
      );
    } catch (err) {
      allOk = false;
      console.error("[telegram] setMyCommands failed:", target.lang ?? "default", err instanceof Error ? err.message : err);
    }
  }
  return allOk;
};

export const ensureTelegramBotSetupSynced = (
  isConfigured: boolean,
  getBot: (token: string) => Bot,
): void => {
  if (!isLiveGcp || !isConfigured || botSetupSynced || botSetupSyncPromise) return;
  botSetupSyncPromise = Promise.all([
    syncTelegramBotCommandsWithBot(getBot),
    syncTelegramWebhookAllowedUpdatesWithBot(getBot),
  ])
    .then(([commandsOk, webhookOk]) => {
      if (commandsOk && webhookOk) botSetupSynced = true;
    })
    .finally(() => {
      botSetupSyncPromise = null;
    });
};

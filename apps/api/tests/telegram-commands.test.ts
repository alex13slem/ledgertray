import assert from "node:assert/strict";
import { beforeEach, describe, test } from "node:test";
import { devApp } from "../src/index";
import { accountStore } from "../src/services/account-store";
import { DEMO_TENANTS } from "../src/services/demo-auth";
import { demoStore } from "../src/services/demo-store";
import {
  setTelegramApiTransformerForTests,
  syncTelegramBotCommands,
  syncTelegramWebhookAllowedUpdates,
} from "../src/services/telegram-bot";
import {
  formatTelegramHelp,
  getTelegramMessage,
  getTelegramUi,
  TELEGRAM_BOT_COMMANDS,
} from "../src/services/telegram-i18n";

const postTelegramUpdate = (update: Record<string, unknown>) =>
  devApp.fetch(
    new Request("http://127.0.0.1:8080/api/webhooks/telegram", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-telegram-bot-api-secret-token": "tg-test-secret",
      },
      body: JSON.stringify(update),
    }),
  );

const postTelegram = (message: Record<string, unknown>) =>
  postTelegramUpdate({ message });

const postCallback = (
  id: string,
  chatId: number,
  data: string,
  from?: Record<string, unknown>,
) =>
  postTelegramUpdate({
    update_id: Math.floor(Math.random() * 1_000_000) + 1,
    callback_query: {
      id,
      data,
      from: from ?? { id: chatId, is_bot: false, first_name: "Test" },
      message: { message_id: 42, chat: { id: chatId, type: "private" } },
    },
  });

type ApiCall = { method: string; body: Record<string, unknown> };

const stubTelegramApi = () => {
  const origFetch = globalThis.fetch;
  const calls: ApiCall[] = [];
  setTelegramApiTransformerForTests(async (_prev, method, payload) => {
    const body = JSON.parse(JSON.stringify(payload ?? {})) as Record<string, unknown>;
    calls.push({ method, body });
    if (method === "getFile") {
      return {
        ok: true,
        result: { file_id: String(body.file_id ?? "f1"), file_path: "photos/file_0.jpg", file_size: 15 },
      } as never;
    }
    return {
      ok: true,
      result: { message_id: 99, chat: { id: 1, type: "private" }, date: 1 },
    } as never;
  });
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const rawUrl = String(url);
    if (rawUrl.includes("/file/bot")) {
      return new Response(Buffer.from("fake-jpeg-bytes"), {
        status: 200,
        headers: { "content-type": "image/jpeg" },
      });
    }
    return origFetch(url, init);
  }) as typeof fetch;
  return {
    calls,
    lastOf: (method: string) => [...calls].reverse().find((c) => c.method === method),
    restore: () => {
      setTelegramApiTransformerForTests(null);
      globalThis.fetch = origFetch;
    },
  };
};

const assertCallbackDataFit = (body: Record<string, unknown> | undefined) => {
  const markup = body?.reply_markup as
    | { inline_keyboard?: Array<Array<{ callback_data?: string }>> }
    | undefined;
  for (const row of markup?.inline_keyboard ?? []) {
    for (const btn of row) {
      if (btn.callback_data) {
        assert.ok(
          Buffer.byteLength(btn.callback_data, "utf8") <= 64,
          `callback_data exceeds 64 bytes: ${btn.callback_data}`,
        );
      }
    }
  }
};

describe("Telegram bot (grammy) UI, callbacks, bug regressions & setMyCommands", () => {
  beforeEach(() => {
    accountStore.resetAll();
    demoStore.reset();
    process.env.TELEGRAM_WEBHOOK_SECRET = "tg-test-secret";
    process.env.TELEGRAM_BOT_TOKEN = "123456:dummy-test-token";
  });

  test("handles /list, multi-word category filters, /summary (incl. vatRegistered=false), HTML escaping & /help", async () => {
    const api = stubTelegramApi();
    try {
      const helpRes = await postTelegram({
        chat: { id: 710001, type: "private" },
        from: { language_code: "en" },
        text: "/help",
      });
      assert.equal(((await helpRes.json()) as { action: string }).action, "command_help");
      assert.equal(api.lastOf("sendMessage")?.body.text, formatTelegramHelp("en", false));

      const unlinkedList = await postTelegram({
        chat: { id: 710001, type: "private" },
        text: "/list",
      });
      assert.equal(((await unlinkedList.json()) as { action: string }).action, "unlinked");
      assert.equal(api.lastOf("sendMessage")?.body.text, getTelegramMessage("unlinked", "en"));

      const ws = DEMO_TENANTS.northstar;
      accountStore.linkTelegramChat(ws, "710002", "@owner_tg");
      const existing = demoStore.getById("inv-1")!;
      demoStore.update("inv-1", { ...existing, vendorName: "<script>alert(1)</script> Studio" });

      const listAll = await postTelegram({
        chat: { id: 710002, type: "private" },
        text: "/list",
      });
      assert.equal(((await listAll.json()) as { action: string }).action, "command_list");
      const listMsg = api.lastOf("sendMessage")?.body;
      assert.equal(listMsg?.parse_mode, "HTML");
      const allText = String(listMsg?.text ?? "");
      assert.ok(allText.includes("&lt;script&gt;alert(1)&lt;/script&gt; Studio"));
      assert.ok(!allText.includes("<script>"));
      assertCallbackDataFit(listMsg);

      // Multi-word category substring filter: "software" -> "Software & Cloud"
      await postTelegram({
        chat: { id: 710002, type: "private" },
        text: "/list software",
      });
      const softwareText = String(api.lastOf("sendMessage")?.body.text ?? "");
      assert.ok(softwareText.includes("INV-2026-2044"));
      assert.ok(!softwareText.includes("REC-2026-4081"));

      // Full multi-word category with spaces & `&`
      await postTelegram({
        chat: { id: 710002, type: "private" },
        text: "/list 2026-12 Professional Services",
      });
      const profText = String(api.lastOf("sendMessage")?.body.text ?? "");
      assert.ok(profText.includes("INV-2026-7712"));
      assert.ok(!profText.includes("INV-2026-2044"));

      const sumRes = await postTelegram({
        chat: { id: 710002, type: "private" },
        text: "/summary",
      });
      assert.equal(((await sumRes.json()) as { action: string }).action, "command_summary");
      const sumText = String(api.lastOf("sendMessage")?.body.text ?? "");
      assert.ok(sumText.includes("ILS") && sumText.includes("OMR") && sumText.includes("VAT"));
      assertCallbackDataFit(api.lastOf("sendMessage")?.body);

      accountStore.updateProfile(ws, { vatRegistered: false });
      await postTelegram({
        chat: { id: 710002, type: "private" },
        text: "/summary",
      });
      const nonVatText = String(api.lastOf("sendMessage")?.body.text ?? "");
      assert.ok(!nonVatText.includes("VAT"));
      assert.ok(nonVatText.includes("Total"));
    } finally {
      api.restore();
      delete process.env.TELEGRAM_BOT_TOKEN;
    }
  });

  test("handles |-delimited callbacks incl. colons in IDs, approve/flag & tenant isolation", async () => {
    const api = stubTelegramApi();
    try {
      const ws = DEMO_TENANTS.northstar;
      accountStore.linkTelegramChat(ws, "710010", "@manager_tg");

      const homeRes = await postCallback("cb-home", 710010, "nav|home");
      assert.equal(((await homeRes.json()) as { action: string }).action, "callback_home");
      assert.ok(String(api.lastOf("editMessageText")?.body.text ?? "").includes("Lina Studio"));
      assertCallbackDataFit(api.lastOf("editMessageText")?.body);

      // ID containing `:` survives encode/decode via `|` delimiter
      const base = demoStore.getById("inv-1")!;
      demoStore.create({ ...base, id: "sheet:row:12", invoiceNumber: "COLON-12" });
      const viewColon = await postCallback("cb-colon-view", 710010, `view|${encodeURIComponent("sheet:row:12")}|r|0`);
      assert.equal(((await viewColon.json()) as { action: string }).action, "callback_view");
      assert.ok(String(api.lastOf("editMessageText")?.body.text ?? "").includes("COLON-12"));

      // Cross-tenant approve attempt via callback must fail as not_found
      const harborInv = demoStore.listByTenant(DEMO_TENANTS.harbor)[0]!;
      const crossRes = await postCallback("cb-cross", 710010, `act|a|${encodeURIComponent(harborInv.id)}|a|0`);
      assert.equal(((await crossRes.json()) as { action: string }).action, "not_found");
      assert.equal(demoStore.getById(harborInv.id)?.status, harborInv.status);

      // Approve inv-1 via button callback -> shows "Next in review" button
      const appRes = await postCallback("cb-app", 710010, "act|a|inv-1|r|0");
      assert.equal(((await appRes.json()) as { action: string }).action, "command_approved");
      assert.equal(demoStore.getById("inv-1")?.status, "approved");
      assert.equal(demoStore.getById("inv-1")?.audit[0]?.channel, "telegram");
      assert.ok(String(api.lastOf("answerCallbackQuery")?.body.text ?? "").includes("Approved"));
      const approvedEdit = api.lastOf("editMessageText")?.body;
      assert.ok(String(approvedEdit?.text ?? "").includes("Approved"));
      const approvedBtns = (
        approvedEdit?.reply_markup as { inline_keyboard?: Array<Array<{ text: string; callback_data?: string }>> } | undefined
      )?.inline_keyboard?.flat() ?? [];
      assert.ok(approvedBtns.some((b) => b.text.includes("Next in review") && b.callback_data?.startsWith("view|")));

      // Returning already-approved receipt via callback must be blocked
      const blockReturn = await postCallback("cb-block", 710010, "act|f|inv-1|r|0");
      assert.equal(((await blockReturn.json()) as { action: string }).action, "invalid_status_transition");

      // /decide alias by invoiceNumber
      const decRes = await postTelegram({
        chat: { id: 710010, type: "private" },
        text: "/decide INV-2026-7712 return Missing tax ID",
      });
      assert.equal(((await decRes.json()) as { action: string }).action, "command_returned");
      const inv2 = demoStore.listByTenant(ws).find((i) => i.invoiceNumber === "INV-2026-7712");
      assert.equal(inv2?.status, "returned");
      assert.equal(inv2?.notes, "Missing tax ID");
    } finally {
      api.restore();
      delete process.env.TELEGRAM_BOT_TOKEN;
    }
  });

  test("uses clean photo filename (not file_0.jpg), shows manual draft hint & hides Approve on 0.00 draft", async () => {
    const api = stubTelegramApi();
    try {
      const ws = DEMO_TENANTS.northstar;
      accountStore.linkTelegramChat(ws, "710015", "@photo_user");
      const res = await postTelegram({
        chat: { id: 710015, type: "private" },
        photo: [{ file_id: "photo_small", file_size: 10 }, { file_id: "photo_big", file_size: 15 }],
      });
      const json = (await res.json()) as { action: string; invoiceId?: string };
      assert.equal(json.action, "ingested");
      const created = json.invoiceId ? demoStore.getById(json.invoiceId) : undefined;
      assert.ok(created);
      assert.equal(created.vendorName, "Telegram Receipt");

      const actionCall = api.lastOf("sendChatAction")?.body;
      assert.equal(actionCall?.action, "typing");
      assert.equal(api.lastOf("sendMessage")?.body.text, getTelegramUi("en").scanningReceipt);

      const msg = api.lastOf("editMessageText")?.body;
      const text = String(msg?.text ?? "");
      assert.ok(text.includes("Telegram Receipt"));
      assert.ok(!text.includes("file 0"));
      assert.ok(text.includes(getTelegramUi("en").manualDraftHint));
      const buttons = (
        msg?.reply_markup as { inline_keyboard?: Array<Array<{ text: string }>> } | undefined
      )?.inline_keyboard?.flat().map((b) => b.text) ?? [];
      assert.ok(!buttons.some((t) => t.includes("Approve")));
      assert.ok(buttons.some((t) => t.includes("Flag")));
    } finally {
      api.restore();
      delete process.env.TELEGRAM_BOT_TOKEN;
    }
  });

  test("gates live Free /start & callbacks, checks Google connection, and handles unexpected errors cleanly", async () => {
    const api = stubTelegramApi();
    try {
      const freeWs = "google:free-cmd-user";
      accountStore.updateProfile(freeWs, { locale: "he" });
      accountStore.linkTelegramChat(freeWs, "710020", "@free_he");

      for (const cmd of ["/start", "/list", "/summary", "/approve inv-1", "/return inv-1"]) {
        const res = await postTelegram({
          chat: { id: 710020, type: "private" },
          from: { language_code: "he" },
          text: cmd,
        });
        assert.equal(((await res.json()) as { action: string }).action, "upgrade_required");
        assert.equal(api.lastOf("sendMessage")?.body.text, getTelegramMessage("upgradeRequired", "he"));
      }

      const cbGate = await postCallback("cb-free", 710020, "list|r|0", { language_code: "he" });
      assert.equal(((await cbGate.json()) as { action: string }).action, "upgrade_required");
      assert.equal(api.lastOf("answerCallbackQuery")?.body.text, getTelegramMessage("upgradeRequired", "he"));

      // Live Pro user without Google Drive sees google_not_connected on /start (not "All receipts reviewed")
      const proUnconn = "google:pro-no-google";
      accountStore.updateProfile(proUnconn, { planId: "pro_monthly", locale: "en" });
      accountStore.linkTelegramChat(proUnconn, "710022", "@pro_unconn");
      const proStart = await postTelegram({
        chat: { id: 710022, type: "private" },
        text: "/start",
      });
      assert.equal(((await proStart.json()) as { action: string }).action, "google_not_connected");
      assert.equal(api.lastOf("sendMessage")?.body.text, getTelegramMessage("googleNotConnected", "en"));

      // German unknown command
      const wsDe = "google:free-de-user";
      accountStore.updateProfile(wsDe, { locale: "de" });
      accountStore.linkTelegramChat(wsDe, "710021", "@free_de");
      const unkRes = await postTelegram({
        chat: { id: 710021, type: "private" },
        text: "/foobar",
      });
      assert.equal(((await unkRes.json()) as { action: string }).action, "unknown_command");
      assert.equal(api.lastOf("sendMessage")?.body.text, getTelegramMessage("unknownCommand", "de"));
    } finally {
      api.restore();
      delete process.env.TELEGRAM_BOT_TOKEN;
    }
  });

  test("syncTelegramBotCommands registers all 6 commands across default + he/ar/es/de", async () => {
    const api = stubTelegramApi();
    try {
      const ok = await syncTelegramBotCommands();
      assert.equal(ok, true);
      const calls = api.calls.filter((c) => c.method === "setMyCommands");
      assert.equal(calls.length, 5);
      const langs = calls.map((c) => String(c.body.language_code ?? "default")).sort();
      assert.deepEqual(langs, ["ar", "de", "default", "es", "he"]);
      for (const c of calls) {
        assert.equal((c.body.commands as unknown[]).length, TELEGRAM_BOT_COMMANDS.en.length);
      }
    } finally {
      api.restore();
      delete process.env.TELEGRAM_BOT_TOKEN;
    }
  });

  test("syncTelegramWebhookAllowedUpdates ensures callback_query is enabled only when missing", async () => {
    const origFetch = globalThis.fetch;
    const calls: ApiCall[] = [];
    let currentAllowed: string[] = ["message"];
    process.env.TELEGRAM_BOT_TOKEN = "123456:dummy-test-token";
    process.env.TELEGRAM_WEBHOOK_SECRET = "tg-test-secret";
    setTelegramApiTransformerForTests(async (_prev, method, payload) => {
      const body = JSON.parse(JSON.stringify(payload ?? {})) as Record<string, unknown>;
      calls.push({ method, body });
      if (method === "getWebhookInfo") {
        return {
          ok: true,
          result: {
            url: "https://api.ledgertray.com/api/webhooks/telegram",
            allowed_updates: currentAllowed,
          },
        } as never;
      }
      return { ok: true, result: true } as never;
    });
    try {
      const syncedFirst = await syncTelegramWebhookAllowedUpdates();
      assert.equal(syncedFirst, true);
      const setCall = calls.find((c) => c.method === "setWebhook");
      assert.ok(setCall);
      assert.equal(setCall.body.url, "https://api.ledgertray.com/api/webhooks/telegram");
      assert.equal(setCall.body.secret_token, "tg-test-secret");
      assert.deepEqual(setCall.body.allowed_updates, ["message", "callback_query"]);

      calls.length = 0;
      currentAllowed = ["message", "callback_query"];
      const syncedSecond = await syncTelegramWebhookAllowedUpdates();
      assert.equal(syncedSecond, true);
      assert.equal(calls.filter((c) => c.method === "setWebhook").length, 0);
    } finally {
      setTelegramApiTransformerForTests(null);
      globalThis.fetch = origFetch;
      delete process.env.TELEGRAM_BOT_TOKEN;
    }
  });

  test("upload replies distinctly for duplicate invoices and unsupported MIME types", async () => {
    const api = stubTelegramApi();
    try {
      const wsId = DEMO_TENANTS.northstar;
      accountStore.updateProfile(wsId, { locale: "en" });
      accountStore.linkTelegramChat(wsId, "710050", "@dup_tester");

      const dupBodyText = [
        "Invoice: DUP-TG-001",
        "Vendor: Nordic Studio Supplies",
        "Currency: EUR",
        "Amount: 119.00",
        "TaxRate: 19",
        "Date: 2026-12-30",
      ].join("\n");
      const origFetch = globalThis.fetch;
      globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
        if (String(url).includes("/file/bot")) {
          return new Response(Buffer.from(dupBodyText, "utf8"), {
            status: 200,
            headers: { "content-type": "text/plain" },
          });
        }
        return origFetch(url, init);
      }) as typeof fetch;

      const firstTxt = await postTelegram({
        chat: { id: 710050, type: "private" },
        document: {
          file_id: "doc-2",
          file_name: "inv-dup-2.txt",
          mime_type: "text/plain",
          file_size: dupBodyText.length,
        },
      });
      const firstJson = (await firstTxt.json()) as { action: string; invoiceId?: string };
      assert.equal(firstJson.action, "ingested");
      assert.ok(firstJson.invoiceId);

      const secondTxt = await postTelegram({
        chat: { id: 710050, type: "private" },
        document: {
          file_id: "doc-3",
          file_name: "inv-dup-3.txt",
          mime_type: "text/plain",
          file_size: dupBodyText.length,
        },
      });
      assert.equal(((await secondTxt.json()) as { action: string }).action, "duplicate_invoice");
      const dupEdit = api.lastOf("editMessageText")?.body;
      assert.equal(dupEdit?.text, getTelegramMessage("duplicateReceipt", "en"));
      const dupBtns = (
        dupEdit?.reply_markup as { inline_keyboard?: Array<Array<{ text: string; callback_data?: string }>> } | undefined
      )?.inline_keyboard?.flat() ?? [];
      assert.ok(
        dupBtns.some(
          (b) =>
            b.text === getTelegramUi("en").viewExistingReceipt &&
            b.callback_data === `view|${encodeURIComponent(firstJson.invoiceId!)}|a|0`,
        ),
      );

      // Unsupported MIME -> unsupported_mime
      const zipRes = await postTelegram({
        chat: { id: 710050, type: "private" },
        document: {
          file_id: "doc-zip",
          file_name: "receipts.zip",
          mime_type: "application/zip",
          file_size: 120,
        },
      });
      assert.equal(((await zipRes.json()) as { action: string }).action, "unsupported_mime");
      assert.equal(api.lastOf("editMessageText")?.body.text, getTelegramMessage("unsupportedFileType", "en"));
    } finally {
      api.restore();
      delete process.env.TELEGRAM_BOT_TOKEN;
    }
  });

  test("supports summary period pills (this month / last month) and plain-text quick search", async () => {
    const api = stubTelegramApi();
    try {
      const ws = DEMO_TENANTS.northstar;
      accountStore.linkTelegramChat(ws, "710060", "@search_tg");

      const monthRes = await postCallback("cb-sum-m", 710060, "sum|a|m");
      assert.equal(((await monthRes.json()) as { action: string }).action, "command_summary");
      const monthEdit = api.lastOf("editMessageText")?.body;
      const monthBtns = (
        monthEdit?.reply_markup as { inline_keyboard?: Array<Array<{ text: string; callback_data?: string }>> } | undefined
      )?.inline_keyboard?.flat() ?? [];
      assert.ok(monthBtns.some((b) => b.text.startsWith("• ") && b.callback_data === "sum|a|m"));

      const lastMonthRes = await postCallback("cb-sum-lm", 710060, "sum|a|lm");
      assert.equal(((await lastMonthRes.json()) as { action: string }).action, "command_summary");
      const lmEdit = api.lastOf("editMessageText")?.body;
      const lmBtns = (
        lmEdit?.reply_markup as { inline_keyboard?: Array<Array<{ text: string; callback_data?: string }>> } | undefined
      )?.inline_keyboard?.flat() ?? [];
      assert.ok(lmBtns.some((b) => b.text.startsWith("• ") && b.callback_data === "sum|a|lm"));

      // Plain text with single match opens detail card directly
      const singleRes = await postTelegram({
        chat: { id: 710060, type: "private" },
        text: "Tel Aviv",
      });
      const singleJson = (await singleRes.json()) as { action: string; invoiceId?: string };
      assert.equal(singleJson.action, "text_search");
      assert.equal(singleJson.invoiceId, "inv-1");
      assert.ok(String(api.lastOf("sendMessage")?.body.text ?? "").includes("Tel Aviv Beauty Supply"));

      // Plain text with no matches returns helpful prompt + nav buttons
      const missRes = await postTelegram({
        chat: { id: 710060, type: "private" },
        text: "nonexistent-xyz-999",
      });
      assert.equal(((await missRes.json()) as { action: string }).action, "text_search");
      assert.equal(api.lastOf("sendMessage")?.body.text, getTelegramUi("en").searchNoMatches("nonexistent-xyz-999"));
      const missBtns = (
        api.lastOf("sendMessage")?.body.reply_markup as
          | { inline_keyboard?: Array<Array<{ text: string }>> }
          | undefined
      )?.inline_keyboard?.flat().map((b) => b.text) ?? [];
      assert.ok(missBtns.includes(getTelegramUi("en").home));
    } finally {
      api.restore();
      delete process.env.TELEGRAM_BOT_TOKEN;
    }
  });
});

import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { beforeEach, describe, test } from "node:test";
import { devApp } from "../src/index";
import { accountStore } from "../src/services/account-store";
import { AI_PROVIDER_DEFAULTS, extractionResultSchema } from "../src/services/ai-ocr-providers";
import { DEMO_TENANTS } from "../src/services/demo-auth";
import { demoStore } from "../src/services/demo-store";
import { getAppLocalePath, getAppLocaleUrl } from "../src/services/google-oauth";
import {
  extractDriveFileIdFromUrl,
  INVOICE_SHEET_HEADERS,
  invoiceToRow,
  sheetRowsToInvoices,
} from "../src/services/google-sheets";
import { createLocalPaddleCheckout } from "../src/services/local-billing-checkout";
import {
  computeTaxFromTotalMillis,
  getCurrencyDecimals,
} from "../src/services/money";
import { createSessionToken, SESSION_COOKIE_NAME } from "../src/services/session-auth";
import {
  getTelegramBotUsername,
  getTelegramDeepLink,
  setTelegramApiTransformerForTests,
} from "../src/services/telegram-bot";
import { getTelegramMessage } from "../src/services/telegram-i18n";
import { workspacePulse } from "../src/services/workspace-pulse";

describe("LedgerTray v2 — Google Session Auth, Sheets-as-DB, Tax Profiles, Bots & Paddle Billing", () => {
  beforeEach(() => {
    accountStore.resetAll();
    demoStore.reset();
    process.env.TELEGRAM_WEBHOOK_SECRET = "tg-test-secret";
    process.env.WHATSAPP_VERIFY_TOKEN = "wa-verify-token";
    process.env.WHATSAPP_APP_SECRET = "wa-app-secret";
  });

  test("separates live Google session from demo workspace (unconnected returns empty list, never demo rows)", async () => {
    const token = createSessionToken({
      userId: "google:user_999",
      email: "owner@studio.example",
      name: "Live Owner",
    });

    const sessionRes = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/session", {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}` },
      }),
    );
    assert.equal(sessionRes.status, 200);
    const sessionJson = (await sessionRes.json()) as {
      authenticated: boolean;
      mode: string;
      user: { email: string };
    };
    assert.equal(sessionJson.authenticated, true);
    assert.equal(sessionJson.mode, "live");
    assert.equal(sessionJson.user.email, "owner@studio.example");

    const listRes = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/invoices", {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}` },
      }),
    );
    assert.equal(listRes.status, 200);
    const listJson = (await listRes.json()) as {
      mode: string;
      storageSource: string;
      requiresGoogleConnect: boolean;
      invoices: unknown[];
    };
    assert.equal(listJson.mode, "live");
    assert.equal(listJson.storageSource, "unconnected");
    assert.equal(listJson.requiresGoogleConnect, true);
    assert.equal(listJson.invoices.length, 0);

    // Demo reset must be blocked for live users
    const resetRes = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/demo/reset", {
        method: "POST",
        headers: {
          cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
          "content-type": "application/json",
        },
      }),
    );
    assert.equal(resetRes.status, 403);
  });

  test("preserves exact OMR/KWD 3-decimal millis and VAT splits across Google Sheets roundtrip", () => {
    assert.equal(getCurrencyDecimals("OMR"), 3);
    assert.equal(getCurrencyDecimals("KWD"), 3);
    assert.equal(getCurrencyDecimals("EUR"), 2);

    const deSplit = computeTaxFromTotalMillis(119000, 1900);
    assert.equal(deSplit.subtotalMillis, 100000);
    assert.equal(deSplit.taxMillis, 19000);

    const esSplit = computeTaxFromTotalMillis(121000, 2100);
    assert.equal(esSplit.subtotalMillis, 100000);
    assert.equal(esSplit.taxMillis, 21000);

    const seed = demoStore.getById("inv-4")!;
    assert.equal(seed.currency, "OMR");
    assert.equal(INVOICE_SHEET_HEADERS.length, 18);
    assert.equal(INVOICE_SHEET_HEADERS[17], "Vendor Email");
    const row = invoiceToRow({
      ...seed,
      vendorEmail: "billing@muscat.example",
      amountMillis: 12375,
      subtotalMillis: 11786,
      taxMillis: 589,
      taxRateBps: 500,
    });
    const parsed = sheetRowsToInvoices([row], "google:u1", "My Studio");
    assert.equal(parsed.length, 1);
    assert.equal(parsed[0]!.currency, "OMR");
    assert.equal(parsed[0]!.vendorEmail, "billing@muscat.example");
    assert.equal(parsed[0]!.amountMillis, 12375);
    assert.equal(parsed[0]!.subtotalMillis, 11786);
    assert.equal(parsed[0]!.taxMillis, 589);
    assert.equal(parsed[0]!.taxRateBps, 500);
  });

  test("verifies Telegram secret token & links chat via one-time LT-XXXXXX code", async () => {
    const badRes = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/webhooks/telegram", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-telegram-bot-api-secret-token": "wrong",
        },
        body: JSON.stringify({ message: { chat: { id: 12345 }, text: "/start" } }),
      }),
    );
    assert.equal(badRes.status, 401);

    const codeRes = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/messaging/link-code", {
        method: "POST",
        headers: {
          "x-demo-role": "manager",
          "x-demo-tenant": DEMO_TENANTS.northstar,
        },
      }),
    );
    const { code } = (await codeRes.json()) as { code: string };
    assert.match(code, /^LT-[A-Za-z0-9_-]{22}$/);

    const linkRes = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/webhooks/telegram", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-telegram-bot-api-secret-token": "tg-test-secret",
        },
        body: JSON.stringify({
          message: {
            chat: { id: 778899, type: "private" },
            from: { username: "studio_owner" },
            text: `/start ${code}`,
          },
        }),
      }),
    );
    assert.equal(linkRes.status, 200);
    assert.equal(
      ((await linkRes.json()) as { action: string }).action,
      "linked",
    );
    assert.equal(accountStore.findWorkspaceByTelegramChat("778899"), DEMO_TENANTS.northstar);
  });

  test("Telegram ignores non-private chats without consuming link code", async () => {
    const { code } = accountStore.issueLinkCode(DEMO_TENANTS.northstar);

    for (const chat of [
      { id: -100123456, type: "group" },
      { id: 556677 },
    ]) {
      const res = await devApp.fetch(
        new Request("http://127.0.0.1:8080/api/webhooks/telegram", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-telegram-bot-api-secret-token": "tg-test-secret",
          },
          body: JSON.stringify({
            message: { chat, text: `/start ${code}` },
          }),
        }),
      );
      assert.equal(res.status, 200);
      assert.equal(((await res.json()) as { action: string }).action, "ignored_non_private");
    }

    assert.equal(accountStore.consumeLinkCode(code), DEMO_TENANTS.northstar);
  });

  test("Telegram rate-limits repeated invalid link attempts and detaches old workspace on relink", async () => {
    const bogusCode = "LT-AAAAAAAAAAAAAAAAAAAAAA";
    for (let i = 0; i < 5; i += 1) {
      const res = await devApp.fetch(
        new Request("http://127.0.0.1:8080/api/webhooks/telegram", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-telegram-bot-api-secret-token": "tg-test-secret",
          },
          body: JSON.stringify({
            message: { chat: { id: 990011, type: "private" }, text: `/start ${bogusCode}` },
          }),
        }),
      );
      assert.equal(((await res.json()) as { action: string }).action, "invalid_code");
    }

    const throttled = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/webhooks/telegram", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-telegram-bot-api-secret-token": "tg-test-secret",
        },
        body: JSON.stringify({
          message: { chat: { id: 990011, type: "private" }, text: `/start ${bogusCode}` },
        }),
      }),
    );
    assert.equal(((await throttled.json()) as { action: string }).action, "rate_limited");

    const wsA = "google:ws-a";
    const wsB = "google:ws-b";
    const codeA = accountStore.issueLinkCode(wsA).code;
    const codeB = accountStore.issueLinkCode(wsB).code;

    const sendPrivate = (chatId: number, text: string) =>
      devApp.fetch(
        new Request("http://127.0.0.1:8080/api/webhooks/telegram", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-telegram-bot-api-secret-token": "tg-test-secret",
          },
          body: JSON.stringify({
            message: { chat: { id: chatId, type: "private" }, text },
          }),
        }),
      );

    assert.equal(((await (await sendPrivate(445566, `/start ${codeA}`)).json()) as { action: string }).action, "linked");
    assert.equal(accountStore.findWorkspaceByTelegramChat("445566"), wsA);

    assert.equal(((await (await sendPrivate(445566, `/start ${codeB}`)).json()) as { action: string }).action, "linked");
    assert.equal(accountStore.findWorkspaceByTelegramChat("445566"), wsB);
    assert.equal(accountStore.getProfile(wsA).telegramChatId, undefined);
  });

  test("Telegram enforces Pro entitlement on live media uploads and 5 MB file limit", async () => {
    const liveWs = "google:live-free";
    accountStore.linkTelegramChat(liveWs, "332211", "@free_user");

    const sendDoc = (fileSize: number) =>
      devApp.fetch(
        new Request("http://127.0.0.1:8080/api/webhooks/telegram", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-telegram-bot-api-secret-token": "tg-test-secret",
          },
          body: JSON.stringify({
            message: {
              chat: { id: 332211, type: "private" },
              document: {
                file_id: "doc_1",
                file_name: "receipt.pdf",
                mime_type: "application/pdf",
                file_size: fileSize,
              },
            },
          }),
        }),
      );

    const freeRes = await sendDoc(1024);
    assert.equal(((await freeRes.json()) as { action: string }).action, "upgrade_required");

    accountStore.updateProfile(liveWs, { planId: "pro_monthly" });
    const hugeRes = await sendDoc(6 * 1024 * 1024);
    assert.equal(((await hugeRes.json()) as { action: string }).action, "file_too_large");
  });

  test("Telegram falls back to ledgertray_bot username and localizes bot replies", async () => {
    const prevUser = process.env.TELEGRAM_BOT_USERNAME;
    const prevToken = process.env.TELEGRAM_BOT_TOKEN;
    const sent: Array<{ chat_id: string; text: string }> = [];

    delete process.env.TELEGRAM_BOT_USERNAME;
    process.env.TELEGRAM_BOT_TOKEN = "dummy-test-token";
    setTelegramApiTransformerForTests(async (_prev, method, payload) => {
      if (method === "sendMessage") {
        sent.push(JSON.parse(JSON.stringify(payload ?? {})) as { chat_id: string; text: string });
      }
      return { ok: true, result: true } as never;
    });

    try {
      assert.equal(getTelegramBotUsername(), "ledgertray_bot");
      assert.equal(
        getTelegramDeepLink("LT-TEST"),
        "https://t.me/ledgertray_bot?start=LT-TEST",
      );

      const postWebhook = (message: Record<string, unknown>) =>
        devApp.fetch(
          new Request("http://127.0.0.1:8080/api/webhooks/telegram", {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "x-telegram-bot-api-secret-token": "tg-test-secret",
            },
            body: JSON.stringify({ message }),
          }),
        );

      await postWebhook({ chat: { id: 610001, type: "private" }, from: { language_code: "iw" }, text: "/start" });
      await postWebhook({ chat: { id: 610002, type: "private" }, from: { language_code: "ar-AE" }, text: "/start" });
      await postWebhook({ chat: { id: 610003, type: "private" }, from: { language_code: "es-MX" }, text: "/start" });
      await postWebhook({ chat: { id: 610004, type: "private" }, from: { language_code: "de-DE" }, text: "/start" });

      assert.equal(sent[0]?.text, getTelegramMessage("unlinked", "he"));
      assert.equal(sent[1]?.text, getTelegramMessage("unlinked", "ar"));
      assert.equal(sent[2]?.text, getTelegramMessage("unlinked", "es"));
      assert.equal(sent[3]?.text, getTelegramMessage("unlinked", "de"));

      const wsHe = "google:ws-he";
      accountStore.updateProfile(wsHe, { locale: "he" });
      const code = accountStore.issueLinkCode(wsHe).code;
      await postWebhook({
        chat: { id: 610005, type: "private" },
        from: { language_code: "ru" },
        text: `/start ${code}`,
      });
      assert.equal(sent[4]?.text, getTelegramMessage("connected", "he"));

      const wsDisconnect = DEMO_TENANTS.northstar;
      accountStore.updateProfile(wsDisconnect, { businessName: "Preserve Me Studio" });
      const originalEmailToken = accountStore.getOrCreateInboundEmailToken(wsDisconnect);
      const disconnectCode = accountStore.issueLinkCode(wsDisconnect).code;
      await postWebhook({
        chat: { id: 610006, type: "private" },
        from: { username: "keep_profile" },
        text: `/start ${disconnectCode}`,
      });
      assert.equal(accountStore.findWorkspaceByTelegramChat("610006"), wsDisconnect);

      const discRes = await devApp.fetch(
        new Request("http://127.0.0.1:8080/api/messaging/disconnect", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-demo-role": "manager",
            "x-demo-tenant": wsDisconnect,
          },
          body: JSON.stringify({ channel: "telegram" }),
        }),
      );
      assert.equal(discRes.status, 200);
      assert.equal(accountStore.getProfile(wsDisconnect).telegramChatId, undefined);
      assert.equal(accountStore.getProfile(wsDisconnect).businessName, "Preserve Me Studio");
      assert.equal(accountStore.getProfile(wsDisconnect).inboundEmailToken, originalEmailToken);

      const afterDisc = await postWebhook({
        chat: { id: 610006, type: "private" },
        text: "/start",
      });
      assert.equal(((await afterDisc.json()) as { action: string }).action, "unlinked");
    } finally {
      setTelegramApiTransformerForTests(null);
      if (prevUser === undefined) delete process.env.TELEGRAM_BOT_USERNAME;
      else process.env.TELEGRAM_BOT_USERNAME = prevUser;
      if (prevToken === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
      else process.env.TELEGRAM_BOT_TOKEN = prevToken;
    }
  });

  test("verifies WhatsApp challenge handshake & HMAC-SHA256 webhook signature", async () => {
    const okVerify = await devApp.fetch(
      new Request(
        "http://127.0.0.1:8080/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=wa-verify-token&hub.challenge=CHAL_99",
      ),
    );
    assert.equal(okVerify.status, 200);
    assert.equal(await okVerify.text(), "CHAL_99");

    const badVerify = await devApp.fetch(
      new Request(
        "http://127.0.0.1:8080/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=CHAL_99",
      ),
    );
    assert.equal(badVerify.status, 403);

    const payload = JSON.stringify({ entry: [] });
    const badHmac = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/webhooks/whatsapp", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-hub-signature-256": `sha256=${"0".repeat(64)}`,
        },
        body: payload,
      }),
    );
    assert.equal(badHmac.status, 401);

    const goodSig = createHmac("sha256", "wa-app-secret").update(payload).digest("hex");
    const goodHmac = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/webhooks/whatsapp", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-hub-signature-256": `sha256=${goodSig}`,
        },
        body: payload,
      }),
    );
    assert.equal(goodHmac.status, 200);
  });

  test("Paddle billing status, sandbox upgrade, and cancel", async () => {
    const statusRes = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/billing/status", {
        headers: {
          "x-demo-role": "manager",
          "x-demo-tenant": DEMO_TENANTS.northstar,
        },
      }),
    );
    const status = (await statusRes.json()) as {
      primaryProvider: string;
      planId: string;
    };
    assert.equal(status.primaryProvider, "paddle");
    assert.equal(status.planId, "free");

    const chkRes = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/billing/checkout", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-demo-role": "manager",
          "x-demo-tenant": DEMO_TENANTS.northstar,
        },
        body: JSON.stringify({ target: "pro_yearly", locale: "de" }),
      }),
    );
    const chk = (await chkRes.json()) as {
      planId: string;
      sandbox: boolean;
      entitlements: { telegramBot: boolean; whatsappBot: boolean };
    };
    assert.equal(chk.sandbox, true);
    assert.equal(chk.planId, "pro_yearly");
    assert.equal(chk.entitlements.telegramBot, true);
    assert.equal(chk.entitlements.whatsappBot, true);

    const cancelRes = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/billing/cancel", {
        method: "POST",
        headers: {
          "x-demo-role": "manager",
          "x-demo-tenant": DEMO_TENANTS.northstar,
        },
      }),
    );
    assert.equal(((await cancelRes.json()) as { planId: string }).planId, "free");
  });

  test("country profile update persists VAT registration toggle & default currency", async () => {
    const res = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/workspace/settings", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-demo-role": "manager",
          "x-demo-tenant": DEMO_TENANTS.northstar,
        },
        body: JSON.stringify({
          countryCode: "DE",
          vatRegistered: false,
          businessName: "Berlin Nail Bar",
        }),
      }),
    );
    assert.equal(res.status, 200);
    const json = (await res.json()) as {
      settings: { countryCode: string; vatRegistered: boolean; defaultCurrency: string };
      taxProfile: { taxLabel: string };
    };
    assert.equal(json.settings.countryCode, "DE");
    assert.equal(json.settings.vatRegistered, false);
    assert.equal(json.settings.defaultCurrency, "EUR");
    assert.equal(json.taxProfile.taxLabel, "MwSt");
  });

  test("extracts Drive fileId on Sheets roundtrip and neutralizes formula injection", () => {
    const fileUrl = "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWx/view?usp=drivesdk";
    assert.equal(extractDriveFileIdFromUrl(fileUrl), "1AbCdEfGhIjKlMnOpQrStUvWx");

    const row = invoiceToRow({
      id: "inv-sec-1",
      tenantId: "google:1",
      tenantName: "Studio",
      invoiceNumber: "=CMD|' /C calc'!A0",
      vendorName: "+SUM(A1:A2)",
      vendorEmail: "=evil@example.com",
      supplierTaxId: "@taxid",
      documentLocale: "en",
      currency: "USD",
      subtotalMillis: 10000,
      taxRateBps: 0,
      taxMillis: 0,
      amountMillis: 10000,
      invoiceDate: "2026-12-27",
      dueDate: "2026-12-27",
      ocrConfidence: 1,
      status: "in_review",
      category: "Other",
      source: "upload",
      driveFileUrl: fileUrl,
      notes: "-10+20",
      lineItems: [],
      workflow: [],
      audit: [],
    });
    assert.equal(row[1], "'=CMD|' /C calc'!A0");
    assert.equal(row[4], "'+SUM(A1:A2)");
    assert.equal(row[5], "'@taxid");
    assert.equal(row[13], "'-10+20");
    assert.equal(row[17], "'=evil@example.com");

    const parsed = sheetRowsToInvoices([row], "google:1", "Studio");
    assert.equal(parsed[0]?.driveFileId, "1AbCdEfGhIjKlMnOpQrStUvWx");
    assert.equal(AI_PROVIDER_DEFAULTS.gemini, "gemini-3.5-flash-lite");
  });

  test("local Paddle checkout returns checkout URL and surfaces 503 errors", async () => {
    const prevFetch = globalThis.fetch;
    const prevEnv = {
      paddleKey: process.env.PADDLE_SANDBOX_API_KEY,
      paddlePrice: process.env.PADDLE_SANDBOX_PRICE_PRO_MONTHLY,
    };
    process.env.PADDLE_SANDBOX_API_KEY = "pdl_test_mock";
    process.env.PADDLE_SANDBOX_PRICE_PRO_MONTHLY = "pri_test_mock";

    globalThis.fetch = (async (url: string | URL) => {
      const target = String(url);
      if (target.includes("sandbox-api.paddle.com")) {
        return new Response(
          JSON.stringify({
            data: {
              id: "txn_test_1",
              checkout: { url: "https://sandbox-buy.paddle.com/checkout?_ptxn=txn_test_1" },
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      throw new Error(`Unexpected fetch URL: ${target}`);
    }) as typeof fetch;

    try {
      const res = await createLocalPaddleCheckout({
        target: "pro_monthly",
        workspaceId: "google:1",
        locale: "en",
        returnUrl: "http://localhost:3000/en/app?billing=success",
        email: "qa@example.com",
        name: "QA User",
        isDev: true,
      });
      assert.equal(res.provider, "paddle");
      assert.equal(res.checkoutId, "txn_test_1");
      assert.ok(res.checkoutUrl.includes("locale=en"));

      globalThis.fetch = (async () =>
        new Response(JSON.stringify({ error: "unavailable" }), { status: 503 })) as typeof fetch;
      await assert.rejects(
        () =>
          createLocalPaddleCheckout({
            target: "pro_monthly",
            workspaceId: "google:1",
            locale: "en",
            returnUrl: "http://localhost:3000/en/app?billing=success",
            email: "qa@example.com",
            name: "QA User",
            isDev: true,
          }),
        /Paddle HTTP 503/,
      );
    } finally {
      globalThis.fetch = prevFetch;
      if (prevEnv.paddleKey === undefined) delete process.env.PADDLE_SANDBOX_API_KEY;
      else process.env.PADDLE_SANDBOX_API_KEY = prevEnv.paddleKey;
      if (prevEnv.paddlePrice === undefined) delete process.env.PADDLE_SANDBOX_PRICE_PRO_MONTHLY;
      else process.env.PADDLE_SANDBOX_PRICE_PRO_MONTHLY = prevEnv.paddlePrice;
    }
  });

  test("rejects whitespace vendor, invalid dates, date inversion, and locks approved receipts", async () => {
    const headers = {
      "content-type": "application/json",
      "x-demo-role": "manager",
      "x-demo-tenant": DEMO_TENANTS.northstar,
    };

    const parsedCat = extractionResultSchema.parse({
      isReceipt: false,
      invoiceDate: "1970-01-01",
      dueDate: "1970-01-01",
      amount: 0,
      ocrConfidence: 0,
    });
    assert.equal(parsedCat.isReceipt, false);
    assert.ok(parsedCat.invoiceDate >= "2026-01-01");

    const wsVendor = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/invoices/update", {
        method: "POST",
        headers,
        body: JSON.stringify({ invoiceId: "inv-1", vendorName: "   " }),
      }),
    );
    assert.equal(wsVendor.status, 400);

    const badDate = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/invoices/update", {
        method: "POST",
        headers,
        body: JSON.stringify({ invoiceId: "inv-1", invoiceDate: "9999-99-99" }),
      }),
    );
    assert.equal(badDate.status, 400);

    const inverted = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/invoices/update", {
        method: "POST",
        headers,
        body: JSON.stringify({ invoiceId: "inv-1", dueDate: "2020-01-01" }),
      }),
    );
    assert.equal(inverted.status, 400);
    assert.equal(((await inverted.json()) as { code: string }).code, "INVALID_DATE_RANGE");

    // inv-1 is in_review -> approved (200) -> approved again (409) -> returned (409)
    const app1 = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/invoices/decide", {
        method: "POST",
        headers,
        body: JSON.stringify({ invoiceId: "inv-1", decision: "approved" }),
      }),
    );
    assert.equal(app1.status, 200);

    const app2 = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/invoices/decide", {
        method: "POST",
        headers,
        body: JSON.stringify({ invoiceId: "inv-1", decision: "approved" }),
      }),
    );
    assert.equal(app2.status, 409);

    const retAfterApp = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/invoices/decide", {
        method: "POST",
        headers,
        body: JSON.stringify({ invoiceId: "inv-1", decision: "returned" }),
      }),
    );
    assert.equal(retAfterApp.status, 409);

    // Financial edit on approved receipt is locked (409), notes-only edit allowed (200)
    const lockedEdit = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/invoices/update", {
        method: "POST",
        headers,
        body: JSON.stringify({ invoiceId: "inv-1", amountMillis: 50000 }),
      }),
    );
    assert.equal(lockedEdit.status, 409);
    assert.equal(((await lockedEdit.json()) as { code: string }).code, "RECEIPT_LOCKED");

    const notesEdit = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/invoices/update", {
        method: "POST",
        headers,
        body: JSON.stringify({ invoiceId: "inv-1", notes: "Filed in binder" }),
      }),
    );
    assert.equal(notesEdit.status, 200);

    // inv-4 starts as returned -> can still be re-approved (200)
    const reApprove = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/invoices/decide", {
        method: "POST",
        headers,
        body: JSON.stringify({ invoiceId: "inv-4", decision: "approved" }),
      }),
    );
    assert.equal(reApprove.status, 200);
  });

  test("blocks client role from billing mutations, trims businessName, enforces REST state lock, and holds VAT invariants", async () => {
    const clientHeaders = {
      "content-type": "application/json",
      "x-demo-role": "client",
      "x-demo-tenant": DEMO_TENANTS.northstar,
    };
    const mgrHeaders = {
      "content-type": "application/json",
      "x-demo-role": "manager",
      "x-demo-tenant": DEMO_TENANTS.northstar,
    };

    const clientCheckout = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/billing/checkout", {
        method: "POST",
        headers: clientHeaders,
        body: JSON.stringify({ target: "pro_monthly", locale: "en" }),
      }),
    );
    assert.equal(clientCheckout.status, 403);

    const clientCancel = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/billing/cancel", {
        method: "POST",
        headers: clientHeaders,
      }),
    );
    assert.equal(clientCancel.status, 403);

    const blankBiz = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/workspace/settings", {
        method: "POST",
        headers: mgrHeaders,
        body: JSON.stringify({ businessName: "   " }),
      }),
    );
    assert.equal(blankBiz.status, 400);

    // REST state lock (inv-3 starts as approved in seed)
    const restDouble = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/invoices/decide", {
        method: "POST",
        headers: mgrHeaders,
        body: JSON.stringify({ invoiceId: "inv-3", decision: "approved" }),
      }),
    );
    assert.equal(restDouble.status, 409);

    const restReturnApproved = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/invoices/decide", {
        method: "POST",
        headers: mgrHeaders,
        body: JSON.stringify({ invoiceId: "inv-3", decision: "returned" }),
      }),
    );
    assert.equal(restReturnApproved.status, 409);

    // VAT / currency conservation invariant across 2-decimal and 3-decimal amounts
    for (const [total, bps] of [
      [118000, 1800],
      [119000, 1900],
      [121000, 2100],
      [105000, 500],
      [99990, 0],
      [12375, 500],
      [12345, 0],
    ] as const) {
      const split = computeTaxFromTotalMillis(total, bps);
      assert.equal(split.subtotalMillis + split.taxMillis, total);
      assert.ok(split.subtotalMillis >= 0 && split.taxMillis >= 0);
    }
  });

  test("hardening invariants: malformed cookie, Gmail route removed, simulate DEMO_ONLY, tax math, WhatsApp Pro & ledgerPreview", async () => {
    // 1) Malformed percent-encoded cookie must not throw 500 URIError
    const malformed = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/invoices", {
        headers: { cookie: `${SESSION_COOKIE_NAME}=%E0%A4%A` },
      }),
    );
    assert.equal(malformed.status, 401);

    const liveToken = createSessionToken({
      userId: "google:live_hardening",
      email: "hardening@studio.example",
      name: "Live Hardening",
    });
    const liveHeaders = {
      cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(liveToken)}`,
      "content-type": "application/json",
    };

    // 2) Legacy /connections/gmail/sync route is removed (404)
    const gmailRes = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/connections/gmail/sync", {
        method: "POST",
        headers: liveHeaders,
        body: JSON.stringify({ locale: "en" }),
      }),
    );
    assert.equal(gmailRes.status, 404);

    // 3) Live /messaging/simulate is blocked with 403 DEMO_ONLY
    const simRes = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/messaging/simulate", {
        method: "POST",
        headers: liveHeaders,
        body: JSON.stringify({ channel: "telegram", locale: "en" }),
      }),
    );
    assert.equal(simRes.status, 403);
    assert.equal(((await simRes.json()) as { code?: string }).code, "DEMO_ONLY");

    // 4) Live billing checkout without live MoR keys returns 503 instead of granting free Pro
    const liveCheckout = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/billing/checkout", {
        method: "POST",
        headers: liveHeaders,
        body: JSON.stringify({ target: "pro_monthly", locale: "en" }),
      }),
    );
    assert.ok(liveCheckout.status === 503 || liveCheckout.status === 200 || liveCheckout.status === 502);
    if (
      !process.env.PADDLE_API_KEY &&
      !process.env.PADDLE_SANDBOX_API_KEY
    ) {
      assert.equal(liveCheckout.status, 503);
    }

    // 5) Tax math mismatch rejected with 400 INVALID_TAX_MATH
    const badMath = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/invoices/update", {
        method: "POST",
        headers: {
          "x-demo-role": "manager",
          "x-demo-tenant": DEMO_TENANTS.northstar,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          invoiceId: "inv-1",
          subtotalMillis: 100000,
          taxMillis: 18000,
          amountMillis: 150000,
        }),
      }),
    );
    assert.equal(badMath.status, 400);
    assert.equal(((await badMath.json()) as { code?: string }).code, "INVALID_TAX_MATH");

    // 6) Saving AI key returns ledgerPreview immediately
    const saveAi = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/connections/ai", {
        method: "POST",
        headers: {
          "x-demo-role": "manager",
          "x-demo-tenant": DEMO_TENANTS.northstar,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          provider: "gemini",
          apiKey: "AIzaSyTestPreviewKey1234567890",
          skipVerify: true,
        }),
      }),
    );
    assert.equal(saveAi.status, 200);
    const saveJson = (await saveAi.json()) as {
      ledgerPreview?: { invoicesTabName?: string };
    };
    assert.equal(saveJson.ledgerPreview?.invoicesTabName, "Invoices & Expenses");

    // 7) Live WhatsApp webhook enforces Pro entitlement (never calls fetch for media)
    const waWs = "google:wa_free_user";
    accountStore.linkWhatsappPhone(waWs, "15550001234");
    const waBody = JSON.stringify({
      entry: [
        {
          changes: [
            {
              value: {
                messages: [
                  {
                    from: "15550001234",
                    type: "image",
                    image: { id: "media-blocked", mime_type: "image/jpeg" },
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    const waSig =
      "sha256=" +
      createHmac("sha256", process.env.WHATSAPP_APP_SECRET!)
        .update(waBody, "utf8")
        .digest("hex");
    const waRes = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/webhooks/whatsapp", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-hub-signature-256": waSig,
        },
        body: waBody,
      }),
    );
    assert.equal(waRes.status, 200);
    assert.equal(((await waRes.json()) as { processed: number }).processed, 0);
  });

  test("workspace realtime pulse: auth guard, SSE streaming, tenant isolation, monotonic seq & no PII/amounts", async () => {
    workspacePulse.resetWorkspace();

    // 1) Unauthenticated bootstrap must return 401
    const unauth = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/workspace/realtime"),
    );
    assert.equal(unauth.status, 401);

    // 2) Authenticated demo bootstrap defaults to SSE transport locally
    const northstarHeaders = {
      "x-demo-role": "manager",
      "x-demo-tenant": DEMO_TENANTS.northstar,
    };
    const harborHeaders = {
      "x-demo-role": "manager",
      "x-demo-tenant": DEMO_TENANTS.harbor,
    };
    const bootRes = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/workspace/realtime", {
        headers: northstarHeaders,
      }),
    );
    assert.equal(bootRes.status, 200);
    const boot = (await bootRes.json()) as {
      transport: string;
      ssePath: string;
      latestPulse: unknown;
    };
    assert.equal(boot.transport, "sse");
    assert.equal(boot.ssePath, "/api/ledgertray/workspace/events");
    assert.equal(boot.latestPulse, null);

    // 3) Open two isolated SSE streams (northstar & harbor)
    const nsAbort = new AbortController();
    const hbAbort = new AbortController();
    const nsStreamRes = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/workspace/events?since=0", {
        headers: northstarHeaders,
        signal: nsAbort.signal,
      }),
    );
    const hbStreamRes = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/workspace/events?since=0", {
        headers: harborHeaders,
        signal: hbAbort.signal,
      }),
    );
    assert.equal(nsStreamRes.status, 200);
    assert.match(nsStreamRes.headers.get("content-type") ?? "", /text\/event-stream/);
    assert.equal(hbStreamRes.status, 200);

    const nsReader = nsStreamRes.body!.getReader();
    const hbReader = hbStreamRes.body!.getReader();
    const dec = new TextDecoder();

    // Consume initial ': connected' frames
    await nsReader.read();
    await hbReader.read();

    // 4) Trigger simulated Telegram receipt in northstar
    const simRes = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/messaging/simulate", {
        method: "POST",
        headers: { ...northstarHeaders, "content-type": "application/json" },
        body: JSON.stringify({ channel: "telegram", locale: "en" }),
      }),
    );
    assert.equal(simRes.status, 200);

    const chunk = await nsReader.read();
    const text = dec.decode(chunk.value);
    assert.match(text, /event: pulse/);
    const dataLine = text
      .split("\n")
      .find((l) => l.startsWith("data:"))
      ?.slice(5)
      .trim();
    assert.ok(dataLine);
    const pulse = JSON.parse(dataLine) as Record<string, unknown>;
    assert.equal(pulse.workspaceId, DEMO_TENANTS.northstar);
    assert.equal(pulse.eventType, "receipt.received");
    assert.equal(pulse.source, "telegram");
    assert.equal(typeof pulse.seq, "number");
    assert.ok((pulse.seq as number) > 0);
    // Signal doc must NEVER carry financial amounts, emails, or secrets
    assert.equal("amountMillis" in pulse, false);
    assert.equal("taxMillis" in pulse, false);
    assert.equal("vendorEmail" in pulse, false);

    // 5) Harbor stream must NOT receive northstar's pulse
    const harborSawPulse = await Promise.race([
      hbReader.read().then((r) => dec.decode(r.value).includes("event: pulse")),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 120)),
    ]);
    assert.equal(harborSawPulse, false);

    nsAbort.abort();
    hbAbort.abort();
    await nsReader.cancel().catch(() => {});
    await hbReader.cancel().catch(() => {});

    // 6) Reconnect with ?since=0 replays latest pulse; ?since=1 does not
    const replayAbort = new AbortController();
    const replayRes = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/workspace/events?since=0", {
        headers: northstarHeaders,
        signal: replayAbort.signal,
      }),
    );
    const rReader = replayRes.body!.getReader();
    const firstChunk = dec.decode((await rReader.read()).value);
    const combined = firstChunk.includes("event: pulse")
      ? firstChunk
      : firstChunk + dec.decode((await rReader.read()).value);
    assert.match(combined, /event: pulse/);
    replayAbort.abort();
    await rReader.cancel().catch(() => {});
  });

  test("error sanitization: no env/secret hints, no raw OAuth redirect leaks, safe AI verify error", async () => {
    const prevId = process.env.GOOGLE_CLIENT_ID;
    const prevSecret = process.env.GOOGLE_CLIENT_SECRET;
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;

    try {
      // 1) OAuth-not-configured messages never leak env variable names or .env
      const startRes = await devApp.fetch(
        new Request("http://127.0.0.1:8080/api/session/google/start?locale=he"),
      );
      assert.equal(startRes.status, 422);
      const startText = await startRes.text();
      assert.equal(/GOOGLE_CLIENT_ID|GOOGLE_CLIENT_SECRET|\.env/i.test(startText), false);

      const liveToken = createSessionToken({
        userId: "google:oauth_test_user",
        email: "oauth@studio.example",
        name: "OAuth Tester",
      });
      const connUrlRes = await devApp.fetch(
        new Request("http://127.0.0.1:8080/api/connections/google/auth-url?locale=de", {
          headers: {
            cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(liveToken)}`,
          },
        }),
      );
      assert.equal(connUrlRes.status, 422);
      const connText = await connUrlRes.text();
      assert.equal(/GOOGLE_CLIENT_ID|GOOGLE_CLIENT_SECRET|\.env/i.test(connText), false);

      // 2) AI key verification failure returns safe short error code without raw provider dumps
      const origFetch = globalThis.fetch;
      globalThis.fetch = async () =>
        new Response(
          JSON.stringify({
            error: {
              message: "API key not valid. Details: https://internal.example/docs quota-id=123\nstack line 2",
            },
          }),
          { status: 400, headers: { "content-type": "application/json" } },
        );
      try {
        const aiRes = await devApp.fetch(
          new Request("http://127.0.0.1:8080/api/connections/ai", {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "x-demo-role": "manager",
              "x-demo-tenant": DEMO_TENANTS.northstar,
            },
            body: JSON.stringify({
              provider: "gemini",
              apiKey: "bad-key-123456",
            }),
          }),
        );
        assert.equal(aiRes.status, 422);
        const aiJson = (await aiRes.json()) as { code?: string; message?: string; error?: { message?: string } };
        const msg = aiJson.message ?? aiJson.error?.message ?? "";
        assert.equal(aiJson.code, "AI_KEY_INVALID");
        assert.equal(msg.includes("internal.example"), false);
        assert.equal(msg.includes("\n"), false);
      } finally {
        globalThis.fetch = origFetch;
      }
    } finally {
      if (prevId !== undefined) process.env.GOOGLE_CLIENT_ID = prevId;
      if (prevSecret !== undefined) process.env.GOOGLE_CLIENT_SECRET = prevSecret;
    }
  });

  test("security & integrity regressions: admin lockdown, demo OAuth block, fail-closed bots, CSRF, tax math, SVG block & notes preservation", async () => {
    // 1) Demo x-demo-role: admin must NOT grant access to Corge built-in admin/code routes
    const demoAdminHeaders = {
      "x-demo-mode": "true",
      "x-demo-role": "admin",
      "x-demo-tenant": DEMO_TENANTS.northstar,
      "content-type": "application/json",
    };
    const customTokenRes = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/auth/custom-token", {
        method: "POST",
        headers: demoAdminHeaders,
        body: JSON.stringify({ uid: "google:victim" }),
      }),
    );
    assert.ok(customTokenRes.status === 401 || customTokenRes.status === 403);

    const codeExecRes = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/code/execute", {
        method: "POST",
        headers: demoAdminHeaders,
        body: JSON.stringify({ code: "return 1" }),
      }),
    );
    assert.ok(codeExecRes.status === 401 || codeExecRes.status === 403);

    // 2) Demo mode cannot generate live Google OAuth connect URLs
    const demoOAuthRes = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/connections/google/auth-url?locale=en", {
        headers: {
          "x-demo-mode": "true",
          "x-demo-role": "manager",
          "x-demo-tenant": DEMO_TENANTS.northstar,
        },
      }),
    );
    assert.equal(demoOAuthRes.status, 403);
    assert.equal(((await demoOAuthRes.json()) as { code?: string }).code, "DEMO_ONLY");

    // 3) Telegram & WhatsApp webhooks fail closed when secrets are unset
    const prevTg = process.env.TELEGRAM_WEBHOOK_SECRET;
    const prevWa = process.env.WHATSAPP_APP_SECRET;
    delete process.env.TELEGRAM_WEBHOOK_SECRET;
    delete process.env.WHATSAPP_APP_SECRET;
    try {
      const tgNoSecret = await devApp.fetch(
        new Request("http://127.0.0.1:8080/api/webhooks/telegram", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ message: { chat: { id: 1, type: "private" }, text: "hi" } }),
        }),
      );
      assert.equal(tgNoSecret.status, 401);

      const waNoSecret = await devApp.fetch(
        new Request("http://127.0.0.1:8080/api/webhooks/whatsapp", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ entry: [] }),
        }),
      );
      assert.equal(waNoSecret.status, 401);
    } finally {
      if (prevTg !== undefined) process.env.TELEGRAM_WEBHOOK_SECRET = prevTg;
      if (prevWa !== undefined) process.env.WHATSAPP_APP_SECRET = prevWa;
    }

    // 4) Partial tax math rejected & 2-decimal currency rounding preserves exact sum
    const partialMathRes = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/invoices/update", {
        method: "POST",
        headers: {
          "x-demo-role": "manager",
          "x-demo-tenant": DEMO_TENANTS.northstar,
          "content-type": "application/json",
        },
        body: JSON.stringify({ invoiceId: "inv-1", subtotalMillis: 50000 }),
      }),
    );
    assert.equal(partialMathRes.status, 400);
    assert.equal(((await partialMathRes.json()) as { code?: string }).code, "INVALID_TAX_MATH");

    const ilsSplit = computeTaxFromTotalMillis(2130, 1800, "ILS");
    assert.equal(ilsSplit.subtotalMillis, 1810);
    assert.equal(ilsSplit.taxMillis, 320);
    assert.equal(ilsSplit.subtotalMillis + ilsSplit.taxMillis, 2130);

    // 5) SVG uploads are rejected by MIME allowlist
    const svgRes = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/invoices/extract", {
        method: "POST",
        headers: {
          "x-demo-role": "manager",
          "x-demo-tenant": DEMO_TENANTS.northstar,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          fileName: "evil.svg",
          mimeType: "image/svg+xml",
          contentBase64: Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>").toString("base64"),
          locale: "en",
          manualEntry: true,
        }),
      }),
    );
    assert.equal(svgRes.status, 400);

    // 6) Cookie-authenticated POST rejects foreign Origin header (CSRF guard)
    const liveToken = createSessionToken({
      userId: "google:csrf_user",
      email: "csrf@studio.example",
      name: "CSRF Tester",
    });
    const csrfRes = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/workspace/settings", {
        method: "POST",
        headers: {
          cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(liveToken)}`,
          origin: "https://evil.example",
          "content-type": "application/json",
        },
        body: JSON.stringify({ businessName: "Hijacked" }),
      }),
    );
    assert.equal(csrfRes.status, 403);

    // 7) POST /invoices/decide without notes preserves existing notes
    const noteSave = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/invoices/update", {
        method: "POST",
        headers: {
          "x-demo-role": "manager",
          "x-demo-tenant": DEMO_TENANTS.northstar,
          "content-type": "application/json",
        },
        body: JSON.stringify({ invoiceId: "inv-1", notes: "Keep this memo" }),
      }),
    );
    assert.equal(noteSave.status, 200);
    const decideNoNotes = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/invoices/decide", {
        method: "POST",
        headers: {
          "x-demo-role": "manager",
          "x-demo-tenant": DEMO_TENANTS.northstar,
          "content-type": "application/json",
        },
        body: JSON.stringify({ invoiceId: "inv-1", decision: "approved" }),
      }),
    );
    assert.equal(decideNoNotes.status, 200);
    const decided = (await decideNoNotes.json()) as { invoice: { notes?: string } };
    assert.equal(decided.invoice.notes, "Keep this memo");
  });

  test("app subdomain URL helpers omit /app when APP_ORIGIN starts with app.", () => {
    const prev = process.env.APP_ORIGIN;
    try {
      process.env.APP_ORIGIN = "https://app.ledgertray.com";
      assert.equal(getAppLocalePath("en"), "/en");
      assert.equal(getAppLocalePath("he"), "/he");
      assert.equal(
        getAppLocaleUrl("ar", "billing=success"),
        "https://app.ledgertray.com/ar?billing=success",
      );

      process.env.APP_ORIGIN = "http://localhost:3000";
      assert.equal(getAppLocalePath("en"), "/en/app");
      assert.equal(
        getAppLocaleUrl("en", "billing=success"),
        "http://localhost:3000/en/app?billing=success",
      );
    } finally {
      if (prev === undefined) delete process.env.APP_ORIGIN;
      else process.env.APP_ORIGIN = prev;
    }
  });
});

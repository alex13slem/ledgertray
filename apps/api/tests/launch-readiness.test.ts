import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, it } from "node:test";
import { renderEmail, type EmailLocale } from "@ledgertray/emails";
import { app } from "../src/index";
import { accountStore } from "../src/services/account-store";
import { emailSubscribers } from "../src/services/email-subscribers";
import {
  setEmailTransportForTests,
  type OutboundEmailMessage,
} from "../src/services/email-transport";
import {
  applyLedgerSheetStyling,
  INVOICE_SHEET_HEADERS,
  INVOICES_TAB,
  SUMMARY_TAB,
  upsertInvoiceSheetRow,
} from "../src/services/google-sheets";
import { verifyPaddleWebhookSignature } from "../src/services/paddle-api";
import {
  processPaddleBusinessEvent,
  resetInMemoryPaddleEvents,
} from "../src/services/paddle-webhooks";
import { resetRateLimits } from "../src/services/rate-limit";
import { createSessionToken, SESSION_COOKIE_NAME } from "../src/services/session-auth";

const signPaddleBody = (body: string, secret: string, ts = Math.floor(Date.now() / 1000)) =>
  `ts=${ts};h1=${createHmac("sha256", secret).update(`${ts}:${body}`, "utf8").digest("hex")}`;

describe("launch readiness", () => {
  const sentEmails: OutboundEmailMessage[] = [];
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    setEmailTransportForTests(null);
  });

  beforeEach(() => {
    sentEmails.length = 0;
    accountStore.resetAll();
    emailSubscribers.resetInMemory();
    resetInMemoryPaddleEvents();
    resetRateLimits();
    setEmailTransportForTests({
      name: "resend",
      async send(msg) {
        sentEmails.push(msg);
        return { ok: true, provider: "resend", messageId: `test-${sentEmails.length}` };
      },
    });
    globalThis.fetch = originalFetch;
    process.env.PADDLE_PRICE_PRO_LIFETIME = "pri_test_lifetime";
    process.env.PADDLE_PRICE_PRO_YEARLY = "pri_test_yearly";
    process.env.PADDLE_PRICE_PRO_MONTHLY = "pri_test_monthly";
    process.env.PADDLE_SANDBOX_PRICE_PRO_LIFETIME = "pri_test_lifetime";
    process.env.PADDLE_SANDBOX_PRICE_PRO_YEARLY = "pri_test_yearly";
    process.env.PADDLE_SANDBOX_PRICE_PRO_MONTHLY = "pri_test_monthly";
    process.env.PADDLE_WEBHOOK_SECRET = "whsec_test_paddle_secret";
    process.env.PADDLE_SANDBOX_WEBHOOK_SECRET = "whsec_test_paddle_secret";
    process.env.PADDLE_API_KEY = "pdl_test_key";
    process.env.PADDLE_SANDBOX_API_KEY = "pdl_test_key";
  });

  it("renders billing_status and feedback Svelte templates in all locales with dark mode and RTL", () => {
    const locales: EmailLocale[] = ["en", "de", "he", "ar", "es"];
    for (const locale of locales) {
      const rendered = renderEmail("billing_status", {
        locale,
        userName: "Dana",
        event: "subscription_past_due",
        planLabel: "Pro Yearly",
        effectiveAt: "2026-12-31",
        billingUrl: `https://app.ledgertray.com/${locale}?tab=billing`,
        manageNotificationsUrl: `https://app.ledgertray.com/${locale}?tab=notifications`,
      });
      assert.ok(rendered.subject.length > 5, `empty subject for ${locale}`);
      assert.ok(rendered.text.includes("Pro Yearly"));
      assert.ok(rendered.html.includes("prefers-color-scheme:dark"));
      const activeStyles = rendered.html.replace(/<!--[\s\S]*?-->/g, "").match(/<style\b/gi) ?? [];
      assert.equal(activeStyles.length, 2, `expected 2 active style blocks for ${locale}`);
      if (locale === "he" || locale === "ar") {
        assert.ok(rendered.html.includes('dir="rtl"'));
      }
    }

    const feedback = renderEmail("feedback", {
      locale: "en",
      category: "bug",
      message: '<script>alert("xss")</script> Button clipped',
      senderEmail: "user@example.com",
      mode: "live",
      planLabel: "Free Core",
      countryCode: "DE",
      pageUrl: "/en/app",
      userAgent: "TestBrowser/1.0",
    });
    assert.ok(feedback.html.includes("&lt;script"));
    assert.ok(!feedback.html.includes("<script>"));
    assert.ok(feedback.text.includes("user@example.com"));
  });

  it("applies idempotent Google Sheet styling and uses OVERWRITE on row append", async () => {
    const calls: Array<{ url: string; method?: string; body?: string }> = [];
    globalThis.fetch = (async (input, init) => {
      const url = String(input);
      const bodyStr = typeof init?.body === "string" ? init.body : undefined;
      calls.push({ url, method: init?.method, body: bodyStr });

      if (url.includes("?fields=sheets(")) {
        return new Response(
          JSON.stringify({
            sheets: [
              {
                properties: {
                  sheetId: 1,
                  title: INVOICES_TAB,
                  gridProperties: { rowCount: 100, columnCount: INVOICE_SHEET_HEADERS.length },
                },
                bandedRanges: [{ bandedRangeId: 77 }],
                conditionalFormats: [{}, {}],
              },
              {
                properties: {
                  sheetId: 2,
                  title: SUMMARY_TAB,
                  gridProperties: { rowCount: 50, columnCount: 6 },
                },
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.includes(":batchUpdate")) {
        return new Response("{}", { status: 200 });
      }
      if (url.includes("/values/") && url.includes("A2:A")) {
        return new Response(JSON.stringify({ values: [["inv-1"]] }), { status: 200 });
      }
      if (url.includes(":append")) {
        return new Response(
          JSON.stringify({ updates: { updatedRange: `'${INVOICES_TAB}'!A3:R3` } }),
          { status: 200 },
        );
      }
      return new Response("{}", { status: 200 });
    }) as typeof fetch;

    await applyLedgerSheetStyling("tok", "sheet-123");
    const batchCall = calls.find((c) => c.url.includes(":batchUpdate"));
    assert.ok(batchCall?.body);
    const parsed = JSON.parse(batchCall.body) as { requests: Array<Record<string, unknown>> };
    assert.ok(parsed.requests.some((r) => "deleteBanding" in r));
    assert.equal(
      parsed.requests.filter((r) => "deleteConditionalFormatRule" in r).length,
      2,
    );
    assert.ok(parsed.requests.some((r) => "addBanding" in r));
    assert.ok(parsed.requests.some((r) => "setBasicFilter" in r));
    assert.equal(
      parsed.requests.filter((r) => "addConditionalFormatRule" in r).length,
      3,
    );
    // Regression: SUMMARY_TAB must freeze header row too
    assert.ok(
      parsed.requests.some((r) => {
        const p = (r as { updateSheetProperties?: { properties?: { sheetId?: number; gridProperties?: { frozenRowCount?: number } } } }).updateSheetProperties?.properties;
        return p?.sheetId === 2 && p.gridProperties?.frozenRowCount === 1;
      }),
    );

    await upsertInvoiceSheetRow("tok", "sheet-123", {
      id: "inv-new",
      tenantId: "t1",
      tenantName: "Test",
      invoiceNumber: "INV-2026-1",
      vendorName: "Acme",
      vendorEmail: "billing@acme.com",
      documentLocale: "en",
      currency: "USD",
      subtotalMillis: 10000,
      taxRateBps: 0,
      taxMillis: 0,
      amountMillis: 10000,
      invoiceDate: "2026-12-29",
      dueDate: "2026-12-29",
      ocrConfidence: 1,
      status: "approved",
      category: "Software",
      source: "upload",
      lineItems: [],
      workflow: [],
      audit: [],
    });
    const appendCall = calls.find((c) => c.url.includes(":append"));
    assert.ok(appendCall);
    assert.ok(appendCall.url.includes("insertDataOption=OVERWRITE"));
    assert.ok(!appendCall.url.includes("INSERT_ROWS"));
  });

  it("verifies Paddle webhook HMAC and processes lifecycle events idempotently", async () => {
    const wsId = "google:paddle-user-1";
    accountStore.updateProfile(wsId, {
      email: "buyer@example.com",
      name: "Buyer",
      locale: "en",
      planId: "free",
    });

    const secret = "whsec_test_paddle_secret";
    const body = JSON.stringify({
      event_id: "evt_life_1",
      event_type: "transaction.completed",
      data: {
        id: "txn_1",
        customer_id: "ctm_123",
        custom_data: { userId: "google_paddle-user-1", productId: "pro_lifetime" },
        items: [{ price: { id: "pri_test_lifetime" } }],
      },
    });

    assert.equal(verifyPaddleWebhookSignature(body, undefined, secret).ok, false);
    assert.equal(verifyPaddleWebhookSignature(body, "ts=100;h1=bad", secret).ok, false);
    const validSig = signPaddleBody(body, secret);
    assert.equal(verifyPaddleWebhookSignature(body, validSig, secret).ok, true);

    const res1 = await app.request("http://localhost/api/billing/webhooks/paddle", {
      method: "POST",
      headers: { "content-type": "application/json", "paddle-signature": validSig },
      body,
    });
    assert.equal(res1.status, 200);
    const p1 = accountStore.getProfile(wsId);
    assert.equal(p1.proLifetime, true);
    assert.equal(p1.paddleCustomerId, "ctm_123");
    assert.equal(sentEmails.length, 1);
    assert.ok(sentEmails[0]!.subject.includes("Pro Lifetime"));

    // Replay must be deduplicated
    const res2 = await app.request("http://localhost/api/billing/webhooks/paddle", {
      method: "POST",
      headers: { "content-type": "application/json", "paddle-signature": validSig },
      body,
    });
    assert.equal(res2.status, 200);
    const res2Json = (await res2.json()) as { deduplicated?: boolean };
    assert.equal(res2Json.deduplicated, true);
    assert.equal(sentEmails.length, 1);

    // Past due & cancel events send billing status emails
    await processPaddleBusinessEvent(undefined, {
      eventId: "evt_past_due_1",
      eventType: "subscription.past_due",
      data: { customer_id: "ctm_123", custom_data: { userId: "google_paddle-user-1", planId: "pro_monthly" } },
      isDev: true,
    });
    await processPaddleBusinessEvent(undefined, {
      eventId: "evt_cancel_1",
      eventType: "subscription.canceled",
      data: { customer_id: "ctm_123", custom_data: { userId: "google_paddle-user-1" } },
      isDev: true,
    });
    await processPaddleBusinessEvent(undefined, {
      eventId: "evt_refund_1",
      eventType: "adjustment.created",
      data: { action: "refund", status: "approved", type: "full", custom_data: { userId: "google_paddle-user-1" } },
      isDev: true,
    });
    assert.equal(sentEmails.length, 4);
    assert.equal(accountStore.getProfile(wsId).proLifetime, false);
  });

  it("supports Paddle portal sessions, GDPR account deletion, and rate-limited feedback", async () => {
    const wsId = "google:gdpr-user";
    accountStore.updateProfile(wsId, {
      email: "gdpr@example.com",
      name: "GDPR User",
      locale: "en",
      planId: "pro_monthly",
      paddleCustomerId: "ctm_gdpr_1",
    });
    accountStore.setGoogle(wsId, {
      email: "gdpr@example.com",
      accessToken: "ya29.fake",
      refreshToken: "1//fake",
      expiresAtMs: Date.now() + 3_600_000,
      scopes: ["openid"],
      rootFolderId: "root-1",
      rootFolderUrl: "https://drive.google.com/drive/folders/root-1",
      spreadsheetId: "sheet-1",
      spreadsheetUrl: "https://docs.google.com/spreadsheets/d/sheet-1",
    });
    await emailSubscribers.confirmSubscriber(undefined, {
      email: "gdpr@example.com",
      locale: "en",
    });

    const cookie = `${SESSION_COOKIE_NAME}=${createSessionToken({
      userId: wsId,
      email: "gdpr@example.com",
      name: "GDPR User",
    })}`;

    // Demo portal rejected
    const demoPortal = await app.request("http://localhost/api/billing/portal-session", {
      method: "POST",
      headers: { "x-demo-mode": "true", "x-demo-role": "manager", "x-demo-tenant": "tenant-northstar" },
    });
    assert.equal(demoPortal.status, 403);

    // Live portal session mocked
    const revokedTokens: string[] = [];
    globalThis.fetch = (async (input, init) => {
      const url = String(input);
      if (url.includes("/portal-sessions")) {
        return new Response(
          JSON.stringify({ data: { urls: { general: { overview: "https://customer-portal.paddle.com/cpl_test" } } } }),
          { status: 200 },
        );
      }
      if (url.includes("oauth2.googleapis.com/revoke")) {
        revokedTokens.push(String(init?.body ?? ""));
        return new Response("{}", { status: 200 });
      }
      return new Response("{}", { status: 200 });
    }) as typeof fetch;

    const livePortal = await app.request("http://localhost/api/billing/portal-session", {
      method: "POST",
      headers: { cookie, "x-requested-with": "XMLHttpRequest" },
    });
    assert.equal(livePortal.status, 200);
    const portalJson = (await livePortal.json()) as { url: string };
    assert.equal(portalJson.url, "https://customer-portal.paddle.com/cpl_test");

    // Feedback delivery + rate limit
    for (let i = 0; i < 5; i += 1) {
      const fb = await app.request("http://localhost/api/feedback", {
        method: "POST",
        headers: { cookie, "content-type": "application/json", "x-requested-with": "XMLHttpRequest" },
        body: JSON.stringify({ category: "feature", message: `Feedback item ${i + 1}`, locale: "en" }),
      });
      assert.equal(fb.status, 200);
    }
    const fbLimited = await app.request("http://localhost/api/feedback", {
      method: "POST",
      headers: { cookie, "content-type": "application/json", "x-requested-with": "XMLHttpRequest" },
      body: JSON.stringify({ category: "feature", message: "Too many messages", locale: "en" }),
    });
    assert.equal(fbLimited.status, 429);
    assert.equal(sentEmails[0]!.to, "support@ledgertray.com");

    // Account deletion rejects wrong confirmation & demo
    const demoDel = await app.request("http://localhost/api/account/delete", {
      method: "POST",
      headers: {
        "x-demo-mode": "true",
        "x-demo-role": "manager",
        "x-demo-tenant": "tenant-northstar",
        "content-type": "application/json",
      },
      body: JSON.stringify({ confirm: "DELETE" }),
    });
    assert.equal(demoDel.status, 403);

    const badConfirm = await app.request("http://localhost/api/account/delete", {
      method: "POST",
      headers: { cookie, "content-type": "application/json", "x-requested-with": "XMLHttpRequest" },
      body: JSON.stringify({ confirm: "nope" }),
    });
    assert.equal(badConfirm.status, 400);

    const liveDel = await app.request("http://localhost/api/account/delete", {
      method: "POST",
      headers: { cookie, "content-type": "application/json", "x-requested-with": "XMLHttpRequest" },
      body: JSON.stringify({ confirm: "DELETE" }),
    });
    assert.equal(liveDel.status, 200);
    assert.ok(revokedTokens.some((t) => t.includes("1%2F%2Ffake")));
    assert.equal(accountStore.getGoogle(wsId), undefined);
    assert.equal(await emailSubscribers.getSubscriber(undefined, "gdpr@example.com"), null);
    assert.ok((liveDel.headers.get("set-cookie") ?? "").includes("Max-Age=0"));
  });

  it("handles demo feedback per-IP limits, local custom_data shape, and webhook claim-after-resolve + cancel email dedup", async () => {
    // Bug #2: Demo feedback rate-limiting is scoped per client IP
    for (let i = 0; i < 5; i += 1) {
      const r = await app.request("http://localhost/api/feedback", {
        method: "POST",
        headers: {
          "x-demo-mode": "true",
          "x-demo-role": "manager",
          "x-demo-tenant": "tenant-northstar",
          "cf-connecting-ip": "203.0.113.10",
          "content-type": "application/json",
        },
        body: JSON.stringify({ category: "question", message: `Demo feedback ${i + 1}`, locale: "en" }),
      });
      assert.equal(r.status, 200);
    }
    const blocked = await app.request("http://localhost/api/feedback", {
      method: "POST",
      headers: {
        "x-demo-mode": "true",
        "x-demo-role": "manager",
        "x-demo-tenant": "tenant-northstar",
        "cf-connecting-ip": "203.0.113.10",
        "content-type": "application/json",
      },
      body: JSON.stringify({ category: "question", message: "Should be limited", locale: "en" }),
    });
    assert.equal(blocked.status, 429);

    const otherIp = await app.request("http://localhost/api/feedback", {
      method: "POST",
      headers: {
        "x-demo-mode": "true",
        "x-demo-role": "manager",
        "x-demo-tenant": "tenant-northstar",
        "cf-connecting-ip": "203.0.113.20",
        "content-type": "application/json",
      },
      body: JSON.stringify({ category: "question", message: "Different IP allowed", locale: "en" }),
    });
    assert.equal(otherIp.status, 200);

    // Bug #5: Missing workspace does not burn eventId; retry succeeds
    const retryRes1 = await processPaddleBusinessEvent(undefined, {
      eventId: "evt_retry_missing_ws",
      eventType: "transaction.completed",
      data: { custom_data: { target: "pro_yearly", locale: "en" } },
      isDev: true,
    });
    assert.equal(retryRes1.handled, false);
    assert.equal(retryRes1.action, "workspace_not_found");

    // Bug #3: Local custom_data shape { workspaceId, target, locale } resolves cleanly
    const wsId = "google:local-shape-user";
    accountStore.updateProfile(wsId, {
      email: "local@example.com",
      name: "Local User",
      locale: "en",
      planId: "free",
    });
    const retryRes2 = await processPaddleBusinessEvent(undefined, {
      eventId: "evt_retry_missing_ws",
      eventType: "transaction.completed",
      data: { custom_data: { workspaceId: wsId, target: "pro_yearly", locale: "en" } },
      isDev: true,
    });
    assert.equal(retryRes2.handled, true);
    assert.equal(accountStore.getProfile(wsId).planId, "pro_yearly");

    // Bug #5: Scheduled cancel sends email once; subsequent subscription.canceled skips duplicate
    sentEmails.length = 0;
    await processPaddleBusinessEvent(undefined, {
      eventId: "evt_sched_cancel",
      eventType: "subscription.updated",
      data: {
        status: "active",
        scheduled_change: { action: "cancel", effective_at: "2027-01-31T00:00:00Z" },
        custom_data: { workspaceId: wsId, target: "pro_yearly" },
      },
      isDev: true,
    });
    assert.equal(sentEmails.length, 1);
    assert.ok(accountStore.getProfile(wsId).cancelEmailSentAt);

    await processPaddleBusinessEvent(undefined, {
      eventId: "evt_final_cancel",
      eventType: "subscription.canceled",
      data: { custom_data: { workspaceId: wsId } },
      isDev: true,
    });
    assert.equal(sentEmails.length, 1);
    assert.equal(accountStore.getProfile(wsId).planId, "free");
    assert.equal(accountStore.getProfile(wsId).cancelEmailSentAt, undefined);
  });

  it("protects POST /api/contact with honeypot, Turnstile captcha, and IP rate limit", async () => {
    delete process.env.TURNSTILE_SECRET_KEY;
    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "test";
    try {
      // 1. Honeypot rejected
      const botRes = await app.request("/api/contact", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "198.51.100.1" },
        body: JSON.stringify({
          category: "question",
          replyEmail: "bot@spam.example",
          message: "Buy cheap links now!",
          locale: "en",
          turnstileToken: "dev-pass",
          website: "https://spam.example",
        }),
      });
      assert.equal(botRes.status, 400);
      assert.equal(sentEmails.length, 0);

      // 2. Invalid Turnstile token rejected
      const badCap = await app.request("/api/contact", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "198.51.100.2" },
        body: JSON.stringify({
          category: "question",
          replyEmail: "user@studio.example",
          message: "How do I connect Gemini?",
          locale: "en",
          turnstileToken: "invalid",
        }),
      });
      assert.equal(badCap.status, 400);
      assert.equal(sentEmails.length, 0);

      // 3. Valid public contact delivered (3 allowed, 4th rate-limited)
      for (let i = 0; i < 3; i += 1) {
        const okRes = await app.request("/api/contact", {
          method: "POST",
          headers: { "content-type": "application/json", "x-forwarded-for": "198.51.100.3" },
          body: JSON.stringify({
            category: "question",
            replyEmail: "prospect@studio.example",
            message: `Inquiry #${i + 1}: need help with OMR exports.`,
            locale: "en",
            turnstileToken: "dev-pass",
          }),
        });
        assert.equal(okRes.status, 200);
      }
      assert.equal(sentEmails.length, 3);
      assert.equal(sentEmails[0]!.to, "support@ledgertray.com");
      assert.ok(sentEmails[0]!.html.includes("Public website"));

      const limitedRes = await app.request("/api/contact", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "198.51.100.3" },
        body: JSON.stringify({
          category: "question",
          replyEmail: "prospect@studio.example",
          message: "Fourth inquiry should be rate limited.",
          locale: "en",
          turnstileToken: "dev-pass",
        }),
      });
      assert.equal(limitedRes.status, 429);
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
    }
  });

  it("protects POST /api/emails/newsletter/subscribe with honeypot and Turnstile captcha", async () => {
    delete process.env.TURNSTILE_SECRET_KEY;
    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "test";
    try {
      // 1. Honeypot rejected
      const botRes = await app.request("/api/emails/newsletter/subscribe", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "198.51.100.10" },
        body: JSON.stringify({
          email: "bot@spam.example",
          locale: "en",
          turnstileToken: "dev-pass",
          website: "https://spam.example",
        }),
      });
      assert.equal(botRes.status, 400);
      assert.equal(sentEmails.length, 0);

      // 2. Invalid Turnstile token rejected
      const badCap = await app.request("/api/emails/newsletter/subscribe", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "198.51.100.11" },
        body: JSON.stringify({
          email: "reader@studio.example",
          locale: "en",
          turnstileToken: "invalid",
        }),
      });
      assert.equal(badCap.status, 400);
      assert.equal(sentEmails.length, 0);

      // 3. Valid token accepted and triggers double opt-in email
      const okRes = await app.request("/api/emails/newsletter/subscribe", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "198.51.100.12" },
        body: JSON.stringify({
          email: "reader@studio.example",
          locale: "en",
          turnstileToken: "dev-pass",
        }),
      });
      assert.equal(okRes.status, 200);
      const body = (await okRes.json()) as { ok: boolean; pendingConfirmation: boolean };
      assert.equal(body.ok, true);
      assert.equal(body.pendingConfirmation, true);
      await new Promise((resolve) => setTimeout(resolve, 25));
      assert.equal(sentEmails.length, 1);
      assert.equal(sentEmails[0]!.to, "reader@studio.example");
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
    }
  });
});

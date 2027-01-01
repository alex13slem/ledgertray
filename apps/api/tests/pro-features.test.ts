import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { beforeEach, describe, test } from "node:test";
import { corge } from "@corgelabs/corge";
import {
  createEphemeralDemoWorkspaceId,
  parseDemoTenantHeader,
} from "@ledgertray/shared";
import { devApp } from "../src/index";
import { accountStore } from "../src/services/account-store";
import {
  buildAccountantCsv,
  buildAccountantSummary,
} from "../src/services/accountant-export";
import { DEMO_TENANTS } from "../src/services/demo-auth";
import { demoStore } from "../src/services/demo-store";
import {
  assertSafeWebhookUrl,
  deliverSignedWebhook,
  isBlockedIpAddress,
} from "../src/services/outbound-webhooks";
import { computeTaxFromTotalMillis } from "../src/services/money";
import {
  createSessionToken,
  SESSION_COOKIE_NAME,
} from "../src/services/session-auth";

const signInbound = (
  rawBody: string,
  timestamp: string,
  secret = "inbound-test-secret",
): string =>
  `sha256=${createHmac("sha256", secret).update(`${timestamp}.${rawBody}`, "utf8").digest("hex")}`;

const mcpRpc = async (
  body: Record<string, unknown>,
  headers: Record<string, string> = {},
) =>
  devApp.fetch(
    new Request("http://127.0.0.1:8080/api/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        ...headers,
      },
      body: JSON.stringify(body),
    }),
  );

const parseMcpBody = async <T = Record<string, unknown>>(res: Response): Promise<T> => {
  const text = await res.text();
  const contentType = res.headers.get("content-type") ?? "";
  if (contentType.includes("text/event-stream") || text.startsWith("event:")) {
    const dataLine = text
      .split(/\r?\n/)
      .find((line) => line.startsWith("data:"));
    if (!dataLine) throw new Error(`Missing SSE data line in MCP response: ${text}`);
    return JSON.parse(dataLine.slice("data:".length).trim()) as T;
  }
  return JSON.parse(text) as T;
};

describe("LedgerTray v1 Pro — Inbound Email, Accountant Export, Native MCP & Outbound Webhooks", () => {
  beforeEach(() => {
    accountStore.resetAll();
    demoStore.reset();
    process.env.INBOUND_EMAIL_WEBHOOK_SECRET = "inbound-test-secret";
    process.env.INBOUND_EMAIL_DOMAIN = "ledgertray.com";
  });

  test("inbound email verifies HMAC, ingests receipt, deduplicates, blocks SVG, and honors rotation", async () => {
    const token = accountStore.getOrCreateInboundEmailToken(DEMO_TENANTS.northstar);
    const to = `receipts+${token}@ledgertray.com`;

    const sampleReceipt = [
      "Invoice: EM-TEST-9001",
      "Vendor: Tel Aviv Coffee Lab",
      "Currency: ILS",
      "Amount: 118.00",
      "TaxRate: 18",
      "Date: 2026-12-27",
      "Category: Supplies",
    ].join("\n");

    const body = JSON.stringify({
      to,
      from: "billing@coffeelab.example",
      subject: "Your invoice",
      messageId: "<msg-9001@mail.example>",
      attachments: [
        {
          fileName: "logo.svg",
          mimeType: "image/svg+xml",
          contentBase64: Buffer.from("<svg></svg>").toString("base64"),
        },
        {
          fileName: "receipt.txt",
          mimeType: "text/plain",
          contentBase64: Buffer.from(sampleReceipt, "utf8").toString("base64"),
        },
      ],
    });

    // Bad HMAC rejected
    const freshTs = String(Math.floor(Date.now() / 1000));
    const bad = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/webhooks/inbound-email", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-ledgertray-timestamp": freshTs,
          "x-ledgertray-signature": `sha256=${"0".repeat(64)}`,
        },
        body,
      }),
    );
    assert.equal(bad.status, 401);

    // Stale timestamp rejected (replay protection)
    const staleTs = String(Math.floor(Date.now() / 1000) - 600);
    const replay = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/webhooks/inbound-email", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-ledgertray-timestamp": staleTs,
          "x-ledgertray-signature": signInbound(body, staleTs),
        },
        body,
      }),
    );
    assert.equal(replay.status, 401);

    // Missing timestamp rejected
    const missingTs = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/webhooks/inbound-email", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-ledgertray-signature": signInbound(body, freshTs),
        },
        body,
      }),
    );
    assert.equal(missingTs.status, 401);

    // Valid HMAC imports text/plain receipt and skips SVG
    const ok = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/webhooks/inbound-email", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-ledgertray-timestamp": freshTs,
          "x-ledgertray-signature": signInbound(body, freshTs),
        },
        body,
      }),
    );
    assert.equal(ok.status, 200);
    const okJson = (await ok.json()) as { action: string; imported: number };
    assert.equal(okJson.action, "ingested");
    assert.equal(okJson.imported, 1);

    // Duplicate messageId ignored
    const dup = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/webhooks/inbound-email", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-ledgertray-timestamp": freshTs,
          "x-ledgertray-signature": signInbound(body, freshTs),
        },
        body,
      }),
    );
    assert.equal(((await dup.json()) as { action: string }).action, "duplicate");

    // Rotate token -> old address resolves to unknown_token
    accountStore.rotateInboundEmailToken(DEMO_TENANTS.northstar);
    const afterRotate = JSON.stringify({
      to,
      from: "billing@coffeelab.example",
      messageId: "<msg-9002@mail.example>",
      text: sampleReceipt,
    });
    const stale = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/webhooks/inbound-email", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-ledgertray-timestamp": freshTs,
          "x-ledgertray-signature": signInbound(afterRotate, freshTs),
        },
        body: afterRotate,
      }),
    );
    assert.equal(((await stale.json()) as { action: string }).action, "unknown_token");

    // Attachment cap (max 5 attachments processed per email)
    const activeToken = accountStore.getOrCreateInboundEmailToken(DEMO_TENANTS.northstar);
    const manyAtts = Array.from({ length: 7 }, (_, i) => ({
      fileName: `rec-${i}.txt`,
      mimeType: "text/plain",
      contentBase64: Buffer.from(
        `Invoice: CAP-TEST-${i}\nVendor: Vendor ${i}\nCurrency: USD\nAmount: 10.00\nDate: 2026-12-27`,
        "utf8",
      ).toString("base64"),
    }));
    const manyBody = JSON.stringify({
      to: `receipts+${activeToken}@ledgertray.com`,
      from: "batch@vendor.example",
      messageId: "<msg-cap-7@mail.example>",
      attachments: manyAtts,
    });
    const capRes = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/webhooks/inbound-email", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-ledgertray-timestamp": freshTs,
          "x-ledgertray-signature": signInbound(manyBody, freshTs),
        },
        body: manyBody,
      }),
    );
    assert.equal(capRes.status, 200);
    assert.equal(((await capRes.json()) as { imported: number }).imported, 5);
  });

  test("accountant VAT export gates live Free users and builds multi-currency formula-safe BOM CSV", async () => {
    const liveFreeToken = createSessionToken({
      userId: "google:free_export",
      email: "free@studio.example",
      name: "Free Owner",
    });
    const liveRes = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/exports/accountant", {
        method: "POST",
        headers: {
          cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(liveFreeToken)}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          fromDate: "2026-12-01",
          toDate: "2026-12-31",
          status: "all",
        }),
      }),
    );
    assert.equal(liveRes.status, 403);
    assert.equal(((await liveRes.json()) as { code?: string }).code, "PRO_REQUIRED");

    const demoInvoices = demoStore.listByTenant(DEMO_TENANTS.northstar);
    const mutated = [
      { ...demoInvoices[0]!, vendorName: "=CMD|' /C calc'!A0" },
      ...demoInvoices.slice(1),
    ];
    const summary = buildAccountantSummary(mutated);
    const omr = summary.byCurrency.find((c) => c.currency === "OMR");
    const ils = summary.byCurrency.find((c) => c.currency === "ILS");
    assert.ok(omr && omr.totalMillis === 42000 && omr.taxMillis === 2000);
    assert.ok(ils && ils.totalMillis === 1480000 && ils.taxMillis === 225763);

    const csv = buildAccountantCsv(mutated, summary, {
      businessName: "Lina Studio",
      fromDate: "2026-12-01",
      toDate: "2026-12-31",
      status: "all",
    });
    assert.ok(csv.startsWith("\uFEFF"));
    assert.ok(csv.includes("'=CMD|' /C calc'!A0"));
    assert.ok(csv.includes("VAT Summary by Currency & Rate"));

    // Demo endpoint returns enriched metadata, pdfFileName, VAT breakdown & driveFileUrl
    const demoRes = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/exports/accountant", {
        method: "POST",
        headers: {
          "x-demo-mode": "true",
          "x-demo-role": "manager",
          "x-demo-tenant": DEMO_TENANTS.northstar,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          fromDate: "2026-01-01",
          toDate: "2026-12-31",
          status: "all",
        }),
      }),
    );
    assert.equal(demoRes.status, 200);
    const demoJson = (await demoRes.json()) as {
      pdfFileName: string;
      csv: string;
      meta: { countryCode: string; taxLabel: string };
      summary: { byTaxRate: unknown[] };
      rows: Array<{ driveFileUrl?: string; notes?: string }>;
    };
    assert.ok(demoJson.pdfFileName.endsWith(".pdf"));
    assert.equal(demoJson.meta.countryCode, "IL");
    assert.equal(demoJson.meta.taxLabel, "VAT (מע״מ)");
    assert.ok(demoJson.summary.byTaxRate.length >= 2);
    assert.equal(typeof demoJson.rows[0]?.driveFileUrl, "string");
    assert.equal(typeof demoJson.rows[0]?.notes, "string");
    assert.ok(demoJson.csv.includes("Tax Profile"));
  });

  test("native Corge /api/mcp enforces Bearer auth, blocks demo headers, gates Pro, isolates tools, and enforces scopes", async () => {
    // 1) No auth -> 401
    const unauth = await mcpRpc({ jsonrpc: "2.0", id: 1, method: "tools/list" });
    assert.equal(unauth.status, 401);

    // 2) x-demo-* headers blocked on /api/mcp -> 401
    const demoBlocked = await mcpRpc(
      { jsonrpc: "2.0", id: 2, method: "tools/list" },
      { "x-demo-mode": "true", "x-demo-role": "manager", "x-demo-tenant": DEMO_TENANTS.northstar },
    );
    assert.equal(demoBlocked.status, 401);

    // 2b) Live lt_session cookie MUST be rejected on /api/mcp (no Pro paywall bypass)
    const freeCookieToken = createSessionToken({
      userId: "google:free_mcp_cookie_bypass",
      email: "free-cookie@studio.example",
      name: "Free Cookie User",
    });
    const cookieBlocked = await mcpRpc(
      { jsonrpc: "2.0", id: 21, method: "tools/list" },
      { cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(freeCookieToken)}` },
    );
    assert.equal(cookieBlocked.status, 401);
    const cookieBlockedBody = (await cookieBlocked.json()) as { error?: { code?: string }; code?: string };
    assert.equal(cookieBlockedBody.error?.code ?? cookieBlockedBody.code, "MCP_TOKEN_REQUIRED");

    // 3) Free live user MCP token -> 403 PRO_REQUIRED
    const freeWs = "google:mcp_free";
    const freeTok = accountStore.createMcpToken(freeWs, { name: "Free", scope: "read" });
    assert.ok(freeTok.ok);
    const freeRes = await mcpRpc(
      { jsonrpc: "2.0", id: 3, method: "tools/list" },
      { authorization: `Bearer ${freeTok.token}` },
    );
    assert.equal(freeRes.status, 403);

    // 4) Demo workspace read-only token -> only LedgerTray MCP tools (no built-in routes)
    const roTok = accountStore.createMcpToken(DEMO_TENANTS.northstar, {
      name: "Read Only",
      scope: "read",
    });
    assert.ok(roTok.ok);
    const listRes = await mcpRpc(
      { jsonrpc: "2.0", id: 4, method: "tools/list" },
      { authorization: `Bearer ${roTok.token}` },
    );
    assert.equal(listRes.status, 200);
    const listJson = await parseMcpBody<{
      result?: { tools?: Array<{ name: string }> };
    }>(listRes);
    const toolNames = (listJson.result?.tools ?? []).map((t) => t.name).sort();
    assert.deepEqual(toolNames, ["invoice-list", "invoice-summary"]);

    // 5) Read-only token can call invoice-summary but is forbidden on invoice-decide
    const sumRes = await mcpRpc(
      {
        jsonrpc: "2.0",
        id: 5,
        method: "tools/call",
        params: { name: "invoice-summary", arguments: {} },
      },
      { authorization: `Bearer ${roTok.token}` },
    );
    assert.equal(sumRes.status, 200);
    const sumText = await sumRes.text();
    assert.ok(sumText.includes("OMR") && sumText.includes("ILS"));

    const deniedDecide = await mcpRpc(
      {
        jsonrpc: "2.0",
        id: 6,
        method: "tools/call",
        params: {
          name: "invoice-decide",
          arguments: { invoiceId: "inv-1", decision: "approved" },
        },
      },
      { authorization: `Bearer ${roTok.token}` },
    );
    const deniedJson = await parseMcpBody<{
      error?: { message?: string };
      result?: { isError?: boolean };
    }>(deniedDecide);
    assert.ok(deniedJson.error || deniedJson.result?.isError);
    assert.equal(demoStore.getById("inv-1")?.status, "in_review");

    // 6) read_write token cannot access non-MCP routes (billing/automations) -> 401
    const rwTok = accountStore.createMcpToken(DEMO_TENANTS.northstar, {
      name: "Read Write",
      scope: "read_write",
    });
    assert.ok(rwTok.ok);
    const nonMcpCancel = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/billing/cancel", {
        method: "POST",
        headers: {
          authorization: `Bearer ${rwTok.token}`,
          "content-type": "application/json",
        },
      }),
    );
    assert.equal(nonMcpCancel.status, 401);
    const nonMcpAuto = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/automations/status", {
        headers: { authorization: `Bearer ${rwTok.token}` },
      }),
    );
    assert.equal(nonMcpAuto.status, 401);

    // 7) read_write token sees invoice-decide and approves inv-1 via /api/mcp
    const rwListRes = await mcpRpc(
      { jsonrpc: "2.0", id: 70, method: "tools/list" },
      { authorization: `Bearer ${rwTok.token}` },
    );
    assert.equal(rwListRes.status, 200);
    const rwListJson = await parseMcpBody<{
      result?: { tools?: Array<{ name: string }> };
    }>(rwListRes);
    const rwToolNames = (rwListJson.result?.tools ?? []).map((t) => t.name).sort();
    assert.deepEqual(rwToolNames, ["invoice-decide", "invoice-list", "invoice-summary"]);

    const rwDecide = await mcpRpc(
      {
        jsonrpc: "2.0",
        id: 7,
        method: "tools/call",
        params: {
          name: "invoice-decide",
          arguments: { invoiceId: "inv-1", decision: "approved" },
        },
      },
      { authorization: `Bearer ${rwTok.token}` },
    );
    assert.equal(rwDecide.status, 200);
    assert.equal(demoStore.getById("inv-1")?.status, "approved");

    // 7) Revoked token rejected immediately with 401
    accountStore.revokeMcpToken(DEMO_TENANTS.northstar, rwTok.record.id);
    const revokedRes = await mcpRpc(
      { jsonrpc: "2.0", id: 8, method: "tools/list" },
      { authorization: `Bearer ${rwTok.token}` },
    );
    assert.equal(revokedRes.status, 401);
  });

  test("env-backed static read-only demo MCP token is scoped, survives demo reset, and respects demo flag", async () => {
    const prevToken = process.env.LEDGERTRAY_MCP_DEMO_READONLY_TOKEN;
    const prevDisableDemo = process.env.LEDGERTRAY_DISABLE_DEMO;
    const envToken = "lt_mcp_static_demo_healthcheck_test_001";

    try {
      process.env.LEDGERTRAY_MCP_DEMO_READONLY_TOKEN = envToken;
      delete process.env.LEDGERTRAY_DISABLE_DEMO;

      // tools/list returns strictly read-only tools
      const listRes = await mcpRpc(
        { jsonrpc: "2.0", id: 101, method: "tools/list" },
        { authorization: `Bearer ${envToken}` },
      );
      assert.equal(listRes.status, 200);
      const listJson = await parseMcpBody<{
        result?: { tools?: Array<{ name: string }> };
      }>(listRes);
      const toolNames = (listJson.result?.tools ?? []).map((t) => t.name).sort();
      assert.deepEqual(toolNames, ["invoice-list", "invoice-summary"]);

      // invoice-list succeeds
      const invListRes = await mcpRpc(
        {
          jsonrpc: "2.0",
          id: 102,
          method: "tools/call",
          params: { name: "invoice-list", arguments: {} },
        },
        { authorization: `Bearer ${envToken}` },
      );
      assert.equal(invListRes.status, 200);

      // invoice-decide is denied (read-only scope enforcement)
      const deniedDecide = await mcpRpc(
        {
          jsonrpc: "2.0",
          id: 103,
          method: "tools/call",
          params: {
            name: "invoice-decide",
            arguments: { invoiceId: "inv-1", decision: "approved" },
          },
        },
        { authorization: `Bearer ${envToken}` },
      );
      const deniedJson = await parseMcpBody<{
        error?: { message?: string };
        result?: { isError?: boolean };
      }>(deniedDecide);
      assert.ok(deniedJson.error || deniedJson.result?.isError);
      assert.equal(demoStore.getById("inv-1")?.status, "in_review");

      // Non-MCP REST routes reject the static token
      const nonMcpRes = await devApp.fetch(
        new Request("http://127.0.0.1:8080/api/automations/status", {
          headers: { authorization: `Bearer ${envToken}` },
        }),
      );
      assert.equal(nonMcpRes.status, 401);

      // Survives POST /api/demo/reset
      const resetRes = await devApp.fetch(
        new Request("http://127.0.0.1:8080/api/demo/reset", {
          method: "POST",
          headers: {
            "x-demo-mode": "true",
            "x-demo-role": "admin",
            "x-demo-tenant": DEMO_TENANTS.northstar,
          },
        }),
      );
      assert.equal(resetRes.status, 200);

      const afterResetRes = await mcpRpc(
        { jsonrpc: "2.0", id: 104, method: "tools/list" },
        { authorization: `Bearer ${envToken}` },
      );
      assert.equal(afterResetRes.status, 200);

      // Rejected when demo mode is disabled
      process.env.LEDGERTRAY_DISABLE_DEMO = "true";
      const disabledRes = await mcpRpc(
        { jsonrpc: "2.0", id: 105, method: "tools/list" },
        { authorization: `Bearer ${envToken}` },
      );
      assert.equal(disabledRes.status, 401);
      const disabledJson = (await disabledRes.json()) as {
        error?: { code?: string };
        code?: string;
      };
      assert.equal(disabledJson.error?.code ?? disabledJson.code, "INVALID_MCP_TOKEN");
    } finally {
      if (prevToken === undefined) {
        delete process.env.LEDGERTRAY_MCP_DEMO_READONLY_TOKEN;
      } else {
        process.env.LEDGERTRAY_MCP_DEMO_READONLY_TOKEN = prevToken;
      }
      if (prevDisableDemo === undefined) {
        delete process.env.LEDGERTRAY_DISABLE_DEMO;
      } else {
        process.env.LEDGERTRAY_DISABLE_DEMO = prevDisableDemo;
      }
    }
  });

  test("ephemeral demo sandboxes are isolated per browser, immune to cross-session reset, and validate header", async () => {
    const prevToken = process.env.LEDGERTRAY_MCP_DEMO_READONLY_TOKEN;
    const prevDisableDemo = process.env.LEDGERTRAY_DISABLE_DEMO;
    const envToken = "lt_mcp_static_demo_isolation_test_002";

    try {
      process.env.LEDGERTRAY_MCP_DEMO_READONLY_TOKEN = envToken;
      delete process.env.LEDGERTRAY_DISABLE_DEMO;

      const sessionA = createEphemeralDemoWorkspaceId();
      const sessionB = createEphemeralDemoWorkspaceId();
      assert.notEqual(sessionA, sessionB);

      const headersA = {
        "x-demo-mode": "true",
        "x-demo-role": "manager",
        "x-demo-tenant": sessionA,
      };
      const headersB = {
        "x-demo-mode": "true",
        "x-demo-role": "manager",
        "x-demo-tenant": sessionB,
      };

      // Both start with 4 Lina Studio receipts scoped to their own tenantId & IL profile
      const listARes = await devApp.fetch(
        new Request("http://127.0.0.1:8080/api/invoices", { headers: headersA }),
      );
      assert.equal(listARes.status, 200);
      const listAJson = (await listARes.json()) as {
        tenantId: string;
        tenantName: string;
        invoices: Array<{ id: string; tenantId: string; status: string }>;
      };
      assert.equal(listAJson.tenantId, sessionA);
      assert.equal(listAJson.tenantName, "Lina Studio");
      assert.equal(listAJson.invoices.length, 4);
      assert.ok(listAJson.invoices.every((inv) => inv.tenantId === sessionA));

      const settingsARes = await devApp.fetch(
        new Request("http://127.0.0.1:8080/api/workspace/settings", { headers: headersA }),
      );
      assert.equal(settingsARes.status, 200);
      const settingsAJson = (await settingsARes.json()) as {
        settings: { countryCode: string; businessName: string };
      };
      assert.equal(settingsAJson.settings.countryCode, "IL");
      assert.equal(settingsAJson.settings.businessName, "Lina Studio");

      // Approve inv-1 & update settings in Session A
      const decideARes = await devApp.fetch(
        new Request("http://127.0.0.1:8080/api/invoices/decide", {
          method: "POST",
          headers: { ...headersA, "content-type": "application/json" },
          body: JSON.stringify({ invoiceId: "inv-1", decision: "approved" }),
        }),
      );
      assert.equal(decideARes.status, 200);

      const updateSettingsARes = await devApp.fetch(
        new Request("http://127.0.0.1:8080/api/workspace/settings", {
          method: "POST",
          headers: { ...headersA, "content-type": "application/json" },
          body: JSON.stringify({ businessName: "Session A Studio" }),
        }),
      );
      assert.equal(updateSettingsARes.status, 200);

      // Session B and base tenant-northstar are untouched
      const listBRes = await devApp.fetch(
        new Request("http://127.0.0.1:8080/api/invoices", { headers: headersB }),
      );
      const listBJson = (await listBRes.json()) as {
        invoices: Array<{ id: string; status: string }>;
      };
      assert.equal(listBJson.invoices.find((i) => i.id === "inv-1")?.status, "in_review");
      assert.equal(accountStore.getProfile(sessionB).businessName, "Lina Studio");
      assert.equal(demoStore.getById("inv-1")?.status, "in_review");

      // Static Glama MCP token still sees tenant-northstar untouched
      const glamaList = await mcpRpc(
        {
          jsonrpc: "2.0",
          id: 201,
          method: "tools/call",
          params: { name: "invoice-list", arguments: {} },
        },
        { authorization: `Bearer ${envToken}` },
      );
      assert.equal(glamaList.status, 200);
      const glamaText = await glamaList.text();
      assert.ok(glamaText.includes(DEMO_TENANTS.northstar));
      assert.ok(!glamaText.includes("Session A Studio"));

      // Create custom invoice in Session B
      const createdB = demoStore.create({
        ...demoStore.listByTenant(sessionB)[0]!,
        id: "inv-only-in-b",
        invoiceNumber: "ONLY-B-001",
      });

      // Session A cannot access inv-5 (tenant-harbor) or inv-only-in-b -> 404
      const denyHarbor = await devApp.fetch(
        new Request("http://127.0.0.1:8080/api/invoices/decide", {
          method: "POST",
          headers: { ...headersA, "content-type": "application/json" },
          body: JSON.stringify({ invoiceId: "inv-5", decision: "approved" }),
        }),
      );
      assert.equal(denyHarbor.status, 404);

      const denySessionB = await devApp.fetch(
        new Request("http://127.0.0.1:8080/api/invoices/decide", {
          method: "POST",
          headers: { ...headersA, "content-type": "application/json" },
          body: JSON.stringify({ invoiceId: createdB.id, decision: "approved" }),
        }),
      );
      assert.equal(denySessionB.status, 404);

      // Session A MCP token scopes /api/mcp strictly to Session A
      const tokA = accountStore.createMcpToken(sessionA, {
        name: "Session A MCP",
        scope: "read",
      });
      assert.ok(tokA.ok);
      const mcpARes = await mcpRpc(
        {
          jsonrpc: "2.0",
          id: 202,
          method: "tools/call",
          params: { name: "invoice-list", arguments: {} },
        },
        { authorization: `Bearer ${tokA.token}` },
      );
      assert.equal(mcpARes.status, 200);
      const mcpAText = await mcpARes.text();
      assert.ok(mcpAText.includes(sessionA));
      assert.ok(!mcpAText.includes("inv-only-in-b"));

      // Reset Session A: resets only Session A, leaves Session B and Glama token intact
      const resetARes = await devApp.fetch(
        new Request("http://127.0.0.1:8080/api/demo/reset", {
          method: "POST",
          headers: { ...headersA, "x-demo-role": "admin" },
        }),
      );
      assert.equal(resetARes.status, 200);
      assert.equal(demoStore.getById("inv-1", sessionA)?.status, "in_review");
      assert.equal(accountStore.getProfile(sessionA).businessName, "Lina Studio");
      assert.ok(demoStore.getById(createdB.id, sessionB));

      const glamaAfterReset = await mcpRpc(
        { jsonrpc: "2.0", id: 203, method: "tools/list" },
        { authorization: `Bearer ${envToken}` },
      );
      assert.equal(glamaAfterReset.status, 200);

      // Malformed x-demo-tenant values fall back to tenant-northstar
      for (const badTenant of [
        "google:victim",
        "tenant-demo-short",
        "tenant-demo-../bad",
      ]) {
        assert.equal(parseDemoTenantHeader(badTenant), DEMO_TENANTS.northstar);
        const fallbackRes = await devApp.fetch(
          new Request("http://127.0.0.1:8080/api/invoices", {
            headers: {
              "x-demo-mode": "true",
              "x-demo-role": "manager",
              "x-demo-tenant": badTenant,
            },
          }),
        );
        assert.equal(fallbackRes.status, 200);
        const fallbackJson = (await fallbackRes.json()) as { tenantId: string };
        assert.equal(fallbackJson.tenantId, DEMO_TENANTS.northstar);
      }
    } finally {
      if (prevToken === undefined) {
        delete process.env.LEDGERTRAY_MCP_DEMO_READONLY_TOKEN;
      } else {
        process.env.LEDGERTRAY_MCP_DEMO_READONLY_TOKEN = prevToken;
      }
      if (prevDisableDemo === undefined) {
        delete process.env.LEDGERTRAY_DISABLE_DEMO;
      } else {
        process.env.LEDGERTRAY_DISABLE_DEMO = prevDisableDemo;
      }
    }
  });

  test("outbound webhooks block SSRF targets and deliver verified HMAC signatures", async () => {
    const blockedUrls = [
      "http://hook.example.com/in",
      "https://user:pass@hook.example.com/in",
      "https://localhost/hook",
      "https://127.0.0.1/hook",
      "https://169.254.169.254/latest/meta-data",
      "https://10.0.0.5/hook",
      "https://[::1]/hook",
      "https://[::ffff:a9fe:a9fe]/latest/meta-data",
      "https://[::ffff:7f00:1]/hook",
      "https://[::7f00:1]/hook",
      "https://[64:ff9b::169.254.169.254]/hook",
      "https://[2002:7f00:1::]/hook",
      "https://[2001:0::1]/hook",
      "https://metadata.google.internal./computeMetadata/v1/",
      "https://127.0.0.1.nip.io/hook",
      "https://service.internal/hook",
    ];
    for (const u of blockedUrls) {
      const check = await assertSafeWebhookUrl(u, {
        dnsResolver: async () => ["93.184.216.34"],
      });
      assert.equal(check.ok, false, `Expected blocked URL: ${u}`);
    }

    assert.equal(isBlockedIpAddress("::ffff:a9fe:a9fe"), true);
    assert.equal(isBlockedIpAddress("::ffff:7f00:1"), true);
    assert.equal(isBlockedIpAddress("2606:2800:220:1:248:1893:25c8:1946"), false);

    // 4xx breaks immediately with exact attemptCount: 1 and sanitized error
    const fail400 = await deliverSignedWebhook({
      ctx: corge,
      url: "https://hooks.example.com/ledgertray",
      secret: "whsec_verify_test_secret",
      event: "receipt.approved",
      payload: { invoiceNumber: "INV-400" },
      dnsResolver: async () => ["93.184.216.34"],
      fetchImpl: (async () => new Response("internal stack trace", { status: 400 })) as typeof fetch,
    });
    assert.equal(fail400.status, "failed");
    assert.equal(fail400.attemptCount, 1);
    assert.equal(fail400.error, "HTTP 400");

    const dnsPrivate = await assertSafeWebhookUrl("https://evil.example.com/hook", {
      dnsResolver: async () => ["192.168.1.10"],
    });
    assert.equal(dnsPrivate.ok, false);

    let capturedBody = "";
    let capturedHeaders = new Headers();
    const delivery = await deliverSignedWebhook({
      ctx: corge,
      url: "https://hooks.example.com/ledgertray",
      secret: "whsec_verify_test_secret",
      event: "receipt.approved",
      payload: { invoiceNumber: "INV-1", amountMillis: 120000 },
      dnsResolver: async () => ["93.184.216.34"],
      fetchImpl: (async (_url: string | URL, init?: RequestInit) => {
        capturedBody = String(init?.body ?? "");
        capturedHeaders = new Headers(init?.headers);
        return new Response("ok", { status: 200 });
      }) as typeof fetch,
    });

    assert.equal(delivery.status, "delivered");
    assert.equal(delivery.httpStatus, 200);
    assert.equal(capturedHeaders.get("X-LedgerTray-Event"), "receipt.approved");
    assert.ok(capturedHeaders.get("X-LedgerTray-Signature")?.startsWith("sha256="));

    const verify = corge.webhooks.verifyHmac(
      capturedHeaders,
      capturedBody,
      {
        preset: "timestamp-body",
        secret: "whsec_verify_test_secret",
        timestampHeader: "X-LedgerTray-Timestamp",
        signatureHeader: "X-LedgerTray-Signature",
        signaturePrefix: "sha256=",
      },
      { method: "POST", url: "https://hooks.example.com/ledgertray" },
    );
    assert.equal(verify.valid, true);
  });

  test("computeTaxFromTotalMillis maintains subtotal + tax === total and subtotal <= total", () => {
    const totals = [0, 1, 5, 10, 15, 99, 100, 999, 1005, 123456];
    const rates = [0, 500, 810, 1500, 1800, 1900, 2100];
    for (const currency of ["USD", "ILS", "EUR", "OMR", "KWD"] as const) {
      for (const total of totals) {
        for (const rate of rates) {
          const split = computeTaxFromTotalMillis(total, rate, currency);
          assert.ok(split.subtotalMillis <= total, `subtotal > total for ${currency} ${total} ${rate}`);
          assert.ok(split.taxMillis >= 0, `negative tax for ${currency} ${total} ${rate}`);
          assert.equal(
            split.subtotalMillis + split.taxMillis,
            total,
            `mismatch for ${currency} ${total} ${rate}`,
          );
        }
      }
    }
  });
});

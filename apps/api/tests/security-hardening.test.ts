import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";
import { corge } from "@corgelabs/corge";
import { createEphemeralDemoWorkspaceId } from "@ledgertray/shared";
import { devApp } from "../src/index";
import { accountStore } from "../src/services/account-store";
import { DEMO_TENANTS } from "../src/services/demo-auth";
import { demoStore } from "../src/services/demo-store";
import {
  assertSafeWebhookUrl,
  DEMO_WEBHOOK_URL,
  dispatchWorkspaceWebhook,
} from "../src/services/outbound-webhooks";
import { getClientIp, resetRateLimits } from "../src/services/rate-limit";
import { verifyTurnstileToken } from "../src/services/turnstile";

const savedEnv: Record<string, string | undefined> = {};
const ENV_KEYS = [
  "K_SERVICE",
  "LEDGERTRAY_ENABLE_DEMO",
  "LEDGERTRAY_DISABLE_DEMO",
  "LEDGERTRAY_MCP_DEMO_READONLY_TOKEN",
  "TURNSTILE_SECRET_KEY",
  "NODE_ENV",
  "TRUST_CLOUDFLARE_HEADERS",
  "TRUST_PROXY_HOPS",
  "APP_SESSION_SECRET",
  "APP_ENCRYPTION_KEY",
] as const;

const snapshotEnv = () => {
  for (const k of ENV_KEYS) savedEnv[k] = process.env[k];
};

const restoreEnv = () => {
  for (const k of ENV_KEYS) {
    if (savedEnv[k] === undefined) delete process.env[k];
    else process.env[k] = savedEnv[k];
  }
};

const mcpRpc = async (
  body: Record<string, unknown>,
  headers: Record<string, string>,
): Promise<Response> =>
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

const parseMcpBody = async <T,>(res: Response): Promise<T> => {
  const ct = res.headers.get("content-type") ?? "";
  const text = await res.text();
  if (ct.includes("text/event-stream")) {
    const dataLines = text
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trim())
      .filter(Boolean);
    return JSON.parse(dataLines[dataLines.length - 1] ?? "{}") as T;
  }
  return JSON.parse(text) as T;
};

const demoHeaders = (
  tenantId: string,
  role: "client" | "manager" | "admin" = "manager",
  extra: Record<string, string> = {},
): Record<string, string> => ({
  "x-demo-mode": "true",
  "x-demo-role": role,
  "x-demo-tenant": tenantId,
  ...extra,
});

describe("Pre-open-source security hardening", () => {
  beforeEach(() => {
    snapshotEnv();
    accountStore.resetAll();
    demoStore.reset();
    resetRateLimits();
  });

  afterEach(() => {
    restoreEnv();
    resetRateLimits();
  });

  test("demo mode blocks external outbound webhooks and restricts webhook ports", async () => {
    const sandbox = createEphemeralDemoWorkspaceId();

    const saveExtRes = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/automations/webhook", {
        method: "POST",
        headers: {
          ...demoHeaders(sandbox, "manager"),
          "content-type": "application/json",
        },
        body: JSON.stringify({
          enabled: true,
          url: "https://hooks.example.com/relay",
          events: ["receipt.approved"],
        }),
      }),
    );
    assert.equal(saveExtRes.status, 400);
    const saveExtJson = (await saveExtRes.json()) as {
      error?: { code?: string };
      code?: string;
    };
    assert.equal(saveExtJson.error?.code ?? saveExtJson.code, "DEMO_WEBHOOK_SIMULATED_ONLY");

    const saveDemoRes = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/automations/webhook", {
        method: "POST",
        headers: {
          ...demoHeaders(sandbox, "manager"),
          "content-type": "application/json",
        },
        body: JSON.stringify({
          enabled: true,
          url: DEMO_WEBHOOK_URL,
          events: ["receipt.approved"],
        }),
      }),
    );
    assert.equal(saveDemoRes.status, 200);

    // Even if a stored demo webhook somehow has an external URL, test & dispatch never hit the network.
    accountStore.saveWebhookConfig(sandbox, {
      enabled: true,
      url: "https://hooks.example.com/should-not-fire",
      events: ["receipt.approved"],
    });
    const origFetch = globalThis.fetch;
    let externalFetchCalls = 0;
    globalThis.fetch = (async (...args: Parameters<typeof fetch>) => {
      const target = String(args[0]);
      if (target.includes("hooks.example.com")) externalFetchCalls += 1;
      return origFetch(...args);
    }) as typeof fetch;
    try {
      const testRes = await devApp.fetch(
        new Request("http://127.0.0.1:8080/api/automations/webhook/test", {
          method: "POST",
          headers: {
            ...demoHeaders(sandbox, "manager"),
            "content-type": "application/json",
          },
          body: JSON.stringify({ demoSimulate: false }),
        }),
      );
      assert.equal(testRes.status, 200);

      const sampleInv = demoStore.listByTenant(sandbox)[0]!;
      dispatchWorkspaceWebhook(corge, {
        workspaceId: sandbox,
        mode: "demo",
        event: "receipt.approved",
        invoice: sampleInv,
      });
      await new Promise((r) => setTimeout(r, 30));
      assert.equal(externalFetchCalls, 0);
    } finally {
      globalThis.fetch = origFetch;
    }

    const dns = async () => ["93.184.216.34"];
    assert.equal((await assertSafeWebhookUrl("https://hooks.example.com:8080/h", { dnsResolver: dns })).ok, false);
    assert.equal((await assertSafeWebhookUrl("https://hooks.example.com:22/h", { dnsResolver: dns })).ok, false);
    assert.equal((await assertSafeWebhookUrl("https://hooks.example.com/h", { dnsResolver: dns })).ok, true);
    assert.equal((await assertSafeWebhookUrl("https://hooks.example.com:443/h", { dnsResolver: dns })).ok, true);
    assert.equal((await assertSafeWebhookUrl("https://hooks.example.com:8443/h", { dnsResolver: dns })).ok, true);
  });

  test("static demo MCP token serves immutable seed snapshot and is rate-limited", async () => {
    const envToken = "lt_mcp_static_immutable_test_token_001";
    process.env.LEDGERTRAY_MCP_DEMO_READONLY_TOKEN = envToken;
    delete process.env.LEDGERTRAY_DISABLE_DEMO;

    // Poison mutable tenant-northstar store
    const orig = demoStore.listByTenant(DEMO_TENANTS.northstar)[0]!;
    demoStore.update(
      orig.id,
      { vendorName: "POISONED VENDOR", status: "approved", amountMillis: 999999000 },
      DEMO_TENANTS.northstar,
    );
    for (const inv of demoStore.listByTenant(DEMO_TENANTS.northstar).slice(1)) {
      demoStore.remove(inv.id, DEMO_TENANTS.northstar);
    }

    const listRes = await mcpRpc(
      {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "invoice-list", arguments: {} },
      },
      { authorization: `Bearer ${envToken}` },
    );
    assert.equal(listRes.status, 200);
    const listText = await listRes.text();
    assert.ok(!listText.includes("POISONED VENDOR"));
    assert.ok(listText.includes("Tel Aviv Beauty Supply"));
    assert.ok(listText.includes("Gulf Creative Studio LLC"));

    const summaryRes = await mcpRpc(
      {
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: { name: "invoice-summary", arguments: {} },
      },
      { authorization: `Bearer ${envToken}` },
    );
    assert.equal(summaryRes.status, 200);
    const summaryText = await summaryRes.text();
    assert.ok(!summaryText.includes("999999000"));

    // Remaining requests up to 60 succeed, 61st returns 429
    let hitRateLimit = false;
    for (let i = 0; i < 65; i += 1) {
      const r = await mcpRpc(
        { jsonrpc: "2.0", id: 10 + i, method: "tools/list" },
        { authorization: `Bearer ${envToken}` },
      );
      if (r.status === 429) {
        const body = await parseMcpBody<{ error?: { code?: string }; code?: string }>(r);
        assert.equal(body.error?.code ?? body.code, "RATE_LIMITED");
        hitRateLimit = true;
        break;
      }
      assert.equal(r.status, 200);
    }
    assert.equal(hitRateLimit, true);
  });

  test("deployed env locks down base demo tenants, demo write MCP tokens, messaging management, Turnstile, and IP spoofing", async () => {
    process.env.K_SERVICE = "ledgertray-api";
    process.env.LEDGERTRAY_ENABLE_DEMO = "true";
    process.env.APP_SESSION_SECRET = "test-session-secret-0123456789abcdef";
    process.env.APP_ENCRYPTION_KEY = "test-encryption-key-0123456789abcdef";
    delete process.env.TURNSTILE_SECRET_KEY;
    delete process.env.TRUST_CLOUDFLARE_HEADERS;
    delete process.env.TRUST_PROXY_HOPS;
    process.env.NODE_ENV = "test";

    // Base demo tenant is read-only
    const baseList = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/invoices", {
        headers: demoHeaders(DEMO_TENANTS.northstar, "admin"),
      }),
    );
    assert.equal(baseList.status, 200);

    const baseReset = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/demo/reset", {
        method: "POST",
        headers: demoHeaders(DEMO_TENANTS.northstar, "admin"),
      }),
    );
    assert.equal(baseReset.status, 403);

    const baseDecide = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/invoices/decide", {
        method: "POST",
        headers: {
          ...demoHeaders(DEMO_TENANTS.northstar, "admin"),
          "content-type": "application/json",
        },
        body: JSON.stringify({ invoiceId: "inv-1", decision: "approved" }),
      }),
    );
    assert.equal(baseDecide.status, 403);

    const baseToken = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/automations/mcp/tokens", {
        method: "POST",
        headers: {
          ...demoHeaders(DEMO_TENANTS.northstar, "admin"),
          "content-type": "application/json",
        },
        body: JSON.stringify({ name: "Base Read", scope: "read" }),
      }),
    );
    assert.equal(baseToken.status, 403);

    // Ephemeral demo sandbox stays interactive but blocks write MCP tokens and messaging mutations
    const sandbox = createEphemeralDemoWorkspaceId();
    const sandboxDecide = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/invoices/decide", {
        method: "POST",
        headers: {
          ...demoHeaders(sandbox, "manager"),
          "content-type": "application/json",
        },
        body: JSON.stringify({ invoiceId: "inv-1", decision: "approved" }),
      }),
    );
    assert.equal(sandboxDecide.status, 200);

    const sandboxReadTok = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/automations/mcp/tokens", {
        method: "POST",
        headers: {
          ...demoHeaders(sandbox, "manager"),
          "content-type": "application/json",
        },
        body: JSON.stringify({ name: "Sandbox Read", scope: "read" }),
      }),
    );
    assert.equal(sandboxReadTok.status, 200);

    const sandboxWriteTok = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/automations/mcp/tokens", {
        method: "POST",
        headers: {
          ...demoHeaders(sandbox, "manager"),
          "content-type": "application/json",
        },
        body: JSON.stringify({ name: "Sandbox Write", scope: "read_write" }),
      }),
    );
    assert.equal(sandboxWriteTok.status, 403);

    const sandboxLinkCode = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/messaging/link-code", {
        method: "POST",
        headers: demoHeaders(sandbox, "manager"),
      }),
    );
    assert.equal(sandboxLinkCode.status, 403);

    const sandboxRotate = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/messaging/email/rotate", {
        method: "POST",
        headers: demoHeaders(sandbox, "manager"),
      }),
    );
    assert.equal(sandboxRotate.status, 403);

    // Turnstile fails closed when K_SERVICE is set even if NODE_ENV !== "production"
    const turnstile = await verifyTurnstileToken("dev-pass", "203.0.113.5");
    assert.equal(turnstile.ok, false);
    if (!turnstile.ok) {
      assert.equal(turnstile.reason, "captcha_not_configured");
    }

    // getClientIp ignores spoofed cf-connecting-ip and uses rightmost trusted x-forwarded-for hop
    const ip = getClientIp({
      req: {
        header: (name: string) => {
          const lower = name.toLowerCase();
          if (lower === "cf-connecting-ip") return "1.1.1.1";
          if (lower === "x-forwarded-for") return "9.9.9.9, 198.51.100.42";
          return undefined;
        },
      },
    });
    assert.equal(ip, "198.51.100.42");

    process.env.TRUST_CLOUDFLARE_HEADERS = "true";
    const cfIp = getClientIp({
      req: {
        header: (name: string) => {
          const lower = name.toLowerCase();
          if (lower === "cf-connecting-ip") return "203.0.113.77";
          if (lower === "x-forwarded-for") return "9.9.9.9, 198.51.100.42";
          return undefined;
        },
      },
    });
    assert.equal(cfIp, "203.0.113.77");
  });

  test("demo linkCodes are isolated and cannot evict live workspace link codes", () => {
    const liveEntry = accountStore.issueLinkCode("google:live-user-1");
    for (let i = 0; i < 120; i += 1) {
      const hex = i.toString(16).padStart(12, "0");
      accountStore.issueLinkCode(`tenant-demo-${hex}`);
    }
    assert.equal(accountStore.consumeLinkCode(liveEntry.code), "google:live-user-1");
  });

  test("rate-limits POST /api/connections/ai after 10 attempts", async () => {
    const sandbox = createEphemeralDemoWorkspaceId();
    for (let i = 0; i < 10; i += 1) {
      const res = await devApp.fetch(
        new Request("http://127.0.0.1:8080/api/connections/ai", {
          method: "POST",
          headers: {
            ...demoHeaders(sandbox, "manager"),
            "content-type": "application/json",
            "x-forwarded-for": "203.0.113.99",
          },
          body: JSON.stringify({
            provider: "gemini",
            apiKey: "AIzaSyFakeKeyForRateLimitTest0000",
            skipVerify: true,
          }),
        }),
      );
      assert.equal(res.status, 200);
    }

    const limited = await devApp.fetch(
      new Request("http://127.0.0.1:8080/api/connections/ai", {
        method: "POST",
        headers: {
          ...demoHeaders(sandbox, "manager"),
          "content-type": "application/json",
          "x-forwarded-for": "203.0.113.99",
        },
        body: JSON.stringify({
          provider: "gemini",
          apiKey: "AIzaSyFakeKeyForRateLimitTest0000",
          skipVerify: true,
        }),
      }),
    );
    assert.equal(limited.status, 429);
    const body = (await limited.json()) as { error?: { code?: string }; code?: string };
    assert.equal(body.error?.code ?? body.code, "RATE_LIMITED");
  });
});

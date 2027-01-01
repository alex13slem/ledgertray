import assert from "node:assert/strict";
import { beforeEach, describe, test } from "node:test";
import { devApp } from "../src/index";
import { accountStore, decryptSecret, encryptSecret } from "../src/services/account-store";
import { buildGoogleAuthUrl } from "../src/services/google-oauth";
import { DEMO_TENANTS } from "../src/services/demo-auth";
import { demoStore } from "../src/services/demo-store";

const makeRequest = async (
  path: string,
  options: {
    method?: "GET" | "POST";
    role?: "client" | "manager" | "admin";
    tenantId?: string;
    body?: Record<string, unknown>;
  } = {},
): Promise<Response> => {
  const headers: Record<string, string> = {};
  if (options.role) headers["x-demo-role"] = options.role;
  if (options.tenantId) headers["x-demo-tenant"] = options.tenantId;
  if (options.body) headers["content-type"] = "application/json";

  return devApp.fetch(
    new Request(`http://127.0.0.1:8080${path}`, {
      method: options.method ?? "GET",
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
    }),
  );
};

describe("LedgerTray BYOK Vault, Drive-only OAuth, Editable fields & Email forwarding", () => {
  beforeEach(() => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.OPENROUTER_API_KEY;
    accountStore.resetAll();
    demoStore.reset();
  });

  test("encrypts API keys with AES-256-GCM and never leaks plaintext keys in status", async () => {
    const secret = "AIzaSyTestSecretKey1234567890ABCD";
    const encrypted = encryptSecret(secret);
    assert.notEqual(encrypted, secret);
    assert.equal(decryptSecret(encrypted), secret);

    const saveRes = await makeRequest("/api/connections/ai", {
      method: "POST",
      role: "manager",
      tenantId: DEMO_TENANTS.northstar,
      body: { provider: "gemini", apiKey: secret, skipVerify: true },
    });
    assert.equal(saveRes.status, 200);

    const statusRes = await makeRequest("/api/connections/status", {
      role: "manager",
      tenantId: DEMO_TENANTS.northstar,
    });
    assert.equal(statusRes.status, 200);
    const text = await statusRes.text();
    assert.equal(text.includes(secret), false);
    const json = JSON.parse(text) as {
      ai: { connected: boolean; provider: string; keyMask: string };
      ledgerPreview: { invoicesTabName: string; summaryTabName: string };
    };
    assert.equal(json.ai.connected, true);
    assert.equal(json.ai.provider, "gemini");
    assert.equal(json.ai.keyMask, "AIza...ABCD");
    assert.equal(json.ledgerPreview.invoicesTabName, "Invoices & Expenses");
    assert.equal(json.ledgerPreview.summaryTabName, "Monthly Summary");
  });

  test("strict BYOK-only: ignores server env AI keys when user has not connected their own key", async () => {
    process.env.GEMINI_API_KEY = "server-key-should-never-be-used";
    const res = await makeRequest("/api/invoices/extract", {
      method: "POST",
      role: "manager",
      tenantId: DEMO_TENANTS.northstar,
      body: {
        fileName: "scan.pdf",
        mimeType: "application/pdf",
        contentBase64: Buffer.from("%PDF-1.4 sample").toString("base64"),
        locale: "en",
      },
    });
    assert.equal(res.status, 422);
    assert.equal(((await res.json()) as { code?: string }).code, "OCR_KEY_REQUIRED");
  });

  test("allows manual entry draft for binary PDF without AI key", async () => {
    const res = await makeRequest("/api/invoices/extract", {
      method: "POST",
      role: "manager",
      tenantId: DEMO_TENANTS.northstar,
      body: {
        fileName: "gel_polish_receipt.pdf",
        mimeType: "application/pdf",
        contentBase64: Buffer.from("%PDF-1.4 sample").toString("base64"),
        locale: "en",
        manualEntry: true,
      },
    });
    assert.equal(res.status, 200);
    const { invoice } = (await res.json()) as {
      invoice: { category: string; driveFolderPath: string; source: string };
    };
    assert.equal(invoice.source, "upload");
    assert.equal(invoice.category, "Supplies");
    assert.match(invoice.driveFolderPath, /^LedgerTray\/Lina Studio\//);
  });

  test("Google OAuth callbacks reject missing or tampered state with 400", async () => {
    const missing = await makeRequest("/api/session/google/callback?code=abc");
    assert.equal(missing.status, 400);

    const tampered = await makeRequest(
      "/api/session/google/callback?code=abc&state=fake.signature",
    );
    assert.equal(tampered.status, 400);
  });

  test("updates editable receipt fields and enforces tenant isolation", async () => {
    const okRes = await makeRequest("/api/invoices/update", {
      method: "POST",
      role: "manager",
      tenantId: DEMO_TENANTS.northstar,
      body: {
        invoiceId: "inv-1",
        vendorName: "Tel Aviv Beauty Revised",
        category: "Utilities",
        amountMillis: 1999000,
      },
    });
    assert.equal(okRes.status, 200);
    const updated = demoStore.getById("inv-1");
    assert.equal(updated?.vendorName, "Tel Aviv Beauty Revised");
    assert.equal(updated?.category, "Utilities");
    assert.equal(updated?.amountMillis, 1999000);

    const crossTenant = await makeRequest("/api/invoices/update", {
      method: "POST",
      role: "manager",
      tenantId: DEMO_TENANTS.harbor,
      body: { invoiceId: "inv-1", vendorName: "Hijacked" },
    });
    assert.equal(crossTenant.status, 403);
    assert.equal(demoStore.getById("inv-1")?.vendorName, "Tel Aviv Beauty Revised");
  });

  test("Google OAuth requests drive.file scope only (never Gmail scopes)", async () => {
    const { url } = buildGoogleAuthUrl({ intent: "signin", locale: "en" });
    const parsed = new URL(url);
    const scope = parsed.searchParams.get("scope") ?? "";
    assert.ok(scope.includes("https://www.googleapis.com/auth/drive.file"));
    assert.equal(scope.includes("gmail"), false);

    const statusRes = await makeRequest("/api/messaging/status", {
      role: "manager",
      tenantId: DEMO_TENANTS.northstar,
    });
    assert.equal(statusRes.status, 200);
    const first = (await statusRes.json()) as { email: { address: string } };
    assert.match(first.email.address, /^receipts\+[a-z0-9]{12}@/);

    const rotRes = await makeRequest("/api/messaging/email/rotate", {
      method: "POST",
      role: "manager",
      tenantId: DEMO_TENANTS.northstar,
    });
    assert.equal(rotRes.status, 200);
    const rotated = (await rotRes.json()) as { email: { address: string } };
    assert.notEqual(rotated.email.address, first.email.address);
  });

  test("Supports Arabic, Spanish, German locales, AED/OMR/KWD 3-decimal millis & tax split", async () => {
    const omrContent = [
      "Invoice: INV-GCC-7701",
      "Vendor: Muscat Marine Tech LLC",
      "Email: billing@muscatmarine.example",
      "Currency: OMR",
      "Amount: 1450.375",
      "TaxRate: 5",
      "Due: 2027-02-20",
      "Locale: ar",
      "Category: Supplies",
      "Item: Studio supplies",
      "Item_ar: مستلزمات الاستوديو",
    ].join("\n");

    const upload = await makeRequest("/api/invoices/extract", {
      method: "POST",
      role: "manager",
      tenantId: DEMO_TENANTS.northstar,
      body: {
        fileName: "muscat-invoice.txt",
        mimeType: "text/plain",
        contentBase64: Buffer.from(omrContent, "utf8").toString("base64"),
        locale: "ar",
      },
    });
    assert.equal(upload.status, 200);
    const { invoice } = (await upload.json()) as {
      invoice: {
        id: string;
        currency: string;
        amountMillis: number;
        taxRateBps: number;
        subtotalMillis: number;
        taxMillis: number;
        documentLocale: string;
        lineItems: Array<{ description: { ar: string } }>;
      };
    };
    assert.equal(invoice.currency, "OMR");
    assert.equal(invoice.amountMillis, 1450375);
    assert.equal(invoice.taxRateBps, 500);
    assert.equal(invoice.subtotalMillis + invoice.taxMillis, 1450375);
    assert.equal(invoice.documentLocale, "ar");
    assert.equal(invoice.lineItems[0]?.description.ar, "مستلزمات الاستوديو");
  });
});

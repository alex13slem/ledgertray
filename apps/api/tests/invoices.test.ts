import assert from "node:assert/strict";
import { beforeEach, describe, test } from "node:test";
import { devApp } from "../src/index";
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

const sampleInvoiceBase64 = (invoiceNumber: string, vendor = "Test Studio Supply") =>
  Buffer.from(
    [
      `Invoice: ${invoiceNumber}`,
      `Vendor: ${vendor}`,
      "Email: billing@teststudio.example",
      "Currency: ILS",
      "Amount: 3250.00",
      "TaxRate: 18",
      "Due: 2027-02-01",
      "Locale: he",
      "Item: Studio supplies",
    ].join("\n"),
    "utf8",
  ).toString("base64");

describe("LedgerTray API critical invariants", () => {
  beforeEach(() => {
    demoStore.reset();
  });

  test("rejects unauthenticated requests without session cookie or demo headers", async () => {
    const res = await makeRequest("/api/invoices");
    assert.equal(res.status, 401);
  });

  test("blocks client role from approving or returning receipts", async () => {
    const res = await makeRequest("/api/invoices/decide", {
      method: "POST",
      role: "client",
      tenantId: DEMO_TENANTS.northstar,
      body: { invoiceId: "inv-1", decision: "approved" },
    });
    assert.equal(res.status, 403);
    assert.equal(demoStore.getById("inv-1")?.status, "in_review");
  });

  test("blocks cross-tenant decision attempts and logs denied audit event", async () => {
    const res = await makeRequest("/api/invoices/decide", {
      method: "POST",
      role: "manager",
      tenantId: DEMO_TENANTS.harbor,
      body: { invoiceId: "inv-1", decision: "approved" },
    });
    assert.equal(res.status, 403);
    const inv = demoStore.getById("inv-1");
    assert.equal(inv?.status, "in_review");
    assert.equal(inv?.audit[0]?.outcome, "denied");
    assert.equal(inv?.audit[0]?.httpStatus, 403);
  });

  test("extracts new receipt with tax split and rejects duplicate invoice number with 409", async () => {
    const payload = {
      fileName: "studio-feb.txt",
      mimeType: "text/plain",
      contentBase64: sampleInvoiceBase64("INV-2027-2201"),
      locale: "he",
    };
    const first = await makeRequest("/api/invoices/extract", {
      method: "POST",
      role: "client",
      tenantId: DEMO_TENANTS.northstar,
      body: payload,
    });
    assert.equal(first.status, 200);
    const firstJson = (await first.json()) as {
      invoice: {
        invoiceNumber: string;
        currency: string;
        amountMillis: number;
        subtotalMillis: number;
        taxMillis: number;
        taxRateBps: number;
      };
    };
    assert.equal(firstJson.invoice.invoiceNumber, "INV-2027-2201");
    assert.equal(firstJson.invoice.currency, "ILS");
    assert.equal(firstJson.invoice.amountMillis, 3250000);
    assert.equal(firstJson.invoice.taxRateBps, 1800);
    assert.equal(
      firstJson.invoice.subtotalMillis + firstJson.invoice.taxMillis,
      firstJson.invoice.amountMillis,
    );

    const second = await makeRequest("/api/invoices/extract", {
      method: "POST",
      role: "client",
      tenantId: DEMO_TENANTS.northstar,
      body: payload,
    });
    assert.equal(second.status, 409);
  });

  test("rejects duplicates across leading # drift and matching supplierTaxId on extract and update", async () => {
    const first = await makeRequest("/api/invoices/extract", {
      method: "POST",
      role: "manager",
      tenantId: DEMO_TENANTS.northstar,
      body: {
        fileName: "de-first.txt",
        mimeType: "text/plain",
        contentBase64: Buffer.from(
          [
            "Invoice: #INV-2027-8801",
            "Vendor: Lichtblick Photo Studio GmbH",
            "TaxID: DE298441203",
            "Currency: EUR",
            "Amount: 595.00",
            "TaxRate: 19",
          ].join("\n"),
          "utf8",
        ).toString("base64"),
        locale: "de",
      },
    });
    assert.equal(first.status, 200);

    // Same supplierTaxId (with spaces) + drifted vendor name + stripped '#' -> 409
    const dupExtract = await makeRequest("/api/invoices/extract", {
      method: "POST",
      role: "manager",
      tenantId: DEMO_TENANTS.northstar,
      body: {
        fileName: "de-dup.txt",
        mimeType: "text/plain",
        contentBase64: Buffer.from(
          [
            "Invoice: INV-2027-8801",
            "Vendor: Lichtblick Photo Studio",
            "TaxID: DE 298 441 203",
            "Currency: EUR",
            "Amount: 595.00",
            "TaxRate: 19",
          ].join("\n"),
          "utf8",
        ).toString("base64"),
        locale: "de",
      },
    });
    assert.equal(dupExtract.status, 409);
    assert.equal(((await dupExtract.json()) as { code?: string }).code, "DUPLICATE_INVOICE");

    // Updating another invoice's supplierTaxId + invoiceNumber to collide -> 409
    const collideUpdate = await makeRequest("/api/invoices/update", {
      method: "POST",
      role: "manager",
      tenantId: DEMO_TENANTS.northstar,
      body: {
        invoiceId: "inv-1",
        invoiceNumber: "INV-2027-8801",
        supplierTaxId: "DE-298-441-203",
      },
    });
    assert.equal(collideUpdate.status, 409);
    assert.equal(((await collideUpdate.json()) as { code?: string }).code, "DUPLICATE_INVOICE");
  });

  test("rolls back created receipt when ledger step fails", async () => {
    const before = demoStore.listByTenant(DEMO_TENANTS.northstar).length;
    const res = await makeRequest("/api/invoices/extract", {
      method: "POST",
      role: "manager",
      tenantId: DEMO_TENANTS.northstar,
      body: {
        fileName: "rollback-test.txt",
        mimeType: "text/plain",
        contentBase64: sampleInvoiceBase64("INV-2027-9999"),
        locale: "en",
        simulateLedgerFailure: true,
      },
    });
    assert.equal(res.status, 503);
    assert.equal(demoStore.listByTenant(DEMO_TENANTS.northstar).length, before);
    assert.equal(
      demoStore.findByNumber(DEMO_TENANTS.northstar, "INV-2027-9999"),
      undefined,
    );
  });

  test("runs end-to-end client upload then manager approval with localized RTL notice", async () => {
    const uploadRes = await makeRequest("/api/invoices/extract", {
      method: "POST",
      role: "client",
      tenantId: DEMO_TENANTS.northstar,
      body: {
        fileName: "e2e-receipt.txt",
        mimeType: "text/plain",
        contentBase64: sampleInvoiceBase64("INV-2027-3001", "Galil Supplies"),
        locale: "he",
      },
    });
    assert.equal(uploadRes.status, 200);
    const { invoice } = (await uploadRes.json()) as { invoice: { id: string } };

    const decideRes = await makeRequest("/api/invoices/decide", {
      method: "POST",
      role: "manager",
      tenantId: DEMO_TENANTS.northstar,
      body: {
        invoiceId: invoice.id,
        decision: "approved",
        notes: "Verified against receipt",
      },
    });
    assert.equal(decideRes.status, 200);
    const decided = (await decideRes.json()) as {
      invoice: { status: string; notes: string; audit: Array<{ outcome: string }> };
    };
    assert.equal(decided.invoice.status, "approved");
    assert.equal(decided.invoice.notes, "Verified against receipt");
    assert.equal(decided.invoice.audit.length, 2);
  });

  test("dispatches async workflow via Corge tasks.inMemory with ?wait=false", async () => {
    const res = await makeRequest("/api/invoices/extract?wait=false", {
      method: "POST",
      role: "client",
      tenantId: DEMO_TENANTS.northstar,
      body: {
        fileName: "async-in-memory.txt",
        mimeType: "text/plain",
        contentBase64: sampleInvoiceBase64("INV-2027-4401", "Async Vendor"),
        locale: "en",
      },
    });
    assert.equal(res.status, 202);
    assert.equal(res.headers.get("preference-applied"), "respond-async");
    const json = (await res.json()) as { taskId: string; status: string; pollUrl: string };
    assert.match(json.taskId, /^mem_/);
    assert.equal(json.status, "running");
    assert.equal(json.pollUrl, `/api/tasks/${json.taskId}`);

    const deadline = Date.now() + 2000;
    while (
      !demoStore.findByNumber(DEMO_TENANTS.northstar, "INV-2027-4401") &&
      Date.now() < deadline
    ) {
      await new Promise((r) => setImmediate(r));
    }
    assert.ok(demoStore.findByNumber(DEMO_TENANTS.northstar, "INV-2027-4401"));
  });
});

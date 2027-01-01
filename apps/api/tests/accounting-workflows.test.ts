import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { corge } from "@corgelabs/corge";
import {
  buildMonthlySummaryFormula,
  hasDuplicateIdentityChanged,
  hasDuplicateInvoiceForVendor,
  hasProAccess,
  neutralizeSpreadsheetFormula,
  validateSignedTaxSplit,
} from "@ledgertray/shared";
import { buildEntitlements } from "../src/config/billing";
import { accountStore } from "../src/services/account-store";
import {
  buildAccountantCsv,
  buildAccountantSummary,
  resolveSubtotalMillis,
} from "../src/services/accountant-export";
import { demoStore, type StoredInvoice } from "../src/services/demo-store";
import { buildMonthlySummarySheetRows } from "../src/services/google-sheets";
import { computeTaxFromTotalMillis } from "../src/services/money";
import { extractInvoiceWithProvider } from "../src/services/ocr-provider";

const makeInvoice = (overrides: Partial<StoredInvoice>): StoredInvoice => ({
  id: "inv-test-1",
  tenantId: "tenant-northstar",
  tenantName: "Lina Studio",
  invoiceNumber: "1001",
  vendorName: "Vendor A",
  vendorEmail: "",
  documentLocale: "en",
  currency: "EUR",
  subtotalMillis: 100000,
  taxRateBps: 1900,
  taxMillis: 19000,
  amountMillis: 119000,
  invoiceDate: "2026-12-10",
  dueDate: "2026-12-10",
  ocrConfidence: 1,
  status: "approved",
  category: "Supplies",
  source: "upload",
  lineItems: [],
  workflow: [],
  audit: [],
  ...overrides,
});

describe("Accounting, PDF/CSV export, Sheets summary & duplicate invariants", () => {
  test("computeTaxFromTotalMillis preserves negative sign for credit notes", () => {
    const pos = computeTaxFromTotalMillis(118000, 1800, "ILS");
    const neg = computeTaxFromTotalMillis(-118000, 1800, "ILS");
    assert.equal(pos.subtotalMillis + pos.taxMillis, 118000);
    assert.equal(neg.subtotalMillis, -pos.subtotalMillis);
    assert.equal(neg.taxMillis, -pos.taxMillis);
    assert.equal(neg.subtotalMillis + neg.taxMillis, -118000);
  });

  test("resolveSubtotalMillis keeps Net + VAT === Total for normal & credit-note rows", () => {
    const inv = makeInvoice({
      subtotalMillis: undefined as unknown as number,
      taxMillis: 19000,
      amountMillis: 119000,
    });
    assert.equal(resolveSubtotalMillis(inv), 100000);

    const credit = makeInvoice({
      subtotalMillis: undefined as unknown as number,
      taxMillis: -18000,
      amountMillis: -118000,
    });
    assert.equal(resolveSubtotalMillis(credit), -100000);
  });

  test("buildMonthlySummarySheetRows groups by month & currency and filters Approved only", () => {
    const rows = buildMonthlySummarySheetRows();
    assert.equal(rows.length, 2);
    assert.deepEqual(rows[0], [
      "Month",
      "Currency",
      "Approved Count",
      "Net Approved",
      "Tax Approved",
      "Total Approved",
    ]);
    assert.match(rows[1]![0]!, /QUERY\(ARRAYFORMULA\(/);
    assert.match(rows[1]![0]!, /SELECT Col1, Col2, COUNT\(Col3\), SUM\(Col4\), SUM\(Col5\), SUM\(Col6\)/);
    assert.match(rows[1]![0]!, /WHERE Col7 = 'Approved'/);
    assert.doesNotMatch(rows[1]![0]!, /SELECT LEFT\(C, 7\)/);
  });

  test("accountStore.updateProfile strips undefined keys so Firestore never rejects cleared fields", () => {
    const wsId = `test-profile-${Date.now()}`;
    const saved = accountStore.updateProfile(wsId, {
      businessTaxId: "DE123456789",
    });
    assert.equal(saved.businessTaxId, "DE123456789");

    const cleared = accountStore.updateProfile(wsId, {
      businessTaxId: undefined,
    });
    assert.equal("businessTaxId" in cleared, false);
    assert.equal(cleared.businessTaxId, undefined);
  });

  test("extractInvoiceWithProvider with manualEntry=true skips AI/text parsing even with attached file", async () => {
    const draft = await extractInvoiceWithProvider(corge, {
      fileName: "coffee_receipt.jpg",
      mimeType: "image/jpeg",
      contentBase64: Buffer.from("fake-image-bytes").toString("base64"),
      locale: "en",
      manualEntry: true,
    });
    assert.match(draft.invoiceNumber, /^REC-MAN-/);
    assert.equal(draft.ocrConfidence, 0);
    assert.equal(draft.amountMillis, 0);
  });

  test("validateSignedTaxSplit enforces sign consistency and currency-scaled rounding tolerance", () => {
    // 2-decimal EUR allows up to 10 millis rounding difference
    assert.equal(validateSignedTaxSplit(119000, 100000, 19000, "EUR"), true);
    assert.equal(validateSignedTaxSplit(119000, 100000, 19010, "EUR"), true);
    assert.equal(validateSignedTaxSplit(119000, 100000, 19011, "EUR"), false);

    // 3-decimal OMR allows only 1 milli tolerance
    assert.equal(validateSignedTaxSplit(10500, 10000, 500, "OMR"), true);
    assert.equal(validateSignedTaxSplit(10500, 10000, 501, "OMR"), true);
    assert.equal(validateSignedTaxSplit(10500, 10000, 505, "OMR"), false);

    // Credit notes (negative) must have matching signs
    assert.equal(validateSignedTaxSplit(-119000, -100000, -19000, "EUR"), true);
    assert.equal(validateSignedTaxSplit(-119000, -138000, 19000, "EUR"), false);
  });

  test("buildAccountantCsv includes Business Tax ID, Category summary & legal disclaimer", () => {
    const invs = [
      makeInvoice({ id: "inv-a", currency: "EUR", category: "Software & Cloud", amountMillis: 119000, subtotalMillis: 100000, taxMillis: 19000 }),
      makeInvoice({ id: "inv-b", currency: "ILS", category: "Supplies", amountMillis: 118000, subtotalMillis: 100000, taxMillis: 18000, taxRateBps: 1800 }),
    ];
    const summary = buildAccountantSummary(invs);
    const csv = buildAccountantCsv(invs, summary, {
      businessName: "Studio Test",
      businessTaxId: "DE123456789",
      fromDate: "2026-12-01",
      toDate: "2026-12-31",
      status: "approved",
      countryName: "Germany",
      taxLabel: "MwSt",
      vatRegistered: true,
    });
    assert.ok(csv.includes("Business Tax ID,DE123456789"));
    assert.ok(csv.includes("MwSt %"));
    assert.ok(csv.includes("MwSt Amount"));
    assert.ok(csv.includes("MwSt Summary by Currency & Rate"));
    assert.ok(csv.includes("Summary by Category & Currency"));
    assert.ok(csv.includes("Software & Cloud"));
    assert.ok(csv.includes("Informational bookkeeping summary only"));
  });

  test("buildAccountantSummary & CSV hide VAT columns and collapse gross total when vatRegistered=false", () => {
    const invs = [
      makeInvoice({
        id: "inv-legacy-vat",
        currency: "EUR",
        category: "Software & Cloud",
        amountMillis: 149000,
        subtotalMillis: 125210,
        taxMillis: 23790,
        taxRateBps: 1900,
      }),
    ];
    const summary = buildAccountantSummary(invs, { vatRegistered: false });
    assert.deepEqual(summary.byTaxRate, []);
    assert.equal(summary.byCurrency[0]?.subtotalMillis, 149000);
    assert.equal(summary.byCurrency[0]?.taxMillis, 0);
    assert.equal(summary.byCurrency[0]?.totalMillis, 149000);

    const ilCsv = buildAccountantCsv(invs, summary, {
      businessName: "Osek Studio",
      fromDate: "2026-12-01",
      toDate: "2026-12-31",
      status: "approved",
      countryName: "Israel",
      taxLabel: "VAT (מע״מ)",
      vatRegistered: false,
      nonVatNote: "Osek Patur / exempt",
    });
    assert.ok(ilCsv.includes("Tax Profile,Israel - Osek Patur / exempt"));
    assert.ok(!ilCsv.includes("Summary by Currency & Rate"));
    assert.ok(!ilCsv.includes("VAT (מע״מ) %"));
    assert.ok(!ilCsv.includes("VAT (מע״מ) Amount"));

    const usCsv = buildAccountantCsv(invs, summary, {
      businessName: "US Sole Prop",
      fromDate: "2026-12-01",
      toDate: "2026-12-31",
      status: "approved",
      countryName: "United States",
      taxLabel: "Sales Tax",
      vatRegistered: false,
    });
    assert.ok(usCsv.includes("Tax Profile,United States - Non-VAT / exempt"));
    assert.ok(!usCsv.includes("Sales Tax %"));
    assert.ok(!usCsv.includes("Sales Tax Amount"));
  });

  test("hasDuplicateInvoiceForVendor scopes duplicates by normalized vendor or supplierTaxId + invoice number", () => {
    const existing = [
      makeInvoice({
        id: "inv-1",
        vendorName: "Acme Supplies",
        invoiceNumber: "1001",
        supplierTaxId: "N/A",
      }),
      makeInvoice({
        id: "inv-2",
        vendorName: "גליל ציוד בע״מ",
        invoiceNumber: "#US-2026-1002",
        supplierTaxId: "516204918",
      }),
      makeInvoice({
        id: "inv-3",
        vendorName: "Lichtblick Photo Studio GmbH",
        invoiceNumber: "RE-2026-884",
        supplierTaxId: "DE298441203",
      }),
    ];
    // Different vendor with same invoice number -> ALLOWED
    assert.equal(hasDuplicateInvoiceForVendor(existing, "Beta Bakery", "1001"), false);
    // Same vendor (case/whitespace insensitive) + same number -> BLOCKED
    assert.equal(hasDuplicateInvoiceForVendor(existing, "  acme  supplies ", "1001"), true);
    // Leading # and № prefixes normalize to identical invoice number
    assert.equal(hasDuplicateInvoiceForVendor(existing, "Acme Supplies", "№ 1001"), true);
    assert.equal(hasDuplicateInvoiceForVendor(existing, "גליל ציוד בע\"מ", "US-2026-1002"), true);
    // Hebrew geresh vs ASCII apostrophe
    const gereshList = [makeInvoice({ id: "inv-g", vendorName: "ג׳ק קפה", invoiceNumber: "77" })];
    assert.equal(hasDuplicateInvoiceForVendor(gereshList, "ג'ק קפה", "#77"), true);
    // Same supplierTaxId with punctuation/spacing drift catches drifted vendor name
    assert.equal(
      hasDuplicateInvoiceForVendor(existing, "Lichtblick Photo Studio", "RE-2026-884", undefined, "DE 298 441 203"),
      true,
    );
    // Placeholder or short tax ID never causes false duplicate across distinct vendors
    assert.equal(
      hasDuplicateInvoiceForVendor(existing, "Other Vendor", "1001", undefined, "N/A"),
      false,
    );
    assert.equal(
      hasDuplicateInvoiceForVendor(
        [makeInvoice({ id: "inv-s", vendorName: "Short Tax", invoiceNumber: "55", supplierTaxId: "123" })],
        "Another Vendor",
        "55",
        undefined,
        "123",
      ),
      false,
    );
    // Self-edit -> ALLOWED
    assert.equal(hasDuplicateInvoiceForVendor(existing, "Acme Supplies", "1001", "inv-1"), false);
    // Empty normalized invoice number -> never matches
    assert.equal(hasDuplicateInvoiceForVendor(existing, "Acme Supplies", "###"), false);
    // Mixed prefix & Unicode en-dash normalization
    assert.equal(hasDuplicateInvoiceForVendor(existing, "Acme Supplies", "# № 1001"), true);
    assert.equal(
      hasDuplicateInvoiceForVendor(existing, "גליל ציוד בע\"מ", "US\u20132026\u20131002"),
      true,
    );
    assert.equal(
      hasDuplicateInvoiceForVendor(
        existing,
        "Lichtblick Photo Studio",
        "RE-2026-884",
        undefined,
        "DE\u2013298\u2013441\u2013203",
      ),
      true,
    );
  });

  test("hasDuplicateIdentityChanged, buildMonthlySummaryFormula, and neutralizeSpreadsheetFormula invariants", () => {
    const base = {
      vendorName: "Lichtblick Photo Studio GmbH",
      invoiceNumber: "#RE-2026-884",
      supplierTaxId: "DE298441203",
    };
    assert.equal(
      hasDuplicateIdentityChanged(base, {
        invoiceNumber: "RE-2026-884",
        supplierTaxId: "DE 298 441 203",
      }),
      false,
    );
    assert.equal(
      hasDuplicateIdentityChanged(base, { supplierTaxId: "" }),
      true,
    );
    assert.equal(
      hasDuplicateIdentityChanged(base, { invoiceNumber: "RE-2026-885" }),
      true,
    );

    const enFormula = buildMonthlySummaryFormula();
    assert.match(enFormula, /'Invoices & Expenses'!C2:C/);
    assert.match(enFormula, /WHERE Col7 = 'Approved'/);
    const deFormula = buildMonthlySummaryFormula({
      invoicesTab: "Belege & Ausgaben",
      approvedStatus: "Genehmigt",
      emptyLabel: "Noch keine genehmigten Belege",
      argSep: ";",
      colSep: "\\",
    });
    assert.match(deFormula, /'Belege & Ausgaben'!C2:C\); TEXT\(/);
    assert.match(deFormula, / \\ 'Belege & Ausgaben'!H2:H/);
    assert.match(deFormula, /WHERE Col7 = 'Genehmigt'/);

    assert.equal(neutralizeSpreadsheetFormula("=1+1"), "'=1+1");
    assert.equal(neutralizeSpreadsheetFormula(" @evil"), "' @evil");
    assert.equal(neutralizeSpreadsheetFormula("Normal Vendor"), "Normal Vendor");
  });

  test("demoStore supports remove and update for reopen/delete lifecycle", () => {
    demoStore.reset();
    const created = makeInvoice({ id: "inv-del-test", status: "in_review", invoiceNumber: "DEL-1" });
    demoStore.create(created);
    assert.ok(demoStore.getById("inv-del-test"));
    demoStore.update("inv-del-test", { status: "approved" });
    assert.equal(demoStore.getById("inv-del-test")?.status, "approved");
    demoStore.update("inv-del-test", { status: "in_review" });
    assert.equal(demoStore.getById("inv-del-test")?.status, "in_review");
    demoStore.remove("inv-del-test");
    assert.equal(demoStore.getById("inv-del-test"), undefined);
    demoStore.reset();
  });

  test("Pro Lifetime unlocks all Pro entitlements perpetually without subscription", () => {
    assert.equal(hasProAccess("free", false), false);
    assert.equal(buildEntitlements("free", false).accountantExport, false);
    assert.equal(buildEntitlements("free", false).mcpAccess, false);

    assert.equal(hasProAccess("free", true), true);
    const ent = buildEntitlements("free", true);
    assert.equal(ent.accountantExport, true);
    assert.equal(ent.telegramBot, true);
    assert.equal(ent.whatsappBot, true);
    assert.equal(ent.outboundWebhooks, true);
    assert.equal(ent.mcpAccess, true);
  });
});

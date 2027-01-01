import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { toPaymentCustomerId } from "../src/config/billing";
import {
  parseSheetDateCell,
  parseSheetTimestampCell,
  sheetRowsToInvoices,
} from "../src/services/google-sheets";

const CORGE_ID_RE = /^[A-Za-z0-9_-]{1,128}$/;

describe("Billing customer ID & Google Sheets date parsing", () => {
  test("toPaymentCustomerId normalizes Google workspace IDs for Corge", () => {
    const subId = toPaymentCustomerId("google:104928374650192837465");
    assert.equal(subId, "google_104928374650192837465");
    assert.match(subId, CORGE_ID_RE);

    const emailId = toPaymentCustomerId("google:user.name@example.com");
    assert.equal(emailId, "google_user_name_example_com");
    assert.match(emailId, CORGE_ID_RE);

    const longId = toPaymentCustomerId(`google:${"a".repeat(200)}`);
    assert.equal(longId.length, 128);
    assert.match(longId, CORGE_ID_RE);

    assert.equal(toPaymentCustomerId(""), "workspace");
  });

  test("parseSheetDateCell converts Google Sheets serial numbers to ISO dates", () => {
    assert.equal(parseSheetDateCell(46383), "2026-12-27");
    assert.equal(parseSheetDateCell("46396"), "2027-01-09");
    assert.equal(parseSheetDateCell(46397.5), "2027-01-10");
    assert.equal(parseSheetDateCell("2026-12-29"), "2026-12-29");
    assert.equal(parseSheetDateCell(""), undefined);
    assert.equal(parseSheetDateCell(undefined), undefined);
  });

  test("parseSheetTimestampCell preserves ISO strings and converts serial timestamps", () => {
    assert.equal(parseSheetTimestampCell("2026-12-29T14:00:00.000Z"), "2026-12-29T14:00:00.000Z");
    const ts = parseSheetTimestampCell(46385.5);
    assert.ok(ts?.startsWith("2026-12-29T12:00:00"));
    assert.equal(parseSheetTimestampCell(""), undefined);
  });

  test("sheetRowsToInvoices decodes serial invoice and due dates", () => {
    const invoices = sheetRowsToInvoices(
      [
        [
          "inv-1",
          "TG-2027-4399",
          46383,
          46396,
          "Corner Coffee & Bakery",
          "",
          "Travel & Transport",
          "USD",
          48.5,
          0,
          0,
          48.5,
          "In review",
          "",
          "telegram",
          "",
          46385.5,
          "",
        ],
      ],
      "google:123",
      "LedgerTray",
    );
    assert.equal(invoices.length, 1);
    assert.equal(invoices[0].invoiceDate, "2026-12-27");
    assert.equal(invoices[0].dueDate, "2027-01-09");
    assert.ok(invoices[0].audit[0]?.timestamp?.startsWith("2026-12-29T12:00:00"));
  });
});

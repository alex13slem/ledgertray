import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { generateAccountantPdf } from "../src/features/workbench/pdf/accountant-pdf";
import type { AccountantExportResponse } from "../src/features/workbench/api";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.resolve(__dirname, "..");
const FONTS_DIR = path.join(WEB_ROOT, "public", "fonts");
const OUT_FILE = path.join(WEB_ROOT, "public", "samples", "ledgertray-sample-report.pdf");

const SAMPLE_REPORT: AccountantExportResponse = {
  fileName: "ledgertray-sample-2026-12.csv",
  pdfFileName: "ledgertray-sample-report.pdf",
  csv: "",
  count: 5,
  meta: {
    businessName: "Northstar Design Studio (Sample)",
    businessTaxId: "SAMPLE-516000123",
    fromDate: "2026-12-01",
    toDate: "2026-12-31",
    status: "approved",
    generatedAt: "2026-12-30T00:00:00.000Z",
    countryCode: "IL",
    countryName: "Israel",
    vatRegistered: true,
    taxLabel: "VAT",
    taxIdLabel: "Dealer ID",
  },
  summary: {
    totalCount: 5,
    byStatus: { approved: 5, in_review: 0, returned: 0 },
    byCurrency: [
      { currency: "ILS", count: 1, subtotalMillis: 1_000_000, taxMillis: 180_000, totalMillis: 1_180_000 },
      { currency: "OMR", count: 1, subtotalMillis: 12_000, taxMillis: 600, totalMillis: 12_600 },
      { currency: "AED", count: 1, subtotalMillis: 1_000_000, taxMillis: 50_000, totalMillis: 1_050_000 },
      { currency: "EUR", count: 1, subtotalMillis: 300_000, taxMillis: 57_000, totalMillis: 357_000 },
      { currency: "USD", count: 1, subtotalMillis: 49_000, taxMillis: 0, totalMillis: 49_000 },
    ],
    byTaxRate: [
      { currency: "ILS", taxRateBps: 1800, count: 1, subtotalMillis: 1_000_000, taxMillis: 180_000, totalMillis: 1_180_000 },
      { currency: "OMR", taxRateBps: 500, count: 1, subtotalMillis: 12_000, taxMillis: 600, totalMillis: 12_600 },
      { currency: "AED", taxRateBps: 500, count: 1, subtotalMillis: 1_000_000, taxMillis: 50_000, totalMillis: 1_050_000 },
      { currency: "EUR", taxRateBps: 1900, count: 1, subtotalMillis: 300_000, taxMillis: 57_000, totalMillis: 357_000 },
      { currency: "USD", taxRateBps: 0, count: 1, subtotalMillis: 49_000, taxMillis: 0, totalMillis: 49_000 },
    ],
    byCategory: [
      { currency: "ILS", category: "Supplies", count: 1, subtotalMillis: 1_000_000, taxMillis: 180_000, totalMillis: 1_180_000 },
      { currency: "OMR", category: "Supplies", count: 1, subtotalMillis: 12_000, taxMillis: 600, totalMillis: 12_600 },
      { currency: "AED", category: "Professional Services", count: 1, subtotalMillis: 1_000_000, taxMillis: 50_000, totalMillis: 1_050_000 },
      { currency: "EUR", category: "Rent & Studio", count: 1, subtotalMillis: 300_000, taxMillis: 57_000, totalMillis: 357_000 },
      { currency: "USD", category: "Software & SaaS", count: 1, subtotalMillis: 49_000, taxMillis: 0, totalMillis: 49_000 },
    ],
  },
  rows: [
    {
      id: "sample-1",
      invoiceDate: "2026-12-04",
      invoiceNumber: "REC-IL-2026-104",
      vendorName: "Tel Aviv Print & Color Lab",
      supplierTaxId: "516204918",
      category: "Supplies",
      currency: "ILS",
      subtotalMillis: 1_000_000,
      taxRateBps: 1800,
      taxMillis: 180_000,
      amountMillis: 1_180_000,
      status: "approved",
      source: "email",
      driveFileUrl: "",
      notes: "Sample receipt",
    },
    {
      id: "sample-2",
      invoiceDate: "2026-12-09",
      invoiceNumber: "INV-OM-2026-088",
      vendorName: "Muscat Craft Packaging LLC",
      supplierTaxId: "OM1100492817",
      category: "Supplies",
      currency: "OMR",
      subtotalMillis: 12_000,
      taxRateBps: 500,
      taxMillis: 600,
      amountMillis: 12_600,
      status: "approved",
      source: "upload",
      driveFileUrl: "",
      notes: "3-decimal OMR demo",
    },
    {
      id: "sample-3",
      invoiceDate: "2026-12-12",
      invoiceNumber: "TAX-AE-2026-512",
      vendorName: "Gulf Creative Studio LLC",
      supplierTaxId: "100459821700003",
      category: "Professional Services",
      currency: "AED",
      subtotalMillis: 1_000_000,
      taxRateBps: 500,
      taxMillis: 50_000,
      amountMillis: 1_050_000,
      status: "approved",
      source: "telegram",
      driveFileUrl: "",
      notes: "",
    },
    {
      id: "sample-4",
      invoiceDate: "2026-12-17",
      invoiceNumber: "RE-DE-2026-291",
      vendorName: "Studio Mitte Coworking GmbH",
      supplierTaxId: "DE298441203",
      category: "Rent & Studio",
      currency: "EUR",
      subtotalMillis: 300_000,
      taxRateBps: 1900,
      taxMillis: 57_000,
      amountMillis: 357_000,
      status: "approved",
      source: "email",
      driveFileUrl: "",
      notes: "",
    },
    {
      id: "sample-5",
      invoiceDate: "2026-12-22",
      invoiceNumber: "US-2026-7731",
      vendorName: "Cloud Design Tools Inc.",
      supplierTaxId: "EIN-94-0000000",
      category: "Software & SaaS",
      currency: "USD",
      subtotalMillis: 49_000,
      taxRateBps: 0,
      taxMillis: 0,
      amountMillis: 49_000,
      status: "approved",
      source: "upload",
      driveFileUrl: "",
      notes: "",
    },
  ],
};

async function main() {
  const bytes = await generateAccountantPdf({
    report: SAMPLE_REPORT,
    locale: "en",
    bcp47: "en-US",
    loadFontBytes: async (fileName) => {
      const buf = await readFile(path.join(FONTS_DIR, fileName));
      return new Uint8Array(buf);
    },
    labels: {
      reportSubtitle: "Accountant Summary Report (Sample)",
      taxProfileText: "Tax Profile: Israel - VAT (18%)",
      currencyTotals: "Totals by currency",
      vatByRate: "Tax breakdown by rate",
      categorySummary: "Summary by category",
      itemsHeading: "Included receipts (sample data)",
      currencyCol: "Currency",
      countCol: "Count",
      rateCol: "Rate",
      netCol: "Net",
      vatCol: "Tax / VAT",
      totalCol: "Total",
      dateCol: "Date",
      numberCol: "Invoice #",
      vendorCol: "Vendor",
      categoryCol: "Category",
      businessTaxIdLabel: "Tax ID",
      statusFilterLabel: "Approved",
      receiptsCount: "5 sample receipts",
      disclaimerText:
        "Sample bookkeeping report generated by LedgerTray using fictitious data. Informational summary only — verify original supplier documents before tax filing.",
      driveLinkLabel: "View file",
      generatedLabel: "Generated",
      pageLabel: (current, total) => `Page ${current} of ${total}`,
      formatCategory: (cat) => cat,
      formatStatus: (st) => (st === "approved" ? "Approved" : st),
    },
  });

  await mkdir(path.dirname(OUT_FILE), { recursive: true });
  await writeFile(OUT_FILE, bytes);
  console.log(`Wrote ${OUT_FILE} (${Math.round(bytes.byteLength / 1024)} KB)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

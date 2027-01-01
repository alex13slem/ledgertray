import fontkit from "@pdf-lib/fontkit";
import { PDFDocument } from "pdf-lib";
import { isRtlLocale, type AppLocale } from "@/i18n/routing";
import type { AccountantExportResponse } from "../api";
import { formatMoney, formatTaxRateBps } from "../demo-data";
import { createLtrFontkit, loadPdfFonts } from "./font-loader";
import {
  addUriLinkAnnotation,
  COLOR_INK,
  COLOR_MUTED,
  COLOR_NAVY,
  COLOR_ZEBRA,
  CONTENT_WIDTH,
  isSafeDriveUrl,
  MARGIN_X,
  PAGE_WIDTH,
  PdfReportCanvas,
  type TableColumn,
} from "./pdf-layout";
import { prepareVisualText, wrapLogicalText } from "./text-shaping";

export interface AccountantPdfLabels {
  reportSubtitle: string;
  taxProfileText: string;
  currencyTotals: string;
  vatByRate: string;
  categorySummary: string;
  itemsHeading: string;
  currencyCol: string;
  countCol: string;
  rateCol: string;
  netCol: string;
  vatCol: string;
  totalCol: string;
  dateCol: string;
  numberCol: string;
  vendorCol: string;
  categoryCol: string;
  businessTaxIdLabel: string;
  statusFilterLabel: string;
  receiptsCount: string;
  nonApprovedWarning?: string;
  disclaimerText: string;
  driveLinkLabel: string;
  generatedLabel: string;
  pageLabel: (current: number, total: number) => string;
  formatCategory: (cat: string) => string;
  formatStatus: (status: string) => string;
}

export interface GenerateAccountantPdfOptions {
  report: AccountantExportResponse;
  locale: AppLocale;
  bcp47: string;
  labels: AccountantPdfLabels;
  loadFontBytes?: (fileName: string) => Promise<Uint8Array>;
}

const formatUtcStamp = (iso: string): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 16);
  return `${date.toISOString().slice(0, 16).replace("T", " ")} UTC`;
};

export async function generateAccountantPdf({
  report,
  locale,
  bcp47,
  labels,
  loadFontBytes,
}: GenerateAccountantPdfOptions): Promise<Uint8Array> {
  const rtl = isRtlLocale(locale);
  const baseDir: "ltr" | "rtl" = rtl ? "rtl" : "ltr";
  const { meta } = report;
  const periodText = `${meta.fromDate} - ${meta.toDate}`;

  const pdfDoc = await PDFDocument.create();
  pdfDoc.registerFontkit(createLtrFontkit(fontkit));
  pdfDoc.setTitle(`LedgerTray - ${meta.businessName} (${periodText})`);
  pdfDoc.setAuthor("LedgerTray");
  pdfDoc.setCreator("LedgerTray");

  const taxProfileText = labels.taxProfileText;

  const allTexts: string[] = [
    meta.businessName,
    meta.businessTaxId ?? "",
    taxProfileText,
    meta.taxLabel,
    labels.reportSubtitle,
    labels.currencyTotals,
    labels.vatByRate,
    labels.categorySummary,
    labels.itemsHeading,
    labels.currencyCol,
    labels.countCol,
    labels.rateCol,
    labels.netCol,
    labels.vatCol,
    labels.totalCol,
    labels.dateCol,
    labels.numberCol,
    labels.vendorCol,
    labels.categoryCol,
    labels.businessTaxIdLabel,
    labels.statusFilterLabel,
    labels.receiptsCount,
    labels.nonApprovedWarning ?? "",
    labels.disclaimerText,
    labels.driveLinkLabel,
    labels.generatedLabel,
    labels.pageLabel(1, 1),
    ...report.rows.flatMap((r) => [
      r.vendorName,
      labels.formatCategory(r.category),
      labels.formatStatus(r.status),
      r.supplierTaxId,
      r.invoiceNumber,
      r.currency,
    ]),
  ];

  const fonts = await loadPdfFonts({ pdfDoc, locale, allTexts, loadFontBytes });
  const canvas = new PdfReportCanvas({
    pdfDoc,
    fonts,
    rtl,
    businessName: meta.businessName,
    periodText,
  });

  // --- Page 1 Header ---
  canvas.page.drawRectangle({
    x: MARGIN_X,
    y: canvas.y - 2.5,
    width: CONTENT_WIDTH,
    height: 2.5,
    color: COLOR_NAVY,
  });
  canvas.y -= 18;

  const brandBlockWidth = 170;
  const titleWidth = CONTENT_WIDTH - brandBlockWidth - 12;
  canvas.drawText(canvas.page, meta.businessName, {
    x: rtl ? MARGIN_X + brandBlockWidth + 12 : MARGIN_X,
    y: canvas.y - 4,
    width: titleWidth,
    size: 16,
    bold: true,
    color: COLOR_INK,
    align: "start",
  });
  canvas.drawText(canvas.page, "LedgerTray", {
    x: rtl ? MARGIN_X : PAGE_WIDTH - MARGIN_X - brandBlockWidth,
    y: canvas.y - 1,
    width: brandBlockWidth,
    size: 10.5,
    bold: true,
    color: COLOR_NAVY,
    align: "end",
    dir: "ltr",
  });
  canvas.y -= 17;

  canvas.drawText(canvas.page, labels.reportSubtitle, {
    x: rtl ? MARGIN_X + brandBlockWidth + 12 : MARGIN_X,
    y: canvas.y,
    width: titleWidth,
    size: 9.2,
    bold: true,
    color: COLOR_NAVY,
    align: "start",
  });
  canvas.drawText(canvas.page, periodText, {
    x: rtl ? MARGIN_X : PAGE_WIDTH - MARGIN_X - brandBlockWidth,
    y: canvas.y,
    width: brandBlockWidth,
    size: 8.4,
    color: COLOR_MUTED,
    align: "end",
    dir: "ltr",
  });
  canvas.y -= 16;

  canvas.drawMetaSegments(
    [
      ...(meta.businessTaxId
        ? [{ text: `${labels.businessTaxIdLabel}: ${meta.businessTaxId}`, dir: baseDir }]
        : []),
      { text: taxProfileText, dir: baseDir },
      { text: labels.statusFilterLabel, dir: baseDir },
      { text: labels.receiptsCount, dir: baseDir },
    ],
    8.2,
    COLOR_MUTED,
  );
  if (labels.nonApprovedWarning) {
    const warnFont = fonts.resolve(labels.nonApprovedWarning, true);
    const warnLines = wrapLogicalText({
      text: labels.nonApprovedWarning,
      baseDir,
      maxWidth: CONTENT_WIDTH,
      maxLines: 4,
      measureWidth: (v) => warnFont.font.widthOfTextAtSize(v, 7.5),
      charset: warnFont.charset,
    });
    canvas.y -= 13;
    warnLines.forEach((line, idx) => {
      canvas.page.drawText(line, {
        x: rtl
          ? MARGIN_X + CONTENT_WIDTH - warnFont.font.widthOfTextAtSize(line, 7.5)
          : MARGIN_X,
        y: canvas.y - idx * 10,
        size: 7.5,
        font: warnFont.font,
        color: COLOR_INK,
      });
    });
    canvas.y -= (warnLines.length - 1) * 10;
  }
  canvas.y -= 11;
  canvas.drawRule(canvas.page, canvas.y);
  canvas.y -= 16;

  // --- Section 1: Totals by currency ---
  const isVatRegistered = meta.vatRegistered !== false;
  const taxColLabel = labels.vatCol || meta.taxLabel;
  canvas.drawSimpleTable(
    labels.currencyTotals,
    isVatRegistered
      ? [
          { label: labels.currencyCol, width: 103.28, align: "start", ltr: true },
          { label: labels.countCol, width: 70, align: "end", ltr: true },
          { label: labels.netCol, width: 115, align: "end", ltr: true },
          { label: taxColLabel, width: 115, align: "end", ltr: true },
          { label: labels.totalCol, width: 120, align: "end", ltr: true },
        ]
      : [
          { label: labels.currencyCol, width: 183.28, align: "start", ltr: true },
          { label: labels.countCol, width: 120, align: "end", ltr: true },
          { label: labels.totalCol, width: 220, align: "end", ltr: true },
        ],
    report.summary.byCurrency.map((row) =>
      isVatRegistered
        ? [
            { text: row.currency, bold: true, dir: "ltr" },
            { text: String(row.count), dir: "ltr" },
            { text: formatMoney(row.subtotalMillis, row.currency, bcp47), dir: "ltr" },
            { text: formatMoney(row.taxMillis, row.currency, bcp47), dir: "ltr" },
            {
              text: formatMoney(row.totalMillis, row.currency, bcp47),
              bold: true,
              dir: "ltr",
            },
          ]
        : [
            { text: row.currency, bold: true, dir: "ltr" },
            { text: String(row.count), dir: "ltr" },
            {
              text: formatMoney(row.totalMillis, row.currency, bcp47),
              bold: true,
              dir: "ltr",
            },
          ],
    ),
  );

  // --- Section 2: Tax breakdown by rate ---
  if (isVatRegistered && report.summary.byTaxRate.length > 0) {
    canvas.drawSimpleTable(
      labels.vatByRate,
      [
        { label: labels.currencyCol, width: 83.28, align: "start", ltr: true },
        { label: labels.rateCol, width: 70, align: "end", ltr: true },
        { label: labels.countCol, width: 55, align: "end", ltr: true },
        { label: labels.netCol, width: 105, align: "end", ltr: true },
        { label: taxColLabel, width: 105, align: "end", ltr: true },
        { label: labels.totalCol, width: 105, align: "end", ltr: true },
      ],
      report.summary.byTaxRate.map((row) => [
        { text: row.currency, bold: true, dir: "ltr" },
        { text: formatTaxRateBps(row.taxRateBps), dir: "ltr" },
        { text: String(row.count), dir: "ltr" },
        { text: formatMoney(row.subtotalMillis, row.currency, bcp47), dir: "ltr" },
        { text: formatMoney(row.taxMillis, row.currency, bcp47), dir: "ltr" },
        {
          text: formatMoney(row.totalMillis, row.currency, bcp47),
          bold: true,
          dir: "ltr",
        },
      ]),
    );
  }

  // --- Section 2b: Category breakdown ---
  if (report.summary.byCategory && report.summary.byCategory.length > 0) {
    canvas.drawSimpleTable(
      labels.categorySummary,
      isVatRegistered
        ? [
            { label: labels.categoryCol, width: 173.28, align: "start" },
            { label: labels.currencyCol, width: 65, align: "start", ltr: true },
            { label: labels.countCol, width: 55, align: "end", ltr: true },
            { label: labels.netCol, width: 115, align: "end", ltr: true },
            { label: labels.totalCol, width: 115, align: "end", ltr: true },
          ]
        : [
            { label: labels.categoryCol, width: 243.28, align: "start" },
            { label: labels.currencyCol, width: 75, align: "start", ltr: true },
            { label: labels.countCol, width: 70, align: "end", ltr: true },
            { label: labels.totalCol, width: 135, align: "end", ltr: true },
          ],
      report.summary.byCategory.map((row) =>
        isVatRegistered
          ? [
              { text: labels.formatCategory(row.category), dir: baseDir },
              { text: row.currency, dir: "ltr" },
              { text: String(row.count), dir: "ltr" },
              { text: formatMoney(row.subtotalMillis, row.currency, bcp47), dir: "ltr" },
              { text: formatMoney(row.totalMillis, row.currency, bcp47), bold: true, dir: "ltr" },
            ]
          : [
              { text: labels.formatCategory(row.category), dir: baseDir },
              { text: row.currency, dir: "ltr" },
              { text: String(row.count), dir: "ltr" },
              { text: formatMoney(row.totalMillis, row.currency, bcp47), bold: true, dir: "ltr" },
            ],
      ),
    );
  }

  // --- Section 3: Receipts ---
  const receiptCols: TableColumn[] = isVatRegistered
    ? [
        { label: labels.dateCol, width: 52, align: "start", ltr: true },
        { label: labels.numberCol, width: 60, align: "start", ltr: true },
        { label: labels.vendorCol, width: 118.28, align: "start" },
        { label: labels.categoryCol, width: 56, align: "start" },
        { label: labels.currencyCol, width: 32, align: "start", ltr: true },
        { label: labels.netCol, width: 52, align: "end", ltr: true },
        { label: labels.rateCol, width: 34, align: "end", ltr: true },
        { label: taxColLabel, width: 53, align: "end", ltr: true },
        { label: labels.totalCol, width: 66, align: "end", ltr: true },
      ]
    : [
        { label: labels.dateCol, width: 58, align: "start", ltr: true },
        { label: labels.numberCol, width: 74, align: "start", ltr: true },
        { label: labels.vendorCol, width: 178.28, align: "start" },
        { label: labels.categoryCol, width: 84, align: "start" },
        { label: labels.currencyCol, width: 42, align: "start", ltr: true },
        { label: labels.totalCol, width: 87, align: "end", ltr: true },
      ];
  const logicalVendorColIdx = 2;
  const logicalCategoryColIdx = 3;

  if (report.rows.length > 0) {
    canvas.drawSectionHeading(labels.itemsHeading, 48);
    canvas.drawTableHeader(receiptCols);
    const slots = canvas.resolveColumnSlots(receiptCols);
    const pad = 4;

    report.rows.forEach((row, rowIdx) => {
      const vendorSlot =
        slots[rtl ? receiptCols.length - 1 - logicalVendorColIdx : logicalVendorColIdx]!;
      const catSlot =
        slots[
          rtl ? receiptCols.length - 1 - logicalCategoryColIdx : logicalCategoryColIdx
        ]!;

      const vendorFont = fonts.resolve(row.vendorName, false);
      const vendorLines = wrapLogicalText({
        text: row.vendorName,
        baseDir,
        maxWidth: vendorSlot.width - pad * 2,
        maxLines: 2,
        measureWidth: (v) => vendorFont.font.widthOfTextAtSize(v, 7.6),
        charset: vendorFont.charset,
      });

      const catLabel = labels.formatCategory(row.category);
      const catFont = fonts.resolve(catLabel, false);
      const catLines = wrapLogicalText({
        text: catLabel,
        baseDir,
        maxWidth: catSlot.width - pad * 2,
        maxLines: 2,
        measureWidth: (v) => catFont.font.widthOfTextAtSize(v, 7.1),
        charset: catFont.charset,
      });

      const hasDriveLink = isSafeDriveUrl(row.driveFileUrl);
      const hasSubLine = Boolean(row.supplierTaxId || hasDriveLink || meta.status === "all");
      const linkResPre = hasDriveLink ? fonts.resolve(labels.driveLinkLabel, true) : null;
      const linkVisualPre =
        hasDriveLink && linkResPre
          ? prepareVisualText(labels.driveLinkLabel, baseDir, linkResPre.charset)
          : "";
      const linkWPre =
        hasDriveLink && linkResPre ? linkResPre.font.widthOfTextAtSize(linkVisualPre, 6.5) : 0;
      const stTextPre = meta.status === "all" ? `[${labels.formatStatus(row.status)}]` : "";
      const stResPre = stTextPre ? fonts.resolve(stTextPre, false) : null;
      const stVisualPre =
        stTextPre && stResPre
          ? prepareVisualText(stTextPre, baseDir, stResPre.charset)
          : "";
      const stWPre =
        stTextPre && stResPre ? stResPre.font.widthOfTextAtSize(stVisualPre, 6.4) : 0;
      const taxResPre = row.supplierTaxId ? fonts.resolve(row.supplierTaxId, false) : null;
      const maxTaxWPre = vendorSlot.width - pad * 2 - (hasDriveLink ? linkWPre + 8 : 0);
      const taxVisualPre =
        row.supplierTaxId && taxResPre && maxTaxWPre >= 24
          ? wrapLogicalText({
              text: row.supplierTaxId,
              baseDir: "ltr",
              maxWidth: maxTaxWPre,
              maxLines: 1,
              measureWidth: (v) => taxResPre.font.widthOfTextAtSize(v, 6.4),
              charset: taxResPre.charset,
            })[0]!
          : "";
      const taxWPre =
        taxVisualPre && taxResPre ? taxResPre.font.widthOfTextAtSize(taxVisualPre, 6.4) : 0;
      const firstSubUsed =
        (taxWPre > 0 ? taxWPre + 8 : 0) + (linkWPre > 0 ? linkWPre + 8 : 0);
      const statusWrapsToSecondLine =
        meta.status === "all" &&
        stWPre > 0 &&
        firstSubUsed > 0 &&
        firstSubUsed + stWPre > vendorSlot.width - pad * 2;
      const textLineCount = Math.max(vendorLines.length, catLines.length);
      const rowHeight = Math.max(
        21,
        10 + textLineCount * 9.5 + (hasSubLine ? (statusWrapsToSecondLine ? 18.5 : 9.5) : 0),
      );

      canvas.ensureSpace(rowHeight, receiptCols);

      if (rowIdx % 2 === 1) {
        canvas.page.drawRectangle({
          x: MARGIN_X,
          y: canvas.y - rowHeight,
          width: CONTENT_WIDTH,
          height: rowHeight,
          color: COLOR_ZEBRA,
        });
      }

      const topBaseline = canvas.y - 11.5;
      const values = isVatRegistered
        ? [
            { text: row.invoiceDate, size: 7.0, color: COLOR_MUTED, bold: false },
            { text: row.invoiceNumber, size: 7.0, color: COLOR_MUTED, bold: false },
            null,
            null,
            { text: row.currency, size: 6.8, color: COLOR_MUTED, bold: false },
            {
              text: formatMoney(row.subtotalMillis, row.currency, bcp47),
              size: 7.0,
              color: COLOR_INK,
              bold: false,
            },
            { text: formatTaxRateBps(row.taxRateBps), size: 6.9, color: COLOR_MUTED, bold: false },
            {
              text: formatMoney(row.taxMillis, row.currency, bcp47),
              size: 7.0,
              color: COLOR_MUTED,
              bold: false,
            },
            {
              text: formatMoney(row.amountMillis, row.currency, bcp47),
              size: 7.2,
              color: COLOR_INK,
              bold: true,
            },
          ]
        : [
            { text: row.invoiceDate, size: 7.0, color: COLOR_MUTED, bold: false },
            { text: row.invoiceNumber, size: 7.0, color: COLOR_MUTED, bold: false },
            null,
            null,
            { text: row.currency, size: 6.8, color: COLOR_MUTED, bold: false },
            {
              text: formatMoney(row.amountMillis, row.currency, bcp47),
              size: 7.2,
              color: COLOR_INK,
              bold: true,
            },
          ];

      const orderedVals = rtl ? [...values].reverse() : values;
      orderedVals.forEach((val, slotIdx) => {
        if (!val) return;
        const slot = slots[slotIdx]!;
        canvas.drawText(canvas.page, val.text, {
          x: slot.x + pad,
          y: topBaseline,
          width: slot.width - pad * 2,
          size: val.size,
          bold: val.bold,
          color: val.color,
          align: slot.align,
          dir: "ltr",
        });
      });

      vendorLines.forEach((line, idx) => {
        canvas.drawVisualLineInSlot(
          line,
          vendorSlot,
          topBaseline - idx * 9.5,
          7.6,
          vendorFont.font,
          COLOR_INK,
          pad,
        );
      });

      if (hasSubLine) {
        const subY = topBaseline - vendorLines.length * 9.5;
        let subCursorOffset = 0;

        if (taxVisualPre && taxResPre) {
          const tx = rtl
            ? vendorSlot.x + vendorSlot.width - pad - taxWPre
            : vendorSlot.x + pad;
          canvas.page.drawText(taxVisualPre, {
            x: tx,
            y: subY,
            size: 6.4,
            font: taxResPre.font,
            color: COLOR_MUTED,
          });
          subCursorOffset = taxWPre + 8;
        }
        if (hasDriveLink && linkResPre && row.driveFileUrl) {
          const lx = rtl
            ? vendorSlot.x + vendorSlot.width - pad - subCursorOffset - linkWPre
            : vendorSlot.x + pad + subCursorOffset;
          canvas.page.drawText(linkVisualPre, {
            x: lx,
            y: subY,
            size: 6.5,
            font: linkResPre.font,
            color: COLOR_NAVY,
          });
          canvas.page.drawLine({
            start: { x: lx, y: subY - 1.2 },
            end: { x: lx + linkWPre, y: subY - 1.2 },
            thickness: 0.4,
            color: COLOR_NAVY,
          });
          addUriLinkAnnotation(
            canvas.page,
            [lx - 1, subY - 2, lx + linkWPre + 1, subY + 7.5],
            row.driveFileUrl,
          );
          subCursorOffset += linkWPre + 8;
        }
        if (meta.status === "all" && stResPre) {
          const stOffset = statusWrapsToSecondLine ? 0 : subCursorOffset;
          const stY = statusWrapsToSecondLine ? subY - 9 : subY;
          const sx = rtl
            ? vendorSlot.x + vendorSlot.width - pad - stOffset - stWPre
            : vendorSlot.x + pad + stOffset;
          canvas.page.drawText(stVisualPre, {
            x: sx,
            y: stY,
            size: 6.4,
            font: stResPre.font,
            color: COLOR_MUTED,
          });
        }
      }

      catLines.forEach((line, idx) => {
        canvas.drawVisualLineInSlot(
          line,
          catSlot,
          topBaseline - idx * 9.5,
          7.1,
          catFont.font,
          COLOR_MUTED,
          pad,
        );
      });

      canvas.drawRule(canvas.page, canvas.y - rowHeight);
      canvas.y -= rowHeight;
    });
  }

  // Legal / informational disclaimer block before footer
  const discFont = fonts.resolve(labels.disclaimerText, false);
  const discLines = wrapLogicalText({
    text: labels.disclaimerText,
    baseDir,
    maxWidth: CONTENT_WIDTH,
    maxLines: 5,
    measureWidth: (v) => discFont.font.widthOfTextAtSize(v, 6.8),
    charset: discFont.charset,
  });
  const discHeight = 14 + discLines.length * 9.5;
  canvas.ensureSpace(discHeight);
  canvas.y -= 10;
  discLines.forEach((line, idx) => {
    canvas.page.drawText(line, {
      x: rtl
        ? MARGIN_X + CONTENT_WIDTH - discFont.font.widthOfTextAtSize(line, 6.8)
        : MARGIN_X,
      y: canvas.y - idx * 9.5,
      size: 6.8,
      font: discFont.font,
      color: COLOR_MUTED,
    });
  });
  canvas.y -= discLines.length * 9.5;

  canvas.stampFooters(
    `LedgerTray  |  ${labels.generatedLabel} ${formatUtcStamp(meta.generatedAt)}`,
    labels.pageLabel,
  );

  return pdfDoc.save();
}

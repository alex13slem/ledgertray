import {
  PDFArray,
  PDFName,
  PDFString,
  rgb,
  type PDFDocument,
  type PDFPage,
} from "pdf-lib";
import { isSafeHttpsUrl } from "../demo-data";
import type { PdfFontSet } from "./font-loader";
import { prepareVisualText, truncateToFit } from "./text-shaping";

export const PAGE_WIDTH = 595.28;
export const PAGE_HEIGHT = 841.89;
export const MARGIN_X = 36;
export const MARGIN_TOP = 38;
export const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;
export const FOOTER_RULE_Y = 38;
export const CONTENT_MIN_Y = 52;

export const COLOR_INK = rgb(0x12 / 255, 0x17 / 255, 0x1d / 255);
export const COLOR_MUTED = rgb(0x4e / 255, 0x59 / 255, 0x68 / 255);
export const COLOR_NAVY = rgb(0x16 / 255, 0x3a / 255, 0x70 / 255);
export const COLOR_HEADER_BG = rgb(0xf1 / 255, 0xf3 / 255, 0xf2 / 255);
export const COLOR_ZEBRA = rgb(0xfa / 255, 0xfb / 255, 0xfa / 255);
export const COLOR_BORDER = rgb(0xd7 / 255, 0xdd / 255, 0xd9 / 255);

const DRIVE_ALLOWED_HOSTS = new Set(["drive.google.com", "docs.google.com"]);

export interface TableColumn {
  label: string;
  width: number;
  align: "start" | "end";
  ltr?: boolean;
}

export interface ColumnSlot extends TableColumn {
  x: number;
}

export interface SimpleTableCell {
  text: string;
  bold?: boolean;
  dir?: "ltr" | "rtl";
}

export const isSafeDriveUrl = (url?: string): url is string =>
  isSafeHttpsUrl(url, DRIVE_ALLOWED_HOSTS);

export function addUriLinkAnnotation(
  page: PDFPage,
  rect: [number, number, number, number],
  url: string,
): void {
  const doc = page.doc;
  const linkAnnot = doc.context.obj({
    Type: "Annot",
    Subtype: "Link",
    Rect: rect,
    Border: [0, 0, 0],
    A: {
      Type: "Action",
      S: "URI",
      URI: PDFString.of(url),
    },
  });
  const ref = doc.context.register(linkAnnot);
  const existing = page.node.lookupMaybe(PDFName.of("Annots"), PDFArray);
  if (existing) {
    existing.push(ref);
  } else {
    page.node.set(PDFName.of("Annots"), doc.context.obj([ref]));
  }
}

export class PdfReportCanvas {
  readonly pdfDoc: PDFDocument;
  readonly fonts: PdfFontSet;
  readonly rtl: boolean;
  readonly baseDir: "ltr" | "rtl";
  private readonly businessName: string;
  private readonly periodText: string;

  page: PDFPage;
  y: number;

  constructor(options: {
    pdfDoc: PDFDocument;
    fonts: PdfFontSet;
    rtl: boolean;
    businessName: string;
    periodText: string;
  }) {
    this.pdfDoc = options.pdfDoc;
    this.fonts = options.fonts;
    this.rtl = options.rtl;
    this.baseDir = options.rtl ? "rtl" : "ltr";
    this.businessName = options.businessName;
    this.periodText = options.periodText;
    this.page = this.pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    this.y = PAGE_HEIGHT - MARGIN_TOP;
  }

  drawText(
    target: PDFPage,
    text: string,
    opts: {
      x: number;
      y: number;
      width: number;
      size: number;
      bold?: boolean;
      color?: ReturnType<typeof rgb>;
      align?: "start" | "end";
      dir?: "ltr" | "rtl";
      truncate?: boolean;
    },
  ): number {
    const dir = opts.dir ?? this.baseDir;
    const { font, charset } = this.fonts.resolve(text, opts.bold);
    const shouldTruncate = opts.truncate !== false;
    let visual = prepareVisualText(text, dir, charset);
    let textWidth = font.widthOfTextAtSize(visual, opts.size);
    if (shouldTruncate && textWidth > opts.width && opts.width > 0) {
      visual = truncateToFit(
        text,
        dir,
        opts.width,
        (v) => font.widthOfTextAtSize(v, opts.size),
        charset,
      );
      textWidth = font.widthOfTextAtSize(visual, opts.size);
    }
    const align = opts.align ?? "start";
    const placeRight = this.rtl ? align === "start" : align === "end";
    const drawX = placeRight ? opts.x + opts.width - textWidth : opts.x;
    target.drawText(visual, {
      x: drawX,
      y: opts.y,
      size: opts.size,
      font,
      color: opts.color ?? COLOR_INK,
    });
    return textWidth;
  }

  /**
   * Draws metadata segments independently so mixed scripts (e.g. Arabic UI with
   * an Israel tax label containing Hebrew) each select their own embedded font.
   * Wraps onto a second line cleanly if a segment would cross the margin.
   */
  drawMetaSegments(
    segments: Array<{ text: string; dir?: "ltr" | "rtl" }>,
    size: number,
    color: ReturnType<typeof rgb>,
  ): void {
    const valid = segments.filter((s) => s.text.trim().length > 0);
    if (valid.length === 0) return;

    const sepFont = this.fonts.primary(false);
    const sepVisual = "|";
    const sepPad = 6;
    const sepW = sepFont.font.widthOfTextAtSize(sepVisual, size);
    const lineHeight = size + 3.5;

    let cursor = this.rtl ? PAGE_WIDTH - MARGIN_X : MARGIN_X;
    let lineStart = true;

    valid.forEach((seg) => {
      const { font, charset } = this.fonts.resolve(seg.text, false);
      const visual = prepareVisualText(seg.text, seg.dir ?? this.baseDir, charset);
      const w = font.widthOfTextAtSize(visual, size);
      const sepSpace = lineStart ? 0 : sepPad * 2 + sepW;
      const overflows = this.rtl
        ? cursor - sepSpace - w < MARGIN_X
        : cursor + sepSpace + w > PAGE_WIDTH - MARGIN_X;

      if (!lineStart && overflows) {
        this.y -= lineHeight;
        cursor = this.rtl ? PAGE_WIDTH - MARGIN_X : MARGIN_X;
        lineStart = true;
      }

      if (!lineStart) {
        cursor = this.rtl ? cursor - sepPad : cursor + sepPad;
        const sx = this.rtl ? cursor - sepW : cursor;
        this.page.drawText(sepVisual, {
          x: sx,
          y: this.y,
          size,
          font: sepFont.font,
          color,
        });
        cursor = this.rtl ? sx - sepPad : sx + sepW + sepPad;
      }

      const tx = this.rtl ? cursor - w : cursor;
      this.page.drawText(visual, {
        x: tx,
        y: this.y,
        size,
        font,
        color,
      });
      cursor = this.rtl ? tx : tx + w;
      lineStart = false;
    });
  }

  drawRule(target: PDFPage, ruleY: number): void {
    target.drawLine({
      start: { x: MARGIN_X, y: ruleY },
      end: { x: PAGE_WIDTH - MARGIN_X, y: ruleY },
      thickness: 0.6,
      color: COLOR_BORDER,
    });
  }

  resolveColumnSlots(cols: TableColumn[]): ColumnSlot[] {
    const ordered = this.rtl ? [...cols].reverse() : cols;
    let cursor = MARGIN_X;
    return ordered.map((col) => {
      const slot = { ...col, x: cursor };
      cursor += col.width;
      return slot;
    });
  }

  addNewPage(): void {
    this.page = this.pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    const cy = PAGE_HEIGHT - MARGIN_TOP;
    this.drawText(this.page, this.businessName, {
      x: MARGIN_X + (this.rtl ? CONTENT_WIDTH * 0.38 : 0),
      y: cy - 10,
      width: CONTENT_WIDTH * 0.62,
      size: 9.5,
      bold: true,
      color: COLOR_INK,
      align: "start",
    });
    this.drawText(this.page, this.periodText, {
      x: MARGIN_X + (this.rtl ? 0 : CONTENT_WIDTH * 0.62),
      y: cy - 10,
      width: CONTENT_WIDTH * 0.38,
      size: 8.5,
      color: COLOR_MUTED,
      align: "end",
      dir: "ltr",
    });
    this.drawRule(this.page, cy - 17);
    this.y = cy - 30;
  }

  ensureSpace(neededHeight: number, repeatHeaderCols?: TableColumn[]): void {
    if (this.y - neededHeight < CONTENT_MIN_Y) {
      this.addNewPage();
      if (repeatHeaderCols) this.drawTableHeader(repeatHeaderCols);
    }
  }

  drawSectionHeading(title: string, minFollowingHeight: number): void {
    this.ensureSpace(18 + minFollowingHeight);
    this.drawText(this.page, title, {
      x: MARGIN_X,
      y: this.y - 10,
      width: CONTENT_WIDTH,
      size: 9.5,
      bold: true,
      color: COLOR_NAVY,
      align: "start",
    });
    this.y -= 16;
  }

  drawTableHeader(cols: TableColumn[]): void {
    const headerHeight = 20;
    this.page.drawRectangle({
      x: MARGIN_X,
      y: this.y - headerHeight,
      width: CONTENT_WIDTH,
      height: headerHeight,
      color: COLOR_HEADER_BG,
    });
    const slots = this.resolveColumnSlots(cols);
    const pad = 5;
    for (const slot of slots) {
      this.drawText(this.page, slot.label, {
        x: slot.x + pad,
        y: this.y - 13.5,
        width: slot.width - pad * 2,
        size: 7.4,
        bold: true,
        color: COLOR_MUTED,
        align: slot.align,
      });
    }
    this.drawRule(this.page, this.y - headerHeight);
    this.y -= headerHeight;
  }

  drawSimpleTable(
    title: string,
    cols: TableColumn[],
    dataRows: SimpleTableCell[][],
  ): void {
    if (dataRows.length === 0) return;
    this.drawSectionHeading(title, 38);
    this.drawTableHeader(cols);
    const slots = this.resolveColumnSlots(cols);
    const orderedRows = dataRows.map((r) => (this.rtl ? [...r].reverse() : r));
    const rowHeight = 19;
    const pad = 5;

    orderedRows.forEach((cells, rowIdx) => {
      this.ensureSpace(rowHeight, cols);
      if (rowIdx % 2 === 1) {
        this.page.drawRectangle({
          x: MARGIN_X,
          y: this.y - rowHeight,
          width: CONTENT_WIDTH,
          height: rowHeight,
          color: COLOR_ZEBRA,
        });
      }
      cells.forEach((cell, colIdx) => {
        const slot = slots[colIdx]!;
        this.drawText(this.page, cell.text, {
          x: slot.x + pad,
          y: this.y - 12.8,
          width: slot.width - pad * 2,
          size: 8.1,
          bold: cell.bold,
          color: COLOR_INK,
          align: slot.align,
          dir: cell.dir ?? (slot.ltr ? "ltr" : this.baseDir),
        });
      });
      this.drawRule(this.page, this.y - rowHeight);
      this.y -= rowHeight;
    });
    this.y -= 14;
  }

  drawVisualLineInSlot(
    visual: string,
    slot: ColumnSlot,
    baselineY: number,
    size: number,
    fontObj: ReturnType<PdfFontSet["resolve"]>["font"],
    color: ReturnType<typeof rgb>,
    pad: number,
  ): void {
    const width = fontObj.widthOfTextAtSize(visual, size);
    const avail = slot.width - pad * 2;
    const placeRight = this.rtl ? slot.align === "start" : slot.align === "end";
    const drawX = placeRight ? slot.x + pad + avail - width : slot.x + pad;
    this.page.drawText(visual, {
      x: drawX,
      y: baselineY,
      size,
      font: fontObj,
      color,
    });
  }

  stampFooters(
    generatedText: string,
    pageLabel: (current: number, total: number) => string,
  ): void {
    const pages = this.pdfDoc.getPages();
    const totalPages = pages.length;
    pages.forEach((p, idx) => {
      this.drawRule(p, FOOTER_RULE_Y);
      this.drawText(p, generatedText, {
        x: MARGIN_X + (this.rtl ? CONTENT_WIDTH * 0.28 : 0),
        y: FOOTER_RULE_Y - 12,
        width: CONTENT_WIDTH * 0.72,
        size: 7.2,
        color: COLOR_MUTED,
        align: "start",
      });
      this.drawText(p, pageLabel(idx + 1, totalPages), {
        x: MARGIN_X + (this.rtl ? 0 : CONTENT_WIDTH * 0.72),
        y: FOOTER_RULE_Y - 12,
        width: CONTENT_WIDTH * 0.28,
        size: 7.2,
        color: COLOR_MUTED,
        align: "end",
      });
    });
  }
}

import { INVOICE_SHEET_HEADERS, INVOICES_TAB, SUMMARY_TAB } from "./google-sheets-codec";

const SHEETS_API = "https://sheets.googleapis.com/v4/spreadsheets";
const GOOGLE_FETCH_TIMEOUT_MS = 15_000;

export const LEDGER_SHEET_STYLE_VERSION = 3;

const NAVY_HEADER = { red: 27 / 255, green: 59 / 255, blue: 111 / 255 };
const WHITE = { red: 1, green: 1, blue: 1 };
const ZEBRA = { red: 248 / 255, green: 250 / 255, blue: 252 / 255 };
const INK = { red: 17 / 255, green: 24 / 255, blue: 39 / 255 };
const BORDER_LIGHT = { red: 229 / 255, green: 231 / 255, blue: 235 / 255 };

const INVOICES_COL_WIDTHS = [
  125, 135, 108, 108, 210, 140, 155, 82, 105, 78, 105, 110, 108, 220, 88, 220, 152, 190,
] as const;

const SUMMARY_COL_WIDTHS = [110, 90, 130, 125, 125, 130] as const;

const STATUS_BADGE_RULES = [
  {
    value: "Approved",
    bg: { red: 220 / 255, green: 252 / 255, blue: 231 / 255 },
    fg: { red: 22 / 255, green: 101 / 255, blue: 52 / 255 },
  },
  {
    value: "In Review",
    bg: { red: 254 / 255, green: 243 / 255, blue: 199 / 255 },
    fg: { red: 146 / 255, green: 64 / 255, blue: 14 / 255 },
  },
  {
    value: "Returned",
    bg: { red: 254 / 255, green: 226 / 255, blue: 226 / 255 },
    fg: { red: 153 / 255, green: 27 / 255, blue: 27 / 255 },
  },
] as const;

interface SheetMetaEntry {
  properties?: {
    sheetId?: number;
    title?: string;
    gridProperties?: { rowCount?: number; columnCount?: number };
  };
  bandedRanges?: Array<{ bandedRangeId?: number }>;
  conditionalFormats?: unknown[];
}

const buildInvoicesTabRequests = (sheet: SheetMetaEntry): Array<Record<string, unknown>> => {
  const sheetId = sheet.properties?.sheetId;
  if (typeof sheetId !== "number") return [];

  const rowCount = Math.max(sheet.properties?.gridProperties?.rowCount ?? 1000, 2);
  const colCount = INVOICE_SHEET_HEADERS.length;
  const requests: Array<Record<string, unknown>> = [];

  if ((sheet.properties?.gridProperties?.columnCount ?? 0) < colCount) {
    requests.push({
      appendDimension: {
        sheetId,
        dimension: "COLUMNS",
        length: colCount - (sheet.properties?.gridProperties?.columnCount ?? 0),
      },
    });
  }

  for (const band of sheet.bandedRanges ?? []) {
    if (typeof band.bandedRangeId === "number") {
      requests.push({ deleteBanding: { bandedRangeId: band.bandedRangeId } });
    }
  }

  const cfCount = sheet.conditionalFormats?.length ?? 0;
  for (let idx = cfCount - 1; idx >= 0; idx -= 1) {
    requests.push({ deleteConditionalFormatRule: { sheetId, index: idx } });
  }

  requests.push(
    {
      updateSheetProperties: {
        properties: { sheetId, gridProperties: { frozenRowCount: 1 } },
        fields: "gridProperties.frozenRowCount",
      },
    },
    {
      repeatCell: {
        range: { sheetId, startRowIndex: 1, endRowIndex: rowCount, startColumnIndex: 0, endColumnIndex: colCount },
        cell: {
          userEnteredFormat: {
            backgroundColor: WHITE,
            textFormat: { bold: false, fontSize: 10, foregroundColor: INK },
            verticalAlignment: "MIDDLE",
            borders: { bottom: { style: "SOLID", color: BORDER_LIGHT } },
          },
        },
        fields: "userEnteredFormat(backgroundColor,textFormat,verticalAlignment,borders.bottom)",
      },
    },
    {
      repeatCell: {
        range: { sheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: colCount },
        cell: {
          userEnteredFormat: {
            backgroundColor: NAVY_HEADER,
            textFormat: { bold: true, fontSize: 10, foregroundColor: WHITE },
            verticalAlignment: "MIDDLE",
            horizontalAlignment: "LEFT",
          },
        },
        fields: "userEnteredFormat(backgroundColor,textFormat,verticalAlignment,horizontalAlignment)",
      },
    },
    {
      updateDimensionProperties: {
        range: { sheetId, dimension: "ROWS", startIndex: 0, endIndex: 1 },
        properties: { pixelSize: 34 },
        fields: "pixelSize",
      },
    },
    {
      updateDimensionProperties: {
        range: { sheetId, dimension: "ROWS", startIndex: 1, endIndex: rowCount },
        properties: { pixelSize: 28 },
        fields: "pixelSize",
      },
    },
  );

  for (let col = 0; col < INVOICES_COL_WIDTHS.length; col += 1) {
    requests.push({
      updateDimensionProperties: {
        range: { sheetId, dimension: "COLUMNS", startIndex: col, endIndex: col + 1 },
        properties: { pixelSize: INVOICES_COL_WIDTHS[col] },
        fields: "pixelSize",
      },
    });
  }

  requests.push(
    {
      addBanding: {
        bandedRange: {
          range: { sheetId, startRowIndex: 0, endRowIndex: rowCount, startColumnIndex: 0, endColumnIndex: colCount },
          rowProperties: {
            headerColor: NAVY_HEADER,
            firstBandColor: WHITE,
            secondBandColor: ZEBRA,
          },
        },
      },
    },
    {
      repeatCell: {
        range: { sheetId, startRowIndex: 1, endRowIndex: rowCount, startColumnIndex: 2, endColumnIndex: 4 },
        cell: {
          userEnteredFormat: {
            numberFormat: { type: "DATE", pattern: "yyyy-mm-dd" },
            horizontalAlignment: "RIGHT",
          },
        },
        fields: "userEnteredFormat(numberFormat,horizontalAlignment)",
      },
    },
  );

  // Amount columns (I, K, L)
  for (const [startCol, endCol] of [[8, 9], [10, 12]] as const) {
    requests.push({
      repeatCell: {
        range: { sheetId, startRowIndex: 1, endRowIndex: rowCount, startColumnIndex: startCol, endColumnIndex: endCol },
        cell: {
          userEnteredFormat: {
            numberFormat: { type: "NUMBER", pattern: "#,##0.00" },
            horizontalAlignment: "RIGHT",
          },
        },
        fields: "userEnteredFormat(numberFormat,horizontalAlignment)",
      },
    });
  }

  // Tax % column (J) — reset numberFormat to Automatic so integers display without trailing dot ("18") while decimals ("8.25") stay exact
  requests.push({
    repeatCell: {
      range: { sheetId, startRowIndex: 1, endRowIndex: rowCount, startColumnIndex: 9, endColumnIndex: 10 },
      cell: { userEnteredFormat: { horizontalAlignment: "RIGHT" } },
      fields: "userEnteredFormat(numberFormat,horizontalAlignment)",
    },
  });

  // Center-aligned short columns (Currency H, Status M, Source O)
  for (const col of [7, 12, 14] as const) {
    requests.push({
      repeatCell: {
        range: { sheetId, startRowIndex: 1, endRowIndex: rowCount, startColumnIndex: col, endColumnIndex: col + 1 },
        cell: { userEnteredFormat: { horizontalAlignment: "CENTER" } },
        fields: "userEnteredFormat.horizontalAlignment",
      },
    });
  }

  requests.push({
    setBasicFilter: {
      filter: {
        range: { sheetId, startRowIndex: 0, endRowIndex: rowCount, startColumnIndex: 0, endColumnIndex: colCount },
      },
    },
  });

  for (let idx = 0; idx < STATUS_BADGE_RULES.length; idx += 1) {
    const rule = STATUS_BADGE_RULES[idx]!;
    requests.push({
      addConditionalFormatRule: {
        index: idx,
        rule: {
          ranges: [{ sheetId, startRowIndex: 1, endRowIndex: rowCount, startColumnIndex: 12, endColumnIndex: 13 }],
          booleanRule: {
            condition: { type: "TEXT_EQ", values: [{ userEnteredValue: rule.value }] },
            format: {
              backgroundColor: rule.bg,
              textFormat: { bold: true, foregroundColor: rule.fg },
            },
          },
        },
      },
    });
  }

  return requests;
};

const buildSummaryTabRequests = (sheet: SheetMetaEntry): Array<Record<string, unknown>> => {
  const sheetId = sheet.properties?.sheetId;
  if (typeof sheetId !== "number") return [];

  const rowCount = Math.max(sheet.properties?.gridProperties?.rowCount ?? 100, 2);
  const colCount = 6;
  const requests: Array<Record<string, unknown>> = [
    {
      updateSheetProperties: {
        properties: { sheetId, gridProperties: { frozenRowCount: 1 } },
        fields: "gridProperties.frozenRowCount",
      },
    },
    {
      repeatCell: {
        range: { sheetId, startRowIndex: 1, endRowIndex: rowCount, startColumnIndex: 0, endColumnIndex: colCount },
        cell: {
          userEnteredFormat: {
            backgroundColor: WHITE,
            textFormat: { bold: false, fontSize: 10, foregroundColor: INK },
            verticalAlignment: "MIDDLE",
            borders: { bottom: { style: "SOLID", color: BORDER_LIGHT } },
          },
        },
        fields: "userEnteredFormat(backgroundColor,textFormat,verticalAlignment,borders.bottom)",
      },
    },
    {
      repeatCell: {
        range: { sheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: colCount },
        cell: {
          userEnteredFormat: {
            backgroundColor: NAVY_HEADER,
            textFormat: { bold: true, fontSize: 10, foregroundColor: WHITE },
            verticalAlignment: "MIDDLE",
          },
        },
        fields: "userEnteredFormat(backgroundColor,textFormat,verticalAlignment)",
      },
    },
    {
      updateDimensionProperties: {
        range: { sheetId, dimension: "ROWS", startIndex: 0, endIndex: 1 },
        properties: { pixelSize: 34 },
        fields: "pixelSize",
      },
    },
    {
      updateDimensionProperties: {
        range: { sheetId, dimension: "ROWS", startIndex: 1, endIndex: rowCount },
        properties: { pixelSize: 28 },
        fields: "pixelSize",
      },
    },
  ];

  for (let col = 0; col < SUMMARY_COL_WIDTHS.length; col += 1) {
    requests.push({
      updateDimensionProperties: {
        range: { sheetId, dimension: "COLUMNS", startIndex: col, endIndex: col + 1 },
        properties: { pixelSize: SUMMARY_COL_WIDTHS[col] },
        fields: "pixelSize",
      },
    });
  }

  requests.push(
    {
      repeatCell: {
        range: { sheetId, startRowIndex: 1, endRowIndex: rowCount, startColumnIndex: 2, endColumnIndex: 3 },
        cell: { userEnteredFormat: { numberFormat: { type: "NUMBER", pattern: "#,##0" }, horizontalAlignment: "RIGHT" } },
        fields: "userEnteredFormat(numberFormat,horizontalAlignment)",
      },
    },
    {
      repeatCell: {
        range: { sheetId, startRowIndex: 1, endRowIndex: rowCount, startColumnIndex: 3, endColumnIndex: 6 },
        cell: { userEnteredFormat: { numberFormat: { type: "NUMBER", pattern: "#,##0.00" }, horizontalAlignment: "RIGHT" } },
        fields: "userEnteredFormat(numberFormat,horizontalAlignment)",
      },
    },
  );

  return requests;
};

/**
 * Idempotently formats both `Invoices & Expenses` and `Monthly Summary` tabs:
 * dark navy header + filter + frozen row, crisp white/zebra data rows, explicit
 * column widths, numeric/date formats, and colored Status conditional badges.
 */
export const applyLedgerSheetStyling = async (
  accessToken: string,
  spreadsheetId: string,
): Promise<void> => {
  const metaRes = await fetch(
    `${SHEETS_API}/${spreadsheetId}?fields=sheets(properties(sheetId,title,gridProperties(rowCount,columnCount)),bandedRanges(bandedRangeId),conditionalFormats)`,
    {
      headers: { authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
    },
  );
  if (!metaRes.ok) {
    throw new Error(`Sheets metadata read failed (${metaRes.status})`);
  }
  const meta = (await metaRes.json()) as { sheets?: SheetMetaEntry[] };

  const invoicesSheet = meta.sheets?.find((s) => s.properties?.title === INVOICES_TAB);
  const summarySheet = meta.sheets?.find((s) => s.properties?.title === SUMMARY_TAB);
  const requests = [
    ...(invoicesSheet ? buildInvoicesTabRequests(invoicesSheet) : []),
    ...(summarySheet ? buildSummaryTabRequests(summarySheet) : []),
  ];

  if (requests.length === 0) return;

  const res = await fetch(`${SHEETS_API}/${spreadsheetId}:batchUpdate`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${accessToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ requests }),
    signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Sheets styling update failed (${res.status}): ${errText.slice(0, 200)}`);
  }
};

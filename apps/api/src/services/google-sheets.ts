import { SHEET_TITLE_PREFIX } from "../config/brand";
import type { StoredInvoice } from "./demo-store";
import {
  buildMonthlySummarySheetRows,
  INVOICE_SHEET_HEADERS,
  invoiceToRow,
  INVOICES_TAB,
  sheetRowsToInvoices,
  SUMMARY_TAB,
} from "./google-sheets-codec";
import { applyLedgerSheetStyling, LEDGER_SHEET_STYLE_VERSION } from "./google-sheets-styling";

export {
  buildMonthlySummarySheetRows,
  extractDriveFileIdFromUrl,
  INVOICE_SHEET_HEADERS,
  INVOICES_TAB,
  invoiceToRow,
  parseSheetDateCell,
  parseSheetTimestampCell,
  sheetRowsToInvoices,
  SUMMARY_TAB,
} from "./google-sheets-codec";
export { applyLedgerSheetStyling, LEDGER_SHEET_STYLE_VERSION };

const SHEETS_API = "https://sheets.googleapis.com/v4/spreadsheets";
const DRIVE_API = "https://www.googleapis.com/drive/v3";
const GOOGLE_FETCH_TIMEOUT_MS = 15_000;

const ensureVendorEmailColumn = async (
  accessToken: string,
  spreadsheetId: string,
): Promise<boolean> => {
  const metaRes = await fetch(
    `${SHEETS_API}/${spreadsheetId}?fields=sheets(properties(sheetId,title,gridProperties.columnCount))`,
    {
      headers: { authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
    },
  );
  if (!metaRes.ok) return false;
  const meta = (await metaRes.json()) as {
    sheets?: Array<{
      properties?: {
        sheetId?: number;
        title?: string;
        gridProperties?: { columnCount?: number };
      };
    }>;
  };
  const sheet = meta.sheets?.find((s) => s.properties?.title === INVOICES_TAB);
  const sheetId = sheet?.properties?.sheetId;
  const currentCount = sheet?.properties?.gridProperties?.columnCount ?? 0;
  if (sheetId === undefined || currentCount >= INVOICE_SHEET_HEADERS.length) {
    return false;
  }

  const expandRes = await fetch(`${SHEETS_API}/${spreadsheetId}:batchUpdate`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${accessToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      requests: [
        {
          appendDimension: {
            sheetId,
            dimension: "COLUMNS",
            length: INVOICE_SHEET_HEADERS.length - currentCount,
          },
        },
      ],
    }),
    signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
  });
  if (!expandRes.ok) return false;

  await fetch(
    `${SHEETS_API}/${spreadsheetId}/values/${encodeURIComponent(`'${INVOICES_TAB}'!R1`)}?valueInputOption=USER_ENTERED`,
    {
      method: "PUT",
      headers: {
        authorization: `Bearer ${accessToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ values: [[INVOICE_SHEET_HEADERS[17]]] }),
      signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
    },
  ).catch(() => {});
  return true;
};

export const readInvoicesFromSheet = async (
  accessToken: string,
  spreadsheetId: string,
  workspaceId: string,
  workspaceName: string,
): Promise<StoredInvoice[]> => {
  const url = `${SHEETS_API}/${spreadsheetId}/values/${encodeURIComponent(`'${INVOICES_TAB}'!A2:R`)}?valueRenderOption=UNFORMATTED_VALUE`;
  let res = await fetch(url, {
    headers: { authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
  });
  if (res.status === 400 && (await ensureVendorEmailColumn(accessToken, spreadsheetId))) {
    res = await fetch(url, {
      headers: { authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
    });
  }
  if (!res.ok) {
    throw new Error(`Sheets read failed (${res.status})`);
  }
  const data = (await res.json()) as {
    values?: Array<Array<string | number | undefined>>;
  };
  return sheetRowsToInvoices(data.values ?? [], workspaceId, workspaceName);
};

export const ensureWorkspaceSpreadsheet = async (
  accessToken: string,
  input: { workspaceName: string; rootFolderId: string },
): Promise<{ spreadsheetId: string; spreadsheetUrl: string }> => {
  const title = `${SHEET_TITLE_PREFIX} - ${input.workspaceName}`;
  const escapedTitle = title.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  const q = `mimeType='application/vnd.google-apps.spreadsheet' and name='${escapedTitle}' and '${input.rootFolderId}' in parents and trashed=false`;
  const listRes = await fetch(
    `${DRIVE_API}/files?q=${encodeURIComponent(q)}&fields=files(id,webViewLink)&pageSize=1`,
    {
      headers: { authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
    },
  );
  if (listRes.ok) {
    const listData = (await listRes.json()) as {
      files?: Array<{ id: string; webViewLink?: string }>;
    };
    const found = listData.files?.[0];
    if (found) {
      await ensureVendorEmailColumn(accessToken, found.id);
      await applyLedgerSheetStyling(accessToken, found.id).catch((err) => {
        console.error("[google-sheets] existing sheet styling upgrade failed:", err);
      });
      return {
        spreadsheetId: found.id,
        spreadsheetUrl:
          found.webViewLink ??
          `https://docs.google.com/spreadsheets/d/${found.id}`,
      };
    }
  }

  const createRes = await fetch(SHEETS_API, {
    method: "POST",
    headers: {
      authorization: `Bearer ${accessToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      properties: { title },
      sheets: [
        {
          properties: {
            sheetId: 1,
            title: INVOICES_TAB,
            gridProperties: { frozenRowCount: 1, columnCount: 18 },
          },
        },
        {
          properties: {
            sheetId: 2,
            title: SUMMARY_TAB,
            gridProperties: { frozenRowCount: 1, columnCount: 6 },
          },
        },
      ],
    }),
    signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
  });
  if (!createRes.ok) {
    throw new Error(`Sheets create failed (${createRes.status})`);
  }
  const created = (await createRes.json()) as {
    spreadsheetId: string;
    spreadsheetUrl?: string;
  };
  const spreadsheetId = created.spreadsheetId;

  const metaRes = await fetch(`${DRIVE_API}/files/${spreadsheetId}?fields=parents`, {
    headers: { authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
  });
  if (metaRes.ok) {
    const meta = (await metaRes.json()) as { parents?: string[] };
    const removeParents = (meta.parents ?? [])
      .filter((id) => id !== input.rootFolderId)
      .join(",");
    const params = new URLSearchParams({ addParents: input.rootFolderId });
    if (removeParents) params.set("removeParents", removeParents);
    await fetch(`${DRIVE_API}/files/${spreadsheetId}?${params.toString()}`, {
      method: "PATCH",
      headers: { authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
    }).catch(() => {});
  }

  const summaryRows = buildMonthlySummarySheetRows();

  const valuesRes = await fetch(`${SHEETS_API}/${spreadsheetId}/values:batchUpdate`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${accessToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      valueInputOption: "USER_ENTERED",
      data: [
        { range: `'${INVOICES_TAB}'!A1:R1`, values: [[...INVOICE_SHEET_HEADERS]] },
        { range: `'${SUMMARY_TAB}'!A1:F${summaryRows.length}`, values: summaryRows },
      ],
    }),
    signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
  });
  if (!valuesRes.ok) {
    throw new Error(`Sheets header initialization failed (${valuesRes.status})`);
  }

  await applyLedgerSheetStyling(accessToken, spreadsheetId).catch((err) => {
    console.error("[google-sheets] initial sheet styling failed:", err);
  });

  return {
    spreadsheetId,
    spreadsheetUrl:
      created.spreadsheetUrl ??
      `https://docs.google.com/spreadsheets/d/${spreadsheetId}`,
  };
};

export const upsertInvoiceSheetRow = async (
  accessToken: string,
  spreadsheetId: string,
  invoice: StoredInvoice,
): Promise<{ rowNumber: number; previousValues: Array<string | number> | null }> => {
  const colRes = await fetch(
    `${SHEETS_API}/${spreadsheetId}/values/${encodeURIComponent(`'${INVOICES_TAB}'!A2:A`)}`,
    {
      headers: { authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
    },
  );
  if (!colRes.ok) throw new Error(`Sheets read failed (${colRes.status})`);
  const colData = (await colRes.json()) as { values?: string[][] };
  const ids = (colData.values ?? []).map((r) => r[0] ?? "");
  let existingIdx = ids.findIndex((id) => id === invoice.id);
  if (
    existingIdx < 0 &&
    invoice.sheetRowNumber &&
    invoice.sheetRowNumber >= 2 &&
    !(ids[invoice.sheetRowNumber - 2] ?? "").trim() &&
    invoice.id.startsWith("sheet-row-")
  ) {
    existingIdx = invoice.sheetRowNumber - 2;
  }
  const newRow = invoiceToRow(invoice);

  if (existingIdx >= 0) {
    const rowNumber = existingIdx + 2;
    const range = `'${INVOICES_TAB}'!A${rowNumber}:R${rowNumber}`;
    let previousValues: Array<string | number> | null = null;
    const prevRes = await fetch(
      `${SHEETS_API}/${spreadsheetId}/values/${encodeURIComponent(range)}?valueRenderOption=UNFORMATTED_VALUE`,
      {
        headers: { authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
      },
    );
    if (prevRes.ok) {
      const prevData = (await prevRes.json()) as { values?: Array<Array<string | number>> };
      previousValues = prevData.values?.[0] ?? null;
    }
    const updUrl = `${SHEETS_API}/${spreadsheetId}/values/${encodeURIComponent(range)}?valueInputOption=RAW`;
    const updInit = {
      method: "PUT",
      headers: {
        authorization: `Bearer ${accessToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ values: [newRow] }),
      signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
    };
    let updRes = await fetch(updUrl, updInit);
    if (updRes.status === 400 && (await ensureVendorEmailColumn(accessToken, spreadsheetId))) {
      updRes = await fetch(updUrl, updInit);
    }
    if (!updRes.ok) throw new Error(`Sheets update failed (${updRes.status})`);
    return { rowNumber, previousValues };
  }

  const appUrl = `${SHEETS_API}/${spreadsheetId}/values/${encodeURIComponent(`'${INVOICES_TAB}'!A:R`)}:append?valueInputOption=RAW&insertDataOption=OVERWRITE`;
  const appInit = {
    method: "POST",
    headers: {
      authorization: `Bearer ${accessToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ values: [newRow] }),
    signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
  };
  let appRes = await fetch(appUrl, appInit);
  if (appRes.status === 400 && (await ensureVendorEmailColumn(accessToken, spreadsheetId))) {
    appRes = await fetch(appUrl, appInit);
  }
  if (!appRes.ok) throw new Error(`Sheets append failed (${appRes.status})`);
  const appData = (await appRes.json()) as {
    updates?: { updatedRange?: string };
  };
  const match = /!A(\d+):/.exec(appData.updates?.updatedRange ?? "");
  return { rowNumber: match ? Number(match[1]) : ids.length + 2, previousValues: null };
};

export const restoreSheetRow = async (
  accessToken: string,
  spreadsheetId: string,
  rowNumber: number,
  previousValues: Array<string | number> | null,
): Promise<void> => {
  const range = `'${INVOICES_TAB}'!A${rowNumber}:R${rowNumber}`;
  if (previousValues) {
    await fetch(
      `${SHEETS_API}/${spreadsheetId}/values/${encodeURIComponent(range)}?valueInputOption=RAW`,
      {
        method: "PUT",
        headers: {
          authorization: `Bearer ${accessToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ values: [previousValues] }),
        signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
      },
    ).catch(() => {});
  } else {
    await fetch(
      `${SHEETS_API}/${spreadsheetId}/values/${encodeURIComponent(range)}:clear`,
      {
        method: "POST",
        headers: { authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
      },
    ).catch(() => {});
  }
};

export const deleteInvoiceSheetRow = async (
  accessToken: string,
  spreadsheetId: string,
  invoiceId: string,
  sheetRowNumber?: number,
): Promise<boolean> => {
  const colRes = await fetch(
    `${SHEETS_API}/${spreadsheetId}/values/${encodeURIComponent(`'${INVOICES_TAB}'!A2:A`)}`,
    {
      headers: { authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
    },
  );
  if (!colRes.ok) throw new Error(`Sheets read failed (${colRes.status})`);
  const colData = (await colRes.json()) as { values?: string[][] };
  const ids = (colData.values ?? []).map((r) => r[0] ?? "");
  let existingIdx = ids.findIndex((id) => id === invoiceId);
  if (
    existingIdx < 0 &&
    sheetRowNumber &&
    sheetRowNumber >= 2 &&
    sheetRowNumber - 2 < ids.length &&
    !(ids[sheetRowNumber - 2] ?? "").trim() &&
    invoiceId.startsWith("sheet-row-")
  ) {
    existingIdx = sheetRowNumber - 2;
  }
  if (existingIdx < 0) return false;

  const metaRes = await fetch(
    `${SHEETS_API}/${spreadsheetId}?fields=sheets.properties(sheetId,title)`,
    {
      headers: { authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
    },
  );
  if (!metaRes.ok) throw new Error(`Sheets metadata read failed (${metaRes.status})`);
  const meta = (await metaRes.json()) as {
    sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
  };
  const targetSheet = meta.sheets?.find((s) => s.properties?.title === INVOICES_TAB);
  const sheetId = targetSheet?.properties?.sheetId;
  if (typeof sheetId !== "number") {
    throw new Error(`Could not resolve sheetId for ${INVOICES_TAB}`);
  }

  const delRes = await fetch(`${SHEETS_API}/${spreadsheetId}:batchUpdate`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${accessToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      requests: [
        {
          deleteDimension: {
            range: {
              sheetId,
              dimension: "ROWS",
              startIndex: existingIdx + 1,
              endIndex: existingIdx + 2,
            },
          },
        },
      ],
    }),
    signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
  });
  if (!delRes.ok) throw new Error(`Sheets row delete failed (${delRes.status})`);
  return true;
};

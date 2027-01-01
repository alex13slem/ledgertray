import { corge } from "@corgelabs/corge";
import { DRIVE_ROOT_FOLDER, SHEET_TITLE_PREFIX } from "../config/brand";
import { accountStore } from "./account-store";
import type {
  AppLocale,
  LedgerPreviewData,
} from "@ledgertray/shared";
import {
  getWorkspaceName,
  type InvoiceStatus,
  type StoredInvoice,
} from "./demo-store";
import {
  deleteDriveFile,
  DRIVE_STATUS_FOLDERS,
  ensureStatusFolder,
  ensureWorkspaceRootFolder,
  moveDriveFile,
  trashDriveFile,
  uploadInvoiceToDrive,
} from "./google-drive";
import {
  exchangeCodeForTokens,
  fetchGoogleUserProfile,
  getValidGoogleAccessToken,
  isGoogleOAuthConfigured,
  verifySignedOAuthState,
  type GoogleUserProfile,
} from "./google-oauth";
import {
  applyLedgerSheetStyling,
  deleteInvoiceSheetRow,
  ensureWorkspaceSpreadsheet,
  INVOICES_TAB,
  LEDGER_SHEET_STYLE_VERSION,
  restoreSheetRow,
  SUMMARY_TAB,
  upsertInvoiceSheetRow,
} from "./google-sheets";
import { invalidateLedgerCache } from "./ledger-repository";

const safeFileSlug = (value: string): string =>
  value.replace(/[^a-zA-Z0-9._-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 64) ||
  "invoice";

const getMonthKey = (dateStr?: string): string =>
  dateStr && /^\d{4}-\d{2}/.test(dateStr)
    ? dateStr.slice(0, 7)
    : new Date().toISOString().slice(0, 7);

export const buildDriveFolderPath = (
  workspaceName: string,
  status: InvoiceStatus,
  monthKey: string,
  fileName: string,
): string =>
  `${DRIVE_ROOT_FOLDER}/${workspaceName}/${monthKey}/${DRIVE_STATUS_FOLDERS[status]}/${safeFileSlug(fileName)}`;

const resolveInvoiceTargetFileName = (invoice: StoredInvoice): string => {
  const existingName = invoice.driveFolderPath?.split("/").pop()?.trim();
  if (existingName) return existingName;
  return `${safeFileSlug(invoice.invoiceNumber)}_${safeFileSlug(invoice.vendorName)}.pdf`;
};

export type { LedgerPreviewData };

export const buildLedgerPreview = (
  workspaceId: string,
  invoices: StoredInvoice[],
): LedgerPreviewData => {
  const profile = accountStore.getProfile(workspaceId);
  const workspaceName = getWorkspaceName(workspaceId, profile.businessName);
  const google = accountStore.getGoogle(workspaceId);

  return {
    driveRootPath: `${DRIVE_ROOT_FOLDER}/${workspaceName}`,
    spreadsheetName: `${SHEET_TITLE_PREFIX} - ${workspaceName}`,
    invoicesTabName: INVOICES_TAB,
    summaryTabName: SUMMARY_TAB,
    isLive: Boolean(google),
    rootFolderUrl: google?.rootFolderUrl,
    spreadsheetUrl: google?.spreadsheetUrl,
    rows: invoices.map((inv) => ({
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      invoiceDate: inv.invoiceDate || inv.dueDate,
      dueDate: inv.dueDate,
      vendorName: inv.vendorName,
      supplierTaxId: inv.supplierTaxId,
      category: inv.category,
      currency: inv.currency,
      subtotalMillis: inv.subtotalMillis ?? inv.amountMillis,
      taxRateBps: inv.taxRateBps ?? 0,
      taxMillis: inv.taxMillis ?? 0,
      amountMillis: inv.amountMillis,
      status: inv.status,
      source: inv.source,
      driveFolderPath:
        inv.driveFolderPath ??
        (inv.driveFileId || inv.driveFileUrl
          ? buildDriveFolderPath(
              workspaceName,
              inv.status,
              getMonthKey(inv.invoiceDate || inv.dueDate),
              resolveInvoiceTargetFileName(inv),
            )
          : ""),
      driveFileUrl: inv.driveFileUrl,
    })),
  };
};

export const completeGoogleOAuth = async (
  code: string,
  stateToken: string,
  ctx?: typeof corge,
): Promise<{
  ok: boolean;
  locale: AppLocale;
  workspaceId?: string;
  user?: GoogleUserProfile;
  intent?: "signin" | "connect";
  returnTo?: string;
  error?: string;
}> => {
  const state = verifySignedOAuthState(stateToken);
  if (!state) return { ok: false, locale: "en", error: "INVALID_STATE" };
  if (!isGoogleOAuthConfigured()) {
    return { ok: false, locale: state.locale, error: "OAUTH_NOT_CONFIGURED" };
  }

  const tokens = await exchangeCodeForTokens(code);
  const user = await fetchGoogleUserProfile(tokens.accessToken);
  const workspaceId =
    state.intent === "connect" && state.workspaceId ? state.workspaceId : user.sub;
  await accountStore.hydrateWorkspace(workspaceId, ctx, { force: true });
  const existingProfile = accountStore.getProfile(workspaceId, state.locale);
  const workspaceName = getWorkspaceName(
    workspaceId,
    existingProfile.businessName === "My Workspace" ? user.name : existingProfile.businessName,
  );

  const root = await ensureWorkspaceRootFolder(tokens.accessToken, workspaceName);
  const sheet = await ensureWorkspaceSpreadsheet(tokens.accessToken, {
    workspaceName,
    rootFolderId: root.folderId,
  });

  accountStore.updateProfile(workspaceId, {
    email: user.email,
    name: user.name,
    picture: user.picture,
    businessName: workspaceName,
    locale: state.locale,
  });

  accountStore.setGoogle(workspaceId, {
    email: user.email,
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    expiresAtMs: Date.now() + tokens.expiresInSeconds * 1000,
    scopes: tokens.scopes,
    rootFolderId: root.folderId,
    rootFolderUrl: root.folderUrl,
    spreadsheetId: sheet.spreadsheetId,
    spreadsheetUrl: sheet.spreadsheetUrl,
    sheetStyleVersion: LEDGER_SHEET_STYLE_VERSION,
  });
  await accountStore.flush(workspaceId);
  invalidateLedgerCache(workspaceId);

  return {
    ok: true,
    locale: state.locale,
    workspaceId,
    user,
    intent: state.intent,
    returnTo: state.returnTo,
  };
};

export interface SyncRollbackState {
  driveFolderPath?: string;
  driveFileId?: string;
  driveFileUrl?: string;
  sheetRowNumber?: number;
  undo: () => Promise<void>;
}

const sheetWriteLocks = new Map<string, Promise<unknown>>();

const withSheetLock = async <T>(workspaceId: string, fn: () => Promise<T>): Promise<T> => {
  const prev = sheetWriteLocks.get(workspaceId) ?? Promise.resolve();
  const next = prev.catch(() => {}).then(fn);
  sheetWriteLocks.set(workspaceId, next);
  try {
    return await next;
  } finally {
    if (sheetWriteLocks.get(workspaceId) === next) {
      sheetWriteLocks.delete(workspaceId);
    }
  }
};

export const syncInvoiceUploadToGoogle = async (input: {
  tenantId: string;
  mode?: "live" | "demo";
  invoice: StoredInvoice;
  fileName?: string;
  mimeType?: string;
  contentBase64?: string;
}): Promise<SyncRollbackState> => {
  const profile = accountStore.getProfile(input.tenantId);
  const workspaceName = getWorkspaceName(input.tenantId, profile.businessName);
  const monthKey = getMonthKey(input.invoice.invoiceDate || input.invoice.dueDate);
  const hasFile = Boolean(input.contentBase64 && input.fileName && input.mimeType);
  const driveFileName = hasFile
    ? `${safeFileSlug(input.invoice.invoiceNumber)}_${safeFileSlug(input.fileName!)}`
    : undefined;
  const folderPath = driveFileName
    ? buildDriveFolderPath(
        workspaceName,
        input.invoice.status,
        monthKey,
        driveFileName,
      )
    : undefined;

  if (input.mode === "demo") {
    return { driveFolderPath: folderPath, undo: async () => {} };
  }

  const google = accountStore.getGoogle(input.tenantId);
  const accessToken = await getValidGoogleAccessToken(input.tenantId);
  if (!google || !accessToken) {
    if (input.mode === "live") {
      return corge.errors.httpError(
        422,
        "Connect your Google account before saving receipts.",
        "GOOGLE_NOT_CONNECTED",
      );
    }
    return { driveFolderPath: folderPath, undo: async () => {} };
  }

  return withSheetLock(input.tenantId, async () => {
    let uploaded: { fileId: string; webViewLink: string } | undefined;
    let resolvedFolderPath = folderPath;
    if (hasFile && driveFileName) {
      const targetFolder = await ensureStatusFolder(
        accessToken,
        google.rootFolderId,
        workspaceName,
        monthKey,
        input.invoice.status,
      );
      uploaded = await uploadInvoiceToDrive(accessToken, {
        folderId: targetFolder.folderId,
        fileName: driveFileName,
        mimeType: input.mimeType!,
        contentBase64: input.contentBase64!,
      });
      resolvedFolderPath = `${targetFolder.folderPath}/${driveFileName}`;
    }

    const enriched: StoredInvoice = {
      ...input.invoice,
      ...(uploaded
        ? {
            driveFileId: uploaded.fileId,
            driveFileUrl: uploaded.webViewLink,
            driveFolderPath: resolvedFolderPath,
          }
        : {}),
    };
    let sheetRes: { rowNumber: number; previousValues: Array<string | number> | null };
    try {
      sheetRes = await upsertInvoiceSheetRow(
        accessToken,
        google.spreadsheetId,
        enriched,
      );
      if ((google.sheetStyleVersion ?? 0) < LEDGER_SHEET_STYLE_VERSION) {
        await applyLedgerSheetStyling(accessToken, google.spreadsheetId)
          .then(async () => {
            accountStore.setGoogleSheetStyleVersion(input.tenantId, LEDGER_SHEET_STYLE_VERSION);
            await accountStore.flush(input.tenantId);
          })
          .catch(() => {});
      }
    } catch (err) {
      if (uploaded) {
        await deleteDriveFile(accessToken, uploaded.fileId).catch(() => {});
      }
      throw err;
    }
    invalidateLedgerCache(input.tenantId);

    return {
      driveFolderPath: resolvedFolderPath,
      driveFileId: uploaded?.fileId,
      driveFileUrl: uploaded?.webViewLink,
      sheetRowNumber: sheetRes.rowNumber,
      undo: async () => {
        await Promise.allSettled([
          uploaded ? deleteDriveFile(accessToken, uploaded.fileId) : Promise.resolve(),
          restoreSheetRow(
            accessToken,
            google.spreadsheetId,
            sheetRes.rowNumber,
            sheetRes.previousValues,
          ),
        ]);
        invalidateLedgerCache(input.tenantId);
      },
    };
  });
};

export const syncInvoiceUpdateToGoogle = async (
  workspaceId: string,
  invoice: StoredInvoice,
  mode?: "live" | "demo",
): Promise<void> => {
  if (mode === "demo") return;
  const google = accountStore.getGoogle(workspaceId);
  const accessToken = await getValidGoogleAccessToken(workspaceId);
  if (!google || !accessToken) {
    if (mode === "live") {
      return corge.errors.httpError(
        422,
        "Connect your Google account before updating receipts.",
        "GOOGLE_NOT_CONNECTED",
      );
    }
    return;
  }
  await withSheetLock(workspaceId, async () => {
    await upsertInvoiceSheetRow(accessToken, google.spreadsheetId, invoice);
    invalidateLedgerCache(workspaceId);
  });
};

export const syncDecisionToGoogle = async (input: {
  tenantId: string;
  mode?: "live" | "demo";
  invoice: StoredInvoice;
  decision: "approved" | "returned";
}): Promise<{
  driveFolderPath?: string;
  undo: () => Promise<void>;
}> => {
  const profile = accountStore.getProfile(input.tenantId);
  const workspaceName = getWorkspaceName(input.tenantId, profile.businessName);
  const monthKey = getMonthKey(input.invoice.invoiceDate || input.invoice.dueDate);
  const hasStoredFile = Boolean(input.invoice.driveFileId || input.invoice.driveFolderPath);
  const targetPath = hasStoredFile
    ? buildDriveFolderPath(
        workspaceName,
        input.decision,
        monthKey,
        resolveInvoiceTargetFileName(input.invoice),
      )
    : undefined;

  if (input.mode === "demo") {
    return { driveFolderPath: targetPath, undo: async () => {} };
  }

  const google = accountStore.getGoogle(input.tenantId);
  const accessToken = await getValidGoogleAccessToken(input.tenantId);
  if (!google || !accessToken) {
    if (input.mode === "live") {
      return corge.errors.httpError(
        422,
        "Connect your Google account before deciding receipts.",
        "GOOGLE_NOT_CONNECTED",
      );
    }
    return { driveFolderPath: targetPath, undo: async () => {} };
  }

  return withSheetLock(input.tenantId, async () => {
    let prevParentIds: string[] = [];
    if (input.invoice.driveFileId) {
      const dest = await ensureStatusFolder(
        accessToken,
        google.rootFolderId,
        workspaceName,
        monthKey,
        input.decision,
      );
      const moved = await moveDriveFile(
        accessToken,
        input.invoice.driveFileId,
        dest.folderId,
      );
      prevParentIds = moved.previousParentIds;
    }

    let sheetRes: { rowNumber: number; previousValues: Array<string | number> | null };
    try {
      sheetRes = await upsertInvoiceSheetRow(accessToken, google.spreadsheetId, {
        ...input.invoice,
        status: input.decision,
        driveFolderPath: targetPath,
      });
      if ((google.sheetStyleVersion ?? 0) < LEDGER_SHEET_STYLE_VERSION) {
        await applyLedgerSheetStyling(accessToken, google.spreadsheetId)
          .then(async () => {
            accountStore.setGoogleSheetStyleVersion(input.tenantId, LEDGER_SHEET_STYLE_VERSION);
            await accountStore.flush(input.tenantId);
          })
          .catch(() => {});
      }
    } catch (err) {
      if (input.invoice.driveFileId && prevParentIds[0]) {
        await moveDriveFile(accessToken, input.invoice.driveFileId, prevParentIds[0]).catch(() => {});
      }
      throw err;
    }
    invalidateLedgerCache(input.tenantId);

    return {
      driveFolderPath: targetPath,
      undo: async () => {
        await Promise.allSettled([
          input.invoice.driveFileId && prevParentIds[0]
            ? moveDriveFile(accessToken, input.invoice.driveFileId, prevParentIds[0])
            : Promise.resolve(),
          restoreSheetRow(
            accessToken,
            google.spreadsheetId,
            sheetRes.rowNumber,
            sheetRes.previousValues,
          ),
        ]);
        invalidateLedgerCache(input.tenantId);
      },
    };
  });
};

export const syncInvoiceDeleteToGoogle = async (
  tenantId: string,
  invoice: StoredInvoice,
  mode?: "live" | "demo",
): Promise<void> => {
  if (mode === "demo") return;
  const google = accountStore.getGoogle(tenantId);
  const accessToken = await getValidGoogleAccessToken(tenantId);
  if (!google || !accessToken) {
    if (mode === "live") {
      return corge.errors.httpError(
        422,
        "Connect your Google account before deleting receipts.",
        "GOOGLE_NOT_CONNECTED",
      );
    }
    return;
  }
  await withSheetLock(tenantId, async () => {
    await deleteInvoiceSheetRow(
      accessToken,
      google.spreadsheetId,
      invoice.id,
      invoice.sheetRowNumber,
    );
    try {
      if (invoice.driveFileId) {
        await trashDriveFile(accessToken, invoice.driveFileId);
      }
    } finally {
      invalidateLedgerCache(tenantId);
    }
  });
};

export const syncInvoiceReopenToGoogle = async (
  tenantId: string,
  updated: StoredInvoice,
  mode?: "live" | "demo",
): Promise<StoredInvoice> => {
  const profile = accountStore.getProfile(tenantId);
  const workspaceName = getWorkspaceName(tenantId, profile.businessName);
  const monthKey = getMonthKey(updated.invoiceDate || updated.dueDate);
  const hasStoredFile = Boolean(updated.driveFileId || updated.driveFolderPath);
  const targetPath = hasStoredFile
    ? buildDriveFolderPath(
        workspaceName,
        "in_review",
        monthKey,
        resolveInvoiceTargetFileName(updated),
      )
    : undefined;
  if (mode === "demo") {
    return { ...updated, status: "in_review", driveFolderPath: targetPath };
  }
  const google = accountStore.getGoogle(tenantId);
  const accessToken = await getValidGoogleAccessToken(tenantId);
  if (!google || !accessToken) {
    if (mode === "live") {
      return corge.errors.httpError(
        422,
        "Connect your Google account before reopening receipts.",
        "GOOGLE_NOT_CONNECTED",
      );
    }
    return { ...updated, status: "in_review", driveFolderPath: targetPath };
  }
  return withSheetLock(tenantId, async () => {
    let prevParentIds: string[] = [];
    if (updated.driveFileId) {
      const dest = await ensureStatusFolder(
        accessToken,
        google.rootFolderId,
        workspaceName,
        monthKey,
        "in_review",
      );
      const moved = await moveDriveFile(
        accessToken,
        updated.driveFileId,
        dest.folderId,
      );
      prevParentIds = moved.previousParentIds;
    }
    const reopened: StoredInvoice = {
      ...updated,
      status: "in_review",
      driveFolderPath: targetPath,
    };
    try {
      await upsertInvoiceSheetRow(accessToken, google.spreadsheetId, reopened);
    } catch (err) {
      if (updated.driveFileId && prevParentIds[0]) {
        await moveDriveFile(accessToken, updated.driveFileId, prevParentIds[0]).catch(() => {});
      }
      throw err;
    }
    invalidateLedgerCache(tenantId);
    return reopened;
  });
};

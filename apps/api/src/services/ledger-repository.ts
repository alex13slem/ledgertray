import { LRUCache } from "lru-cache";
import { accountStore } from "./account-store";
import type { WorkspaceMode } from "./demo-auth";
import { demoStore, getWorkspaceName, type StoredInvoice } from "./demo-store";
import { getValidGoogleAccessToken } from "./google-oauth";
import { readInvoicesFromSheet } from "./google-sheets";

const SHEET_CACHE_TTL_MS = 15_000;
const liveCache = new LRUCache<string, StoredInvoice[]>({
  max: 500,
  ttl: SHEET_CACHE_TTL_MS,
});

export const invalidateLedgerCache = (workspaceId: string): void => {
  liveCache.delete(workspaceId);
};

export interface LedgerListResult {
  invoices: StoredInvoice[];
  source: "demo" | "google_sheets" | "unconnected";
  requiresGoogleConnect: boolean;
}

/**
 * Customer-owned database layer:
 * - Demo mode (`mode === "demo"`) reads/writes isolated in-memory sample receipts.
 * - Live mode (`mode === "live"`) treats the user's connected Google Sheet as the
 *   primary database and never mixes demo receipts into a customer's account.
 */
export const listWorkspaceInvoices = async (
  workspaceId: string,
  mode: WorkspaceMode,
  options?: { fresh?: boolean },
): Promise<LedgerListResult> => {
  if (mode === "demo") {
    return {
      invoices: demoStore.listByTenant(workspaceId),
      source: "demo",
      requiresGoogleConnect: false,
    };
  }

  const google = accountStore.getGoogle(workspaceId);
  const accessToken = await getValidGoogleAccessToken(workspaceId);
  if (!google || !accessToken) {
    return {
      invoices: [],
      source: "unconnected",
      requiresGoogleConnect: true,
    };
  }

  const cached = !options?.fresh ? liveCache.get(workspaceId) : undefined;
  if (cached) {
    return {
      invoices: cached.map((i) => structuredClone(i)),
      source: "google_sheets",
      requiresGoogleConnect: false,
    };
  }

  const profile = accountStore.getProfile(workspaceId);
  const workspaceName = getWorkspaceName(workspaceId, profile.businessName);
  const invoices = await readInvoicesFromSheet(
    accessToken,
    google.spreadsheetId,
    workspaceId,
    workspaceName,
  );
  liveCache.set(workspaceId, invoices);
  return {
    invoices: invoices.map((i) => structuredClone(i)),
    source: "google_sheets",
    requiresGoogleConnect: false,
  };
};

export const getWorkspaceInvoiceById = async (
  workspaceId: string,
  mode: WorkspaceMode,
  invoiceId: string,
): Promise<StoredInvoice | undefined> => {
  if (mode === "demo") {
    return demoStore.getById(invoiceId, workspaceId);
  }
  const { invoices } = await listWorkspaceInvoices(workspaceId, mode, { fresh: true });
  return invoices.find((inv) => inv.id === invoiceId);
};

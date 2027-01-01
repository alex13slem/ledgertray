import { DEMO_TENANTS } from "@ledgertray/shared";
import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import {
  fetchAutomationsStatus,
  fetchBillingStatus,
  fetchConnectionsStatus,
  fetchEmailPreferences,
  fetchInvoices,
  fetchMessagingStatus,
  fetchSession,
  fetchWorkspaceSettings,
  type AuthContext,
} from "./api";

export const LIVE_AUTH_CONTEXT: AuthContext = {
  mode: "live",
  role: "manager",
  tenantId: DEMO_TENANTS.northstar,
};

const authScopeKey = (auth: AuthContext) =>
  auth.mode === "demo"
    ? (["demo", auth.role, auth.tenantId] as const)
    : (["live", "session"] as const);

export const workbenchKeys = {
  all: ["ledgertray"] as const,
  session: () => ["ledgertray", "session"] as const,
  invoices: (auth: AuthContext) =>
    ["ledgertray", "invoices", ...authScopeKey(auth)] as const,
  connections: (auth: AuthContext) =>
    ["ledgertray", "connections", ...authScopeKey(auth)] as const,
  settings: (auth: AuthContext) =>
    ["ledgertray", "settings", ...authScopeKey(auth)] as const,
  billing: (auth: AuthContext) =>
    ["ledgertray", "billing", ...authScopeKey(auth)] as const,
  messaging: (auth: AuthContext) =>
    ["ledgertray", "messaging", ...authScopeKey(auth)] as const,
  automations: (auth: AuthContext) =>
    ["ledgertray", "automations", ...authScopeKey(auth)] as const,
  emails: (auth: AuthContext) =>
    ["ledgertray", "emails", ...authScopeKey(auth)] as const,
  accountantExportPrefix: (auth: AuthContext) =>
    ["ledgertray", "accountant-export", ...authScopeKey(auth)] as const,
  accountantExport: (
    auth: AuthContext,
    fromDate: string,
    toDate: string,
    status: "approved" | "all",
  ) =>
    [
      "ledgertray",
      "accountant-export",
      ...authScopeKey(auth),
      fromDate,
      toDate,
      status,
    ] as const,
};

export const workbenchQueries = {
  session: () =>
    queryOptions({
      queryKey: workbenchKeys.session(),
      queryFn: ({ signal }) => fetchSession(signal),
      staleTime: 30_000,
    }),

  invoices: (auth: AuthContext) =>
    queryOptions({
      queryKey: workbenchKeys.invoices(auth),
      queryFn: ({ signal }) => fetchInvoices(auth, signal),
      placeholderData: keepPreviousData,
    }),

  connections: (auth: AuthContext) =>
    queryOptions({
      queryKey: workbenchKeys.connections(auth),
      queryFn: ({ signal }) => fetchConnectionsStatus(auth, signal),
    }),

  settings: (auth: AuthContext) =>
    queryOptions({
      queryKey: workbenchKeys.settings(auth),
      queryFn: ({ signal }) => fetchWorkspaceSettings(auth, signal),
    }),

  billing: (auth: AuthContext) =>
    queryOptions({
      queryKey: workbenchKeys.billing(auth),
      queryFn: ({ signal }) => fetchBillingStatus(auth, signal),
    }),

  messaging: (auth: AuthContext) =>
    queryOptions({
      queryKey: workbenchKeys.messaging(auth),
      queryFn: ({ signal }) => fetchMessagingStatus(auth, signal),
    }),

  automations: (auth: AuthContext) =>
    queryOptions({
      queryKey: workbenchKeys.automations(auth),
      queryFn: ({ signal }) => fetchAutomationsStatus(auth, signal),
    }),

  emails: (auth: AuthContext) =>
    queryOptions({
      queryKey: workbenchKeys.emails(auth),
      queryFn: ({ signal }) => fetchEmailPreferences(auth, signal),
    }),
};

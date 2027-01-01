import type { QueryClient } from "@tanstack/react-query";
import { headers } from "next/headers";
import { getApiUpstreamBase } from "@/lib/api-upstream";
import {
  ApiError,
  type ConnectionsStatusResponse,
  type InvoicesResponse,
  type SessionResponse,
  type WorkspaceSettingsResponse,
} from "./api";
import { LIVE_AUTH_CONTEXT, workbenchKeys } from "./queries";

async function serverFetchJson<T>(
  path: string,
  cookieHeader: string,
): Promise<T> {
  const url = `${getApiUpstreamBase()}/api/${path}`;
  const res = await fetch(url, {
    method: "GET",
    headers: cookieHeader ? { cookie: cookieHeader } : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(4_000),
  });

  let payload: unknown = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }

  if (!res.ok) {
    const rec =
      payload && typeof payload === "object"
        ? (payload as Record<string, unknown>)
        : {};
    const errObj = rec.error;
    const code =
      errObj && typeof errObj === "object" && "code" in errObj
        ? String((errObj as { code?: unknown }).code ?? "REQUEST_FAILED")
        : String(rec.code ?? "REQUEST_FAILED");
    const message =
      errObj && typeof errObj === "object" && "message" in errObj
        ? String((errObj as { message?: unknown }).message ?? res.statusText)
        : res.statusText || "Request failed";
    throw new ApiError(res.status, code, message);
  }

  return payload as T;
}

/**
 * Prefetches session and (when authenticated) initial live workspace data on the server
 * so `/[locale]/app` renders without an initial client loading spinner.
 * `prefetchQuery` intentionally swallows errors so offline/unreachable APIs fall back cleanly on the client.
 */
export async function prefetchLiveAppQueries(
  queryClient: QueryClient,
): Promise<void> {
  const cookieHeader = (await headers()).get("cookie") ?? "";

  await queryClient.prefetchQuery({
    queryKey: workbenchKeys.session(),
    queryFn: () => serverFetchJson<SessionResponse>("session", cookieHeader),
    staleTime: 30_000,
  });

  const session = queryClient.getQueryData<SessionResponse>(
    workbenchKeys.session(),
  );
  if (!session?.authenticated) return;

  await Promise.all([
    queryClient.prefetchQuery({
      queryKey: workbenchKeys.invoices(LIVE_AUTH_CONTEXT),
      queryFn: () =>
        serverFetchJson<InvoicesResponse>("invoices", cookieHeader),
    }),
    queryClient.prefetchQuery({
      queryKey: workbenchKeys.connections(LIVE_AUTH_CONTEXT),
      queryFn: () =>
        serverFetchJson<ConnectionsStatusResponse>(
          "connections/status",
          cookieHeader,
        ),
    }),
    queryClient.prefetchQuery({
      queryKey: workbenchKeys.settings(LIVE_AUTH_CONTEXT),
      queryFn: () =>
        serverFetchJson<WorkspaceSettingsResponse>(
          "workspace/settings",
          cookieHeader,
        ),
    }),
  ]);
}

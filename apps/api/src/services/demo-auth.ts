import { corge } from "@corgelabs/corge";

export { DEMO_TENANTS, type DemoTenantId } from "@ledgertray/shared";
export type DemoRole = "client" | "manager" | "admin";
export type WorkspaceMode = "demo" | "live";

export const isDeployedEnv = (): boolean =>
  Boolean(
    process.env.K_SERVICE ||
      process.env.FUNCTION_TARGET ||
      process.env.GCP_PROJECT ||
      process.env.GCLOUD_PROJECT ||
      process.env.GOOGLE_CLOUD_PROJECT ||
      process.env.FIREBASE_CONFIG ||
      process.env.NODE_ENV === "production",
  );

export const isDemoAllowed = (): boolean =>
  isDeployedEnv()
    ? process.env.LEDGERTRAY_ENABLE_DEMO === "true"
    : process.env.LEDGERTRAY_DISABLE_DEMO !== "true";

export const isLiveGcp = Boolean(
  process.env.K_SERVICE ||
    process.env.FUNCTION_TARGET ||
    process.env.GCP_PROJECT ||
    process.env.GCLOUD_PROJECT ||
    process.env.GOOGLE_CLOUD_PROJECT ||
    process.env.FIREBASE_CONFIG,
);

export const getCallerMode = (
  callerAuth: corge.types.CallerAuthInfo,
): WorkspaceMode =>
  callerAuth.metadata?.mode === "live" ? "live" : "demo";

export const getCallerWorkspaceId = (
  callerAuth: corge.types.CallerAuthInfo,
): string => {
  const ws = callerAuth.metadata?.workspaceId;
  if (typeof ws === "string" && ws.trim()) return ws.trim();
  const tenant = callerAuth.metadata?.tenantId;
  if (typeof tenant === "string" && tenant.trim()) return tenant.trim();
  if (callerAuth.userId?.trim()) return callerAuth.userId.trim();
  return corge.errors.httpError(401, "Missing workspace context", "UNAUTHORIZED");
};

export const getCallerTenant = (
  callerAuth: corge.types.CallerAuthInfo,
): string => getCallerWorkspaceId(callerAuth);

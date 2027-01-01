import { createHmac, timingSafeEqual } from "node:crypto";
import { parseCookie, stringifySetCookie } from "cookie";
import { corge } from "@corgelabs/corge";
import { isBaseDemoWorkspaceId, isDemoWorkspaceId, parseDemoTenantHeader } from "@ledgertray/shared";
import { accountStore } from "./account-store";
import { hashToken, hashesEqual } from "./account-types";
import { DEMO_TENANTS, isDemoAllowed, isDeployedEnv } from "./demo-auth";
import { resolveWorkspaceBilling } from "./entitlements";
import { getClientIp, isRateLimited } from "./rate-limit";

export const SESSION_COOKIE_NAME = "lt_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export interface SessionPayload {
  userId: string;
  email: string;
  name: string;
  picture?: string;
  exp: number;
}

const getSessionSecret = (): Buffer => {
  const secret =
    process.env.APP_SESSION_SECRET?.trim() ||
    process.env.APP_ENCRYPTION_KEY?.trim();
  if (!secret && isDeployedEnv()) {
    throw new Error("APP_SESSION_SECRET or APP_ENCRYPTION_KEY is required in production.");
  }
  const base = secret || "ledgertray-local-dev-session-secret";
  return createHmac("sha256", base).update("lt-session-v1").digest();
};

const sign = (encoded: string): string =>
  createHmac("sha256", getSessionSecret()).update(encoded).digest("base64url");

export const createSessionToken = (
  input: Omit<SessionPayload, "exp">,
): string => {
  const payload: SessionPayload = {
    ...input,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  return `${encoded}.${sign(encoded)}`;
};

export const verifySessionToken = (token: string): SessionPayload | null => {
  const dot = token.indexOf(".");
  if (dot <= 0) return null;
  const encoded = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!encoded || !sig) return null;

  const expected = sign(encoded);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as SessionPayload;
    if (!parsed?.userId || !parsed?.email || typeof parsed.exp !== "number") {
      return null;
    }
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
};

export const readCookie = (
  cookieHeader: string | undefined,
  name: string,
): string | undefined => {
  if (!cookieHeader) return undefined;
  try {
    return parseCookie(cookieHeader)[name];
  } catch {
    return undefined;
  }
};

export const getCookieDomain = (): string | undefined => {
  const raw = process.env.COOKIE_DOMAIN?.trim();
  if (!raw || !/^\.?[a-z0-9.-]+\.[a-z]{2,}$/i.test(raw)) return undefined;
  return raw;
};

export const buildSessionSetCookie = (token: string): string => {
  const domain = getCookieDomain();
  return stringifySetCookie({
    name: SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
    secure: isDeployedEnv(),
    ...(domain ? { domain } : {}),
  });
};

export const buildSessionClearCookie = (): string => {
  const domain = getCookieDomain();
  return stringifySetCookie({
    name: SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    secure: isDeployedEnv(),
    ...(domain ? { domain } : {}),
  });
};

const VALID_ROLES = new Set(["client", "manager", "admin"]);

export const LIVE_USER_SCOPES = [
  "invoices:read",
  "invoices:submit",
  "invoices:decide",
] as const;

export const DEMO_ROLE_SCOPES: Record<"client" | "manager" | "admin", readonly string[]> = {
  client: ["invoices:read", "invoices:submit"],
  manager: ["invoices:read", "invoices:submit", "invoices:decide"],
  admin: ["invoices:read", "invoices:submit", "invoices:decide", "demo:reset"],
};

const isMcpPath = (rawPath: string): boolean =>
  rawPath === "/mcp" ||
  rawPath === "/api/mcp" ||
  rawPath.startsWith("/mcp/") ||
  rawPath.startsWith("/api/mcp/");

const matchesEnvDemoMcpToken = (rawToken: string): boolean => {
  const configured = process.env.LEDGERTRAY_MCP_DEMO_READONLY_TOKEN?.trim();
  if (!configured || !configured.startsWith("lt_mcp_")) return false;
  return hashesEqual(hashToken(rawToken), hashToken(configured));
};

/**
 * Unified app-level CallerAuthResolver for @corgelabs/corge v5.3.0.
 * Priority:
 *  1) Personal MCP Bearer token (`Authorization: Bearer lt_mcp_...`)
 *  2) Signed Google session cookie (live customer workspace)
 *  3) Explicit demo headers (`x-demo-mode: true` or `x-demo-role` + `x-demo-tenant`) — blocked on /api/mcp
 *  4) null (falls back to Corge standard auth / 401)
 */
export const ledgertrayAuthResolver: corge.types.CallerAuthResolver = async ({ c }) => {
  const authHeader = c.req.header("authorization")?.trim() ?? "";
  if (authHeader.toLowerCase().startsWith("bearer lt_mcp_")) {
    if (!isMcpPath(c.req.path)) {
      return corge.errors.httpError(
        401,
        "MCP tokens can only be used with /api/mcp.",
        "INVALID_MCP_TOKEN",
      );
    }
    if (isRateLimited(`mcp-ip:${getClientIp(c)}`, 120, 60 * 1000)) {
      return corge.errors.httpError(
        429,
        "Too many MCP requests. Please wait a minute.",
        "RATE_LIMITED",
      );
    }
    const rawToken = authHeader.slice("bearer ".length).trim();
    if (matchesEnvDemoMcpToken(rawToken)) {
      if (!isDemoAllowed()) {
        return corge.errors.httpError(
          401,
          "Invalid or revoked MCP access token.",
          "INVALID_MCP_TOKEN",
        );
      }
      if (isRateLimited("mcp-tok:env-demo-readonly", 60, 60 * 1000)) {
        return corge.errors.httpError(
          429,
          "Too many MCP requests. Please wait a minute.",
          "RATE_LIMITED",
        );
      }
      return {
        kind: "user",
        userId: `mcp:env-demo-readonly@${DEMO_TENANTS.northstar}`,
        role: "user",
        provider: "ledgertray-mcp",
        scopes: ["invoices:read"],
        metadata: {
          workspaceId: DEMO_TENANTS.northstar,
          tenantId: DEMO_TENANTS.northstar,
          mode: "demo",
          mcpTokenId: "env-demo-readonly",
          mcpScope: "read",
          immutableDemoSnapshot: true,
        },
      };
    }
    const resolved = await accountStore.resolveMcpTokenAsync(rawToken, corge);
    if (!resolved) {
      return corge.errors.httpError(
        401,
        "Invalid or revoked MCP access token.",
        "INVALID_MCP_TOKEN",
      );
    }
    if (isRateLimited(`mcp-tok:${resolved.tokenId}`, 120, 60 * 1000)) {
      return corge.errors.httpError(
        429,
        "Too many MCP requests. Please wait a minute.",
        "RATE_LIMITED",
      );
    }
    const isDemoWorkspace = isDemoWorkspaceId(resolved.workspaceId);
    if (isDemoWorkspace && !isDemoAllowed()) {
      return corge.errors.httpError(
        401,
        "Invalid or revoked MCP access token.",
        "INVALID_MCP_TOKEN",
      );
    }
    if (!isDemoWorkspace) {
      const billing = await resolveWorkspaceBilling(
        corge,
        resolved.workspaceId,
        "live",
      );
      if (!billing.entitlements.mcpAccess) {
        return corge.errors.httpError(
          403,
          "MCP access requires LedgerTray Pro.",
          "PRO_REQUIRED",
        );
      }
    }
    accountStore.touchMcpToken(resolved.workspaceId, resolved.tokenId);
    const scopes =
      resolved.scope === "read_write"
        ? ["invoices:read", "invoices:decide"]
        : ["invoices:read"];
    return {
      kind: "user",
      userId: `mcp:${resolved.tokenId}@${resolved.workspaceId}`,
      role: "user",
      provider: "ledgertray-mcp",
      scopes,
      metadata: {
        workspaceId: resolved.workspaceId,
        tenantId: resolved.workspaceId,
        mode: isDemoWorkspace ? "demo" : "live",
        mcpTokenId: resolved.tokenId,
        mcpScope: resolved.scope,
      },
    };
  }

  if (isMcpPath(c.req.path)) {
    return corge.errors.httpError(
      401,
      "MCP access requires a personal Bearer token.",
      "MCP_TOKEN_REQUIRED",
    );
  }

  const cookieHeader = c.req.header("cookie");
  const token = readCookie(cookieHeader, SESSION_COOKIE_NAME);
  if (token) {
    const session = verifySessionToken(token);
    if (session) {
      if (!SAFE_METHODS.has(c.req.method.toUpperCase())) {
        corge.internals.context.enforceCookieCsrf(c);
      }
      await accountStore.hydrateWorkspace(session.userId, corge);
      return {
        kind: "user",
        userId: session.userId,
        role: "user",
        provider: "google-session",
        scopes: [...LIVE_USER_SCOPES],
        metadata: {
          workspaceId: session.userId,
          mode: "live",
          email: session.email,
          name: session.name,
          picture: session.picture ?? "",
        },
      };
    }
  }

  const demoMode = c.req.header("x-demo-mode")?.trim().toLowerCase() === "true";
  const roleHeader = c.req.header("x-demo-role")?.trim().toLowerCase();
  const tenantHeader = c.req.header("x-demo-tenant")?.trim().toLowerCase();

  if (demoMode || (roleHeader && tenantHeader)) {
    if (!isDemoAllowed()) return null;

    const demoRole = (roleHeader && VALID_ROLES.has(roleHeader)
      ? roleHeader
      : "manager") as "client" | "manager" | "admin";
    const tenantId = parseDemoTenantHeader(tenantHeader);
    const scopes =
      isDeployedEnv() && isBaseDemoWorkspaceId(tenantId)
        ? ["invoices:read"]
        : [...DEMO_ROLE_SCOPES[demoRole]];

    return {
      kind: "user",
      userId: `demo:${demoRole}@${tenantId}`,
      role: "user",
      provider: "ledgertray-demo",
      scopes,
      metadata: {
        workspaceId: tenantId,
        tenantId,
        mode: "demo",
        demoRole,
      },
    };
  }

  return null;
};

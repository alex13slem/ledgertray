import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { stringifySetCookie } from "cookie";
import { LRUCache } from "lru-cache";
import { accountStore } from "./account-store";
import { isDeployedEnv } from "./demo-auth";
import type { AppLocale } from "./demo-store";

export const OAUTH_NONCE_COOKIE_NAME = "lt_oauth_nonce";

export interface OAuthStatePayload {
  intent: "signin" | "connect";
  workspaceId?: string;
  locale: AppLocale;
  returnTo?: string;
  nonce: string;
  exp: number;
}

const STATE_TTL_MS = 10 * 60 * 1000;
const DRIVE_FILE_SCOPE = "https://www.googleapis.com/auth/drive.file";

const consumedNonces = new LRUCache<string, true>({
  max: 1000,
  ttl: STATE_TTL_MS,
});
const refreshInFlight = new Map<string, Promise<string | null>>();

const getStateSecret = (): Buffer => {
  const secret = process.env.APP_ENCRYPTION_KEY?.trim();
  if (!secret && isDeployedEnv()) {
    throw new Error("APP_ENCRYPTION_KEY is required in production.");
  }
  const base = secret || "ledgertray-local-dev-oauth-state";
  return createHmac("sha256", base).update("lt-oauth-state-v1").digest();
};

export const generateOAuthNonce = (): string =>
  randomBytes(16).toString("base64url");

const getCookieDomain = (): string | undefined => {
  const raw = process.env.COOKIE_DOMAIN?.trim();
  if (!raw || !/^\.?[a-z0-9.-]+\.[a-z]{2,}$/i.test(raw)) return undefined;
  return raw;
};

export const buildOAuthNonceSetCookie = (nonce: string): string => {
  const domain = getCookieDomain();
  return stringifySetCookie({
    name: OAUTH_NONCE_COOKIE_NAME,
    value: nonce,
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(STATE_TTL_MS / 1000),
    secure: isDeployedEnv(),
    ...(domain ? { domain } : {}),
  });
};

export const buildOAuthNonceClearCookie = (): string => {
  const domain = getCookieDomain();
  return stringifySetCookie({
    name: OAUTH_NONCE_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    secure: isDeployedEnv(),
    ...(domain ? { domain } : {}),
  });
};

export const noncesMatch = (a: string | undefined, b: string | undefined): boolean => {
  if (!a || !b) return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
};

export const consumeOAuthNonce = (nonce: string): boolean => {
  if (consumedNonces.has(nonce)) return false;
  consumedNonces.set(nonce, true);
  return true;
};

export const getGoogleRedirectUri = (): string =>
  process.env.GOOGLE_REDIRECT_URI?.trim() ||
  "http://localhost:3000/api/ledgertray/session/google/callback";

export const getWebBaseUrl = (): string =>
  (process.env.WEB_ORIGIN?.split(",")[0]?.trim() || "http://localhost:3000").replace(
    /\/+$/,
    "",
  );

export const getAppBaseUrl = (): string =>
  (process.env.APP_ORIGIN?.trim() || getWebBaseUrl()).replace(/\/+$/, "");

export const isAppSubdomainOrigin = (baseUrl = getAppBaseUrl()): boolean => {
  try {
    return new URL(baseUrl).hostname.toLowerCase().startsWith("app.");
  } catch {
    return false;
  }
};

export const getAppLocalePath = (locale: string): string =>
  isAppSubdomainOrigin() ? `/${locale}` : `/${locale}/app`;

export const getAppLocaleUrl = (locale: string, query?: string): string =>
  `${getAppBaseUrl()}${getAppLocalePath(locale)}${query ? `?${query}` : ""}`;

export const isGoogleOAuthConfigured = (): boolean =>
  Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim(),
  );

const signPayload = (encoded: string): string =>
  createHmac("sha256", getStateSecret()).update(encoded).digest("base64url");

export const createSignedOAuthState = (
  input: Omit<OAuthStatePayload, "exp">,
): string => {
  const payload: OAuthStatePayload = {
    ...input,
    exp: Date.now() + STATE_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return `${encoded}.${signPayload(encoded)}`;
};

export const verifySignedOAuthState = (
  stateToken: string,
): OAuthStatePayload | null => {
  const dot = stateToken.indexOf(".");
  if (dot <= 0) return null;
  const encoded = stateToken.slice(0, dot);
  const sig = stateToken.slice(dot + 1);
  if (!encoded || !sig) return null;

  const expected = signPayload(encoded);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as OAuthStatePayload;
    if (!parsed || typeof parsed.exp !== "number" || Date.now() > parsed.exp) {
      return null;
    }
    if (!parsed.locale || !parsed.nonce) return null;
    return parsed;
  } catch {
    return null;
  }
};

export const buildGoogleAuthUrl = (input: {
  intent: "signin" | "connect";
  workspaceId?: string;
  locale: AppLocale;
  returnTo?: string;
  nonce?: string;
}): { url: string; nonce: string } => {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() ?? "";
  const nonce = input.nonce ?? generateOAuthNonce();
  const scopes = [
    "openid",
    "email",
    "profile",
    DRIVE_FILE_SCOPE,
  ];
  const state = createSignedOAuthState({ ...input, nonce });
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getGoogleRedirectUri(),
    response_type: "code",
    scope: scopes.join(" "),
    access_type: "offline",
    prompt: "consent",
    state,
  });
  return {
    url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
    nonce,
  };
};

export interface GoogleTokenResponse {
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
  scopes: string[];
}

export interface GoogleUserProfile {
  sub: string;
  email: string;
  name: string;
  picture?: string;
}

export const exchangeCodeForTokens = async (
  code: string,
): Promise<GoogleTokenResponse> => {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID?.trim() ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET?.trim() ?? "",
      redirect_uri: getGoogleRedirectUri(),
      grant_type: "authorization_code",
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const text = await res.text();
  if (!res.ok) {
    console.error(`[oauth] token exchange failed (${res.status}):`, text.slice(0, 300));
    throw new Error(`Google token exchange failed (${res.status})`);
  }
  const data = JSON.parse(text) as {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
  };
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token ?? "",
    expiresInSeconds: data.expires_in ?? 3600,
    scopes: (data.scope ?? "").split(/\s+/).filter(Boolean),
  };
};

export const refreshGoogleAccessToken = async (
  refreshToken: string,
): Promise<{ accessToken: string; expiresInSeconds: number }> => {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: process.env.GOOGLE_CLIENT_ID?.trim() ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET?.trim() ?? "",
      grant_type: "refresh_token",
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const text = await res.text();
  if (!res.ok) {
    const err = new Error(`Google token refresh failed (${res.status})`) as Error & {
      status?: number;
      invalidGrant?: boolean;
    };
    err.status = res.status;
    err.invalidGrant = res.status === 400 || res.status === 401 || /invalid_grant/i.test(text);
    throw err;
  }
  const data = JSON.parse(text) as { access_token: string; expires_in?: number };
  return {
    accessToken: data.access_token,
    expiresInSeconds: data.expires_in ?? 3600,
  };
};

export const fetchGoogleUserProfile = async (
  accessToken: string,
): Promise<GoogleUserProfile> => {
  const res = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: { authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    throw new Error(`Google userinfo lookup failed (${res.status})`);
  }
  const data = (await res.json()) as {
    sub?: string;
    email?: string;
    name?: string;
    picture?: string;
  };
  if (!data.email) {
    throw new Error("Google userinfo response is missing an email address");
  }
  const email = data.email;
  return {
    sub: data.sub ? `google:${data.sub}` : `google:${email}`,
    email,
    name: data.name ?? email.split("@")[0] ?? "Google User",
    picture: data.picture,
  };
};

export const getValidGoogleAccessToken = async (
  workspaceId: string,
): Promise<string | null> => {
  const tokens = accountStore.getDecryptedGoogleTokens(workspaceId);
  if (!tokens) return null;

  if (Date.now() < tokens.expiresAtMs - 60_000) {
    return tokens.accessToken;
  }
  if (!tokens.refreshToken || !isGoogleOAuthConfigured()) {
    return null;
  }

  const existing = refreshInFlight.get(workspaceId);
  if (existing) return existing;

  const task = (async (): Promise<string | null> => {
    try {
      const refreshed = await refreshGoogleAccessToken(tokens.refreshToken);
      accountStore.updateGoogleTokens(
        workspaceId,
        refreshed.accessToken,
        Date.now() + refreshed.expiresInSeconds * 1000,
      );
      return refreshed.accessToken;
    } catch (err) {
      const info = err as { invalidGrant?: boolean };
      console.error("[oauth] refresh failed:", err instanceof Error ? err.message : err);
      if (info.invalidGrant) {
        accountStore.clearGoogle(workspaceId);
      }
      return null;
    } finally {
      refreshInFlight.delete(workspaceId);
    }
  })();

  refreshInFlight.set(workspaceId, task);
  return task;
};

export const revokeGoogleToken = async (token: string): Promise<void> => {
  const trimmed = token.trim();
  if (!trimmed) return;
  try {
    await fetch("https://oauth2.googleapis.com/revoke", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token: trimmed }),
      signal: AbortSignal.timeout(5_000),
    });
  } catch {
    // Best-effort revocation; expired tokens should not block GDPR account deletion.
  }
};

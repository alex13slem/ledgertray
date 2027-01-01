import { createHmac, timingSafeEqual } from "node:crypto";
import type { EmailLocale } from "@ledgertray/emails";
import { isDeployedEnv } from "./demo-auth";

export type EmailTokenPurpose = "confirm" | "unsubscribe";

export interface EmailActionTokenPayload {
  purpose: EmailTokenPurpose;
  email: string;
  locale: EmailLocale;
  workspaceId?: string;
  exp: number;
}

const CONFIRM_TTL_MS = 48 * 60 * 60 * 1000;
const UNSUBSCRIBE_TTL_MS = 365 * 24 * 60 * 60 * 1000;
const DEV_FALLBACK_SECRET = "ledgertray-local-dev-email-token-secret";
const VALID_LOCALES = new Set<EmailLocale>(["en", "de", "he", "ar", "es"]);

const resolveSigningSecret = (): string => {
  const configured = process.env.APP_SESSION_SECRET?.trim() ?? "";
  if (configured) return configured;
  if (!isDeployedEnv()) return DEV_FALLBACK_SECRET;
  throw new Error("APP_SESSION_SECRET is required to sign email action tokens.");
};

const sign = (body: string, purpose: EmailTokenPurpose): string =>
  createHmac("sha256", resolveSigningSecret())
    .update(`lt-email:${purpose}:${body}`, "utf8")
    .digest("base64url");

export const createEmailActionToken = (
  input: {
    purpose: EmailTokenPurpose;
    email: string;
    locale: EmailLocale;
    workspaceId?: string;
  },
  options?: { nowMs?: number },
): string => {
  const nowMs = options?.nowMs ?? Date.now();
  const ttl = input.purpose === "confirm" ? CONFIRM_TTL_MS : UNSUBSCRIBE_TTL_MS;
  const payload: EmailActionTokenPayload = {
    purpose: input.purpose,
    email: input.email.trim().toLowerCase(),
    locale: VALID_LOCALES.has(input.locale) ? input.locale : "en",
    ...(input.workspaceId ? { workspaceId: input.workspaceId } : {}),
    exp: nowMs + ttl,
  };
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = sign(body, input.purpose);
  return `${body}.${sig}`;
};

export const verifyEmailActionToken = (
  token: string | undefined,
  expectedPurpose: EmailTokenPurpose,
  options?: { nowMs?: number },
): EmailActionTokenPayload | null => {
  if (!token) return null;
  const trimmed = token.trim();
  const dot = trimmed.indexOf(".");
  if (dot <= 0 || dot >= trimmed.length - 1 || trimmed.indexOf(".", dot + 1) !== -1) {
    return null;
  }
  const body = trimmed.slice(0, dot);
  const providedSig = trimmed.slice(dot + 1);

  let expectedSig: string;
  try {
    expectedSig = sign(body, expectedPurpose);
  } catch {
    return null;
  }

  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const rec = parsed as Partial<EmailActionTokenPayload>;
  if (
    rec.purpose !== expectedPurpose ||
    typeof rec.email !== "string" ||
    !rec.email.includes("@") ||
    typeof rec.exp !== "number" ||
    !Number.isFinite(rec.exp) ||
    rec.exp <= (options?.nowMs ?? Date.now())
  ) {
    return null;
  }

  const locale: EmailLocale =
    rec.locale && VALID_LOCALES.has(rec.locale) ? rec.locale : "en";
  return {
    purpose: expectedPurpose,
    email: rec.email.trim().toLowerCase(),
    locale,
    ...(typeof rec.workspaceId === "string" && rec.workspaceId
      ? { workspaceId: rec.workspaceId }
      : {}),
    exp: rec.exp,
  };
};

import { corge, z } from "@corgelabs/corge";
import {
  countryCodeSchema,
  currencyCodeSchema,
} from "@config/collections";
import { TAX_PROFILES, TAX_PROFILE_LIST } from "@config/tax-profiles";
import { accountStore } from "../services/account-store";
import { recordAnalyticsEvent } from "../services/analytics";
import { sendWelcomeEmail } from "../services/email-dispatcher";
import { emailSubscribers } from "../services/email-subscribers";
import { invalidateBillingCache } from "../services/entitlements";
import { getInboundEmailAddress } from "../services/inbound-email";
import type { EmailLocale } from "@ledgertray/emails";
import { toPaymentCustomerId } from "@config/billing";
import { getCallerMode, getCallerWorkspaceId, isLiveGcp } from "../services/demo-auth";
import {
  buildGoogleAuthUrl,
  buildOAuthNonceClearCookie,
  buildOAuthNonceSetCookie,
  consumeOAuthNonce,
  getAppBaseUrl,
  getAppLocalePath,
  isGoogleOAuthConfigured,
  noncesMatch,
  OAUTH_NONCE_COOKIE_NAME,
  revokeGoogleToken,
  verifySignedOAuthState,
} from "../services/google-oauth";
import { completeGoogleOAuth } from "../services/google-workspace";
import { invalidateLedgerCache } from "../services/ledger-repository";
import { getClientIp, isRateLimited } from "../services/rate-limit";
import {
  buildSessionClearCookie,
  buildSessionSetCookie,
  createSessionToken,
  readCookie,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "../services/session-auth";
import { safeLocale } from "../services/validation";

const workspaceSettingsInput = z.strictObject({
  businessName: z.string().trim().min(1).max(120).optional(),
  businessTaxId: z.string().trim().max(80).optional(),
  countryCode: countryCodeSchema.optional(),
  vatRegistered: z.boolean().optional(),
  defaultCurrency: currencyCodeSchema.optional(),
});

const isSafeRelativePath = (p?: string): p is string =>
  Boolean(p && p.startsWith("/") && !p.startsWith("//") && !p.startsWith("/\\") && !/[\r\n]/.test(p));

const buildSafeGoogleRedirect = (
  returnTo: string | undefined,
  locale: string,
  status: string,
  extra?: Record<string, string>,
): string => {
  const baseUrl = getAppBaseUrl();
  const baseOrigin = new URL(baseUrl).origin;
  const fallback = getAppLocalePath(locale);
  const target = isSafeRelativePath(returnTo) ? returnTo : fallback;
  const url = new URL(target, baseUrl);
  if (url.origin !== baseOrigin) {
    const safeUrl = new URL(fallback, baseUrl);
    safeUrl.searchParams.set("google", status);
    if (extra) {
      for (const [k, v] of Object.entries(extra)) safeUrl.searchParams.set(k, v);
    }
    return safeUrl.toString();
  }
  url.searchParams.set("google", status);
  if (extra) {
    for (const [k, v] of Object.entries(extra)) url.searchParams.set(k, v);
  }
  return url.toString();
};

export const authRoutes = {
  "auth-session": corge.define.route({
    mode: "rest",
    method: "GET",
    path: "/session",
    auth: "public",
    description: "Inspect active Google sign-in session and OAuth configuration.",
    mcp: false,
    handler: async ({ c, corge: ctx }) => {
      const token = readCookie(c.req.header("cookie"), SESSION_COOKIE_NAME);
      const session = token ? verifySessionToken(token) : null;
      const oauthConfigured = isGoogleOAuthConfigured();
      if (!session) {
        return {
          authenticated: false,
          mode: "anon",
          googleOAuthConfigured: oauthConfigured,
          taxProfiles: TAX_PROFILE_LIST,
        };
      }
      await accountStore.hydrateWorkspace(session.userId, ctx);
      const profile = accountStore.getProfile(session.userId);
      const google = accountStore.getGoogle(session.userId);
      return {
        authenticated: true,
        mode: "live",
        googleOAuthConfigured: oauthConfigured,
        googleConnected: Boolean(google),
        user: {
          id: session.userId,
          email: session.email,
          name: session.name,
          picture: session.picture ?? "",
        },
        settings: profile,
        taxProfiles: TAX_PROFILE_LIST,
      };
    },
  }),

  "auth-google-start": corge.define.route({
    mode: "rest",
    method: "GET",
    path: "/session/google/start",
    auth: "public",
    description:
      "Start Google Sign-In + Google Drive/Sheets OAuth (non-sensitive drive.file scope only).",
    mcp: false,
    handler: ({ c, corge: ctx }) => {
      const ip = getClientIp(c);
      if (isRateLimited(`oauth-start:${ip}`, 20, 5 * 60 * 1000)) {
        return ctx.errors.httpError(
          429,
          "Too many sign-in attempts. Please wait a few minutes.",
          "RATE_LIMITED",
        );
      }
      if (!isGoogleOAuthConfigured()) {
        return ctx.errors.httpError(
          422,
          "Google sign-in is not configured on this server.",
          "GOOGLE_OAUTH_NOT_CONFIGURED",
        );
      }
      const locale = safeLocale(c.req.query("locale"));
      const intent =
        c.req.query("intent") === "connect" ? "connect" : "signin";
      const token = readCookie(c.req.header("cookie"), SESSION_COOKIE_NAME);
      const session = token ? verifySessionToken(token) : null;
      if (intent === "connect" && !session) {
        return ctx.errors.httpError(401, "Sign in first to connect Google.", "UNAUTHORIZED");
      }
      const rawReturn = c.req.query("returnTo");
      const returnTo = isSafeRelativePath(rawReturn) ? rawReturn : getAppLocalePath(locale);

      const { url, nonce } = buildGoogleAuthUrl({
        intent,
        workspaceId: session?.userId,
        locale,
        returnTo,
      });

      const response =
        c.req.query("redirect") === "1" ? c.redirect(url, 302) : c.json({ url }, 200);
      response.headers.append("set-cookie", buildOAuthNonceSetCookie(nonce));
      return response;
    },
  }),

  "auth-google-callback": corge.define.route({
    mode: "rest",
    method: "GET",
    path: "/session/google/callback",
    auth: "public",
    description:
      "Handle Google OAuth callback, create LedgerTray Drive folder & Sheet DB, issue signed session cookie.",
    mcp: false,
    handler: async ({ c, corge: ctx }) => {
      const clearNonce = buildOAuthNonceClearCookie();
      const state = c.req.query("state")?.trim();
      const oauthError = c.req.query("error")?.trim();
      if (oauthError) {
        const parsed = state ? verifySignedOAuthState(state) : null;
        const res = c.redirect(
          buildSafeGoogleRedirect(parsed?.returnTo, parsed?.locale ?? "en", "cancelled"),
          302,
        );
        res.headers.append("set-cookie", clearNonce);
        return res;
      }

      const code = c.req.query("code")?.trim();
      if (!code || !state) {
        const res = c.json(
          { error: { code: "INVALID_OAUTH_CALLBACK", message: "Missing OAuth code or signed state parameter." } },
          400,
        );
        res.headers.append("set-cookie", clearNonce);
        return res;
      }

      const verifiedState = verifySignedOAuthState(state);
      const cookieHeader = c.req.header("cookie");
      const nonceCookie = readCookie(cookieHeader, OAUTH_NONCE_COOKIE_NAME);
      if (
        !verifiedState ||
        !noncesMatch(nonceCookie, verifiedState.nonce) ||
        !consumeOAuthNonce(verifiedState.nonce)
      ) {
        const res = c.json(
          { error: { code: "INVALID_OAUTH_STATE", message: "Invalid or expired OAuth state." } },
          400,
        );
        res.headers.append("set-cookie", clearNonce);
        return res;
      }

      if (verifiedState.intent === "connect") {
        const sessionTokenCookie = readCookie(cookieHeader, SESSION_COOKIE_NAME);
        const activeSession = sessionTokenCookie ? verifySessionToken(sessionTokenCookie) : null;
        if (!activeSession || activeSession.userId !== verifiedState.workspaceId) {
          const res = c.json(
            { error: { code: "OAUTH_SESSION_MISMATCH", message: "Session mismatch for Google connection." } },
            403,
          );
          res.headers.append("set-cookie", clearNonce);
          return res;
        }
      }

      let result: Awaited<ReturnType<typeof completeGoogleOAuth>>;
      try {
        result = await completeGoogleOAuth(code, state, ctx);
      } catch (err) {
        console.error("[oauth] callback failed:", err);
        const res = c.redirect(
          buildSafeGoogleRedirect(verifiedState.returnTo, verifiedState.locale, "error", {
            reason: "oauth_failed",
          }),
          302,
        );
        res.headers.append("set-cookie", clearNonce);
        return res;
      }
      if (!result.ok || !result.workspaceId || !result.user) {
        const res = c.json(
          {
            error: {
              code: result.error ?? "INVALID_OAUTH_STATE",
              message: result.error ?? "Invalid or expired OAuth state.",
            },
          },
          400,
        );
        res.headers.append("set-cookie", clearNonce);
        return res;
      }

      const dest = buildSafeGoogleRedirect(result.returnTo, result.locale, "connected");
      recordAnalyticsEvent(
        ctx,
        verifiedState.intent === "connect" ? "auth_google_reconnected" : "auth_signin",
      );
      if (verifiedState.intent !== "connect" && result.user.email) {
        const currentProfile = accountStore.getProfile(result.workspaceId);
        if (!currentProfile.welcomeEmailSentAt) {
          accountStore.updateProfile(result.workspaceId, {
            welcomeEmailSentAt: new Date().toISOString(),
          });
          await accountStore.flush(result.workspaceId);
          const inboundToken = currentProfile.inboundEmailToken;
          void sendWelcomeEmail(ctx, {
            email: result.user.email,
            name: result.user.name,
            locale: result.locale as EmailLocale,
            inboundEmail: inboundToken ? getInboundEmailAddress(inboundToken) : undefined,
          }).catch((err) => {
            console.error("[emails] welcome email failed:", err);
          });
        }
      }
      const response = c.redirect(dest, 302);
      response.headers.append("set-cookie", clearNonce);
      if (verifiedState.intent !== "connect") {
        const sessionToken = createSessionToken({
          userId: result.workspaceId,
          email: result.user.email,
          name: result.user.name,
          picture: result.user.picture,
        });
        response.headers.append("set-cookie", buildSessionSetCookie(sessionToken));
      }
      return response;
    },
  }),

  "auth-logout": corge.define.route({
    mode: "rest",
    method: "POST",
    path: "/session/logout",
    auth: "public",
    description: "Clear the signed LedgerTray session cookie.",
    mcp: false,
    handler: ({ c, corge: ctx }) => {
      const token = readCookie(c.req.header("cookie"), SESSION_COOKIE_NAME);
      if (token && verifySessionToken(token)) {
        ctx.internals.context.enforceCookieCsrf(c);
      }
      const response = c.json({ ok: true }, 200);
      response.headers.append("set-cookie", buildSessionClearCookie());
      return response;
    },
  }),

  "workspace-settings-get": corge.define.route({
    mode: "rest",
    method: "GET",
    path: "/workspace/settings",
    auth: "user",
    scopes: ["invoices:read"],
    description: "Return active workspace country, tax profile, VAT toggle, and currency.",
    mcp: false,
    handler: ({ callerAuth }) => {
      const workspaceId = getCallerWorkspaceId(callerAuth);
      const profile = accountStore.getProfile(workspaceId);
      return {
        mode: getCallerMode(callerAuth),
        settings: profile,
        taxProfile: TAX_PROFILES[profile.countryCode],
        taxProfiles: TAX_PROFILE_LIST,
      };
    },
  }),

  "workspace-settings-update": corge.define.route({
    mode: "rest",
    method: "POST",
    path: "/workspace/settings",
    auth: "user",
    scopes: ["invoices:decide"],
    description: "Update workspace country profile, VAT registration toggle, currency, and business name.",
    mcp: false,
    input: workspaceSettingsInput,
    handler: async ({ input, callerAuth }) => {
      const workspaceId = getCallerWorkspaceId(callerAuth);
      const nextCountry = input.countryCode;
      const patch = {
        ...(input.businessName ? { businessName: input.businessName.trim() } : {}),
        ...(input.businessTaxId !== undefined
          ? { businessTaxId: input.businessTaxId.trim() || undefined }
          : {}),
        ...(nextCountry ? { countryCode: nextCountry } : {}),
        ...(typeof input.vatRegistered === "boolean"
          ? { vatRegistered: input.vatRegistered }
          : {}),
        ...(input.defaultCurrency
          ? { defaultCurrency: input.defaultCurrency }
          : nextCountry && nextCountry in TAX_PROFILES
            ? { defaultCurrency: TAX_PROFILES[nextCountry as keyof typeof TAX_PROFILES].defaultCurrency }
            : {}),
      };
      const updated = accountStore.updateProfile(workspaceId, patch);
      await accountStore.flush(workspaceId);
      return {
        ok: true,
        settings: updated,
        taxProfile: TAX_PROFILES[updated.countryCode],
      };
    },
  }),

  "account-delete": corge.define.route({
    mode: "rest",
    method: "POST",
    path: "/account/delete",
    auth: "user",
    scopes: ["invoices:decide"],
    description:
      "Self-service GDPR Art. 17 deletion: removes LedgerTray workspace data and revokes Google OAuth while leaving user Drive/Sheets files untouched.",
    mcp: false,
    input: z.strictObject({ confirm: z.literal("DELETE") }),
    handler: async ({ callerAuth, c, corge: ctx }) => {
      if (getCallerMode(callerAuth) !== "live") {
        return ctx.errors.httpError(
          403,
          "Account deletion is only available for signed-in workspaces.",
          "DEMO_ONLY",
        );
      }
      const workspaceId = getCallerWorkspaceId(callerAuth);
      const profile = accountStore.getProfile(workspaceId);
      const tokens = accountStore.getDecryptedGoogleTokens(workspaceId);

      if (tokens?.refreshToken) {
        await revokeGoogleToken(tokens.refreshToken);
      } else if (tokens?.accessToken) {
        await revokeGoogleToken(tokens.accessToken);
      }

      if (profile.email) {
        await emailSubscribers.deleteSubscriber(ctx, profile.email);
      }

      accountStore.resetWorkspace(workspaceId);
      await accountStore.flush(workspaceId);

      if (isLiveGcp) {
        try {
          const db = ctx.db.firestore();
          const paymentId = toPaymentCustomerId(workspaceId);
          const customerRef = db.collection("payment_customer").doc(paymentId);
          const custSnap = await customerRef.get();
          if (custSnap.exists) {
            await customerRef.set(
              {
                email: "[deleted]",
                name: "[deleted]",
                planId: "free",
                subscriptionStatus: "cancelled",
                cancelAtPeriodEnd: false,
                credits: 0,
                bonusAiTokens: 0,
                deleted: true,
                updatedAt: new Date(),
              },
              { merge: true },
            );
          }
          await db.collection("workspacePulse").doc(paymentId).delete().catch(() => {});
        } catch (err) {
          console.error("[account-delete] cleanup warning:", err);
        }
      }

      invalidateBillingCache(workspaceId);
      invalidateLedgerCache(workspaceId);
      recordAnalyticsEvent(ctx, "account_deleted");

      const res = c.json({ ok: true }, 200);
      res.headers.append("set-cookie", buildSessionClearCookie());
      return res;
    },
  }),
};

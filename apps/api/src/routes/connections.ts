import { corge, z } from "@corgelabs/corge";
import { accountStore, type ByokAiProvider } from "../services/account-store";
import { recordAnalyticsEvent, type AnalyticsMetricKey } from "../services/analytics";
import { AI_PROVIDER_DEFAULTS, testAiProviderKey } from "../services/ai-ocr-providers";
import { getCallerMode, getCallerTenant, isDeployedEnv } from "../services/demo-auth";
import {
  buildGoogleAuthUrl,
  buildOAuthNonceSetCookie,
  getAppLocalePath,
  getValidGoogleAccessToken,
  isGoogleOAuthConfigured,
} from "../services/google-oauth";
import {
  applyLedgerSheetStyling,
  LEDGER_SHEET_STYLE_VERSION,
} from "../services/google-sheets";
import { buildLedgerPreview } from "../services/google-workspace";
import { listWorkspaceInvoices } from "../services/ledger-repository";
import { getClientIp, isRateLimited } from "../services/rate-limit";
import { safeLocale } from "../services/validation";

const aiProviderSchema = z.enum(["gemini", "openai", "anthropic", "openrouter"]);

const saveAiInput = z.strictObject({
  provider: aiProviderSchema,
  apiKey: z.string().min(6).max(300),
  model: z.string().min(1).max(120).optional(),
  skipVerify: z.boolean().optional(),
});

const buildConnectionsPayload = async (
  tenantId: string,
  mode: "live" | "demo",
) => {
  const { invoices } = await listWorkspaceInvoices(tenantId, mode);
  return {
    ...accountStore.getPublicConnectionsStatus(
      tenantId,
      isGoogleOAuthConfigured(),
    ),
    ledgerPreview: buildLedgerPreview(tenantId, invoices),
  };
};

export const connectionRoutes = {
  "connections-status": corge.define.route({
    mode: "rest",
    method: "GET",
    path: "/connections/status",
    auth: "user",
    scopes: ["invoices:read"],
    description:
      "Return masked BYOK AI and Google Workspace status plus English Drive/Sheets ledger preview.",
    mcp: false,
    handler: async ({ callerAuth }) => {
      const tenantId = getCallerTenant(callerAuth);
      const mode = getCallerMode(callerAuth);
      return buildConnectionsPayload(tenantId, mode);
    },
  }),

  "connections-ai-save": corge.define.route({
    mode: "rest",
    method: "POST",
    path: "/connections/ai",
    auth: "user",
    scopes: ["invoices:decide"],
    description:
      "Validate and encrypt the caller's own AI provider API key (strict BYOK).",
    mcp: false,
    input: saveAiInput,
    handler: async ({ input, callerAuth, c, corge: ctx }) => {
      const tenantId = getCallerTenant(callerAuth);
      if (
        isRateLimited(`ai-save:${tenantId}`, 10, 5 * 60 * 1000) ||
        isRateLimited(`ai-save-ip:${getClientIp(c)}`, 20, 5 * 60 * 1000)
      ) {
        return ctx.errors.httpError(
          429,
          "Too many AI connection attempts. Please wait a few minutes.",
          "RATE_LIMITED",
        );
      }
      const provider = input.provider as ByokAiProvider;
      const model = input.model?.trim() || AI_PROVIDER_DEFAULTS[provider];

      const allowSkip = Boolean(input.skipVerify) && !isDeployedEnv();
      if (!allowSkip) {
        const probe = await testAiProviderKey(provider, input.apiKey, model);
        if (!probe.ok) {
          return ctx.errors.httpError(
            422,
            probe.error ?? "Could not verify API key.",
            probe.code ?? "AI_KEY_INVALID",
          );
        }
      }

      accountStore.setAi(tenantId, {
        provider,
        model,
        apiKey: input.apiKey,
      });
      await accountStore.flush(tenantId);

      const mode = getCallerMode(callerAuth);
      if (mode === "live") {
        recordAnalyticsEvent(ctx, [
          "connection_ai_saved",
          `connection_ai_provider_${provider}` as AnalyticsMetricKey,
        ]);
      }
      return {
        ok: true,
        ...(await buildConnectionsPayload(tenantId, mode)),
      };
    },
  }),

  "connections-ai-disconnect": corge.define.route({
    mode: "rest",
    method: "POST",
    path: "/connections/ai/disconnect",
    auth: "user",
    scopes: ["invoices:decide"],
    description: "Remove the encrypted BYOK AI key from the active workspace.",
    mcp: false,
    handler: async ({ callerAuth }) => {
      const tenantId = getCallerTenant(callerAuth);
      const mode = getCallerMode(callerAuth);
      accountStore.clearAi(tenantId);
      await accountStore.flush(tenantId);
      return {
        ok: true,
        ...(await buildConnectionsPayload(tenantId, mode)),
      };
    },
  }),

  "connections-google-auth-url": corge.define.route({
    mode: "rest",
    method: "GET",
    path: "/connections/google/auth-url",
    auth: "user",
    scopes: ["invoices:decide"],
    description:
      "Build a signed Google OAuth 2.0 URL requesting the non-sensitive drive.file scope only.",
    mcp: false,
    handler: ({ callerAuth, c, corge: ctx }) => {
      if (getCallerMode(callerAuth) !== "live") {
        return ctx.errors.httpError(
          403,
          "Connecting a live Google account is only available after signing in.",
          "DEMO_ONLY",
        );
      }
      if (!isGoogleOAuthConfigured()) {
        return ctx.errors.httpError(
          422,
          "Google connection is not configured on this server.",
          "GOOGLE_OAUTH_NOT_CONFIGURED",
        );
      }
      const tenantId = getCallerTenant(callerAuth);
      const locale = safeLocale(c.req.query("locale"));

      const { url, nonce } = buildGoogleAuthUrl({
        intent: "connect",
        workspaceId: tenantId,
        locale,
        returnTo: getAppLocalePath(locale),
      });
      const res = c.json({ url }, 200);
      res.headers.append("set-cookie", buildOAuthNonceSetCookie(nonce));
      return res;
    },
  }),

  "connections-google-disconnect": corge.define.route({
    mode: "rest",
    method: "POST",
    path: "/connections/google/disconnect",
    auth: "user",
    scopes: ["invoices:decide"],
    description: "Disconnect Google Workspace tokens from the active workspace.",
    mcp: false,
    handler: async ({ callerAuth }) => {
      const tenantId = getCallerTenant(callerAuth);
      const mode = getCallerMode(callerAuth);
      accountStore.clearGoogle(tenantId);
      await accountStore.flush(tenantId);
      return {
        ok: true,
        ...(await buildConnectionsPayload(tenantId, mode)),
      };
    },
  }),

  "connections-google-format-sheet": corge.define.route({
    mode: "rest",
    method: "POST",
    path: "/connections/google/format-sheet",
    auth: "user",
    scopes: ["invoices:decide"],
    description:
      "Apply clean header/row styling, column widths, number formats, filter, and status colors to the linked Google Sheet.",
    mcp: false,
    handler: async ({ callerAuth, corge: ctx }) => {
      if (getCallerMode(callerAuth) !== "live") {
        return ctx.errors.httpError(
          403,
          "Formatting a live Google Sheet is only available after signing in.",
          "DEMO_ONLY",
        );
      }
      const tenantId = getCallerTenant(callerAuth);
      const google = accountStore.getGoogle(tenantId);
      const accessToken = await getValidGoogleAccessToken(tenantId);
      if (!google || !accessToken) {
        return ctx.errors.httpError(
          422,
          "Connect your Google account before formatting the sheet.",
          "GOOGLE_NOT_CONNECTED",
        );
      }
      await applyLedgerSheetStyling(accessToken, google.spreadsheetId);
      accountStore.setGoogleSheetStyleVersion(tenantId, LEDGER_SHEET_STYLE_VERSION);
      await accountStore.flush(tenantId);
      return {
        ok: true,
        spreadsheetUrl: google.spreadsheetUrl,
        styleVersion: LEDGER_SHEET_STYLE_VERSION,
      };
    },
  }),
};

import { corge, z } from "@corgelabs/corge";
import {
  accountStore,
  MAX_MCP_TOKENS,
  WEBHOOK_EVENT_TYPES,
  type WebhookEventType,
} from "../services/account-store";
import { getCallerMode, getCallerWorkspaceId, isDeployedEnv } from "../services/demo-auth";
import { resolveWorkspaceBilling } from "../services/entitlements";
import {
  assertSafeWebhookUrl,
  deliverSignedWebhook,
  DEMO_WEBHOOK_URL,
} from "../services/outbound-webhooks";
import { getClientIp, isRateLimited } from "../services/rate-limit";

const webhookEventSchema = z.enum([
  "receipt.received",
  "receipt.approved",
  "receipt.returned",
]);

const saveWebhookInput = z.strictObject({
  enabled: z.boolean(),
  url: z.string().trim().max(500),
  events: z.array(webhookEventSchema).min(1).max(3),
});

const testWebhookInput = z.strictObject({
  demoSimulate: z.boolean().optional(),
});

const createMcpTokenInput = z.strictObject({
  name: z.string().trim().min(1).max(60),
  scope: z.enum(["read", "read_write"]).default("read"),
});

const revokeMcpTokenInput = z.strictObject({
  tokenId: z.string().trim().min(1).max(80),
});

const getMcpEndpointUrl = (origin?: string): string => {
  const base =
    process.env.API_PUBLIC_URL?.trim() ||
    origin?.trim() ||
    "https://api.ledgertray.com";
  return `${base.replace(/\/+$/, "")}/api/mcp`;
};

const AUTOMATIONS_RATE_LIMIT_MAX = 20;
const AUTOMATIONS_RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000;

const isAutomationRateLimited = (
  c: { req: { header: (name: string) => string | undefined } },
  workspaceId: string,
  mode: "live" | "demo",
): boolean => {
  const ip = getClientIp(c);
  const key = `automations:${mode === "demo" ? ip : workspaceId}`;
  return isRateLimited(key, AUTOMATIONS_RATE_LIMIT_MAX, AUTOMATIONS_RATE_LIMIT_WINDOW_MS);
};

const requireProEntitlement = async (
  ctx: typeof corge,
  workspaceId: string,
  mode: "live" | "demo",
  feature: "outboundWebhooks" | "mcpAccess",
): Promise<boolean> => {
  if (mode === "demo") return true;
  const billing = await resolveWorkspaceBilling(ctx, workspaceId, "live");
  return billing.entitlements[feature];
};

export const automationRoutes = {
  "automations-status": corge.define.route({
    mode: "rest",
    method: "GET",
    path: "/automations/status",
    auth: "user",
    scopes: ["invoices:read"],
    description:
      "Return outbound webhook settings, last 5 deliveries, MCP endpoint URL, and personal MCP tokens.",
    mcp: false,
    handler: async ({ callerAuth, corge: ctx, c }) => {
      const workspaceId = getCallerWorkspaceId(callerAuth);
      const mode = getCallerMode(callerAuth);
      const billing = await resolveWorkspaceBilling(ctx, workspaceId, mode);
      let reqOrigin: string | undefined;
      try {
        reqOrigin = new URL(c.req.url).origin;
      } catch {
        reqOrigin = undefined;
      }
      return {
        mode,
        proEnabled:
          mode === "demo" ||
          (billing.entitlements.outboundWebhooks && billing.entitlements.mcpAccess),
        webhook: accountStore.getPublicWebhookStatus(workspaceId),
        availableEvents: [...WEBHOOK_EVENT_TYPES],
        mcp: {
          endpointUrl: getMcpEndpointUrl(reqOrigin),
          maxTokens: MAX_MCP_TOKENS,
          tokens: accountStore.listMcpTokens(workspaceId),
        },
      };
    },
  }),

  "automations-webhook-save": corge.define.route({
    mode: "rest",
    method: "POST",
    path: "/automations/webhook",
    auth: "user",
    scopes: ["invoices:decide"],
    description: "Save SSRF-checked HTTPS outbound webhook configuration.",
    mcp: false,
    input: saveWebhookInput,
    handler: async ({ input, callerAuth, c, corge: ctx }) => {
      const workspaceId = getCallerWorkspaceId(callerAuth);
      const mode = getCallerMode(callerAuth);
      if (isAutomationRateLimited(c, workspaceId, mode)) {
        return ctx.errors.httpError(
          429,
          "Too many automation requests. Please wait a few minutes.",
          "RATE_LIMITED",
        );
      }
      if (!(await requireProEntitlement(ctx, workspaceId, mode, "outboundWebhooks"))) {
        return ctx.errors.httpError(
          403,
          "Outbound webhooks require LedgerTray Pro.",
          "PRO_REQUIRED",
        );
      }

      if (input.enabled || input.url.trim()) {
        if (mode === "demo" && input.url.trim() !== DEMO_WEBHOOK_URL) {
          return ctx.errors.httpError(
            400,
            "In demo mode, only the simulated demo webhook URL is allowed.",
            "DEMO_WEBHOOK_SIMULATED_ONLY",
          );
        }
        const safety = await assertSafeWebhookUrl(input.url, {
          allowDemoPlaceholder: mode === "demo",
        });
        if (!safety.ok) {
          return ctx.errors.httpError(400, safety.message, safety.code);
        }
      }

      const saved = accountStore.saveWebhookConfig(workspaceId, {
        enabled: input.enabled,
        url: input.url.trim(),
        events: input.events as WebhookEventType[],
      });
      await accountStore.flush(workspaceId);
      return {
        ok: true,
        webhook: saved.status,
        ...(saved.createdSecret ? { signingSecret: saved.createdSecret } : {}),
      };
    },
  }),

  "automations-webhook-rotate-secret": corge.define.route({
    mode: "rest",
    method: "POST",
    path: "/automations/webhook/rotate-secret",
    auth: "user",
    scopes: ["invoices:decide"],
    description: "Rotate the outbound webhook HMAC signing secret.",
    mcp: false,
    handler: async ({ callerAuth, c, corge: ctx }) => {
      const workspaceId = getCallerWorkspaceId(callerAuth);
      const mode = getCallerMode(callerAuth);
      if (isAutomationRateLimited(c, workspaceId, mode)) {
        return ctx.errors.httpError(
          429,
          "Too many automation requests. Please wait a few minutes.",
          "RATE_LIMITED",
        );
      }
      if (!(await requireProEntitlement(ctx, workspaceId, mode, "outboundWebhooks"))) {
        return ctx.errors.httpError(
          403,
          "Outbound webhooks require LedgerTray Pro.",
          "PRO_REQUIRED",
        );
      }
      const rotated = accountStore.rotateWebhookSecret(workspaceId);
      await accountStore.flush(workspaceId);
      return {
        ok: true,
        webhook: rotated.status,
        signingSecret: rotated.secret,
      };
    },
  }),

  "automations-webhook-test": corge.define.route({
    mode: "rest",
    method: "POST",
    path: "/automations/webhook/test",
    auth: "user",
    scopes: ["invoices:decide"],
    description: "Send a signed test webhook delivery and record the outcome.",
    mcp: false,
    input: testWebhookInput,
    handler: async ({ callerAuth, c, corge: ctx }) => {
      const workspaceId = getCallerWorkspaceId(callerAuth);
      const mode = getCallerMode(callerAuth);
      if (isAutomationRateLimited(c, workspaceId, mode)) {
        return ctx.errors.httpError(
          429,
          "Too many automation requests. Please wait a few minutes.",
          "RATE_LIMITED",
        );
      }
      if (!(await requireProEntitlement(ctx, workspaceId, mode, "outboundWebhooks"))) {
        return ctx.errors.httpError(
          403,
          "Outbound webhooks require LedgerTray Pro.",
          "PRO_REQUIRED",
        );
      }

      const cfg = accountStore.getWebhookConfig(workspaceId);
      const useDemoPlaceholder = mode === "demo";

      if (!useDemoPlaceholder && (!cfg || !cfg.url)) {
        return ctx.errors.httpError(
          400,
          "Save a valid HTTPS webhook URL first.",
          "INVALID_WEBHOOK_URL",
        );
      }

      const secret = accountStore.getDecryptedWebhookSecret(workspaceId) ?? "whsec_demo";
      const delivery = await deliverSignedWebhook({
        ctx,
        url: useDemoPlaceholder ? DEMO_WEBHOOK_URL : cfg!.url,
        secret,
        event: "webhook.test",
        payload: {
          workspaceId,
          invoiceNumber: "TEST-2027-001",
          vendorName: "LedgerTray Test Webhook",
          currency: "USD",
          amountMillis: 42000,
          status: "approved",
        },
        allowDemoPlaceholder: mode === "demo",
        maxAttempts: 1,
      });

      if (cfg) {
        accountStore.recordWebhookDelivery(workspaceId, delivery);
        await accountStore.flush(workspaceId);
      }

      return {
        ok: delivery.status === "delivered",
        delivery,
        webhook: accountStore.getPublicWebhookStatus(workspaceId),
      };
    },
  }),

  "automations-mcp-token-create": corge.define.route({
    mode: "rest",
    method: "POST",
    path: "/automations/mcp/tokens",
    auth: "user",
    scopes: ["invoices:decide"],
    description: "Create a personal Bearer token for native /api/mcp access.",
    mcp: false,
    input: createMcpTokenInput,
    handler: async ({ input, callerAuth, c, corge: ctx }) => {
      const workspaceId = getCallerWorkspaceId(callerAuth);
      const mode = getCallerMode(callerAuth);
      if (isAutomationRateLimited(c, workspaceId, mode)) {
        return ctx.errors.httpError(
          429,
          "Too many automation requests. Please wait a few minutes.",
          "RATE_LIMITED",
        );
      }
      if (mode === "demo" && isDeployedEnv() && input.scope === "read_write") {
        return ctx.errors.httpError(
          403,
          "Write-scoped MCP tokens require a signed-in Pro account.",
          "DEMO_ONLY",
        );
      }
      if (!(await requireProEntitlement(ctx, workspaceId, mode, "mcpAccess"))) {
        return ctx.errors.httpError(
          403,
          "MCP access requires LedgerTray Pro.",
          "PRO_REQUIRED",
        );
      }
      const created = accountStore.createMcpToken(workspaceId, {
        name: input.name,
        scope: input.scope,
      });
      if (!created.ok) {
        return ctx.errors.httpError(
          409,
          "Maximum of 5 active MCP tokens reached.",
          "MCP_TOKEN_LIMIT",
        );
      }
      await accountStore.flush(workspaceId);
      return {
        ok: true,
        token: created.token,
        record: created.record,
        tokens: accountStore.listMcpTokens(workspaceId),
      };
    },
  }),

  "automations-mcp-token-revoke": corge.define.route({
    mode: "rest",
    method: "POST",
    path: "/automations/mcp/tokens/revoke",
    auth: "user",
    scopes: ["invoices:decide"],
    description: "Revoke a personal MCP Bearer token immediately.",
    mcp: false,
    input: revokeMcpTokenInput,
    handler: async ({ input, callerAuth, corge: ctx }) => {
      const workspaceId = getCallerWorkspaceId(callerAuth);
      const ok = accountStore.revokeMcpToken(workspaceId, input.tokenId);
      if (!ok) {
        return ctx.errors.httpError(404, "Token not found.", "NOT_FOUND");
      }
      await accountStore.flush(workspaceId);
      return {
        ok: true,
        tokens: accountStore.listMcpTokens(workspaceId),
      };
    },
  }),
};

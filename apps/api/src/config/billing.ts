import { corge } from "@corgelabs/corge";
import {
  hasProAccess,
  type BillingTarget,
  type PlanId,
} from "@ledgertray/shared";

export { hasProAccess, type BillingTarget, type PlanId };

export const billingPlans = corge.define.plans({
  free: {
    name: "Free Core",
    description:
      "Manual upload & camera, Android Share Target, personal email forwarding address, BYOK AI extraction, and Google Drive & Sheets sync.",
    interval: "free",
    amount: 0,
    currency: "usd",
    quota: {
      metrics: {
        workspaces: 1,
      },
    },
  },
  pro_monthly: {
    name: "LedgerTray Pro (Monthly)",
    description:
      "Telegram bot, Accountant & VAT period export, outbound webhooks (Make/Zapier/n8n/ERP), and native MCP (/api/mcp) with Bearer tokens.",
    interval: "month",
    amount: 600,
    currency: "usd",
    providers: {
      paddle: {
        priceId: {
          prod: process.env.PADDLE_PRICE_PRO_MONTHLY ?? "",
          dev: process.env.PADDLE_SANDBOX_PRICE_PRO_MONTHLY ?? "",
        },
      },
    },
    quota: {
      metrics: {
        workspaces: 1,
      },
    },
  },
  pro_yearly: {
    name: "LedgerTray Pro (Yearly)",
    description:
      "Annual LedgerTray Pro (save 32%): Telegram bot, Accountant & VAT export, outbound webhooks, and native MCP access.",
    interval: "year",
    amount: 4900,
    currency: "usd",
    providers: {
      paddle: {
        priceId: {
          prod: process.env.PADDLE_PRICE_PRO_YEARLY ?? "",
          dev: process.env.PADDLE_SANDBOX_PRICE_PRO_YEARLY ?? "",
        },
      },
    },
    quota: {
      metrics: {
        workspaces: 1,
      },
    },
  },
});

export const billingProducts = corge.define.products({
  pro_lifetime: {
    name: "LedgerTray Pro Lifetime",
    description:
      "One-time perpetual license with full LedgerTray Pro access (accountant PDF & Excel CSV exports, Telegram bot, webhooks, and MCP) — pay once, no recurring fees.",
    amount: 9900,
    currency: "usd",
    providers: {
      paddle: {
        priceId: {
          prod: process.env.PADDLE_PRICE_PRO_LIFETIME ?? process.env.PADDLE_PRICE_SUPPORTER ?? "",
          dev:
            process.env.PADDLE_SANDBOX_PRICE_PRO_LIFETIME ??
            process.env.PADDLE_SANDBOX_PRICE_SUPPORTER ??
            "",
        },
      },
    },
    grants: {
      credits: 1,
    },
  },
});

/**
 * Normalizes internal workspace IDs (e.g. `google:<sub>` or `google:<email>`)
 * to match `@corgelabs/corge`'s `payment_customer` ID regex `/^[A-Za-z0-9_-]{1,128}$/`.
 */
export const toPaymentCustomerId = (workspaceId: string): string =>
  workspaceId.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 128) || "workspace";

export const isPaddleConfigured = (isDev = process.env.NODE_ENV !== "production"): boolean =>
  Boolean(
    (isDev ? process.env.PADDLE_SANDBOX_API_KEY : process.env.PADDLE_API_KEY)?.trim(),
  );

export const getPaddleClientToken = (isDev = process.env.NODE_ENV !== "production"): string =>
  (isDev ? process.env.PADDLE_SANDBOX_CLIENT_TOKEN : process.env.PADDLE_CLIENT_TOKEN)?.trim() ?? "";

export const buildEntitlements = (
  planId: string,
  proLifetime = false,
) => {
  const isPro = hasProAccess(planId, proLifetime);
  return {
    telegramBot: isPro,
    whatsappBot: isPro,
    accountantExport: isPro,
    outboundWebhooks: isPro,
    mcpAccess: isPro,
  };
};

export type WorkspaceEntitlements = ReturnType<typeof buildEntitlements>;

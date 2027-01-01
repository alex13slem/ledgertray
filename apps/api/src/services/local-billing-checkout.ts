import { isPaddleConfigured, toPaymentCustomerId, type BillingTarget } from "@config/billing";

export interface LocalPaddleCheckoutResult {
  provider: "paddle";
  checkoutId: string;
  checkoutUrl: string;
}

const CATALOG_ENV: Record<BillingTarget, { dev: string; prod: string }> = {
  pro_monthly: {
    dev: "PADDLE_SANDBOX_PRICE_PRO_MONTHLY",
    prod: "PADDLE_PRICE_PRO_MONTHLY",
  },
  pro_yearly: {
    dev: "PADDLE_SANDBOX_PRICE_PRO_YEARLY",
    prod: "PADDLE_PRICE_PRO_YEARLY",
  },
  pro_lifetime: {
    dev: "PADDLE_SANDBOX_PRICE_PRO_LIFETIME",
    prod: "PADDLE_PRICE_PRO_LIFETIME",
  },
};

const appendQueryParam = (url: string, key: string, value: string): string => {
  const sep = url.includes("?") ? "&" : "?";
  return `${url}${sep}${encodeURIComponent(key)}=${encodeURIComponent(value)}`;
};

const resolvePaddlePriceId = (target: BillingTarget, isDev: boolean): string => {
  const env = CATALOG_ENV[target];
  const primary = (process.env[isDev ? env.dev : env.prod] ?? "").trim();
  if (primary) return primary;
  if (target === "pro_lifetime") {
    return (
      process.env[isDev ? "PADDLE_SANDBOX_PRICE_SUPPORTER" : "PADDLE_PRICE_SUPPORTER"] ?? ""
    ).trim();
  }
  return "";
};

/**
 * Local/non-Firestore Paddle checkout runner (used only when `!isLiveGcp`).
 * Calls Paddle Billing (`POST /transactions`) using the same catalog IDs
 * declared for `corge.payments`.
 */
export const createLocalPaddleCheckout = async (input: {
  target: BillingTarget;
  workspaceId: string;
  locale: string;
  returnUrl: string;
  email?: string;
  name?: string;
  isDev: boolean;
}): Promise<LocalPaddleCheckoutResult> => {
  const { target, workspaceId, locale, isDev } = input;
  const paddlePriceId = resolvePaddlePriceId(target, isDev);

  if (!isPaddleConfigured(isDev) || !paddlePriceId) {
    throw new Error("Paddle price ID or API key is not configured for this target.");
  }

  const paddleKey = (
    isDev ? process.env.PADDLE_SANDBOX_API_KEY : process.env.PADDLE_API_KEY
  )?.trim();
  const paddleBase = isDev
    ? "https://sandbox-api.paddle.com"
    : "https://api.paddle.com";

  const res = await fetch(`${paddleBase}/transactions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${paddleKey}`,
      "Paddle-Version": "1",
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      collection_mode: "automatic",
      items: [{ price_id: paddlePriceId, quantity: 1 }],
      custom_data: {
        userId: toPaymentCustomerId(workspaceId),
        workspaceId,
        target,
        locale,
        ...(target === "pro_lifetime" ? { productId: "pro_lifetime" } : { planId: target }),
      },
    }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Paddle HTTP ${res.status}: ${errText.slice(0, 180)}`);
  }

  const body = (await res.json()) as {
    data?: { id?: string; checkout?: { url?: string | null } };
  };
  const txnId = body.data?.id ?? `txn_${Date.now()}`;
  let url = body.data?.checkout?.url?.trim() || "";
  if (!url) {
    throw new Error("Paddle returned an empty checkout URL");
  }
  if (!/[?&]locale=/.test(url)) {
    url = appendQueryParam(url, "locale", locale);
  }
  return { provider: "paddle", checkoutId: txnId, checkoutUrl: url };
};

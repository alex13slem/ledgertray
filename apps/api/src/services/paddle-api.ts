import { createHmac, timingSafeEqual } from "node:crypto";

const PADDLE_FETCH_TIMEOUT_MS = 12_000;

export interface PaddleApiConfig {
  apiKey: string;
  webhookSecret: string;
  baseUrl: string;
}

export const getPaddleApiConfig = (isDev: boolean): PaddleApiConfig => ({
  apiKey:
    (isDev ? process.env.PADDLE_SANDBOX_API_KEY : process.env.PADDLE_API_KEY)?.trim() ?? "",
  webhookSecret:
    (isDev ? process.env.PADDLE_SANDBOX_WEBHOOK_SECRET : process.env.PADDLE_WEBHOOK_SECRET)?.trim() ?? "",
  baseUrl: isDev ? "https://sandbox-api.paddle.com" : "https://api.paddle.com",
});

export const verifyPaddleWebhookSignature = (
  rawBody: string,
  signatureHeader: string | undefined,
  secret: string,
  toleranceSeconds = 300,
): { ok: true } | { ok: false; error: string } => {
  if (!secret || !signatureHeader) {
    return { ok: false, error: "Missing Paddle signature header or webhook secret." };
  }
  const parts = signatureHeader.split(/[;,]/).map((p) => p.trim());
  const tsPart = parts.find((p) => p.startsWith("ts="))?.slice(3);
  const h1Sigs = parts.filter((p) => p.startsWith("h1=")).map((p) => p.slice(3));
  if (!tsPart || h1Sigs.length === 0) {
    return { ok: false, error: "Malformed Paddle-Signature header." };
  }
  const tsSeconds = Number(tsPart);
  if (
    !Number.isFinite(tsSeconds) ||
    Math.abs(Math.floor(Date.now() / 1000) - tsSeconds) > toleranceSeconds
  ) {
    return { ok: false, error: "Paddle webhook timestamp outside tolerance window." };
  }
  const expectedHex = createHmac("sha256", secret)
    .update(`${tsPart}:${rawBody}`, "utf8")
    .digest("hex");
  const expectedBuf = Buffer.from(expectedHex, "utf8");
  const matched = h1Sigs.some((sig) => {
    const candidate = Buffer.from(sig, "utf8");
    return candidate.length === expectedBuf.length && timingSafeEqual(candidate, expectedBuf);
  });
  return matched ? { ok: true } : { ok: false, error: "Invalid Paddle webhook signature." };
};

export const createPaddlePortalSession = async (input: {
  customerId: string;
  subscriptionIds?: string[];
  isDev: boolean;
}): Promise<{ ok: true; url: string } | { ok: false; error: string; status: number }> => {
  const { apiKey, baseUrl } = getPaddleApiConfig(input.isDev);
  if (!apiKey) {
    return { ok: false, error: "Billing provider is not configured.", status: 503 };
  }
  const body: Record<string, unknown> = {};
  if (input.subscriptionIds && input.subscriptionIds.length > 0) {
    body.subscription_ids = input.subscriptionIds;
  }
  try {
    const res = await fetch(
      `${baseUrl}/customers/${encodeURIComponent(input.customerId)}/portal-sessions`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${apiKey}`,
          "content-type": "application/json",
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(PADDLE_FETCH_TIMEOUT_MS),
      },
    );
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      console.error(`[paddle] portal-session failed (${res.status}):`, text.slice(0, 300));
      return {
        ok: false,
        error: "Could not open billing portal.",
        status: res.status === 404 ? 404 : 502,
      };
    }
    const json = (await res.json()) as {
      data?: { urls?: { general?: { overview?: string } } };
    };
    const url = json.data?.urls?.general?.overview;
    if (!url || !url.startsWith("https://")) {
      return { ok: false, error: "Billing portal URL missing from response.", status: 502 };
    }
    return { ok: true, url };
  } catch (err) {
    console.error("[paddle] portal-session error:", err instanceof Error ? err.message : err);
    return { ok: false, error: "Could not reach billing provider.", status: 502 };
  }
};

export const lookupPaddleCustomerByEmail = async (
  email: string,
  isDev: boolean,
): Promise<string | null> => {
  const { apiKey, baseUrl } = getPaddleApiConfig(isDev);
  if (!apiKey || !email) return null;
  try {
    const res = await fetch(
      `${baseUrl}/customers?email=${encodeURIComponent(email.trim().toLowerCase())}&per_page=1`,
      {
        headers: { authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(PADDLE_FETCH_TIMEOUT_MS),
      },
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: Array<{ id?: string }> };
    return json.data?.[0]?.id ?? null;
  } catch {
    return null;
  }
};

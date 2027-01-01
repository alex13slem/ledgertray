import { isDeployedEnv } from "./demo-auth";

const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const TURNSTILE_TIMEOUT_MS = 8_000;

interface TurnstileVerifyResponse {
  success?: boolean;
  "error-codes"?: string[];
}

export async function verifyTurnstileToken(
  token: string,
  remoteIp?: string,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const trimmed = token.trim();
  if (!trimmed) {
    return { ok: false, reason: "missing_token" };
  }

  const secret = process.env.TURNSTILE_SECRET_KEY?.trim() ?? "";
  if (!secret) {
    if (isDeployedEnv()) {
      console.error("[turnstile] TURNSTILE_SECRET_KEY is not configured in production.");
      return { ok: false, reason: "captcha_not_configured" };
    }
    if (trimmed === "invalid") {
      return { ok: false, reason: "invalid_test_token" };
    }
    return { ok: true };
  }

  try {
    const body = new URLSearchParams({
      secret,
      response: trimmed,
    });
    if (remoteIp && remoteIp !== "unknown") {
      body.set("remoteip", remoteIp);
    }

    const res = await fetch(TURNSTILE_VERIFY_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body,
      signal: AbortSignal.timeout(TURNSTILE_TIMEOUT_MS),
    });

    if (!res.ok) {
      return { ok: false, reason: `http_${res.status}` };
    }

    const payload = (await res.json()) as TurnstileVerifyResponse;
    if (payload.success === true) {
      return { ok: true };
    }

    const codes = Array.isArray(payload["error-codes"])
      ? payload["error-codes"].join(",")
      : "verification_failed";
    return { ok: false, reason: codes };
  } catch (err) {
    console.error("[turnstile] siteverify error:", err);
    return { ok: false, reason: "network_error" };
  }
}

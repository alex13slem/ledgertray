import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { getApiUpstreamBase } from "@/lib/api-upstream";

const ALLOWED_PATHS: Record<string, ReadonlySet<string>> = {
  GET: new Set([
    "health",
    "session",
    "session/google/start",
    "session/google/callback",
    "workspace/settings",
    "invoices",
    "invoices/file",
    "connections/status",
    "connections/google/auth-url",
    "billing/status",
    "emails/preferences",
    "messaging/status",
    "automations/status",
    "workspace/realtime",
    "workspace/events",
  ]),
  POST: new Set([
    "session/logout",
    "account/delete",
    "workspace/settings",
    "invoices/extract",
    "invoices/update",
    "invoices/decide",
    "invoices/delete",
    "invoices/reopen",
    "demo/reset",
    "connections/ai",
    "connections/ai/disconnect",
    "connections/google/disconnect",
    "connections/google/format-sheet",
    "billing/checkout",
    "billing/cancel",
    "billing/portal-session",
    "emails/preferences",
    "emails/newsletter/subscribe",
    "emails/newsletter/confirm",
    "emails/unsubscribe",
    "feedback",
    "contact",
    "messaging/link-code",
    "messaging/disconnect",
    "messaging/email/rotate",
    "messaging/simulate",
    "exports/accountant",
    "automations/webhook",
    "automations/webhook/rotate-secret",
    "automations/webhook/test",
    "automations/mcp/tokens",
    "automations/mcp/tokens/revoke",
  ]),
};

const normalizeAllowedPath = (method: string, segments: string[]): string | null => {
  const allowlist = ALLOWED_PATHS[method];
  if (!allowlist || segments.length === 0) return null;

  for (const segment of segments) {
    if (
      !segment ||
      segment === "." ||
      segment === ".." ||
      segment.includes("/") ||
      segment.includes("\\") ||
      segment.includes("%")
    ) {
      return null;
    }
  }

  const normalized = segments.join("/");
  return allowlist.has(normalized) ? normalized : null;
};

const MAX_PROXY_BODY_BYTES = 8 * 1024 * 1024;
const NULL_BODY_STATUSES = new Set([204, 205, 304]);

function getPublicBaseOrigin(req: NextRequest): string {
  if (process.env.NODE_ENV === "production") {
    for (const raw of [process.env.NEXT_PUBLIC_APP_URL, process.env.NEXT_PUBLIC_SITE_URL]) {
      if (!raw) continue;
      try {
        return new URL(raw).origin;
      } catch {
        // ignore invalid URL
      }
    }
  }
  return req.nextUrl.origin;
}

function isAllowedRedirectTarget(target: URL, req: NextRequest): boolean {
  const isDevHost =
    target.hostname === "localhost" ||
    target.hostname === "127.0.0.1" ||
    target.hostname === "app.localhost";
  if (target.protocol === "http:") {
    return process.env.NODE_ENV !== "production" && isDevHost;
  }
  if (target.protocol !== "https:") return false;

  const host = target.hostname.toLowerCase();
  if (
    host === "accounts.google.com" ||
    host === "paddle.com" ||
    host.endsWith(".paddle.com")
  ) {
    return true;
  }
  const allowedOrigins = new Set<string>([req.nextUrl.origin]);
  for (const raw of [process.env.NEXT_PUBLIC_APP_URL, process.env.NEXT_PUBLIC_SITE_URL]) {
    if (!raw) continue;
    try {
      allowedOrigins.add(new URL(raw).origin);
    } catch {
      // ignore invalid URL
    }
  }
  return allowedOrigins.has(target.origin);
}

async function readBodyWithLimit(req: NextRequest): Promise<ArrayBuffer | null> {
  const contentLength = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_PROXY_BODY_BYTES) {
    return null;
  }
  if (!req.body) return new ArrayBuffer(0);
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_PROXY_BODY_BYTES) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out.buffer;
}

async function proxyRequest(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> },
): Promise<NextResponse> {
  const method = req.method.toUpperCase();
  const { path } = await context.params;
  const normalizedPath = normalizeAllowedPath(method, path);

  if (!normalizedPath) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Unknown LedgerTray API endpoint." } },
      { status: 404, headers: { "cache-control": "no-store, private" } },
    );
  }

  const targetUrl = `${getApiUpstreamBase()}/api/${normalizedPath}${req.nextUrl.search}`;

  const trustCfHeaders =
    process.env.TRUST_CLOUDFLARE_HEADERS === "true" ||
    process.env.NODE_ENV !== "production";
  const isDemoRequest = req.headers.get("x-demo-mode")?.trim().toLowerCase() === "true";
  const forwardHeaders = new Headers();
  const allowedHeaders = isDemoRequest
    ? [
        "x-demo-mode",
        "x-demo-role",
        "x-demo-tenant",
        "content-type",
        "origin",
        "sec-fetch-site",
        "x-requested-with",
        "last-event-id",
        ...(trustCfHeaders ? ["cf-connecting-ip"] : []),
        "x-forwarded-for",
        "user-agent",
      ]
    : [
        "cookie",
        "content-type",
        "origin",
        "sec-fetch-site",
        "x-requested-with",
        "last-event-id",
        ...(trustCfHeaders ? ["cf-connecting-ip"] : []),
        "x-forwarded-for",
        "user-agent",
      ];
  for (const header of allowedHeaders) {
    const value = req.headers.get(header);
    if (value) forwardHeaders.set(header, value);
  }

  const hasBody = method !== "GET" && method !== "HEAD";
  let requestBody: ArrayBuffer | undefined;
  if (hasBody) {
    const bounded = await readBodyWithLimit(req);
    if (bounded === null) {
      return NextResponse.json(
        { error: { code: "PAYLOAD_TOO_LARGE", message: "File is too large (max 5 MB)." } },
        { status: 413, headers: { "cache-control": "no-store, private" } },
      );
    }
    requestBody = bounded;
  }

  try {
    const upstream = await fetch(targetUrl, {
      method,
      headers: forwardHeaders,
      body: hasBody ? requestBody : undefined,
      cache: "no-store",
      redirect: "manual",
      signal: req.signal,
    });

    if (upstream.status >= 300 && upstream.status < 400) {
      const location = upstream.headers.get("location");
      if (location) {
        let redirectTarget: URL;
        try {
          redirectTarget = new URL(location, getPublicBaseOrigin(req));
        } catch {
          return NextResponse.json(
            { error: { code: "BAD_REDIRECT", message: "Invalid redirect target." } },
            { status: 502, headers: { "cache-control": "no-store, private" } },
          );
        }
        if (!isAllowedRedirectTarget(redirectTarget, req)) {
          return NextResponse.json(
            { error: { code: "BAD_REDIRECT", message: "Redirect target not allowed." } },
            { status: 502, headers: { "cache-control": "no-store, private" } },
          );
        }
        const res = NextResponse.redirect(redirectTarget, { status: upstream.status });
        res.headers.set("cache-control", "no-store, private");
        const cookies = upstream.headers.getSetCookie?.() ?? [];
        for (const c of cookies) res.headers.append("set-cookie", c);
        return res;
      }
    }

    const contentType = upstream.headers.get("content-type") ?? "application/json";
    if (contentType.includes("text/event-stream") && upstream.body) {
      const sseRes = new NextResponse(upstream.body, {
        status: upstream.status,
        headers: {
          "content-type": "text/event-stream; charset=utf-8",
          "cache-control": "no-cache, no-transform",
          "x-accel-buffering": "no",
        },
      });
      const cookies = upstream.headers.getSetCookie?.() ?? [];
      for (const c of cookies) sseRes.headers.append("set-cookie", c);
      return sseRes;
    }

    const resBody = NULL_BODY_STATUSES.has(upstream.status)
      ? null
      : await upstream.arrayBuffer();
    const resHeaders = new Headers({
      "content-type": contentType,
      "cache-control": "no-store, private",
    });
    const retryAfter = upstream.headers.get("retry-after");
    if (retryAfter) resHeaders.set("retry-after", retryAfter);
    const res = new NextResponse(resBody, {
      status: upstream.status,
      headers: resHeaders,
    });
    const cookies = upstream.headers.getSetCookie?.() ?? [];
    for (const c of cookies) res.headers.append("set-cookie", c);
    return res;
  } catch (err) {
    console.error("[ledgertray-proxy] upstream error:", err instanceof Error ? err.message : err);
    return NextResponse.json(
      {
        error: {
          code: "API_UNAVAILABLE",
          message: "Service is temporarily unavailable.",
        },
      },
      { status: 502, headers: { "cache-control": "no-store, private" } },
    );
  }
}

export const GET = proxyRequest;
export const POST = proxyRequest;

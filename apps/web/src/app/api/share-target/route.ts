import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { getApiUpstreamBase } from "@/lib/api-upstream";

const MAX_SHARE_BYTES = 5 * 1024 * 1024;
const MAX_MULTIPART_BYTES = 6 * 1024 * 1024;
const UPSTREAM_TIMEOUT_MS = 30_000;
const ALLOWED_LOCALES = new Set(["en", "he", "ar", "es", "de"]);
const ALLOWED_SHARE_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
  "application/pdf",
]);

const EXT_TO_MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".heic": "image/heic",
  ".heif": "image/heif",
  ".pdf": "application/pdf",
};

function resolveShareLocale(req: NextRequest): string {
  const cookieLocale = req.cookies.get("NEXT_LOCALE")?.value?.trim().toLowerCase();
  return cookieLocale && ALLOWED_LOCALES.has(cookieLocale) ? cookieLocale : "en";
}

function getTrustedOrigins(req: NextRequest): { publicOrigin: string; allowed: Set<string> } {
  const allowed = new Set<string>();
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();

  let publicOrigin = "";
  for (const raw of [appUrl, siteUrl]) {
    if (!raw) continue;
    try {
      const origin = new URL(raw).origin;
      allowed.add(origin);
      if (!publicOrigin) publicOrigin = origin;
    } catch {
      // ignore invalid env URL
    }
  }

  if (process.env.NODE_ENV !== "production" || allowed.size === 0) {
    allowed.add(req.nextUrl.origin);
    if (!publicOrigin || process.env.NODE_ENV !== "production") {
      publicOrigin = req.nextUrl.origin;
    }
  }

  return { publicOrigin, allowed };
}

function inferShareMimeType(rawFile: File): string {
  const declared = rawFile.type.split(";")[0]?.trim().toLowerCase() ?? "";
  if (declared && declared !== "application/octet-stream") {
    return declared;
  }
  const name = rawFile.name.toLowerCase();
  const dot = name.lastIndexOf(".");
  if (dot >= 0) {
    return EXT_TO_MIME[name.slice(dot)] ?? "";
  }
  return "";
}

async function readBoundedBody(req: NextRequest): Promise<ArrayBuffer | null> {
  const contentLength = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_MULTIPART_BYTES) {
    return null;
  }
  if (!req.body) return null;
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_MULTIPART_BYTES) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out.buffer;
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const { publicOrigin, allowed } = getTrustedOrigins(req);
  const secFetchSite = req.headers.get("sec-fetch-site")?.trim().toLowerCase();
  const origin = req.headers.get("origin")?.trim();

  // Android WebAPK share intents may send Origin: null with Sec-Fetch-Site: none
  if (secFetchSite === "cross-site" || secFetchSite === "same-site") {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Cross-site share request blocked." } },
      { status: 403 },
    );
  }
  if (origin && origin !== "null" && !allowed.has(origin)) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Cross-site share request blocked." } },
      { status: 403 },
    );
  }
  if (origin === "null" && secFetchSite !== "none") {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Cross-site share request blocked." } },
      { status: 403 },
    );
  }

  const locale = resolveShareLocale(req);
  const isAppSub = (() => {
    try {
      return new URL(publicOrigin).hostname.toLowerCase().startsWith("app.");
    } catch {
      return false;
    }
  })();
  const redirectWith = (search: string) =>
    NextResponse.redirect(
      new URL(`/${locale}${isAppSub ? "" : "/app"}?${search}`, publicOrigin),
      { status: 303 },
    );

  const sessionCookie = req.cookies.get("lt_session")?.value?.trim();
  if (!sessionCookie) {
    return redirectWith("shared=auth");
  }

  try {
    const contentType = req.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().includes("multipart/form-data")) {
      return redirectWith("shared=error");
    }

    const boundedBody = await readBoundedBody(req);
    if (!boundedBody) {
      return redirectWith("shared=error");
    }

    const formData = await new Request("http://internal/share", {
      method: "POST",
      headers: { "content-type": contentType },
      body: boundedBody,
    }).formData();

    const rawFile = formData.get("receipt");
    if (!(rawFile instanceof File) || rawFile.size === 0) {
      return redirectWith("shared=error");
    }
    const mimeType = inferShareMimeType(rawFile);
    if (!ALLOWED_SHARE_MIMES.has(mimeType) || rawFile.size > MAX_SHARE_BYTES) {
      return redirectWith("shared=error");
    }

    const bytes = new Uint8Array(await rawFile.arrayBuffer());
    const contentBase64 = Buffer.from(bytes).toString("base64");
    const cookie = req.headers.get("cookie") ?? "";
    const forwardHeaders = new Headers({
      "content-type": "application/json",
      "x-requested-with": "XMLHttpRequest",
      origin: publicOrigin,
    });
    if (cookie) forwardHeaders.set("cookie", cookie);

    const apiUrl = `${getApiUpstreamBase()}/api/invoices/extract`;
    const makePayload = (manualEntry: boolean) =>
      JSON.stringify({
        fileName: rawFile.name || "shared-receipt.jpg",
        mimeType,
        contentBase64,
        locale,
        manualEntry,
      });

    let upstream = await fetch(apiUrl, {
      method: "POST",
      headers: forwardHeaders,
      body: makePayload(false),
      cache: "no-store",
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });

    if (upstream.status === 401) {
      return redirectWith("shared=auth");
    }

    if (upstream.status === 422) {
      const errBody = (await upstream.json().catch(() => null)) as
        | { error?: { code?: string }; code?: string }
        | null;
      const errCode = errBody?.error?.code ?? errBody?.code;
      if (errCode === "OCR_KEY_REQUIRED") {
        upstream = await fetch(apiUrl, {
          method: "POST",
          headers: forwardHeaders,
          body: makePayload(true),
          cache: "no-store",
          signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
        });
      } else {
        return redirectWith("shared=error");
      }
    }

    if (!upstream.ok) {
      return redirectWith("shared=error");
    }

    const data = (await upstream.json().catch(() => null)) as
      | { invoice?: { id?: string } }
      | null;
    const invoiceId = data?.invoice?.id;
    return redirectWith(
      invoiceId ? `invoice=${encodeURIComponent(invoiceId)}&shared=1` : "shared=1",
    );
  } catch (err) {
    console.error("[share-target] error:", err instanceof Error ? err.message : err);
    return redirectWith("shared=error");
  }
}

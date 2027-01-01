import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { locales, routing } from "./i18n/routing";

const intlMiddleware = createMiddleware(routing);
const LOCALE_ROOT_RE = new RegExp(`^/(${locales.join("|")})/?$`);
const LOCALE_APP_RE = new RegExp(`^/(${locales.join("|")})/app/?$`);

function getConfiguredAppOrigin(): string | null {
  const raw = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    return parsed.hostname.toLowerCase().startsWith("app.") ? parsed.origin : null;
  } catch {
    return null;
  }
}

export function proxy(request: NextRequest) {
  const rawHost =
    request.headers.get("x-forwarded-host") ||
    request.headers.get("host") ||
    "";
  const host = (rawHost.split(",")[0] ?? "").trim().toLowerCase();
  const hostName = host.split(":")[0] ?? "";
  const isAppSubdomain = hostName.startsWith("app.");
  const isLocalHost = hostName === "localhost" || hostName === "127.0.0.1";
  const pathname = request.nextUrl.pathname;

  if (isAppSubdomain) {
    const localeAppMatch = LOCALE_APP_RE.exec(pathname);
    if (localeAppMatch) {
      const cleanUrl = new URL(`/${localeAppMatch[1]}${request.nextUrl.search}`, request.url);
      const res = NextResponse.redirect(cleanUrl, { status: 308 });
      res.headers.set("X-Robots-Tag", "noindex, nofollow");
      return res;
    }
    if (pathname === "/app" || pathname === "/app/") {
      const cleanUrl = new URL(`/${request.nextUrl.search}`, request.url);
      const res = NextResponse.redirect(cleanUrl, { status: 308 });
      res.headers.set("X-Robots-Tag", "noindex, nofollow");
      return res;
    }
  } else if (!isLocalHost) {
    const appOrigin = getConfiguredAppOrigin();
    if (appOrigin) {
      const localeAppMatch = LOCALE_APP_RE.exec(pathname);
      if (localeAppMatch) {
        return NextResponse.redirect(
          new URL(`/${localeAppMatch[1]}${request.nextUrl.search}`, appOrigin),
          { status: 308 },
        );
      }
      if (pathname === "/app" || pathname === "/app/") {
        return NextResponse.redirect(
          new URL(`/en${request.nextUrl.search}`, appOrigin),
          { status: 308 },
        );
      }
    }
  }

  const response = intlMiddleware(request);

  if (isAppSubdomain && response.status < 300) {
    const rewriteTarget = response.headers.get("x-middleware-rewrite");
    const targetPath = rewriteTarget
      ? new URL(rewriteTarget, request.url).pathname
      : pathname;

    const match = LOCALE_ROOT_RE.exec(targetPath);
    if (match) {
      const appUrl = new URL(`/${match[1]}/app${request.nextUrl.search}`, request.url);
      const rewritten = NextResponse.rewrite(appUrl);
      const setCookies = response.headers.getSetCookie?.() ?? [];
      response.headers.forEach((value, key) => {
        const lower = key.toLowerCase();
        if (lower !== "x-middleware-rewrite" && lower !== "set-cookie") {
          rewritten.headers.append(key, value);
        }
      });
      for (const cookie of setCookies) {
        rewritten.headers.append("set-cookie", cookie);
      }
      rewritten.headers.set("X-Robots-Tag", "noindex, nofollow");
      return rewritten;
    }
  }

  if (isAppSubdomain) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }

  return response;
}

export const config = {
  matcher: ["/((?!api|trpc|_next|_vercel|.*\\..*).*)"],
};

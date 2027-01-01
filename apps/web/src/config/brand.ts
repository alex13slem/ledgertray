import { BRAND_NAME } from "@ledgertray/shared";
import type { AppLocale } from "@/i18n/routing";

export { BRAND_NAME };
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://ledgertray.com"
).replace(/\/+$/, "");

export const APP_URL = (process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/+$/, "");

export const OPERATOR_NAME =
  process.env.NEXT_PUBLIC_OPERATOR_NAME?.trim() || "LedgerTray Operator";
export const OPERATOR_EMAIL =
  process.env.NEXT_PUBLIC_OPERATOR_EMAIL?.trim() || "support@ledgertray.com";
export const OPERATOR_TAX_ID =
  process.env.NEXT_PUBLIC_OPERATOR_TAX_ID?.trim() || "";
export const OPERATOR_REGISTRY =
  process.env.NEXT_PUBLIC_OPERATOR_REGISTRY?.trim() || "";
export const OPERATOR_ADDRESS =
  process.env.NEXT_PUBLIC_OPERATOR_ADDRESS?.trim() || "";
export const OPERATOR_JURISDICTION =
  process.env.NEXT_PUBLIC_OPERATOR_JURISDICTION?.trim() || "";

export const OG_LOCALE_MAP: Record<AppLocale, string> = {
  en: "en_US",
  he: "he_IL",
  ar: "ar_AE",
  es: "es_ES",
  de: "de_DE",
};

export function getCanonicalUrl(locale: AppLocale, subpath = ""): string {
  const cleanSub = subpath.replace(/^\/+|\/+$/g, "");
  return cleanSub ? `${SITE_URL}/${locale}/${cleanSub}` : `${SITE_URL}/${locale}`;
}

export function getAppHref(locale: AppLocale, path: "app" | "demo" = "app"): string {
  if (APP_URL && path === "app") {
    return `${APP_URL}/${locale}`;
  }
  return `/${locale}/${path}`;
}

export function getLocalAppPath(locale: AppLocale): string {
  if (typeof window !== "undefined") {
    return window.location.hostname.toLowerCase().startsWith("app.")
      ? `/${locale}`
      : `/${locale}/app`;
  }
  return APP_URL && /^https?:\/\/app\./i.test(APP_URL)
    ? `/${locale}`
    : `/${locale}/app`;
}

export function getSiteHref(locale: AppLocale, subpath = ""): string {
  const cleanSub = subpath.replace(/^\/+|\/+$/g, "");
  const suffix = cleanSub ? `/${cleanSub}` : "";
  if (APP_URL) {
    return `${SITE_URL}/${locale}${suffix}`;
  }
  return `/${locale}${suffix}`;
}

export function getLanguageAlternates(subpath = ""): Record<string, string> {
  const cleanSub = subpath.replace(/^\/+|\/+$/g, "");
  const suffix = cleanSub ? `/${cleanSub}` : "";
  return {
    en: `${SITE_URL}/en${suffix}`,
    he: `${SITE_URL}/he${suffix}`,
    ar: `${SITE_URL}/ar${suffix}`,
    es: `${SITE_URL}/es${suffix}`,
    de: `${SITE_URL}/de${suffix}`,
    "x-default": `${SITE_URL}/en${suffix}`,
  };
}

export function buildSubpageSocialMeta(input: {
  locale: AppLocale;
  subpath: string;
  title: string;
  description: string;
  ogImageAlt: string;
}) {
  const { locale, subpath, title, description, ogImageAlt } = input;
  const ogImageUrl = `${SITE_URL}/og/og-${locale}.jpg`;
  const canonical = getCanonicalUrl(locale, subpath);
  const fullTitle = `${title} | ${BRAND_NAME}`;
  return {
    title,
    description,
    alternates: { canonical, languages: getLanguageAlternates(subpath) },
    openGraph: {
      type: "website" as const,
      siteName: BRAND_NAME,
      title: fullTitle,
      description,
      url: canonical,
      locale: OG_LOCALE_MAP[locale],
      alternateLocale: Object.entries(OG_LOCALE_MAP)
        .filter(([code]) => code !== locale)
        .map(([, val]) => val),
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: ogImageAlt,
          type: "image/jpeg",
        },
      ],
    },
    twitter: {
      card: "summary_large_image" as const,
      title: fullTitle,
      description,
      images: [ogImageUrl],
    },
  };
}

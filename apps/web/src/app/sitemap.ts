import type { MetadataRoute } from "next";
import { getCanonicalUrl, getLanguageAlternates } from "@/config/brand";
import { GUIDE_SLUGS } from "@/features/guides/types";
import { locales } from "@/i18n/routing";

const LAST_MODIFIED = new Date("2026-12-30T00:00:00.000Z");

export default function sitemap(): MetadataRoute.Sitemap {
  const routes = [
    "",
    "pricing",
    "demo",
    ...GUIDE_SLUGS.map((slug) => `guides/${slug}`),
    "terms",
    "privacy",
    "refunds",
  ] as const;
  const lastModified = LAST_MODIFIED;

  return routes.flatMap((subpath) =>
    locales.map((locale) => ({
      url: getCanonicalUrl(locale, subpath),
      lastModified,
      changeFrequency:
        subpath === "" || subpath === "pricing"
          ? ("weekly" as const)
          : ("monthly" as const),
      priority:
        subpath === ""
          ? 1.0
          : subpath === "pricing"
            ? 0.9
            : subpath === "demo"
              ? 0.8
              : subpath.startsWith("guides/")
                ? 0.75
                : 0.4,
      alternates: {
        languages: getLanguageAlternates(subpath),
      },
    })),
  );
}

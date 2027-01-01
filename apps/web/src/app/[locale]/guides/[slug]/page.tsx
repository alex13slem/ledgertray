import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import {
  BRAND_NAME,
  buildSubpageSocialMeta,
  getCanonicalUrl,
  SITE_URL,
} from "@/config/brand";
import {
  getAllGuides,
  getGuide,
  GUIDE_SLUGS,
  isGuideSlug,
} from "@/features/guides";
import { GuidePage } from "@/features/guides/GuidePage";
import { locales, routing, type AppLocale } from "@/i18n/routing";

export function generateStaticParams() {
  return locales.flatMap((locale) =>
    GUIDE_SLUGS.map((slug) => ({ locale, slug })),
  );
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale: requestedLocale, slug } = await params;
  const locale = hasLocale(routing.locales, requestedLocale)
    ? (requestedLocale as AppLocale)
    : "en";
  if (!isGuideSlug(slug)) return {};

  const guide = getGuide(locale, slug);
  const t = await getTranslations({ locale, namespace: "meta" });

  return buildSubpageSocialMeta({
    locale,
    subpath: `guides/${slug}`,
    title: guide.metaTitle,
    description: guide.metaDescription,
    ogImageAlt: t("ogImageAlt"),
  });
}

export default async function GuideRoutePage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale: requestedLocale, slug } = await params;
  if (!hasLocale(routing.locales, requestedLocale) || !isGuideSlug(slug)) {
    notFound();
  }
  const locale = requestedLocale as AppLocale;
  setRequestLocale(locale);

  const guide = getGuide(locale, slug);
  const relatedGuides = getAllGuides(locale).filter((g) => g.slug !== slug);
  const canonical = getCanonicalUrl(locale, `guides/${slug}`);

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        headline: guide.title,
        description: guide.metaDescription,
        inLanguage: locale,
        dateModified: guide.updatedDate,
        datePublished: guide.updatedDate,
        mainEntityOfPage: canonical,
        author: { "@id": `${SITE_URL}/#organization` },
        publisher: {
          "@type": "Organization",
          "@id": `${SITE_URL}/#organization`,
          name: BRAND_NAME,
          url: SITE_URL,
          logo: `${SITE_URL}/icons/icon-512.png`,
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: BRAND_NAME,
            item: getCanonicalUrl(locale),
          },
          {
            "@type": "ListItem",
            position: 2,
            name: guide.metaTitle,
            item: canonical,
          },
        ],
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <GuidePage locale={locale} guide={guide} relatedGuides={relatedGuides} />
    </>
  );
}

import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import {
  BRAND_NAME,
  getCanonicalUrl,
  getLanguageAlternates,
  OG_LOCALE_MAP,
  OPERATOR_EMAIL,
  OPERATOR_NAME,
  SITE_URL,
} from "@/config/brand";
import { LandingPage } from "@/features/marketing/LandingPage";
import { locales, routing, type AppLocale } from "@/i18n/routing";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: requestedLocale } = await params;
  const locale = hasLocale(routing.locales, requestedLocale)
    ? (requestedLocale as AppLocale)
    : "en";
  const t = await getTranslations({ locale, namespace: "meta" });
  const ogImageUrl = `${SITE_URL}/og/og-${locale}.jpg`;
  const canonical = getCanonicalUrl(locale);

  return {
    title: { absolute: t("title") },
    description: t("description"),
    alternates: {
      canonical,
      languages: getLanguageAlternates(),
    },
    openGraph: {
      type: "website",
      siteName: BRAND_NAME,
      title: t("ogTitle"),
      description: t("ogDescription"),
      url: canonical,
      locale: OG_LOCALE_MAP[locale],
      alternateLocale: locales
        .filter((item) => item !== locale)
        .map((item) => OG_LOCALE_MAP[item]),
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: t("ogImageAlt"),
          type: "image/jpeg",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: t("ogTitle"),
      description: t("ogDescription"),
      images: [ogImageUrl],
    },
  };
}

function buildStructuredData(locale: AppLocale, description: string) {
  const pricingUrl = getCanonicalUrl(locale, "pricing");
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${SITE_URL}/#organization`,
        name: BRAND_NAME,
        legalName: OPERATOR_NAME,
        url: SITE_URL,
        logo: `${SITE_URL}/icons/icon-512.png`,
        email: OPERATOR_EMAIL,
      },
      {
        "@type": "SoftwareApplication",
        "@id": `${SITE_URL}/#software`,
        name: BRAND_NAME,
        description,
        url: getCanonicalUrl(locale),
        image: `${SITE_URL}/og/og-${locale}.jpg`,
        applicationCategory: "FinanceApplication",
        operatingSystem: "Web, PWA",
        inLanguage: [...locales],
        publisher: { "@id": `${SITE_URL}/#organization` },
        offers: [
          {
            "@type": "Offer",
            name: "Free Core",
            price: "0",
            priceCurrency: "USD",
            availability: "https://schema.org/InStock",
            url: pricingUrl,
          },
          {
            "@type": "Offer",
            name: "Pro Monthly",
            price: "6",
            priceCurrency: "USD",
            availability: "https://schema.org/InStock",
            url: pricingUrl,
            priceSpecification: {
              "@type": "UnitPriceSpecification",
              price: "6",
              priceCurrency: "USD",
              unitCode: "MON",
            },
          },
          {
            "@type": "Offer",
            name: "Pro Yearly",
            price: "49",
            priceCurrency: "USD",
            availability: "https://schema.org/InStock",
            url: pricingUrl,
            priceSpecification: {
              "@type": "UnitPriceSpecification",
              price: "49",
              priceCurrency: "USD",
              unitCode: "ANN",
            },
          },
          {
            "@type": "Offer",
            name: "Pro Lifetime",
            price: "99",
            priceCurrency: "USD",
            availability: "https://schema.org/InStock",
            url: pricingUrl,
          },
        ],
      },
    ],
  };
}

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: requestedLocale } = await params;
  if (!hasLocale(routing.locales, requestedLocale)) notFound();
  const locale = requestedLocale as AppLocale;
  setRequestLocale(locale);
  const tMeta = await getTranslations({ locale, namespace: "meta" });
  const jsonLd = buildStructuredData(locale, tMeta("description"));

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <LandingPage locale={locale} />
    </>
  );
}

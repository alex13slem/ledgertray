import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { buildSubpageSocialMeta } from "@/config/brand";
import { PricingPage } from "@/features/marketing/PricingPage";
import { routing, type AppLocale } from "@/i18n/routing";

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
  return buildSubpageSocialMeta({
    locale,
    subpath: "pricing",
    title: t("pricingTitle"),
    description: t("pricingDescription"),
    ogImageAlt: t("ogImageAlt"),
  });
}

export default async function LocalePricingPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  return <PricingPage locale={locale as AppLocale} />;
}

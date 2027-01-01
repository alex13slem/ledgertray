import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { buildSubpageSocialMeta } from "@/config/brand";
import { LegalDocumentPage } from "@/features/legal/LegalDocumentPage";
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
    subpath: "refunds",
    title: t("refundsTitle"),
    description: t("refundsDescription"),
    ogImageAlt: t("ogImageAlt"),
  });
}

export default async function RefundsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  return <LegalDocumentPage locale={locale as AppLocale} kind="refunds" />;
}

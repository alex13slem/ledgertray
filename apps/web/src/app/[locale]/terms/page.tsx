import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { buildSubpageSocialMeta, OPERATOR_NAME } from "@/config/brand";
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
    subpath: "terms",
    title: t("termsTitle"),
    description: t("termsDescription", { operator: OPERATOR_NAME }),
    ogImageAlt: t("ogImageAlt"),
  });
}

export default async function TermsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }
  setRequestLocale(locale);
  return <LegalDocumentPage locale={locale as AppLocale} kind="terms" />;
}

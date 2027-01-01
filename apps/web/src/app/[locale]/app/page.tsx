import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { makeQueryClient } from "@/features/query/query-client";
import { AppEntry } from "@/features/workbench/AppEntry";
import { prefetchLiveAppQueries } from "@/features/workbench/server-api";
import { routing, type AppLocale } from "@/i18n/routing";

export const dynamic = "force-dynamic";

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
  return {
    title: t("appTitle"),
    alternates: undefined,
    robots: { index: false, follow: false },
  };
}

export default async function AppPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  const queryClient = makeQueryClient();
  await prefetchLiveAppQueries(queryClient);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <AppEntry locale={locale as AppLocale} />
    </HydrationBoundary>
  );
}

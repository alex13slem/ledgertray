import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { EmailActionView } from "@/features/emails/EmailActionView";
import { routing } from "@/i18n/routing";

export const metadata: Metadata = {
  title: "Unsubscribe | LedgerTray",
  robots: { index: false, follow: false },
};

export default async function UnsubscribePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const { token } = await searchParams;
  return <EmailActionView mode="unsubscribe" token={typeof token === "string" ? token : ""} />;
}

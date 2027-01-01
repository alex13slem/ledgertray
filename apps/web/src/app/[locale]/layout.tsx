import { UiProvider } from "@ledgertray/ui";
import type { Metadata, Viewport } from "next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server";
import {
  IBM_Plex_Mono,
  IBM_Plex_Sans,
  IBM_Plex_Sans_Arabic,
  IBM_Plex_Sans_Hebrew,
} from "next/font/google";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { BRAND_NAME, SITE_URL } from "@/config/brand";
import { PwaInstallProvider } from "@/features/pwa/PwaInstallProvider";
import { QueryProvider } from "@/features/query/QueryProvider";
import { ThemeProvider } from "@/features/theme/ThemeProvider";
import { isRtlLocale, routing, toBcp47, type AppLocale } from "@/i18n/routing";
import "../globals.css";

const plexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plex-sans",
  display: "swap",
});

const plexHebrew = IBM_Plex_Sans_Hebrew({
  subsets: ["hebrew", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plex-hebrew",
  display: "swap",
});

const plexArabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plex-arabic",
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-plex-mono",
  display: "swap",
});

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
    metadataBase: new URL(SITE_URL),
    title: {
      default: t("title"),
      template: `%s | ${BRAND_NAME}`,
    },
    description: t("description"),
    applicationName: BRAND_NAME,
    icons: {
      icon: [
        { url: "/icon.svg", type: "image/svg+xml" },
        { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
        { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      ],
      apple: [
        {
          url: "/icons/apple-touch-icon.png",
          sizes: "180x180",
          type: "image/png",
        },
      ],
    },
    appleWebApp: {
      capable: true,
      statusBarStyle: "default",
      title: BRAND_NAME,
    },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F1F3F2" },
    { media: "(prefers-color-scheme: dark)", color: "#0D1116" },
  ],
};

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale: requestedLocale } = await params;
  if (!hasLocale(routing.locales, requestedLocale)) {
    notFound();
  }

  const locale = requestedLocale as AppLocale;
  setRequestLocale(locale);
  const messages = await getMessages();
  const dir = isRtlLocale(locale) ? "rtl" : "ltr";
  const fontVars = `${plexSans.variable} ${plexHebrew.variable} ${plexArabic.variable} ${plexMono.variable}`;
  const sansStack =
    locale === "ar"
      ? "var(--font-plex-arabic), var(--font-plex-sans), system-ui, sans-serif"
      : locale === "he"
        ? "var(--font-plex-hebrew), var(--font-plex-sans), system-ui, sans-serif"
        : "var(--font-plex-sans), var(--font-plex-arabic), var(--font-plex-hebrew), system-ui, sans-serif";

  return (
    <html
      lang={locale}
      dir={dir}
      className={`${fontVars} motion-safe:scroll-smooth`}
      data-scroll-behavior="smooth"
      style={
        {
          "--font-ui-sans": sansStack,
          "--font-ui-mono": "var(--font-plex-mono), ui-monospace, monospace",
        } as React.CSSProperties
      }
      suppressHydrationWarning
    >
      <body className="bg-canvas text-ink font-sans antialiased">
        <NextIntlClientProvider messages={messages}>
          <QueryProvider>
            <ThemeProvider>
              <UiProvider locale={toBcp47(locale)}>
                <PwaInstallProvider>{children}</PwaInstallProvider>
              </UiProvider>
            </ThemeProvider>
          </QueryProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}

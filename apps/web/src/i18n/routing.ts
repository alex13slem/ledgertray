import { APP_LOCALES, isRtlLocale, type AppLocale } from "@ledgertray/shared";
import { defineRouting } from "next-intl/routing";

export const locales = APP_LOCALES;
export { isRtlLocale, type AppLocale };

export const defaultLocale: AppLocale = "en";

export const routing = defineRouting({
  locales,
  defaultLocale,
  localePrefix: "always",
});

export function toBcp47(locale: AppLocale): string {
  switch (locale) {
    case "he":
      return "he-IL";
    case "ar":
      return "ar-AE-u-nu-latn";
    case "es":
      return "es-ES";
    case "de":
      return "de-DE";
    default:
      return "en-US";
  }
}

export const localeShortLabels: Record<AppLocale, string> = {
  en: "EN",
  he: "עב",
  ar: "عربي",
  es: "ES",
  de: "DE",
};

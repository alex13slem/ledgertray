import { getLocale, getTranslations } from "next-intl/server";
import { ErrorStatePage } from "@/components/ErrorStatePage";
import { getSiteHref } from "@/config/brand";
import type { AppLocale } from "@/i18n/routing";

export default async function LocaleNotFound() {
  const [locale, t] = await Promise.all([
    getLocale(),
    getTranslations("errorPages"),
  ]);
  return (
    <ErrorStatePage
      statusCode="404"
      title={t("notFoundTitle")}
      description={t("notFoundBody")}
      homeLabel={t("backHome")}
      homeHref={getSiteHref(locale as AppLocale)}
      secondaryLabel={t("openDemo")}
      secondaryHref={`/${locale}/demo`}
    />
  );
}

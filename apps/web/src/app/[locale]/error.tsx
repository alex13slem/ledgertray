"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect } from "react";
import { ErrorStatePage } from "@/components/ErrorStatePage";
import { getSiteHref } from "@/config/brand";
import type { AppLocale } from "@/i18n/routing";

export default function LocaleError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const locale = useLocale();
  const t = useTranslations("errorPages");

  useEffect(() => {
    console.error("[locale-error-boundary]", error);
  }, [error]);

  return (
    <ErrorStatePage
      statusCode="500"
      title={t("serverErrorTitle")}
      description={t("serverErrorBody")}
      homeLabel={t("backHome")}
      homeHref={getSiteHref(locale as AppLocale)}
      retryLabel={t("tryAgain")}
      onRetry={reset}
    />
  );
}

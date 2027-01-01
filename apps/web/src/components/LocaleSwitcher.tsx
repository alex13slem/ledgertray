"use client";

import { SegmentGroup } from "@ledgertray/ui";
import { useTranslations } from "next-intl";
import { usePathname, useRouter } from "@/i18n/navigation";
import { localeShortLabels, locales, type AppLocale } from "@/i18n/routing";

export interface LocaleSwitcherProps {
  locale: AppLocale;
  size?: "xs" | "sm";
  fullWidth?: boolean;
  onSwitched?: () => void;
  className?: string;
}

export function LocaleSwitcher({
  locale,
  size = "xs",
  fullWidth = false,
  onSwitched,
  className,
}: LocaleSwitcherProps) {
  const t = useTranslations();
  const pathname = usePathname();
  const router = useRouter();

  return (
    <SegmentGroup
      value={locale}
      ariaLabel={t("nav.language")}
      size={size}
      fullWidth={fullWidth}
      className={className}
      onValueChange={(next) => {
        onSwitched?.();
        const search =
          typeof window !== "undefined" ? window.location.search : "";
        router.replace(search ? `${pathname}${search}` : pathname, {
          locale: next as AppLocale,
        });
      }}
      options={locales.map((code) => ({
        value: code,
        label: localeShortLabels[code],
      }))}
    />
  );
}

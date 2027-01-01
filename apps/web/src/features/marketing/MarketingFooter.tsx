"use client";

import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { LocaleSwitcher } from "@/components/LocaleSwitcher";
import {
  OPERATOR_JURISDICTION,
  OPERATOR_NAME,
  OPERATOR_TAX_ID,
} from "@/config/brand";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";

const PublicContactModal = dynamic(
  () => import("./PublicContactModal").then((m) => m.PublicContactModal),
  { ssr: false },
);

export function MarketingFooter({ locale }: { locale: AppLocale }) {
  const t = useTranslations();
  const [contactOpen, setContactOpen] = useState(false);
  const [contactMounted, setContactMounted] = useState(false);

  return (
    <footer className="border-t border-line bg-canvas">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-xs text-ink-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="space-y-1 text-start">
          <p className="font-semibold text-ink" translate="no">
            {t("brand.name")}
          </p>
          <p>
            {OPERATOR_TAX_ID && OPERATOR_JURISDICTION
              ? t("marketing.footerOperatorWithTaxId", {
                  operator: OPERATOR_NAME,
                  jurisdiction: OPERATOR_JURISDICTION,
                  taxId: OPERATOR_TAX_ID,
                })
              : t("marketing.footerOperator", { operator: OPERATOR_NAME })}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <Link
            href="/guides/gemini-free-api-key"
            className="hover:text-ink transition-colors"
          >
            {t("guides.footerLink")}
          </Link>
          <Link href="/pricing" className="hover:text-ink transition-colors">
            {t("nav.pricing")}
          </Link>
          <Link href="/demo" className="hover:text-ink transition-colors">
            {t("nav.demo")}
          </Link>
          <Link href="/privacy" className="hover:text-ink transition-colors">
            {t("nav.privacy")}
          </Link>
          <Link href="/terms" className="hover:text-ink transition-colors">
            {t("nav.terms")}
          </Link>
          <Link href="/refunds" className="hover:text-ink transition-colors">
            {t("nav.refunds")}
          </Link>
          <button
            type="button"
            onClick={() => {
              setContactMounted(true);
              setContactOpen(true);
            }}
            className="font-medium text-accent hover:underline underline-offset-2 cursor-pointer"
          >
            {t("contact.footerLink")}
          </button>
          <LocaleSwitcher locale={locale} className="sm:hidden" />
        </div>
      </div>

      {contactMounted ? (
        <PublicContactModal
          open={contactOpen}
          onOpenChange={setContactOpen}
          locale={locale}
        />
      ) : null}
    </footer>
  );
}

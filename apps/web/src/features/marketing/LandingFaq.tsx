"use client";

import { Accordion, Icon } from "@ledgertray/ui";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";

interface FaqLink {
  href: string;
  labelKey: string;
}

interface FaqItem {
  id: string;
  link?: FaqLink;
  secondaryLink?: FaqLink;
  externalPdf?: FaqLink;
}

const FAQ_ITEMS: readonly FaqItem[] = [
  {
    id: "q1",
    link: { href: "/guides/gemini-free-api-key", labelKey: "faq.q1Link" },
  },
  {
    id: "q2",
    link: { href: "/guides/google-sheets-receipt-tracker", labelKey: "faq.q2Link" },
    secondaryLink: {
      href: "/guides/free-receipt-spreadsheet-template",
      labelKey: "faq.q2TemplateLink",
    },
  },
  {
    id: "q3",
    secondaryLink: {
      href: "/guides/osek-patur-receipt-tracker",
      labelKey: "faq.q3IsraelLink",
    },
    externalPdf: {
      href: "/samples/ledgertray-sample-report.pdf",
      labelKey: "faq.q3Link",
    },
  },
  { id: "q4" },
  {
    id: "q5",
    link: {
      href: "/guides/dext-expensify-alternative",
      labelKey: "faq.q5CompareLink",
    },
  },
  {
    id: "q6",
    link: { href: "/pricing", labelKey: "faq.q6Link" },
    secondaryLink: { href: "/guides/mcp-accounting-agent", labelKey: "faq.q6McpLink" },
  },
];

export function LandingFaq({ locale }: { locale: AppLocale }) {
  const t = useTranslations();

  const items = FAQ_ITEMS.map((item) => ({
    value: item.id,
    title: t(`faq.${item.id}Title`),
    content: (
      <div className="space-y-2.5">
        <p className="max-w-[70ch]">{t(`faq.${item.id}Body`)}</p>
        {item.link || item.secondaryLink || item.externalPdf ? (
          <div className="flex flex-wrap items-center gap-4">
            {item.link ? (
              <Link
                href={item.link.href}
                className="text-xs font-medium text-accent underline underline-offset-2 hover:opacity-80"
              >
                {t(item.link.labelKey)}
              </Link>
            ) : null}
            {item.secondaryLink ? (
              <Link
                href={item.secondaryLink.href}
                className="text-xs font-medium text-accent underline underline-offset-2 hover:opacity-80"
              >
                {t(item.secondaryLink.labelKey)}
              </Link>
            ) : null}
            {item.externalPdf ? (
              <a
                href={item.externalPdf.href}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-accent underline underline-offset-2 hover:opacity-80"
              >
                <Icon name="file-text" className="size-3" />
                <span>{t(item.externalPdf.labelKey)}</span>
                <Icon name="external-link" className="size-3" />
              </a>
            ) : null}
          </div>
        ) : null}
      </div>
    ),
  }));

  return (
    <section
      id="faq"
      data-locale={locale}
      className="border-t border-line bg-canvas"
    >
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
        <div className="max-w-2xl text-start">
          <h2 className="text-balance text-2xl font-semibold tracking-tight text-ink">
            {t("faq.title")}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            {t("faq.subtitle")}
          </p>
        </div>

        <Accordion items={items} className="mt-6" />
      </div>
    </section>
  );
}

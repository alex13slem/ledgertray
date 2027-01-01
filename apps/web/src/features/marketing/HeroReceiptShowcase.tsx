"use client";

import {
  Badge,
  BidiText,
  Icon,
  TabsContent,
  TabsList,
  TabsRoot,
  TabsTrigger,
} from "@ledgertray/ui";
import { useTranslations } from "next-intl";
import { useState } from "react";

interface ShowcaseSlip {
  code: "IL" | "OM" | "DE" | "ES";
  tabLabel: string;
  vendor: string;
  taxId: string;
  number: string;
  subtotal: string;
  taxPct: string;
  tax: string;
  total: string;
  drivePath: string;
}

const SLIPS: readonly ShowcaseSlip[] = [
  {
    code: "IL",
    tabLabel: "IL ₪",
    vendor: "Tel Aviv Beauty Supply",
    taxId: "516204918",
    number: "REC-2026-4081",
    subtotal: "₪ 1,254.24",
    taxPct: "18%",
    tax: "₪ 225.76",
    total: "₪ 1,480.00",
    drivePath: "LedgerTray/Lina Studio/2026-12/Approved/",
  },
  {
    code: "OM",
    tabLabel: "OM OMR",
    vendor: "Muscat Craft Packaging",
    taxId: "OM1100492817",
    number: "REC-OM-1019",
    subtotal: "OMR 11.786",
    taxPct: "5%",
    tax: "OMR 0.589",
    total: "OMR 12.375",
    drivePath: "LedgerTray/Muscat Shop/2026-12/Approved/",
  },
  {
    code: "DE",
    tabLabel: "DE €",
    vendor: "Studio Mitte GmbH",
    taxId: "DE298441203",
    number: "RE-2026-0842",
    subtotal: "€ 300.00",
    taxPct: "19%",
    tax: "€ 57.00",
    total: "€ 357.00",
    drivePath: "LedgerTray/Studio Mitte/2026-12/Approved/",
  },
  {
    code: "ES",
    tabLabel: "ES €",
    vendor: "Taller Gráfica Madrid SL",
    taxId: "B87654321",
    number: "FAC-2026-1194",
    subtotal: "€ 200.00",
    taxPct: "21%",
    tax: "€ 42.00",
    total: "€ 242.00",
    drivePath: "LedgerTray/Taller Madrid/2026-12/Approved/",
  },
];

export function HeroReceiptShowcase() {
  const t = useTranslations();
  const [activeCode, setActiveCode] = useState<string>("IL");

  return (
    <div className="rounded-[var(--radius-pane)] border border-line bg-subtle/60 p-4 sm:p-5">
      <TabsRoot
        value={activeCode}
        onValueChange={(details) => setActiveCode(details.value)}
      >
        <TabsList className="mb-3 grid grid-cols-4 gap-1 rounded-[var(--radius-control)] border border-line bg-surface p-1">
          {SLIPS.map((item) => (
            <TabsTrigger
              key={item.code}
              value={item.code}
              className="mb-0 rounded-[3px] border-b-0 px-2 py-1.5 font-mono text-[11px] font-medium data-[selected]:bg-accent data-[selected]:text-accent-fg"
            >
              <bdi dir="ltr">{item.tabLabel}</bdi>
            </TabsTrigger>
          ))}
        </TabsList>

        {SLIPS.map((slip) => (
          <TabsContent key={slip.code} value={slip.code} className="pt-0">
            <div
              style={{ boxShadow: "var(--shadow-paper)" }}
              className="rounded-[var(--radius-control)] border border-line-strong/80 bg-paper p-5 text-start"
            >
              <div className="flex items-start justify-between gap-3 border-b border-line pb-3.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">
                    {slip.vendor}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-ink-muted font-mono">
                    <BidiText>{slip.number}</BidiText>
                    <span>
                      <BidiText>{slip.taxId}</BidiText>
                    </span>
                  </p>
                </div>
                <Badge tone="approved">{t("status.approved")}</Badge>
              </div>

              <div className="mt-4 space-y-2 text-xs">
                <div className="flex justify-between text-ink-muted">
                  <span>{t("inspector.subtotal")}</span>
                  <BidiText mono className="tabular-nums text-ink">
                    {slip.subtotal}
                  </BidiText>
                </div>
                <div className="flex justify-between text-ink-muted">
                  <span>
                    {t(`taxLabels.${slip.code}`)} <bdi dir="ltr">{slip.taxPct}</bdi>
                  </span>
                  <BidiText mono className="tabular-nums text-ink">
                    {slip.tax}
                  </BidiText>
                </div>
                <div className="flex justify-between border-t border-line pt-2 text-sm font-semibold text-ink">
                  <span>{t("inspector.totalAmount")}</span>
                  <BidiText mono className="tabular-nums">
                    {slip.total}
                  </BidiText>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 rounded-[var(--radius-control)] border border-approved/30 bg-approved-bg px-3 py-2 text-[11px] font-medium text-approved">
                <Icon name="check-circle-2" className="size-3.5" />
                <span>{t("marketing.previewBadge")}</span>
              </div>

              <p
                className="mt-3 truncate font-mono text-[11px] text-ink-muted"
                dir="ltr"
              >
                {slip.drivePath}
              </p>
            </div>
          </TabsContent>
        ))}
      </TabsRoot>
    </div>
  );
}

"use client";

import { BidiText, Button, Icon, SelectField, Skeleton } from "@ledgertray/ui";
import { useTranslations } from "next-intl";
import { useId, useMemo, type RefObject } from "react";
import { toBcp47, type AppLocale } from "@/i18n/routing";
import { formatMoney, type DemoInvoice } from "./demo-data";

export interface MonthlySummaryBarProps {
  invoices: DemoInvoice[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  searchInputRef?: RefObject<HTMLInputElement | null>;
  monthFilter: string;
  onMonthFilterChange: (m: string) => void;
  availableMonths: string[];
  categoryFilter: string;
  onCategoryFilterChange: (c: string) => void;
  availableCategories: string[];
  vatRegistered: boolean;
  spreadsheetUrl?: string;
  loading?: boolean;
  locale: AppLocale;
}

export function MonthlySummaryBar({
  invoices,
  searchQuery,
  onSearchChange,
  searchInputRef,
  monthFilter,
  onMonthFilterChange,
  availableMonths,
  categoryFilter,
  onCategoryFilterChange,
  availableCategories,
  vatRegistered,
  spreadsheetUrl,
  loading = false,
  locale,
}: MonthlySummaryBarProps) {
  const t = useTranslations();
  const bcp47 = toBcp47(locale);
  const searchInputId = useId();

  const totals = useMemo(() => {
    const approved: Array<[string, number]> = [];
    const inReview: Array<[string, number]> = [];
    const vatApproved: Array<[string, number]> = [];
    const map = new Map<string, { approved: number; inReview: number; vatApproved: number }>();

    for (const inv of invoices) {
      const cur = map.get(inv.currency) ?? { approved: 0, inReview: 0, vatApproved: 0 };
      if (inv.status === "approved") {
        cur.approved += inv.amountMillis;
        cur.vatApproved += inv.taxMillis ?? 0;
      } else if (inv.status === "in_review") {
        cur.inReview += inv.amountMillis;
      }
      map.set(inv.currency, cur);
    }

    for (const [currency, bucket] of map.entries()) {
      if (bucket.approved !== 0) approved.push([currency, bucket.approved]);
      if (bucket.inReview !== 0) inReview.push([currency, bucket.inReview]);
      if (bucket.vatApproved !== 0) vatApproved.push([currency, bucket.vatApproved]);
    }
    return { approved, inReview, vatApproved };
  }, [invoices]);

  return (
    <div className="flex min-h-[54px] flex-col gap-2.5 rounded-[var(--radius-pane)] border border-line bg-surface px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
      {loading ? (
        <div aria-busy="true" className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-4 w-24" />
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
          <span className="font-medium text-ink-muted tabular-nums">
            {t("summary.count", { count: invoices.length })}
          </span>

          {totals.approved.length > 0 ? (
            <span className="inline-flex flex-wrap items-center gap-1.5">
              <span className="text-ink-muted">{t("summary.approved")}:</span>
              {totals.approved.map(([currency, amount]) => (
                <BidiText key={currency} mono className="font-semibold text-approved tabular-nums">
                  {formatMoney(amount, currency, bcp47)}
                </BidiText>
              ))}
            </span>
          ) : null}

          {totals.inReview.length > 0 ? (
            <span className="inline-flex flex-wrap items-center gap-1.5">
              <span className="text-ink-muted">{t("summary.inReview")}:</span>
              {totals.inReview.map(([currency, amount]) => (
                <BidiText key={currency} mono className="font-semibold text-review tabular-nums">
                  {formatMoney(amount, currency, bcp47)}
                </BidiText>
              ))}
            </span>
          ) : null}

          {vatRegistered && totals.vatApproved.length > 0 ? (
            <span className="inline-flex flex-wrap items-center gap-1.5">
              <span className="text-ink-muted">{t("summary.vatApproved")}:</span>
              {totals.vatApproved.map(([currency, amount]) => (
                <BidiText key={currency} mono className="font-medium text-ink tabular-nums">
                  {formatMoney(amount, currency, bcp47)}
                </BidiText>
              ))}
            </span>
          ) : null}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {availableMonths.length > 1 || monthFilter !== "all" ? (
          <SelectField
            size="sm"
            ariaLabel={t("summary.filterMonth")}
            value={monthFilter}
            onValueChange={onMonthFilterChange}
            options={[
              { value: "all", label: t("summary.allMonths") },
              ...availableMonths.map((m) => ({ value: m, label: m })),
            ]}
            className="min-w-[7.5rem]"
          />
        ) : null}

        {availableCategories.length > 1 || categoryFilter !== "all" ? (
          <SelectField
            size="sm"
            ariaLabel={t("summary.filterCategory")}
            value={categoryFilter}
            onValueChange={onCategoryFilterChange}
            options={[
              { value: "all", label: t("summary.allCategories") },
              ...availableCategories.map((c) => ({
                value: c,
                label: t.has(`categories.${c}`) ? t(`categories.${c}`) : c,
              })),
            ]}
            className="min-w-[8.5rem] max-w-[11rem]"
          />
        ) : null}

        <div className="relative flex flex-1 items-center sm:w-56 sm:flex-none">
          <label htmlFor={searchInputId} className="sr-only">
            {t("summary.searchPlaceholder")}
          </label>
          <Icon
            name="search"
            className="pointer-events-none absolute start-2.5 size-3.5 text-ink-muted"
          />
          <input
            id={searchInputId}
            ref={searchInputRef}
            type="search"
            name="receipt-search"
            autoComplete="off"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && searchQuery) {
                e.stopPropagation();
                onSearchChange("");
              }
            }}
            placeholder={t("summary.searchPlaceholder")}
            className="h-8 w-full rounded-[var(--radius-control)] border border-line bg-canvas ps-8 pe-8 text-xs text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-accent"
          />
          {searchQuery ? (
            <button
              type="button"
              aria-label={t("summary.clearSearch")}
              onClick={() => {
                onSearchChange("");
                searchInputRef?.current?.focus();
              }}
              className="absolute end-1 inline-flex size-6 items-center justify-center rounded-[3px] text-ink-muted hover:bg-subtle hover:text-ink cursor-pointer"
            >
              <Icon name="x" className="size-3" />
            </button>
          ) : (
            <kbd
              aria-hidden="true"
              className="pointer-events-none absolute end-2 hidden rounded-[3px] border border-line bg-surface px-1 py-0.5 font-mono text-[10px] leading-none text-ink-muted sm:inline-flex"
            >
              /
            </kbd>
          )}
        </div>

        {spreadsheetUrl ? (
          <Button variant="secondary" size="sm" asChild className="h-8 shrink-0">
            <a href={spreadsheetUrl} target="_blank" rel="noreferrer">
              <Icon name="table-2" className="size-3.5" />
              <span className="hidden md:inline">{t("nav.openSheet")}</span>
              <Icon name="external-link" className="size-3" />
            </a>
          </Button>
        ) : null}
      </div>
    </div>
  );
}

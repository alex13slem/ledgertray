"use client";

import {
  Badge,
  BidiText,
  Button,
  Icon,
  Panel,
  SegmentGroup,
  Skeleton,
  cn,
  type BadgeTone,
} from "@ledgertray/ui";
import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { toBcp47, type AppLocale } from "@/i18n/routing";
import {
  formatDate,
  formatMoney,
  type DemoInvoice,
  type InvoiceStatus,
} from "./demo-data";

export type QueueFilter = "all" | InvoiceStatus;

const statusTone: Record<InvoiceStatus, BadgeTone> = {
  approved: "approved",
  in_review: "review",
  returned: "rejected",
};

const FILTER_ORDER: readonly QueueFilter[] = [
  "all",
  "in_review",
  "approved",
  "returned",
];

export interface InvoiceQueueProps {
  invoices: DemoInvoice[];
  filteredInvoices: DemoInvoice[];
  filter: QueueFilter;
  onFilterChange: (next: QueueFilter) => void;
  selectedId: string;
  onSelect: (id: string) => void;
  onOpenUpload: () => void;
  loading?: boolean;
  isPlaceholderData?: boolean;
  hasActiveSearch?: boolean;
  onResetFilters?: () => void;
  arrivedIds?: ReadonlySet<string>;
  arrivedLabel?: string;
  onShowArrived?: () => void;
  onDismissArrived?: () => void;
  locale: AppLocale;
}

export function InvoiceQueue({
  invoices,
  filteredInvoices,
  filter,
  onFilterChange,
  selectedId,
  onSelect,
  onOpenUpload,
  loading = false,
  isPlaceholderData = false,
  hasActiveSearch = false,
  onResetFilters,
  arrivedIds,
  arrivedLabel,
  onShowArrived,
  onDismissArrived,
  locale,
}: InvoiceQueueProps) {
  const t = useTranslations();
  const bcp47 = toBcp47(locale);

  const counts = useMemo(() => {
    const result: Record<QueueFilter, number> = {
      all: invoices.length,
      in_review: 0,
      approved: 0,
      returned: 0,
    };
    for (const inv of invoices) result[inv.status] += 1;
    return result;
  }, [invoices]);

  return (
    <Panel className="overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-ink text-start">
            {t("queue.title")}
          </h2>
        </div>
        {invoices.length > 0 ? (
          <Button variant="primary" size="sm" onClick={onOpenUpload} className="hidden xl:inline-flex">
            <Icon name="upload" className="size-3.5" />
            <span>{t("queue.uploadButton")}</span>
          </Button>
        ) : null}
      </div>

      {loading ? (
        <div
          aria-hidden="true"
          className="flex flex-wrap items-center gap-1.5 border-b border-line bg-canvas/70 px-3 py-2"
        >
          <Skeleton className="h-7 w-14" />
          <Skeleton className="h-7 w-20" />
          <Skeleton className="h-7 w-20" />
          <Skeleton className="h-7 w-16" />
        </div>
      ) : invoices.length > 0 ? (
        <div className="border-b border-line bg-canvas/70 px-3 py-2">
          <SegmentGroup
            value={filter}
            onValueChange={(next) => onFilterChange(next as QueueFilter)}
            ariaLabel={t("queue.title")}
            size="xs"
            wrap
            options={FILTER_ORDER.map((item) => ({
              value: item,
              label: (
                <>
                  <span>
                    {item === "all" ? t("queue.filterAll") : t(`status.${item}`)}
                  </span>
                  <span className="tabular-nums text-[10px] text-ink-muted">
                    {counts[item]}
                  </span>
                </>
              ),
            }))}
          />
        </div>
      ) : null}

      {arrivedIds && arrivedIds.size > 0 && arrivedLabel ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-between gap-2 border-b border-accent/20 bg-accent/[0.06] px-3.5 py-2 text-xs text-accent"
        >
          <div className="flex min-w-0 items-center gap-2">
            <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-accent" />
            <span className="truncate font-medium">{arrivedLabel}</span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {onShowArrived ? (
              <button
                type="button"
                onClick={onShowArrived}
                className="text-xs font-semibold underline underline-offset-2 hover:opacity-80 cursor-pointer"
              >
                {t("queue.showArrived")}
              </button>
            ) : null}
            {onDismissArrived ? (
              <button
                type="button"
                onClick={onDismissArrived}
                aria-label={t("nav.dismiss")}
                className="inline-flex size-6 items-center justify-center rounded-[3px] text-accent/80 hover:bg-accent/10 hover:text-accent cursor-pointer"
              >
                <Icon name="x" className="size-3.5" />
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {loading ? (
        <ul className="divide-y divide-line" aria-busy="true" aria-label={t("queue.loading")}>
          {[0, 1, 2, 3].map((row) => (
            <li key={row} className="flex items-start justify-between gap-3 px-4 py-3.5">
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-3.5 w-3/5" />
                <Skeleton className="h-3 w-2/5" />
                <Skeleton className="h-4 w-16" />
              </div>
              <Skeleton className="h-4 w-16 shrink-0" />
            </li>
          ))}
        </ul>
      ) : invoices.length === 0 ? (
        <div className="px-4 py-10 text-center text-xs text-ink-muted">
          <p>{t("queue.empty")}</p>
        </div>
      ) : filteredInvoices.length === 0 ? (
        <div className="space-y-2.5 px-4 py-8 text-center text-xs text-ink-muted">
          <p>{t("queue.emptyFiltered")}</p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => (onResetFilters ? onResetFilters() : onFilterChange("all"))}
          >
            {hasActiveSearch ? t("queue.resetFilters") : t("queue.filterAll")}
          </Button>
        </div>
      ) : (
        <ul
          className={cn(
            "divide-y divide-line transition-opacity",
            isPlaceholderData && "opacity-60",
          )}
          role="list"
          aria-busy={isPlaceholderData || undefined}
        >
          {filteredInvoices.map((invoice) => {
            const selected = invoice.id === selectedId;
            const isArrived = !selected && Boolean(arrivedIds?.has(invoice.id));
            return (
              <li key={invoice.id}>
                <button
                  type="button"
                  onClick={() => onSelect(invoice.id)}
                  aria-current={selected ? "true" : undefined}
                  className={cn(
                    "flex w-full items-start justify-between gap-3 border-s-[3px] px-3.5 py-3 text-start transition-colors cursor-pointer",
                    selected
                      ? "border-s-accent bg-subtle/80"
                      : isArrived
                        ? "border-s-accent/45 bg-accent/[0.04] hover:bg-accent/[0.08]"
                        : "border-s-transparent bg-surface hover:bg-subtle/45",
                  )}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-sm font-medium text-ink text-start">
                        <BidiText dir="auto">{invoice.vendorName}</BidiText>
                      </p>
                      {invoice.source === "email" ? (
                        <Icon name="mail" className="size-3 text-accent" aria-label={t("sources.email")} />
                      ) : invoice.source === "telegram" ? (
                        <Icon name="send" className="size-3 text-accent" aria-label={t("sources.telegram")} />
                      ) : invoice.source === "whatsapp" ? (
                        <Icon name="message-circle" className="size-3 text-approved" aria-label={t("sources.whatsapp")} />
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-ink-muted">
                      <BidiText mono className="text-ink-muted">
                        {invoice.invoiceNumber}
                      </BidiText>
                      <span>
                        {t("queue.due")}{" "}
                        <BidiText>{formatDate(invoice.dueDate, bcp47)}</BidiText>
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <Badge tone={statusTone[invoice.status]}>
                        {t(`status.${invoice.status}`)}
                      </Badge>
                      {invoice.ocrConfidence < 0.85 ? (
                        <span className="text-[11px] font-medium text-review">
                          {t("queue.checkFields")}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <BidiText mono className="shrink-0 text-sm font-semibold text-ink tabular-nums">
                    {formatMoney(invoice.amountMillis, invoice.currency, bcp47)}
                  </BidiText>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

"use client";

import { BidiText, Icon, SegmentGroup, cn } from "@ledgertray/ui";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { isRtlLocale, toBcp47, type AppLocale } from "@/i18n/routing";
import {
  formatDate,
  formatMoney,
  isSafeHttpsUrl,
  type DemoInvoice,
} from "./demo-data";
import { DocumentPreviewSkeleton } from "./WorkbenchSkeletons";

export type HighlightableField =
  | "vendor"
  | "invoiceNumber"
  | "dueDate"
  | "totalAmount"
  | null;

export interface InvoiceDocumentPreviewProps {
  invoice: DemoInvoice;
  locale: AppLocale;
  previewLoading?: boolean;
  highlightedField?: HighlightableField;
  onHighlight?: (field: HighlightableField) => void;
  onViewModeChange?: (mode: "original" | "structured") => void;
}

const SAFE_IMAGE_DATA_URL_RE =
  /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
const SAFE_PDF_DATA_URL_RE = /^data:application\/pdf;base64,[A-Za-z0-9+/=]+$/i;

function isSafePreviewDataUrl(url?: string, mime?: string): url is string {
  if (!url) return false;
  if (mime?.toLowerCase().startsWith("image/")) {
    return SAFE_IMAGE_DATA_URL_RE.test(url);
  }
  return SAFE_PDF_DATA_URL_RE.test(url);
}

export function InvoiceDocumentPreview({
  invoice,
  locale,
  previewLoading = false,
  highlightedField = null,
  onHighlight,
  onViewModeChange,
}: InvoiceDocumentPreviewProps) {
  const t = useTranslations();
  const bcp47 = toBcp47(locale);
  const docDir = isRtlLocale(invoice.documentLocale) ? "rtl" : "ltr";
  const uiDir = isRtlLocale(locale) ? "rtl" : "ltr";
  const isHeic = /^image\/hei[cf]$/i.test(invoice.previewMimeType ?? "");
  const hasRealPreview = isSafePreviewDataUrl(
    invoice.previewDataUrl,
    invoice.previewMimeType,
  );
  const [viewMode, setViewMode] = useState<"original" | "structured">(
    hasRealPreview ? "original" : "structured",
  );
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    const nextMode = isSafePreviewDataUrl(
      invoice.previewDataUrl,
      invoice.previewMimeType,
    )
      ? "original"
      : "structured";
    setViewMode(nextMode);
    onViewModeChange?.(nextMode);
    setZoom(1);
    setRotation(0);
    setImgFailed(false);
  }, [invoice.id, invoice.previewDataUrl, invoice.previewMimeType, onViewModeChange]);

  const isImagePreview = Boolean(
    hasRealPreview &&
      viewMode === "original" &&
      invoice.previewMimeType?.startsWith("image/"),
  );

  const zoneClass = (
    field: Exclude<HighlightableField, null>,
    tone: "accent" | "approved" = "accent",
  ) =>
    cn(
      "-mx-1.5 rounded-[var(--radius-control)] border px-1.5 py-0.5 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-accent",
      highlightedField === field
        ? tone === "approved"
          ? "border-approved bg-approved-bg ring-2 ring-approved/25"
          : "border-accent bg-accent/10 ring-2 ring-accent/20"
        : "border-transparent bg-transparent hover:border-accent/50 hover:bg-accent/5",
    );

  const bindInteract = (field: Exclude<HighlightableField, null>) => ({
    onMouseEnter: () => onHighlight?.(field),
    onMouseLeave: () => onHighlight?.(null),
  });

  const showToolbar = hasRealPreview || isSafeHttpsUrl(invoice.driveFileUrl);
  const showOriginal = hasRealPreview && viewMode === "original";

  const structuredCard = (
    <article
      dir={uiDir}
      style={{ boxShadow: "var(--shadow-paper)" }}
      className="flex flex-col justify-between overflow-hidden rounded-[var(--radius-control)] border border-line-strong/70 bg-paper p-4 sm:p-5"
    >
      <div>
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-[11px] text-ink-muted text-start">
              {t("inspector.vendor")}
            </p>
            <p
              data-highlighted={highlightedField === "vendor" ? "true" : undefined}
              {...bindInteract("vendor")}
              className={cn(
                zoneClass("vendor"),
                "text-sm font-semibold text-ink text-start [overflow-wrap:anywhere]",
              )}
            >
              <BidiText dir="auto">{invoice.vendorName}</BidiText>
            </p>
            {(() => {
              const secondaryVendorInfo =
                invoice.supplierTaxId ||
                (invoice.vendorEmail && invoice.vendorEmail !== "billing@vendor.example"
                  ? invoice.vendorEmail
                  : "");
              return secondaryVendorInfo ? (
                <p className="pt-0.5 text-xs text-ink-muted text-start [overflow-wrap:anywhere]">
                  <BidiText>{secondaryVendorInfo}</BidiText>
                </p>
              ) : null;
            })()}
          </div>

          <div className="min-w-0 space-y-1 text-end">
            <p className="text-[11px] text-ink-muted">
              {t("inspector.invoiceNumber")}
            </p>
            <p
              data-highlighted={highlightedField === "invoiceNumber" ? "true" : undefined}
              {...bindInteract("invoiceNumber")}
              className={cn(zoneClass("invoiceNumber"), "[overflow-wrap:anywhere]")}
            >
              <BidiText mono className="text-sm font-semibold text-ink">
                {invoice.invoiceNumber}
              </BidiText>
            </p>
          </div>
        </div>

        {invoice.lineItems.length > 0 ? (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[240px] border-collapse text-xs">
              <thead>
                <tr className="border-b border-line text-ink-muted">
                  <th className="pb-2 pe-2 text-start font-medium">{t("inspector.lineItems")}</th>
                  <th className="pb-2 px-2 text-end font-medium">{t("inspector.qty")}</th>
                  <th className="pb-2 ps-2 text-end font-medium">{t("inspector.unitPrice")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {invoice.lineItems.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2.5 pe-2 text-start text-ink leading-snug">
                      <bdi dir={docDir} className="bidi-isolate inline-block">
                        {item.description[invoice.documentLocale] ?? item.description.en}
                      </bdi>
                    </td>
                    <td className="py-2.5 px-2 text-end text-ink-muted tabular-nums">
                      <BidiText mono>{item.quantity}</BidiText>
                    </td>
                    <td className="py-2.5 ps-2 text-end text-ink tabular-nums">
                      <BidiText mono>
                        {formatMoney(item.unitPriceMillis, invoice.currency, bcp47)}
                      </BidiText>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>

      <div className="mt-6 flex flex-wrap items-end justify-between gap-3 border-t border-line pt-4">
        <div className="space-y-2">
          <div
            data-highlighted={highlightedField === "dueDate" ? "true" : undefined}
            {...bindInteract("dueDate")}
            className={cn(
              zoneClass("dueDate"),
              "inline-flex items-center gap-1.5 text-xs text-ink-muted",
            )}
          >
            <span>{t("inspector.dueDate")}</span>
            <BidiText className="font-medium text-ink">
              {formatDate(invoice.dueDate, bcp47)}
            </BidiText>
          </div>

          {invoice.status !== "in_review" ? (
            <div>
              <span
                className={cn(
                  "inline-block -rotate-2 rounded-[3px] border-2 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-widest ring-1 ring-inset",
                  invoice.status === "approved"
                    ? "border-approved/80 bg-approved-bg/50 text-approved ring-approved/30"
                    : "border-rejected/80 bg-rejected-bg/50 text-rejected ring-rejected/30",
                )}
              >
                {invoice.status === "approved"
                  ? t("inspector.stampApproved")
                  : t("inspector.stampReturned")}
              </span>
            </div>
          ) : null}
        </div>

        <div
          data-highlighted={highlightedField === "totalAmount" ? "true" : undefined}
          {...bindInteract("totalAmount")}
          className={cn(zoneClass("totalAmount", "approved"), "px-2.5 py-1.5 text-end")}
        >
          <p className="text-[11px] text-ink-muted">{t("inspector.totalAmount")}</p>
          <BidiText mono className="text-lg font-semibold text-ink tabular-nums">
            {formatMoney(invoice.amountMillis, invoice.currency, bcp47)}
          </BidiText>
        </div>
      </div>
    </article>
  );

  if (previewLoading && !hasRealPreview) {
    const hasDriveUrl = isSafeHttpsUrl(invoice.driveFileUrl);
    return (
      <div className="relative">
        <DocumentPreviewSkeleton showActionSkeleton={!hasDriveUrl} />
        {hasDriveUrl ? (
          <a
            href={invoice.driveFileUrl}
            target="_blank"
            rel="noreferrer"
            className="absolute end-0 top-0 inline-flex h-7 items-center gap-1 text-xs font-medium text-accent hover:underline"
          >
            <span>{t("inspector.openInDrive")}</span>
            <Icon name="external-link" className="size-3" />
          </a>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {showToolbar ? (
        <div
          className={cn(
            "flex flex-wrap items-center gap-2 text-xs text-ink-muted",
            hasRealPreview ? "justify-between" : "justify-end",
          )}
        >
          {hasRealPreview ? (
            <SegmentGroup
              value={viewMode}
              onValueChange={(next) => {
                const nextMode = next as "original" | "structured";
                setViewMode(nextMode);
                onViewModeChange?.(nextMode);
              }}
              ariaLabel={t("inspector.scanCaption")}
              size="xs"
              options={[
                { value: "original", label: t("inspector.originalTab") },
                { value: "structured", label: t("inspector.structuredTab") },
              ]}
            />
          ) : null}

          <div className="flex items-center gap-2">
            {isImagePreview ? (
              <div className="inline-flex items-center rounded-[var(--radius-control)] border border-line bg-surface p-0.5 text-[11px]">
                <button
                  type="button"
                  aria-label={t("inspector.zoomOut")}
                  title={t("inspector.zoomOut")}
                  disabled={zoom <= 1}
                  onClick={() => setZoom((z) => Math.max(1, Number((z - 0.25).toFixed(2))))}
                  className="inline-flex size-6 items-center justify-center rounded-[3px] text-ink-muted hover:bg-subtle hover:text-ink disabled:opacity-40 cursor-pointer"
                >
                  <Icon name="zoom-out" className="size-3" />
                </button>
                <button
                  type="button"
                  aria-label={t("inspector.resetView")}
                  title={t("inspector.resetView")}
                  onClick={() => {
                    setZoom(1);
                    setRotation(0);
                  }}
                  className="min-w-[2.5rem] rounded-[3px] px-1 py-0.5 font-mono text-[10px] font-medium text-ink hover:bg-subtle tabular-nums cursor-pointer"
                >
                  {Math.round(zoom * 100)}%
                </button>
                <button
                  type="button"
                  aria-label={t("inspector.zoomIn")}
                  title={t("inspector.zoomIn")}
                  disabled={zoom >= 2.5}
                  onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
                  className="inline-flex size-6 items-center justify-center rounded-[3px] text-ink-muted hover:bg-subtle hover:text-ink disabled:opacity-40 cursor-pointer"
                >
                  <Icon name="zoom-in" className="size-3" />
                </button>
                <button
                  type="button"
                  aria-label={t("inspector.rotatePhoto")}
                  title={t("inspector.rotatePhoto")}
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  className="inline-flex size-6 items-center justify-center rounded-[3px] text-ink-muted hover:bg-subtle hover:text-ink cursor-pointer"
                >
                  <Icon name="rotate-cw" className="size-3" />
                </button>
              </div>
            ) : null}

            {isSafeHttpsUrl(invoice.driveFileUrl) ? (
              <a
                href={invoice.driveFileUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
              >
                <span>{t("inspector.openInDrive")}</span>
                <Icon name="external-link" className="size-3" />
              </a>
            ) : null}
          </div>
        </div>
      ) : null}

      {isHeic ? (
        <div className="flex items-start gap-2 rounded-[var(--radius-control)] border border-review/35 bg-review-bg px-3 py-2 text-xs text-review text-start">
          <Icon name="file-text" className="mt-0.5 size-3.5 shrink-0" />
          <span>{t("inspector.heicFallback")}</span>
        </div>
      ) : null}

      {showOriginal ? (
        <div className="rounded-[var(--radius-pane)] border border-line bg-subtle/45 p-3 sm:p-4">
          <div className="max-h-[540px] overflow-auto rounded-[var(--radius-control)] border border-line-strong/70 bg-paper">
            {invoice.previewMimeType?.startsWith("image/") ? (
              imgFailed ? (
                <div className="flex min-h-[260px] flex-col items-center justify-center gap-2 p-6 text-center text-xs text-ink-muted">
                  <Icon name="file-text" className="size-6" />
                  <span>{t("inspector.pdfUnavailable")}</span>
                </div>
              ) : (
                <div
                  className={cn(
                    "flex min-h-[360px] items-start justify-start",
                    rotation % 180 !== 0 ? "p-12 justify-center items-center" : "p-2",
                  )}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={invoice.previewDataUrl}
                    alt={`${invoice.vendorName} — ${invoice.invoiceNumber}`}
                    width={800}
                    height={1000}
                    onError={() => setImgFailed(true)}
                    style={{
                      width: `${Math.round(zoom * 100)}%`,
                      maxWidth: "none",
                      transform: rotation !== 0 ? `rotate(${rotation}deg)` : undefined,
                      transformOrigin: "center center",
                    }}
                    className={cn(
                      "mx-auto bg-paper object-contain transition-transform duration-150",
                      zoom === 1 && rotation === 0 && "max-h-[500px]",
                    )}
                  />
                </div>
              )
            ) : (
              <object
                data={invoice.previewDataUrl}
                type="application/pdf"
                title={`${invoice.vendorName} — ${invoice.invoiceNumber}`}
                className="h-[460px] w-full"
              >
                <p className="p-4 text-xs text-ink-muted text-center">
                  {t("inspector.pdfUnavailable")}{" "}
                  <a
                    href={invoice.previewDataUrl}
                    download={`${invoice.invoiceNumber}.pdf`}
                    className="text-accent underline"
                  >
                    {t("inspector.downloadPdf")}
                  </a>
                </p>
              </object>
            )}
          </div>
        </div>
      ) : (
        structuredCard
      )}
    </div>
  );
}

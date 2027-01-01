"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  Badge,
  BidiText,
  Button,
  Dialog,
  Icon,
  SegmentGroup,
  TextInput,
  cn,
} from "@ledgertray/ui";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import { toBcp47, type AppLocale } from "@/i18n/routing";
import {
  ApiError,
  exportAccountantReport,
  type AuthContext,
} from "./api";
import { getUserErrorMessage } from "./error-messages";
import { ExportFooterActions, type ExportFormat } from "./ExportFooterActions";
import { ExportSummaryTables } from "./ExportSummaryTables";
import { workbenchKeys, workbenchQueries } from "./queries";
import { ExportReportSkeleton } from "./WorkbenchSkeletons";

export interface ExportAccountantModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  authCtx: AuthContext;
  locale: AppLocale;
  businessName?: string;
  proEnabled?: boolean;
  driveRootFolderUrl?: string;
  onOpenBilling: () => void;
  onFeedback: (msg: string) => void;
}

interface FileAsset {
  file: File;
  url: string;
  fileName: string;
}

function getMonthRange(offsetMonths = 0): { from: string; to: string } {
  const now = new Date();
  const start = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offsetMonths, 1),
  );
  const end = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offsetMonths + 1, 0),
  );
  return {
    from: start.toISOString().slice(0, 10),
    to: end.toISOString().slice(0, 10),
  };
}

function getQuarterRange(
  year: number,
  quarter: 1 | 2 | 3 | 4,
): { from: string; to: string } {
  const startMonth = (quarter - 1) * 3;
  const start = new Date(Date.UTC(year, startMonth, 1));
  const end = new Date(Date.UTC(year, startMonth + 3, 0));
  return {
    from: start.toISOString().slice(0, 10),
    to: end.toISOString().slice(0, 10),
  };
}

function canShareFiles(files: File[]): boolean {
  if (
    files.length === 0 ||
    typeof navigator === "undefined" ||
    typeof navigator.share !== "function" ||
    typeof navigator.canShare !== "function"
  ) {
    return false;
  }
  try {
    return navigator.canShare({ files });
  } catch {
    return false;
  }
}

function triggerAnchorDownload(url: string, fileName: string): void {
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export function ExportAccountantModal({
  open,
  onOpenChange,
  authCtx,
  locale,
  businessName,
  proEnabled = true,
  driveRootFolderUrl,
  onOpenBilling,
  onFeedback,
}: ExportAccountantModalProps) {
  const t = useTranslations();
  const bcp47 = toBcp47(locale);
  const currentYear = new Date().getUTCFullYear();
  const initialRange = getMonthRange(0);

  const [fromDate, setFromDate] = useState(initialRange.from);
  const [toDate, setToDate] = useState(initialRange.to);
  const [status, setStatus] = useState<"approved" | "all">("approved");
  const [exportFormat, setExportFormat] = useState<ExportFormat>("pdf");

  const [pdfAsset, setPdfAsset] = useState<FileAsset | null>(null);
  const [csvAsset, setCsvAsset] = useState<FileAsset | null>(null);
  const [pdfBuilding, setPdfBuilding] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [mobileShareSupport, setMobileShareSupport] = useState<{
    enabled: boolean;
    both: boolean;
  }>({ enabled: false, both: false });
  const pdfUrlRef = useRef<string | null>(null);
  const csvUrlRef = useRef<string | null>(null);
  const dualDownloadTimerRef = useRef<number | null>(null);
  const revokeTimersRef = useRef<number[]>([]);

  const scheduleRevoke = (url: string | null) => {
    if (!url) return;
    const timer = window.setTimeout(() => {
      URL.revokeObjectURL(url);
      revokeTimersRef.current = revokeTimersRef.current.filter((id) => id !== timer);
    }, 1000);
    revokeTimersRef.current.push(timer);
  };

  const replaceUrl = (ref: React.MutableRefObject<string | null>, nextUrl: string | null) => {
    if (ref.current) scheduleRevoke(ref.current);
    ref.current = nextUrl;
  };

  useEffect(() => {
    const isMobileOrCoarse =
      window.matchMedia("(pointer: coarse)").matches ||
      window.matchMedia("(max-width: 767px)").matches;
    if (!isMobileOrCoarse) {
      setMobileShareSupport({ enabled: false, both: false });
      return;
    }
    const probePdf = new File([""], "probe.pdf", { type: "application/pdf" });
    const probeCsv = new File([""], "probe.csv", { type: "text/csv" });
    const supportsSingle = canShareFiles([probePdf]);
    const supportsBoth = canShareFiles([probePdf, probeCsv]);
    setMobileShareSupport({
      enabled: supportsSingle,
      both: supportsBoth,
    });
  }, []);

  useEffect(() => {
    return () => {
      if (dualDownloadTimerRef.current !== null) {
        window.clearTimeout(dualDownloadTimerRef.current);
        dualDownloadTimerRef.current = null;
      }
      if (pdfUrlRef.current) URL.revokeObjectURL(pdfUrlRef.current);
      if (csvUrlRef.current) URL.revokeObjectURL(csvUrlRef.current);
      for (const id of revokeTimersRef.current) window.clearTimeout(id);
      revokeTimersRef.current = [];
    };
  }, []);

  const invalidDateRange = Boolean(fromDate && toDate && toDate < fromDate);

  const billingQuery = useQuery({
    ...workbenchQueries.billing(authCtx),
    enabled: open && authCtx.mode === "live",
    staleTime: 30_000,
    retry: false,
  });

  const checkingBilling =
    open && authCtx.mode === "live" && !proEnabled && billingQuery.isPending;
  const effectiveProEnabled =
    authCtx.mode === "demo" ||
    (billingQuery.data !== undefined ? billingQuery.data.hasProAccess : proEnabled);

  const exportQuery = useQuery({
    queryKey: workbenchKeys.accountantExport(authCtx, fromDate, toDate, status),
    queryFn: ({ signal }) =>
      exportAccountantReport(authCtx, { fromDate, toDate, status }, signal),
    enabled:
      open &&
      !checkingBilling &&
      effectiveProEnabled &&
      Boolean(fromDate && toDate && !invalidDateRange),
    placeholderData: keepPreviousData,
    retry: false,
    staleTime: 30_000,
    gcTime: 5 * 60_000,
  });

  const proRequired =
    !checkingBilling &&
    (!effectiveProEnabled ||
      (exportQuery.error instanceof ApiError &&
        exportQuery.error.code === "PRO_REQUIRED"));
  const error = invalidDateRange
    ? t("inspector.validationDateRange")
    : exportQuery.isError && !proRequired
      ? getUserErrorMessage(exportQuery.error, t, "errors.generic")
      : null;
  const report =
    !invalidDateRange && !exportQuery.isError
      ? (exportQuery.data ?? null)
      : null;
  const isInitialLoading =
    checkingBilling || (exportQuery.isPending && !report && !invalidDateRange && !proRequired);
  const isUpdating =
    !isInitialLoading &&
    !invalidDateRange &&
    !exportQuery.isError &&
    !proRequired &&
    exportQuery.isFetching;
  const isExportBusy =
    checkingBilling || exportQuery.isFetching || exportQuery.isPlaceholderData;

  // Pre-build CSV File (plain "text/csv" MIME for broad Web Share Level 2 support)
  useEffect(() => {
    if (!open || invalidDateRange || exportQuery.isError || !report) {
      replaceUrl(csvUrlRef, null);
      setCsvAsset(null);
      return;
    }
    if (exportQuery.isPlaceholderData) return;
    const file = new File([report.csv], report.fileName, { type: "text/csv" });
    const url = URL.createObjectURL(file);
    replaceUrl(csvUrlRef, url);
    setCsvAsset({ file, url, fileName: report.fileName });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, report, invalidDateRange, exportQuery.isError, exportQuery.isPlaceholderData]);

  // Pre-build real binary PDF so mobile Share Sheet can invoke navigator.share synchronously
  useEffect(() => {
    if (!open || invalidDateRange || exportQuery.isError || !report || report.count === 0) {
      replaceUrl(pdfUrlRef, null);
      setPdfAsset(null);
      setPdfBuilding(false);
      setPdfError(null);
      return;
    }
    if (exportQuery.isPlaceholderData) return;

    let cancelled = false;
    setPdfBuilding(true);
    setPdfError(null);

    const statusLabel =
      report.meta.status === "approved" ? t("status.approved") : t("queue.filterAll");
    const receiptsCountLabel = t("exportModal.summaryCount", {
      count: report.count,
    });

    void (async () => {
      try {
        const { generateAccountantPdf } = await import("./pdf/accountant-pdf");
        const isVatMode =
          report.meta.vatRegistered && report.meta.countryCode !== "US";
        const localizedCountry = t.has(`countries.${report.meta.countryCode}`)
          ? t(`countries.${report.meta.countryCode}`)
          : report.meta.countryName;
        const localizedTaxCol =
          (t.has(`taxLabels.${report.meta.countryCode}`)
            ? t(`taxLabels.${report.meta.countryCode}`)
            : report.meta.taxLabel) || t("exportModal.vatCol");
        const localizedTaxProfile = !report.meta.vatRegistered
          ? report.meta.nonVatNote || t("exportModal.nonVatLabel")
          : localizedTaxCol;
        const nonApprovedCount =
          report.summary.byStatus.in_review + report.summary.byStatus.returned;
        const nonApprovedWarning =
          nonApprovedCount > 0
            ? t("exportModal.nonApprovedWarning", {
                inReview: report.summary.byStatus.in_review,
                returned: report.summary.byStatus.returned,
              })
            : undefined;
        const bytes = await generateAccountantPdf({
          report,
          locale,
          bcp47,
          labels: {
            reportSubtitle: isVatMode
              ? t("exportModal.reportSubtitle")
              : t("exportModal.reportSubtitleTax"),
            taxProfileText: t("exportModal.taxProfileLine", {
              country: localizedCountry,
              tax: localizedTaxProfile,
            }),
            currencyTotals: t("exportModal.currencyTotals"),
            vatByRate: t("exportModal.taxByRate", { tax: localizedTaxCol }),
            categorySummary: t("exportModal.categorySummary"),
            itemsHeading: t("exportModal.itemsHeading"),
            currencyCol: t("exportModal.currencyCol"),
            countCol: t("exportModal.countCol"),
            rateCol: t("exportModal.rateCol"),
            netCol: t("exportModal.netCol"),
            vatCol: localizedTaxCol,
            totalCol: t("exportModal.totalCol"),
            dateCol: t("exportModal.dateCol"),
            numberCol: t("exportModal.numberCol"),
            vendorCol: t("exportModal.vendorCol"),
            categoryCol: t("exportModal.categoryCol"),
            businessTaxIdLabel: t("exportModal.businessTaxIdLabel"),
            statusFilterLabel: statusLabel,
            receiptsCount: receiptsCountLabel,
            nonApprovedWarning,
            disclaimerText: t("exportModal.disclaimer"),
            driveLinkLabel: t("exportModal.driveLinkLabel"),
            generatedLabel: t("exportModal.generatedLabel"),
            pageLabel: (current, total) =>
              t("exportModal.pageLabel", { current, total }),
            formatCategory: (cat) =>
              t.has(`categories.${cat}`) ? t(`categories.${cat}`) : cat,
            formatStatus: (st) =>
              t.has(`status.${st}`) ? t(`status.${st}`) : st,
          },
        });
        if (cancelled) return;
        const copy = new Uint8Array(bytes.byteLength);
        copy.set(bytes);
        const fileName =
          report.pdfFileName || report.fileName.replace(/\.csv$/i, ".pdf");
        const file = new File([copy], fileName, { type: "application/pdf" });
        const url = URL.createObjectURL(file);
        replaceUrl(pdfUrlRef, url);
        setPdfAsset({ file, url, fileName });
      } catch (err) {
        if (cancelled) return;
        console.error("[export-pdf]", err);
        replaceUrl(pdfUrlRef, null);
        setPdfAsset(null);
        setPdfError(t("exportModal.pdfFailed"));
      } finally {
        if (!cancelled) setPdfBuilding(false);
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, report, invalidDateRange, exportQuery.isError, exportQuery.isPlaceholderData, locale, bcp47]);

  const canSharePdf = useMemo(
    () => Boolean(pdfAsset) && canShareFiles([pdfAsset!.file]),
    [pdfAsset],
  );
  const canShareCsv = useMemo(
    () => Boolean(csvAsset) && canShareFiles([csvAsset!.file]),
    [csvAsset],
  );
  const canShareBoth = useMemo(
    () =>
      Boolean(pdfAsset && csvAsset) &&
      canShareFiles([pdfAsset!.file, csvAsset!.file]),
    [pdfAsset, csvAsset],
  );
  const hasMobileShare = mobileShareSupport.enabled;

  const effectiveFormat: ExportFormat =
    exportFormat === "both" && !canShareBoth ? "pdf" : exportFormat;
  const canShareSelected =
    effectiveFormat === "pdf"
      ? canSharePdf
      : effectiveFormat === "csv"
        ? canShareCsv
        : canShareBoth;

  const handleDownloadCsv = () => {
    if (!csvAsset) return;
    triggerAnchorDownload(csvAsset.url, csvAsset.fileName);
    onFeedback(t("exportModal.downloadedToast"));
  };

  const handleDownloadPdf = () => {
    if (!pdfAsset) return;
    triggerAnchorDownload(pdfAsset.url, pdfAsset.fileName);
    onFeedback(t("exportModal.pdfDownloadedToast"));
  };

  const handleDownloadSelected = () => {
    if (effectiveFormat === "pdf") {
      handleDownloadPdf();
      return;
    }
    if (effectiveFormat === "csv") {
      handleDownloadCsv();
      return;
    }
    if (!pdfAsset || !csvAsset) return;
    triggerAnchorDownload(pdfAsset.url, pdfAsset.fileName);
    if (dualDownloadTimerRef.current !== null) {
      window.clearTimeout(dualDownloadTimerRef.current);
    }
    dualDownloadTimerRef.current = window.setTimeout(() => {
      dualDownloadTimerRef.current = null;
      triggerAnchorDownload(csvAsset.url, csvAsset.fileName);
    }, 120);
    onFeedback(t("exportModal.bothDownloadedToast"));
  };

  const handleShareSelected = () => {
    if (typeof navigator === "undefined" || typeof navigator.share !== "function") {
      return;
    }
    const files =
      effectiveFormat === "pdf"
        ? pdfAsset
          ? [pdfAsset.file]
          : []
        : effectiveFormat === "csv"
          ? csvAsset
            ? [csvAsset.file]
            : []
          : pdfAsset && csvAsset
            ? [pdfAsset.file, csvAsset.file]
            : [];
    if (files.length === 0) return;

    const successKey =
      effectiveFormat === "pdf"
        ? "exportModal.pdfSharedToast"
        : effectiveFormat === "csv"
          ? "exportModal.csvSharedToast"
          : "exportModal.bothSharedToast";

    // Synchronous call inside tap handler preserves iOS/Android user activation
    const shareTitle = `${businessName || "LedgerTray"} - ${fromDate} - ${toDate}`;
    void navigator
      .share({ files, title: shareTitle, text: t("exportModal.reportSubtitle") })
      .then(() => {
        onFeedback(t(successKey));
      })
      .catch((err: unknown) => {
        const name = err instanceof Error ? err.name : "";
        if (name === "AbortError") return;
        handleDownloadSelected();
      });
  };

  const periodChips: Array<{
    id: string;
    label: string;
    range: { from: string; to: string };
  }> = [
    { id: "thisMonth", label: t("exportModal.thisMonth"), range: getMonthRange(0) },
    { id: "lastMonth", label: t("exportModal.lastMonth"), range: getMonthRange(-1) },
    { id: "q1", label: `Q1 ${currentYear}`, range: getQuarterRange(currentYear, 1) },
    { id: "q2", label: `Q2 ${currentYear}`, range: getQuarterRange(currentYear, 2) },
    { id: "q3", label: `Q3 ${currentYear}`, range: getQuarterRange(currentYear, 3) },
    { id: "q4", label: `Q4 ${currentYear}`, range: getQuarterRange(currentYear, 4) },
  ];

  const taxProfileBadge = report?.meta
    ? [
        t.has(`countries.${report.meta.countryCode}`)
          ? t(`countries.${report.meta.countryCode}`)
          : report.meta.countryName,
        !report.meta.vatRegistered
          ? report.meta.nonVatNote || t("exportModal.nonVatLabel")
          : t.has(`taxLabels.${report.meta.countryCode}`)
            ? t(`taxLabels.${report.meta.countryCode}`)
            : report.meta.taxLabel,
      ]
        .filter(Boolean)
        .join(" - ")
    : "";

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      align="top"
      title={t("exportModal.title")}
      description={t("exportModal.description")}
      closeLabel={t("connections.close")}
      className="max-w-2xl"
      footer={
        !proRequired && !checkingBilling ? (
          <ExportFooterActions
            hasMobileShare={hasMobileShare}
            canShareBoth={mobileShareSupport.both || canShareBoth}
            canShareSelected={canShareSelected}
            effectiveFormat={effectiveFormat}
            onFormatChange={setExportFormat}
            hasReport={Boolean(report)}
            hasRows={Boolean(report && report.count > 0)}
            isExportPending={isExportBusy}
            pdfBuilding={pdfBuilding}
            pdfReady={Boolean(pdfAsset)}
            csvReady={Boolean(csvAsset)}
            onDownloadSelected={handleDownloadSelected}
            onShareSelected={handleShareSelected}
            onDownloadCsv={handleDownloadCsv}
            onDownloadPdf={handleDownloadPdf}
          />
        ) : undefined
      }
    >
      <div className="max-h-[48svh] space-y-4 overflow-y-auto overscroll-contain pe-0.5 text-xs sm:max-h-none sm:overflow-visible sm:pe-0">
        <div className="flex flex-wrap items-center gap-1.5">
          {periodChips.map((chip) => {
            const active = fromDate === chip.range.from && toDate === chip.range.to;
            return (
              <Button
                key={chip.id}
                variant={active ? "primary" : "secondary"}
                size="sm"
                onClick={() => {
                  setFromDate(chip.range.from);
                  setToDate(chip.range.to);
                }}
              >
                {chip.label}
              </Button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <TextInput
            label={t("exportModal.fromDate")}
            type="date"
            dir="ltr"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
          />
          <TextInput
            label={t("exportModal.toDate")}
            type="date"
            dir="ltr"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
          />
          <div className="space-y-1 text-start">
            <span className="block font-medium text-ink-muted">
              {t("exportModal.statusFilter")}
            </span>
            <SegmentGroup
              size="xs"
              value={status}
              ariaLabel={t("exportModal.statusFilter")}
              onValueChange={(next) => setStatus(next as "approved" | "all")}
              options={[
                { value: "approved", label: t("status.approved") },
                { value: "all", label: t("queue.filterAll") },
              ]}
            />
          </div>
        </div>

        {isInitialLoading ? (
          <ExportReportSkeleton />
        ) : proRequired ? (
          <div className="rounded-[var(--radius-control)] border border-accent/35 bg-accent/10 p-4 text-start space-y-3">
            <div className="flex items-center gap-2">
              <Badge tone="review">Pro</Badge>
              <span className="text-sm font-semibold text-ink">
                {t("exportModal.proGateTitle")}
              </span>
            </div>
            <p className="text-ink-muted leading-relaxed">
              {t("exportModal.proGateBody")}
            </p>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                onOpenChange(false);
                onOpenBilling();
              }}
            >
              {t("exportModal.upgradeCta")}
            </Button>
          </div>
        ) : error ? (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-[var(--radius-control)] border border-rejected/40 bg-rejected-bg px-3 py-2 text-rejected"
          >
            <Icon name="alert-triangle" className="size-4" />
            <span>{error}</span>
          </div>
        ) : report ? (
          <div
            aria-busy={isUpdating || undefined}
            className={cn(
              "min-h-[260px] space-y-3 transition-opacity duration-150",
              isUpdating && "opacity-55 pointer-events-none",
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-line bg-canvas px-3 py-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                  {isUpdating ? (
                    <Icon name="loader-2" className="size-3.5 text-accent motion-safe:animate-spin" />
                  ) : null}
                  <span>{t("exportModal.summaryCount", { count: report.count })}</span>
                </span>
                {taxProfileBadge ? (
                  <span className="text-ink-muted">
                    <BidiText>{taxProfileBadge}</BidiText>
                  </span>
                ) : null}
              </div>
              {report.meta.businessTaxId ? (
                <BidiText mono className="text-[11px] text-ink-muted">
                  {report.meta.businessTaxId}
                </BidiText>
              ) : null}
            </div>

            {report.summary.byStatus.in_review + report.summary.byStatus.returned > 0 ? (
              <div
                role="status"
                className="flex items-start gap-2 rounded-[var(--radius-control)] border border-review/35 bg-review-bg px-3 py-2 text-review text-start"
              >
                <Icon name="alert-triangle" className="mt-0.5 size-3.5 shrink-0" />
                <span>
                  {t("exportModal.nonApprovedWarning", {
                    inReview: report.summary.byStatus.in_review,
                    returned: report.summary.byStatus.returned,
                  })}
                </span>
              </div>
            ) : null}

            {pdfError ? (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-[var(--radius-control)] border border-rejected/40 bg-rejected-bg px-3 py-2 text-rejected"
              >
                <Icon name="alert-triangle" className="size-4" />
                <span>{pdfError}</span>
              </div>
            ) : null}

            <ExportSummaryTables report={report} bcp47={bcp47} />

            <div className="space-y-1.5 border-t border-line pt-2.5 text-[11px] leading-relaxed text-ink-muted text-start">
              <p>{t("exportModal.disclaimer")}</p>
              {authCtx.mode === "live" && report.count > 0 ? (
                <p>
                  {t("exportModal.driveShareTip")}{" "}
                  {driveRootFolderUrl ? (
                    <a
                      href={driveRootFolderUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-accent underline underline-offset-2"
                    >
                      {t("exportModal.openFolderLink")}
                    </a>
                  ) : null}
                </p>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}

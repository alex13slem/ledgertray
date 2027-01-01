"use client";

import { Button, Icon, SegmentGroup } from "@ledgertray/ui";
import { useTranslations } from "next-intl";

export type ExportFormat = "pdf" | "csv" | "both";

export interface ExportFooterActionsProps {
  hasMobileShare: boolean;
  canShareBoth: boolean;
  canShareSelected: boolean;
  effectiveFormat: ExportFormat;
  onFormatChange: (next: ExportFormat) => void;
  hasReport: boolean;
  hasRows: boolean;
  isExportPending: boolean;
  pdfBuilding: boolean;
  pdfReady: boolean;
  csvReady: boolean;
  onDownloadSelected: () => void;
  onShareSelected: () => void;
  onDownloadCsv: () => void;
  onDownloadPdf: () => void;
}

export function ExportFooterActions({
  hasMobileShare,
  canShareBoth,
  canShareSelected,
  effectiveFormat,
  onFormatChange,
  hasReport,
  hasRows,
  isExportPending,
  pdfBuilding,
  pdfReady,
  csvReady,
  onDownloadSelected,
  onShareSelected,
  onDownloadCsv,
  onDownloadPdf,
}: ExportFooterActionsProps) {
  const t = useTranslations();

  if (hasMobileShare) {
    const needsPdf = effectiveFormat === "pdf" || effectiveFormat === "both";
    const needsCsv = effectiveFormat === "csv" || effectiveFormat === "both";
    const showPdfSpinner = needsPdf && pdfBuilding;
    const actionDisabled =
      !hasReport ||
      isExportPending ||
      (needsPdf && (!hasRows || pdfBuilding || !pdfReady)) ||
      (needsCsv && !csvReady);

    const options = [
      { value: "pdf", label: "PDF" },
      { value: "csv", label: "CSV" },
      ...(canShareBoth ? [{ value: "both", label: t("exportModal.formatBoth") }] : []),
    ];

    return (
      <div className="flex w-full flex-col gap-2.5">
        <SegmentGroup
          size="xs"
          value={effectiveFormat}
          ariaLabel={t("exportModal.formatLabel")}
          onValueChange={(next) => onFormatChange(next as ExportFormat)}
          options={options}
        />
        <div className="flex items-center justify-end gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={actionDisabled}
            onClick={onDownloadSelected}
          >
            <Icon name="download" className="size-3.5" />
            <span>{t("exportModal.downloadAction")}</span>
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={actionDisabled || !canShareSelected}
            onClick={onShareSelected}
          >
            <Icon
              name={showPdfSpinner ? "loader-2" : "share-2"}
              className={
                showPdfSpinner ? "size-3.5 motion-safe:animate-spin" : "size-3.5"
              }
            />
            <span>
              {showPdfSpinner
                ? t("exportModal.preparingPdf")
                : t("exportModal.shareAction")}
            </span>
          </Button>
        </div>
      </div>
    );
  }

  const desktopPdfDisabled =
    !hasReport || !hasRows || isExportPending || pdfBuilding || !pdfReady;

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <Button
        variant="secondary"
        size="sm"
        disabled={!hasReport || isExportPending || !csvReady}
        onClick={onDownloadCsv}
      >
        <Icon name="download" className="size-3.5" />
        <span>{t("exportModal.downloadCsv")}</span>
      </Button>
      <Button
        variant="primary"
        size="sm"
        disabled={desktopPdfDisabled}
        onClick={onDownloadPdf}
      >
        <Icon
          name={pdfBuilding ? "loader-2" : "file-text"}
          className={pdfBuilding ? "size-3.5 motion-safe:animate-spin" : "size-3.5"}
        />
        <span>
          {pdfBuilding ? t("exportModal.preparingPdf") : t("exportModal.downloadPdf")}
        </span>
      </Button>
    </div>
  );
}

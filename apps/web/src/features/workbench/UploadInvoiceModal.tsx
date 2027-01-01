"use client";

import { useMutation } from "@tanstack/react-query";
import {
  Button,
  Dialog,
  FileDropzone,
  Icon,
  type FileDropzoneRejectCode,
} from "@ledgertray/ui";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import type { AppLocale } from "@/i18n/routing";
import { ApiError, extractInvoice, type AuthContext } from "./api";
import type { DemoInvoice } from "./demo-data";
import { getUserErrorMessage } from "./error-messages";

interface SampleInvoiceSpec {
  id: string;
  locale: AppLocale;
  fileName: string;
  labelKey: "sampleHe" | "sampleAr" | "sampleOm" | "sampleDe" | "sampleEs";
  buildText: (suffix: string) => string;
}

const SAMPLES: SampleInvoiceSpec[] = [
  {
    id: "he",
    locale: "he",
    fileName: "galil-studio-supplies.txt",
    labelKey: "sampleHe",
    buildText: (s) =>
      [
        `Invoice: REC-2027-${s}`,
        "Vendor: Tel Aviv Color Lab",
        "Email: billing@tacolor.example",
        "TaxId: 516204918",
        "Currency: ILS",
        "Amount: 590.00",
        "TaxRate: 18",
        "Date: 2027-01-05",
        "Due: 2027-01-20",
        "Locale: he",
        "Category: Supplies",
        "Item: Gel base & top coat bundle",
      ].join("\n"),
  },
  {
    id: "ar",
    locale: "ar",
    fileName: "gulf-creative-dubai.txt",
    labelKey: "sampleAr",
    buildText: (s) =>
      [
        `Invoice: INV-2027-${s}`,
        "Vendor: Gulf Creative Studio LLC",
        "Email: finance@gulfcreative.example",
        "TaxId: 100459821700003",
        "Currency: AED",
        "Amount: 1050.00",
        "TaxRate: 5",
        "Date: 2027-01-06",
        "Due: 2027-01-21",
        "Locale: ar",
        "Category: Professional Services",
        "Item: Social media shoot & reels",
      ].join("\n"),
  },
  {
    id: "om",
    locale: "ar",
    fileName: "muscat-packaging.txt",
    labelKey: "sampleOm",
    buildText: (s) =>
      [
        `Invoice: REC-OM-${s}`,
        "Vendor: Muscat Craft Packaging",
        "Email: sales@muscatpack.example",
        "TaxId: OM1100492817",
        "Currency: OMR",
        "Amount: 12.375",
        "TaxRate: 5",
        "Date: 2027-01-08",
        "Due: 2027-01-22",
        "Locale: ar",
        "Category: Supplies",
        "Item: Branded gift bags",
      ].join("\n"),
  },
  {
    id: "de",
    locale: "de",
    fileName: "berlin-coworking.txt",
    labelKey: "sampleDe",
    buildText: (s) =>
      [
        `Invoice: RE-2027-${s}`,
        "Vendor: Studio Mitte GmbH",
        "Email: rechnung@studiomitte.example",
        "TaxId: DE298441203",
        "Currency: EUR",
        "Amount: 357.00",
        "TaxRate: 19",
        "Date: 2027-01-03",
        "Due: 2027-01-17",
        "Locale: de",
        "Category: Rent & Studio",
        "Item: Studio space rental (January)",
      ].join("\n"),
  },
  {
    id: "es",
    locale: "es",
    fileName: "madrid-diseño.txt",
    labelKey: "sampleEs",
    buildText: (s) =>
      [
        `Invoice: FAC-2027-${s}`,
        "Vendor: Taller Gráfica Madrid SL",
        "Email: hola@tallermadrid.example",
        "TaxId: B87654321",
        "Currency: EUR",
        "Amount: 242.00",
        "TaxRate: 21",
        "Date: 2027-01-04",
        "Due: 2027-01-19",
        "Locale: es",
        "Category: Professional Services",
        "Item: Printing & loyalty cards",
      ].join("\n"),
  },
];

const fileToBase64 = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsDataURL(file);
  });

export interface UploadInvoiceModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  authCtx: AuthContext;
  locale: AppLocale;
  onUploaded: (invoice: DemoInvoice) => void;
  onOpenAiConnections: () => void;
}

export function UploadInvoiceModal({
  open,
  onOpenChange,
  authCtx,
  locale,
  onUploaded,
  onOpenAiConnections,
}: UploadInvoiceModalProps) {
  const t = useTranslations();
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [sampleLocale, setSampleLocale] = useState<AppLocale>(locale);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [dropzoneError, setDropzoneError] = useState<string | null>(null);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);

  const isDemo = authCtx.mode === "demo";

  useEffect(() => {
    setPreviewFailed(false);
    if (!selectedFile || !selectedFile.type.startsWith("image/")) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [selectedFile]);

  const handleLoadSample = (spec: SampleInvoiceSpec) => {
    const suffix = String(Math.floor(1000 + Math.random() * 8999));
    setSelectedFile(
      new File([spec.buildText(suffix)], spec.fileName, { type: "text/plain" }),
    );
    setSampleLocale(spec.locale);
    setDropzoneError(null);
    setError(null);
  };

  const handleFileRejected = (code: FileDropzoneRejectCode, fileName?: string) => {
    setSelectedFile(null);
    setError(null);
    const name = fileName ?? "";
    if (code === "FILE_TOO_LARGE") setDropzoneError(t("upload.fileTooLarge", { name }));
    else if (code === "FILE_EMPTY") setDropzoneError(t("upload.fileEmpty", { name }));
    else if (code === "FILE_INVALID_TYPE") setDropzoneError(t("upload.fileInvalidType", { name }));
    else setDropzoneError(t("upload.fileRejected", { name }));
  };

  const handleCameraFileSelected = (file: File) => {
    if (file.size === 0) {
      handleFileRejected("FILE_EMPTY", file.name);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      handleFileRejected("FILE_TOO_LARGE", file.name);
      return;
    }
    const allowedCameraTypes = new Set([
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/heic",
      "image/heif",
      "application/pdf",
      ...(isDemo ? ["text/plain"] : []),
    ]);
    if (!allowedCameraTypes.has(file.type.toLowerCase())) {
      handleFileRejected("FILE_INVALID_TYPE", file.name);
      return;
    }
    setSelectedFile(file);
    setSampleLocale(locale);
    setDropzoneError(null);
    setError(null);
  };

  const extractMutation = useMutation({
    mutationFn: async (manualEntry: boolean) => {
      if (!selectedFile && !manualEntry) throw new Error("No file selected");
      const contentBase64 = selectedFile ? await fileToBase64(selectedFile) : undefined;
      return extractInvoice(authCtx, {
        ...(selectedFile
          ? {
              fileName: selectedFile.name,
              mimeType: selectedFile.type || "application/octet-stream",
              contentBase64,
            }
          : {}),
        locale: sampleLocale,
        manualEntry,
      });
    },
    onMutate: () => {
      setError(null);
    },
    onSuccess: ({ invoice }) => {
      setSelectedFile(null);
      onUploaded(invoice);
      onOpenChange(false);
    },
    onError: (err) => {
      const code = err instanceof ApiError ? err.code : "UPLOAD_ERROR";
      setError({
        code,
        message: getUserErrorMessage(err, t, "upload.genericError"),
      });
    },
  });

  const submitting = extractMutation.isPending;
  const isManualRun = submitting && extractMutation.variables === true;

  const handleExtract = (manualEntry = false) => {
    if (extractMutation.isPending || (!selectedFile && !manualEntry)) return;
    extractMutation.mutate(manualEntry);
  };

  const closeModal = () => {
    setSelectedFile(null);
    setDropzoneError(null);
    setError(null);
    onOpenChange(false);
  };

  const acceptTypes = isDemo
    ? ["application/pdf", "image/png", "image/jpeg", "image/webp", "image/heic", "image/heif", ".heic", ".heif", "text/plain"]
    : ["application/pdf", "image/png", "image/jpeg", "image/webp", "image/heic", "image/heif", ".heic", ".heif"];

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (submitting) return;
        if (!next) closeModal();
        else onOpenChange(true);
      }}
      title={t("upload.title")}
      description={t("upload.description")}
      closeLabel={t("upload.close")}
      disableClose={submitting}
      footer={
        <>
          <Button
            variant="secondary"
            size="sm"
            disabled={submitting}
            onClick={() => handleExtract(true)}
          >
            <span>{t("upload.enterManually")}</span>
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={!selectedFile || submitting}
            onClick={() => handleExtract(false)}
          >
            {submitting && !isManualRun ? (
              <Icon name="loader-2" className="size-3.5 motion-safe:animate-spin" />
            ) : null}
            <span>{submitting ? t("upload.processing") : t("upload.submitAction")}</span>
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) handleCameraFileSelected(file);
          }}
        />

        {!selectedFile ? (
          <>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={submitting}
                onClick={() => cameraInputRef.current?.click()}
                className="w-full sm:w-auto"
              >
                <Icon name="camera" className="size-3.5" />
                <span>{t("upload.takePhoto")}</span>
              </Button>
            </div>

            <FileDropzone
              accept={acceptTypes}
              onFileAccepted={(file) => {
                setSelectedFile(file);
                setSampleLocale(locale);
                if (file) setDropzoneError(null);
                setError(null);
              }}
              onFileRejected={handleFileRejected}
              error={dropzoneError}
              labels={{
                dropText: t("upload.dropText"),
                browseText: t("upload.browseText"),
                hintText: t("upload.hintText"),
                removeLabel: t("upload.removeFile"),
              }}
            />
          </>
        ) : (
          <div className="flex items-center gap-3 rounded-[var(--radius-control)] border border-line bg-canvas p-2.5">
            {previewUrl && !previewFailed ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={previewUrl}
                alt={t("upload.previewAlt", { name: selectedFile.name })}
                onError={() => setPreviewFailed(true)}
                className="h-24 w-20 shrink-0 rounded-[3px] border border-line bg-paper object-cover"
              />
            ) : (
              <div className="grid h-14 w-12 shrink-0 place-items-center rounded-[3px] border border-line bg-paper text-ink-muted">
                <Icon name="file-text" className="size-5" />
              </div>
            )}
            <div className="min-w-0 flex-1 space-y-0.5 text-start text-xs">
              <p className="truncate font-medium text-ink">{selectedFile.name}</p>
              <p className="text-ink-muted tabular-nums">
                {t("upload.fileSizeKb", {
                  size: Math.max(1, Math.round(selectedFile.size / 1000)),
                })}
              </p>
            </div>
            <button
              type="button"
              disabled={submitting}
              aria-label={t("upload.removeFile")}
              title={t("upload.removeFile")}
              onClick={() => {
                setSelectedFile(null);
                setError(null);
                setDropzoneError(null);
              }}
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-ink-muted hover:bg-subtle hover:text-ink disabled:opacity-40 cursor-pointer"
            >
              <Icon name="x" className="size-4" />
            </button>
          </div>
        )}

        {isDemo ? (
          <div className="space-y-2">
            <p className="text-xs font-medium text-ink-muted text-start">
              {t("upload.samplesTitle")}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {SAMPLES.map((spec) => (
                <Button
                  key={spec.id}
                  variant="secondary"
                  size="sm"
                  disabled={submitting}
                  onClick={() => handleLoadSample(spec)}
                >
                  <Icon name="file-text" className="size-3.5" />
                  <span>{t(`upload.${spec.labelKey}`)}</span>
                </Button>
              ))}
            </div>
          </div>
        ) : null}

        {submitting ? (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center gap-2.5 rounded-[var(--radius-control)] border border-accent/30 bg-accent/5 px-3 py-2.5 text-xs font-medium text-accent text-start"
          >
            <Icon name="loader-2" className="size-3.5 motion-safe:animate-spin" />
            <span>
              {isManualRun ? t("upload.stepManual") : t("upload.stepScanning")}
            </span>
          </div>
        ) : null}

        {error ? (
          <div
            role="alert"
            className="space-y-2.5 rounded-[var(--radius-control)] border border-review/40 bg-review-bg p-3 text-xs text-ink text-start"
          >
            <div className="flex items-start gap-2">
              <Icon name="alert-triangle" className="mt-0.5 size-4 text-review" />
              <div className="space-y-0.5">
                <p className="font-semibold">
                  {error.code === "DUPLICATE_INVOICE"
                    ? t("upload.duplicateTitle")
                    : error.code === "OCR_KEY_REQUIRED"
                      ? t("upload.ocrKeyRequiredTitle")
                      : error.code === "NOT_A_RECEIPT"
                        ? t("upload.notAReceiptTitle")
                        : error.code === "INVALID_DOCUMENT" ||
                            error.code === "OCR_PARSE_FAILED" ||
                            error.code === "PDF_UNSUPPORTED_BY_PROVIDER"
                          ? t("upload.invalidDocumentTitle")
                          : t("upload.genericError")}
                </p>
                {error.message !== t("upload.genericError") ? (
                  <p className="text-ink-muted">{error.message}</p>
                ) : null}
              </div>
            </div>

            {error.code === "OCR_KEY_REQUIRED" ? (
              <div className="flex flex-wrap gap-2 ps-6">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    closeModal();
                    onOpenAiConnections();
                  }}
                >
                  <Icon name="sparkles" className="size-3.5" />
                  <span>{t("upload.connectGeminiAction")}</span>
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}

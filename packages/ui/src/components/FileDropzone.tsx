"use client";

import {
  FileUpload,
  type FileUploadFileAcceptDetails,
  type FileUploadFileRejectDetails,
} from "@ark-ui/react/file-upload";
import { cn } from "../lib/cn";
import { Icon } from "./Icon";

export type FileDropzoneRejectCode =
  | "FILE_TOO_LARGE"
  | "FILE_EMPTY"
  | "FILE_INVALID_TYPE"
  | "TOO_MANY_FILES"
  | "REJECTED";

export interface FileDropzoneLabels {
  dropText: string;
  browseText: string;
  hintText?: string;
  removeLabel: string;
}

export interface FileDropzoneProps {
  accept?: string[];
  maxFileSize?: number;
  minFileSize?: number;
  onFileAccepted: (file: File | null) => void;
  onFileRejected?: (code: FileDropzoneRejectCode, fileName?: string) => void;
  error?: string | null;
  labels: FileDropzoneLabels;
  className?: string;
}

const mapRejectCode = (errors: string[]): FileDropzoneRejectCode => {
  if (errors.includes("FILE_TOO_LARGE")) return "FILE_TOO_LARGE";
  if (errors.includes("FILE_TOO_SMALL")) return "FILE_EMPTY";
  if (errors.includes("FILE_INVALID_TYPE")) return "FILE_INVALID_TYPE";
  if (errors.includes("TOO_MANY_FILES")) return "TOO_MANY_FILES";
  return "REJECTED";
};

export function FileDropzone({
  accept = ["application/pdf", "image/png", "image/jpeg", "image/webp", "text/plain"],
  maxFileSize = 5 * 1024 * 1024,
  minFileSize = 1,
  onFileAccepted,
  onFileRejected,
  error,
  labels,
  className,
}: FileDropzoneProps) {
  const handleAccept = (details: FileUploadFileAcceptDetails) => {
    onFileAccepted(details.files[0] ?? null);
  };

  const handleReject = (details: FileUploadFileRejectDetails) => {
    const first = details.files[0];
    if (!first) return;
    onFileAccepted(null);
    onFileRejected?.(mapRejectCode(first.errors), first.file.name);
  };

  return (
    <FileUpload.Root
      maxFiles={1}
      accept={accept}
      maxFileSize={maxFileSize}
      minFileSize={minFileSize}
      onFileAccept={handleAccept}
      onFileReject={handleReject}
      onFileChange={(details) => {
        if (details.acceptedFiles.length === 0) onFileAccepted(null);
      }}
      translations={{
        dropzone: labels.dropText,
      }}
      className={cn("flex flex-col gap-2.5", className)}
    >
      <FileUpload.Dropzone
        disableClick
        className="flex flex-col items-center justify-center gap-2 rounded-[var(--radius-pane)] border border-dashed border-line-strong bg-canvas px-4 py-6 text-center transition-colors data-[dragging]:border-accent data-[dragging]:bg-accent/5"
      >
        <span
          aria-hidden="true"
          className="grid size-9 place-items-center rounded-[var(--radius-control)] border border-line bg-surface text-ink-muted"
        >
          <Icon name="upload" className="size-4" />
        </span>
        <p className="text-sm font-medium text-ink">{labels.dropText}</p>
        {labels.hintText ? (
          <p className="text-xs text-ink-muted">{labels.hintText}</p>
        ) : null}
        <FileUpload.Trigger className="mt-1 inline-flex h-8 items-center justify-center rounded-[var(--radius-control)] border border-line bg-surface px-3 text-xs font-medium text-ink transition-colors hover:bg-subtle cursor-pointer">
          {labels.browseText}
        </FileUpload.Trigger>
      </FileUpload.Dropzone>

      <FileUpload.ItemGroup className="space-y-2 empty:hidden">
        <FileUpload.Context>
          {({ acceptedFiles }) =>
            acceptedFiles.map((file) => (
              <FileUpload.Item
                key={`${file.name}-${file.size}`}
                file={file}
                className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-line bg-canvas px-3 py-2 text-xs"
              >
                <div className="min-w-0 flex-1 text-start">
                  <FileUpload.ItemName className="truncate font-medium text-ink" />
                  <FileUpload.ItemSizeText className="text-ink-muted tabular-nums" />
                </div>
                <FileUpload.ItemDeleteTrigger
                  aria-label={labels.removeLabel}
                  className="inline-flex size-7 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-ink-muted hover:bg-subtle hover:text-ink cursor-pointer"
                >
                  <Icon name="x" className="size-3.5" />
                </FileUpload.ItemDeleteTrigger>
              </FileUpload.Item>
            ))
          }
        </FileUpload.Context>
      </FileUpload.ItemGroup>

      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-[var(--radius-control)] border border-rejected/40 bg-rejected-bg px-3 py-2 text-xs text-rejected text-start"
        >
          <Icon name="alert-triangle" className="mt-0.5 size-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      <FileUpload.HiddenInput />
    </FileUpload.Root>
  );
}

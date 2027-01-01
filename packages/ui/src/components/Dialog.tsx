"use client";

import { Dialog as ArkDialog } from "@ark-ui/react/dialog";
import { Portal } from "@ark-ui/react/portal";
import type { ReactNode } from "react";
import { cn } from "../lib/cn";
import { Icon } from "./Icon";

export interface DialogProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: ReactNode;
  title: string;
  description?: string;
  closeLabel: string;
  disableClose?: boolean;
  children?: ReactNode;
  footer?: ReactNode;
  align?: "center" | "top";
  className?: string;
}

export function Dialog({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  closeLabel,
  disableClose = false,
  children,
  footer,
  align = "center",
  className,
}: DialogProps) {
  return (
    <ArkDialog.Root
      open={open}
      lazyMount
      unmountOnExit
      closeOnEscape={!disableClose}
      closeOnInteractOutside={!disableClose}
      onOpenChange={(details) => onOpenChange?.(details.open)}
    >
      {trigger ? <ArkDialog.Trigger asChild>{trigger}</ArkDialog.Trigger> : null}
      <Portal>
        <ArkDialog.Backdrop className="fixed inset-0 z-40 bg-ink/35 backdrop-blur-[1px]" />
        <ArkDialog.Positioner
          className={cn(
            "fixed inset-0 z-50 flex justify-center p-3 sm:p-4",
            align === "top"
              ? "items-start pt-4 sm:pt-[8svh]"
              : "items-center",
          )}
        >
          <ArkDialog.Content
            className={cn(
              "animate-dialog-in max-h-[calc(100svh-1.5rem)] w-full max-w-lg overflow-y-auto overscroll-contain rounded-[var(--radius-modal)] border border-line bg-surface p-4 text-ink shadow-xl focus-visible:outline-2 focus-visible:outline-accent sm:max-h-[90svh] sm:p-5",
              className,
            )}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <ArkDialog.Title className="text-base font-semibold text-ink text-start">
                  {title}
                </ArkDialog.Title>
                {description ? (
                  <ArkDialog.Description className="mt-1 text-sm text-ink-muted text-start">
                    {description}
                  </ArkDialog.Description>
                ) : null}
              </div>
              <ArkDialog.CloseTrigger
                aria-label={closeLabel}
                disabled={disableClose}
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-transparent text-ink-muted hover:bg-subtle hover:text-ink cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Icon name="x" className="size-4" />
              </ArkDialog.CloseTrigger>
            </div>
            {children ? <div className="mt-3 sm:mt-4">{children}</div> : null}
            {footer ? (
              <div className="mt-5 flex items-center justify-end gap-2 border-t border-line pt-4">
                {footer}
              </div>
            ) : null}
          </ArkDialog.Content>
        </ArkDialog.Positioner>
      </Portal>
    </ArkDialog.Root>
  );
}

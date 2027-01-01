"use client";

import {
  Toast as ArkToast,
  Toaster,
  createToaster,
} from "@ark-ui/react/toast";
import { cn } from "../lib/cn";
import { Icon } from "./Icon";

export function createUiToaster() {
  return createToaster({
    placement: "bottom-end",
    offsets: {
      top: "4.25rem",
      right: "1.25rem",
      left: "1.25rem",
      bottom: "4.5rem",
    },
    overlap: true,
    gap: 8,
    max: 3,
    duration: 4500,
    pauseOnPageIdle: true,
  });
}

export type UiToasterInstance = ReturnType<typeof createUiToaster>;

export interface UiToasterProps {
  toaster: UiToasterInstance;
  closeLabel: string;
}

export function UiToaster({ toaster, closeLabel }: UiToasterProps) {
  // Workaround for @zag-js/toast RTL double-flip (insetInlineStart + alignItems: flex-start).
  return (
    <Toaster
      toaster={toaster}
      className="z-[70] [--toast-end:0.75rem] sm:[--toast-end:1.25rem]"
      style={{
        insetInlineStart: "auto",
        insetInlineEnd: "var(--toast-end, 1.25rem)",
        alignItems: "flex-end",
      }}
    >
      {(toast) => {
        const isError = toast.type === "error";
        const isInfo = toast.type === "info";
        return (
          <ArkToast.Root
            className={cn(
              "animate-toast-in flex w-[min(24rem,calc(100vw-1.5rem))] items-center gap-2.5 rounded-[var(--radius-pane)] border bg-surface px-3.5 py-2.5 text-xs font-medium leading-snug text-ink shadow-lg",
              isError
                ? "border-rejected/45"
                : isInfo
                  ? "border-accent/35"
                  : "border-approved/40",
            )}
          >
            <Icon
              name={
                isError
                  ? "alert-triangle"
                  : isInfo
                    ? "file-text"
                    : "check-circle-2"
              }
              className={cn(
                "size-4 shrink-0",
                isError
                  ? "text-rejected"
                  : isInfo
                    ? "text-accent"
                    : "text-approved",
              )}
            />
            <div className="min-w-0 flex-1 text-start">
              {toast.title ? (
                <ArkToast.Title className="truncate font-semibold text-ink">
                  {toast.title}
                </ArkToast.Title>
              ) : null}
              {toast.description ? (
                <ArkToast.Description
                  className={
                    toast.title
                      ? "truncate text-[11px] font-normal text-ink-muted"
                      : "line-clamp-2 break-words"
                  }
                >
                  {toast.description}
                </ArkToast.Description>
              ) : null}
            </div>
            {toast.action ? (
              <ArkToast.ActionTrigger className="shrink-0 whitespace-nowrap rounded-[var(--radius-control)] border border-line bg-canvas px-2.5 py-1 text-[11px] font-semibold text-accent transition-colors hover:bg-subtle cursor-pointer">
                {toast.action.label}
              </ArkToast.ActionTrigger>
            ) : null}
            <ArkToast.CloseTrigger
              aria-label={closeLabel}
              className="inline-flex size-6 shrink-0 items-center justify-center rounded-[3px] text-ink-muted hover:bg-subtle hover:text-ink cursor-pointer"
            >
              <Icon name="x" className="size-3.5" />
            </ArkToast.CloseTrigger>
          </ArkToast.Root>
        );
      }}
    </Toaster>
  );
}

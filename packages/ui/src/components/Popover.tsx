"use client";

import { Popover as ArkPopover } from "@ark-ui/react/popover";
import { Portal } from "@ark-ui/react/portal";
import type { ReactNode } from "react";
import { cn } from "../lib/cn";

export interface PopoverProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger: ReactNode;
  children: ReactNode;
  placement?: "bottom-end" | "bottom-start" | "bottom" | "top-end" | "top-start";
  contentClassName?: string;
}

export function Popover({
  open,
  onOpenChange,
  trigger,
  children,
  placement = "bottom-end",
  contentClassName,
}: PopoverProps) {
  return (
    <ArkPopover.Root
      open={open}
      onOpenChange={(details) => onOpenChange?.(details.open)}
      positioning={{ placement, gutter: 8 }}
      lazyMount
      unmountOnExit
    >
      <ArkPopover.Trigger asChild>{trigger}</ArkPopover.Trigger>
      <Portal>
        <ArkPopover.Positioner className="z-50">
          <ArkPopover.Content
            className={cn(
              "animate-dialog-in z-50 w-80 max-w-[calc(100vw-1.5rem)] rounded-[var(--radius-pane)] border border-line bg-surface p-3.5 text-xs text-ink shadow-xl outline-none focus-visible:outline-2 focus-visible:outline-accent",
              contentClassName,
            )}
          >
            {children}
          </ArkPopover.Content>
        </ArkPopover.Positioner>
      </Portal>
    </ArkPopover.Root>
  );
}

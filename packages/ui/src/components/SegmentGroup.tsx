"use client";

import { SegmentGroup as ArkSegment } from "@ark-ui/react/segment-group";
import type { ReactNode } from "react";
import { cn } from "../lib/cn";

export interface SegmentOption {
  value: string;
  label: ReactNode;
  ariaLabel?: string;
  title?: string;
  disabled?: boolean;
}

export interface SegmentGroupProps {
  value: string;
  onValueChange: (value: string) => void;
  options: SegmentOption[];
  ariaLabel: string;
  size?: "xs" | "sm";
  wrap?: boolean;
  fullWidth?: boolean;
  className?: string;
  itemClassName?: string;
}

export function SegmentGroup({
  value,
  onValueChange,
  options,
  ariaLabel,
  size = "sm",
  wrap = false,
  fullWidth = false,
  className,
  itemClassName,
}: SegmentGroupProps) {
  return (
    <ArkSegment.Root
      value={value}
      orientation="horizontal"
      onValueChange={(details) => {
        if (details.value) onValueChange(details.value);
      }}
      aria-label={ariaLabel}
      className={cn(
        "inline-flex items-center gap-0.5 rounded-[var(--radius-control)] border border-line bg-subtle p-0.5",
        wrap && "flex-wrap",
        fullWidth && "w-full",
        className,
      )}
    >
      {options.map((opt) => (
        <ArkSegment.Item
          key={opt.value}
          value={opt.value}
          disabled={opt.disabled}
          title={opt.title}
          aria-label={opt.ariaLabel}
          className={cn(
            "inline-flex shrink-0 cursor-pointer items-center justify-center gap-1 rounded-[3px] border border-transparent font-medium whitespace-nowrap text-ink-muted transition-colors hover:text-ink data-[state=checked]:border-line data-[state=checked]:bg-surface data-[state=checked]:text-ink data-[disabled]:cursor-not-allowed data-[disabled]:opacity-45 data-[focus-visible]:outline-2 data-[focus-visible]:outline-accent",
            size === "xs" ? "h-6 px-2 text-[11px]" : "h-7 px-2.5 text-xs",
            fullWidth && "flex-1",
            itemClassName,
          )}
        >
          <ArkSegment.ItemText className="inline-flex items-center gap-1">
            {opt.label}
          </ArkSegment.ItemText>
          <ArkSegment.ItemControl />
          <ArkSegment.ItemHiddenInput />
        </ArkSegment.Item>
      ))}
    </ArkSegment.Root>
  );
}

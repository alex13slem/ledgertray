"use client";

import { RadioGroup as ArkRadio } from "@ark-ui/react/radio-group";
import type { ReactNode } from "react";
import { cn } from "../lib/cn";

export interface RadioCardOption {
  value: string;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
}

export interface RadioCardsProps {
  value: string;
  onValueChange: (value: string) => void;
  options: RadioCardOption[];
  ariaLabel: string;
  className?: string;
}

export function RadioCards({
  value,
  onValueChange,
  options,
  ariaLabel,
  className,
}: RadioCardsProps) {
  return (
    <ArkRadio.Root
      value={value}
      onValueChange={(details) => {
        if (details.value) onValueChange(details.value);
      }}
      aria-label={ariaLabel}
      className={cn("grid grid-cols-1 gap-1.5 sm:grid-cols-2 sm:gap-2", className)}
    >
      {options.map((opt) => (
        <ArkRadio.Item
          key={opt.value}
          value={opt.value}
          disabled={opt.disabled}
          className="flex cursor-pointer items-start gap-2.5 rounded-[var(--radius-control)] border border-line bg-canvas p-2 text-start transition-colors hover:border-line-strong data-[state=checked]:border-accent data-[state=checked]:bg-accent/10 data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 data-[focus-visible]:outline-2 data-[focus-visible]:outline-accent sm:p-2.5"
        >
          <ArkRadio.ItemControl className="mt-0.5 size-4 shrink-0 rounded-full border border-line-strong bg-surface transition-colors data-[state=checked]:border-[5px] data-[state=checked]:border-accent" />
          <ArkRadio.ItemText className="min-w-0 flex-1 space-y-0.5">
            <span className="block text-xs font-semibold text-ink">{opt.label}</span>
            {opt.description ? (
              <span className="block text-[11px] text-ink-muted">{opt.description}</span>
            ) : null}
          </ArkRadio.ItemText>
          <ArkRadio.ItemHiddenInput />
        </ArkRadio.Item>
      ))}
    </ArkRadio.Root>
  );
}

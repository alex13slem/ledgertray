"use client";

import { Switch as ArkSwitch } from "@ark-ui/react/switch";
import type { ReactNode } from "react";
import { cn } from "../lib/cn";

export interface SwitchFieldProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: ReactNode;
  hint?: ReactNode;
  disabled?: boolean;
  className?: string;
}

export function SwitchField({
  checked,
  onCheckedChange,
  label,
  hint,
  disabled,
  className,
}: SwitchFieldProps) {
  return (
    <ArkSwitch.Root
      checked={checked}
      disabled={disabled}
      onCheckedChange={(details) => onCheckedChange(details.checked)}
      className={cn(
        "flex w-full cursor-pointer items-start justify-between gap-3 text-start data-[disabled]:cursor-not-allowed data-[disabled]:opacity-55",
        className,
      )}
    >
      <span className="min-w-0 space-y-0.5">
        <ArkSwitch.Label className="block text-xs font-medium text-ink">
          {label}
        </ArkSwitch.Label>
        {hint ? (
          <span className="block text-[11px] leading-snug text-ink-muted">
            {hint}
          </span>
        ) : null}
      </span>
      <ArkSwitch.Control className="mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-line-strong bg-subtle p-0.5 transition-colors data-[state=checked]:border-accent data-[state=checked]:bg-accent data-[focus-visible]:outline-2 data-[focus-visible]:outline-accent">
        <ArkSwitch.Thumb className="size-3.5 rounded-full bg-surface shadow-sm transition-transform data-[state=checked]:translate-x-4 rtl:data-[state=checked]:-translate-x-4" />
      </ArkSwitch.Control>
      <ArkSwitch.HiddenInput />
    </ArkSwitch.Root>
  );
}

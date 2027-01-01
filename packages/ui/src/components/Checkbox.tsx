"use client";

import { Checkbox as ArkCheckbox } from "@ark-ui/react/checkbox";
import type { ReactNode } from "react";
import { cn } from "../lib/cn";
import { Icon } from "./Icon";

export interface CheckboxFieldProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: ReactNode;
  hint?: ReactNode;
  disabled?: boolean;
  className?: string;
}

export function CheckboxField({
  checked,
  onCheckedChange,
  label,
  hint,
  disabled,
  className,
}: CheckboxFieldProps) {
  return (
    <ArkCheckbox.Root
      checked={checked}
      disabled={disabled}
      onCheckedChange={(details) => onCheckedChange(details.checked === true)}
      className={cn(
        "flex cursor-pointer items-start gap-2.5 text-start data-[disabled]:cursor-not-allowed data-[disabled]:opacity-55",
        className,
      )}
    >
      <ArkCheckbox.Control className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-[3px] border border-line-strong bg-surface text-accent-fg transition-colors data-[state=checked]:border-accent data-[state=checked]:bg-accent data-[focus-visible]:outline-2 data-[focus-visible]:outline-accent">
        <ArkCheckbox.Indicator>
          <Icon name="check" className="size-3" />
        </ArkCheckbox.Indicator>
      </ArkCheckbox.Control>
      <span className="min-w-0 space-y-0.5">
        <ArkCheckbox.Label className="block text-xs font-medium text-ink">
          {label}
        </ArkCheckbox.Label>
        {hint ? (
          <span className="block text-[11px] leading-snug text-ink-muted">
            {hint}
          </span>
        ) : null}
      </span>
      <ArkCheckbox.HiddenInput />
    </ArkCheckbox.Root>
  );
}

"use client";

import { Portal } from "@ark-ui/react/portal";
import { Select as ArkSelect, createListCollection } from "@ark-ui/react/select";
import { useMemo } from "react";
import { cn } from "../lib/cn";
import { Icon } from "./Icon";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectFieldProps {
  options: SelectOption[];
  value: string;
  onValueChange: (value: string) => void;
  ariaLabel: string;
  label?: string;
  placeholder?: string;
  disabled?: boolean;
  size?: "sm" | "md";
  className?: string;
}

export function SelectField({
  options,
  value,
  onValueChange,
  ariaLabel,
  label,
  placeholder,
  disabled = false,
  size = "sm",
  className,
}: SelectFieldProps) {
  const collection = useMemo(
    () =>
      createListCollection({
        items: options,
        itemToString: (item) => item.label,
        itemToValue: (item) => item.value,
        isItemDisabled: (item) => Boolean(item.disabled),
      }),
    [options],
  );

  return (
    <ArkSelect.Root
      collection={collection}
      value={value ? [value] : []}
      disabled={disabled}
      onValueChange={(details) => {
        const next = details.value[0];
        if (next) onValueChange(next);
      }}
      positioning={{ sameWidth: true, placement: "bottom-start" }}
      className={cn("inline-flex flex-col gap-1", className)}
    >
      {label ? (
        <ArkSelect.Label className="text-xs font-medium text-ink-muted text-start">
          {label}
        </ArkSelect.Label>
      ) : null}
      <ArkSelect.Control>
        <ArkSelect.Trigger
          aria-label={label ? undefined : ariaLabel}
          className={cn(
            "inline-flex w-full items-center justify-between gap-2 rounded-[var(--radius-control)] border border-line bg-surface text-ink transition-colors hover:border-line-strong cursor-pointer disabled:cursor-not-allowed disabled:opacity-55",
            size === "sm" ? "h-8 px-2.5 text-xs" : "h-9 px-3 text-sm",
          )}
        >
          <ArkSelect.ValueText
            dir="auto"
            placeholder={placeholder}
            className="bidi-isolate truncate font-medium"
          />
          <ArkSelect.Indicator className="text-ink-muted shrink-0">
            <Icon name="chevron-down" className="size-3.5" />
          </ArkSelect.Indicator>
        </ArkSelect.Trigger>
      </ArkSelect.Control>
      <Portal>
        <ArkSelect.Positioner className="z-[60]">
          <ArkSelect.Content className="max-h-60 min-w-36 overflow-y-auto rounded-[var(--radius-pane)] border border-line bg-surface p-1 text-ink shadow-sm focus:outline-none">
            {collection.items.map((item) => (
              <ArkSelect.Item
                key={item.value}
                item={item}
                className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] px-2.5 py-1.5 text-xs font-medium text-ink data-[highlighted]:bg-subtle data-[disabled]:opacity-50 cursor-pointer"
              >
                <ArkSelect.ItemText dir="auto" className="bidi-isolate">
                  {item.label}
                </ArkSelect.ItemText>
                <ArkSelect.ItemIndicator className="text-accent shrink-0">
                  <Icon name="check" className="size-3.5" />
                </ArkSelect.ItemIndicator>
              </ArkSelect.Item>
            ))}
          </ArkSelect.Content>
        </ArkSelect.Positioner>
      </Portal>
      <ArkSelect.HiddenSelect />
    </ArkSelect.Root>
  );
}

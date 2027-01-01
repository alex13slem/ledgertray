"use client";

import { Accordion as ArkAccordion } from "@ark-ui/react/accordion";
import type { ReactNode } from "react";
import { cn } from "../lib/cn";
import { Icon } from "./Icon";

export interface AccordionItemData {
  value: string;
  title: ReactNode;
  content: ReactNode;
}

export interface AccordionProps {
  items: AccordionItemData[];
  collapsible?: boolean;
  multiple?: boolean;
  defaultValue?: string[];
  className?: string;
}

export function Accordion({
  items,
  collapsible = true,
  multiple = false,
  defaultValue,
  className,
}: AccordionProps) {
  return (
    <ArkAccordion.Root
      collapsible={collapsible}
      multiple={multiple}
      defaultValue={defaultValue}
      className={cn(
        "overflow-hidden divide-y divide-line rounded-[var(--radius-pane)] border border-line bg-surface",
        className,
      )}
    >
      {items.map((item) => (
        <ArkAccordion.Item key={item.value} value={item.value}>
          <ArkAccordion.ItemTrigger className="group flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-start text-sm font-semibold text-ink transition-colors hover:bg-subtle/40 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent">
            <span>{item.title}</span>
            <ArkAccordion.ItemIndicator className="shrink-0 text-ink-muted transition-transform duration-150 data-[state=open]:rotate-180">
              <Icon name="chevron-down" className="size-4" />
            </ArkAccordion.ItemIndicator>
          </ArkAccordion.ItemTrigger>
          <ArkAccordion.ItemContent className="px-5 pb-4 text-start text-sm leading-relaxed text-ink-muted">
            {item.content}
          </ArkAccordion.ItemContent>
        </ArkAccordion.Item>
      ))}
    </ArkAccordion.Root>
  );
}

"use client";

import { Collapsible as ArkCollapsible } from "@ark-ui/react/collapsible";
import type { ReactNode } from "react";
import { cn } from "../lib/cn";
import { Icon } from "./Icon";

export interface CollapsibleSectionProps {
  trigger: ReactNode;
  children: ReactNode;
  defaultOpen?: boolean;
  className?: string;
}

export function CollapsibleSection({
  trigger,
  children,
  defaultOpen = false,
  className,
}: CollapsibleSectionProps) {
  return (
    <ArkCollapsible.Root defaultOpen={defaultOpen} className={cn("space-y-2", className)}>
      <ArkCollapsible.Trigger className="group inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:underline cursor-pointer">
        <Icon
          name="chevron-down"
          className="size-3.5 transition-transform duration-150 group-data-[state=open]:rotate-180"
        />
        <span>{trigger}</span>
      </ArkCollapsible.Trigger>
      <ArkCollapsible.Content className="overflow-hidden">
        {children}
      </ArkCollapsible.Content>
    </ArkCollapsible.Root>
  );
}

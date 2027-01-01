"use client";

import { Tabs as ArkTabs } from "@ark-ui/react/tabs";
import { useCallback, useEffect, useRef, useState, type ComponentPropsWithoutRef } from "react";
import { cn } from "../lib/cn";

export const TabsRoot = ArkTabs.Root;

export function TabsList({
  className,
  ...props
}: ComponentPropsWithoutRef<typeof ArkTabs.List>) {
  const listRef = useRef<HTMLDivElement>(null);
  const [canScrollStart, setCanScrollStart] = useState(false);
  const [canScrollEnd, setCanScrollEnd] = useState(false);

  const updateOverflow = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 2) {
      setCanScrollStart(false);
      setCanScrollEnd(false);
      return;
    }
    const pos = Math.abs(el.scrollLeft);
    setCanScrollStart(pos > 2);
    setCanScrollEnd(pos < maxScroll - 2);
  }, []);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    updateOverflow();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(updateOverflow);
    ro.observe(el);
    return () => ro.disconnect();
  }, [updateOverflow]);

  return (
    <div className="relative">
      <ArkTabs.List
        ref={listRef}
        onScroll={updateOverflow}
        className={cn(
          "relative flex items-center gap-1 overflow-x-auto overflow-y-hidden shadow-[inset_0_-1px_0_0_var(--color-line)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
          className,
        )}
        {...props}
      />
      {canScrollStart ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 start-0 w-7 bg-gradient-to-r from-surface to-transparent rtl:bg-gradient-to-l"
        />
      ) : null}
      {canScrollEnd ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 end-0 w-7 bg-gradient-to-l from-surface to-transparent rtl:bg-gradient-to-r"
        />
      ) : null}
    </div>
  );
}

export function TabsTrigger({
  className,
  ...props
}: ComponentPropsWithoutRef<typeof ArkTabs.Trigger>) {
  return (
    <ArkTabs.Trigger
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center gap-1.5 border-b-2 border-transparent px-3 py-2 text-sm font-medium text-ink-muted whitespace-nowrap transition-colors hover:text-ink data-[selected]:border-accent data-[selected]:text-ink cursor-pointer",
        className,
      )}
      {...props}
    />
  );
}

export function TabsContent({
  className,
  ...props
}: ComponentPropsWithoutRef<typeof ArkTabs.Content>) {
  return (
    <ArkTabs.Content
      className={cn("pt-3 sm:pt-4 focus-visible:outline-none", className)}
      {...props}
    />
  );
}

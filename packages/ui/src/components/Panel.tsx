import type { HTMLAttributes } from "react";
import { cn } from "../lib/cn";

export interface PanelProps extends HTMLAttributes<HTMLDivElement> {
  padded?: boolean;
}

export function Panel({ className, padded = false, ...props }: PanelProps) {
  return (
    <div
      className={cn(
        "overflow-clip rounded-[var(--radius-pane)] border border-line bg-surface",
        padded && "p-4",
        className,
      )}
      {...props}
    />
  );
}

import type { HTMLAttributes } from "react";
import { cn } from "../lib/cn";

export type BadgeTone = "approved" | "review" | "rejected" | "neutral";

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
}

const toneClasses: Record<BadgeTone, string> = {
  approved: "bg-approved-bg text-approved border-approved/30",
  review: "bg-review-bg text-review border-review/35",
  rejected: "bg-rejected-bg text-rejected border-rejected/30",
  neutral: "bg-subtle text-ink-muted border-line",
};

export function Badge({ className, tone = "neutral", ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-[var(--radius-control)] border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        toneClasses[tone],
        className,
      )}
      {...props}
    />
  );
}

import type { HTMLAttributes } from "react";
import { cn } from "../lib/cn";

export interface BidiTextProps extends HTMLAttributes<HTMLElement> {
  mono?: boolean;
  dir?: "ltr" | "auto";
}

/**
 * Isolates tokens inside RTL/LTR layouts so punctuation and signs never reorder unexpectedly.
 * Use `dir="ltr"` (default) for numbers, IDs, emails, URLs, and ISO dates; `dir="auto"` for vendor names.
 */
export function BidiText({
  className,
  mono = false,
  dir = "ltr",
  ...props
}: BidiTextProps) {
  return (
    <bdi
      dir={dir}
      className={cn(
        "bidi-isolate inline-block",
        mono && "font-mono tabular-nums",
        className,
      )}
      {...props}
    />
  );
}

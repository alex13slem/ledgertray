import { ark } from "@ark-ui/react/factory";
import type { ComponentPropsWithoutRef } from "react";
import { cn } from "../lib/cn";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "approve" | "danger";
export type ButtonSize = "sm" | "md";

export interface ButtonProps extends ComponentPropsWithoutRef<"button"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  asChild?: boolean;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "bg-accent text-accent-fg border-transparent hover:bg-accent-hover",
  secondary:
    "bg-surface text-ink border-line hover:bg-subtle hover:border-line-strong",
  ghost:
    "bg-transparent text-ink-muted border-transparent hover:bg-subtle hover:text-ink",
  approve:
    "bg-approved text-accent-fg border-transparent hover:opacity-90",
  danger:
    "bg-rejected-bg text-rejected border-rejected/40 hover:border-rejected",
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-xs gap-1.5",
  md: "h-9 px-3.5 text-sm gap-2",
};

export const buttonClasses = (
  variant: ButtonVariant = "secondary",
  size: ButtonSize = "md",
  className?: string,
) =>
  cn(
    "inline-flex shrink-0 items-center justify-center rounded-[var(--radius-control)] border font-medium whitespace-nowrap transition-[color,background-color,border-color,transform] duration-150 active:scale-[0.985] motion-reduce:active:scale-100 disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
    variantClasses[variant],
    sizeClasses[size],
    className,
  );

export function Button({
  className,
  variant = "secondary",
  size = "md",
  type = "button",
  asChild,
  ...props
}: ButtonProps) {
  return (
    <ark.button
      asChild={asChild}
      type={asChild ? undefined : type}
      className={buttonClasses(variant, size, className)}
      {...props}
    />
  );
}

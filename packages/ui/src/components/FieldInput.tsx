"use client";

import { Field } from "@ark-ui/react/field";
import type { InputHTMLAttributes, TextareaHTMLAttributes } from "react";
import { cn } from "../lib/cn";

export interface TextInputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
}

export function TextInput({
  className,
  label,
  hint,
  error,
  id,
  disabled,
  required,
  ...props
}: TextInputProps) {
  return (
    <Field.Root
      ids={id ? { control: id } : undefined}
      invalid={Boolean(error)}
      disabled={disabled}
      required={required}
      className="flex flex-col gap-1"
    >
      {label ? (
        <Field.Label className="text-xs font-medium text-ink-muted text-start">
          {label}
        </Field.Label>
      ) : null}
      <Field.Input
        dir="auto"
        className={cn(
          "h-9 w-full rounded-[var(--radius-control)] border bg-canvas px-3 text-sm text-ink text-start placeholder:text-ink-muted transition-colors disabled:cursor-not-allowed disabled:opacity-55",
          error
            ? "border-rejected focus-visible:outline-rejected"
            : "border-line hover:border-line-strong",
          className,
        )}
        {...props}
      />
      {hint && !error ? (
        <Field.HelperText className="text-xs text-ink-muted text-start">
          {hint}
        </Field.HelperText>
      ) : null}
      {error ? (
        <Field.ErrorText className="text-xs text-rejected text-start">
          {error}
        </Field.ErrorText>
      ) : null}
    </Field.Root>
  );
}

export interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: string;
  error?: string;
}

export function TextArea({
  className,
  label,
  hint,
  error,
  id,
  disabled,
  required,
  rows = 2,
  ...props
}: TextAreaProps) {
  return (
    <Field.Root
      ids={id ? { control: id } : undefined}
      invalid={Boolean(error)}
      disabled={disabled}
      required={required}
      className="flex flex-col gap-1"
    >
      {label ? (
        <Field.Label className="text-xs font-medium text-ink-muted text-start">
          {label}
        </Field.Label>
      ) : null}
      <Field.Textarea
        dir="auto"
        rows={rows}
        className={cn(
          "w-full resize-y rounded-[var(--radius-control)] border bg-canvas px-3 py-2 text-sm text-ink text-start placeholder:text-ink-muted transition-colors disabled:cursor-not-allowed disabled:opacity-55",
          error
            ? "border-rejected focus-visible:outline-rejected"
            : "border-line hover:border-line-strong",
          className,
        )}
        {...props}
      />
      {hint && !error ? (
        <Field.HelperText className="text-xs text-ink-muted text-start">
          {hint}
        </Field.HelperText>
      ) : null}
      {error ? (
        <Field.ErrorText className="text-xs text-rejected text-start">
          {error}
        </Field.ErrorText>
      ) : null}
    </Field.Root>
  );
}

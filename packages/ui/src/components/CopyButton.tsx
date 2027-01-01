"use client";

import { Clipboard as ArkClipboard } from "@ark-ui/react/clipboard";
import { buttonClasses, type ButtonSize, type ButtonVariant } from "./Button";
import { Icon } from "./Icon";

export interface CopyButtonProps {
  value: string;
  label: string;
  copiedLabel: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  timeout?: number;
  className?: string;
}

export function CopyButton({
  value,
  label,
  copiedLabel,
  variant = "secondary",
  size = "sm",
  timeout = 2000,
  className,
}: CopyButtonProps) {
  return (
    <ArkClipboard.Root value={value} timeout={timeout}>
      <ArkClipboard.Control>
        <ArkClipboard.Trigger className={buttonClasses(variant, size, className)}>
          <ArkClipboard.Indicator
            copied={<Icon name="check" className="size-3.5" />}
          >
            <Icon name="copy" className="size-3.5" />
          </ArkClipboard.Indicator>
          <ArkClipboard.Indicator copied={<span>{copiedLabel}</span>}>
            <span>{label}</span>
          </ArkClipboard.Indicator>
        </ArkClipboard.Trigger>
      </ArkClipboard.Control>
    </ArkClipboard.Root>
  );
}

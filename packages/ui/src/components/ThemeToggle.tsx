"use client";

import { Icon, type IconName } from "./Icon";
import { SegmentGroup } from "./SegmentGroup";

export type ThemePreference = "light" | "dark" | "system";

export interface ThemeToggleProps {
  value: ThemePreference;
  onChange: (value: ThemePreference) => void;
  labels: {
    group: string;
    light: string;
    dark: string;
    system: string;
  };
  compact?: boolean;
  className?: string;
}

const MODES: Array<{ value: ThemePreference; icon: IconName }> = [
  { value: "light", icon: "sun" },
  { value: "dark", icon: "moon" },
  { value: "system", icon: "monitor" },
];

export function ThemeToggle({
  value,
  onChange,
  labels,
  compact = false,
  className,
}: ThemeToggleProps) {
  return (
    <SegmentGroup
      value={value}
      onValueChange={(next) => onChange(next as ThemePreference)}
      ariaLabel={labels.group}
      size="sm"
      fullWidth={!compact}
      className={className}
      itemClassName={compact ? "w-7 px-0" : undefined}
      options={MODES.map(({ value: mode, icon }) => ({
        value: mode,
        title: labels[mode],
        label: (
          <>
            <Icon name={icon} className="size-3.5" />
            {compact ? (
              <span className="sr-only">{labels[mode]}</span>
            ) : (
              <span>{labels[mode]}</span>
            )}
          </>
        ),
      }))}
    />
  );
}

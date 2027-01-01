import { cn } from "../lib/cn";

export const ICON_CLASSES = {
  "alert-triangle": "icon-[lucide--triangle-alert]",
  "arrow-left": "icon-[lucide--arrow-left]",
  "arrow-right": "icon-[lucide--arrow-right]",
  camera: "icon-[lucide--camera]",
  check: "icon-[lucide--check]",
  "check-circle-2": "icon-[lucide--circle-check]",
  "chevron-down": "icon-[lucide--chevron-down]",
  copy: "icon-[lucide--copy]",
  download: "icon-[lucide--download]",
  "external-link": "icon-[lucide--external-link]",
  eye: "icon-[lucide--eye]",
  "eye-off": "icon-[lucide--eye-off]",
  "file-text": "icon-[lucide--file-text]",
  "folder-open": "icon-[lucide--folder-open]",
  "key-round": "icon-[lucide--key-round]",
  "loader-2": "icon-[lucide--loader-circle]",
  "log-out": "icon-[lucide--log-out]",
  mail: "icon-[lucide--mail]",
  menu: "icon-[lucide--menu]",
  "message-circle": "icon-[lucide--message-circle]",
  "message-square": "icon-[lucide--message-square]",
  monitor: "icon-[lucide--monitor]",
  moon: "icon-[lucide--moon]",
  plug: "icon-[lucide--plug]",
  "refresh-cw": "icon-[lucide--refresh-cw]",
  "rotate-ccw": "icon-[lucide--rotate-ccw]",
  "rotate-cw": "icon-[lucide--rotate-cw]",
  save: "icon-[lucide--save]",
  "scan-search": "icon-[lucide--scan-search]",
  search: "icon-[lucide--search]",
  send: "icon-[lucide--send]",
  settings: "icon-[lucide--settings]",
  share: "icon-[lucide--share]",
  "shield-alert": "icon-[lucide--shield-alert]",
  "shield-check": "icon-[lucide--shield-check]",
  "share-2": "icon-[lucide--share-2]",
  smartphone: "icon-[lucide--smartphone]",
  sparkles: "icon-[lucide--sparkles]",
  "square-plus": "icon-[lucide--square-plus]",
  sun: "icon-[lucide--sun]",
  "table-2": "icon-[lucide--table-2]",
  "trash-2": "icon-[lucide--trash-2]",
  upload: "icon-[lucide--upload]",
  x: "icon-[lucide--x]",
  "zoom-in": "icon-[lucide--zoom-in]",
  "zoom-out": "icon-[lucide--zoom-out]",
} as const;

export type IconName = keyof typeof ICON_CLASSES;

export interface IconProps {
  name: IconName;
  className?: string;
  "aria-label"?: string;
  "aria-hidden"?: boolean | "true" | "false";
}

/**
 * SSR-safe Iconify CSS icon (`@iconify/tailwind4` + `@iconify-json/lucide`).
 * Pure CSS mask-image inlined at build time: zero client fetches, zero hydration mismatch.
 */
export function Icon({
  name,
  className,
  "aria-label": ariaLabel,
  "aria-hidden": ariaHidden,
}: IconProps) {
  const isDecorative = !ariaLabel && ariaHidden !== false && ariaHidden !== "false";
  return (
    <span
      role={ariaLabel ? "img" : undefined}
      aria-label={ariaLabel}
      aria-hidden={isDecorative ? true : undefined}
      className={cn(
        "inline-block shrink-0 align-middle",
        ICON_CLASSES[name],
        className,
      )}
    />
  );
}

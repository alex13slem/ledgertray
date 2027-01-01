"use client";

import { LocaleProvider } from "@ark-ui/react/locale";
import type { ReactNode } from "react";

export interface UiProviderProps {
  /** BCP-47 locale tag (e.g. "en-US", "he-IL", "ru-RU") used by Ark UI to drive RTL. */
  locale: string;
  children: ReactNode;
}

export function UiProvider({ locale, children }: UiProviderProps) {
  return <LocaleProvider locale={locale}>{children}</LocaleProvider>;
}

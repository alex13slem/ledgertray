"use client";

import type { ThemePreference } from "@ledgertray/ui";
import {
  ThemeProvider as NextThemesProvider,
  useTheme as useNextTheme,
} from "next-themes";
import { useCallback, useEffect, useState, type ReactNode } from "react";

interface ThemeContextValue {
  theme: ThemePreference;
  setTheme: (next: ThemePreference) => void;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  return (
    <NextThemesProvider
      attribute="data-theme"
      defaultTheme="system"
      enableSystem
      storageKey="ledgertray-theme"
      disableTransitionOnChange
    >
      {children}
    </NextThemesProvider>
  );
}

export function useTheme(): ThemeContextValue {
  const { theme, setTheme: setNextTheme } = useNextTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const setTheme = useCallback(
    (next: ThemePreference) => {
      setNextTheme(next);
    },
    [setNextTheme],
  );

  const normalized: ThemePreference =
    mounted && (theme === "light" || theme === "dark" || theme === "system")
      ? theme
      : "system";

  return { theme: normalized, setTheme };
}

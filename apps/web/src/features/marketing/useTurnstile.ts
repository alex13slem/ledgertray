"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AppLocale } from "@/i18n/routing";

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          theme?: "light" | "dark" | "auto";
          language?: string;
          action?: string;
          appearance?: "always" | "execute" | "interaction-only";
          callback?: (token: string) => void;
          "expired-callback"?: () => void;
          "error-callback"?: () => void;
          "before-interactive-callback"?: () => void;
          "after-interactive-callback"?: () => void;
        },
      ) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId: string) => void;
    };
  }
}

const TURNSTILE_SCRIPT_SRC =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const TURNSTILE_SITE_KEY =
  process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ?? "";
const ENSURE_TOKEN_TIMEOUT_MS = 45_000;

let turnstileScriptPromise: Promise<void> | null = null;

function loadTurnstileScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.turnstile) return Promise.resolve();
  if (turnstileScriptPromise) return turnstileScriptPromise;

  turnstileScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${TURNSTILE_SCRIPT_SRC}"]`,
    );
    if (existing) {
      if (existing.dataset.loaded === "true" || window.turnstile) {
        resolve();
        return;
      }
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener(
        "error",
        () => {
          turnstileScriptPromise = null;
          reject(new Error("Turnstile failed"));
        },
        { once: true },
      );
      return;
    }
    const script = document.createElement("script");
    script.src = TURNSTILE_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      script.dataset.loaded = "true";
      resolve();
    };
    script.onerror = () => {
      turnstileScriptPromise = null;
      reject(new Error("Turnstile failed to load"));
    };
    document.head.appendChild(script);
  });

  return turnstileScriptPromise;
}

export interface UseTurnstileOptions {
  enabled: boolean;
  locale: AppLocale;
  action: string;
}

export function useTurnstile({ enabled, locale, action }: UseTurnstileOptions) {
  const configured = Boolean(TURNSTILE_SITE_KEY);
  const [triggered, setTriggered] = useState(false);
  const [token, setToken] = useState("");
  const [needsInteraction, setNeedsInteraction] = useState(false);
  const [failed, setFailed] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const tokenRef = useRef("");
  const failedRef = useRef(false);
  const waitersRef = useRef<Array<(value: string | null) => void>>([]);

  const active = enabled || triggered;

  const resolveWaiters = useCallback((value: string | null) => {
    const pending = waitersRef.current;
    if (pending.length === 0) return;
    waitersRef.current = [];
    for (const resolve of pending) {
      resolve(value);
    }
  }, []);

  const reset = useCallback(() => {
    tokenRef.current = "";
    failedRef.current = false;
    setToken("");
    setFailed(false);
    setNeedsInteraction(false);
    if (widgetIdRef.current && window.turnstile) {
      try {
        window.turnstile.reset(widgetIdRef.current);
      } catch {
        // ignore reset failures
      }
    }
  }, []);

  useEffect(() => {
    if (!active) {
      tokenRef.current = "";
      failedRef.current = false;
      setToken("");
      setNeedsInteraction(false);
      setFailed(false);
      resolveWaiters(null);
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // ignore cleanup failures
        }
        widgetIdRef.current = null;
      }
      return;
    }

    if (!configured) return;
    let cancelled = false;

    void loadTurnstileScript()
      .then(() => {
        if (cancelled || !containerRef.current || !window.turnstile) return;
        if (widgetIdRef.current) return;
        const widgetTheme =
          document.documentElement.getAttribute("data-theme") === "dark"
            ? "dark"
            : "light";
        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey: TURNSTILE_SITE_KEY,
          theme: widgetTheme,
          language: locale,
          action,
          appearance: "interaction-only",
          callback: (nextToken) => {
            if (cancelled) return;
            tokenRef.current = nextToken;
            failedRef.current = false;
            setToken(nextToken);
            setNeedsInteraction(false);
            setFailed(false);
            resolveWaiters(nextToken);
          },
          "expired-callback": () => {
            if (cancelled) return;
            tokenRef.current = "";
            setToken("");
          },
          "error-callback": () => {
            if (cancelled) return;
            tokenRef.current = "";
            failedRef.current = true;
            setToken("");
            setFailed(true);
            setNeedsInteraction(false);
            resolveWaiters(null);
          },
          "before-interactive-callback": () => {
            if (cancelled) return;
            setNeedsInteraction(true);
          },
          "after-interactive-callback": () => {
            if (cancelled) return;
            setNeedsInteraction(false);
          },
        });
      })
      .catch(() => {
        if (cancelled) return;
        failedRef.current = true;
        setFailed(true);
        setNeedsInteraction(false);
        resolveWaiters(null);
      });

    return () => {
      cancelled = true;
      resolveWaiters(null);
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // ignore cleanup failures
        }
        widgetIdRef.current = null;
      }
    };
  }, [active, configured, locale, action, resolveWaiters]);

  const ensureToken = useCallback((): Promise<string | null> => {
    if (!configured) return Promise.resolve(null);
    if (tokenRef.current) return Promise.resolve(tokenRef.current);
    if (failedRef.current) {
      reset();
    }
    setTriggered(true);

    return new Promise<string | null>((resolve) => {
      let settled = false;
      const finish = (value: string | null) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(value);
      };
      const timer = setTimeout(() => {
        waitersRef.current = waitersRef.current.filter((cb) => cb !== finish);
        finish(null);
      }, ENSURE_TOKEN_TIMEOUT_MS);
      waitersRef.current.push(finish);
    });
  }, [configured, reset]);

  return {
    configured,
    containerRef,
    token,
    needsInteraction,
    failed,
    ensureToken,
    reset,
  };
}

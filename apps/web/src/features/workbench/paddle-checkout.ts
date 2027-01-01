"use client";

interface PaddleEvent {
  name?: string;
}

interface PaddleGlobal {
  Environment: { set: (env: "sandbox" | "production") => void };
  Initialize: (opts: {
    token: string;
    eventCallback?: (event: PaddleEvent) => void;
  }) => void;
  Checkout: {
    open: (opts: {
      transactionId: string;
      settings?: {
        displayMode?: "overlay" | "inline";
        theme?: "light" | "dark";
        locale?: string;
        successUrl?: string;
      };
    }) => void;
  };
}

declare global {
  interface Window {
    Paddle?: PaddleGlobal;
  }
}

const PADDLE_SCRIPT_SRC = "https://cdn.paddle.com/paddle/v2/paddle.js";

let scriptPromise: Promise<PaddleGlobal> | null = null;
let initializedToken: string | null = null;
let activeOnCompleted: (() => void) | undefined;

export const extractPaddleTxnId = (url: string): string | null => {
  if (!url) return null;
  try {
    const parsed = new URL(url, typeof window !== "undefined" ? window.location.origin : "https://app.ledgertray.com");
    const txn = parsed.searchParams.get("_ptxn")?.trim() ?? "";
    return txn.startsWith("txn_") ? txn : null;
  } catch {
    return null;
  }
};

const loadPaddleScript = (): Promise<PaddleGlobal> => {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Paddle.js requires a browser environment."));
  }
  if (window.Paddle) {
    return Promise.resolve(window.Paddle);
  }
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<PaddleGlobal>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${PADDLE_SCRIPT_SRC}"]`,
    );
    const timeout = window.setTimeout(() => {
      scriptPromise = null;
      reject(new Error("Timed out loading Paddle.js."));
    }, 15_000);

    const finishOk = () => {
      window.clearTimeout(timeout);
      if (window.Paddle) {
        resolve(window.Paddle);
      } else {
        scriptPromise = null;
        reject(new Error("Paddle.js loaded without exposing window.Paddle."));
      }
    };
    const finishErr = () => {
      window.clearTimeout(timeout);
      scriptPromise = null;
      reject(new Error("Failed to load Paddle.js."));
    };

    if (existing) {
      existing.addEventListener("load", finishOk, { once: true });
      existing.addEventListener("error", finishErr, { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = PADDLE_SCRIPT_SRC;
    script.async = true;
    script.addEventListener("load", finishOk, { once: true });
    script.addEventListener("error", finishErr, { once: true });
    document.head.appendChild(script);
  });

  return scriptPromise;
};

export const openPaddleCheckout = async (opts: {
  transactionId: string;
  token: string;
  locale: string;
  theme?: "light" | "dark";
  successUrl?: string;
  onCompleted?: () => void;
}): Promise<void> => {
  const paddle = await loadPaddleScript();
  activeOnCompleted = opts.onCompleted;

  if (initializedToken !== opts.token) {
    if (opts.token.startsWith("test_")) {
      paddle.Environment.set("sandbox");
    }
    paddle.Initialize({
      token: opts.token,
      eventCallback: (event) => {
        if (event?.name === "checkout.completed") {
          activeOnCompleted?.();
        }
      },
    });
    initializedToken = opts.token;
  }

  paddle.Checkout.open({
    transactionId: opts.transactionId,
    settings: {
      displayMode: "overlay",
      theme: opts.theme ?? "light",
      locale: opts.locale,
      ...(opts.successUrl ? { successUrl: opts.successUrl } : {}),
    },
  });
};

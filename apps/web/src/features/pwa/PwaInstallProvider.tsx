"use client";

import { Button, Dialog, Icon } from "@ledgertray/ui";
import { useTranslations } from "next-intl";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

interface BeforeInstallPromptEvent extends Event {
  readonly platforms?: string[];
  prompt: () => Promise<void>;
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export type InstallMethod = "prompt" | "ios" | null;
export type InstallResult = "accepted" | "dismissed" | "ios-guide" | "unavailable";

export interface PwaInstallContextValue {
  isInstalled: boolean;
  canInstall: boolean;
  installMethod: InstallMethod;
  isIosInAppBrowser: boolean;
  stripDismissed: boolean;
  triggerInstall: () => Promise<InstallResult>;
  dismissStrip: () => void;
}

const STRIP_DISMISSED_KEY = "ledgertray-pwa-strip-dismissed";

const NOOP_CONTEXT: PwaInstallContextValue = {
  isInstalled: false,
  canInstall: false,
  installMethod: null,
  isIosInAppBrowser: false,
  stripDismissed: true,
  triggerInstall: async () => "unavailable",
  dismissStrip: () => {},
};

const PwaInstallContext = createContext<PwaInstallContextValue>(NOOP_CONTEXT);

function detectStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const displayModeStandalone =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(display-mode: standalone)").matches;
  const iosStandalone = Boolean(
    (navigator as Navigator & { standalone?: boolean }).standalone,
  );
  const androidAppReferrer = document.referrer.startsWith("android-app://");
  return displayModeStandalone || iosStandalone || androidAppReferrer;
}

function detectIos(): { isIos: boolean; isInApp: boolean } {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return { isIos: false, isInApp: false };
  }
  const ua = navigator.userAgent || "";
  const isMsStream = "MSStream" in window;
  const isIos =
    !isMsStream &&
    (/iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
  const isInApp =
    isIos &&
    /CriOS|FxiOS|EdgiOS|OPiOS|Instagram|FBAN|FBAV|Telegram|Line|WhatsApp/i.test(ua);
  return { isIos, isInApp };
}

export function PwaInstallProvider({ children }: { children: ReactNode }) {
  const t = useTranslations();
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [isIosInAppBrowser, setIsIosInAppBrowser] = useState(false);
  const [stripDismissed, setStripDismissed] = useState(true);
  const [iosGuideOpen, setIosGuideOpen] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Registration may fail in restricted webviews or insecure contexts.
      });
    }

    setIsInstalled(detectStandalone());
    const iosInfo = detectIos();
    setIsIos(iosInfo.isIos);
    setIsIosInAppBrowser(iosInfo.isInApp);

    try {
      setStripDismissed(localStorage.getItem(STRIP_DISMISSED_KEY) === "1");
    } catch {
      setStripDismissed(false);
    }

    const mq =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(display-mode: standalone)")
        : null;
    const handleDisplayMode = (event: MediaQueryListEvent) => {
      if (event.matches) {
        setIsInstalled(true);
        setDeferredPrompt(null);
        setIosGuideOpen(false);
      }
    };
    mq?.addEventListener("change", handleDisplayMode);

    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setIosGuideOpen(false);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      mq?.removeEventListener("change", handleDisplayMode);
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  const installMethod: InstallMethod = isInstalled
    ? null
    : deferredPrompt
      ? "prompt"
      : isIos
        ? "ios"
        : null;

  const canInstall = !isInstalled && installMethod !== null;

  const triggerInstall = useCallback(async (): Promise<InstallResult> => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        setDeferredPrompt(null);
        if (choice.outcome === "accepted") {
          setIsInstalled(true);
        }
        return choice.outcome;
      } catch {
        setDeferredPrompt(null);
        return "dismissed";
      }
    }
    if (isIos && !isInstalled) {
      setIosGuideOpen(true);
      return "ios-guide";
    }
    return "unavailable";
  }, [deferredPrompt, isIos, isInstalled]);

  const dismissStrip = useCallback(() => {
    setStripDismissed(true);
    try {
      localStorage.setItem(STRIP_DISMISSED_KEY, "1");
    } catch {
      // Ignore storage quota/privacy restrictions.
    }
  }, []);

  const value = useMemo<PwaInstallContextValue>(
    () => ({
      isInstalled,
      canInstall,
      installMethod,
      isIosInAppBrowser,
      stripDismissed,
      triggerInstall,
      dismissStrip,
    }),
    [
      isInstalled,
      canInstall,
      installMethod,
      isIosInAppBrowser,
      stripDismissed,
      triggerInstall,
      dismissStrip,
    ],
  );

  return (
    <PwaInstallContext.Provider value={value}>
      {children}
      <Dialog
        open={iosGuideOpen}
        onOpenChange={setIosGuideOpen}
        title={t("pwa.iosGuideTitle")}
        description={t("pwa.iosGuideSubtitle")}
        closeLabel={t("connections.close")}
        className="max-w-sm"
      >
        <div className="space-y-3 text-xs">
          <ol className="space-y-2.5 text-start">
            <li className="flex items-center gap-3 rounded-[var(--radius-control)] border border-line bg-canvas p-3">
              <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-accent text-[11px] font-semibold text-accent-fg">
                1
              </span>
              <span className="flex flex-1 items-center gap-2 text-ink leading-relaxed">
                <Icon name="share" className="size-4 text-accent" />
                <span>{t("pwa.iosStep1")}</span>
              </span>
            </li>
            <li className="flex items-center gap-3 rounded-[var(--radius-control)] border border-line bg-canvas p-3">
              <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-accent text-[11px] font-semibold text-accent-fg">
                2
              </span>
              <span className="flex flex-1 items-center gap-2 text-ink leading-relaxed">
                <Icon name="square-plus" className="size-4 text-accent" />
                <span>{t("pwa.iosStep2")}</span>
              </span>
            </li>
          </ol>
          {isIosInAppBrowser ? (
            <p className="rounded-[var(--radius-control)] border border-line bg-subtle/60 px-3 py-2 text-[11px] leading-relaxed text-ink-muted text-start">
              {t("pwa.iosOpenSafariNote")}
            </p>
          ) : null}
        </div>
      </Dialog>
    </PwaInstallContext.Provider>
  );
}

export function usePwaInstall(): PwaInstallContextValue {
  return useContext(PwaInstallContext);
}

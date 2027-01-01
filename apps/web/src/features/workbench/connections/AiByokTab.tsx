"use client";

import { useMutation } from "@tanstack/react-query";
import { Badge, BidiText, Button, Icon, RadioCards, TextInput } from "@ledgertray/ui";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { getSiteHref } from "@/config/brand";
import type { AppLocale } from "@/i18n/routing";
import {
  disconnectAiConnection,
  saveAiConnection,
  type AuthContext,
  type ByokAiProvider,
  type ConnectionsStatusResponse,
} from "../api";
import { getUserErrorMessage } from "../error-messages";

const AI_PROVIDERS: ReadonlyArray<{
  id: ByokAiProvider;
  name: string;
  hintKey:
    | "aiKeyHintGemini"
    | "aiKeyHintOpenai"
    | "aiKeyHintAnthropic"
    | "aiKeyHintOpenrouter";
  keyUrl: string;
  recommended?: boolean;
}> = [
  {
    id: "gemini",
    name: "Google Gemini",
    hintKey: "aiKeyHintGemini",
    keyUrl: "https://aistudio.google.com/app/apikey",
    recommended: true,
  },
  {
    id: "openai",
    name: "OpenAI",
    hintKey: "aiKeyHintOpenai",
    keyUrl: "https://platform.openai.com/api-keys",
  },
  {
    id: "anthropic",
    name: "Anthropic Claude",
    hintKey: "aiKeyHintAnthropic",
    keyUrl: "https://console.anthropic.com/settings/keys",
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    hintKey: "aiKeyHintOpenrouter",
    keyUrl: "https://openrouter.ai/keys",
  },
];

export interface AiByokTabProps {
  authCtx: AuthContext;
  status: ConnectionsStatusResponse | null;
  onStatusUpdated: (next: ConnectionsStatusResponse) => void;
  onFeedback: (msg: string) => void;
  onError: (msg: string | null) => void;
}

export function AiByokTab({
  authCtx,
  status,
  onStatusUpdated,
  onFeedback,
  onError,
}: AiByokTabProps) {
  const t = useTranslations();
  const locale = useLocale() as AppLocale;
  const [selectedProvider, setSelectedProvider] = useState<ByokAiProvider>("gemini");
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);

  useEffect(() => {
    if (status?.ai.provider) setSelectedProvider(status.ai.provider);
  }, [status?.ai.provider]);

  const saveMutation = useMutation({
    mutationFn: (key: string) =>
      saveAiConnection(authCtx, {
        provider: selectedProvider,
        apiKey: key,
      }),
    onMutate: () => {
      setInlineError(null);
      onError(null);
    },
    onSuccess: (next) => {
      setApiKey("");
      setShowKey(false);
      setInlineError(null);
      onStatusUpdated(next);
      onFeedback(t("connections.keySavedToast"));
    },
    onError: (err) => {
      setInlineError(getUserErrorMessage(err, t, "connections.keyErrorFallback"));
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: () => disconnectAiConnection(authCtx),
    onMutate: () => {
      setInlineError(null);
      onError(null);
    },
    onSuccess: (next) => {
      setConfirmDisconnect(false);
      setInlineError(null);
      onStatusUpdated(next);
      onFeedback(t("connections.keyDisconnectedToast"));
    },
    onError: (err) => {
      setInlineError(getUserErrorMessage(err, t, "connections.keyRemoveError"));
    },
  });

  const saving = saveMutation.isPending;
  const disconnecting = disconnectMutation.isPending;
  const busy = saving || disconnecting;

  const activeSpec =
    AI_PROVIDERS.find((p) => p.id === selectedProvider) ?? AI_PROVIDERS[0]!;
  const connectedProviderSpec = AI_PROVIDERS.find(
    (p) => p.id === status?.ai.provider,
  );
  const showGeminiGuide = selectedProvider === "gemini" && !status?.ai.connected;

  return (
    <div className="space-y-3 text-xs sm:space-y-4">
      <p className="leading-relaxed text-ink-muted text-start">
        {t("connections.aiBanner")}
      </p>

      {status?.ai.connected ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-approved/35 bg-approved-bg px-3.5 py-2.5 text-approved">
          <div className="flex items-center gap-2 font-medium">
            <Icon name="check-circle-2" className="size-4" />
            <span>
              {connectedProviderSpec?.name ?? "AI"} —{" "}
              {t.rich("connections.connectedKey", {
                mask: status.ai.keyMask ?? "****",
                code: (chunks) => <BidiText mono>{chunks}</BidiText>,
              })}
            </span>
          </div>
          {confirmDisconnect ? (
            <div className="flex items-center gap-1.5">
              <Button
                variant="danger"
                size="sm"
                disabled={busy}
                onClick={() => disconnectMutation.mutate()}
              >
                {t("connections.confirmDisconnect")}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setConfirmDisconnect(false)}
              >
                {t("connections.cancel")}
              </Button>
            </div>
          ) : (
            <Button
              variant="danger"
              size="sm"
              disabled={busy}
              onClick={() => setConfirmDisconnect(true)}
            >
              {t("connections.disconnect")}
            </Button>
          )}
        </div>
      ) : null}

      <RadioCards
        value={selectedProvider}
        onValueChange={(next) => {
          setSelectedProvider(next as ByokAiProvider);
          setInlineError(null);
        }}
        ariaLabel={t("connections.aiTab")}
        options={AI_PROVIDERS.map((prov) => ({
          value: prov.id,
          label: (
            <span className="flex w-full items-center justify-between gap-2">
              <span>{prov.name}</span>
              {prov.recommended ? (
                <Badge tone="approved">{t("connections.recommended")}</Badge>
              ) : null}
            </span>
          ),
          description: t(`connections.${prov.hintKey}`),
        }))}
      />

      {showGeminiGuide ? (
        <div className="space-y-1.5 rounded-[var(--radius-control)] border border-line bg-canvas p-2.5 text-start sm:p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-ink">
              {t("connections.geminiGuideTitle")}
            </span>
            <Button variant="secondary" size="sm" asChild>
              <a href={activeSpec.keyUrl} target="_blank" rel="noreferrer">
                <span>{t("connections.getFreeKey")}</span>
                <Icon name="external-link" className="size-3" />
              </a>
            </Button>
          </div>
          <ol className="list-decimal space-y-0.5 ps-4 text-[11px] leading-snug text-ink-muted">
            <li>{t("connections.geminiStep1")}</li>
            <li>{t("connections.geminiStep2")}</li>
            <li>{t("connections.geminiStep3")}</li>
          </ol>
          <div className="pt-0.5">
            <a
              href={getSiteHref(locale, "guides/gemini-free-api-key")}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-medium text-accent underline underline-offset-2 hover:opacity-80"
            >
              <span>{t("connections.geminiFullGuideLink")}</span>
              <Icon name="external-link" className="size-3" />
            </a>
          </div>
        </div>
      ) : null}

      <div className="space-y-2">
        {!showGeminiGuide ? (
          <div className="flex items-center justify-end">
            <a
              href={activeSpec.keyUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-medium text-accent hover:underline"
            >
              <span>
                {selectedProvider === "gemini"
                  ? t("connections.getFreeKey")
                  : t("connections.getProviderKey", { provider: activeSpec.name })}
              </span>
              <Icon name="external-link" className="size-3" />
            </a>
          </div>
        ) : null}

        <div className="flex flex-wrap items-end gap-2">
          <div className="relative min-w-[180px] flex-1">
            <TextInput
              type={showKey ? "text" : "password"}
              name="byokApiKey"
              dir="ltr"
              spellCheck={false}
              autoComplete="off"
              label={t("connections.apiKeyLabel")}
              placeholder={t("connections.apiKeyPlaceholder")}
              value={apiKey}
              onChange={(e) => {
                setApiKey(e.target.value);
                if (inlineError) setInlineError(null);
              }}
              className="pr-9 font-mono text-xs"
            />
            <button
              type="button"
              aria-label={showKey ? t("connections.hideKey") : t("connections.showKey")}
              title={showKey ? t("connections.hideKey") : t("connections.showKey")}
              onClick={() => setShowKey((prev) => !prev)}
              className="absolute bottom-1.5 right-1.5 inline-flex size-7 items-center justify-center rounded-[var(--radius-control)] text-ink-muted hover:bg-subtle hover:text-ink cursor-pointer"
            >
              <Icon name={showKey ? "eye-off" : "eye"} className="size-3.5" />
            </button>
          </div>
          <Button
            variant="primary"
            size="md"
            disabled={busy || apiKey.trim().length < 6}
            onClick={() => {
              const trimmed = apiKey.trim();
              if (!trimmed) return;
              saveMutation.mutate(trimmed);
            }}
          >
            {saving ? <Icon name="loader-2" className="size-3.5 motion-safe:animate-spin" /> : null}
            <span>{saving ? t("connections.saving") : t("connections.testAndSave")}</span>
          </Button>
        </div>

        {inlineError ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[var(--radius-control)] border border-rejected/40 bg-rejected-bg px-3 py-2 text-xs text-rejected text-start"
          >
            <Icon name="alert-triangle" className="mt-0.5 size-4 shrink-0" />
            <span>{inlineError}</span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

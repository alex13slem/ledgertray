"use client";

import { useMutation } from "@tanstack/react-query";
import {
  Badge,
  Button,
  CollapsibleSection,
  Icon,
} from "@ledgertray/ui";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toBcp47, type AppLocale } from "@/i18n/routing";
import {
  disconnectGoogle,
  getGoogleAuthUrl,
  type AuthContext,
  type ConnectionsStatusResponse,
} from "../api";
import { isSafeHttpsUrl } from "../demo-data";
import { getUserErrorMessage } from "../error-messages";
import { LedgerPreviewTab } from "../LedgerPreviewTab";

export interface GoogleDbTabProps {
  authCtx: AuthContext;
  locale: AppLocale;
  status: ConnectionsStatusResponse | null;
  onStatusUpdated: (next: ConnectionsStatusResponse) => void;
  onFeedback: (msg: string) => void;
  onError: (msg: string | null) => void;
}

export function GoogleDbTab({
  authCtx,
  locale,
  status,
  onStatusUpdated,
  onFeedback,
  onError,
}: GoogleDbTabProps) {
  const t = useTranslations();
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);

  const connectMutation = useMutation({
    mutationFn: () => getGoogleAuthUrl(authCtx, locale),
    onMutate: () => onError(null),
    onSuccess: ({ url }) => {
      window.location.href = url;
    },
    onError: (err) => {
      onError(getUserErrorMessage(err, t, "queue.googleErrorToast"));
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: () => disconnectGoogle(authCtx),
    onMutate: () => onError(null),
    onSuccess: (next) => {
      setConfirmDisconnect(false);
      onStatusUpdated(next);
      onFeedback(t("connections.googleDisconnectedToast"));
    },
    onError: (err) => {
      onError(getUserErrorMessage(err, t, "queue.googleErrorToast"));
    },
  });

  const busy = connectMutation.isPending || disconnectMutation.isPending;
  const isConnected = Boolean(status?.google.connected);
  const isDemo = authCtx.mode === "demo";

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 text-start">
        <p className="max-w-lg leading-relaxed text-ink-muted">
          {t("connections.googlePrivacyNote")}
        </p>
        <Badge tone={isConnected ? "approved" : "neutral"}>
          {isConnected
            ? t("connections.liveConnectedBadge")
            : isDemo
              ? t("connections.sandboxPreviewBadge")
              : t("connections.notConnectedBadge")}
        </Badge>
      </div>

      {isConnected ? (
        <div className="space-y-3 rounded-[var(--radius-control)] border border-approved/35 bg-approved-bg p-3.5 text-start">
          <div className="flex items-center gap-2 font-medium text-approved">
            <Icon name="check-circle-2" className="size-4" />
            <span>
              {t("connections.connectedAs", {
                email: status?.google.email ?? "Google",
              })}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {isSafeHttpsUrl(status?.google.rootFolderUrl) ? (
              <Button variant="secondary" size="sm" asChild>
                <a href={status.google.rootFolderUrl} target="_blank" rel="noreferrer">
                  <Icon name="folder-open" className="size-3.5" />
                  <span>{t("connections.openDriveFolder")}</span>
                  <Icon name="external-link" className="size-3" />
                </a>
              </Button>
            ) : null}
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
                <Icon name="trash-2" className="size-3.5" />
                <span>{t("connections.disconnect")}</span>
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {!status?.google.oauthConfigured ? (
            <p className="rounded-[var(--radius-control)] border border-review/35 bg-review-bg px-3 py-2 text-[11px] leading-relaxed text-review text-start">
              {t("connections.oauthMissingHint")}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              size="sm"
              disabled={busy || (!isDemo && !status?.google.oauthConfigured)}
              onClick={() => connectMutation.mutate()}
            >
              {busy ? (
                <Icon name="loader-2" className="size-3.5 motion-safe:animate-spin" />
              ) : (
                <Icon name="shield-check" className="size-3.5" />
              )}
              <span>{t("connections.connectGoogle")}</span>
            </Button>
          </div>
        </div>
      )}

      <div className="border-t border-line pt-3">
        <CollapsibleSection trigger={t("connections.toggleSheetPreview")}>
          <div className="pt-2">
            <LedgerPreviewTab
              preview={status?.ledgerPreview}
              bcp47={toBcp47(locale)}
              mode={authCtx.mode}
            />
          </div>
        </CollapsibleSection>
      </div>
    </div>
  );
}

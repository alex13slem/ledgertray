"use client";

import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Badge, BidiText, Button, CopyButton, Icon } from "@ledgertray/ui";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import type { AppLocale } from "@/i18n/routing";
import {
  disconnectMessaging,
  issueMessagingLinkCode,
  rotateInboundEmail,
  simulateMessagingReceipt,
  type AuthContext,
} from "../api";
import type { DemoInvoice } from "../demo-data";
import { getUserErrorMessage } from "../error-messages";
import { workbenchKeys, workbenchQueries } from "../queries";

const LINK_POLL_WINDOW_MS = 60_000;
const LINK_POLL_INTERVAL_MS = 3_000;

export interface MessagingTabProps {
  authCtx: AuthContext;
  locale: AppLocale;
  onReceiptImported: (invoice: DemoInvoice) => void;
  onFeedback: (msg: string) => void;
  onError: (msg: string | null) => void;
}

interface ActiveLinkCode {
  code: string;
  telegramDeepLink: string;
  whatsappDeepLink: string;
  expiresAtMs: number;
}

export function MessagingTab({
  authCtx,
  locale,
  onReceiptImported,
  onFeedback,
  onError,
}: MessagingTabProps) {
  const t = useTranslations();
  const queryClient = useQueryClient();
  const isDemo = authCtx.mode === "demo";
  const [linkCode, setLinkCode] = useState<ActiveLinkCode | null>(null);
  const [confirmRotateEmail, setConfirmRotateEmail] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState<
    "telegram" | "whatsapp" | null
  >(null);
  const preLinkSnapshotRef = useRef<{ tg: boolean; wa: boolean } | null>(null);
  const vcfRevokeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (vcfRevokeTimerRef.current) clearTimeout(vcfRevokeTimerRef.current);
    },
    [],
  );

  const { data: status } = useSuspenseQuery({
    ...workbenchQueries.messaging(authCtx),
    refetchInterval: (query) => {
      if (!linkCode || Date.now() >= linkCode.expiresAtMs) return false;
      const pre = preLinkSnapshotRef.current;
      const latest = query.state.data;
      if (
        pre &&
        latest &&
        ((!pre.tg && latest.telegram.linked) ||
          (!pre.wa && latest.whatsapp.linked))
      ) {
        return false;
      }
      return LINK_POLL_INTERVAL_MS;
    },
  });

  useEffect(() => {
    if (!linkCode) return;
    const pre = preLinkSnapshotRef.current;
    const newlyLinked =
      pre !== null &&
      ((!pre.tg && status.telegram.linked) ||
        (!pre.wa && status.whatsapp.linked));
    if (newlyLinked) {
      setLinkCode(null);
      preLinkSnapshotRef.current = null;
    }
  }, [linkCode, status.telegram.linked, status.whatsapp.linked]);

  const codeMutation = useMutation({
    mutationFn: () => issueMessagingLinkCode(authCtx),
    onMutate: () => {
      onError(null);
      preLinkSnapshotRef.current = {
        tg: status.telegram.linked,
        wa: status.whatsapp.linked,
      };
    },
    onSuccess: (res) => {
      const parsedExpiry = Date.parse(res.expiresAt);
      const serverExpiry = Number.isFinite(parsedExpiry)
        ? Math.min(parsedExpiry, Date.now() + LINK_POLL_WINDOW_MS)
        : Date.now() + LINK_POLL_WINDOW_MS;
      setLinkCode({
        code: res.code,
        telegramDeepLink: res.telegramDeepLink,
        whatsappDeepLink: res.whatsappDeepLink,
        expiresAtMs: serverExpiry,
      });
    },
    onError: (err) => onError(getUserErrorMessage(err, t, "errors.generic")),
  });

  const disconnectMutation = useMutation({
    mutationFn: (channel: "telegram" | "whatsapp") =>
      disconnectMessaging(authCtx, channel),
    onMutate: () => onError(null),
    onSuccess: () => {
      setConfirmDisconnect(null);
      void queryClient.invalidateQueries({
        queryKey: workbenchKeys.messaging(authCtx),
      });
      void queryClient.invalidateQueries({
        queryKey: workbenchKeys.settings(authCtx),
      });
    },
    onError: (err) => onError(getUserErrorMessage(err, t, "errors.generic")),
  });

  const simulateMutation = useMutation({
    mutationFn: (channel: "telegram" | "whatsapp" | "email") =>
      simulateMessagingReceipt(authCtx, channel, locale),
    onMutate: () => onError(null),
    onSuccess: (res, channel) => {
      onReceiptImported(res.invoice);
      onFeedback(
        t("connections.simulatedToast", {
          channel:
            channel === "telegram"
              ? "Telegram"
              : channel === "email"
                ? "Email"
                : "WhatsApp",
        }),
      );
    },
    onError: (err) => onError(getUserErrorMessage(err, t, "errors.generic")),
  });

  const rotateEmailMutation = useMutation({
    mutationFn: () => rotateInboundEmail(authCtx),
    onMutate: () => onError(null),
    onSuccess: () => {
      setConfirmRotateEmail(false);
      void queryClient.invalidateQueries({
        queryKey: workbenchKeys.messaging(authCtx),
      });
      onFeedback(t("connections.emailRotatedToast"));
    },
    onError: (err) => onError(getUserErrorMessage(err, t, "errors.generic")),
  });

  const anyPending =
    codeMutation.isPending ||
    disconnectMutation.isPending ||
    simulateMutation.isPending ||
    rotateEmailMutation.isPending;

  const handleDownloadVcf = () => {
    const safeEmail = status.email.address.replace(/[\r\n]+/g, "").trim();
    const vcf = [
      "BEGIN:VCARD",
      "VERSION:3.0",
      "FN:LedgerTray Receipts",
      "N:Receipts;LedgerTray;;;",
      `EMAIL;TYPE=INTERNET:${safeEmail}`,
      "NOTE:Forward receipts and invoices here to file them in your LedgerTray Google Drive and Sheet.",
      "END:VCARD",
      "",
    ].join("\r\n");
    const blob = new Blob([vcf], { type: "text/vcard;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "LedgerTray-Receipts.vcf";
    document.body.appendChild(link);
    link.click();
    link.remove();
    if (vcfRevokeTimerRef.current) clearTimeout(vcfRevokeTimerRef.current);
    vcfRevokeTimerRef.current = setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const renderChannelCard = (channel: "telegram" | "whatsapp") => {
    const isTelegram = channel === "telegram";
    const title = isTelegram
      ? t("connections.telegramTitle")
      : t("connections.whatsappTitle");
    const info = isTelegram ? status.telegram : status.whatsapp;
    const isAvailable = isDemo || info.configured;
    const deepLink = linkCode
      ? isTelegram
        ? linkCode.telegramDeepLink
        : linkCode.whatsappDeepLink
      : null;

    return (
      <div className="space-y-3 rounded-[var(--radius-control)] border border-line bg-canvas p-3.5 text-start">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
            <Icon
              name={isTelegram ? "send" : "message-circle"}
              className={isTelegram ? "size-4 text-accent" : "size-4 text-approved"}
            />
            <span>{title}</span>
          </span>
          <Badge tone={info.linked ? "approved" : "neutral"}>
            {info.linked
              ? t("connections.linkedLabel")
              : t("connections.notLinkedLabel")}
          </Badge>
        </div>

        {info.linked ? (
          isTelegram && status.telegram.username ? (
            <p className="font-mono text-[11px] text-ink-muted">
              {status.telegram.username}
            </p>
          ) : !isTelegram && status.whatsapp.phone ? (
            <p className="font-mono text-[11px] text-ink-muted" dir="ltr">
              {status.whatsapp.phone}
            </p>
          ) : null
        ) : !isAvailable ? (
          <p className="text-[11px] text-ink-muted">
            {t("connections.messagingUnavailable")}
          </p>
        ) : null}

        <div className="flex flex-wrap gap-2">
          {!info.linked && isAvailable ? (
            deepLink ? (
              <Button variant="primary" size="sm" asChild>
                <a href={deepLink} target="_blank" rel="noreferrer">
                  <span>
                    {isTelegram
                      ? t("connections.openTelegram")
                      : t("connections.openWhatsapp")}
                  </span>
                  <Icon name="external-link" className="size-3" />
                </a>
              </Button>
            ) : (
              <Button
                variant="primary"
                size="sm"
                disabled={anyPending}
                onClick={() => codeMutation.mutate()}
              >
                {codeMutation.isPending ? (
                  <Icon
                    name="loader-2"
                    className="size-3.5 motion-safe:animate-spin"
                  />
                ) : (
                  <Icon name="key-round" className="size-3.5" />
                )}
                <span>{t("connections.connectChannel", { channel: title })}</span>
              </Button>
            )
          ) : null}

          {isDemo ? (
            <Button
              variant="secondary"
              size="sm"
              disabled={anyPending}
              onClick={() => simulateMutation.mutate(channel)}
            >
              {simulateMutation.isPending &&
              simulateMutation.variables === channel ? (
                <Icon
                  name="loader-2"
                  className="size-3.5 motion-safe:animate-spin"
                />
              ) : null}
              <span>{t("connections.demoSampleButton")}</span>
            </Button>
          ) : null}

          {info.linked ? (
            confirmDisconnect === channel ? (
              <div className="flex items-center gap-1.5">
                <Button
                  variant="danger"
                  size="sm"
                  disabled={anyPending}
                  onClick={() => disconnectMutation.mutate(channel)}
                >
                  {t("connections.confirmDisconnect")}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmDisconnect(null)}
                >
                  {t("connections.cancel")}
                </Button>
              </div>
            ) : (
              <Button
                variant="danger"
                size="sm"
                disabled={anyPending}
                onClick={() => setConfirmDisconnect(channel)}
              >
                <Icon name="trash-2" className="size-3" />
                <span>{t("connections.disconnect")}</span>
              </Button>
            )
          ) : null}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4 text-xs">
      <p className="text-ink-muted leading-relaxed text-start">
        {t("connections.messagingSubtitle")}
      </p>

      {/* Inbound Email Forwarding Card */}
      <div className="space-y-3 rounded-[var(--radius-control)] border border-line bg-canvas p-3.5 text-start">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
            <Icon name="mail" className="size-4 text-accent" />
            <span>{t("connections.emailForwardTitle")}</span>
          </span>
          <Badge tone="approved">{t("connections.emailFreeBadge")}</Badge>
        </div>
        <p className="text-ink-muted leading-relaxed">
          {t("connections.emailForwardSubtitle")}
        </p>
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-line bg-surface px-3 py-2">
          <BidiText mono className="break-all text-xs font-medium text-ink">
            {status.email.address}
          </BidiText>
          <CopyButton
            value={status.email.address}
            label={t("connections.copyAddress")}
            copiedLabel={t("connections.emailCopied")}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" size="sm" onClick={handleDownloadVcf}>
            <Icon name="download" className="size-3.5" />
            <span>{t("connections.saveVcf")}</span>
          </Button>
          {isDemo ? (
            <Button
              variant="secondary"
              size="sm"
              disabled={anyPending}
              onClick={() => simulateMutation.mutate("email")}
            >
              {simulateMutation.isPending &&
              simulateMutation.variables === "email" ? (
                <Icon
                  name="loader-2"
                  className="size-3.5 motion-safe:animate-spin"
                />
              ) : null}
              <span>{t("connections.sampleEmailButton")}</span>
            </Button>
          ) : null}
          {confirmRotateEmail ? (
            <div className="flex items-center gap-1.5">
              <Button
                variant="danger"
                size="sm"
                disabled={anyPending}
                onClick={() => rotateEmailMutation.mutate()}
              >
                {t("connections.confirmRotateAddress")}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setConfirmRotateEmail(false)}
              >
                {t("connections.cancel")}
              </Button>
            </div>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              disabled={anyPending}
              onClick={() => setConfirmRotateEmail(true)}
            >
              <Icon name="refresh-cw" className="size-3.5" />
              <span>{t("connections.rotateAddress")}</span>
            </Button>
          )}
        </div>
      </div>

      <div
        className={
          status.whatsapp.configured || status.whatsapp.linked
            ? "grid grid-cols-1 gap-3 sm:grid-cols-2"
            : "grid grid-cols-1 gap-3"
        }
      >
        {linkCode ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-accent/40 bg-accent/10 px-3 py-2">
          <div className="flex flex-wrap items-center gap-2">
            <BidiText mono className="break-all text-xs font-semibold text-accent">
              {linkCode.code}
            </BidiText>
            <span className="text-[11px] text-ink-muted">
              ({t("connections.linkCodeExpires")})
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <CopyButton
              value={linkCode.code}
              label={t("connections.copyCode")}
              copiedLabel={t("connections.codeCopied")}
            />
            <Button
              variant="ghost"
              size="sm"
              disabled={anyPending}
              onClick={() => codeMutation.mutate()}
            >
              <Icon name="refresh-cw" className="size-3.5" />
              <span>{t("connections.generateCode")}</span>
            </Button>
          </div>
        </div>
      ) : null}

      {renderChannelCard("telegram")}
        {status.whatsapp.configured || status.whatsapp.linked
          ? renderChannelCard("whatsapp")
          : null}
      </div>
    </div>
  );
}

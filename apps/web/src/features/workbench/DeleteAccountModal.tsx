"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button, Dialog, Icon, TextInput } from "@ledgertray/ui";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { getSiteHref } from "@/config/brand";
import type { AppLocale } from "@/i18n/routing";
import { deleteWorkspaceAccount, type AuthContext } from "./api";
import { getUserErrorMessage } from "./error-messages";

export interface DeleteAccountModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  authCtx: AuthContext;
  locale: AppLocale;
  hasActiveSubscription: boolean;
  onOpenBilling: () => void;
}

export function DeleteAccountModal({
  open,
  onOpenChange,
  authCtx,
  locale,
  hasActiveSubscription,
  onOpenBilling,
}: DeleteAccountModalProps) {
  const t = useTranslations();
  const queryClient = useQueryClient();
  const [confirmText, setConfirmText] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setConfirmText("");
      setError(null);
    }
  }, [open]);

  const deleteMutation = useMutation({
    mutationFn: () => deleteWorkspaceAccount(authCtx),
    onMutate: () => setError(null),
    onSuccess: () => {
      queryClient.clear();
      window.location.href = getSiteHref(locale);
    },
    onError: (err) => {
      setError(getUserErrorMessage(err, t, "deleteAccount.errorToast"));
    },
  });

  const confirmed = confirmText.trim() === "DELETE";

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("deleteAccount.title")}
      description={t("deleteAccount.description")}
      closeLabel={t("connections.close")}
      className="max-w-lg"
    >
      <div className="space-y-4 text-xs">
        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[var(--radius-control)] border border-rejected/40 bg-rejected-bg px-3 py-2 text-rejected text-start"
          >
            <Icon name="alert-triangle" className="mt-0.5 size-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        <div className="space-y-2 rounded-[var(--radius-control)] border border-rejected/35 bg-rejected-bg p-3.5 text-start">
          <p className="font-medium text-rejected">{t("deleteAccount.whatDeleted")}</p>
          <p className="leading-relaxed text-ink">{t("deleteAccount.driveSafeNote")}</p>
        </div>

        {hasActiveSubscription ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-review/35 bg-review-bg px-3 py-2.5 text-start">
            <span className="text-review">{t("deleteAccount.activeSubWarning")}</span>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                onOpenChange(false);
                onOpenBilling();
              }}
            >
              <span>{t("deleteAccount.openBilling")}</span>
            </Button>
          </div>
        ) : null}

        <TextInput
          type="text"
          dir="ltr"
          autoComplete="off"
          label={t("deleteAccount.confirmLabel")}
          value={confirmText}
          onChange={(e) => setConfirmText(e.target.value)}
          placeholder={t("deleteAccount.confirmPlaceholder")}
          className="font-mono text-xs border-line-strong bg-surface focus-visible:border-rejected focus-visible:ring-rejected/25"
        />

        <div className="flex items-center justify-end gap-2 pt-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={deleteMutation.isPending}
            onClick={() => onOpenChange(false)}
          >
            {t("connections.cancel")}
          </Button>
          <Button
            type="button"
            variant="danger"
            size="sm"
            disabled={!confirmed || deleteMutation.isPending}
            onClick={() => deleteMutation.mutate()}
          >
            {deleteMutation.isPending ? (
              <Icon name="loader-2" className="size-3.5 motion-safe:animate-spin" />
            ) : (
              <Icon name="trash-2" className="size-3.5" />
            )}
            <span>{t("deleteAccount.submit")}</span>
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

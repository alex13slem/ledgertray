"use client";

import { useMutation } from "@tanstack/react-query";
import type { FeedbackCategory } from "@ledgertray/shared";
import { Button, Dialog, Icon, SegmentGroup, TextArea, TextInput } from "@ledgertray/ui";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import type { AppLocale } from "@/i18n/routing";
import { submitFeedback, type AuthContext } from "./api";
import { getUserErrorMessage } from "./error-messages";

export type { FeedbackCategory };

export interface FeedbackModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  authCtx: AuthContext;
  locale: AppLocale;
  userEmail?: string;
  onFeedback: (msg: string) => void;
}

export function FeedbackModal({
  open,
  onOpenChange,
  authCtx,
  locale,
  userEmail,
  onFeedback,
}: FeedbackModalProps) {
  const t = useTranslations();
  const [category, setCategory] = useState<FeedbackCategory>("bug");
  const [message, setMessage] = useState("");
  const [replyEmail, setReplyEmail] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setError(null);
    }
  }, [open]);

  const sendMutation = useMutation({
    mutationFn: () =>
      submitFeedback(authCtx, {
        category,
        message: message.trim(),
        ...(replyEmail.trim() ? { replyEmail: replyEmail.trim() } : {}),
        locale,
        pageUrl:
          typeof window !== "undefined"
            ? `${window.location.pathname}${window.location.search}`.slice(0, 280)
            : undefined,
      }),
    onMutate: () => setError(null),
    onSuccess: () => {
      setMessage("");
      setReplyEmail("");
      setCategory("bug");
      onOpenChange(false);
      onFeedback(t("feedback.sentToast"));
    },
    onError: (err) => {
      setError(getUserErrorMessage(err, t, "feedback.errorToast"));
    },
  });

  const canSubmit = message.trim().length >= 5 && !sendMutation.isPending;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("feedback.title")}
      description={t("feedback.description")}
      closeLabel={t("connections.close")}
      className="max-w-lg"
    >
      <form
        className="space-y-4 text-xs"
        onSubmit={(e) => {
          e.preventDefault();
          if (canSubmit) sendMutation.mutate();
        }}
      >
        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[var(--radius-control)] border border-rejected/40 bg-rejected-bg px-3 py-2 text-rejected text-start"
          >
            <Icon name="alert-triangle" className="mt-0.5 size-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        <div className="space-y-1.5 text-start">
          <p className="font-medium text-ink">{t("feedback.categoryLabel")}</p>
          <SegmentGroup
            value={category}
            onValueChange={(next) => setCategory(next as FeedbackCategory)}
            ariaLabel={t("feedback.categoryLabel")}
            size="sm"
            options={[
              { value: "bug", label: t("feedback.categoryBug") },
              { value: "feature", label: t("feedback.categoryFeature") },
              { value: "question", label: t("feedback.categoryQuestion") },
            ]}
          />
        </div>

        <TextArea
          required
          minLength={5}
          maxLength={3000}
          rows={4}
          label={t("feedback.messageLabel")}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder={t("feedback.messagePlaceholder")}
        />

        {authCtx.mode === "demo" || !userEmail ? (
          <TextInput
            type="email"
            dir="ltr"
            label={t("feedback.emailLabel")}
            value={replyEmail}
            onChange={(e) => setReplyEmail(e.target.value)}
            placeholder={t("feedback.emailPlaceholder")}
          />
        ) : null}

        <p className="text-[11px] leading-relaxed text-ink-muted text-start">
          {t("feedback.contextNote")}
        </p>

        <div className="flex items-center justify-end gap-2 pt-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onOpenChange(false)}
          >
            {t("connections.cancel")}
          </Button>
          <Button type="submit" variant="primary" size="sm" disabled={!canSubmit}>
            {sendMutation.isPending ? (
              <Icon name="loader-2" className="size-3.5 motion-safe:animate-spin" />
            ) : (
              <Icon name="send" className="size-3.5" />
            )}
            <span>{t("feedback.submit")}</span>
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

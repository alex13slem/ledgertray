"use client";

import { useMutation } from "@tanstack/react-query";
import type { FeedbackCategory } from "@ledgertray/shared";
import { Button, Dialog, Icon, SegmentGroup, TextArea, TextInput } from "@ledgertray/ui";
import { useTranslations } from "next-intl";
import { type FormEvent, useEffect, useState } from "react";
import { submitPublicContact } from "@/features/workbench/api";
import { getUserErrorMessage } from "@/features/workbench/error-messages";
import type { AppLocale } from "@/i18n/routing";
import { useTurnstile } from "./useTurnstile";

export interface PublicContactModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  locale: AppLocale;
}

export function PublicContactModal({
  open,
  onOpenChange,
  locale,
}: PublicContactModalProps) {
  const t = useTranslations();
  const [category, setCategory] = useState<FeedbackCategory>("question");
  const [replyEmail, setReplyEmail] = useState("");
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const turnstile = useTurnstile({ enabled: open, locale, action: "contact" });

  useEffect(() => {
    if (!open) {
      setVerifying(false);
      setError(null);
      setSent(false);
    }
  }, [open]);

  const sendMutation = useMutation({
    mutationFn: (turnstileToken: string) =>
      submitPublicContact({
        category,
        replyEmail: replyEmail.trim(),
        message: message.trim(),
        locale,
        turnstileToken,
        ...(website ? { website } : {}),
        pageUrl:
          typeof window !== "undefined"
            ? `${window.location.pathname}${window.location.search}`.slice(0, 280)
            : undefined,
      }),
    onMutate: () => setError(null),
    onSuccess: () => {
      setSent(true);
      setMessage("");
      setReplyEmail("");
      setWebsite("");
      turnstile.reset();
    },
    onError: (err) => {
      setError(getUserErrorMessage(err, t, "contact.errorToast"));
      turnstile.reset();
    },
  });

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(replyEmail.trim());
  const canSubmit =
    turnstile.configured &&
    emailValid &&
    message.trim().length >= 5 &&
    !sendMutation.isPending &&
    !verifying;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setError(null);
    setVerifying(true);
    const token = await turnstile.ensureToken();
    setVerifying(false);
    if (!token) {
      setError(t("contact.captchaError"));
      return;
    }
    sendMutation.mutate(token);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      align="top"
      title={t("contact.title")}
      description={t("contact.description")}
      closeLabel={t("connections.close")}
      className="max-w-lg"
    >
      {sent ? (
        <div className="space-y-4 text-start">
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-[var(--radius-control)] border border-approved/35 bg-approved-bg p-3.5 text-xs text-approved"
          >
            <Icon name="check-circle-2" className="mt-0.5 size-4 shrink-0" />
            <div className="space-y-1">
              <p className="font-semibold">{t("contact.sentTitle")}</p>
              <p className="leading-relaxed text-ink-muted">{t("contact.sentBody")}</p>
            </div>
          </div>
          <div className="flex justify-end">
            <Button variant="primary" size="sm" onClick={() => onOpenChange(false)}>
              {t("connections.close")}
            </Button>
          </div>
        </div>
      ) : (
        <form
          className="space-y-4 text-xs"
          onSubmit={(e) => {
            void handleSubmit(e);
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

          <input
            type="text"
            name="website"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            tabIndex={-1}
            autoComplete="nope"
            aria-hidden="true"
            className="sr-only"
          />

          <div className="space-y-1.5 text-start">
            <p className="font-medium text-ink">{t("feedback.categoryLabel")}</p>
            <SegmentGroup
              value={category}
              onValueChange={(next) => setCategory(next as FeedbackCategory)}
              ariaLabel={t("feedback.categoryLabel")}
              size="sm"
              options={[
                { value: "question", label: t("feedback.categoryQuestion") },
                { value: "bug", label: t("feedback.categoryBug") },
                { value: "feature", label: t("feedback.categoryFeature") },
              ]}
            />
          </div>

          <TextInput
            type="email"
            required
            dir="ltr"
            autoComplete="email"
            label={t("contact.emailLabel")}
            placeholder="name@company.com"
            value={replyEmail}
            onChange={(e) => setReplyEmail(e.target.value)}
          />

          <TextArea
            required
            minLength={5}
            maxLength={3000}
            rows={4}
            label={t("feedback.messageLabel")}
            placeholder={t("contact.messagePlaceholder")}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />

          {turnstile.configured ? (
            <div
              ref={turnstile.containerRef}
              className={turnstile.needsInteraction ? "pt-1 text-start" : undefined}
            />
          ) : (
            <p className="rounded-[var(--radius-control)] border border-review/35 bg-review-bg px-3 py-2 text-[11px] text-review text-start">
              {t("contact.captchaMissing")}
            </p>
          )}
          {turnstile.failed && !error ? (
            <p role="alert" className="text-[11px] text-rejected text-start">
              {t("contact.captchaError")}
            </p>
          ) : null}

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
              {sendMutation.isPending || verifying ? (
                <Icon name="loader-2" className="size-3.5 motion-safe:animate-spin" />
              ) : (
                <Icon name="send" className="size-3.5" />
              )}
              <span>{t("contact.submit")}</span>
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

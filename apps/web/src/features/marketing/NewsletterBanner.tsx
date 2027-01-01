"use client";

import { useMutation } from "@tanstack/react-query";
import { Button, Icon, TextInput } from "@ledgertray/ui";
import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { subscribeNewsletter } from "@/features/workbench/api";
import { getUserErrorMessage } from "@/features/workbench/error-messages";
import type { AppLocale } from "@/i18n/routing";
import { useTurnstile } from "./useTurnstile";

export function NewsletterBanner({ locale }: { locale: AppLocale }) {
  const t = useTranslations();
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [captchaActivated, setCaptchaActivated] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const turnstile = useTurnstile({
    enabled: captchaActivated && !done,
    locale,
    action: "newsletter",
  });

  const mutation = useMutation({
    mutationFn: (turnstileToken: string) =>
      subscribeNewsletter(email.trim(), locale, turnstileToken, website),
    onMutate: () => setError(null),
    onSuccess: () => {
      setDone(true);
      setEmail("");
      setWebsite("");
      turnstile.reset();
    },
    onError: (err) => {
      setError(getUserErrorMessage(err, t, "newsletter.errorGeneric"));
      turnstile.reset();
    },
  });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes("@")) {
      setError(t("newsletter.errorInvalidEmail"));
      return;
    }
    if (!turnstile.configured) {
      setError(t("contact.captchaMissing"));
      return;
    }
    setError(null);
    setCaptchaActivated(true);
    setVerifying(true);
    const token = await turnstile.ensureToken();
    setVerifying(false);
    if (!token) {
      setError(t("contact.captchaError"));
      return;
    }
    mutation.mutate(token);
  };

  const busy = mutation.isPending || verifying;

  return (
    <section className="border-t border-line bg-canvas">
      <div className="mx-auto flex max-w-6xl flex-col gap-5 px-4 py-10 sm:flex-row sm:items-end sm:justify-between sm:px-6">
        <div className="max-w-lg text-start">
          <h2 className="text-base font-semibold tracking-tight text-ink">
            {t("newsletter.title")}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-ink-muted">
            {t("newsletter.subtitle")}
          </p>
        </div>

        {done ? (
          <div
            role="status"
            className="flex items-center gap-2 rounded-[var(--radius-control)] border border-approved/30 bg-approved-bg px-3.5 py-2.5 text-xs font-medium text-approved"
          >
            <Icon name="check-circle-2" className="size-4 shrink-0" />
            <span>{t("newsletter.checkInbox")}</span>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              void handleSubmit(e);
            }}
            className="w-full max-w-md space-y-1.5"
            noValidate
          >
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
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="flex-1">
                <TextInput
                  type="email"
                  name="newsletter-email"
                  dir="ltr"
                  autoComplete="email"
                  label={t("newsletter.emailLabel")}
                  placeholder="name@studio.com"
                  value={email}
                  onFocus={() => setCaptchaActivated(true)}
                  onChange={(e) => {
                    setCaptchaActivated(true);
                    setEmail(e.target.value);
                  }}
                  disabled={busy}
                />
              </div>
              <Button
                type="submit"
                variant="secondary"
                size="md"
                disabled={busy}
                className="shrink-0"
              >
                {busy ? (
                  <Icon name="loader-2" className="size-3.5 motion-safe:animate-spin" />
                ) : null}
                <span>{t("newsletter.submit")}</span>
              </Button>
            </div>
            {turnstile.configured ? (
              <div
                ref={turnstile.containerRef}
                className={turnstile.needsInteraction ? "pt-1 text-start" : undefined}
              />
            ) : null}
            {error ? (
              <p role="alert" className="text-[11px] text-rejected text-start">
                {error}
              </p>
            ) : turnstile.failed ? (
              <p role="alert" className="text-[11px] text-rejected text-start">
                {t("contact.captchaError")}
              </p>
            ) : (
              <p className="text-[11px] text-ink-muted text-start">
                {t("newsletter.consentNote")}
              </p>
            )}
          </form>
        )}
      </div>
    </section>
  );
}

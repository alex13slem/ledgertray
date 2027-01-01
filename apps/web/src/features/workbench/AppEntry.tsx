"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Icon, Panel } from "@ledgertray/ui";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { BrandMark } from "@/components/BrandMark";
import { getLocalAppPath, getSiteHref } from "@/config/brand";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { startGoogleSignIn } from "./api";
import { isSafeHttpsUrl } from "./demo-data";
import { getUserErrorMessage } from "./error-messages";
import { InvoiceWorkbench } from "./InvoiceWorkbench";
import { workbenchQueries } from "./queries";
import { WorkbenchShellSkeleton } from "./WorkbenchSkeletons";

export function AppEntry({ locale }: { locale: AppLocale }) {
  const t = useTranslations();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [billingIntent, setBillingIntent] = useState(false);
  const wasAuthenticatedRef = useRef(false);

  const sessionQuery = useQuery(workbenchQueries.session());

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    let dirty = false;
    if (params.get("intent") === "billing") {
      setBillingIntent(true);
    }
    if (params.get("shared") === "auth") {
      setNotice(t("auth.sharedSignInNotice"));
      params.delete("shared");
      dirty = true;
    }
    if (params.get("google") === "error") {
      setError(t("queue.googleErrorToast"));
      params.delete("google");
      params.delete("reason");
      dirty = true;
    }
    if (dirty) {
      const next = params.toString();
      window.history.replaceState({}, "", `${window.location.pathname}${next ? `?${next}` : ""}`);
    }
  }, [t]);

  const signInMutation = useMutation({
    mutationFn: () =>
      startGoogleSignIn(
        locale,
        billingIntent ? `${getLocalAppPath(locale)}?intent=billing` : undefined,
      ),
    onMutate: () => setError(null),
    onSuccess: ({ url }) => {
      if ((url.startsWith("/") && !url.startsWith("//")) || isSafeHttpsUrl(url)) {
        window.location.href = url;
      } else {
        setError(t("auth.signInError"));
      }
    },
    onError: (err) => {
      setError(getUserErrorMessage(err, t, "auth.signInError"));
    },
  });

  const handleSignIn = () => {
    signInMutation.mutate();
  };

  const session = sessionQuery.data ?? null;
  const loading = sessionQuery.isPending;
  const signingIn = signInMutation.isPending;

  useEffect(() => {
    if (session?.authenticated) {
      wasAuthenticatedRef.current = true;
    } else if (!loading && wasAuthenticatedRef.current) {
      wasAuthenticatedRef.current = false;
      queryClient.removeQueries({
        predicate: (query) => query.queryKey[0] !== "session",
      });
    }
  }, [loading, session?.authenticated, queryClient]);

  if (loading) {
    return <WorkbenchShellSkeleton label={t("queue.loading")} />;
  }

  if (session?.authenticated) {
    return (
      <InvoiceWorkbench
        locale={locale}
        mode="live"
        initialUser={session.user}
        initialSettings={session.settings}
      />
    );
  }

  return (
    <main className="flex min-h-svh flex-col items-center justify-center bg-canvas px-4 py-10">
      <Panel
        className="w-full max-w-md bg-paper p-6 sm:p-8 text-start space-y-5"
        style={{ boxShadow: "var(--shadow-paper)" }}
      >
        <a href={getSiteHref(locale)} className="inline-flex items-center gap-2.5 text-ink">
          <BrandMark size={30} />
          <span translate="no" className="text-base font-semibold tracking-tight">
            {t("brand.name")}
          </span>
        </a>

        <div className="space-y-2">
          <h1 className="text-xl font-semibold tracking-tight text-ink">
            {t("auth.gateTitle")}
          </h1>
          <p className="text-sm leading-relaxed text-ink-muted">
            {t("auth.gateSubtitle")}
          </p>
        </div>

        <p className="rounded-[var(--radius-control)] border border-line bg-canvas p-3 text-xs leading-relaxed text-ink-muted">
          {t("auth.googlePrivacy")}
        </p>

        {sessionQuery.isError ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-rejected/40 bg-rejected-bg px-3 py-2 text-xs text-rejected"
          >
            <span>{getUserErrorMessage(sessionQuery.error, t, "errors.serviceUnavailable")}</span>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void sessionQuery.refetch()}
            >
              {t("errors.retry")}
            </Button>
          </div>
        ) : !session?.googleOAuthConfigured ? (
          <p className="rounded-[var(--radius-control)] border border-review/35 bg-review-bg px-3 py-2 text-xs leading-relaxed text-review">
            {t("auth.oauthNotConfigured")}
          </p>
        ) : null}

        {notice ? (
          <p role="status" className="rounded-[var(--radius-control)] border border-accent/35 bg-accent/10 px-3 py-2 text-xs text-ink">
            {notice}
          </p>
        ) : null}

        {error ? (
          <p role="alert" className="rounded-[var(--radius-control)] border border-rejected/40 bg-rejected-bg px-3 py-2 text-xs text-rejected">
            {error}
          </p>
        ) : null}

        <div className="space-y-2.5">
          <Button
            variant="primary"
            size="md"
            disabled={
              signingIn ||
              sessionQuery.isError ||
              !session?.googleOAuthConfigured
            }
            onClick={handleSignIn}
            className="w-full h-10"
          >
            {signingIn ? (
              <Icon name="loader-2" className="size-4 motion-safe:animate-spin" />
            ) : (
              <Icon name="shield-check" className="size-4" />
            )}
            <span>{t("nav.signIn")}</span>
          </Button>

          <Button variant="secondary" size="md" asChild className="w-full h-10">
            <Link href="/demo">{t("auth.tryDemo")}</Link>
          </Button>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 border-t border-line pt-4 text-[11px] text-ink-muted">
          <Link href="/privacy" className="hover:text-ink hover:underline">
            {t("nav.privacy")}
          </Link>
          <Link href="/terms" className="hover:text-ink hover:underline">
            {t("nav.terms")}
          </Link>
          <Link href="/refunds" className="hover:text-ink hover:underline">
            {t("nav.refunds")}
          </Link>
        </div>
      </Panel>
    </main>
  );
}

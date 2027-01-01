"use client";

import { useMutation } from "@tanstack/react-query";
import { Button, Icon, Panel } from "@ledgertray/ui";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { BrandMark } from "@/components/BrandMark";
import {
  confirmNewsletterToken,
  unsubscribeEmailToken,
} from "@/features/workbench/api";
import { Link } from "@/i18n/navigation";

export function EmailActionView({
  mode,
  token,
}: {
  mode: "confirm" | "unsubscribe";
  token: string;
}) {
  const t = useTranslations("newsletter");
  const startedRef = useRef(false);
  const [status, setStatus] = useState<"idle" | "pending" | "ok" | "error">(
    token ? "pending" : "error",
  );

  const mutation = useMutation({
    mutationFn: (rawToken: string) =>
      mode === "confirm"
        ? confirmNewsletterToken(rawToken)
        : unsubscribeEmailToken(rawToken),
    onSuccess: () => setStatus("ok"),
    onError: () => setStatus("error"),
  });

  useEffect(() => {
    if (!token || startedRef.current) return;
    startedRef.current = true;
    mutation.mutate(token);
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  const title =
    status === "ok"
      ? mode === "confirm"
        ? t("confirmSuccessTitle")
        : t("unsubscribeSuccessTitle")
      : status === "pending"
        ? mode === "confirm"
          ? t("confirmPendingTitle")
          : t("unsubscribePendingTitle")
        : t("invalidTokenTitle");

  const body =
    status === "ok"
      ? mode === "confirm"
        ? t("confirmSuccessBody")
        : t("unsubscribeSuccessBody")
      : status === "pending"
        ? t("processingBody")
        : t("invalidTokenBody");

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-12">
      <Panel className="w-full max-w-md space-y-4 p-6 text-start">
        <BrandMark />
        <div className="flex min-h-[56px] items-start gap-3">
          <div className="mt-0.5 shrink-0">
            {status === "ok" ? (
              <Icon name="check-circle-2" className="size-5 text-approved" />
            ) : status === "pending" ? (
              <Icon name="loader-2" className="size-5 animate-spin text-accent" />
            ) : (
              <Icon name="alert-triangle" className="size-5 text-rejected" />
            )}
          </div>
          <div className="space-y-1.5">
            <h1 className="text-base font-semibold text-ink">{title}</h1>
            <p className="text-xs leading-relaxed text-ink-muted">{body}</p>
          </div>
        </div>
        <div className="pt-2">
          <Button variant="secondary" size="sm" asChild>
            <Link href="/">{t("backHome")}</Link>
          </Button>
        </div>
      </Panel>
    </div>
  );
}

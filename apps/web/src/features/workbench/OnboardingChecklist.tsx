"use client";

import { Button, Icon, Panel, cn } from "@ledgertray/ui";
import { useTranslations } from "next-intl";
import { isSafeHttpsUrl } from "./demo-data";

export interface OnboardingChecklistProps {
  aiConnected: boolean;
  hasReceipts: boolean;
  hasApproved: boolean;
  spreadsheetUrl?: string;
  onOpenAi: () => void;
  onOpenUpload: () => void;
  onOpenMessaging: () => void;
}

export function OnboardingChecklist({
  aiConnected,
  hasReceipts,
  hasApproved,
  spreadsheetUrl,
  onOpenAi,
  onOpenUpload,
  onOpenMessaging,
}: OnboardingChecklistProps) {
  const t = useTranslations();

  const currentStep = !aiConnected ? 1 : !hasReceipts ? 2 : 3;

  const steps = [
    {
      index: 1,
      done: aiConnected,
      title: t("onboarding.step1Title"),
      description: t("onboarding.step1Desc"),
      actions: !aiConnected ? (
        <Button
          variant={currentStep === 1 ? "primary" : "secondary"}
          size="sm"
          onClick={onOpenAi}
        >
          <Icon name="sparkles" className="size-3.5" />
          <span>{t("onboarding.step1Action")}</span>
        </Button>
      ) : null,
    },
    {
      index: 2,
      done: hasReceipts,
      title: t("onboarding.step2Title"),
      description: t("onboarding.step2Desc"),
      actions: !hasReceipts ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={currentStep === 2 ? "primary" : "secondary"}
            size="sm"
            onClick={onOpenUpload}
          >
            <Icon name="upload" className="size-3.5" />
            <span>{t("onboarding.step2Action")}</span>
          </Button>
          <Button variant="secondary" size="sm" onClick={onOpenMessaging}>
            <Icon name="mail" className="size-3.5" />
            <span>{t("onboarding.step2ForwardAction")}</span>
          </Button>
        </div>
      ) : null,
    },
    {
      index: 3,
      done: hasApproved,
      title: t("onboarding.step3Title"),
      description: t("onboarding.step3Desc"),
      actions: isSafeHttpsUrl(spreadsheetUrl) ? (
        <Button variant="secondary" size="sm" asChild>
          <a href={spreadsheetUrl} target="_blank" rel="noreferrer">
            <Icon name="external-link" className="size-3.5" />
            <span>{t("onboarding.step3OpenSheet")}</span>
          </a>
        </Button>
      ) : null,
    },
  ];

  const completedCount = steps.filter((s) => s.done).length;

  return (
    <Panel className="bg-paper p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-4">
        <div className="space-y-1 text-start">
          <h2 className="text-base font-semibold tracking-tight text-ink">
            {t("onboarding.title")}
          </h2>
          <p className="max-w-lg text-xs leading-relaxed text-ink-muted">
            {t("onboarding.subtitle")}
          </p>
        </div>
        <span className="font-mono text-xs text-ink-muted tabular-nums">
          {t("onboarding.progress", { done: completedCount, total: steps.length })}
        </span>
      </div>

      <ol className="divide-y divide-line">
        {steps.map((step) => (
          <li
            key={step.index}
            className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between"
          >
            <div className="flex min-w-0 items-start gap-3">
              <span
                aria-hidden="true"
                className={cn(
                  "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-[4px] border text-xs font-semibold tabular-nums",
                  step.done
                    ? "border-approved/40 bg-approved-bg text-approved"
                    : "border-line-strong bg-canvas text-ink-muted",
                )}
              >
                {step.done ? <Icon name="check" className="size-3.5" /> : step.index}
              </span>
              <div className="min-w-0 space-y-1 text-start">
                <p
                  className={cn(
                    "text-sm font-medium",
                    step.done ? "text-ink-muted line-through" : "text-ink",
                  )}
                >
                  {step.title}
                </p>
                <p className="max-w-md text-xs leading-relaxed text-ink-muted">
                  {step.description}
                </p>
              </div>
            </div>

            {step.actions ? (
              <div className="shrink-0 ps-9 sm:ps-0">{step.actions}</div>
            ) : step.done ? (
              <span className="shrink-0 ps-9 text-xs font-medium text-approved sm:ps-0">
                {t("onboarding.completed")}
              </span>
            ) : null}
          </li>
        ))}
      </ol>
    </Panel>
  );
}

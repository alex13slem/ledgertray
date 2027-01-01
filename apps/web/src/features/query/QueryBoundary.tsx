"use client";

import { Button, Icon } from "@ledgertray/ui";
import { QueryErrorResetBoundary } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import {
  Component,
  Suspense,
  type ErrorInfo,
  type ReactNode,
} from "react";
import { getUserErrorMessage } from "../workbench/error-messages";

function QueryPanelFallback({ loadingKey = "queue.loading" }: { loadingKey?: string }) {
  const t = useTranslations();
  return (
    <div className="flex items-center justify-center gap-2 py-8 text-xs text-ink-muted">
      <Icon name="loader-2" className="size-4 motion-safe:animate-spin" />
      <span>{t(loadingKey)}</span>
    </div>
  );
}

interface ErrorAlertProps {
  error: Error;
  fallbackErrorKey: string;
  onRetry: () => void;
}

function QueryErrorAlert({
  error,
  fallbackErrorKey,
  onRetry,
}: ErrorAlertProps) {
  const t = useTranslations();
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-control)] border border-rejected/40 bg-rejected-bg px-3.5 py-3 text-xs text-rejected text-start"
    >
      <div className="flex min-w-0 items-start gap-2">
        <Icon name="alert-triangle" className="mt-0.5 size-4 shrink-0" />
        <span>{getUserErrorMessage(error, t, fallbackErrorKey)}</span>
      </div>
      <Button variant="secondary" size="sm" onClick={onRetry}>
        {t("errors.retry")}
      </Button>
    </div>
  );
}

interface InternalErrorBoundaryProps {
  resetKey?: unknown;
  fallbackErrorKey: string;
  onReset: () => void;
  children: ReactNode;
}

interface InternalErrorBoundaryState {
  error: Error | null;
}

class InternalErrorBoundary extends Component<
  InternalErrorBoundaryProps,
  InternalErrorBoundaryState
> {
  state: InternalErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): InternalErrorBoundaryState {
    return { error };
  }

  componentDidUpdate(prevProps: InternalErrorBoundaryProps) {
    if (this.state.error && !Object.is(prevProps.resetKey, this.props.resetKey)) {
      this.setState({ error: null });
    }
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Error is already mapped to a localized safe message by QueryErrorAlert.
  }

  private handleReset = () => {
    this.props.onReset();
    this.setState({ error: null });
  };

  render() {
    if (this.state.error) {
      return (
        <QueryErrorAlert
          error={this.state.error}
          fallbackErrorKey={this.props.fallbackErrorKey}
          onRetry={this.handleReset}
        />
      );
    }
    return this.props.children;
  }
}

export interface QueryBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode;
  loadingKey?: string;
  fallbackErrorKey?: string;
  resetKey?: unknown;
}

export function QueryBoundary({
  children,
  fallback,
  loadingKey = "queue.loading",
  fallbackErrorKey = "queue.loadError",
  resetKey,
}: QueryBoundaryProps) {
  return (
    <QueryErrorResetBoundary>
      {({ reset }) => (
        <InternalErrorBoundary
          resetKey={resetKey}
          fallbackErrorKey={fallbackErrorKey}
          onReset={reset}
        >
          <Suspense fallback={fallback ?? <QueryPanelFallback loadingKey={loadingKey} />}>
            {children}
          </Suspense>
        </InternalErrorBoundary>
      )}
    </QueryErrorResetBoundary>
  );
}

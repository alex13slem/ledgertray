import { Button, Icon, Panel } from "@ledgertray/ui";
import { BrandMark } from "./BrandMark";

export interface ErrorStatePageProps {
  statusCode: "404" | "500";
  title: string;
  description: string;
  homeLabel: string;
  homeHref: string;
  secondaryLabel?: string;
  secondaryHref?: string;
  retryLabel?: string;
  onRetry?: () => void;
}

export function ErrorStatePage({
  statusCode,
  title,
  description,
  homeLabel,
  homeHref,
  secondaryLabel,
  secondaryHref,
  retryLabel,
  onRetry,
}: ErrorStatePageProps) {
  const isNotFound = statusCode === "404";

  return (
    <main className="flex min-h-svh items-center justify-center bg-canvas px-4 py-12 text-ink">
      <Panel
        className="w-full max-w-md bg-paper p-7 sm:p-9 text-center space-y-5"
        style={{ boxShadow: "var(--shadow-paper)" }}
      >
        <div className="flex items-center justify-center gap-2.5">
          <BrandMark size={30} />
          <span translate="no" className="text-base font-semibold tracking-tight text-ink">
            LedgerTray
          </span>
        </div>

        <div className="space-y-2.5">
          <span
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-line bg-canvas px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-ink-muted"
            dir="ltr"
          >
            <Icon
              name={isNotFound ? "search" : "alert-triangle"}
              className={isNotFound ? "size-3.5 text-accent" : "size-3.5 text-rejected"}
            />
            <span>{statusCode}</span>
          </span>

          <h1 className="text-balance text-xl font-semibold tracking-tight text-ink">
            {title}
          </h1>
          <p className="mx-auto max-w-sm text-sm leading-relaxed text-ink-muted">
            {description}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          {onRetry && retryLabel ? (
            <Button variant="primary" size="md" onClick={onRetry}>
              <Icon name="refresh-cw" className="size-4" />
              <span>{retryLabel}</span>
            </Button>
          ) : null}

          <a
            href={homeHref}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-[var(--radius-control)] border border-line-strong bg-surface px-4 text-sm font-medium text-ink transition-colors hover:bg-subtle"
          >
            <span>{homeLabel}</span>
          </a>

          {secondaryLabel && secondaryHref ? (
            <a
              href={secondaryHref}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-[var(--radius-control)] border border-transparent px-4 text-sm font-medium text-accent transition-colors hover:bg-subtle"
            >
              <span>{secondaryLabel}</span>
            </a>
          ) : null}
        </div>
      </Panel>
    </main>
  );
}

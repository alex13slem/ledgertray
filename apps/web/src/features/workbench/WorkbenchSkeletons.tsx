import { Panel, Skeleton } from "@ledgertray/ui";

export function ExportReportSkeleton() {
  return (
    <div aria-busy="true" className="min-h-[260px] space-y-3">
      {/* Summary header bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-line bg-canvas px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-4 w-36" />
        </div>
        <Skeleton className="h-3.5 w-20" />
      </div>

      {/* Currency summary table */}
      <div className="overflow-hidden rounded-[var(--radius-control)] border border-line">
        <div className="flex items-center justify-between gap-4 bg-canvas px-3 py-2">
          <Skeleton className="h-3.5 w-16" />
          <Skeleton className="h-3.5 w-10" />
          <Skeleton className="h-3.5 w-16" />
          <Skeleton className="h-3.5 w-12" />
          <Skeleton className="h-3.5 w-16" />
        </div>
        <div className="divide-y divide-line bg-surface">
          {[0, 1].map((row) => (
            <div key={row} className="flex items-center justify-between gap-4 px-3 py-2.5">
              <Skeleton className="h-3.5 w-10" />
              <Skeleton className="h-3.5 w-6" />
              <Skeleton className="h-3.5 w-16" />
              <Skeleton className="h-3.5 w-14" />
              <Skeleton className="h-3.5 w-18" />
            </div>
          ))}
        </div>
      </div>

      {/* VAT by rate table */}
      <div className="space-y-1.5">
        <Skeleton className="h-3.5 w-28" />
        <div className="overflow-hidden rounded-[var(--radius-control)] border border-line">
          <div className="flex items-center justify-between gap-3 bg-canvas px-3 py-1.5">
            <Skeleton className="h-3 w-14" />
            <Skeleton className="h-3 w-10" />
            <Skeleton className="h-3 w-10" />
            <Skeleton className="h-3 w-14" />
            <Skeleton className="h-3 w-12" />
            <Skeleton className="h-3 w-14" />
          </div>
          <div className="divide-y divide-line bg-surface">
            {[0, 1].map((row) => (
              <div key={row} className="flex items-center justify-between gap-3 px-3 py-2">
                <Skeleton className="h-3 w-10" />
                <Skeleton className="h-3 w-10" />
                <Skeleton className="h-3 w-6" />
                <Skeleton className="h-3 w-14" />
                <Skeleton className="h-3 w-12" />
                <Skeleton className="h-3 w-14" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Disclaimer */}
      <div className="space-y-1.5 border-t border-line pt-2.5">
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-3/4" />
      </div>
    </div>
  );
}

export function DocumentPreviewSkeleton({
  showActionSkeleton = true,
}: {
  showActionSkeleton?: boolean;
} = {}) {
  return (
    <div aria-busy="true" className="flex flex-col gap-2">
      <div className="flex h-7 items-center justify-between gap-2">
        <Skeleton className="h-7 w-36" />
        {showActionSkeleton ? <Skeleton className="h-5 w-24" /> : null}
      </div>
      <div className="rounded-[var(--radius-pane)] border border-line bg-subtle/45 p-3 sm:p-4">
        <div className="flex h-[420px] flex-col justify-between rounded-[var(--radius-control)] border border-line-strong/70 bg-paper p-5">
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-line pb-4">
              <div className="space-y-2">
                <Skeleton className="h-3 w-14" />
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-28" />
              </div>
              <div className="flex flex-col items-end space-y-2">
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-4 w-24" />
              </div>
            </div>
            <div className="space-y-3">
              {[0, 1, 2, 3].map((row) => (
                <div key={row} className="flex items-center justify-between gap-3">
                  <Skeleton className="h-3.5 flex-1 max-w-[60%]" />
                  <Skeleton className="h-3.5 w-8" />
                  <Skeleton className="h-3.5 w-16" />
                </div>
              ))}
            </div>
          </div>
          <div className="flex items-end justify-between gap-4 border-t border-line pt-4">
            <Skeleton className="h-4 w-28" />
            <div className="flex flex-col items-end space-y-1.5">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-6 w-24" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function InspectorFieldsSkeleton() {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 border-b border-line pb-2">
        <Skeleton className="h-5 w-16" />
        <Skeleton className="h-5 w-20" />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {[0, 1, 2, 3, 4, 5, 6, 7].map((idx) => (
          <div key={idx} className="space-y-1.5">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-9 w-full" />
          </div>
        ))}
      </div>
      <div className="space-y-2.5 rounded-[var(--radius-control)] border border-line bg-canvas p-3">
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="h-3.5 w-24" />
          <div className="flex items-center gap-1">
            <Skeleton className="h-5 w-9" />
            <Skeleton className="h-5 w-8" />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {[0, 1, 2].map((col) => (
            <div key={col} className="space-y-1.5">
              <Skeleton className="h-3 w-14" />
              <Skeleton className="h-9 w-full" />
            </div>
          ))}
        </div>
        <Skeleton className="h-3 w-4/5" />
      </div>
      <div className="space-y-1.5">
        <Skeleton className="h-3 w-16" />
        <Skeleton className="h-16 w-full" />
      </div>
    </div>
  );
}

export function InvoiceInspectorSkeleton() {
  return (
    <Panel aria-busy="true">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
        <div className="space-y-2">
          <Skeleton className="h-5 w-44" />
          <div className="flex items-center gap-2">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-5 w-16 rounded-full" />
          </div>
        </div>
        <Skeleton className="h-7 w-28" />
      </div>

      <div className="grid grid-cols-1 items-start gap-5 p-4 sm:p-5 xl:grid-cols-12">
        <div className="hidden xl:col-span-6 xl:block">
          <DocumentPreviewSkeleton />
        </div>
        <div className="xl:col-span-6">
          <InspectorFieldsSkeleton />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-b-[calc(var(--radius-pane)-1px)] border-t border-line bg-surface/95 px-4 py-3 sm:px-5">
        <Skeleton className="h-8 w-20" />
        <div className="flex items-center gap-2">
          <Skeleton className="h-9 w-20" />
          <Skeleton className="h-9 w-36" />
        </div>
      </div>
    </Panel>
  );
}

export function WorkbenchShellSkeleton({ label }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="flex min-h-svh flex-col bg-canvas pb-16 xl:pb-0"
    >
      {label ? <span className="sr-only">{label}</span> : null}
      <header className="sticky top-0 z-30 border-b border-line bg-surface/95">
        <div className="mx-auto flex h-[54px] max-w-[1480px] items-center justify-between gap-2 px-3 sm:px-5">
          <div className="flex items-center gap-2.5">
            <Skeleton className="size-7 rounded-[6px]" />
            <div className="space-y-1">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="hidden h-2.5 w-32 sm:block" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-24" />
            <Skeleton className="hidden h-8 w-28 xl:block" />
            <Skeleton className="size-8" />
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[1480px] flex-1 flex-col gap-3 px-3 py-3 sm:px-5 sm:py-4">
        <div className="flex min-h-[54px] flex-col gap-2.5 rounded-[var(--radius-pane)] border border-line bg-surface px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-4">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-4 w-24" />
          </div>
          <Skeleton className="h-8 w-full sm:w-56" />
        </div>

        <div className="grid flex-1 grid-cols-1 items-start gap-4 xl:grid-cols-12">
          <aside className="xl:col-span-4">
            <Panel className="overflow-hidden">
              <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="hidden h-8 w-24 xl:block" />
              </div>
              <div className="flex items-center gap-1.5 border-b border-line bg-canvas/70 px-3 py-2">
                <Skeleton className="h-7 w-14" />
                <Skeleton className="h-7 w-20" />
                <Skeleton className="h-7 w-20" />
                <Skeleton className="h-7 w-16" />
              </div>
              <ul className="divide-y divide-line">
                {[0, 1, 2, 3].map((row) => (
                  <li key={row} className="flex items-start justify-between gap-3 px-4 py-3.5">
                    <div className="min-w-0 flex-1 space-y-2">
                      <Skeleton className="h-3.5 w-3/5" />
                      <Skeleton className="h-3 w-2/5" />
                      <Skeleton className="h-4 w-16" />
                    </div>
                    <Skeleton className="h-4 w-16 shrink-0" />
                  </li>
                ))}
              </ul>
            </Panel>
          </aside>

          <section className="hidden min-w-0 xl:col-span-8 xl:block">
            <InvoiceInspectorSkeleton />
          </section>
        </div>
      </main>
    </div>
  );
}

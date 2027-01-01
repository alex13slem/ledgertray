import { Skeleton } from "@ledgertray/ui";

export function GoogleDbTabSkeleton() {
  return (
    <div aria-busy="true" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-1.5 flex-1 max-w-lg">
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-3.5 w-4/5" />
        </div>
        <Skeleton className="h-5 w-24 rounded-full" />
      </div>
      <div className="space-y-3 rounded-[var(--radius-control)] border border-line bg-canvas p-3.5">
        <Skeleton className="h-4 w-48" />
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-8 w-36" />
          <Skeleton className="h-8 w-28" />
        </div>
      </div>
      <div className="border-t border-line pt-3">
        <Skeleton className="h-8 w-52" />
      </div>
    </div>
  );
}

export function AiByokTabSkeleton() {
  return (
    <div aria-busy="true" className="space-y-4">
      <div className="space-y-1.5">
        <Skeleton className="h-3.5 w-full" />
        <Skeleton className="h-3.5 w-2/3" />
      </div>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {[0, 1, 2, 3].map((card) => (
          <div
            key={card}
            className="space-y-2 rounded-[var(--radius-control)] border border-line bg-canvas p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <Skeleton className="h-4 w-28" />
              {card === 0 ? <Skeleton className="h-4 w-16 rounded-full" /> : null}
            </div>
            <Skeleton className="h-3 w-full" />
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-[200px] flex-1 space-y-1.5">
          <Skeleton className="h-3.5 w-20" />
          <Skeleton className="h-9 w-full" />
        </div>
        <Skeleton className="h-9 w-32" />
      </div>
    </div>
  );
}

export function TaxCountryTabSkeleton() {
  return (
    <div aria-busy="true" className="space-y-4">
      <Skeleton className="h-3.5 w-3/4" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {[0, 1, 2, 3].map((field) => (
          <div key={field} className="space-y-1.5">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-9 w-full" />
          </div>
        ))}
      </div>
      <div className="rounded-[var(--radius-control)] border border-line bg-canvas p-3 flex items-center justify-between gap-4">
        <div className="space-y-1.5 flex-1">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-3 w-4/5" />
        </div>
        <Skeleton className="h-5 w-9 rounded-full shrink-0" />
      </div>
      <div className="flex justify-end">
        <Skeleton className="h-8 w-32" />
      </div>
    </div>
  );
}

export function MessagingTabSkeleton() {
  return (
    <div aria-busy="true" className="space-y-4">
      <Skeleton className="h-3.5 w-3/4" />
      {/* Inbound email card */}
      <div className="space-y-3 rounded-[var(--radius-control)] border border-line bg-canvas p-3.5">
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-5 w-16 rounded-full" />
        </div>
        <Skeleton className="h-3.5 w-5/6" />
        <div className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-line bg-surface px-3 py-2">
          <Skeleton className="h-4 w-56" />
          <Skeleton className="h-8 w-24 shrink-0" />
        </div>
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-8 w-28" />
        </div>
      </div>
      {/* Telegram card */}
      <div className="space-y-3 rounded-[var(--radius-control)] border border-line bg-canvas p-3.5">
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-5 w-20 rounded-full" />
        </div>
        <Skeleton className="h-8 w-40" />
      </div>
    </div>
  );
}

export function AutomationsTabSkeleton() {
  return (
    <div aria-busy="true" className="space-y-4">
      {/* Webhooks card */}
      <div className="space-y-3 rounded-[var(--radius-control)] border border-line bg-canvas p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-3 w-64" />
          </div>
          <Skeleton className="h-5 w-14 rounded-full" />
        </div>
        <Skeleton className="h-4 w-40" />
        <div className="space-y-1.5">
          <Skeleton className="h-3.5 w-28" />
          <Skeleton className="h-9 w-full" />
        </div>
        <div className="flex flex-wrap gap-3">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-4 w-28" />
        </div>
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-8 w-28" />
          <Skeleton className="h-8 w-24" />
        </div>
      </div>
      {/* MCP card */}
      <div className="space-y-3 rounded-[var(--radius-control)] border border-line bg-canvas p-3.5">
        <div className="space-y-1.5">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-3 w-56" />
        </div>
        <div className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-line bg-surface px-3 py-2">
          <Skeleton className="h-4 w-60" />
          <Skeleton className="h-8 w-20 shrink-0" />
        </div>
      </div>
    </div>
  );
}

export function NotificationsTabSkeleton() {
  return (
    <div aria-busy="true" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Skeleton className="h-3.5 w-64" />
        <Skeleton className="h-5 w-20 rounded-full" />
      </div>
      <div className="space-y-3 rounded-[var(--radius-pane)] border border-line bg-surface p-3.5">
        {[0, 1, 2].map((row) => (
          <div
            key={row}
            className={
              row > 0
                ? "flex items-center justify-between gap-4 border-t border-line pt-3"
                : "flex items-center justify-between gap-4"
            }
          >
            <div className="space-y-1.5 flex-1">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3 w-4/5" />
            </div>
            <Skeleton className="h-5 w-9 rounded-full shrink-0" />
          </div>
        ))}
      </div>
      <Skeleton className="h-3 w-5/6" />
    </div>
  );
}

export function BillingTabSkeleton() {
  return (
    <div aria-busy="true" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Skeleton className="h-3.5 w-52" />
        <Skeleton className="h-5 w-20 rounded-full" />
      </div>
      <div className="space-y-2.5 rounded-[var(--radius-control)] border border-line bg-canvas p-3.5">
        <Skeleton className="h-4 w-36" />
        {[0, 1, 2, 3].map((row) => (
          <div key={row} className="flex items-center gap-2">
            <Skeleton className="size-3.5 rounded-full shrink-0" />
            <Skeleton className="h-3.5 w-3/4" />
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-8 w-36" />
        <Skeleton className="h-8 w-36" />
        <Skeleton className="h-8 w-32" />
      </div>
      <Skeleton className="h-3 w-5/6" />
    </div>
  );
}

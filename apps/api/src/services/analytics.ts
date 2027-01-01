import { timingSafeEqual } from "node:crypto";
import type { corge } from "@corgelabs/corge";
import { isLiveGcp } from "./demo-auth";

const COL_ANALYTICS_DAILY = "lt_analytics_daily";
const COL_ANALYTICS_TOTALS = "lt_analytics_totals";
const DOC_ALL_TOTALS = "all";

export const ANALYTICS_METRICS = [
  // Live auth & connections
  "auth_signin",
  "auth_google_reconnected",
  "connection_ai_saved",
  "connection_ai_provider_gemini",
  "connection_ai_provider_openai",
  "connection_ai_provider_anthropic",
  "connection_ai_provider_openrouter",
  "connection_telegram_linked",
  // Live receipts
  "receipt_extracted_web",
  "receipt_extracted_manual",
  "receipt_extracted_email",
  "receipt_extracted_telegram",
  "receipt_approved",
  "receipt_returned",
  "receipt_reopened",
  "receipt_deleted",
  // Live export & billing
  "export_accountant_generated",
  "export_accountant_paywall_hit",
  "billing_checkout_started",
  "billing_checkout_pro_monthly",
  "billing_checkout_pro_yearly",
  "billing_checkout_pro_lifetime",
  "billing_pro_activated",
  "billing_pro_lifetime_activated",
  "billing_subscription_canceled",
  "billing_subscription_past_due",
  "billing_payment_refunded",
  "account_deleted",
  "feedback_submitted",
  // Isolated demo funnel
  "demo_reset",
  "demo_receipt_extracted",
  "demo_receipt_decided",
  "demo_export_generated",
  "demo_checkout_started",
] as const;

export type AnalyticsMetricKey = (typeof ANALYTICS_METRICS)[number];
export type AnalyticsCounts = Partial<Record<AnalyticsMetricKey, number>>;

export interface AnalyticsDailyBucket {
  date: string;
  counts: AnalyticsCounts;
}

export interface AnalyticsSummary {
  rangeDays: number;
  allTimeTotals: AnalyticsCounts;
  rangeTotals: AnalyticsCounts;
  daily: AnalyticsDailyBucket[];
}

const ANALYTICS_METRIC_SET = new Set<string>(ANALYTICS_METRICS);

const inMemoryTotals: AnalyticsCounts = {};
const inMemoryDaily = new Map<string, AnalyticsCounts>();
const pendingWrites = new Set<Promise<void>>();
let boundCorge: typeof corge | undefined;

export const bindAnalyticsFirestore = (ctx: typeof corge): void => {
  boundCorge = ctx;
};

export const getUtcDateKey = (date: Date = new Date()): string =>
  date.toISOString().slice(0, 10);

const getFirestore = (ctx?: typeof corge) => {
  if (!isLiveGcp) return null;
  const active = ctx ?? boundCorge;
  if (!active) return null;
  try {
    return active.db.firestore();
  } catch (err) {
    console.error("[analytics] Firestore unavailable:", err);
    return null;
  }
};

const sanitizeCounts = (raw: unknown): AnalyticsCounts => {
  if (!raw || typeof raw !== "object") return {};
  const out: AnalyticsCounts = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (ANALYTICS_METRIC_SET.has(k) && typeof v === "number" && Number.isFinite(v) && v > 0) {
      out[k as AnalyticsMetricKey] = v;
    }
  }
  return out;
};

const mergeIncrement = (
  target: AnalyticsCounts,
  validKeys: readonly AnalyticsMetricKey[],
): AnalyticsCounts => {
  const next: AnalyticsCounts = { ...target };
  for (const key of validKeys) {
    next[key] = (next[key] ?? 0) + 1;
  }
  return next;
};

const buildDateKeys = (rangeDays: number, now: Date = new Date()): string[] => {
  const baseUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const keys: string[] = [];
  for (let i = rangeDays - 1; i >= 0; i -= 1) {
    keys.push(getUtcDateKey(new Date(baseUtc - i * 86_400_000)));
  }
  return keys;
};

const clampRangeDays = (days?: number): number => {
  if (typeof days !== "number" || !Number.isFinite(days)) return 30;
  return Math.max(1, Math.min(90, Math.trunc(days)));
};

export const recordAnalyticsEvent = (
  ctx: typeof corge | undefined,
  keys: AnalyticsMetricKey | readonly AnalyticsMetricKey[],
  options?: { dateKey?: string },
): void => {
  const rawList = Array.isArray(keys) ? keys : [keys];
  const validKeys = rawList.filter((k): k is AnalyticsMetricKey =>
    ANALYTICS_METRIC_SET.has(k),
  );
  if (validKeys.length === 0) return;

  const dateKey = options?.dateKey ?? getUtcDateKey();

  for (const key of validKeys) {
    inMemoryTotals[key] = (inMemoryTotals[key] ?? 0) + 1;
  }
  const existingDay = inMemoryDaily.get(dateKey) ?? {};
  inMemoryDaily.set(dateKey, mergeIncrement(existingDay, validKeys));

  const db = getFirestore(ctx);
  if (!db) return;

  const task = db
    .runTransaction(async (tx) => {
      const dailyRef = db.collection(COL_ANALYTICS_DAILY).doc(dateKey);
      const totalsRef = db.collection(COL_ANALYTICS_TOTALS).doc(DOC_ALL_TOTALS);
      const [dailySnap, totalsSnap] = await Promise.all([
        tx.get(dailyRef),
        tx.get(totalsRef),
      ]);
      const nowIso = new Date().toISOString();
      const prevDaily = dailySnap.exists
        ? sanitizeCounts((dailySnap.data() as { counts?: unknown } | undefined)?.counts)
        : {};
      const prevTotals = totalsSnap.exists
        ? sanitizeCounts((totalsSnap.data() as { counts?: unknown } | undefined)?.counts)
        : {};

      tx.set(dailyRef, {
        date: dateKey,
        updatedAt: nowIso,
        counts: mergeIncrement(prevDaily, validKeys),
      });
      tx.set(totalsRef, {
        updatedAt: nowIso,
        counts: mergeIncrement(prevTotals, validKeys),
      });
    })
    .then(() => {})
    .catch((err) => {
      console.error("[analytics] failed to persist event:", err);
    });

  pendingWrites.add(task);
  void task.finally(() => {
    pendingWrites.delete(task);
  });
};

export const flushAnalytics = async (): Promise<void> => {
  if (pendingWrites.size === 0) return;
  await Promise.allSettled([...pendingWrites]);
};

export const getAnalyticsSummary = async (
  ctx: typeof corge | undefined,
  days = 30,
  options?: { now?: Date },
): Promise<AnalyticsSummary> => {
  const rangeDays = clampRangeDays(days);
  const dateKeys = buildDateKeys(rangeDays, options?.now);
  const daily: AnalyticsDailyBucket[] = [];
  let allTimeTotals: AnalyticsCounts = {};

  const db = getFirestore(ctx);
  if (db) {
    const totalsRef = db.collection(COL_ANALYTICS_TOTALS).doc(DOC_ALL_TOTALS);
    const dailyRefs = dateKeys.map((date) => db.collection(COL_ANALYTICS_DAILY).doc(date));
    const [totalsSnap, ...dailySnaps] = await Promise.all([
      totalsRef.get(),
      ...dailyRefs.map((ref) => ref.get()),
    ]);
    allTimeTotals = totalsSnap.exists
      ? sanitizeCounts((totalsSnap.data() as { counts?: unknown } | undefined)?.counts)
      : {};
    for (let i = 0; i < dateKeys.length; i += 1) {
      const date = dateKeys[i];
      const snap = dailySnaps[i];
      if (!date || !snap?.exists) continue;
      const counts = sanitizeCounts(
        (snap.data() as { counts?: unknown } | undefined)?.counts,
      );
      if (Object.keys(counts).length > 0) {
        daily.push({ date, counts });
      }
    }
  } else {
    allTimeTotals = { ...inMemoryTotals };
    for (const date of dateKeys) {
      const counts = inMemoryDaily.get(date);
      if (counts && Object.keys(counts).length > 0) {
        daily.push({ date, counts: { ...counts } });
      }
    }
  }

  const rangeTotals: AnalyticsCounts = {};
  for (const bucket of daily) {
    for (const [k, v] of Object.entries(bucket.counts)) {
      if (typeof v === "number" && v > 0) {
        const key = k as AnalyticsMetricKey;
        rangeTotals[key] = (rangeTotals[key] ?? 0) + v;
      }
    }
  }

  return {
    rangeDays,
    allTimeTotals,
    rangeTotals,
    daily,
  };
};

export const verifyAdminAnalyticsKey = (
  providedHeader: string | undefined,
  configuredKey: string | undefined,
  deployed: boolean,
): { ok: true } | { ok: false; status: 403 | 404 } => {
  const expected = configuredKey?.trim() ?? "";
  if (!expected) {
    return deployed ? { ok: false, status: 404 } : { ok: true };
  }
  const provided = providedHeader?.trim() ?? "";
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) {
    return { ok: false, status: 403 };
  }
  return timingSafeEqual(a, b) ? { ok: true } : { ok: false, status: 403 };
};

export const resetInMemoryAnalytics = (): void => {
  for (const key of Object.keys(inMemoryTotals) as AnalyticsMetricKey[]) {
    delete inMemoryTotals[key];
  }
  inMemoryDaily.clear();
};

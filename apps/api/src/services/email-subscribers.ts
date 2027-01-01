import { createHash } from "node:crypto";
import type { corge } from "@corgelabs/corge";
import type { EmailLocale } from "@ledgertray/emails";
import { isLiveGcp } from "./demo-auth";
import { isRateLimited } from "./rate-limit";

const COL_SUBSCRIBERS = "lt_email_subscribers";
const COL_CAMPAIGNS = "lt_email_campaigns";

export type SubscriberStatus = "pending" | "subscribed" | "unsubscribed";

export interface EmailSubscriberRecord {
  email: string;
  locale: EmailLocale;
  status: SubscriberStatus;
  source: "newsletter_double_opt_in" | "settings";
  workspaceId?: string;
  confirmedAt?: string;
  unsubscribedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface EmailCampaignRecord {
  campaignId: string;
  subject: string;
  localeFilter?: EmailLocale;
  status: "sending" | "completed" | "failed";
  sentCount: number;
  failedCount: number;
  createdAt: string;
  completedAt?: string;
}

export const hashSubscriberEmail = (email: string): string =>
  createHash("sha256").update(email.trim().toLowerCase(), "utf8").digest("hex");

const inMemorySubscribers = new Map<string, EmailSubscriberRecord>();
const inMemoryCampaigns = new Map<string, EmailCampaignRecord>();
const SUBSCRIBE_MAX_PER_WINDOW = 5;
const SUBSCRIBE_WINDOW_MS = 15 * 60 * 1000;

let boundCorge: typeof corge | undefined;

export const bindEmailFirestore = (ctx: typeof corge): void => {
  boundCorge = ctx;
};

const getFirestore = (ctx?: typeof corge) => {
  if (!isLiveGcp) return null;
  const active = ctx ?? boundCorge;
  if (!active) return null;
  try {
    return active.db.firestore();
  } catch (err) {
    console.error("[email-subscribers] Firestore unavailable:", err);
    return null;
  }
};

const stripUndefined = <T extends object>(obj: T): T => {
  const out = { ...obj } as Record<string, unknown>;
  for (const key of Object.keys(out)) {
    if (out[key] === undefined) delete out[key];
  }
  return out as T;
};

export const emailSubscribers = {
  isSubscribeRateLimited(key: string): boolean {
    return isRateLimited(`newsletter-sub:${key}`, SUBSCRIBE_MAX_PER_WINDOW, SUBSCRIBE_WINDOW_MS);
  },

  async upsertPendingSubscriber(
    ctx: typeof corge | undefined,
    input: { email: string; locale: EmailLocale },
  ): Promise<EmailSubscriberRecord> {
    const normalized = input.email.trim().toLowerCase();
    const id = hashSubscriberEmail(normalized);
    const now = new Date().toISOString();
    const existing = inMemorySubscribers.get(id);
    const next: EmailSubscriberRecord = stripUndefined({
      email: normalized,
      locale: input.locale,
      status: existing?.status === "subscribed" ? "subscribed" : "pending",
      source: "newsletter_double_opt_in",
      workspaceId: existing?.workspaceId,
      confirmedAt: existing?.confirmedAt,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    });
    inMemorySubscribers.set(id, next);

    const db = getFirestore(ctx);
    if (db) {
      const ref = db.collection(COL_SUBSCRIBERS).doc(id);
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (snap.exists) {
          const current = snap.data() as EmailSubscriberRecord;
          if (current.status === "subscribed") {
            tx.set(ref, stripUndefined({ ...current, locale: input.locale, updatedAt: now }));
            return;
          }
          tx.set(
            ref,
            stripUndefined({
              ...current,
              locale: input.locale,
              status: "pending" as const,
              source: "newsletter_double_opt_in" as const,
              updatedAt: now,
            }),
          );
          return;
        }
        tx.set(ref, next);
      });
    }
    return next;
  },

  async confirmSubscriber(
    ctx: typeof corge | undefined,
    input: { email: string; locale: EmailLocale },
  ): Promise<EmailSubscriberRecord> {
    const normalized = input.email.trim().toLowerCase();
    const id = hashSubscriberEmail(normalized);
    const now = new Date().toISOString();
    const existing = inMemorySubscribers.get(id);
    const next: EmailSubscriberRecord = stripUndefined({
      email: normalized,
      locale: input.locale,
      status: "subscribed",
      source: "newsletter_double_opt_in",
      workspaceId: existing?.workspaceId,
      confirmedAt: now,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    });
    inMemorySubscribers.set(id, next);

    const db = getFirestore(ctx);
    if (db) {
      await db.collection(COL_SUBSCRIBERS).doc(id).set(next, { merge: true });
    }
    return next;
  },

  async syncWorkspaceMarketingOptIn(
    ctx: typeof corge | undefined,
    input: {
      email: string;
      locale: EmailLocale;
      workspaceId: string;
      optIn: boolean;
    },
  ): Promise<EmailSubscriberRecord> {
    const normalized = input.email.trim().toLowerCase();
    const id = hashSubscriberEmail(normalized);
    const now = new Date().toISOString();
    const existing = inMemorySubscribers.get(id);
    const next: EmailSubscriberRecord = stripUndefined({
      email: normalized,
      locale: input.locale,
      status: input.optIn ? "subscribed" : "unsubscribed",
      source: existing?.source ?? "settings",
      workspaceId: input.workspaceId,
      confirmedAt: input.optIn ? (existing?.confirmedAt ?? now) : existing?.confirmedAt,
      unsubscribedAt: input.optIn ? undefined : now,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    });
    inMemorySubscribers.set(id, next);

    const db = getFirestore(ctx);
    if (db) {
      await db.collection(COL_SUBSCRIBERS).doc(id).set(next, { merge: true });
    }
    return next;
  },

  async unsubscribeEmail(
    ctx: typeof corge | undefined,
    input: { email: string; workspaceId?: string },
  ): Promise<void> {
    const normalized = input.email.trim().toLowerCase();
    const id = hashSubscriberEmail(normalized);
    const now = new Date().toISOString();
    const existing = inMemorySubscribers.get(id);
    const next: EmailSubscriberRecord = stripUndefined({
      email: normalized,
      locale: existing?.locale ?? "en",
      status: "unsubscribed",
      source: existing?.source ?? "newsletter_double_opt_in",
      workspaceId: input.workspaceId ?? existing?.workspaceId,
      confirmedAt: existing?.confirmedAt,
      unsubscribedAt: now,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    });
    inMemorySubscribers.set(id, next);

    const db = getFirestore(ctx);
    if (db) {
      await db.collection(COL_SUBSCRIBERS).doc(id).set(next, { merge: true });
    }
  },

  async getSubscriber(
    ctx: typeof corge | undefined,
    email: string,
  ): Promise<EmailSubscriberRecord | null> {
    const id = hashSubscriberEmail(email);
    const db = getFirestore(ctx);
    if (db) {
      const snap = await db.collection(COL_SUBSCRIBERS).doc(id).get();
      if (!snap.exists) return null;
      return snap.data() as EmailSubscriberRecord;
    }
    return inMemorySubscribers.get(id) ?? null;
  },

  async deleteSubscriber(
    ctx: typeof corge | undefined,
    email: string,
  ): Promise<void> {
    const id = hashSubscriberEmail(email);
    inMemorySubscribers.delete(id);
    const db = getFirestore(ctx);
    if (db) {
      await db.collection(COL_SUBSCRIBERS).doc(id).delete().catch((err) => {
        console.error("[email-subscribers] deleteSubscriber failed:", err);
      });
    }
  },

  async listActiveSubscribers(
    ctx: typeof corge | undefined,
    filter?: { locale?: EmailLocale },
  ): Promise<EmailSubscriberRecord[]> {
    const db = getFirestore(ctx);
    let list: EmailSubscriberRecord[];
    if (db) {
      const snap = await db
        .collection(COL_SUBSCRIBERS)
        .where("status", "==", "subscribed")
        .get();
      list = snap.docs.map((d) => d.data() as EmailSubscriberRecord);
    } else {
      list = [...inMemorySubscribers.values()].filter((s) => s.status === "subscribed");
    }
    if (filter?.locale) {
      return list.filter((s) => s.locale === filter.locale);
    }
    return list;
  },

  async claimCampaignId(
    ctx: typeof corge | undefined,
    campaignId: string,
    meta: { subject: string; localeFilter?: EmailLocale },
  ): Promise<boolean> {
    const safeId = campaignId.trim().replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 120);
    if (!safeId) return false;
    const now = new Date().toISOString();
    const record: EmailCampaignRecord = stripUndefined({
      campaignId: safeId,
      subject: meta.subject,
      localeFilter: meta.localeFilter,
      status: "sending",
      sentCount: 0,
      failedCount: 0,
      createdAt: now,
    });

    const db = getFirestore(ctx);
    if (db) {
      const ref = db.collection(COL_CAMPAIGNS).doc(safeId);
      return await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (snap.exists) return false;
        tx.set(ref, record);
        return true;
      });
    }

    if (inMemoryCampaigns.has(safeId)) return false;
    inMemoryCampaigns.set(safeId, record);
    return true;
  },

  async recordCampaignResult(
    ctx: typeof corge | undefined,
    campaignId: string,
    result: { sentCount: number; failedCount: number; status: "completed" | "failed" },
  ): Promise<void> {
    const safeId = campaignId.trim().replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 120);
    const now = new Date().toISOString();
    const existing = inMemoryCampaigns.get(safeId);
    if (existing) {
      inMemoryCampaigns.set(safeId, {
        ...existing,
        ...result,
        completedAt: now,
      });
    }
    const db = getFirestore(ctx);
    if (db) {
      await db.collection(COL_CAMPAIGNS).doc(safeId).set(
        {
          ...result,
          completedAt: now,
        },
        { merge: true },
      );
    }
  },

  resetInMemory(): void {
    inMemorySubscribers.clear();
    inMemoryCampaigns.clear();
  },
};

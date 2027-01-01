import { randomUUID } from "node:crypto";
import type { corge } from "@corgelabs/corge";
import {
  isDemoWorkspaceId,
  type WorkspacePulseEvent,
  type WorkspacePulseEventType,
  type WorkspacePulseSource,
} from "@ledgertray/shared";
import { isLiveGcp } from "./demo-auth";

export type {
  WorkspacePulseEvent,
  WorkspacePulseEventType,
  WorkspacePulseSource,
};

export type WorkspacePulseInput = Omit<
  WorkspacePulseEvent,
  "seq" | "eventId" | "updatedAt"
>;

type PulseListener = (event: WorkspacePulseEvent) => void;

type PulseSubscriber = {
  listener: PulseListener;
  onEvict?: () => void;
};

const MAX_TRACKED_WORKSPACES = 1000;
const MAX_SUBSCRIBERS_PER_WORKSPACE = 10;
const seqByWorkspace = new Map<string, number>();
const latestByWorkspace = new Map<string, WorkspacePulseEvent>();
const subscribersByWorkspace = new Map<string, Set<PulseSubscriber>>();

const safeDocId = (workspaceId: string): string =>
  workspaceId.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 128) || "workspace";

export const isFirestoreRealtimeConfigured = (): boolean =>
  isLiveGcp &&
  Boolean(
    process.env.FIREBASE_WEB_API_KEY?.trim() ||
      process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim(),
  );

export const getFirestoreDatabaseId = (
  ctx?: typeof corge,
  isDev = false,
): string => {
  const explicit = process.env.CORGE_FIRESTORE_DB?.trim();
  if (explicit) return explicit;
  const configured = (
    ctx as { config?: { firestoreDbs?: { prod?: string; dev?: string } } } | undefined
  )?.config?.firestoreDbs;
  const fromConfig = isDev ? configured?.dev : configured?.prod;
  if (fromConfig?.trim()) return fromConfig.trim();
  const project =
    process.env.GCP_PROJECT?.trim() ||
    process.env.GOOGLE_CLOUD_PROJECT?.trim() ||
    process.env.GCLOUD_PROJECT?.trim();
  if (project) return isDev ? `${project}-dev` : project;
  return "(default)";
};

const emitWorkspacePulse = (
  ctx: typeof corge,
  input: WorkspacePulseInput,
): WorkspacePulseEvent => {
  if (seqByWorkspace.size > MAX_TRACKED_WORKSPACES) {
    const oldestKey = seqByWorkspace.keys().next().value;
    if (oldestKey) {
      seqByWorkspace.delete(oldestKey);
      latestByWorkspace.delete(oldestKey);
    }
  }
  const nextSeq = Math.max((seqByWorkspace.get(input.workspaceId) ?? 0) + 1, Date.now());
  seqByWorkspace.set(input.workspaceId, nextSeq);

  const event: WorkspacePulseEvent = {
    workspaceId: input.workspaceId,
    seq: nextSeq,
    eventId: `pls-${randomUUID().slice(0, 10)}`,
    eventType: input.eventType,
    source: input.source,
    ...(input.invoiceId ? { invoiceId: input.invoiceId } : {}),
    ...(input.vendorName
      ? { vendorName: input.vendorName.trim().slice(0, 80) }
      : {}),
    ...(input.invoiceNumber
      ? { invoiceNumber: input.invoiceNumber.trim().slice(0, 60) }
      : {}),
    ...(typeof input.count === "number" && input.count > 0
      ? { count: Math.round(input.count) }
      : {}),
    updatedAt: new Date().toISOString(),
  };

  latestByWorkspace.set(input.workspaceId, event);

  const subscribers = subscribersByWorkspace.get(input.workspaceId);
  if (subscribers) {
    for (const sub of subscribers) {
      try {
        sub.listener(event);
      } catch (err) {
        console.error("[workspace-pulse] listener error:", err);
      }
    }
  }

  if (isLiveGcp && !isDemoWorkspaceId(input.workspaceId)) {
    try {
      const db = ctx.db.firestore();
      const { vendorName: _v, invoiceNumber: _n, ...redactedEvent } = event;
      void db
        .collection("workspacePulse")
        .doc(safeDocId(input.workspaceId))
        .set({ ...redactedEvent, userId: safeDocId(input.workspaceId) }, { merge: true })
        .catch((err) => {
          console.error("[workspace-pulse] Firestore write failed:", err);
        });
    } catch (err) {
      console.error("[workspace-pulse] Firestore unavailable:", err);
    }
  }

  return event;
};

export const workspacePulse = {
  emit: emitWorkspacePulse,

  getDocId: safeDocId,

  getLatest(workspaceId: string): WorkspacePulseEvent | null {
    const latest = latestByWorkspace.get(workspaceId);
    return latest ? structuredClone(latest) : null;
  },

  subscribe(
    workspaceId: string,
    listener: PulseListener,
    onEvict?: () => void,
  ): () => void {
    let set = subscribersByWorkspace.get(workspaceId);
    if (!set) {
      set = new Set();
      subscribersByWorkspace.set(workspaceId, set);
    }
    if (set.size >= MAX_SUBSCRIBERS_PER_WORKSPACE) {
      const oldest = set.values().next().value;
      if (oldest) {
        set.delete(oldest);
        try {
          oldest.onEvict?.();
        } catch {
          // ignore eviction cleanup error
        }
      }
    }
    const entry: PulseSubscriber = { listener, onEvict };
    set.add(entry);
    return () => {
      const current = subscribersByWorkspace.get(workspaceId);
      if (!current) return;
      current.delete(entry);
      if (current.size === 0) {
        subscribersByWorkspace.delete(workspaceId);
      }
    };
  },

  resetWorkspace(workspaceId?: string): void {
    if (workspaceId) {
      seqByWorkspace.delete(workspaceId);
      latestByWorkspace.delete(workspaceId);
      subscribersByWorkspace.delete(workspaceId);
      return;
    }
    seqByWorkspace.clear();
    latestByWorkspace.clear();
    subscribersByWorkspace.clear();
  },
};

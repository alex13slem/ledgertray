import type { corge } from "@corgelabs/corge";
import { isLiveGcp } from "./demo-auth";
import type { PendingLinkCode, WorkspaceState } from "./account-types";

const COL_WORKSPACES = "lt_workspaces";
const COL_INBOUND_TOKENS = "lt_inbound_tokens";
const COL_MCP_TOKENS = "lt_mcp_tokens";
const COL_BOT_BINDINGS = "lt_bot_bindings";
const COL_LINK_CODES = "lt_link_codes";

export type WorkspaceSection = keyof WorkspaceState;

const safeDocId = (raw: string): string =>
  raw.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 180) || "id";

/**
 * Resolves the request-scoped Firestore instance using Corge's AsyncLocalStorage
 * (`ctx.env.isDev`) rather than `NODE_ENV`, so devApp and prodApp never cross-write.
 */
const getFirestore = (ctx?: typeof corge) => {
  if (!isLiveGcp || !ctx) return null;
  try {
    return ctx.db.firestore();
  } catch (err) {
    console.error("[account-firestore] Firestore unavailable:", err);
    return null;
  }
};

const isNotFoundError = (err: unknown): boolean => {
  const rec = err as { code?: number | string; message?: string } | null;
  return (
    rec?.code === 5 ||
    rec?.code === "NOT_FOUND" ||
    (typeof rec?.message === "string" && /NOT_FOUND|No document to update/i.test(rec.message))
  );
};

const normalizeLoadedWorkspace = (raw: WorkspaceState): WorkspaceState => {
  const ws: WorkspaceState = { ...raw };
  if (ws.ai === null) delete ws.ai;
  if (ws.google === null) delete ws.google;
  if (ws.webhook === null) delete ws.webhook;
  if (ws.mcpTokens === null) delete ws.mcpTokens;
  if (ws.importedEmailMessageIds === null) delete ws.importedEmailMessageIds;
  return ws;
};

let boundCorge: typeof corge | undefined;
const pendingByWorkspace = new Map<string, Set<Promise<void>>>();

const trackWrite = (workspaceId: string, promise: Promise<void>): void => {
  let set = pendingByWorkspace.get(workspaceId);
  if (!set) {
    set = new Set();
    pendingByWorkspace.set(workspaceId, set);
  }
  set.add(promise);
  void promise.finally(() => {
    const current = pendingByWorkspace.get(workspaceId);
    if (!current) return;
    current.delete(promise);
    if (current.size === 0) {
      pendingByWorkspace.delete(workspaceId);
    }
  });
};

export const bindAccountFirestore = (ctx: typeof corge): void => {
  boundCorge = ctx;
};

export const accountFirestore = {
  isEnabled(): boolean {
    return Boolean(isLiveGcp && boundCorge);
  },

  async flushWorkspace(workspaceId: string): Promise<void> {
    const set = pendingByWorkspace.get(workspaceId);
    if (!set || set.size === 0) return;
    await Promise.allSettled([...set]);
  },

  async flushAll(): Promise<void> {
    const all: Promise<void>[] = [];
    for (const set of pendingByWorkspace.values()) {
      for (const p of set) all.push(p);
    }
    if (all.length === 0) return;
    await Promise.allSettled(all);
  },

  async loadWorkspace(
    workspaceId: string,
    ctx?: typeof corge,
  ): Promise<WorkspaceState | null> {
    const db = getFirestore(ctx ?? boundCorge);
    if (!db) return null;
    try {
      const snap = await db.collection(COL_WORKSPACES).doc(safeDocId(workspaceId)).get();
      if (!snap.exists) return null;
      return normalizeLoadedWorkspace(snap.data() as WorkspaceState);
    } catch (err) {
      console.error("[account-firestore] loadWorkspace failed:", err);
      return null;
    }
  },

  /**
   * Field-scoped workspace section write so concurrent updates on different
   * sections (e.g. Google OAuth tokens vs BYOK AI key vs MCP tokens) never
   * clobber each other across Cloud Run instances.
   */
  patchWorkspaceSection<K extends WorkspaceSection>(
    workspaceId: string,
    section: K,
    value: WorkspaceState[K] | null,
    ctx?: typeof corge,
  ): void {
    const db = getFirestore(ctx ?? boundCorge);
    if (!db) return;
    const ref = db.collection(COL_WORKSPACES).doc(safeDocId(workspaceId));
    const task = (async () => {
      try {
        if (section === "profile" && value !== null) {
          try {
            await ref.update({ profile: value });
          } catch (err) {
            if (isNotFoundError(err)) {
              await ref.set({ profile: value }, { merge: true });
            } else {
              throw err;
            }
          }
          return;
        }
        await ref.set({ [section]: value }, { merge: true });
      } catch (err) {
        console.error(`[account-firestore] patchWorkspaceSection(${String(section)}) failed:`, err);
      }
    })();
    trackWrite(workspaceId, task);
  },

  deleteWorkspace(workspaceId: string, ctx?: typeof corge): void {
    const db = getFirestore(ctx ?? boundCorge);
    if (!db) return;
    const task = db
      .collection(COL_WORKSPACES)
      .doc(safeDocId(workspaceId))
      .delete()
      .then(() => {})
      .catch((err) => {
        console.error("[account-firestore] deleteWorkspace failed:", err);
      });
    trackWrite(workspaceId, task);
  },

  setInboundTokenIndex(token: string, workspaceId: string, ctx?: typeof corge): void {
    const db = getFirestore(ctx ?? boundCorge);
    if (!db) return;
    const task = db
      .collection(COL_INBOUND_TOKENS)
      .doc(safeDocId(token.toLowerCase()))
      .set({ workspaceId, updatedAt: new Date().toISOString() })
      .then(() => {})
      .catch((err) => {
        console.error("[account-firestore] setInboundTokenIndex failed:", err);
      });
    trackWrite(workspaceId, task);
  },

  deleteInboundTokenIndex(token: string, workspaceId?: string, ctx?: typeof corge): void {
    const db = getFirestore(ctx ?? boundCorge);
    if (!db) return;
    const task = db
      .collection(COL_INBOUND_TOKENS)
      .doc(safeDocId(token.toLowerCase()))
      .delete()
      .then(() => {})
      .catch((err) => {
        console.error("[account-firestore] deleteInboundTokenIndex failed:", err);
      });
    if (workspaceId) trackWrite(workspaceId, task);
  },

  async lookupInboundToken(
    token: string,
    ctx?: typeof corge,
  ): Promise<string | null> {
    const db = getFirestore(ctx ?? boundCorge);
    if (!db) return null;
    try {
      const snap = await db
        .collection(COL_INBOUND_TOKENS)
        .doc(safeDocId(token.toLowerCase()))
        .get();
      if (!snap.exists) return null;
      const data = snap.data() as { workspaceId?: string } | undefined;
      return data?.workspaceId ?? null;
    } catch (err) {
      console.error("[account-firestore] lookupInboundToken failed:", err);
      return null;
    }
  },

  setMcpTokenIndex(
    tokenHash: string,
    workspaceId: string,
    tokenId: string,
    ctx?: typeof corge,
  ): void {
    const db = getFirestore(ctx ?? boundCorge);
    if (!db) return;
    const task = db
      .collection(COL_MCP_TOKENS)
      .doc(tokenHash)
      .set({ workspaceId, tokenId, createdAt: new Date().toISOString() })
      .then(() => {})
      .catch((err) => {
        console.error("[account-firestore] setMcpTokenIndex failed:", err);
      });
    trackWrite(workspaceId, task);
  },

  deleteMcpTokenIndex(tokenHash: string, workspaceId?: string, ctx?: typeof corge): void {
    const db = getFirestore(ctx ?? boundCorge);
    if (!db) return;
    const task = db
      .collection(COL_MCP_TOKENS)
      .doc(tokenHash)
      .delete()
      .then(() => {})
      .catch((err) => {
        console.error("[account-firestore] deleteMcpTokenIndex failed:", err);
      });
    if (workspaceId) trackWrite(workspaceId, task);
  },

  async lookupMcpToken(
    tokenHash: string,
    ctx?: typeof corge,
  ): Promise<{ workspaceId: string; tokenId: string } | null> {
    const db = getFirestore(ctx ?? boundCorge);
    if (!db) return null;
    try {
      const snap = await db.collection(COL_MCP_TOKENS).doc(tokenHash).get();
      if (!snap.exists) return null;
      const data = snap.data() as
        | { workspaceId?: string; tokenId?: string }
        | undefined;
      if (!data?.workspaceId || !data?.tokenId) return null;
      return { workspaceId: data.workspaceId, tokenId: data.tokenId };
    } catch (err) {
      console.error("[account-firestore] lookupMcpToken failed:", err);
      return null;
    }
  },

  setBotBinding(
    channel: "telegram" | "whatsapp",
    key: string,
    workspaceId: string,
    ctx?: typeof corge,
  ): void {
    const db = getFirestore(ctx ?? boundCorge);
    if (!db) return;
    const task = db
      .collection(COL_BOT_BINDINGS)
      .doc(safeDocId(`${channel}_${key}`))
      .set({ workspaceId, channel, updatedAt: new Date().toISOString() })
      .then(() => {})
      .catch((err) => {
        console.error("[account-firestore] setBotBinding failed:", err);
      });
    trackWrite(workspaceId, task);
  },

  deleteBotBindingIfOwned(
    channel: "telegram" | "whatsapp",
    key: string,
    workspaceId: string,
    ctx?: typeof corge,
  ): void {
    const db = getFirestore(ctx ?? boundCorge);
    if (!db) return;
    const ref = db.collection(COL_BOT_BINDINGS).doc(safeDocId(`${channel}_${key}`));
    const task = db
      .runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) return;
        const data = snap.data() as { workspaceId?: string } | undefined;
        if (data?.workspaceId === workspaceId) {
          tx.delete(ref);
        }
      })
      .catch((err) => {
        console.error("[account-firestore] deleteBotBindingIfOwned failed:", err);
      });
    trackWrite(workspaceId, task);
  },

  async lookupBotBinding(
    channel: "telegram" | "whatsapp",
    key: string,
    ctx?: typeof corge,
  ): Promise<string | null> {
    const db = getFirestore(ctx ?? boundCorge);
    if (!db) return null;
    try {
      const snap = await db
        .collection(COL_BOT_BINDINGS)
        .doc(safeDocId(`${channel}_${key}`))
        .get();
      if (!snap.exists) return null;
      const data = snap.data() as { workspaceId?: string } | undefined;
      return data?.workspaceId ?? null;
    } catch (err) {
      console.error("[account-firestore] lookupBotBinding failed:", err);
      return null;
    }
  },

  writeLinkCode(entry: PendingLinkCode, ctx?: typeof corge): void {
    const db = getFirestore(ctx ?? boundCorge);
    if (!db) return;
    const task = db
      .collection(COL_LINK_CODES)
      .doc(safeDocId(entry.code))
      .set(entry)
      .then(() => {})
      .catch((err) => {
        console.error("[account-firestore] writeLinkCode failed:", err);
      });
    trackWrite(entry.workspaceId, task);
  },

  async consumeLinkCode(
    code: string,
    ctx?: typeof corge,
  ): Promise<string | null> {
    const db = getFirestore(ctx ?? boundCorge);
    if (!db) return null;
    try {
      const ref = db.collection(COL_LINK_CODES).doc(safeDocId(code));
      return await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) return null;
        const data = snap.data() as PendingLinkCode | undefined;
        tx.delete(ref);
        if (!data || data.expiresAtMs <= Date.now()) return null;
        return data.workspaceId;
      });
    } catch (err) {
      console.error("[account-firestore] consumeLinkCode failed:", err);
      return null;
    }
  },
};

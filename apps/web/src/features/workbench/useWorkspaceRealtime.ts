"use client";

import { useQueryClient } from "@tanstack/react-query";
import { createParser } from "eventsource-parser";
import { useEffect, useRef } from "react";
import {
  ApiError,
  fetchRealtimeBootstrap,
  getDemoHeaders,
  type AuthContext,
  type WorkspacePulseEvent,
} from "./api";
import { workbenchKeys } from "./queries";

const RECONNECT_DELAYS_MS = [1000, 2000, 5000, 15000] as const;
const MAX_SEEN_EVENT_IDS = 200;
const MAX_SSE_BUFFER_BYTES = 65_536;

// Serialize Firebase signOut/signInWithCustomToken across StrictMode double-mounts
let fbAuthQueue: Promise<void> = Promise.resolve();
const runFbAuthTask = (task: () => Promise<void>): Promise<void> => {
  const next = fbAuthQueue.catch(() => {}).then(task);
  fbAuthQueue = next;
  return next;
};

interface UseWorkspaceRealtimeOptions {
  authCtx: AuthContext;
  enabled: boolean;
  onPulse: (event: WorkspacePulseEvent) => void;
}

function getFirebaseClientConfig() {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim();
  const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim();
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim();
  const appId = process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim();
  if (!apiKey || !projectId) return null;
  return {
    apiKey,
    ...(authDomain ? { authDomain } : {}),
    projectId,
    ...(appId ? { appId } : {}),
  };
}

function isPulseEvent(val: unknown): val is WorkspacePulseEvent {
  if (!val || typeof val !== "object") return false;
  const rec = val as Record<string, unknown>;
  return (
    typeof rec.seq === "number" &&
    typeof rec.eventId === "string" &&
    typeof rec.eventType === "string" &&
    typeof rec.source === "string" &&
    typeof rec.workspaceId === "string"
  );
}

/**
 * Dual-transport workspace pulse subscription:
 *  - Path A (live GCP): dynamic Firebase Client SDK `onSnapshot` on single `workspacePulse/{workspaceId}` doc.
 *  - Path B (local/demo/fallback): SSE stream via `fetch` + `ReadableStream` with backoff.
 * Data resync on tab focus/reconnect is handled by TanStack Query (`refetchOnWindowFocus` / `refetchOnReconnect`).
 */
export function useWorkspaceRealtime({
  authCtx,
  enabled,
  onPulse,
}: UseWorkspaceRealtimeOptions) {
  const queryClient = useQueryClient();
  const onPulseRef = useRef(onPulse);
  const lastSeqRef = useRef(0);
  const seenEventIdsRef = useRef<Set<string>>(new Set());

  onPulseRef.current = onPulse;

  const { mode, role, tenantId } = authCtx;

  useEffect(() => {
    if (!enabled) return;

    let disposed = false;
    let bootstrapped = false;
    let authStopped = false;
    let activeTransport: "none" | "firestore" | "sse" = "none";
    let firestoreUnsub: (() => void) | null = null;
    let fbSignOut: (() => Promise<void>) | null = null;
    let bootstrapAbort: AbortController | null = new AbortController();
    let sseAbort: AbortController | null = null;
    let lastSsePath = "/api/ledgertray/workspace/events";
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let reconnectAttempt = 0;

    // Reset cursor when switching workspace/mode
    lastSeqRef.current = 0;
    seenEventIdsRef.current.clear();

    const recordSeen = (event: WorkspacePulseEvent): boolean => {
      const seen = seenEventIdsRef.current;
      if (seen.has(event.eventId)) return false;
      if (seen.size >= MAX_SEEN_EVENT_IDS) {
        const oldest = seen.values().next().value;
        if (oldest) seen.delete(oldest);
      }
      seen.add(event.eventId);
      if (event.seq > lastSeqRef.current) lastSeqRef.current = event.seq;
      return true;
    };

    const handleIncoming = (event: WorkspacePulseEvent) => {
      if (disposed) return;
      if (!recordSeen(event)) return;
      onPulseRef.current(event);
    };

    const clearReconnect = () => {
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    };

    const stopSse = () => {
      clearReconnect();
      if (sseAbort) {
        sseAbort.abort();
        sseAbort = null;
      }
      if (activeTransport === "sse") activeTransport = "none";
    };

    const startSse = (ssePath: string) => {
      lastSsePath = ssePath;
      if (
        disposed ||
        authStopped ||
        (typeof document !== "undefined" && document.hidden)
      ) {
        return;
      }
      stopSse();
      activeTransport = "sse";
      const controller = new AbortController();
      sseAbort = controller;

      const sep = ssePath.includes("?") ? "&" : "?";
      const url = `${ssePath}${sep}since=${lastSeqRef.current}`;

      void (async () => {
        try {
          const res = await fetch(url, {
            method: "GET",
            headers: {
              Accept: "text/event-stream",
              ...getDemoHeaders({ mode, role, tenantId }),
            },
            credentials: mode === "demo" ? "omit" : "include",
            cache: "no-store",
            signal: controller.signal,
          });
          if (res.status === 401 || res.status === 403) {
            authStopped = true;
            if (res.status === 401 && mode === "live") {
              void queryClient.invalidateQueries({ queryKey: workbenchKeys.session() });
            }
            return;
          }
          if (!res.ok || !res.body) {
            throw new Error(`SSE HTTP ${res.status}`);
          }
          reconnectAttempt = 0;

          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          const parser = createParser({
            onEvent(event) {
              if (event.event === "pulse" && event.data) {
                try {
                  const parsed: unknown = JSON.parse(event.data);
                  if (isPulseEvent(parsed)) {
                    handleIncoming(parsed);
                  }
                } catch {
                  // ignore malformed frame
                }
              }
            },
          });

          try {
            while (!disposed && !controller.signal.aborted) {
              const { done, value } = await reader.read();
              if (done) break;
              if (value.byteLength > MAX_SSE_BUFFER_BYTES) {
                throw new Error("SSE chunk limit exceeded");
              }
              parser.feed(decoder.decode(value, { stream: true }));
            }
          } finally {
            await reader.cancel().catch(() => {});
            reader.releaseLock();
          }
        } catch {
          if (disposed || controller.signal.aborted) return;
        }

        if (
          !disposed &&
          !authStopped &&
          !controller.signal.aborted &&
          activeTransport === "sse" &&
          !document.hidden
        ) {
          const delay =
            RECONNECT_DELAYS_MS[
              Math.min(reconnectAttempt, RECONNECT_DELAYS_MS.length - 1)
            ]!;
          reconnectAttempt += 1;
          reconnectTimer = setTimeout(() => startSse(ssePath), delay);
        }
      })();
    };

    const connect = async () => {
      try {
        const bootstrap = await fetchRealtimeBootstrap(
          { mode, role, tenantId },
          bootstrapAbort?.signal,
        );
        if (disposed) return;

        if (bootstrap.latestPulse) {
          recordSeen(bootstrap.latestPulse);
        }

        if (bootstrap.transport === "firestore") {
          const fbConfig = getFirebaseClientConfig();
          if (fbConfig) {
            try {
              const [{ getApps, initializeApp }, { getAuth, signInWithCustomToken, signOut }, { doc, getFirestore, onSnapshot }] =
                await Promise.all([
                  import("firebase/app"),
                  import("firebase/auth"),
                  import("firebase/firestore"),
                ]);
              if (disposed) return;

              const appName = "ledgertray-pulse";
              const app =
                getApps().find((a) => a.name === appName) ??
                initializeApp(fbConfig, appName);
              const fbAuth = getAuth(app);
              await runFbAuthTask(async () => {
                if (disposed) return;
                if (fbAuth.currentUser?.uid !== bootstrap.docId) {
                  await signInWithCustomToken(fbAuth, bootstrap.customToken);
                }
              });
              fbSignOut = () =>
                runFbAuthTask(async () => {
                  if (fbAuth.currentUser?.uid === bootstrap.docId) {
                    await signOut(fbAuth);
                  }
                });
              if (disposed) {
                void fbSignOut().catch(() => {});
                return;
              }

              const db =
                bootstrap.databaseId && bootstrap.databaseId !== "(default)"
                  ? getFirestore(app, bootstrap.databaseId)
                  : getFirestore(app);
              const docRef = doc(db, bootstrap.collection, bootstrap.docId);

              stopSse();
              activeTransport = "firestore";
              bootstrapped = true;

              firestoreUnsub = onSnapshot(
                docRef,
                (snap) => {
                  if (!snap.exists()) return;
                  const data = snap.data();
                  if (isPulseEvent(data) && data.seq > lastSeqRef.current) {
                    handleIncoming(data);
                  }
                },
                () => {
                  if (firestoreUnsub) {
                    firestoreUnsub();
                    firestoreUnsub = null;
                  }
                  activeTransport = "none";
                  if (!disposed && !authStopped) {
                    startSse("/api/ledgertray/workspace/events");
                  }
                },
              );
              return;
            } catch {
              // Fall back to SSE if Firebase init/sign-in fails
            }
          }
          bootstrapped = true;
          startSse("/api/ledgertray/workspace/events");
          return;
        }

        bootstrapped = true;
        startSse(bootstrap.ssePath);
      } catch (err) {
        if (disposed) return;
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          authStopped = true;
          bootstrapped = true;
          if (err.status === 401 && mode === "live") {
            void queryClient.invalidateQueries({ queryKey: workbenchKeys.session() });
          }
          return;
        }
        bootstrapped = true;
        if (!authStopped) {
          startSse("/api/ledgertray/workspace/events");
        }
      }
    };

    void connect();

    const ensureSseConnected = () => {
      if (disposed || authStopped || !bootstrapped || document.hidden) return;
      if (activeTransport === "none" && !firestoreUnsub && !sseAbort) {
        startSse(lastSsePath);
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (activeTransport === "sse") stopSse();
        return;
      }
      ensureSseConnected();
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("focus", ensureSseConnected);

    return () => {
      disposed = true;
      if (bootstrapAbort) {
        bootstrapAbort.abort();
        bootstrapAbort = null;
      }
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("focus", ensureSseConnected);
      if (firestoreUnsub) {
        firestoreUnsub();
        firestoreUnsub = null;
      }
      if (fbSignOut) {
        void fbSignOut().catch(() => {});
        fbSignOut = null;
      }
      stopSse();
    };
  }, [enabled, mode, role, tenantId, queryClient]);
}

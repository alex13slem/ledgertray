import { corge } from "@corgelabs/corge";
import { getCallerMode, getCallerWorkspaceId } from "../services/demo-auth";
import {
  getFirestoreDatabaseId,
  isFirestoreRealtimeConfigured,
  workspacePulse,
  type WorkspacePulseEvent,
} from "../services/workspace-pulse";

const KEEPALIVE_MS = 25_000;
const encoder = new TextEncoder();

const formatSsePulse = (event: WorkspacePulseEvent): Uint8Array =>
  encoder.encode(
    `id: ${event.seq}\nevent: pulse\ndata: ${JSON.stringify(event)}\n\n`,
  );

export const realtimeRoutes = {
  "workspace-realtime": corge.define.route({
    mode: "rest",
    method: "GET",
    path: "/workspace/realtime",
    auth: "user",
    scopes: ["invoices:read"],
    description:
      "Bootstrap workspace realtime transport (Firestore workspacePulse signal doc on live GCP, SSE fallback locally/demo).",
    mcp: false,
    handler: async ({ callerAuth, corge: ctx, c }) => {
      const workspaceId = getCallerWorkspaceId(callerAuth);
      const mode = getCallerMode(callerAuth);
      const latestPulse = workspacePulse.getLatest(workspaceId);

      if (mode === "live" && isFirestoreRealtimeConfigured()) {
        try {
          const docId = workspacePulse.getDocId(workspaceId);
          const minted = await ctx.internals.auth.mintCustomToken(docId);
          return {
            transport: "firestore" as const,
            collection: "workspacePulse" as const,
            docId,
            databaseId: getFirestoreDatabaseId(ctx, Boolean(c.env?.isDev)),
            customToken: minted.customToken,
            latestPulse,
          };
        } catch (err) {
          console.error(
            "[workspace-realtime] Failed to mint Firebase custom token; falling back to SSE:",
            err,
          );
        }
      }

      return {
        transport: "sse" as const,
        ssePath: "/api/ledgertray/workspace/events",
        latestPulse,
      };
    },
  }),

  "workspace-events": corge.define.route({
    mode: "rest",
    method: "GET",
    path: "/workspace/events",
    auth: "user",
    scopes: ["invoices:read"],
    description:
      "Server-Sent Events stream delivering lightweight workspace pulse signals without duplicating receipt data.",
    mcp: false,
    handler: ({ callerAuth, c }) => {
      const workspaceId = getCallerWorkspaceId(callerAuth);
      const rawSince =
        c.req.query("since") ?? c.req.header("last-event-id") ?? "0";
      const parsedSince = Number(rawSince);
      const since =
        Number.isFinite(parsedSince) && parsedSince > 0
          ? Math.floor(parsedSince)
          : 0;

      let cleanup = () => {};

      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          let closed = false;
          let keepalive: ReturnType<typeof setInterval> | undefined;
          let unsubscribe = () => {};

          const safeEnqueue = (chunk: Uint8Array) => {
            if (closed) return;
            try {
              controller.enqueue(chunk);
            } catch {
              cleanup();
            }
          };

          cleanup = () => {
            if (closed) return;
            closed = true;
            unsubscribe();
            if (keepalive) {
              clearInterval(keepalive);
              keepalive = undefined;
            }
            c.req.raw.signal.removeEventListener("abort", cleanup);
            try {
              controller.close();
            } catch {
              // stream already closed
            }
          };

          if (c.req.raw.signal.aborted) {
            cleanup();
            return;
          }

          safeEnqueue(encoder.encode(": connected\n\n"));

          const latest = workspacePulse.getLatest(workspaceId);
          if (latest && latest.seq > since) {
            safeEnqueue(formatSsePulse(latest));
          }

          unsubscribe = workspacePulse.subscribe(
            workspaceId,
            (event) => {
              safeEnqueue(formatSsePulse(event));
            },
            () => {
              cleanup();
            },
          );

          keepalive = setInterval(() => {
            safeEnqueue(encoder.encode(": ping\n\n"));
          }, KEEPALIVE_MS);

          c.req.raw.signal.addEventListener("abort", cleanup, { once: true });
        },
        cancel() {
          cleanup();
        },
      });

      return new Response(stream, {
        status: 200,
        headers: {
          "content-type": "text/event-stream; charset=utf-8",
          "cache-control": "no-cache, no-transform",
          "x-accel-buffering": "no",
        },
      });
    },
  }),
};

import { createServer, type IncomingMessage } from "node:http";
import { app, devApp } from "./index";
import { accountStore } from "./services/account-store";
import { isDeployedEnv } from "./services/demo-auth";

const MAX_BODY_BYTES = 25 * 1024 * 1024;
const port = Number(process.env.PORT ?? 8080);
const host = process.env.HOST?.trim() || (isDeployedEnv() ? "0.0.0.0" : "127.0.0.1");
const honoApp =
  process.env.CORGE_USE_DEV_APP === "true" || !isDeployedEnv() ? devApp : app;

class PayloadTooLargeError extends Error {}

const readBodyWithLimit = async (req: IncomingMessage): Promise<Uint8Array> => {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > MAX_BODY_BYTES) {
      throw new PayloadTooLargeError("Payload too large (max 25MiB)");
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
};

const server = createServer(async (req, res) => {
  try {
    if (
      req.method === "GET" &&
      (req.url === "/healthz" ||
        req.url?.startsWith("/healthz?") ||
        req.url === "/health" ||
        req.url?.startsWith("/health?"))
    ) {
      res.statusCode = 200;
      res.setHeader("content-type", "application/json");
      res.end('{"ok":true}');
      return;
    }

    let url: URL;
    try {
      const proto =
        req.headers["x-forwarded-proto"]?.toString().split(",")[0]?.trim() === "https"
          ? "https"
          : "http";
      const origin = `${proto}://${req.headers.host ?? `127.0.0.1:${port}`}`;
      url = new URL(req.url ?? "/", origin);
    } catch {
      res.statusCode = 400;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ error: { code: "BAD_REQUEST", message: "Invalid Host header." } }));
      return;
    }
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (v === undefined) continue;
      if (Array.isArray(v)) {
        for (const item of v) headers.append(k, item);
      } else {
        headers.set(k, v);
      }
    }

    const method = req.method ?? "GET";
    const hasBody = method !== "GET" && method !== "HEAD";
    let body: BodyInit | undefined;
    if (hasBody) {
      const contentLength = Number(req.headers["content-length"]);
      if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
        throw new PayloadTooLargeError("Payload too large (max 25MiB)");
      }
      body = new Uint8Array(await readBodyWithLimit(req));
    }

    const abortController = new AbortController();
    const onClose = () => {
      if (!res.writableEnded) abortController.abort();
    };
    res.on("close", onClose);

    const request = new Request(url.toString(), {
      method,
      headers,
      body,
      signal: abortController.signal,
    });

    const response = await honoApp.fetch(request);
    res.statusCode = response.status;
    response.headers.forEach((value, key) => {
      if (key.toLowerCase() !== "set-cookie") {
        res.setHeader(key, value);
      }
    });
    const setCookies = response.headers.getSetCookie?.() ?? [];
    for (const cookie of setCookies) {
      res.appendHeader("set-cookie", cookie);
    }

    const contentType = response.headers.get("content-type") ?? "";
    if (contentType.includes("text/event-stream") && response.body) {
      res.setHeader("cache-control", "no-cache, no-transform");
      res.setHeader("connection", "keep-alive");
      res.setHeader("x-accel-buffering", "no");
      res.flushHeaders();
      const reader = response.body.getReader();
      const cancelStream = () => {
        void reader.cancel().catch(() => {});
      };
      req.once("close", cancelStream);
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!res.writableEnded) {
            res.write(Buffer.from(value));
          }
        }
      } catch {
        // client aborted stream
      } finally {
        req.off("close", cancelStream);
        res.off("close", onClose);
        if (!res.writableEnded) res.end();
      }
      return;
    }

    const bodyBuffer = Buffer.from(await response.arrayBuffer());
    res.off("close", onClose);
    res.end(bodyBuffer);
  } catch (err) {
    if (err instanceof PayloadTooLargeError) {
      res.statusCode = 413;
      res.setHeader("content-type", "application/json");
      res.end(
        JSON.stringify({
          error: { code: "PAYLOAD_TOO_LARGE", message: err.message },
        }),
      );
      return;
    }
    console.error("[server] unhandled error:", err);
    res.statusCode = 500;
    res.setHeader("content-type", "application/json");
    res.end(
      JSON.stringify({
        error: { code: "INTERNAL_SERVER_ERROR", message: "Internal server error" },
      }),
    );
  }
});

let shuttingDown = false;
const shutdown = (signal: string) => {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[server] received ${signal}, shutting down...`);
  server.close(async () => {
    try {
      await accountStore.flush();
    } catch (err) {
      console.error("[server] flush failed during shutdown:", err);
    }
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 5000).unref();
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

server.listen(port, host, () => {
  console.log(`LedgerTray API listening on http://${host}:${port}`);
});

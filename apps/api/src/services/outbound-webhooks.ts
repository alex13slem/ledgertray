import { lookup } from "node:dns/promises";
import { request as httpsRequest } from "node:https";
import { isIP } from "node:net";
import { randomUUID } from "node:crypto";
import ipaddr from "ipaddr.js";
import type { corge } from "@corgelabs/corge";
import {
  accountStore,
  type WebhookDeliveryRecord,
  type WebhookEventType,
} from "./account-store";
import type { StoredInvoice } from "./demo-store";
import { resolveWorkspaceBilling } from "./entitlements";

const WEBHOOK_TIMEOUT_MS = 8_000;
const RETRY_DELAYS_MS = [250, 900];
export const DEMO_WEBHOOK_URL = "https://demo.ledgertray.local/webhook";

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata.google.internal",
  "metadata",
  "nip.io",
  "sslip.io",
  "xip.io",
  "localtest.me",
]);

const BLOCKED_HOST_SUFFIXES = [
  ".local",
  ".internal",
  ".localhost",
  ".nip.io",
  ".sslip.io",
  ".xip.io",
  ".localtest.me",
];

const SIIT_CIDR = ipaddr.parseCIDR("::ffff:0:0:0/96");
const IPV4_COMPAT_CIDR = ipaddr.parseCIDR("::/96");
const NAT64_LOCAL_CIDR = ipaddr.parseCIDR("64:ff9b:1::/48");

export const isBlockedIpAddress = (rawIp: string): boolean => {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (!ip || ip.includes("%")) return true;
  try {
    const addr = ipaddr.parse(ip);
    if (addr.kind() === "ipv4") {
      return addr.range() !== "unicast";
    }
    const v6 = addr as ipaddr.IPv6;
    if (v6.isIPv4MappedAddress()) {
      return v6.toIPv4Address().range() !== "unicast";
    }
    if (
      v6.match(IPV4_COMPAT_CIDR) ||
      v6.match(SIIT_CIDR) ||
      v6.match(NAT64_LOCAL_CIDR)
    ) {
      return true;
    }
    return v6.range() !== "unicast";
  } catch {
    return true;
  }
};

export type DnsResolver = (hostname: string) => Promise<string[]>;

const defaultDnsResolver: DnsResolver = async (hostname) => {
  const records = await lookup(hostname, { all: true, verbatim: true });
  return records.map((r) => r.address);
};

export const assertSafeWebhookUrl = async (
  rawUrl: string,
  options?: { allowDemoPlaceholder?: boolean; dnsResolver?: DnsResolver },
): Promise<
  | { ok: true; url: string; addresses: string[] }
  | { ok: false; code: "INVALID_WEBHOOK_URL" | "WEBHOOK_URL_BLOCKED"; message: string }
> => {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return {
      ok: false,
      code: "INVALID_WEBHOOK_URL",
      message: "Enter a valid HTTPS webhook URL.",
    };
  }
  if (parsed.protocol !== "https:") {
    return {
      ok: false,
      code: "INVALID_WEBHOOK_URL",
      message: "Webhook URL must use https://.",
    };
  }
  if (parsed.username || parsed.password) {
    return {
      ok: false,
      code: "INVALID_WEBHOOK_URL",
      message: "Webhook URL must not include embedded credentials.",
    };
  }
  if (options?.allowDemoPlaceholder && parsed.toString() === DEMO_WEBHOOK_URL) {
    return { ok: true, url: DEMO_WEBHOOK_URL, addresses: [] };
  }
  if (parsed.port && parsed.port !== "443" && parsed.port !== "8443") {
    return {
      ok: false,
      code: "WEBHOOK_URL_BLOCKED",
      message: "Only standard HTTPS ports (443, 8443) are allowed for webhooks.",
    };
  }

  const host = parsed.hostname
    .toLowerCase()
    .replace(/^\[|\]$/g, "")
    .replace(/\.+$/, "");
  if (
    !host ||
    host.includes("%") ||
    BLOCKED_HOSTNAMES.has(host) ||
    BLOCKED_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))
  ) {
    return {
      ok: false,
      code: "WEBHOOK_URL_BLOCKED",
      message: "Private or internal webhook addresses are not allowed.",
    };
  }

  if (isIP(host) !== 0) {
    if (isBlockedIpAddress(host)) {
      return {
        ok: false,
        code: "WEBHOOK_URL_BLOCKED",
        message: "Private or internal IP addresses are not allowed.",
      };
    }
    return { ok: true, url: parsed.toString(), addresses: [host] };
  }

  const resolve = options?.dnsResolver ?? defaultDnsResolver;
  let addresses: string[];
  try {
    addresses = await resolve(host);
  } catch {
    return {
      ok: false,
      code: "WEBHOOK_URL_BLOCKED",
      message: "Webhook hostname could not be resolved.",
    };
  }
  if (addresses.length === 0 || addresses.some(isBlockedIpAddress)) {
    return {
      ok: false,
      code: "WEBHOOK_URL_BLOCKED",
      message: "Webhook hostname resolves to a blocked private address.",
    };
  }
  return { ok: true, url: parsed.toString(), addresses };
};

const postPinnedHttps = (
  url: string,
  pinnedAddress: string,
  headers: Record<string, string>,
  body: string,
): Promise<{ status: number }> =>
  new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const cleanedIp = pinnedAddress.replace(/^\[|\]$/g, "");
    const family = isIP(cleanedIp);
    if (family !== 4 && family !== 6) {
      reject(new Error("INVALID_PINNED_IP"));
      return;
    }

    const req = httpsRequest(
      {
        protocol: "https:",
        hostname: parsed.hostname,
        port: parsed.port ? Number(parsed.port) : 443,
        path: `${parsed.pathname}${parsed.search}`,
        method: "POST",
        servername: parsed.hostname,
        rejectUnauthorized: true,
        headers: {
          ...headers,
          "content-length": String(Buffer.byteLength(body, "utf8")),
        },
        lookup: (_host, opts, cb) => {
          if (opts && opts.all) {
            cb(null, [{ address: cleanedIp, family }]);
          } else {
            cb(null, cleanedIp, family);
          }
        },
        timeout: WEBHOOK_TIMEOUT_MS,
      },
      (res) => {
        res.resume();
        resolve({ status: res.statusCode ?? 0 });
      },
    );

    req.on("timeout", () => {
      req.destroy(new Error("TIMEOUT"));
    });
    req.on("error", (err) => {
      reject(err);
    });
    req.write(body, "utf8");
    req.end();
  });

export interface SignedWebhookDeliveryOptions {
  ctx: typeof corge;
  url: string;
  secret: string;
  event: WebhookEventType | "webhook.test";
  payload: Record<string, unknown>;
  fetchImpl?: typeof fetch;
  dnsResolver?: DnsResolver;
  allowDemoPlaceholder?: boolean;
  maxAttempts?: number;
}

export const deliverSignedWebhook = async (
  opts: SignedWebhookDeliveryOptions,
): Promise<WebhookDeliveryRecord> => {
  const deliveryId = `dlv-${randomUUID().slice(0, 10)}`;
  const rawBody = JSON.stringify({
    deliveryId,
    event: opts.event,
    timestamp: new Date().toISOString(),
    data: opts.payload,
  });

  if (opts.allowDemoPlaceholder && opts.url === DEMO_WEBHOOK_URL) {
    return {
      id: deliveryId,
      event: opts.event,
      status: "delivered",
      httpStatus: 200,
      attemptCount: 1,
      deliveredAt: new Date().toISOString(),
    };
  }

  const maxAttempts = Math.max(1, Math.min(3, opts.maxAttempts ?? 3));
  let lastStatus: number | undefined;
  let lastError = "DELIVERY_FAILED";
  let attemptsMade = 0;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const safety = await assertSafeWebhookUrl(opts.url, {
      dnsResolver: opts.dnsResolver,
      allowDemoPlaceholder: opts.allowDemoPlaceholder,
    });
    if (!safety.ok) {
      return {
        id: deliveryId,
        event: opts.event,
        status: "failed",
        error: safety.code,
        attemptCount: attemptsMade,
        deliveredAt: new Date().toISOString(),
      };
    }

    const signedHeaders = opts.ctx.webhooks.signRequest(
      safety.url,
      "POST",
      rawBody,
      {
        preset: "timestamp-body",
        secret: opts.secret,
        timestampHeader: "X-LedgerTray-Timestamp",
        signatureHeader: "X-LedgerTray-Signature",
        signaturePrefix: "sha256=",
      },
    );

    const headers: Record<string, string> = {
      "content-type": "application/json",
      ...signedHeaders,
      "X-LedgerTray-Event": opts.event,
      "X-LedgerTray-Delivery-Id": deliveryId,
    };

    attemptsMade = attempt;
    try {
      let status: number;
      if (opts.fetchImpl) {
        const res = await opts.fetchImpl(safety.url, {
          method: "POST",
          redirect: "error",
          headers,
          body: rawBody,
          signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
        });
        status = res.status;
      } else {
        const pinnedIp = safety.addresses[0];
        if (!pinnedIp) {
          return {
            id: deliveryId,
            event: opts.event,
            status: "failed",
            error: "WEBHOOK_URL_BLOCKED",
            attemptCount: attemptsMade,
            deliveredAt: new Date().toISOString(),
          };
        }
        const pinned = await postPinnedHttps(safety.url, pinnedIp, headers, rawBody);
        status = pinned.status;
      }

      lastStatus = status;
      if (status >= 200 && status < 300) {
        return {
          id: deliveryId,
          event: opts.event,
          status: "delivered",
          httpStatus: status,
          attemptCount: attemptsMade,
          deliveredAt: new Date().toISOString(),
        };
      }
      if (status >= 300 && status < 400) {
        lastError = "REDIRECT_BLOCKED";
        break;
      }
      lastError = `HTTP ${status}`;
      if (status >= 400 && status < 500 && status !== 429) {
        break;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      const name = err instanceof Error ? err.name : "";
      if (name === "TimeoutError" || msg === "TIMEOUT") {
        lastError = "TIMEOUT";
      } else {
        lastError = "NETWORK_ERROR";
      }
    }

    if (attempt < maxAttempts) {
      const delay = RETRY_DELAYS_MS[attempt - 1] ?? 500;
      await new Promise((r) => setTimeout(r, delay));
    }
  }

  return {
    id: deliveryId,
    event: opts.event,
    status: "failed",
    httpStatus: lastStatus,
    error: lastError,
    attemptCount: attemptsMade,
    deliveredAt: new Date().toISOString(),
  };
};

export const buildInvoiceWebhookPayload = (
  invoice: StoredInvoice,
): Record<string, unknown> => ({
  invoiceId: invoice.id,
  invoiceNumber: invoice.invoiceNumber,
  vendorName: invoice.vendorName,
  supplierTaxId: invoice.supplierTaxId ?? "",
  currency: invoice.currency,
  subtotalMillis: invoice.subtotalMillis ?? invoice.amountMillis,
  taxRateBps: invoice.taxRateBps ?? 0,
  taxMillis: invoice.taxMillis ?? 0,
  amountMillis: invoice.amountMillis,
  invoiceDate: invoice.invoiceDate || invoice.dueDate,
  dueDate: invoice.dueDate,
  category: invoice.category,
  status: invoice.status,
  source: invoice.source,
  driveFileUrl: invoice.driveFileUrl ?? "",
});

export const dispatchWorkspaceWebhook = (
  ctx: typeof corge,
  input: {
    workspaceId: string;
    mode: "live" | "demo";
    event: WebhookEventType;
    invoice: StoredInvoice;
  },
): void => {
  const cfg = accountStore.getWebhookConfig(input.workspaceId);
  if (!cfg || !cfg.enabled || !cfg.url || !cfg.events.includes(input.event)) {
    return;
  }
  if (input.mode === "demo" && cfg.url !== DEMO_WEBHOOK_URL) {
    return;
  }
  const secret = accountStore.getDecryptedWebhookSecret(input.workspaceId);
  if (!secret) return;

  void (async () => {
    try {
      if (input.mode === "live") {
        const billing = await resolveWorkspaceBilling(ctx, input.workspaceId, "live");
        if (!billing.entitlements.outboundWebhooks) return;
      }
      const delivery = await deliverSignedWebhook({
        ctx,
        url: cfg.url,
        secret,
        event: input.event,
        payload: buildInvoiceWebhookPayload(input.invoice),
        allowDemoPlaceholder: input.mode === "demo",
      });
      accountStore.recordWebhookDelivery(input.workspaceId, delivery);
    } catch (err) {
      console.error("[outbound-webhooks] dispatch failed:", err);
    }
  })();
};

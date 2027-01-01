import { LRUCache } from "lru-cache";
import { isDeployedEnv } from "./demo-auth";

const buckets = new LRUCache<string, number[]>({
  max: 2000,
  ttl: 15 * 60 * 1000,
});

export const getClientIp = (c: {
  req: { header: (name: string) => string | undefined };
}): string => {
  if (process.env.TRUST_CLOUDFLARE_HEADERS === "true" || !isDeployedEnv()) {
    const cfIp = c.req.header("cf-connecting-ip")?.trim();
    if (cfIp) return cfIp;
  }
  const forwarded = c.req.header("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts.length > 0) {
      const parsedHops = Number.parseInt(process.env.TRUST_PROXY_HOPS ?? "1", 10);
      const hops = Number.isFinite(parsedHops) && parsedHops >= 1 ? parsedHops : 1;
      return parts[Math.max(0, parts.length - hops)]!;
    }
  }
  return "unknown";
};

export const isRateLimited = (
  key: string,
  max: number,
  windowMs: number,
): boolean => {
  const now = Date.now();
  const list = (buckets.get(key) ?? []).filter((ts) => now - ts < windowMs);
  if (list.length >= max) {
    buckets.set(key, list);
    return true;
  }
  list.push(now);
  buckets.set(key, list);
  return false;
};

export const resetRateLimits = (): void => {
  buckets.clear();
};

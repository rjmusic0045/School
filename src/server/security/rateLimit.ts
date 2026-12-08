import { env } from "../config/env";

/**
 * Fixed-window in-memory rate limiter.
 * Fine for a single instance; for horizontal scaling replace the Map with Redis
 * (INCR + EXPIRE) behind the same function signature.
 */
type Bucket = { count: number; resetAt: number };
const g = globalThis as unknown as { __rl?: Map<string, Bucket> };
const buckets: Map<string, Bucket> = (g.__rl ??= new Map());

export function rateLimit(key: string, limit: number, windowMs: number): { ok: boolean; retryAfterSec: number } {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    b = { count: 0, resetAt: now + windowMs };
    buckets.set(key, b);
  }
  b.count++;
  if (buckets.size > 50_000) {
    for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
  }
  return { ok: b.count <= limit, retryAfterSec: Math.ceil((b.resetAt - now) / 1000) };
}

/**
 * Client IP for rate limiting. X-Forwarded-For is client-controlled except for
 * the entries appended by our own proxies, so read from the right: with
 * TRUSTED_PROXY_HOPS=1 (Azure App Service front end) that is the last entry.
 * Spoofed values the client prepends are ignored.
 */
export function clientIp(req: Request): string {
  const hops = env.trustedProxyHops;
  const fwd = req.headers.get("x-forwarded-for");
  if (hops > 0 && fwd) {
    const parts = fwd.split(",").map((s) => s.trim()).filter(Boolean);
    const ip = parts[Math.max(0, parts.length - hops)];
    if (ip) return stripPort(ip);
  }
  return stripPort(req.headers.get("x-real-ip")?.trim() || "local");
}

/** Azure appends "ip:port" ("[v6]:port" for IPv6); a bare IPv6 address is kept as-is. */
function stripPort(ip: string): string {
  const v6 = /^\[([^\]]+)\](?::\d+)?$/.exec(ip);
  if (v6) return v6[1];
  const v4 = /^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/.exec(ip);
  return v4 ? v4[1] : ip;
}

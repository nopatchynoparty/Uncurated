import { Ratelimit, type Duration } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

// Rate limits are kept in Upstash Redis so they hold across every Vercel
// instance. Without Redis credentials (local dev, or before it's set up) we fall
// back to an in-memory counter, which only limits a single instance.

export interface Rule {
  limit: number;
  window: Duration;
}

export interface LimitResult {
  ok: boolean;
  /** Seconds until the caller may retry (only meaningful when ok is false). */
  retryAfter: number;
}

function getRedis(): Redis | null {
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  if (!url || !token) return null;
  return new Redis({ url, token });
}

const redis = getRedis();
let warnedNoRedis = false;

const limiters = new Map<string, Ratelimit>();

function getLimiter(rule: Rule): Ratelimit | null {
  if (!redis) return null;
  const id = `${rule.limit}/${rule.window}`;
  let limiter = limiters.get(id);
  if (!limiter) {
    limiter = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(rule.limit, rule.window),
      prefix: `rl:${id}`,
      // Remembers blocked keys in this instance so repeat offenders don't cost a Redis call.
      ephemeralCache: new Map(),
      // If Redis is slow, let the request through rather than stall the app.
      timeout: 1000,
    });
    limiters.set(id, limiter);
  }
  return limiter;
}

// ── In-memory fallback ──────────────────────────────────────────────────────

const UNIT_MS: Record<string, number> = { ms: 1, s: 1_000, m: 60_000, h: 3_600_000, d: 86_400_000 };

function windowMs(window: Duration): number {
  const [n, unit] = window.split(" ");
  return Number(n) * (UNIT_MS[unit] ?? 1_000);
}

const memory = new Map<string, { count: number; reset: number }>();

function limitInMemory(key: string, rule: Rule): LimitResult {
  const now = Date.now();
  const k = `${rule.limit}/${rule.window}:${key}`;
  const entry = memory.get(k);
  if (!entry || now > entry.reset) {
    memory.set(k, { count: 1, reset: now + windowMs(rule.window) });
    return { ok: true, retryAfter: 0 };
  }
  if (entry.count >= rule.limit) {
    return { ok: false, retryAfter: Math.ceil((entry.reset - now) / 1000) };
  }
  entry.count++;
  return { ok: true, retryAfter: 0 };
}

// ── Public API ──────────────────────────────────────────────────────────────

/**
 * Checks `key` against every rule. Fails if any rule is exceeded, reporting the
 * longest wait. If Redis errors, falls back to the in-memory counter.
 */
export async function checkLimits(key: string, rules: Rule[]): Promise<LimitResult> {
  if (!redis && !warnedNoRedis) {
    warnedNoRedis = true;
    console.warn("Rate limiting: no Upstash Redis credentials, using per-instance memory.");
  }

  const results = await Promise.all(
    rules.map(async (rule): Promise<LimitResult> => {
      const limiter = getLimiter(rule);
      if (!limiter) return limitInMemory(key, rule);
      try {
        const r = await limiter.limit(key);
        return { ok: r.success, retryAfter: Math.max(1, Math.ceil((r.reset - Date.now()) / 1000)) };
      } catch (err) {
        console.error("Rate limiting: Redis error, using memory fallback", err);
        return limitInMemory(key, rule);
      }
    }),
  );

  const blocked = results.filter((r) => !r.ok);
  if (blocked.length === 0) return { ok: true, retryAfter: 0 };
  return { ok: false, retryAfter: Math.max(...blocked.map((r) => r.retryAfter)) };
}

/**
 * The part of an address to count requests by. One IPv6 connection usually
 * controls a whole /64 block, so counting full addresses would be easy to dodge.
 */
export function ipKey(ip: string): string {
  const addr = ip.toLowerCase().split("%")[0];
  if (!addr.includes(":")) return addr;
  const mapped = addr.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return mapped[1];
  const [head, tail] = addr.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const gap = tail === undefined ? 0 : Math.max(0, 8 - left.length - right.length);
  const groups = [...left, ...Array<string>(gap).fill("0"), ...right];
  return groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":") + "::/64";
}

export function tooManyRequests(retryAfter: number, message = "Too many requests. Please wait a minute and try again."): Response {
  return Response.json(
    { error: message },
    { status: 429, headers: { "Retry-After": String(retryAfter) } },
  );
}

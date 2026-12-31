import type { WaitlistRateLimitResult, WaitlistRateLimiter } from "./types";

export const WAITLIST_RATE_LIMIT_POINTS = 5;
export const WAITLIST_RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;

export type WaitlistRateLimiterOptions = {
  points?: number;
  windowMs?: number;
  now?: () => number;
};

/**
 * Process-local waitlist limiter. Independent of Redis / global API limiter.
 * Default: 5 join attempts per client key per 10 minutes.
 */
export function createWaitlistRateLimiter(
  options: WaitlistRateLimiterOptions = {},
): WaitlistRateLimiter {
  const points = options.points ?? WAITLIST_RATE_LIMIT_POINTS;
  const windowMs = options.windowMs ?? WAITLIST_RATE_LIMIT_WINDOW_MS;
  const now = options.now ?? Date.now;
  const buckets = new Map<string, number[]>();

  return {
    consume(key: string): WaitlistRateLimitResult {
      const t = now();
      const windowStart = t - windowMs;
      const hits = (buckets.get(key) ?? []).filter(
        (stamp) => stamp > windowStart,
      );
      if (hits.length >= points) {
        const retryAfterSec = Math.max(
          1,
          Math.ceil((hits[0]! + windowMs - t) / 1000),
        );
        return { ok: false, retryAfterSec };
      }
      hits.push(t);
      buckets.set(key, hits);
      return { ok: true };
    },
  };
}

let defaultLimiter: WaitlistRateLimiter | null = null;

export function getWaitlistRateLimiter(): WaitlistRateLimiter {
  if (!defaultLimiter) defaultLimiter = createWaitlistRateLimiter();
  return defaultLimiter;
}

/** Test helper. Production code should not call this. */
export function resetWaitlistRateLimiter(): void {
  defaultLimiter = createWaitlistRateLimiter();
}

export function waitlistClientKey(headers: Headers): string {
  const cfIp = headers.get("cf-connecting-ip");
  const realIp = headers.get("x-real-ip");
  const forwarded = headers.get("x-forwarded-for");
  const forwardedIp = forwarded
    ? forwarded
        .split(",")
        .map((part) => part.trim())
        .find(Boolean)
    : undefined;
  const ip = cfIp || realIp || forwardedIp || "unknown";
  const userAgent = headers.get("user-agent") || "unknown";
  return `${ip}|${userAgent.slice(0, 120)}`;
}

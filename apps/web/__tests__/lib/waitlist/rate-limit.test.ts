import { describe, it, expect } from "vitest";
import {
  WAITLIST_RATE_LIMIT_POINTS,
  createWaitlistRateLimiter,
  waitlistClientKey,
} from "@/lib/waitlist/rate-limit";

describe("waitlist rate limit", () => {
  it("allows up to the point cap then returns 429-shaped failure", () => {
    const limiter = createWaitlistRateLimiter({
      points: WAITLIST_RATE_LIMIT_POINTS,
      windowMs: 60_000,
      now: () => 1_000_000,
    });

    for (let i = 0; i < WAITLIST_RATE_LIMIT_POINTS; i += 1) {
      expect(limiter.consume("ip|ua").ok).toBe(true);
    }

    const blocked = limiter.consume("ip|ua");
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.retryAfterSec).toBeGreaterThan(0);
    }
  });

  it("isolates keys so a second client is not blocked", () => {
    const limiter = createWaitlistRateLimiter({
      points: 1,
      windowMs: 60_000,
      now: () => 1_000_000,
    });
    expect(limiter.consume("a").ok).toBe(true);
    expect(limiter.consume("a").ok).toBe(false);
    expect(limiter.consume("b").ok).toBe(true);
  });

  it("resets after the window elapses", () => {
    let now = 0;
    const limiter = createWaitlistRateLimiter({
      points: 1,
      windowMs: 1_000,
      now: () => now,
    });
    expect(limiter.consume("k").ok).toBe(true);
    expect(limiter.consume("k").ok).toBe(false);
    now = 1_001;
    expect(limiter.consume("k").ok).toBe(true);
  });

  it("keys by forwarded IP and user-agent, not Authorization", () => {
    const headers = new Headers({
      "x-forwarded-for": "203.0.113.9, 10.0.0.1",
      "user-agent": "WaitlistTest/1.0",
      authorization: "Bearer rotate-me",
    });
    expect(waitlistClientKey(headers)).toBe("203.0.113.9|WaitlistTest/1.0");
  });
});

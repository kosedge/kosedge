import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/cache/redis", () => ({
  getRedisClient: () => null,
}));

import {
  DELETE_REAUTH_PER_IP,
  DELETE_REAUTH_PER_USER,
  DELETE_REAUTH_SHARED_ENV,
  DELETE_REAUTH_SHARED_TIMEOUT_MS,
  DELETE_REAUTH_WINDOW_MS,
  createRedisDeleteReauthStore,
  hashDeleteReauthKey,
  isDeleteReauthSharedLimiterEnabled,
  resetDeleteReauthLimiterForTests,
  setDeleteReauthSharedStoreForTests,
  takeDeleteReauthAttempt,
  type DeleteReauthSharedStore,
} from "@/lib/auth/delete-reauth-limit";

const originalSharedFlag = process.env[DELETE_REAUTH_SHARED_ENV];

function restoreSharedFlag() {
  if (originalSharedFlag === undefined) {
    delete process.env[DELETE_REAUTH_SHARED_ENV];
  } else {
    process.env[DELETE_REAUTH_SHARED_ENV] = originalSharedFlag;
  }
}

/** Atomic in-memory store with a small delay so overlapping calls would race without the chain. */
function createAtomicMockStore(): DeleteReauthSharedStore {
  const hits = new Map<string, number[]>();
  let chain = Promise.resolve();
  return {
    take(key, limit, windowMs) {
      const run = async () => {
        await new Promise((r) => setTimeout(r, 5));
        const now = Date.now();
        const prior = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
        if (prior.length >= limit) {
          hits.set(key, prior);
          return false;
        }
        prior.push(now);
        hits.set(key, prior);
        return true;
      };
      const next = chain.then(run, run);
      chain = next.then(
        () => undefined,
        () => undefined,
      );
      return next;
    },
  };
}

describe("takeDeleteReauthAttempt", () => {
  beforeEach(() => {
    restoreSharedFlag();
    resetDeleteReauthLimiterForTests();
  });

  afterEach(() => {
    restoreSharedFlag();
    resetDeleteReauthLimiterForTests();
  });

  describe("default in-memory mode", () => {
    it("allows five attempts per user then rejects", async () => {
      for (let i = 0; i < DELETE_REAUTH_PER_USER; i += 1) {
        expect(await takeDeleteReauthAttempt("user-1", `ip-${i}`)).toBe(true);
      }
      expect(await takeDeleteReauthAttempt("user-1", "ip-last")).toBe(false);
    });

    it("allows twenty attempts per IP then rejects", async () => {
      for (let i = 0; i < DELETE_REAUTH_PER_IP; i += 1) {
        expect(await takeDeleteReauthAttempt(`user-${i}`, "10.0.0.8")).toBe(
          true,
        );
      }
      expect(await takeDeleteReauthAttempt("user-other", "10.0.0.8")).toBe(
        false,
      );
    });

    it("ignores an injected shared store when the flag is unset", async () => {
      let called = 0;
      setDeleteReauthSharedStoreForTests({
        async take() {
          called += 1;
          return false;
        },
      });
      delete process.env[DELETE_REAUTH_SHARED_ENV];
      expect(await takeDeleteReauthAttempt("user-default", "10.1.1.1")).toBe(
        true,
      );
      expect(called).toBe(0);
    });

    it.each(["TRUE", "True", " true ", "yes", "1"] as const)(
      "keeps in-memory mode when the flag is %j",
      async (value) => {
        process.env[DELETE_REAUTH_SHARED_ENV] = value;
        expect(isDeleteReauthSharedLimiterEnabled()).toBe(false);
        let called = 0;
        setDeleteReauthSharedStoreForTests({
          async take() {
            called += 1;
            return false;
          },
        });
        expect(await takeDeleteReauthAttempt("user-flag", "10.2.2.2")).toBe(
          true,
        );
        expect(called).toBe(0);
      },
    );

    it("keeps in-memory mode when the flag is unset", async () => {
      delete process.env[DELETE_REAUTH_SHARED_ENV];
      expect(isDeleteReauthSharedLimiterEnabled()).toBe(false);
    });

    it("enables shared mode only for exact true", async () => {
      process.env[DELETE_REAUTH_SHARED_ENV] = "true";
      expect(isDeleteReauthSharedLimiterEnabled()).toBe(true);
      let called = 0;
      setDeleteReauthSharedStoreForTests({
        async take() {
          called += 1;
          return true;
        },
      });
      expect(await takeDeleteReauthAttempt("user-on", "10.3.3.3")).toBe(true);
      expect(called).toBe(2);
    });
  });

  describe("shared mode (mocked store)", () => {
    beforeEach(() => {
      process.env[DELETE_REAUTH_SHARED_ENV] = "true";
    });

    it("enforces the same per-user and per-IP caps", async () => {
      setDeleteReauthSharedStoreForTests(createAtomicMockStore());
      for (let i = 0; i < DELETE_REAUTH_PER_USER; i += 1) {
        expect(await takeDeleteReauthAttempt("user-s", `ip-s-${i}`)).toBe(true);
      }
      expect(await takeDeleteReauthAttempt("user-s", "ip-s-last")).toBe(false);

      resetDeleteReauthLimiterForTests();
      process.env[DELETE_REAUTH_SHARED_ENV] = "true";
      setDeleteReauthSharedStoreForTests(createAtomicMockStore());
      for (let i = 0; i < DELETE_REAUTH_PER_IP; i += 1) {
        expect(await takeDeleteReauthAttempt(`user-sip-${i}`, "10.9.9.9")).toBe(
          true,
        );
      }
      expect(await takeDeleteReauthAttempt("user-sip-x", "10.9.9.9")).toBe(
        false,
      );
    });

    it("stores hashed keys only, never raw user id or IP", async () => {
      const seen: string[] = [];
      setDeleteReauthSharedStoreForTests({
        async take(key) {
          seen.push(key);
          return true;
        },
      });
      const userId = "user-raw-identifier";
      const ip = "203.0.113.50";
      expect(await takeDeleteReauthAttempt(userId, ip)).toBe(true);
      expect(seen).toEqual([
        hashDeleteReauthKey("user", userId),
        hashDeleteReauthKey("ip", ip),
      ]);
      expect(seen.some((k) => k.includes(userId) || k.includes(ip))).toBe(
        false,
      );
      expect(seen.every((k) => k.startsWith("drl:"))).toBe(true);
    });

    it("does not over-allow concurrent user attempts", async () => {
      setDeleteReauthSharedStoreForTests(createAtomicMockStore());
      const results = await Promise.all(
        Array.from({ length: 12 }, (_, i) =>
          takeDeleteReauthAttempt("user-conc", `203.0.113.${i + 1}`),
        ),
      );
      expect(results.filter(Boolean)).toHaveLength(DELETE_REAUTH_PER_USER);
      expect(results.filter((ok) => !ok)).toHaveLength(
        12 - DELETE_REAUTH_PER_USER,
      );
    });

    it("fail-closes when the shared store throws", async () => {
      setDeleteReauthSharedStoreForTests({
        async take() {
          throw new Error("store unavailable");
        },
      });
      expect(await takeDeleteReauthAttempt("user-fail", "10.0.0.1")).toBe(
        false,
      );
    });

    it("fail-closes when the shared store times out", async () => {
      setDeleteReauthSharedStoreForTests({
        take() {
          return new Promise(() => undefined);
        },
      });
      const started = Date.now();
      expect(await takeDeleteReauthAttempt("user-to", "10.0.0.2")).toBe(false);
      expect(Date.now() - started).toBeGreaterThanOrEqual(
        DELETE_REAUTH_SHARED_TIMEOUT_MS,
      );
      expect(Date.now() - started).toBeLessThan(
        DELETE_REAUTH_SHARED_TIMEOUT_MS + 400,
      );
    });

    it("fail-closes when shared mode is on and no store is available", async () => {
      setDeleteReauthSharedStoreForTests(null);
      expect(await takeDeleteReauthAttempt("user-none", "10.0.0.3")).toBe(
        false,
      );
    });

    it("does not deny the first attempt solely because Redis status is wait", async () => {
      const rlflxIncr = vi.fn(async () => [1, DELETE_REAUTH_WINDOW_MS]);
      const client = {
        status: "wait",
        defineCommand: vi.fn(),
        // RateLimiterRedis._upsert always calls multi() before the Lua incr.
        multi: vi.fn(() => ({})),
        rlflxIncr,
      };
      setDeleteReauthSharedStoreForTests(createRedisDeleteReauthStore(client));
      expect(await takeDeleteReauthAttempt("user-wait", "10.0.0.9")).toBe(true);
      expect(rlflxIncr).toHaveBeenCalled();
    });
  });
});

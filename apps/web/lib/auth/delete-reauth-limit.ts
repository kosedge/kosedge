import { createHash } from "node:crypto";
import { RateLimiterRedis } from "rate-limiter-flexible";
import { createMemoryIssueRateLimiter } from "@/lib/auth/account-lifecycle-store";
import { getRedisClient } from "@/lib/cache/redis";

/**
 * Default: in-memory, per-instance (not shared across serverless instances).
 * IP keys are supplied by readTrustedClientIp, which prefers x-real-ip.
 * The binding limit is per-user 5 / 15m; the per-IP cap is a secondary bound.
 * Shared counting is off unless DELETE_REAUTH_SHARED_LIMITER is exactly "true".
 */

/** Every delete-reauth attempt per session user per window. */
export const DELETE_REAUTH_PER_USER = 5;

/** Every delete-reauth attempt per IP per window. */
export const DELETE_REAUTH_PER_IP = 20;

export const DELETE_REAUTH_WINDOW_MS = 15 * 60 * 1000;

/** Exact string "true" enables shared counting. Unset/any other value = in-memory. */
export const DELETE_REAUTH_SHARED_ENV = "DELETE_REAUTH_SHARED_LIMITER";

/** Fail closed if the shared store does not answer within this window. */
export const DELETE_REAUTH_SHARED_TIMEOUT_MS = 250;

/**
 * Atomic shared counter. `key` is already hashed/pseudonymous.
 * Resolves true when a slot was consumed; false when the window is exhausted.
 * Rejects on store failure (caller fail-closes).
 */
export type DeleteReauthSharedStore = {
  take(key: string, limit: number, windowMs: number): Promise<boolean>;
};

let limiter = createMemoryIssueRateLimiter();
let injectedSharedStore: DeleteReauthSharedStore | null = null;
let redisSharedStore: DeleteReauthSharedStore | null | undefined;

export function isDeleteReauthSharedLimiterEnabled(): boolean {
  return process.env.DELETE_REAUTH_SHARED_LIMITER === "true";
}

export function resetDeleteReauthLimiterForTests(): void {
  limiter = createMemoryIssueRateLimiter();
  injectedSharedStore = null;
  redisSharedStore = undefined;
}

export function setDeleteReauthSharedStoreForTests(
  store: DeleteReauthSharedStore | null,
): void {
  injectedSharedStore = store;
  redisSharedStore = undefined;
}

/** SHA-256 of kind+value. Shared store keys never include raw user ids or IPs. */
export function hashDeleteReauthKey(
  kind: "user" | "ip",
  value: string,
): string {
  const digest = createHash("sha256")
    .update(`delete-reauth:${kind}:${value}`)
    .digest("hex");
  return `drl:${kind}:${digest}`;
}

function isLimiterRejection(err: unknown): boolean {
  return Boolean(err && typeof err === "object" && "remainingPoints" in err);
}

/**
 * Reuses the Redis client + RateLimiterRedis stack from
 * `lib/security/rate-limit.ts`. No new dependency. Instantiated only when
 * shared mode is on and no test store is injected.
 * Does not set rejectIfRedisNotReady (same as rate-limit.ts) so a lazyConnect
 * client in `wait` can connect on the first command. The 250ms timeout still
 * fail-closes.
 */
export function createRedisDeleteReauthStore(
  client: object,
): DeleteReauthSharedStore {
  const byLimit = new Map<string, RateLimiterRedis>();
  function limiterFor(limit: number, windowMs: number): RateLimiterRedis {
    const id = `${limit}:${windowMs}`;
    const existing = byLimit.get(id);
    if (existing) return existing;
    const created = new RateLimiterRedis({
      storeClient: client,
      keyPrefix: `rl:drl:${limit}`,
      points: limit,
      duration: Math.ceil(windowMs / 1000),
    });
    byLimit.set(id, created);
    return created;
  }

  return {
    async take(key, limit, windowMs) {
      try {
        await limiterFor(limit, windowMs).consume(key);
        return true;
      } catch (err) {
        if (isLimiterRejection(err)) return false;
        throw err;
      }
    },
  };
}

function createRedisSharedStore(): DeleteReauthSharedStore | null {
  const client = getRedisClient();
  if (!client) return null;
  return createRedisDeleteReauthStore(client);
}

function resolveSharedStore(): DeleteReauthSharedStore | null {
  if (injectedSharedStore) return injectedSharedStore;
  if (redisSharedStore !== undefined) return redisSharedStore;
  redisSharedStore = createRedisSharedStore();
  return redisSharedStore;
}

async function takeShared(
  store: DeleteReauthSharedStore,
  key: string,
  limit: number,
  windowMs: number,
): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      store.take(key, limit, windowMs),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error("delete-reauth shared store timeout"));
        }, DELETE_REAUTH_SHARED_TIMEOUT_MS);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Consume one delete-reauth slot before bcrypt.
 * Returns false when the user or IP window is exhausted.
 * Shared mode (opt-in) fail-closes on missing/failed/timed-out store.
 */
export async function takeDeleteReauthAttempt(
  userId: string,
  ip: string,
): Promise<boolean> {
  if (!isDeleteReauthSharedLimiterEnabled()) {
    const userOk = limiter.take(
      `delete-reauth:user:${userId}`,
      DELETE_REAUTH_PER_USER,
      DELETE_REAUTH_WINDOW_MS,
    );
    if (!userOk) return false;
    return limiter.take(
      `delete-reauth:ip:${ip}`,
      DELETE_REAUTH_PER_IP,
      DELETE_REAUTH_WINDOW_MS,
    );
  }

  const store = resolveSharedStore();
  if (!store) return false;

  try {
    const userOk = await takeShared(
      store,
      hashDeleteReauthKey("user", userId),
      DELETE_REAUTH_PER_USER,
      DELETE_REAUTH_WINDOW_MS,
    );
    if (!userOk) return false;
    return await takeShared(
      store,
      hashDeleteReauthKey("ip", ip),
      DELETE_REAUTH_PER_IP,
      DELETE_REAUTH_WINDOW_MS,
    );
  } catch {
    return false;
  }
}

import { createMemoryIssueRateLimiter } from "@/lib/auth/account-lifecycle-store";

/**
 * In-memory, per-instance limiter (not shared across serverless instances).
 * IP keys are supplied by readTrustedClientIp, which prefers x-real-ip.
 * The binding limit is per-user 5 / 15m; the per-IP cap is a secondary bound.
 */

/** Failed delete-reauth attempts per session user per window. */
export const DELETE_REAUTH_PER_USER = 5;

/** Failed delete-reauth attempts per IP per window. */
export const DELETE_REAUTH_PER_IP = 20;

export const DELETE_REAUTH_WINDOW_MS = 15 * 60 * 1000;

let limiter = createMemoryIssueRateLimiter();

export function resetDeleteReauthLimiterForTests(): void {
  limiter = createMemoryIssueRateLimiter();
}

/**
 * Consume one delete-reauth slot before bcrypt.
 * Returns false when the user or IP window is exhausted.
 */
export function takeDeleteReauthAttempt(userId: string, ip: string): boolean {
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

import { createHash, randomBytes } from "node:crypto";
import { secretsEqual } from "@/lib/auth/secret-compare";

export const ACCOUNT_TOKEN_PURPOSE = {
  PASSWORD_RESET: "PASSWORD_RESET",
  EMAIL_VERIFICATION: "EMAIL_VERIFICATION",
} as const;

export type AccountTokenPurpose =
  (typeof ACCOUNT_TOKEN_PURPOSE)[keyof typeof ACCOUNT_TOKEN_PURPOSE];

/** Password-reset links expire in 1 hour. */
export const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;

/** Email-verification links expire in 24 hours. */
export const EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;

/** Issuance: 3 requests per email per 15 minutes. */
export const ISSUE_RATE_LIMIT_PER_EMAIL = 3;
export const ISSUE_RATE_WINDOW_MS = 15 * 60 * 1000;

/** Issuance: 10 requests per IP per 15 minutes (across both purposes). */
export const ISSUE_RATE_LIMIT_PER_IP = 10;

export const ENUMERATION_SAFE_MESSAGE = {
  passwordResetRequest:
    "If an account exists for that email, we sent reset instructions.",
  emailVerificationRequest:
    "If an account exists for that email, we sent a verification link.",
  tokenInvalid: "This link is invalid or has expired.",
  tooManyRequests: "Too many requests. Please try again later.",
  passwordResetSuccess: "Your password has been updated.",
  emailVerified: "Your email has been verified.",
} as const;

export type StoredAccountToken = {
  id: string;
  purpose: AccountTokenPurpose;
  email: string;
  userId: string | null;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  createdAt: Date;
};

export function normalizeAccountEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function generateRawAccountToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashAccountToken(rawToken: string): string {
  return createHash("sha256").update(rawToken, "utf8").digest("hex");
}

export function accountTokenHashesEqual(left: string, right: string): boolean {
  return secretsEqual(left, right);
}

/**
 * All failure modes collapse to one reason so callers cannot distinguish
 * missing / expired / already-used tokens.
 */
export function accountTokenConsumeBlockReason(
  token: StoredAccountToken | null | undefined,
  now: Date,
  purpose: AccountTokenPurpose,
): "invalid" | null {
  if (!token) return "invalid";
  if (token.purpose !== purpose) return "invalid";
  if (token.usedAt) return "invalid";
  if (token.expiresAt.getTime() <= now.getTime()) return "invalid";
  return null;
}

export function ttlMsForPurpose(purpose: AccountTokenPurpose): number {
  return purpose === ACCOUNT_TOKEN_PURPOSE.PASSWORD_RESET
    ? PASSWORD_RESET_TTL_MS
    : EMAIL_VERIFICATION_TTL_MS;
}

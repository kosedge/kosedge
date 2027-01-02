/**
 * Stripe billing config. Reads env var NAMES only; never logs values.
 *
 * Test-mode is the default. Live keys are refused unless STRIPE_LIVE_ENABLED
 * is the exact server string "true" (owner CLEAR). Missing config fails closed.
 *
 * Webhook endpoint API version (Dashboard) must equal the pinned
 * `2026-12-16.endive` (`STRIPE_API_VERSION` in stripe.ts) before live.
 * This process does not call Stripe to read or set that version.
 */

export class BillingConfigError extends Error {
  readonly code: string;

  constructor(message: string, code = "BILLING_NOT_CONFIGURED") {
    super(message);
    this.name = "BillingConfigError";
    this.code = code;
  }
}

function readEnv(name: string): string | undefined {
  const raw = process.env[name];
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function isStripeLiveEnabled(): boolean {
  const raw = process.env.STRIPE_LIVE_ENABLED;
  if (typeof raw !== "string") return false;
  return raw.trim().toLowerCase() === "true";
}

export function getStripeWebhookSecret(): string {
  const secret = readEnv("STRIPE_WEBHOOK_SECRET");
  if (!secret) {
    throw new BillingConfigError(
      "STRIPE_WEBHOOK_SECRET is not configured",
      "WEBHOOK_SECRET_MISSING",
    );
  }
  return secret;
}

export function getStripeSecretKey(): string {
  const key = readEnv("STRIPE_SECRET_KEY");
  if (!key) {
    throw new BillingConfigError(
      "STRIPE_SECRET_KEY is not configured",
      "SECRET_KEY_MISSING",
    );
  }

  const live = key.startsWith("sk_live_");
  const test = key.startsWith("sk_test_");
  if (!live && !test) {
    throw new BillingConfigError(
      "STRIPE_SECRET_KEY has an unexpected prefix",
      "SECRET_KEY_INVALID",
    );
  }
  if (live && !isStripeLiveEnabled()) {
    throw new BillingConfigError(
      "Live Stripe keys are locked until STRIPE_LIVE_ENABLED is exactly true",
      "LIVE_KEY_LOCKED",
    );
  }
  return key;
}

/** Default 3 days. Owner decision — override via STRIPE_GRACE_PERIOD_DAYS. */
export const DEFAULT_GRACE_PERIOD_DAYS = 3;

export function getGracePeriodDays(): number {
  const raw = readEnv("STRIPE_GRACE_PERIOD_DAYS");
  if (!raw) return DEFAULT_GRACE_PERIOD_DAYS;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 30) {
    return DEFAULT_GRACE_PERIOD_DAYS;
  }
  return parsed;
}

function vercelEnvRequiresConfiguredOrigin(): boolean {
  const vercelEnv = readEnv("VERCEL_ENV");
  return vercelEnv === "production" || vercelEnv === "preview";
}

export function getBillingOrigin(): string {
  const authUrl = readEnv("AUTH_URL");
  if (authUrl) return authUrl.replace(/\/$/, "");
  const siteUrl = readEnv("SITE_URL");
  if (siteUrl) return siteUrl.replace(/\/$/, "");
  if (
    process.env.NODE_ENV === "production" ||
    vercelEnvRequiresConfiguredOrigin()
  ) {
    throw new BillingConfigError(
      "AUTH_URL or SITE_URL is required in production",
      "ORIGIN_MISSING",
    );
  }
  return "http://localhost:3000";
}

export function isBillingCheckoutConfigured(): boolean {
  try {
    getStripeSecretKey();
    return true;
  } catch {
    return false;
  }
}

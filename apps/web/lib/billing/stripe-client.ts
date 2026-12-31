import "server-only";

import Stripe from "stripe";
import { BILLING_ENV } from "@/lib/billing/env-names";
import {
  BillingConfigError,
  StripeWebhookSignatureError,
} from "@/lib/billing/errors";

const TEST_SECRET_PREFIX = "sk_test_";

export function isStripeTestSecret(
  value: string | undefined | null,
): value is string {
  return typeof value === "string" && value.startsWith(TEST_SECRET_PREFIX);
}

export function readStripeSecretKey(): string | undefined {
  const raw = process.env[BILLING_ENV.STRIPE_SECRET_KEY];
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function readStripeWebhookSecret(): string | undefined {
  const raw = process.env[BILLING_ENV.STRIPE_WEBHOOK_SECRET];
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Test-mode Stripe client only. Live keys (sk_live_) are refused.
 * Does not log the key value.
 */
export function getStripeClient(): Stripe {
  const key = readStripeSecretKey();
  if (!isStripeTestSecret(key)) {
    throw new BillingConfigError(
      "Stripe is test-mode only; set STRIPE_SECRET_KEY to a test-mode key",
    );
  }
  return new Stripe(key, {
    maxNetworkRetries: 1,
    timeout: 15_000,
  });
}

export function verifyStripeWebhookEvent(
  payload: string | Buffer,
  signature: string | null,
): Stripe.Event {
  const secret = readStripeWebhookSecret();
  if (!secret) {
    throw new BillingConfigError("STRIPE_WEBHOOK_SECRET is not set");
  }
  if (!signature) {
    throw new StripeWebhookSignatureError("Missing stripe-signature header");
  }
  try {
    return Stripe.webhooks.constructEvent(payload, signature, secret);
  } catch {
    throw new StripeWebhookSignatureError();
  }
}

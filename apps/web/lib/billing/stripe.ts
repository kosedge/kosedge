import Stripe from "stripe";
import { getStripeSecretKey } from "@/lib/billing/config";

/**
 * Pinned to this Stripe Node SDK's LatestApiVersion. Charge.invoice is absent.
 *
 * Launch prereq: the Stripe Dashboard webhook endpoint API version must equal
 * `2026-12-16.endive` before live. Do not call Stripe to inspect or set it.
 */
export const STRIPE_API_VERSION = "2026-12-16.endive" as const;

/**
 * Stripe SDK client. Does not call the network until a method is invoked.
 * Tests must mock this module or use sk_test_ placeholders — never live keys.
 */
let cached: Stripe | undefined;
let webhookCached: Stripe | undefined;

function createClient(key: string): Stripe {
  return new Stripe(key, {
    apiVersion: STRIPE_API_VERSION,
    typescript: true,
    appInfo: { name: "Kos Edge", url: "https://www.kosedge.com" },
  });
}

export function getStripe(): Stripe {
  const key = getStripeSecretKey();
  if (cached) return cached;
  cached = createClient(key);
  return cached;
}

/**
 * Signature verification does not call Stripe's HTTP API. If STRIPE_SECRET_KEY
 * is unset, use a test-mode placeholder so constructEventAsync still runs.
 * If a live key is present, getStripe() still enforces STRIPE_LIVE_ENABLED.
 */
export function getStripeWebhookClient(): Stripe {
  const raw = process.env.STRIPE_SECRET_KEY;
  if (typeof raw === "string" && raw.trim().length > 0) {
    return getStripe();
  }
  if (!webhookCached) {
    webhookCached = createClient("sk_test_webhook_verify_only");
  }
  return webhookCached;
}

/** Test-only: drop the cached client after env changes. */
export function resetStripeClientForTests(): void {
  cached = undefined;
  webhookCached = undefined;
}

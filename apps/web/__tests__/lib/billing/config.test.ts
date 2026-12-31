import { afterEach, describe, expect, it } from "vitest";
import {
  BillingConfigError,
  DEFAULT_GRACE_PERIOD_DAYS,
  getGracePeriodDays,
  getStripeSecretKey,
  getStripeWebhookSecret,
  isStripeLiveEnabled,
} from "@/lib/billing/config";
import { DISPLAY_PRICE_UNSET, getPublicPlans } from "@/lib/billing/plans";

const KEYS = [
  "STRIPE_SECRET_KEY",
  "STRIPE_WEBHOOK_SECRET",
  "STRIPE_LIVE_ENABLED",
  "STRIPE_GRACE_PERIOD_DAYS",
  "STRIPE_PRICE_WEEKLY",
  "STRIPE_PRICE_MONTHLY",
  "STRIPE_PRICE_YEARLY",
  "KOS_PRO_DISPLAY_PRICE_MONTHLY",
] as const;

const originals: Record<string, string | undefined> = {};

function snapshotEnv() {
  for (const key of KEYS) originals[key] = process.env[key];
}

function restoreEnv() {
  for (const key of KEYS) {
    if (originals[key] === undefined) delete process.env[key];
    else process.env[key] = originals[key];
  }
}

describe("billing config (fail-closed, env names only)", () => {
  snapshotEnv();
  afterEach(restoreEnv);

  it("rejects missing webhook secret", () => {
    delete process.env.STRIPE_WEBHOOK_SECRET;
    expect(() => getStripeWebhookSecret()).toThrow(BillingConfigError);
  });

  it("rejects missing secret key", () => {
    delete process.env.STRIPE_SECRET_KEY;
    expect(() => getStripeSecretKey()).toThrow(BillingConfigError);
  });

  it("locks live keys unless STRIPE_LIVE_ENABLED is exactly true", () => {
    process.env.STRIPE_SECRET_KEY = "sk_live_placeholder_not_real";
    delete process.env.STRIPE_LIVE_ENABLED;
    expect(() => getStripeSecretKey()).toThrow(/Live Stripe keys are locked/);

    process.env.STRIPE_LIVE_ENABLED = "yes";
    expect(isStripeLiveEnabled()).toBe(false);
    expect(() => getStripeSecretKey()).toThrow(BillingConfigError);

    process.env.STRIPE_LIVE_ENABLED = "true";
    expect(isStripeLiveEnabled()).toBe(true);
    expect(getStripeSecretKey()).toBe("sk_live_placeholder_not_real");
  });

  it("accepts test-mode secret keys", () => {
    process.env.STRIPE_SECRET_KEY = "sk_test_placeholder_not_real";
    delete process.env.STRIPE_LIVE_ENABLED;
    expect(getStripeSecretKey()).toBe("sk_test_placeholder_not_real");
  });

  it("defaults grace period and ignores garbage", () => {
    delete process.env.STRIPE_GRACE_PERIOD_DAYS;
    expect(getGracePeriodDays()).toBe(DEFAULT_GRACE_PERIOD_DAYS);
    process.env.STRIPE_GRACE_PERIOD_DAYS = "nope";
    expect(getGracePeriodDays()).toBe(DEFAULT_GRACE_PERIOD_DAYS);
    process.env.STRIPE_GRACE_PERIOD_DAYS = "7";
    expect(getGracePeriodDays()).toBe(7);
  });

  it("does not hardcode display prices; IDs come from env", () => {
    delete process.env.STRIPE_PRICE_MONTHLY;
    delete process.env.KOS_PRO_DISPLAY_PRICE_MONTHLY;
    const plans = getPublicPlans();
    const monthly = plans.find((p) => p.id === "monthly");
    expect(monthly?.displayPrice).toBe(DISPLAY_PRICE_UNSET);
    expect(monthly?.checkoutReady).toBe(false);
    expect(monthly?.priceEnvName).toBe("STRIPE_PRICE_MONTHLY");
    expect(JSON.stringify(plans)).not.toContain("$12.99");
    expect(JSON.stringify(plans)).not.toContain("$5.99");

    process.env.STRIPE_PRICE_MONTHLY = "price_test_monthly";
    process.env.KOS_PRO_DISPLAY_PRICE_MONTHLY = "$TEST";
    const ready = getPublicPlans().find((p) => p.id === "monthly");
    expect(ready?.checkoutReady).toBe(true);
    expect(ready?.displayPrice).toBe("$TEST");
  });
});

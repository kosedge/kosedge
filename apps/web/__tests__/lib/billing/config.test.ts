import { afterEach, describe, expect, it } from "vitest";
import {
  BillingConfigError,
  DEFAULT_GRACE_PERIOD_DAYS,
  getBillingOrigin,
  getGracePeriodDays,
  getStripeSecretKey,
  getStripeWebhookSecret,
  isStripeLiveEnabled,
} from "@/lib/billing/config";
import { PUBLISHED_DISPLAY_PRICES, getPublicPlans } from "@/lib/billing/plans";

const KEYS = [
  "STRIPE_SECRET_KEY",
  "STRIPE_WEBHOOK_SECRET",
  "STRIPE_LIVE_ENABLED",
  "STRIPE_GRACE_PERIOD_DAYS",
  "STRIPE_PRICE_WEEKLY",
  "STRIPE_PRICE_MONTHLY",
  "STRIPE_PRICE_YEARLY",
  "KOS_PRO_DISPLAY_PRICE_WEEKLY",
  "KOS_PRO_DISPLAY_PRICE_MONTHLY",
  "KOS_PRO_DISPLAY_PRICE_YEARLY",
  "AUTH_URL",
  "SITE_URL",
  "VERCEL_ENV",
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

  it("renders published display prices; Stripe Price IDs stay env-only", () => {
    delete process.env.STRIPE_PRICE_WEEKLY;
    delete process.env.STRIPE_PRICE_MONTHLY;
    delete process.env.STRIPE_PRICE_YEARLY;
    delete process.env.KOS_PRO_DISPLAY_PRICE_WEEKLY;
    delete process.env.KOS_PRO_DISPLAY_PRICE_MONTHLY;
    delete process.env.KOS_PRO_DISPLAY_PRICE_YEARLY;
    const plans = getPublicPlans();
    expect(plans.find((p) => p.id === "weekly")?.displayPrice).toBe(
      PUBLISHED_DISPLAY_PRICES.weekly,
    );
    expect(plans.find((p) => p.id === "monthly")?.displayPrice).toBe(
      PUBLISHED_DISPLAY_PRICES.monthly,
    );
    expect(plans.find((p) => p.id === "yearly")?.displayPrice).toBe(
      PUBLISHED_DISPLAY_PRICES.yearly,
    );
    expect(plans.every((p) => p.checkoutReady === false)).toBe(true);
    expect(plans.find((p) => p.id === "monthly")?.priceEnvName).toBe(
      "STRIPE_PRICE_MONTHLY",
    );

    process.env.STRIPE_PRICE_MONTHLY = "price_test_monthly";
    process.env.KOS_PRO_DISPLAY_PRICE_MONTHLY = "$TEST";
    const ready = getPublicPlans().find((p) => p.id === "monthly");
    expect(ready?.checkoutReady).toBe(true);
    expect(ready?.displayPrice).toBe("$TEST");
  });
});

describe("getBillingOrigin", () => {
  const originKeys = ["AUTH_URL", "SITE_URL", "VERCEL_ENV"] as const;
  const originals: Record<string, string | undefined> = {};
  const originalNodeEnv = process.env.NODE_ENV;

  function snapshotOriginEnv() {
    for (const key of originKeys) originals[key] = process.env[key];
  }

  function restoreOriginEnv() {
    process.env.NODE_ENV = originalNodeEnv;
    for (const key of originKeys) {
      if (originals[key] === undefined) delete process.env[key];
      else process.env[key] = originals[key];
    }
  }

  snapshotOriginEnv();
  afterEach(restoreOriginEnv);

  it("uses AUTH_URL over SITE_URL when both are set", () => {
    process.env.AUTH_URL = "https://www.kosedge.com/";
    process.env.SITE_URL = "https://ignored.example";
    process.env.NODE_ENV = "production";
    process.env.VERCEL_ENV = "production";
    expect(getBillingOrigin()).toBe("https://www.kosedge.com");
  });

  it("uses SITE_URL when AUTH_URL is unset", () => {
    delete process.env.AUTH_URL;
    process.env.SITE_URL = "https://www.kosedge.com";
    process.env.NODE_ENV = "production";
    process.env.VERCEL_ENV = "preview";
    expect(getBillingOrigin()).toBe("https://www.kosedge.com");
  });

  it("falls back to localhost in local test/dev when VERCEL_ENV is unset", () => {
    delete process.env.AUTH_URL;
    delete process.env.SITE_URL;
    delete process.env.VERCEL_ENV;
    process.env.NODE_ENV = "test";
    expect(getBillingOrigin()).toBe("http://localhost:3000");
  });

  it("falls back to localhost when VERCEL_ENV is development", () => {
    delete process.env.AUTH_URL;
    delete process.env.SITE_URL;
    process.env.VERCEL_ENV = "development";
    process.env.NODE_ENV = "test";
    expect(getBillingOrigin()).toBe("http://localhost:3000");
  });

  it("fails closed when VERCEL_ENV is production even if NODE_ENV is not production", () => {
    delete process.env.AUTH_URL;
    delete process.env.SITE_URL;
    process.env.NODE_ENV = "test";
    process.env.VERCEL_ENV = "production";
    expect(() => getBillingOrigin()).toThrow(BillingConfigError);
    try {
      getBillingOrigin();
    } catch (err) {
      expect(err).toMatchObject({ code: "ORIGIN_MISSING" });
    }
  });

  it("fails closed when VERCEL_ENV is preview even if NODE_ENV is not production", () => {
    delete process.env.AUTH_URL;
    delete process.env.SITE_URL;
    process.env.NODE_ENV = "development";
    process.env.VERCEL_ENV = "preview";
    expect(() => getBillingOrigin()).toThrow(/AUTH_URL or SITE_URL/);
  });

  it("fails closed when NODE_ENV is production even if VERCEL_ENV is unset", () => {
    delete process.env.AUTH_URL;
    delete process.env.SITE_URL;
    delete process.env.VERCEL_ENV;
    process.env.NODE_ENV = "production";
    expect(() => getBillingOrigin()).toThrow(BillingConfigError);
  });
});

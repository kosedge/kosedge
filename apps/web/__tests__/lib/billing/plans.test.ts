import { afterEach, describe, expect, it } from "vitest";
import { BILLING_ENV } from "@/lib/billing/env-names";

const PRICE_ENVS = [
  BILLING_ENV.STRIPE_PRICE_ID_WEEKLY,
  BILLING_ENV.STRIPE_PRICE_ID_MONTHLY,
  BILLING_ENV.STRIPE_PRICE_ID_YEARLY,
  BILLING_ENV.STRIPE_PRICE_DISPLAY_WEEKLY,
  BILLING_ENV.STRIPE_PRICE_DISPLAY_MONTHLY,
  BILLING_ENV.STRIPE_PRICE_DISPLAY_YEARLY,
  BILLING_ENV.STRIPE_GRACE_PERIOD_DAYS,
] as const;

describe("plan catalog", () => {
  afterEach(() => {
    for (const name of PRICE_ENVS) {
      delete process.env[name];
    }
  });

  it("does not hardcode dollar prices; unset display is a placeholder", async () => {
    const { getPlanCatalog } = await import("@/lib/billing/plans");
    const catalog = getPlanCatalog();
    expect(catalog).toHaveLength(3);
    for (const plan of catalog) {
      expect(plan.displayPrice).toBe("—");
      expect(plan.configured).toBe(false);
      expect(plan.displayPrice).not.toMatch(/\$\d/);
    }
  });

  it("reads price ids and display strings from env names only", async () => {
    process.env[BILLING_ENV.STRIPE_PRICE_ID_MONTHLY] = "price_test_monthly";
    process.env[BILLING_ENV.STRIPE_PRICE_DISPLAY_MONTHLY] = "$X.XX";
    const { getPlanCatalog, getConfiguredPlan, planKeyFromStripePriceId } =
      await import("@/lib/billing/plans");
    const monthly = getConfiguredPlan("monthly");
    expect(monthly?.configured).toBe(true);
    expect(monthly?.displayPrice).toBe("$X.XX");
    expect(planKeyFromStripePriceId("price_test_monthly")).toBe("monthly");
    expect(getPlanCatalog().find((p) => p.key === "weekly")?.configured).toBe(
      false,
    );
  });

  it("grace days: unset=3, invalid=0, numeric clamped", async () => {
    const { getGracePeriodDays } = await import("@/lib/billing/plans");
    delete process.env[BILLING_ENV.STRIPE_GRACE_PERIOD_DAYS];
    expect(getGracePeriodDays()).toBe(3);
    process.env[BILLING_ENV.STRIPE_GRACE_PERIOD_DAYS] = "nope";
    expect(getGracePeriodDays()).toBe(0);
    process.env[BILLING_ENV.STRIPE_GRACE_PERIOD_DAYS] = "7";
    expect(getGracePeriodDays()).toBe(7);
    process.env[BILLING_ENV.STRIPE_GRACE_PERIOD_DAYS] = "99";
    expect(getGracePeriodDays()).toBe(30);
  });
});

import { afterEach, describe, expect, it } from "vitest";
import { SubscriptionStatus } from "#prisma";
import { BILLING_ENV } from "@/lib/billing/env-names";
import {
  mapStripeSubscriptionStatus,
  patchFromDeletion,
  patchFromDisputeCreated,
  patchFromPaymentFailed,
  patchFromSubscription,
} from "@/lib/billing/sync";
import { subscriptionFixture } from "./fixtures";

describe("Stripe → User subscription mapping", () => {
  afterEach(() => {
    delete process.env[BILLING_ENV.STRIPE_GRACE_PERIOD_DAYS];
    delete process.env[BILLING_ENV.STRIPE_PRICE_ID_MONTHLY];
  });

  it("maps active, cancel-at-period-end, past_due, and canceled", () => {
    expect(
      mapStripeSubscriptionStatus(subscriptionFixture({ status: "active" })),
    ).toBe(SubscriptionStatus.ACTIVE);
    expect(
      mapStripeSubscriptionStatus(
        subscriptionFixture({ status: "active", cancel_at_period_end: true }),
      ),
    ).toBe(SubscriptionStatus.CANCELLED);
    expect(
      mapStripeSubscriptionStatus(subscriptionFixture({ status: "past_due" })),
    ).toBe(SubscriptionStatus.PAST_DUE);
    expect(
      mapStripeSubscriptionStatus(subscriptionFixture({ status: "canceled" })),
    ).toBe(SubscriptionStatus.EXPIRED);
    expect(
      mapStripeSubscriptionStatus(
        subscriptionFixture({ status: "incomplete" }),
      ),
    ).toBe(SubscriptionStatus.EXPIRED);
  });

  it("copies period end from subscription items and links customer", () => {
    process.env[BILLING_ENV.STRIPE_PRICE_ID_MONTHLY] = "price_test_monthly";
    const patch = patchFromSubscription(subscriptionFixture());
    expect(patch.stripeCustomerId).toBe("cus_test_1");
    expect(patch.stripeSubscriptionId).toBe("sub_test_1");
    expect(patch.subscriptionStatus).toBe(SubscriptionStatus.ACTIVE);
    expect(patch.subscriptionPlan).toBe("monthly");
    expect(patch.subscriptionEnd).toBeInstanceOf(Date);
    expect(patch.subscriptionGraceUntil).toBeNull();
  });

  it("sets PAST_DUE grace from env days and keeps an existing future grace", () => {
    process.env[BILLING_ENV.STRIPE_GRACE_PERIOD_DAYS] = "2";
    const now = new Date("2026-12-31T00:00:00.000Z");
    const existing = new Date("2027-01-10T00:00:00.000Z");
    const fresh = patchFromSubscription(
      subscriptionFixture({ status: "past_due" }),
      now,
      null,
    );
    expect(fresh.subscriptionStatus).toBe(SubscriptionStatus.PAST_DUE);
    expect(fresh.subscriptionGraceUntil?.toISOString()).toBe(
      "2027-01-02T00:00:00.000Z",
    );
    const kept = patchFromSubscription(
      subscriptionFixture({ status: "past_due" }),
      now,
      existing,
    );
    expect(kept.subscriptionGraceUntil).toBe(existing);
  });

  it("payment_failed and dispute patches fail closed", () => {
    const failed = patchFromPaymentFailed(
      new Date("2026-12-31T00:00:00.000Z"),
      null,
    );
    expect(failed.subscriptionStatus).toBe(SubscriptionStatus.PAST_DUE);
    expect(failed.subscriptionGraceUntil).toBeInstanceOf(Date);
    const disputed = patchFromDisputeCreated();
    expect(disputed.subscriptionStatus).toBe(SubscriptionStatus.EXPIRED);
    expect(disputed.subscriptionGraceUntil).toBeNull();
    const deleted = patchFromDeletion(
      subscriptionFixture({ status: "canceled", ended_at: 1_735_603_200 }),
    );
    expect(deleted.subscriptionStatus).toBe(SubscriptionStatus.EXPIRED);
    expect(deleted.subscriptionGraceUntil).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { SubscriptionStatus } from "#prisma";
import {
  mapStripeStatus,
  periodFromStripeObject,
  refundEntitlementAction,
  refundRevokeDecision,
  refundTargetsCurrentSubscription,
  subscriptionIdFromCharge,
  nextEventCreated,
  shouldApplyEvent,
  snapshotToUserPatch,
} from "@/lib/billing/sync";

describe("stripe subscription sync", () => {
  it("maps active + cancel_at_period_end to CANCELLED", () => {
    expect(mapStripeStatus({ status: "active", cancelAtPeriodEnd: true })).toBe(
      SubscriptionStatus.CANCELLED,
    );
    expect(
      mapStripeStatus({ status: "active", cancelAtPeriodEnd: false }),
    ).toBe(SubscriptionStatus.ACTIVE);
  });

  it("maps past_due / unpaid / incomplete to PAST_DUE", () => {
    expect(
      mapStripeStatus({ status: "past_due", cancelAtPeriodEnd: false }),
    ).toBe(SubscriptionStatus.PAST_DUE);
    expect(
      mapStripeStatus({ status: "unpaid", cancelAtPeriodEnd: false }),
    ).toBe(SubscriptionStatus.PAST_DUE);
  });

  it("fails closed on unknown Stripe status", () => {
    expect(
      mapStripeStatus({ status: "something_new", cancelAtPeriodEnd: false }),
    ).toBe(SubscriptionStatus.EXPIRED);
  });

  it("reads period from Basil-era subscription items", () => {
    const period = periodFromStripeObject({
      items: {
        data: [
          {
            current_period_start: 1700000000,
            current_period_end: 1702592000,
            price: { id: "price_test_monthly" },
          },
        ],
      },
    });
    expect(period.priceId).toBe("price_test_monthly");
    expect(period.end?.getTime()).toBe(1702592000 * 1000);
    expect(period.start?.getTime()).toBe(1700000000 * 1000);
  });

  it("skips stale events", () => {
    expect(shouldApplyEvent(100, 99)).toBe(false);
    expect(shouldApplyEvent(100, 100)).toBe(true);
    expect(shouldApplyEvent(null, 1)).toBe(true);
  });

  it("same-second tie-break prefers the greater event id", () => {
    expect(shouldApplyEvent(100, 100, "evt_aaa", "evt_zzz")).toBe(true);
    expect(shouldApplyEvent(100, 100, "evt_zzz", "evt_aaa")).toBe(false);
    expect(shouldApplyEvent(100, 101, "evt_zzz", "evt_aaa")).toBe(true);
    expect(shouldApplyEvent(100, 99, "evt_aaa", "evt_zzz")).toBe(false);
  });

  it("never rewinds lastStripeEventCreated", () => {
    expect(nextEventCreated(null, 50)).toBe(50);
    expect(nextEventCreated(100, 50)).toBe(100);
    expect(nextEventCreated(100, 150)).toBe(150);
  });

  it("classifies full vs partial refunds (CoS D4)", () => {
    expect(
      refundEntitlementAction({
        amount: 1299,
        amount_refunded: 1299,
        refunded: true,
        disputed: false,
      }),
    ).toBe("expire");
    expect(
      refundEntitlementAction({
        amount: 1299,
        amount_refunded: 1299,
        disputed: false,
      }),
    ).toBe("expire");
    expect(
      refundEntitlementAction({
        amount: 1299,
        amount_refunded: 500,
        refunded: false,
        disputed: false,
      }),
    ).toBe("unchanged");
    expect(
      refundEntitlementAction({
        amount: 1299,
        amount_refunded: 1299,
        refunded: true,
        disputed: true,
      }),
    ).toBe("unchanged");
    expect(
      refundEntitlementAction({
        amount: 0,
        amount_refunded: 0,
        refunded: false,
      }),
    ).toBe("unchanged");
  });

  it("sets graceUntil on PAST_DUE from STRIPE_GRACE_PERIOD_DAYS", () => {
    const now = new Date("2026-12-31T00:00:00.000Z");
    const original = process.env.STRIPE_GRACE_PERIOD_DAYS;
    process.env.STRIPE_GRACE_PERIOD_DAYS = "3";
    const patch = snapshotToUserPatch(
      {
        stripeCustomerId: "cus_test_1",
        stripeSubscriptionId: "sub_test_1",
        stripePriceId: "price_test_monthly",
        status: "past_due",
        cancelAtPeriodEnd: false,
        currentPeriodStart: now,
        currentPeriodEnd: new Date("2027-01-31T00:00:00.000Z"),
        eventCreated: 1,
      },
      { now },
    );
    if (original === undefined) delete process.env.STRIPE_GRACE_PERIOD_DAYS;
    else process.env.STRIPE_GRACE_PERIOD_DAYS = original;

    expect(patch.subscriptionStatus).toBe(SubscriptionStatus.PAST_DUE);
    expect(patch.graceUntil?.toISOString()).toBe("2027-01-03T00:00:00.000Z");
  });

  it("resolves subscription from payment_intent → invoice without Charge.invoice", () => {
    expect(
      subscriptionIdFromCharge({
        payment_intent: {
          invoice: {
            parent: {
              subscription_details: { subscription: "sub_test_1" },
            },
          },
        },
      }),
    ).toBe("sub_test_1");
    expect(
      subscriptionIdFromCharge({ invoice: { subscription: "sub_legacy" } }),
    ).toBe("sub_legacy");
    expect(subscriptionIdFromCharge({ invoice: "in_unexpanded" })).toBeNull();
    expect(
      subscriptionIdFromCharge({ payment_intent: "pi_unexpanded" }),
    ).toBeNull();
    expect(subscriptionIdFromCharge({ amount: 1299 })).toBeNull();
  });

  it("fail-closes a full refund when the sub cannot be resolved and the customer matches", () => {
    const user = {
      stripeSubscriptionId: "sub_test_1",
      stripeCustomerId: "cus_test_1",
    };
    expect(
      refundRevokeDecision(
        {
          customer: "cus_test_1",
          payment_intent: {
            invoice: {
              parent: {
                subscription_details: { subscription: "sub_test_1" },
              },
            },
          },
        },
        user,
      ),
    ).toBe("revoke");
    expect(
      refundRevokeDecision(
        {
          customer: "cus_test_1",
          payment_intent: {
            invoice: {
              parent: {
                subscription_details: { subscription: "sub_old_1" },
              },
            },
          },
        },
        user,
      ),
    ).toBe("ignore");
    expect(
      refundRevokeDecision(
        { customer: "cus_test_1", payment_intent: "pi_unexpanded" },
        user,
      ),
    ).toBe("revoke");
    expect(
      refundRevokeDecision(
        { customer: "cus_test_1", invoice: "in_unexpanded" },
        user,
      ),
    ).toBe("revoke");
    expect(
      refundRevokeDecision({ customer: "cus_other", amount: 1299 }, user),
    ).toBe("ignore");
    expect(
      refundTargetsCurrentSubscription(
        { invoice: { subscription: "sub_test_1" } },
        "sub_test_1",
      ),
    ).toBe(true);
  });
});

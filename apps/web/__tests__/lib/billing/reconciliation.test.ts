import { describe, expect, it } from "vitest";
import { SubscriptionStatus } from "#prisma";
import {
  reconcileEntitlements,
  type MockedStripeSubscription,
  type StoredEntitlementRow,
} from "@/lib/billing/reconciliation";
import { logPayloadContainsEmail } from "@/lib/billing/log";

const now = new Date("2026-12-31T12:00:00.000Z");
const future = new Date("2027-01-31T12:00:00.000Z");
const past = new Date("2026-11-01T12:00:00.000Z");

function stored(
  overlay: Partial<StoredEntitlementRow> & Pick<StoredEntitlementRow, "userId">,
): StoredEntitlementRow {
  return {
    stripeCustomerId: "cus_test_1",
    stripeSubscriptionId: "sub_test_1",
    subscriptionStatus: SubscriptionStatus.ACTIVE,
    subscriptionEnd: future,
    cancelAtPeriodEnd: false,
    ...overlay,
  };
}

function stripe(
  overlay: Partial<MockedStripeSubscription> = {},
): MockedStripeSubscription {
  return {
    id: "sub_test_1",
    customer: "cus_test_1",
    status: "active",
    currentPeriodEnd: future,
    cancelAtPeriodEnd: false,
    ...overlay,
  };
}

describe("reconcileEntitlements (offline, mocked Stripe)", () => {
  it("classifies missing, extra, expired, and matched", () => {
    const report = reconcileEntitlements(
      [
        stored({ userId: "user_matched" }),
        stored({
          userId: "user_extra",
          stripeCustomerId: "cus_extra",
          stripeSubscriptionId: "sub_extra",
        }),
        stored({
          userId: "user_expired",
          stripeCustomerId: "cus_expired",
          stripeSubscriptionId: "sub_expired",
          subscriptionEnd: past,
        }),
      ],
      [
        stripe({ id: "sub_test_1", customer: "cus_test_1" }),
        stripe({
          id: "sub_missing",
          customer: "cus_missing",
        }),
      ],
      { now, generatedAt: now.toISOString() },
    );

    expect(report.stripeSource).toBe("offline-mock");
    expect(report.readOnly).toBe(true);
    expect(report.counts.matched).toBe(1);
    expect(report.counts.missing).toBe(1);
    expect(report.counts.extra).toBe(1);
    expect(report.counts.expired).toBe(1);
    expect(report.findings.map((f) => f.kind).sort()).toEqual([
      "expired",
      "extra",
      "missing",
    ]);
    expect(logPayloadContainsEmail(report)).toBe(false);
  });

  it("treats Stripe canceled vs stored live as extra", () => {
    const report = reconcileEntitlements(
      [stored({ userId: "user_1" })],
      [stripe({ status: "canceled" })],
      { now },
    );
    expect(report.counts.extra).toBe(1);
    expect(report.counts.matched).toBe(0);
    expect(report.findings[0]?.kind).toBe("extra");
  });

  it("ignores free users with no Stripe ids", () => {
    const report = reconcileEntitlements(
      [
        stored({
          userId: "free_1",
          stripeCustomerId: null,
          stripeSubscriptionId: null,
          subscriptionStatus: null,
          subscriptionEnd: null,
        }),
      ],
      [],
      { now },
    );
    expect(report.storedEntitlementCount).toBe(0);
    expect(report.findings).toEqual([]);
  });
});

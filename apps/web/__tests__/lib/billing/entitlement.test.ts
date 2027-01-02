import { describe, expect, it } from "vitest";
import { SubscriptionStatus, UserRole } from "#prisma";
import {
  hasBlockingPaidSubscription,
  isSubscriptionEntitled,
} from "@/lib/billing/entitlement";

const now = new Date("2026-12-31T12:00:00.000Z");
const future = new Date("2027-01-31T12:00:00.000Z");
const past = new Date("2026-12-01T12:00:00.000Z");

describe("isSubscriptionEntitled (fail-closed)", () => {
  it("authorizes ADMIN and complimentary PRO regardless of subscription", () => {
    expect(
      isSubscriptionEntitled({
        role: UserRole.ADMIN,
        subscriptionStatus: null,
        subscriptionEnd: null,
        now,
      }),
    ).toBe(true);
    expect(
      isSubscriptionEntitled({
        role: UserRole.PRO,
        subscriptionStatus: SubscriptionStatus.EXPIRED,
        subscriptionEnd: past,
        now,
      }),
    ).toBe(true);
  });

  it("authorizes ACTIVE only with a future subscriptionEnd", () => {
    expect(
      isSubscriptionEntitled({
        role: UserRole.USER,
        subscriptionStatus: SubscriptionStatus.ACTIVE,
        subscriptionEnd: future,
        now,
      }),
    ).toBe(true);
    expect(
      isSubscriptionEntitled({
        role: UserRole.USER,
        subscriptionStatus: SubscriptionStatus.ACTIVE,
        subscriptionEnd: past,
        now,
      }),
    ).toBe(false);
    expect(
      isSubscriptionEntitled({
        role: UserRole.USER,
        subscriptionStatus: SubscriptionStatus.ACTIVE,
        subscriptionEnd: null,
        now,
      }),
    ).toBe(false);
  });

  it("authorizes CANCELLED through current period end", () => {
    expect(
      isSubscriptionEntitled({
        role: UserRole.USER,
        subscriptionStatus: SubscriptionStatus.CANCELLED,
        subscriptionEnd: future,
        now,
      }),
    ).toBe(true);
    expect(
      isSubscriptionEntitled({
        role: UserRole.USER,
        subscriptionStatus: SubscriptionStatus.CANCELLED,
        subscriptionEnd: past,
        now,
      }),
    ).toBe(false);
  });

  it("authorizes PAST_DUE only during graceUntil", () => {
    expect(
      isSubscriptionEntitled({
        role: UserRole.USER,
        subscriptionStatus: SubscriptionStatus.PAST_DUE,
        subscriptionEnd: future,
        graceUntil: future,
        now,
      }),
    ).toBe(true);
    expect(
      isSubscriptionEntitled({
        role: UserRole.USER,
        subscriptionStatus: SubscriptionStatus.PAST_DUE,
        subscriptionEnd: future,
        graceUntil: past,
        now,
      }),
    ).toBe(false);
    expect(
      isSubscriptionEntitled({
        role: UserRole.USER,
        subscriptionStatus: SubscriptionStatus.PAST_DUE,
        subscriptionEnd: future,
        graceUntil: null,
        now,
      }),
    ).toBe(false);
  });

  it("revokes paid USER on open dispute even with an active period", () => {
    expect(
      isSubscriptionEntitled({
        role: UserRole.USER,
        subscriptionStatus: SubscriptionStatus.ACTIVE,
        subscriptionEnd: future,
        billingDisputeOpen: true,
        now,
      }),
    ).toBe(false);
  });

  it("blocks checkout while a live paid subscription exists", () => {
    expect(
      hasBlockingPaidSubscription({
        subscriptionStatus: SubscriptionStatus.ACTIVE,
        subscriptionEnd: future,
        now,
      }),
    ).toBe(true);
    expect(
      hasBlockingPaidSubscription({
        subscriptionStatus: SubscriptionStatus.CANCELLED,
        subscriptionEnd: future,
        now,
      }),
    ).toBe(true);
    expect(
      hasBlockingPaidSubscription({
        subscriptionStatus: SubscriptionStatus.PAST_DUE,
        subscriptionEnd: past,
        now,
      }),
    ).toBe(true);
    expect(
      hasBlockingPaidSubscription({
        subscriptionStatus: SubscriptionStatus.EXPIRED,
        subscriptionEnd: future,
        now,
      }),
    ).toBe(false);
    expect(
      hasBlockingPaidSubscription({
        subscriptionStatus: null,
        subscriptionEnd: null,
        now,
      }),
    ).toBe(false);
  });

  it("fails closed on EXPIRED, null, and unknown", () => {
    expect(
      isSubscriptionEntitled({
        role: UserRole.USER,
        subscriptionStatus: SubscriptionStatus.EXPIRED,
        subscriptionEnd: future,
        now,
      }),
    ).toBe(false);
    expect(
      isSubscriptionEntitled({
        role: UserRole.USER,
        subscriptionStatus: null,
        subscriptionEnd: future,
        now,
      }),
    ).toBe(false);
  });
});

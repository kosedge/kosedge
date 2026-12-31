import { describe, expect, it } from "vitest";
import { UserRole, SubscriptionStatus } from "#prisma";
import { isPaidEntitlementActive } from "@/lib/billing/entitlement";

const now = new Date("2026-12-31T12:00:00.000Z");
const future = new Date("2027-01-15T12:00:00.000Z");
const past = new Date("2026-12-01T12:00:00.000Z");

function snap(partial: Partial<Parameters<typeof isPaidEntitlementActive>[0]>) {
  return {
    role: UserRole.USER,
    subscriptionStatus: null,
    subscriptionEnd: null,
    subscriptionGraceUntil: null,
    ...partial,
  };
}

describe("isPaidEntitlementActive (fail closed)", () => {
  it("authorizes ADMIN and PRO roles without a subscription", () => {
    expect(isPaidEntitlementActive(snap({ role: UserRole.ADMIN }), now)).toBe(
      true,
    );
    expect(isPaidEntitlementActive(snap({ role: UserRole.PRO }), now)).toBe(
      true,
    );
  });

  it("denies USER with no subscription", () => {
    expect(isPaidEntitlementActive(snap({}), now)).toBe(false);
  });

  it("authorizes ACTIVE with a future period end", () => {
    expect(
      isPaidEntitlementActive(
        snap({
          subscriptionStatus: SubscriptionStatus.ACTIVE,
          subscriptionEnd: future,
        }),
        now,
      ),
    ).toBe(true);
  });

  it("denies ACTIVE with a past or missing period end", () => {
    expect(
      isPaidEntitlementActive(
        snap({
          subscriptionStatus: SubscriptionStatus.ACTIVE,
          subscriptionEnd: past,
        }),
        now,
      ),
    ).toBe(false);
    expect(
      isPaidEntitlementActive(
        snap({ subscriptionStatus: SubscriptionStatus.ACTIVE }),
        now,
      ),
    ).toBe(false);
  });

  it("authorizes CANCELLED until period end, then denies", () => {
    expect(
      isPaidEntitlementActive(
        snap({
          subscriptionStatus: SubscriptionStatus.CANCELLED,
          subscriptionEnd: future,
        }),
        now,
      ),
    ).toBe(true);
    expect(
      isPaidEntitlementActive(
        snap({
          subscriptionStatus: SubscriptionStatus.CANCELLED,
          subscriptionEnd: past,
        }),
        now,
      ),
    ).toBe(false);
  });

  it("authorizes PAST_DUE during grace, then denies", () => {
    expect(
      isPaidEntitlementActive(
        snap({
          subscriptionStatus: SubscriptionStatus.PAST_DUE,
          subscriptionGraceUntil: future,
        }),
        now,
      ),
    ).toBe(true);
    expect(
      isPaidEntitlementActive(
        snap({
          subscriptionStatus: SubscriptionStatus.PAST_DUE,
          subscriptionEnd: future,
        }),
        now,
      ),
    ).toBe(true);
    expect(
      isPaidEntitlementActive(
        snap({
          subscriptionStatus: SubscriptionStatus.PAST_DUE,
          subscriptionGraceUntil: past,
          subscriptionEnd: past,
        }),
        now,
      ),
    ).toBe(false);
  });

  it("denies EXPIRED even with future dates", () => {
    expect(
      isPaidEntitlementActive(
        snap({
          subscriptionStatus: SubscriptionStatus.EXPIRED,
          subscriptionEnd: future,
          subscriptionGraceUntil: future,
        }),
        now,
      ),
    ).toBe(false);
  });

  it("authorizes TRIAL with a future end only", () => {
    expect(
      isPaidEntitlementActive(
        snap({
          subscriptionStatus: SubscriptionStatus.TRIAL,
          subscriptionEnd: future,
        }),
        now,
      ),
    ).toBe(true);
    expect(
      isPaidEntitlementActive(
        snap({ subscriptionStatus: SubscriptionStatus.TRIAL }),
        now,
      ),
    ).toBe(false);
  });
});

import { UserRole, SubscriptionStatus } from "#prisma";

export type EntitlementSnapshot = {
  role: UserRole;
  subscriptionStatus: SubscriptionStatus | null;
  subscriptionEnd: Date | null;
  subscriptionGraceUntil: Date | null;
};

function isFuture(date: Date | null, now: Date): boolean {
  return date != null && date.getTime() > now.getTime();
}

/**
 * Paid / role entitlement. Fail-closed:
 * - unknown / missing status → false
 * - ACTIVE / TRIAL / CANCELLED require a future subscriptionEnd
 * - PAST_DUE requires a future graceUntil or a future subscriptionEnd
 * - EXPIRED → false
 * - ADMIN / PRO roles remain staff grants (not Stripe-paid)
 *
 * Server snapshot only — no preview override and no client/build-inlined flags.
 */
export function isPaidEntitlementActive(
  user: EntitlementSnapshot,
  now: Date = new Date(),
): boolean {
  if (user.role === UserRole.ADMIN || user.role === UserRole.PRO) {
    return true;
  }

  const status = user.subscriptionStatus;
  if (!status) return false;

  switch (status) {
    case SubscriptionStatus.ACTIVE:
    case SubscriptionStatus.TRIAL:
    case SubscriptionStatus.CANCELLED:
      return isFuture(user.subscriptionEnd, now);
    case SubscriptionStatus.PAST_DUE:
      return (
        isFuture(user.subscriptionGraceUntil, now) ||
        isFuture(user.subscriptionEnd, now)
      );
    case SubscriptionStatus.EXPIRED:
      return false;
    default: {
      const _exhaustive: never = status;
      void _exhaustive;
      return false;
    }
  }
}

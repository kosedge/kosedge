import { UserRole, SubscriptionStatus } from "#prisma";

/**
 * Pure subscription entitlement. Fail-closed: missing dates, unknown status,
 * open disputes (paid USER), and errors must be decided by the caller as
 * forbidden. Complimentary PRO/ADMIN roles stay authorized (desk grants).
 */
export type SubscriptionEntitlementInput = {
  role: UserRole;
  subscriptionStatus: SubscriptionStatus | null;
  subscriptionEnd: Date | null;
  graceUntil?: Date | null;
  billingDisputeOpen?: boolean;
  now?: Date;
};

export function isPaidSubscriptionEntitled(
  input: SubscriptionEntitlementInput,
): boolean {
  const now = input.now ?? new Date();

  if (input.billingDisputeOpen && input.role === UserRole.USER) {
    return false;
  }

  const end = input.subscriptionEnd;
  const hasFutureEnd = Boolean(end && end.getTime() > now.getTime());

  switch (input.subscriptionStatus) {
    case SubscriptionStatus.ACTIVE:
      return hasFutureEnd;
    case SubscriptionStatus.CANCELLED:
      // Paid through current_period_end after cancel-at-period-end.
      return hasFutureEnd;
    case SubscriptionStatus.TRIAL:
      return hasFutureEnd;
    case SubscriptionStatus.PAST_DUE: {
      const grace = input.graceUntil;
      return Boolean(grace && grace.getTime() > now.getTime());
    }
    case SubscriptionStatus.EXPIRED:
    case null:
    default:
      return false;
  }
}

export function isRoleEntitled(role: UserRole): boolean {
  return role === UserRole.ADMIN || role === UserRole.PRO;
}

export function isSubscriptionEntitled(
  input: SubscriptionEntitlementInput,
): boolean {
  if (isRoleEntitled(input.role)) return true;
  return isPaidSubscriptionEntitled(input);
}

/**
 * Checkout must not open a second Stripe subscription while one is still
 * live. Complimentary PRO/ADMIN roles are not a block — only paid state.
 *
 * Conservative fail-closed: ACTIVE / TRIAL / CANCELLED with a future period
 * end, and any PAST_DUE (Stripe is still collecting).
 */
export function hasBlockingPaidSubscription(
  input: Pick<
    SubscriptionEntitlementInput,
    "subscriptionStatus" | "subscriptionEnd" | "now"
  >,
): boolean {
  const now = input.now ?? new Date();
  const end = input.subscriptionEnd;
  const hasFutureEnd = Boolean(end && end.getTime() > now.getTime());

  switch (input.subscriptionStatus) {
    case SubscriptionStatus.ACTIVE:
    case SubscriptionStatus.CANCELLED:
    case SubscriptionStatus.TRIAL:
      return hasFutureEnd;
    case SubscriptionStatus.PAST_DUE:
      return true;
    default:
      return false;
  }
}

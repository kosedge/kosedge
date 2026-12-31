import { SubscriptionStatus } from "#prisma";
import { getGracePeriodDays } from "@/lib/billing/config";
import { PLAN_IDS, getStripePriceId } from "@/lib/billing/plans";

export type StripeSubscriptionStatus =
  | "active"
  | "trialing"
  | "past_due"
  | "canceled"
  | "unpaid"
  | "incomplete"
  | "incomplete_expired"
  | "paused"
  | string;

export type SubscriptionSnapshot = {
  stripeCustomerId: string;
  stripeSubscriptionId: string | null;
  stripePriceId: string | null;
  status: StripeSubscriptionStatus;
  cancelAtPeriodEnd: boolean;
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  eventCreated: number;
};

export type UserBillingPatch = {
  subscriptionStatus: SubscriptionStatus;
  subscriptionPlan: string | null;
  subscriptionStart: Date | null;
  subscriptionEnd: Date | null;
  stripeCustomerId: string;
  stripeSubscriptionId: string | null;
  stripePriceId: string | null;
  cancelAtPeriodEnd: boolean;
  graceUntil: Date | null;
  billingDisputeOpen: boolean;
  lastStripeEventCreated: number;
};

export type PeriodFields = {
  current_period_start?: number | null;
  current_period_end?: number | null;
  trial_end?: number | null;
  items?: {
    data?: Array<{
      current_period_start?: number | null;
      current_period_end?: number | null;
      price?: { id?: string | null } | null;
    }>;
  };
};

export function unixToDate(seconds: number | null | undefined): Date | null {
  if (
    typeof seconds !== "number" ||
    !Number.isFinite(seconds) ||
    seconds <= 0
  ) {
    return null;
  }
  return new Date(seconds * 1000);
}

export function periodFromStripeObject(obj: PeriodFields): {
  start: Date | null;
  end: Date | null;
  priceId: string | null;
} {
  const item = obj.items?.data?.[0];
  const startSec =
    obj.current_period_start ?? item?.current_period_start ?? null;
  const endSec =
    obj.current_period_end ?? item?.current_period_end ?? obj.trial_end ?? null;
  const priceId = item?.price?.id ?? null;
  return {
    start: unixToDate(startSec),
    end: unixToDate(endSec),
    priceId,
  };
}

function planFromPriceId(priceId: string | null): string | null {
  if (!priceId) return null;
  for (const id of PLAN_IDS) {
    if (getStripePriceId(id) === priceId) return id;
  }
  return null;
}

export function mapStripeStatus(snapshot: {
  status: StripeSubscriptionStatus;
  cancelAtPeriodEnd: boolean;
}): SubscriptionStatus {
  if (snapshot.status === "trialing") return SubscriptionStatus.TRIAL;
  if (
    snapshot.status === "canceled" ||
    snapshot.status === "incomplete_expired"
  ) {
    return SubscriptionStatus.EXPIRED;
  }
  if (snapshot.status === "paused") return SubscriptionStatus.EXPIRED;
  if (
    snapshot.status === "past_due" ||
    snapshot.status === "unpaid" ||
    snapshot.status === "incomplete"
  ) {
    return SubscriptionStatus.PAST_DUE;
  }
  if (snapshot.status === "active") {
    return snapshot.cancelAtPeriodEnd
      ? SubscriptionStatus.CANCELLED
      : SubscriptionStatus.ACTIVE;
  }
  // Unknown Stripe status → fail closed.
  return SubscriptionStatus.EXPIRED;
}

export function snapshotToUserPatch(
  snapshot: SubscriptionSnapshot,
  options: { now?: Date; disputeOpen?: boolean } = {},
): UserBillingPatch {
  const now = options.now ?? new Date();
  const status = mapStripeStatus(snapshot);
  const graceDays = getGracePeriodDays();

  let graceUntil: Date | null = null;
  if (status === SubscriptionStatus.PAST_DUE) {
    if (graceDays <= 0) {
      graceUntil = now;
    } else {
      graceUntil = new Date(now.getTime() + graceDays * 24 * 60 * 60 * 1000);
    }
  }

  return {
    subscriptionStatus: status,
    subscriptionPlan: planFromPriceId(snapshot.stripePriceId),
    subscriptionStart: snapshot.currentPeriodStart,
    subscriptionEnd: snapshot.currentPeriodEnd,
    stripeCustomerId: snapshot.stripeCustomerId,
    stripeSubscriptionId: snapshot.stripeSubscriptionId,
    stripePriceId: snapshot.stripePriceId,
    cancelAtPeriodEnd: snapshot.cancelAtPeriodEnd,
    graceUntil,
    billingDisputeOpen: options.disputeOpen === true,
    lastStripeEventCreated: snapshot.eventCreated,
  };
}

export function expiredPatch(
  customerId: string,
  eventCreated: number,
  extra: Partial<UserBillingPatch> = {},
): UserBillingPatch {
  return {
    subscriptionStatus: SubscriptionStatus.EXPIRED,
    subscriptionPlan: extra.subscriptionPlan ?? null,
    subscriptionStart: extra.subscriptionStart ?? null,
    subscriptionEnd: extra.subscriptionEnd ?? new Date(),
    stripeCustomerId: customerId,
    stripeSubscriptionId: extra.stripeSubscriptionId ?? null,
    stripePriceId: extra.stripePriceId ?? null,
    cancelAtPeriodEnd: true,
    graceUntil: null,
    billingDisputeOpen: extra.billingDisputeOpen === true,
    lastStripeEventCreated: eventCreated,
  };
}

export function shouldApplyEvent(
  lastStripeEventCreated: number | null | undefined,
  eventCreated: number,
): boolean {
  if (lastStripeEventCreated == null) return true;
  return eventCreated >= lastStripeEventCreated;
}

/**
 * lastStripeEventCreated is monotonic. Delayed or out-of-order events must
 * never rewind the watermark (that would let a later stale event apply).
 */
export function nextEventCreated(
  lastStripeEventCreated: number | null | undefined,
  eventCreated: number,
): number {
  if (lastStripeEventCreated == null) return eventCreated;
  return Math.max(lastStripeEventCreated, eventCreated);
}

export type RefundEntitlementAction = "expire" | "unchanged";

function asNonNegInt(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : null;
}

/**
 * CoS D4: full refund with no dispute → expire now.
 * Partial refund → leave entitlement unchanged.
 * Disputed charges are owned by the dispute handler, not this path.
 */
export function refundEntitlementAction(charge: {
  amount?: unknown;
  amount_refunded?: unknown;
  refunded?: unknown;
  disputed?: unknown;
}): RefundEntitlementAction {
  if (charge.disputed === true) return "unchanged";

  const amount = asNonNegInt(charge.amount);
  const refundedAmount = asNonNegInt(charge.amount_refunded) ?? 0;
  const markedFullyRefunded = charge.refunded === true;
  const amountsSayFull =
    amount != null && amount > 0 && refundedAmount >= amount;

  if (markedFullyRefunded || amountsSayFull) return "expire";
  return "unchanged";
}

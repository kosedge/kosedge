import "server-only";

import type Stripe from "stripe";
import { SubscriptionStatus } from "#prisma";
import {
  getGracePeriodDays,
  planKeyFromStripePriceId,
} from "@/lib/billing/plans";
import { stripeObjectId, unixToDate } from "@/lib/billing/ids";

export type UserSubscriptionPatch = {
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  subscriptionStatus: SubscriptionStatus;
  subscriptionPlan: string | null;
  subscriptionStart: Date | null;
  subscriptionEnd: Date | null;
  subscriptionGraceUntil: Date | null;
};

type SubscriptionLike = {
  id: string;
  status: Stripe.Subscription.Status;
  cancel_at_period_end?: boolean;
  customer?: string | { id?: string } | null;
  start_date?: number | null;
  ended_at?: number | null;
  items?: {
    data?: Array<{
      current_period_start?: number;
      current_period_end?: number;
      price?: string | { id?: string } | null;
    }>;
  };
  metadata?: Record<string, string> | null;
};

function firstItem(sub: SubscriptionLike) {
  return sub.items?.data?.[0] ?? null;
}

export function subscriptionPeriodEnd(sub: SubscriptionLike): Date | null {
  return unixToDate(firstItem(sub)?.current_period_end);
}

export function subscriptionPeriodStart(sub: SubscriptionLike): Date | null {
  return unixToDate(firstItem(sub)?.current_period_start ?? sub.start_date);
}

export function subscriptionPriceId(sub: SubscriptionLike): string | null {
  const price = firstItem(sub)?.price;
  return stripeObjectId(price ?? null);
}

export function mapStripeSubscriptionStatus(
  sub: SubscriptionLike,
): SubscriptionStatus {
  switch (sub.status) {
    case "active":
      return sub.cancel_at_period_end
        ? SubscriptionStatus.CANCELLED
        : SubscriptionStatus.ACTIVE;
    case "trialing":
      return SubscriptionStatus.TRIAL;
    case "past_due":
      return SubscriptionStatus.PAST_DUE;
    case "canceled":
    case "unpaid":
    case "incomplete":
    case "incomplete_expired":
    case "paused":
    default:
      return SubscriptionStatus.EXPIRED;
  }
}

export function patchFromSubscription(
  sub: SubscriptionLike,
  now: Date = new Date(),
  existingGraceUntil: Date | null = null,
): UserSubscriptionPatch {
  const status = mapStripeSubscriptionStatus(sub);
  const periodEnd = subscriptionPeriodEnd(sub);
  const periodStart = subscriptionPeriodStart(sub);
  const priceId = subscriptionPriceId(sub);
  const customerId = stripeObjectId(sub.customer ?? null);

  let graceUntil: Date | null = null;
  if (status === SubscriptionStatus.PAST_DUE) {
    if (existingGraceUntil && existingGraceUntil.getTime() > now.getTime()) {
      graceUntil = existingGraceUntil;
    } else {
      const days = getGracePeriodDays();
      graceUntil = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
    }
  }

  return {
    stripeCustomerId: customerId,
    stripeSubscriptionId: sub.id,
    subscriptionStatus: status,
    subscriptionPlan: planKeyFromStripePriceId(priceId),
    subscriptionStart: periodStart,
    subscriptionEnd: periodEnd,
    subscriptionGraceUntil: graceUntil,
  };
}

export function patchFromDeletion(
  sub: SubscriptionLike,
): UserSubscriptionPatch {
  return {
    stripeCustomerId: stripeObjectId(sub.customer ?? null),
    stripeSubscriptionId: sub.id,
    subscriptionStatus: SubscriptionStatus.EXPIRED,
    subscriptionPlan: planKeyFromStripePriceId(subscriptionPriceId(sub)),
    subscriptionStart: subscriptionPeriodStart(sub),
    subscriptionEnd: unixToDate(sub.ended_at) ?? new Date(),
    subscriptionGraceUntil: null,
  };
}

export function patchFromPaymentFailed(
  now: Date = new Date(),
  existingGraceUntil: Date | null = null,
): Pick<
  UserSubscriptionPatch,
  "subscriptionStatus" | "subscriptionGraceUntil"
> {
  let graceUntil: Date | null = existingGraceUntil;
  if (!graceUntil || graceUntil.getTime() <= now.getTime()) {
    const days = getGracePeriodDays();
    graceUntil = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
  }
  return {
    subscriptionStatus: SubscriptionStatus.PAST_DUE,
    subscriptionGraceUntil: graceUntil,
  };
}

export function patchFromDisputeCreated(): Pick<
  UserSubscriptionPatch,
  "subscriptionStatus" | "subscriptionGraceUntil"
> {
  return {
    subscriptionStatus: SubscriptionStatus.EXPIRED,
    subscriptionGraceUntil: null,
  };
}

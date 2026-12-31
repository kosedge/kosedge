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
  lastStripeEventId?: string | null;
  billingDisputeId?: string | null;
  billingDisputeEventCreated?: number | null;
  refundRevokedAt?: Date | null;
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
  options: { now?: Date; disputeOpen?: boolean; clearRefund?: boolean } = {},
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
    lastStripeEventId: null,
    billingDisputeId: undefined,
    billingDisputeEventCreated: undefined,
    refundRevokedAt: options.clearRefund ? null : undefined,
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
    lastStripeEventId: extra.lastStripeEventId ?? null,
    billingDisputeId: extra.billingDisputeId,
    billingDisputeEventCreated: extra.billingDisputeEventCreated,
    refundRevokedAt: extra.refundRevokedAt,
  };
}

/**
 * Atomic watermark predicate (F1/F5). Same-second ties break by event id.
 * Incoming wins when created is greater, or created is equal and event id is
 * greater (lexicographic). A missing stored watermark always loses.
 */
export function watermarkAllows(
  lastStripeEventCreated: number | null | undefined,
  lastStripeEventId: string | null | undefined,
  eventCreated: number,
  eventId: string,
): boolean {
  if (lastStripeEventCreated == null) return true;
  if (eventCreated > lastStripeEventCreated) return true;
  if (eventCreated < lastStripeEventCreated) return false;
  if (lastStripeEventId == null || lastStripeEventId.length === 0) return true;
  return eventId > lastStripeEventId;
}

export function shouldApplyEvent(
  lastStripeEventCreated: number | null | undefined,
  eventCreated: number,
  lastStripeEventId?: string | null,
  eventId?: string | null,
): boolean {
  if (eventId == null || eventId.length === 0) {
    if (lastStripeEventCreated == null) return true;
    return eventCreated >= lastStripeEventCreated;
  }
  return watermarkAllows(
    lastStripeEventCreated,
    lastStripeEventId,
    eventCreated,
    eventId,
  );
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

function asStringId(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function idFromExpandable(value: unknown): string | null {
  const direct = asStringId(value);
  if (direct) return direct;
  if (value && typeof value === "object" && "id" in value) {
    return asStringId((value as { id: unknown }).id);
  }
  return null;
}

function customerIdFromUnknown(value: unknown): string | null {
  return idFromExpandable(value);
}

/**
 * Subscription id nested on an Invoice object (legacy `subscription`, or
 * pinned-API `parent.subscription_details.subscription`). An unexpanded
 * invoice id string is not a subscription id.
 */
export function subscriptionIdFromInvoice(invoice: unknown): string | null {
  if (!invoice || typeof invoice !== "object") return null;
  const rec = invoice as Record<string, unknown>;
  const parent = rec.parent;
  if (parent && typeof parent === "object") {
    const details = (parent as { subscription_details?: unknown })
      .subscription_details;
    if (details && typeof details === "object") {
      const fromParent = idFromExpandable(
        (details as { subscription?: unknown }).subscription,
      );
      if (fromParent) return fromParent;
    }
  }
  return idFromExpandable(rec.subscription);
}

/**
 * Walk Charge linkage available without Stripe HTTP:
 * metadata / charge.subscription, expanded invoice, or
 * payment_intent → invoice → subscription. Unexpanded invoice / PI
 * id strings cannot be resolved locally.
 */
export function subscriptionIdFromCharge(
  charge: Record<string, unknown>,
): string | null {
  const direct = asStringId(charge.subscription);
  if (direct) return direct;

  const metadata = charge.metadata;
  if (metadata && typeof metadata === "object") {
    const fromMeta =
      asStringId((metadata as { subscription?: unknown }).subscription) ??
      asStringId((metadata as { subscription_id?: unknown }).subscription_id);
    if (fromMeta) return fromMeta;
  }

  const fromInvoice = subscriptionIdFromInvoice(charge.invoice);
  if (fromInvoice) return fromInvoice;

  const paymentIntent = charge.payment_intent;
  if (paymentIntent && typeof paymentIntent === "object") {
    const fromPi = subscriptionIdFromInvoice(
      (paymentIntent as { invoice?: unknown }).invoice,
    );
    if (fromPi) return fromPi;
  }
  return null;
}

export type RefundRevokeDecision = "revoke" | "ignore";

/**
 * Full refund: expire when the charge resolves to the current subscription.
 * If the subscription cannot be resolved from the payload (no-invoice-field,
 * unexpanded invoice/PI id) and the charge customer is this user, fail
 * closed: revoke current paid access. A resolved *other* subscription is
 * ignored.
 */
export function refundRevokeDecision(
  charge: Record<string, unknown>,
  user: {
    stripeSubscriptionId: string | null | undefined;
    stripeCustomerId: string | null | undefined;
  },
): RefundRevokeDecision {
  const fromCharge = subscriptionIdFromCharge(charge);
  if (fromCharge) {
    return fromCharge === user.stripeSubscriptionId ? "revoke" : "ignore";
  }
  const customer = customerIdFromUnknown(charge.customer);
  if (customer && user.stripeCustomerId && customer === user.stripeCustomerId) {
    return "revoke";
  }
  return "ignore";
}

/**
 * @deprecated Use refundRevokeDecision. Kept for call sites that only have a sub id.
 */
export function refundTargetsCurrentSubscription(
  charge: Record<string, unknown>,
  currentSubscriptionId: string | null | undefined,
): boolean {
  return (
    refundRevokeDecision(charge, {
      stripeSubscriptionId: currentSubscriptionId,
      stripeCustomerId: null,
    }) === "revoke"
  );
}

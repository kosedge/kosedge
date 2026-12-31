import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { billingLogContext } from "@/lib/billing/log";
import {
  expiredPatch,
  nextEventCreated,
  periodFromStripeObject,
  refundEntitlementAction,
  shouldApplyEvent,
  snapshotToUserPatch,
  unixToDate,
  type PeriodFields,
  type UserBillingPatch,
} from "@/lib/billing/sync";

export const HANDLED_STRIPE_EVENT_TYPES = [
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "invoice.payment_failed",
  "charge.dispute.created",
  "charge.dispute.closed",
  "charge.refunded",
] as const;

export type HandledStripeEventType =
  (typeof HANDLED_STRIPE_EVENT_TYPES)[number];

export type StripeEventLike = {
  id: string;
  type: string;
  created: number;
  livemode?: boolean;
  data: { object: Record<string, unknown> };
};

function asString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function isUniqueConstraintError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: string }).code === "P2002"
  );
}

function customerIdFrom(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && "id" in value) {
    return asString((value as { id: unknown }).id);
  }
  return null;
}

type UserLookup = {
  id: string;
  lastStripeEventCreated: number | null;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  billingDisputeOpen: boolean;
};

async function findUserForEvent(params: {
  userId?: string | null;
  customerId?: string | null;
  subscriptionId?: string | null;
}): Promise<UserLookup | null> {
  if (params.userId) {
    const byId = await prisma.user.findUnique({
      where: { id: params.userId },
      select: {
        id: true,
        lastStripeEventCreated: true,
        stripeCustomerId: true,
        stripeSubscriptionId: true,
        billingDisputeOpen: true,
      },
    });
    if (byId) return byId;
  }
  if (params.customerId) {
    const byCustomer = await prisma.user.findUnique({
      where: { stripeCustomerId: params.customerId },
      select: {
        id: true,
        lastStripeEventCreated: true,
        stripeCustomerId: true,
        stripeSubscriptionId: true,
        billingDisputeOpen: true,
      },
    });
    if (byCustomer) return byCustomer;
  }
  if (params.subscriptionId) {
    const bySub = await prisma.user.findUnique({
      where: { stripeSubscriptionId: params.subscriptionId },
      select: {
        id: true,
        lastStripeEventCreated: true,
        stripeCustomerId: true,
        stripeSubscriptionId: true,
        billingDisputeOpen: true,
      },
    });
    if (bySub) return bySub;
  }
  return null;
}

async function applyPatch(
  userId: string,
  patch: UserBillingPatch,
  previousLast: number | null,
): Promise<void> {
  await prisma.user.update({
    where: { id: userId },
    data: {
      subscriptionStatus: patch.subscriptionStatus,
      subscriptionPlan: patch.subscriptionPlan,
      subscriptionStart: patch.subscriptionStart,
      subscriptionEnd: patch.subscriptionEnd,
      stripeCustomerId: patch.stripeCustomerId,
      stripeSubscriptionId: patch.stripeSubscriptionId,
      stripePriceId: patch.stripePriceId,
      cancelAtPeriodEnd: patch.cancelAtPeriodEnd,
      graceUntil: patch.graceUntil,
      billingDisputeOpen: patch.billingDisputeOpen,
      lastStripeEventCreated: nextEventCreated(
        previousLast,
        patch.lastStripeEventCreated,
      ),
    },
  });
}

function metadataUserId(obj: Record<string, unknown>): string | null {
  const metadata = obj.metadata;
  if (metadata && typeof metadata === "object") {
    return asString((metadata as { userId?: unknown }).userId);
  }
  return null;
}

async function syncSubscriptionObject(
  event: StripeEventLike,
  obj: Record<string, unknown>,
  extras: { disputeOpen?: boolean } = {},
): Promise<void> {
  const subscriptionId = asString(obj.id);
  const customerId = customerIdFrom(obj.customer);
  const userId = metadataUserId(obj);
  if (!customerId) {
    logger.warn(
      billingLogContext({ eventId: event.id, type: event.type }),
      "stripe webhook missing customer id",
    );
    return;
  }

  const user = await findUserForEvent({
    userId,
    customerId,
    subscriptionId,
  });
  if (!user) {
    logger.warn(
      billingLogContext({ eventId: event.id, type: event.type }),
      "stripe webhook user not found",
    );
    return;
  }

  if (!shouldApplyEvent(user.lastStripeEventCreated, event.created)) {
    logger.info(
      billingLogContext({
        eventId: event.id,
        type: event.type,
        result: "stale",
      }),
      "stripe webhook skipped stale event",
    );
    return;
  }

  const period = periodFromStripeObject(obj as PeriodFields);
  const status = asString(obj.status) ?? "canceled";
  const cancelAtPeriodEnd = obj.cancel_at_period_end === true;

  const patch = snapshotToUserPatch(
    {
      stripeCustomerId: customerId,
      stripeSubscriptionId: subscriptionId,
      stripePriceId: period.priceId ?? asString(obj.stripePriceId),
      status,
      cancelAtPeriodEnd,
      currentPeriodStart: period.start,
      currentPeriodEnd: period.end,
      eventCreated: event.created,
    },
    { disputeOpen: extras.disputeOpen },
  );
  await applyPatch(user.id, patch, user.lastStripeEventCreated);
}

async function handleCheckoutCompleted(
  event: StripeEventLike,
  obj: Record<string, unknown>,
): Promise<void> {
  const userId = metadataUserId(obj) ?? asString(obj.client_reference_id);
  const customerId = customerIdFrom(obj.customer);
  const subscriptionId = customerIdFrom(obj.subscription);
  if (!userId && !customerId) return;

  const user = await findUserForEvent({
    userId,
    customerId,
    subscriptionId,
  });
  if (!user) {
    logger.warn(
      billingLogContext({ eventId: event.id, type: event.type }),
      "checkout.session.completed user not found",
    );
    return;
  }

  // Attach Stripe ids even when this event is delayed; never rewind the watermark.
  const data: Record<string, unknown> = {
    lastStripeEventCreated: nextEventCreated(
      user.lastStripeEventCreated,
      event.created,
    ),
  };
  if (customerId) data.stripeCustomerId = customerId;
  if (subscriptionId) data.stripeSubscriptionId = subscriptionId;

  await prisma.user.update({
    where: { id: user.id },
    data,
  });
}

async function handleSubscriptionDeleted(
  event: StripeEventLike,
  obj: Record<string, unknown>,
): Promise<void> {
  const subscriptionId = asString(obj.id);
  const customerId = customerIdFrom(obj.customer);
  const user = await findUserForEvent({
    userId: metadataUserId(obj),
    customerId,
    subscriptionId,
  });
  if (!user || !customerId) return;
  if (!shouldApplyEvent(user.lastStripeEventCreated, event.created)) {
    logger.info(
      billingLogContext({
        eventId: event.id,
        type: event.type,
        result: "stale",
      }),
      "stripe webhook skipped stale event",
    );
    return;
  }

  const period = periodFromStripeObject(obj as PeriodFields);
  const endedAt =
    unixToDate(typeof obj.ended_at === "number" ? obj.ended_at : null) ??
    new Date(event.created * 1000);
  await applyPatch(
    user.id,
    expiredPatch(customerId, event.created, {
      stripeSubscriptionId: subscriptionId,
      stripePriceId: period.priceId,
      subscriptionStart: period.start,
      subscriptionEnd: endedAt,
    }),
    user.lastStripeEventCreated,
  );
}

async function handleInvoicePaymentFailed(
  event: StripeEventLike,
  obj: Record<string, unknown>,
): Promise<void> {
  const customerId = customerIdFrom(obj.customer);
  const subscriptionId = customerIdFrom(obj.subscription);
  const user = await findUserForEvent({
    userId: metadataUserId(obj),
    customerId,
    subscriptionId,
  });
  if (!user || !customerId) return;
  if (!shouldApplyEvent(user.lastStripeEventCreated, event.created)) {
    logger.info(
      billingLogContext({
        eventId: event.id,
        type: event.type,
        result: "stale",
      }),
      "stripe webhook skipped stale event",
    );
    return;
  }

  const periodEnd = unixToDate(
    typeof obj.period_end === "number" ? obj.period_end : null,
  );

  const patch = snapshotToUserPatch(
    {
      stripeCustomerId: customerId,
      stripeSubscriptionId: subscriptionId ?? user.stripeSubscriptionId,
      stripePriceId: null,
      status: "past_due",
      cancelAtPeriodEnd: false,
      currentPeriodStart: null,
      currentPeriodEnd: periodEnd,
      eventCreated: event.created,
    },
    { disputeOpen: false },
  );
  await applyPatch(user.id, patch, user.lastStripeEventCreated);
}

async function handleDisputeCreated(
  event: StripeEventLike,
  obj: Record<string, unknown>,
): Promise<void> {
  const charge = obj.charge;
  const nestedCustomer =
    charge && typeof charge === "object"
      ? customerIdFrom((charge as { customer?: unknown }).customer)
      : null;
  const customerId = customerIdFrom(obj.customer) ?? nestedCustomer;
  const user = await findUserForEvent({ customerId });
  if (!user || !customerId) {
    logger.warn(
      billingLogContext({ eventId: event.id, type: event.type }),
      "charge.dispute user not found",
    );
    return;
  }

  // Disputes fail closed immediately, even if a newer subscription event exists.
  await applyPatch(
    user.id,
    expiredPatch(customerId, event.created, {
      stripeSubscriptionId: user.stripeSubscriptionId,
      billingDisputeOpen: true,
    }),
    user.lastStripeEventCreated,
  );
}

async function handleChargeRefunded(
  event: StripeEventLike,
  obj: Record<string, unknown>,
): Promise<void> {
  const action = refundEntitlementAction(obj);
  if (action === "unchanged") {
    logger.info(
      billingLogContext({ eventId: event.id, type: event.type }),
      "charge.refunded left entitlement unchanged (partial or disputed)",
    );
    return;
  }

  const customerId = customerIdFrom(obj.customer);
  const user = await findUserForEvent({
    userId: metadataUserId(obj),
    customerId,
  });
  if (!user || !customerId) {
    logger.warn(
      billingLogContext({ eventId: event.id, type: event.type }),
      "charge.refunded user not found",
    );
    return;
  }

  await applyPatch(
    user.id,
    expiredPatch(customerId, event.created, {
      stripeSubscriptionId: user.stripeSubscriptionId,
      billingDisputeOpen: user.billingDisputeOpen === true,
    }),
    user.lastStripeEventCreated,
  );
}

async function handleDisputeClosed(
  event: StripeEventLike,
  obj: Record<string, unknown>,
): Promise<void> {
  const customerId = customerIdFrom(obj.customer);
  const user = await findUserForEvent({ customerId });
  if (!user) return;

  const status = asString(obj.status);
  // Won disputes clear the flag. Lost / other remain revoked (fail closed).
  const won = status === "won";
  await prisma.user.update({
    where: { id: user.id },
    data: {
      billingDisputeOpen: !won,
      lastStripeEventCreated: nextEventCreated(
        user.lastStripeEventCreated,
        event.created,
      ),
      ...(won ? {} : { subscriptionStatus: "EXPIRED", graceUntil: null }),
    },
  });
}

export async function dispatchStripeEvent(
  event: StripeEventLike,
): Promise<void> {
  const obj = event.data?.object ?? {};
  switch (event.type) {
    case "checkout.session.completed":
      await handleCheckoutCompleted(event, obj);
      return;
    case "customer.subscription.created":
    case "customer.subscription.updated":
      await syncSubscriptionObject(event, obj);
      return;
    case "customer.subscription.deleted":
      await handleSubscriptionDeleted(event, obj);
      return;
    case "invoice.payment_failed":
      await handleInvoicePaymentFailed(event, obj);
      return;
    case "charge.dispute.created":
      await handleDisputeCreated(event, obj);
      return;
    case "charge.dispute.closed":
      await handleDisputeClosed(event, obj);
      return;
    case "charge.refunded":
      await handleChargeRefunded(event, obj);
      return;
    default:
      return;
  }
}

/**
 * Record the Stripe event id first (unique PK). Duplicates return duplicate.
 * On handler failure the row is deleted so Stripe can retry.
 */
export async function processStripeEvent(
  event: StripeEventLike,
): Promise<"processed" | "duplicate" | "ignored"> {
  try {
    await prisma.stripeWebhookEvent.create({
      data: {
        id: event.id,
        type: event.type,
        livemode: event.livemode === true,
      },
    });
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      return "duplicate";
    }
    throw err;
  }

  try {
    const handled = (HANDLED_STRIPE_EVENT_TYPES as readonly string[]).includes(
      event.type,
    );
    if (!handled) {
      return "ignored";
    }
    await dispatchStripeEvent(event);
    return "processed";
  } catch (err) {
    await prisma.stripeWebhookEvent
      .delete({ where: { id: event.id } })
      .catch(() => undefined);
    throw err;
  }
}

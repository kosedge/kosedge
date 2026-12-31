import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { billingLogContext } from "@/lib/billing/log";
import {
  expiredPatch,
  periodFromStripeObject,
  refundEntitlementAction,
  refundTargetsCurrentSubscription,
  snapshotToUserPatch,
  unixToDate,
  watermarkAllows,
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

export const WEBHOOK_PROCESSING_TIMEOUT_MS = 5 * 60 * 1000;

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
  lastStripeEventId: string | null;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  billingDisputeOpen: boolean;
  billingDisputeId: string | null;
  billingDisputeEventCreated: number | null;
};

const userBillingSelect = {
  id: true,
  lastStripeEventCreated: true,
  lastStripeEventId: true,
  stripeCustomerId: true,
  stripeSubscriptionId: true,
  billingDisputeOpen: true,
  billingDisputeId: true,
  billingDisputeEventCreated: true,
} as const;

async function findUserForEvent(params: {
  userId?: string | null;
  customerId?: string | null;
  subscriptionId?: string | null;
}): Promise<UserLookup | null> {
  if (params.userId) {
    const byId = await prisma.user.findUnique({
      where: { id: params.userId },
      select: userBillingSelect,
    });
    if (byId) return byId;
  }
  if (params.customerId) {
    const byCustomer = await prisma.user.findUnique({
      where: { stripeCustomerId: params.customerId },
      select: userBillingSelect,
    });
    if (byCustomer) return byCustomer;
  }
  if (params.subscriptionId) {
    const bySub = await prisma.user.findUnique({
      where: { stripeSubscriptionId: params.subscriptionId },
      select: userBillingSelect,
    });
    if (bySub) return bySub;
  }
  return null;
}

export function watermarkPrismaWhere(
  userId: string,
  event: { id: string; created: number },
) {
  return {
    id: userId,
    OR: [
      { lastStripeEventCreated: null },
      { lastStripeEventCreated: { lt: event.created } },
      {
        lastStripeEventCreated: event.created,
        OR: [
          { lastStripeEventId: null },
          { lastStripeEventId: { lt: event.id } },
        ],
      },
    ],
  };
}

function patchToUpdateData(
  patch: UserBillingPatch,
  event: { id: string; created: number },
): Record<string, unknown> {
  const data: Record<string, unknown> = {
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
    lastStripeEventCreated: event.created,
    lastStripeEventId: event.id,
  };
  if (patch.billingDisputeId !== undefined) {
    data.billingDisputeId = patch.billingDisputeId;
  }
  if (patch.billingDisputeEventCreated !== undefined) {
    data.billingDisputeEventCreated = patch.billingDisputeEventCreated;
  }
  return data;
}

async function applyPatch(
  userId: string,
  patch: UserBillingPatch,
  event: { id: string; created: number },
): Promise<"applied" | "stale"> {
  try {
    const result = await prisma.user.updateMany({
      where: watermarkPrismaWhere(userId, event),
      data: patchToUpdateData(patch, event),
    });
    if (result.count === 0) {
      logger.info(
        billingLogContext({
          eventId: event.id,
          type: patch.subscriptionStatus,
          result: "STALE_IGNORED",
        }),
        "stripe webhook skipped stale event",
      );
      return "stale";
    }
    return "applied";
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      logger.info(
        billingLogContext({
          eventId: event.id,
          result: "unique_conflict",
        }),
        "stripe webhook unique constraint handled",
      );
      return "stale";
    }
    throw err;
  }
}

async function applyWatermarkOnly(
  userId: string,
  event: { id: string; created: number },
): Promise<"applied" | "stale"> {
  try {
    const result = await prisma.user.updateMany({
      where: watermarkPrismaWhere(userId, event),
      data: {
        lastStripeEventCreated: event.created,
        lastStripeEventId: event.id,
      },
    });
    if (result.count === 0) {
      logger.info(
        billingLogContext({
          eventId: event.id,
          result: "STALE_IGNORED",
        }),
        "stripe webhook skipped stale event",
      );
      return "stale";
    }
    return "applied";
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      logger.info(
        billingLogContext({
          eventId: event.id,
          result: "unique_conflict",
        }),
        "stripe webhook unique constraint handled",
      );
      return "stale";
    }
    throw err;
  }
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
  await applyPatch(user.id, patch, event);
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

  const winsWatermark = watermarkAllows(
    user.lastStripeEventCreated,
    user.lastStripeEventId,
    event.created,
    event.id,
  );

  const data: Record<string, unknown> = {};
  if (customerId && (!user.stripeCustomerId || winsWatermark)) {
    data.stripeCustomerId = customerId;
  }
  if (subscriptionId) {
    if (!user.stripeSubscriptionId || winsWatermark) {
      data.stripeSubscriptionId = subscriptionId;
    }
  }

  if (winsWatermark) {
    data.lastStripeEventCreated = event.created;
    data.lastStripeEventId = event.id;
    try {
      const result = await prisma.user.updateMany({
        where: watermarkPrismaWhere(user.id, event),
        data,
      });
      if (result.count === 0 && (customerId || subscriptionId)) {
        await fillNullCheckoutIds(
          user.id,
          customerId,
          subscriptionId,
          event.id,
        );
      }
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        logger.info(
          billingLogContext({
            eventId: event.id,
            type: event.type,
            result: "unique_conflict",
          }),
          "checkout.session.completed unique constraint handled",
        );
        return;
      }
      throw err;
    }
    return;
  }

  await fillNullCheckoutIds(user.id, customerId, subscriptionId, event.id);
}

async function fillNullCheckoutIds(
  userId: string,
  customerId: string | null,
  subscriptionId: string | null,
  eventId: string,
): Promise<void> {
  const fill: Record<string, unknown> = {};
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      stripeCustomerId: true,
      stripeSubscriptionId: true,
    },
  });
  if (!user) return;
  if (customerId && !user.stripeCustomerId) {
    fill.stripeCustomerId = customerId;
  }
  if (subscriptionId && !user.stripeSubscriptionId) {
    fill.stripeSubscriptionId = subscriptionId;
  }
  if (Object.keys(fill).length === 0) return;
  try {
    await prisma.user.update({
      where: { id: userId },
      data: fill,
    });
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      logger.info(
        billingLogContext({
          eventId,
          type: "checkout.session.completed",
          result: "unique_conflict",
        }),
        "checkout.session.completed unique constraint handled",
      );
      return;
    }
    throw err;
  }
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
    event,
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
  await applyPatch(user.id, patch, event);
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

  const disputeId = asString(obj.id);
  await applyPatch(
    user.id,
    expiredPatch(customerId, event.created, {
      stripeSubscriptionId: user.stripeSubscriptionId,
      billingDisputeOpen: true,
      billingDisputeId: disputeId,
      billingDisputeEventCreated: event.created,
    }),
    event,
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

  if (!refundTargetsCurrentSubscription(obj, user.stripeSubscriptionId)) {
    logger.info(
      billingLogContext({
        eventId: event.id,
        type: event.type,
        result: "ignored_entitlement",
      }),
      "charge.refunded ignored; charge is not on the current subscription",
    );
    await applyWatermarkOnly(user.id, event);
    return;
  }

  await applyPatch(
    user.id,
    expiredPatch(customerId, event.created, {
      stripeSubscriptionId: user.stripeSubscriptionId,
      billingDisputeOpen: user.billingDisputeOpen === true,
    }),
    event,
  );
}

async function handleDisputeClosed(
  event: StripeEventLike,
  obj: Record<string, unknown>,
): Promise<void> {
  const customerId = customerIdFrom(obj.customer);
  const user = await findUserForEvent({ customerId });
  if (!user) return;

  const disputeId = asString(obj.id);
  const status = asString(obj.status);
  const won = status === "won";
  const matchesOpen =
    Boolean(user.billingDisputeId) &&
    disputeId === user.billingDisputeId &&
    (user.billingDisputeEventCreated == null ||
      event.created > user.billingDisputeEventCreated);

  if (!matchesOpen) {
    logger.info(
      billingLogContext({
        eventId: event.id,
        type: event.type,
        result: "ignored_entitlement",
      }),
      "charge.dispute.closed ignored; dispute id does not match the open dispute",
    );
    await applyWatermarkOnly(user.id, event);
    return;
  }

  if (won) {
    try {
      const result = await prisma.user.updateMany({
        where: watermarkPrismaWhere(user.id, event),
        data: {
          billingDisputeOpen: false,
          billingDisputeId: null,
          lastStripeEventCreated: event.created,
          lastStripeEventId: event.id,
        },
      });
      if (result.count === 0) {
        logger.info(
          billingLogContext({
            eventId: event.id,
            type: event.type,
            result: "STALE_IGNORED",
          }),
          "stripe webhook skipped stale event",
        );
      }
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        logger.info(
          billingLogContext({
            eventId: event.id,
            result: "unique_conflict",
          }),
          "stripe webhook unique constraint handled",
        );
        return;
      }
      throw err;
    }
    return;
  }

  await applyPatch(
    user.id,
    expiredPatch(user.stripeCustomerId ?? customerId ?? "", event.created, {
      stripeSubscriptionId: user.stripeSubscriptionId,
      billingDisputeOpen: true,
      billingDisputeId: user.billingDisputeId,
      billingDisputeEventCreated: user.billingDisputeEventCreated,
    }),
    event,
  );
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

async function markWebhookStatus(
  eventId: string,
  status: "PROCESSING" | "DONE" | "FAILED",
): Promise<void> {
  await prisma.stripeWebhookEvent.update({
    where: { id: eventId },
    data: { status, processedAt: new Date() },
  });
}

async function claimWebhookEvent(
  event: StripeEventLike,
): Promise<"claimed" | "duplicate"> {
  try {
    await prisma.stripeWebhookEvent.create({
      data: {
        id: event.id,
        type: event.type,
        livemode: event.livemode === true,
        status: "PROCESSING",
      },
    });
    return "claimed";
  } catch (err) {
    if (!isUniqueConstraintError(err)) throw err;
  }

  const existing = await prisma.stripeWebhookEvent.findUnique({
    where: { id: event.id },
    select: { status: true, processedAt: true },
  });
  if (!existing) return "duplicate";

  const status = existing.status;
  const processedAt = existing.processedAt;
  const age =
    processedAt instanceof Date
      ? Date.now() - processedAt.getTime()
      : Number.POSITIVE_INFINITY;
  const reprocess =
    status === "FAILED" ||
    (status === "PROCESSING" && age > WEBHOOK_PROCESSING_TIMEOUT_MS);
  if (!reprocess) return "duplicate";

  await prisma.stripeWebhookEvent.update({
    where: { id: event.id },
    data: {
      status: "PROCESSING",
      type: event.type,
      processedAt: new Date(),
    },
  });
  return "claimed";
}

/**
 * Record the Stripe event id first (unique PK). Duplicates of DONE (or
 * in-flight PROCESSING within the timeout) return duplicate. FAILED and
 * stuck PROCESSING rows are reprocessed.
 */
export async function processStripeEvent(
  event: StripeEventLike,
): Promise<"processed" | "duplicate" | "ignored"> {
  const claim = await claimWebhookEvent(event);
  if (claim === "duplicate") return "duplicate";

  try {
    const handled = (HANDLED_STRIPE_EVENT_TYPES as readonly string[]).includes(
      event.type,
    );
    if (!handled) {
      await markWebhookStatus(event.id, "DONE");
      return "ignored";
    }
    await dispatchStripeEvent(event);
    await markWebhookStatus(event.id, "DONE");
    return "processed";
  } catch (err) {
    await markWebhookStatus(event.id, "FAILED").catch(() => undefined);
    throw err;
  }
}

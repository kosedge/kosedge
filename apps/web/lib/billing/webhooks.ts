import { randomUUID } from "node:crypto";
import { Prisma, SubscriptionStatus } from "#prisma";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { billingLogContext } from "@/lib/billing/log";
import {
  expiredPatch,
  mapStripeStatus,
  periodFromStripeObject,
  refundEntitlementAction,
  refundRevokeDecision,
  snapshotToUserPatch,
  subscriptionIdFromInvoice,
  unixToDate,
  watermarkAllows,
  type PeriodFields,
  type UserBillingPatch,
} from "@/lib/billing/sync";
import {
  customerIdFromInvoice,
  deletePendingDispute,
  findClosedDispute,
  idsFromCharge,
  invoiceIdFromObject,
  listPendingDisputes,
  lookupPaymentJoin,
  paymentIntentFromInvoicePayment,
  persistPendingDispute,
  recordClosedDispute,
  subscriptionFromInvoiceObject,
  upsertChargeMap,
  upsertInvoiceMap,
  upsertPaymentIntentMap,
} from "@/lib/billing/payment-mapping";
import { clearPendingCheckoutsForUser } from "@/lib/billing/pending-checkout";

export const HANDLED_STRIPE_EVENT_TYPES = [
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "invoice.paid",
  "invoice.payment_succeeded",
  "invoice_payment.paid",
  "invoice.payment_failed",
  "charge.succeeded",
  "charge.dispute.created",
  "charge.dispute.closed",
  "charge.refunded",
] as const;

/** Mapping-only events must not write lastStripeEventCreated / lastStripeEventId. */
export const MAPPING_ONLY_STRIPE_EVENT_TYPES = [
  "invoice.paid",
  "invoice.payment_succeeded",
  "invoice_payment.paid",
  "charge.succeeded",
] as const;

export const UNRESOLVED_DISPUTE_CODE = "UNRESOLVED_DISPUTE";

export class UnresolvedStripeDisputeError extends Error {
  readonly code = UNRESOLVED_DISPUTE_CODE;
  constructor() {
    super(UNRESOLVED_DISPUTE_CODE);
    this.name = "UnresolvedStripeDisputeError";
  }
}

export type HandledStripeEventType =
  (typeof HANDLED_STRIPE_EVENT_TYPES)[number];

export type StripeEventLike = {
  id: string;
  type: string;
  created: number;
  livemode?: boolean;
  data: { object: Record<string, unknown> };
};

/** F6: PROCESSING claims older than this lease may be reclaimed. */
export const WEBHOOK_CLAIM_LEASE_MS = 10 * 60 * 1000;
/** @deprecated Use WEBHOOK_CLAIM_LEASE_MS. */
export const WEBHOOK_PROCESSING_TIMEOUT_MS = WEBHOOK_CLAIM_LEASE_MS;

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

/** Unexpanded checkout `subscription` is a string id — status unknown, fail closed. */
function subscriptionStatusFromCheckout(subscription: unknown): string | null {
  if (!subscription || typeof subscription !== "object") return null;
  return asString((subscription as { status?: unknown }).status);
}

function isPaidLikeStatus(status: SubscriptionStatus | null): boolean {
  return (
    status === SubscriptionStatus.ACTIVE ||
    status === SubscriptionStatus.TRIAL ||
    status === SubscriptionStatus.PAST_DUE ||
    status === SubscriptionStatus.CANCELLED
  );
}

function isNewActiveStatus(status: SubscriptionStatus): boolean {
  return (
    status === SubscriptionStatus.ACTIVE || status === SubscriptionStatus.TRIAL
  );
}

function logDualPaidSubscription(event: StripeEventLike): void {
  logger.warn(
    billingLogContext({
      eventId: event.id,
      type: event.type,
      code: "DUAL_PAID_SUBSCRIPTION",
    }),
    "dual paid subscription detected",
  );
}

type UserLookup = {
  id: string;
  lastStripeEventCreated: number | null;
  lastStripeEventId: string | null;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  subscriptionStatus: SubscriptionStatus | null;
  billingDisputeOpen: boolean;
  billingDisputeId: string | null;
  billingDisputeEventCreated: number | null;
  refundRevokedAt: Date | null;
};

const userBillingSelect = {
  id: true,
  lastStripeEventCreated: true,
  lastStripeEventId: true,
  stripeCustomerId: true,
  stripeSubscriptionId: true,
  subscriptionStatus: true,
  billingDisputeOpen: true,
  billingDisputeId: true,
  billingDisputeEventCreated: true,
  refundRevokedAt: true,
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
  if (patch.refundRevokedAt !== undefined) {
    data.refundRevokedAt = patch.refundRevokedAt;
  }
  return data;
}

function revocationData(patch: UserBillingPatch): Record<string, unknown> {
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
  };
  if (patch.billingDisputeId !== undefined) {
    data.billingDisputeId = patch.billingDisputeId;
  }
  if (patch.billingDisputeEventCreated !== undefined) {
    data.billingDisputeEventCreated = patch.billingDisputeEventCreated;
  }
  if (patch.refundRevokedAt !== undefined) {
    data.refundRevokedAt = patch.refundRevokedAt;
  }
  return data;
}

type GrantWriteOpts = {
  allowRefundRevoked?: boolean;
  subscriptionId?: string | null;
};

function grantingWhere(
  userId: string,
  event: { id: string; created: number },
  opts: GrantWriteOpts = {},
): Prisma.UserWhereInput {
  const where: Prisma.UserWhereInput = {
    ...watermarkPrismaWhere(userId, event),
    billingDisputeOpen: false,
    ...(opts.allowRefundRevoked ? {} : { refundRevokedAt: null }),
  };
  if (!opts.allowRefundRevoked) {
    // SQL `status <> EXPIRED` is UNKNOWN when status IS NULL, so a first
    // grant on a never-subscribed user would no-op. Treat NULL as not EXPIRED.
    const storedSubOrNotExpired: Prisma.UserWhereInput[] = [
      { subscriptionStatus: { not: SubscriptionStatus.EXPIRED } },
      { subscriptionStatus: null },
    ];
    if (opts.subscriptionId) {
      storedSubOrNotExpired.unshift({
        stripeSubscriptionId: opts.subscriptionId,
      });
    }
    where.AND = [{ OR: storedSubOrNotExpired }];
  }
  return where;
}

async function applyPatch(
  userId: string,
  patch: UserBillingPatch,
  event: { id: string; created: number },
  opts: GrantWriteOpts = {},
): Promise<"applied" | "stale"> {
  const result = await prisma.user.updateMany({
    where: grantingWhere(userId, event, opts),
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
}

async function applyWatermarkOnly(
  userId: string,
  event: { id: string; created: number },
): Promise<"applied" | "stale"> {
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
}

/**
 * Full refund / dispute.created: entitlement revoke is sticky and ignores
 * watermark order. Watermark still advances only when this event wins.
 * Retry once on write failure; never swallow P2002.
 */
async function applyRevocation(
  userId: string,
  patch: UserBillingPatch,
  event: { id: string; created: number },
  opts: { advanceWatermark?: boolean } = {},
): Promise<void> {
  const write = async () => {
    const result = await prisma.user.updateMany({
      where: { id: userId },
      data: revocationData(patch),
    });
    if (result.count === 0) {
      throw new Error("revocation_write_missed");
    }
    if (opts.advanceWatermark !== false) {
      await applyWatermarkOnly(userId, event);
    }
  };
  try {
    await write();
  } catch {
    await write();
  }
}

function metadataUserId(obj: Record<string, unknown>): string | null {
  const metadata = obj.metadata;
  if (metadata && typeof metadata === "object") {
    return asString((metadata as { userId?: unknown }).userId);
  }
  return null;
}

function stickyRevoked(user: UserLookup): boolean {
  return (
    user.billingDisputeOpen === true ||
    user.refundRevokedAt != null ||
    user.subscriptionStatus === SubscriptionStatus.EXPIRED
  );
}

function winsWatermarkFor(
  user: UserLookup,
  event: { id: string; created: number },
): boolean {
  return watermarkAllows(
    user.lastStripeEventCreated,
    user.lastStripeEventId,
    event.created,
    event.id,
  );
}

/**
 * Refund EXPIRED clears on a different, newer ACTIVE (paid) sub while
 * refundRevokedAt is still set. TRIAL / trialing never clears a refund
 * marker. Checkout CAS requires payment_status paid AND an expanded
 * subscription status of active (unexpanded id fails closed). After
 * checkout CAS has already cleared the flag and stored sub B, a matching
 * B snapshot may grant. isNewActiveStatus still allows TRIAL for
 * non-refund-revoked EXPIRED same-sub restore.
 */
function canClearRefundRevocation(
  user: UserLookup,
  subscriptionId: string | null,
  mapped: SubscriptionStatus | null,
  winsWatermark: boolean,
): boolean {
  if (user.billingDisputeOpen === true) return false;
  if (!subscriptionId || mapped == null) return false;
  if (!winsWatermark) return false;

  const refundFlag = user.refundRevokedAt != null;
  if (refundFlag && subscriptionId !== user.stripeSubscriptionId) {
    return mapped === SubscriptionStatus.ACTIVE;
  }
  if (
    !refundFlag &&
    user.subscriptionStatus === SubscriptionStatus.EXPIRED &&
    subscriptionId === user.stripeSubscriptionId
  ) {
    return isNewActiveStatus(mapped);
  }
  return false;
}

function canClearRefundViaCheckout(
  user: UserLookup,
  subscriptionId: string | null,
  winsWatermark: boolean,
  paymentStatus: string | null,
  subscriptionStatus: string | null,
): boolean {
  const refundSticky =
    user.refundRevokedAt != null ||
    user.subscriptionStatus === SubscriptionStatus.EXPIRED;
  return (
    refundSticky &&
    user.billingDisputeOpen !== true &&
    Boolean(subscriptionId) &&
    subscriptionId !== user.stripeSubscriptionId &&
    winsWatermark &&
    paymentStatus === "paid" &&
    subscriptionStatus === "active"
  );
}

function preserveDisputeFields(
  patch: UserBillingPatch,
  user: UserLookup,
): UserBillingPatch {
  if (!user.billingDisputeOpen) return patch;
  patch.billingDisputeOpen = true;
  patch.billingDisputeId = user.billingDisputeId;
  patch.billingDisputeEventCreated = user.billingDisputeEventCreated;
  return patch;
}

async function holdStickyRevocation(
  user: UserLookup,
  event: StripeEventLike,
): Promise<void> {
  logger.info(
    billingLogContext({
      eventId: event.id,
      type: event.type,
      result: "STICKY_REVOKE_HELD",
    }),
    "stripe webhook held sticky revocation",
  );
  if (winsWatermarkFor(user, event)) {
    await applyWatermarkOnly(user.id, event);
  }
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

  if (
    user.stripeSubscriptionId &&
    subscriptionId &&
    user.stripeSubscriptionId !== subscriptionId &&
    isPaidLikeStatus(user.subscriptionStatus)
  ) {
    logDualPaidSubscription(event);
  }

  const period = periodFromStripeObject(obj as PeriodFields);
  const status = asString(obj.status) ?? "canceled";
  const cancelAtPeriodEnd = obj.cancel_at_period_end === true;
  const mapped = mapStripeStatus({ status, cancelAtPeriodEnd });
  const winsWatermark = winsWatermarkFor(user, event);

  if (stickyRevoked(user)) {
    if (
      !canClearRefundRevocation(user, subscriptionId, mapped, winsWatermark)
    ) {
      await holdStickyRevocation(user, event);
      return;
    }
  }

  const clearingRefund = canClearRefundRevocation(
    user,
    subscriptionId,
    mapped,
    winsWatermark,
  );
  const patch = preserveDisputeFields(
    snapshotToUserPatch(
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
      {
        disputeOpen:
          user.billingDisputeOpen === true || extras.disputeOpen === true,
        clearRefund: clearingRefund,
      },
    ),
    user,
  );
  await applyPatch(user.id, patch, event, {
    allowRefundRevoked: clearingRefund,
    subscriptionId,
  });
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

  if (
    user.stripeSubscriptionId &&
    subscriptionId &&
    user.stripeSubscriptionId !== subscriptionId &&
    isPaidLikeStatus(user.subscriptionStatus)
  ) {
    logDualPaidSubscription(event);
  }

  const winsWatermark = winsWatermarkFor(user, event);
  const paymentStatus = asString(obj.payment_status);
  const checkoutSubStatus = subscriptionStatusFromCheckout(obj.subscription);

  if (stickyRevoked(user)) {
    if (
      subscriptionId &&
      canClearRefundViaCheckout(
        user,
        subscriptionId,
        winsWatermark,
        paymentStatus,
        checkoutSubStatus,
      )
    ) {
      const cleared = await prisma.user.updateMany({
        where: {
          ...watermarkPrismaWhere(user.id, event),
          billingDisputeOpen: false,
          refundRevokedAt: { not: null },
          stripeSubscriptionId: user.stripeSubscriptionId,
        },
        data: {
          refundRevokedAt: null,
          lastStripeEventCreated: event.created,
          lastStripeEventId: event.id,
          stripeSubscriptionId: subscriptionId,
        },
      });
      if (cleared.count === 0) {
        logger.info(
          billingLogContext({
            eventId: event.id,
            type: event.type,
            result: "STALE_IGNORED",
          }),
          "checkout.session.completed refund-clear lost the conditional write",
        );
        return;
      }
      await fillNullCheckoutIds(user.id, customerId, subscriptionId, event.id);
      await clearPendingCheckoutsForUser(user.id);
      return;
    }
    logger.info(
      billingLogContext({
        eventId: event.id,
        type: event.type,
        result: "STICKY_REVOKE_HELD",
      }),
      "stripe webhook held sticky revocation",
    );
    return;
  }

  await fillNullCheckoutIds(user.id, customerId, subscriptionId, event.id);
  await clearPendingCheckoutsForUser(user.id);
}

async function fillNullCheckoutIds(
  userId: string,
  customerId: string | null,
  subscriptionId: string | null,
  eventId: string,
): Promise<void> {
  try {
    if (customerId) {
      await prisma.user.updateMany({
        where: { id: userId, stripeCustomerId: null },
        data: { stripeCustomerId: customerId },
      });
    }
    if (subscriptionId) {
      await prisma.user.updateMany({
        where: { id: userId, stripeSubscriptionId: null },
        data: { stripeSubscriptionId: subscriptionId },
      });
    }
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      logger.info(
        billingLogContext({
          eventId,
          type: "checkout.session.completed",
          code: "CHECKOUT_ID_UNIQUE_CONFLICT",
        }),
        "checkout.session.completed unique constraint",
      );
      throw err;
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

  await clearPendingCheckoutsForUser(user.id);

  if (stickyRevoked(user)) {
    await holdStickyRevocation(user, event);
    return;
  }

  const period = periodFromStripeObject(obj as PeriodFields);
  const endedAt =
    unixToDate(typeof obj.ended_at === "number" ? obj.ended_at : null) ??
    new Date(event.created * 1000);
  await applyPatch(
    user.id,
    preserveDisputeFields(
      expiredPatch(customerId, event.created, {
        stripeSubscriptionId: subscriptionId,
        stripePriceId: period.priceId,
        subscriptionStart: period.start,
        subscriptionEnd: endedAt,
        billingDisputeOpen: user.billingDisputeOpen === true,
      }),
      user,
    ),
    event,
    { subscriptionId },
  );
}

async function handleInvoicePaymentFailed(
  event: StripeEventLike,
  obj: Record<string, unknown>,
): Promise<void> {
  const customerId = customerIdFrom(obj.customer);
  const subscriptionId = subscriptionIdFromInvoice(obj);
  const user = await findUserForEvent({
    userId: metadataUserId(obj),
    customerId,
    subscriptionId,
  });
  if (!user || !customerId) return;

  if (stickyRevoked(user)) {
    await holdStickyRevocation(user, event);
    return;
  }

  const periodEnd = unixToDate(
    typeof obj.period_end === "number" ? obj.period_end : null,
  );

  const patch = preserveDisputeFields(
    snapshotToUserPatch(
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
      { disputeOpen: user.billingDisputeOpen === true },
    ),
    user,
  );
  await applyPatch(user.id, patch, event, { subscriptionId });
}

async function applyPendingClosedDispute(row: {
  disputeId: string;
  chargeId: string | null;
  paymentIntentId: string | null;
  eventCreated: number;
  status: string | null;
}): Promise<boolean> {
  const mapping = await lookupPaymentJoin({
    chargeId: row.chargeId,
    paymentIntentId: row.paymentIntentId,
  });
  if (!mapping) return false;
  const user = await findUserForEvent({ userId: mapping.userId });
  if (!user) return false;
  await recordClosedDispute({
    disputeId: row.disputeId,
    status: row.status ?? "closed",
    eventCreated: row.eventCreated,
  });
  if (row.status === "won") {
    await prisma.user.updateMany({
      where: {
        id: user.id,
        billingDisputeId: row.disputeId,
        billingDisputeOpen: true,
      },
      data: {
        billingDisputeOpen: false,
        billingDisputeId: null,
      },
    });
    await deletePendingDispute(row.disputeId);
    return true;
  }
  if (!mappingTargetsCurrentSubscription(mapping, user)) {
    await deletePendingDispute(row.disputeId);
    return true;
  }
  await applyRevocation(
    user.id,
    expiredPatch(user.stripeCustomerId ?? "", row.eventCreated, {
      stripeSubscriptionId: user.stripeSubscriptionId,
      billingDisputeOpen: true,
      billingDisputeId: row.disputeId,
      billingDisputeEventCreated: row.eventCreated,
    }),
    { id: `pending:${row.disputeId}`, created: row.eventCreated },
    { advanceWatermark: false },
  );
  await deletePendingDispute(row.disputeId);
  return true;
}

async function applyPendingDisputeRevocations(): Promise<void> {
  const pending = await listPendingDisputes();
  for (const row of pending) {
    if (row.closed) {
      await applyPendingClosedDispute(row);
      continue;
    }
    const mapping = await lookupPaymentJoin({
      chargeId: row.chargeId,
      paymentIntentId: row.paymentIntentId,
    });
    if (!mapping) continue;
    const user = await findUserForEvent({ userId: mapping.userId });
    if (!user) continue;
    if (!mappingTargetsCurrentSubscription(mapping, user)) {
      await deletePendingDispute(row.disputeId);
      continue;
    }
    const closed = await findClosedDispute(row.disputeId);
    if (closed) {
      await deletePendingDispute(row.disputeId);
      continue;
    }
    await applyRevocation(
      user.id,
      expiredPatch(user.stripeCustomerId ?? "", row.eventCreated, {
        stripeSubscriptionId: user.stripeSubscriptionId,
        billingDisputeOpen: true,
        billingDisputeId: row.disputeId,
        billingDisputeEventCreated: row.eventCreated,
      }),
      { id: `pending:${row.disputeId}`, created: row.eventCreated },
      { advanceWatermark: false },
    );
    await deletePendingDispute(row.disputeId);
  }
}

async function recordInvoicePaidMap(
  obj: Record<string, unknown>,
): Promise<void> {
  const invoiceId = invoiceIdFromObject(obj);
  if (!invoiceId) return;
  await upsertInvoiceMap({
    invoiceId,
    customerId: customerIdFromInvoice(obj),
    subscriptionId: subscriptionFromInvoiceObject(obj),
  });
  await applyPendingDisputeRevocations();
}

async function handleInvoicePaymentPaid(
  obj: Record<string, unknown>,
): Promise<void> {
  const ids = paymentIntentFromInvoicePayment(obj);
  if (!ids.paymentIntentId) return;
  await upsertPaymentIntentMap({
    paymentIntentId: ids.paymentIntentId,
    invoiceId: ids.invoiceId,
  });
  await applyPendingDisputeRevocations();
}

async function handleChargeSucceeded(
  obj: Record<string, unknown>,
): Promise<void> {
  const ids = idsFromCharge(obj);
  if (!ids.chargeId || !ids.paymentIntentId) return;
  await upsertChargeMap({
    chargeId: ids.chargeId,
    paymentIntentId: ids.paymentIntentId,
  });
  await applyPendingDisputeRevocations();
}

async function resolveMappedUser(input: {
  chargeId: string | null;
  paymentIntentId: string | null;
}): Promise<{
  user: UserLookup;
  mapping: { userId: string; subscriptionId: string | null };
} | null> {
  const mapping = await lookupPaymentJoin(input);
  if (!mapping) return null;
  const user = await findUserForEvent({ userId: mapping.userId });
  if (!user) return null;
  return { user, mapping };
}

function mappingTargetsCurrentSubscription(
  mapping: { subscriptionId: string | null },
  user: UserLookup,
): boolean {
  if (!mapping.subscriptionId || !user.stripeSubscriptionId) return true;
  return mapping.subscriptionId === user.stripeSubscriptionId;
}

async function failUnresolvedDispute(event: StripeEventLike): Promise<never> {
  logger.warn(
    billingLogContext({
      eventId: event.id,
      type: event.type,
      code: UNRESOLVED_DISPUTE_CODE,
    }),
    "unresolved stripe dispute",
  );
  throw new UnresolvedStripeDisputeError();
}

async function handleDisputeCreated(
  event: StripeEventLike,
  obj: Record<string, unknown>,
): Promise<void> {
  const chargeId = customerIdFrom(obj.charge);
  const paymentIntentId = customerIdFrom(obj.payment_intent);
  const disputeId = asString(obj.id);
  const status = asString(obj.status);
  if (disputeId) {
    const closed = await findClosedDispute(disputeId);
    if (closed) {
      logger.info(
        billingLogContext({
          eventId: event.id,
          type: event.type,
          result: "ignored_entitlement",
        }),
        "charge.dispute.created ignored; dispute id is already closed",
      );
      return;
    }
  }
  const resolved = await resolveMappedUser({ chargeId, paymentIntentId });
  if (!resolved) {
    if (disputeId) {
      await persistPendingDispute({
        disputeId,
        chargeId,
        paymentIntentId,
        eventCreated: event.created,
        status,
        closed: false,
      });
    }
    return await failUnresolvedDispute(event);
  }
  const { user, mapping } = resolved;

  if (!mappingTargetsCurrentSubscription(mapping, user)) {
    logger.info(
      billingLogContext({
        eventId: event.id,
        type: event.type,
        result: "ignored_entitlement",
      }),
      "charge.dispute.created ignored; charge is not on the current subscription",
    );
    await applyWatermarkOnly(user.id, event);
    if (disputeId) await deletePendingDispute(disputeId);
    return;
  }

  await applyRevocation(
    user.id,
    expiredPatch(user.stripeCustomerId ?? "", event.created, {
      stripeSubscriptionId: user.stripeSubscriptionId,
      billingDisputeOpen: true,
      billingDisputeId: disputeId,
      billingDisputeEventCreated: event.created,
    }),
    event,
  );
  if (disputeId) await deletePendingDispute(disputeId);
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

  const chargeId = asString(obj.id);
  const paymentIntentId = customerIdFrom(obj.payment_intent);
  const mapping = await lookupPaymentJoin({ chargeId, paymentIntentId });

  if (mapping) {
    const user = await findUserForEvent({ userId: mapping.userId });
    if (!user) {
      logger.warn(
        billingLogContext({ eventId: event.id, type: event.type }),
        "charge.refunded user not found",
      );
      return;
    }
    if (!mappingTargetsCurrentSubscription(mapping, user)) {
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
    await applyRevocation(
      user.id,
      expiredPatch(user.stripeCustomerId ?? "", event.created, {
        stripeSubscriptionId: user.stripeSubscriptionId,
        billingDisputeOpen: user.billingDisputeOpen === true,
        refundRevokedAt: new Date(event.created * 1000),
      }),
      event,
    );
    await clearPendingCheckoutsForUser(user.id);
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

  if (
    refundRevokeDecision(obj, {
      stripeSubscriptionId: user.stripeSubscriptionId,
      stripeCustomerId: user.stripeCustomerId,
    }) === "ignore"
  ) {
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

  await applyRevocation(
    user.id,
    expiredPatch(customerId, event.created, {
      stripeSubscriptionId: user.stripeSubscriptionId,
      billingDisputeOpen: user.billingDisputeOpen === true,
      refundRevokedAt: new Date(event.created * 1000),
    }),
    event,
  );
  await clearPendingCheckoutsForUser(user.id);
}

async function handleDisputeClosed(
  event: StripeEventLike,
  obj: Record<string, unknown>,
): Promise<void> {
  const chargeId = customerIdFrom(obj.charge);
  const paymentIntentId = customerIdFrom(obj.payment_intent);
  const disputeId = asString(obj.id);
  const status = asString(obj.status);
  if (disputeId) {
    await recordClosedDispute({
      disputeId,
      status: status ?? "closed",
      eventCreated: event.created,
    });
  }
  const resolved = await resolveMappedUser({ chargeId, paymentIntentId });
  if (!resolved) {
    if (disputeId) {
      await persistPendingDispute({
        disputeId,
        chargeId,
        paymentIntentId,
        eventCreated: event.created,
        status,
        closed: true,
      });
    }
    return await failUnresolvedDispute(event);
  }
  const { user } = resolved;
  if (disputeId) await deletePendingDispute(disputeId);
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
    const result = await prisma.user.updateMany({
      where: {
        ...watermarkPrismaWhere(user.id, event),
        billingDisputeId: disputeId,
        billingDisputeOpen: true,
      },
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
    return;
  }

  await applyRevocation(
    user.id,
    expiredPatch(user.stripeCustomerId ?? "", event.created, {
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
    case "invoice.paid":
    case "invoice.payment_succeeded":
      await recordInvoicePaidMap(obj);
      return;
    case "invoice_payment.paid":
      await handleInvoicePaymentPaid(obj);
      return;
    case "invoice.payment_failed":
      await handleInvoicePaymentFailed(event, obj);
      return;
    case "charge.succeeded":
      await handleChargeSucceeded(obj);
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
  claimToken: string,
  status: "PROCESSING" | "DONE" | "FAILED",
): Promise<{ count: number }> {
  return prisma.stripeWebhookEvent.updateMany({
    where: { id: eventId, claimToken },
    data: { status, processedAt: new Date() },
  });
}

async function claimWebhookEvent(
  event: StripeEventLike,
): Promise<
  { outcome: "claimed"; claimToken: string } | { outcome: "duplicate" }
> {
  const claimToken = randomUUID();
  const now = new Date();
  const leaseCutoff = new Date(now.getTime() - WEBHOOK_CLAIM_LEASE_MS);

  try {
    await prisma.stripeWebhookEvent.create({
      data: {
        id: event.id,
        type: event.type,
        livemode: event.livemode === true,
        status: "PROCESSING",
        claimToken,
        claimedAt: now,
        processedAt: now,
      },
    });
    return { outcome: "claimed", claimToken };
  } catch (err) {
    if (!isUniqueConstraintError(err)) throw err;
  }

  const claimed = await prisma.stripeWebhookEvent.updateMany({
    where: {
      id: event.id,
      OR: [
        { status: "FAILED" },
        {
          status: "PROCESSING",
          OR: [{ claimedAt: null }, { claimedAt: { lt: leaseCutoff } }],
        },
      ],
    },
    data: {
      status: "PROCESSING",
      type: event.type,
      claimToken,
      claimedAt: now,
      processedAt: now,
    },
  });
  if (claimed.count !== 1) return { outcome: "duplicate" };
  return { outcome: "claimed", claimToken };
}

/**
 * Record the Stripe event id first (unique PK). Duplicates of DONE (or
 * in-flight PROCESSING within the lease) return duplicate. FAILED and
 * PROCESSING past the lease are reclaimed atomically via claimToken.
 */
export async function processStripeEvent(
  event: StripeEventLike,
): Promise<"processed" | "duplicate" | "ignored"> {
  const claim = await claimWebhookEvent(event);
  if (claim.outcome === "duplicate") return "duplicate";
  const { claimToken } = claim;

  try {
    const handled = (HANDLED_STRIPE_EVENT_TYPES as readonly string[]).includes(
      event.type,
    );
    if (!handled) {
      await markWebhookStatus(event.id, claimToken, "DONE");
      return "ignored";
    }
    await dispatchStripeEvent(event);
    await markWebhookStatus(event.id, claimToken, "DONE");
    return "processed";
  } catch (err) {
    await markWebhookStatus(event.id, claimToken, "FAILED").catch(
      () => undefined,
    );
    throw err;
  }
}

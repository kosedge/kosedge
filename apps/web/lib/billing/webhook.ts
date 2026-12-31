import "server-only";

import type Stripe from "stripe";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { stripeObjectId } from "@/lib/billing/ids";
import {
  patchFromDeletion,
  patchFromDisputeCreated,
  patchFromPaymentFailed,
  patchFromSubscription,
} from "@/lib/billing/sync";
import { SubscriptionStatus } from "#prisma";

const HANDLED_TYPES = new Set([
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "invoice.payment_failed",
  "charge.dispute.created",
  "charge.dispute.closed",
]);

type UserRow = {
  id: string;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  subscriptionGraceUntil: Date | null;
  subscriptionStatus: SubscriptionStatus | null;
};

function asSubscription(obj: unknown): Stripe.Subscription | null {
  if (!obj || typeof obj !== "object") return null;
  const rec = obj as { object?: string; id?: string };
  if (rec.object === "subscription" && typeof rec.id === "string") {
    return obj as Stripe.Subscription;
  }
  return null;
}

function asCheckoutSession(obj: unknown): Stripe.Checkout.Session | null {
  if (!obj || typeof obj !== "object") return null;
  const rec = obj as { object?: string; id?: string };
  if (rec.object === "checkout.session" && typeof rec.id === "string") {
    return obj as Stripe.Checkout.Session;
  }
  return null;
}

function asInvoice(obj: unknown): Stripe.Invoice | null {
  if (!obj || typeof obj !== "object") return null;
  const rec = obj as { object?: string; id?: string };
  if (rec.object === "invoice" && typeof rec.id === "string") {
    return obj as Stripe.Invoice;
  }
  return null;
}

function asDispute(obj: unknown): Stripe.Dispute | null {
  if (!obj || typeof obj !== "object") return null;
  const rec = obj as { object?: string; id?: string };
  if (rec.object === "dispute" && typeof rec.id === "string") {
    return obj as Stripe.Dispute;
  }
  return null;
}

function invoiceSubscriptionId(invoice: Stripe.Invoice): string | null {
  const parent = invoice.parent;
  const nested = parent?.subscription_details?.subscription;
  return stripeObjectId(nested ?? null);
}

function invoiceCustomerId(invoice: Stripe.Invoice): string | null {
  return stripeObjectId(invoice.customer ?? null);
}

async function findUserById(id: string | null): Promise<UserRow | null> {
  if (!id) return null;
  return prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      stripeCustomerId: true,
      stripeSubscriptionId: true,
      subscriptionGraceUntil: true,
      subscriptionStatus: true,
    },
  });
}

async function findUserByStripeCustomer(
  customerId: string | null,
): Promise<UserRow | null> {
  if (!customerId) return null;
  return prisma.user.findUnique({
    where: { stripeCustomerId: customerId },
    select: {
      id: true,
      stripeCustomerId: true,
      stripeSubscriptionId: true,
      subscriptionGraceUntil: true,
      subscriptionStatus: true,
    },
  });
}

async function findUserByStripeSubscription(
  subscriptionId: string | null,
): Promise<UserRow | null> {
  if (!subscriptionId) return null;
  return prisma.user.findUnique({
    where: { stripeSubscriptionId: subscriptionId },
    select: {
      id: true,
      stripeCustomerId: true,
      stripeSubscriptionId: true,
      subscriptionGraceUntil: true,
      subscriptionStatus: true,
    },
  });
}

async function findUserForSubscription(
  sub: Stripe.Subscription,
): Promise<UserRow | null> {
  const fromMeta = await findUserById(sub.metadata?.userId ?? null);
  if (fromMeta) return fromMeta;
  const fromSub = await findUserByStripeSubscription(sub.id);
  if (fromSub) return fromSub;
  return findUserByStripeCustomer(stripeObjectId(sub.customer));
}

async function applyUserPatch(
  userId: string,
  patch: Record<string, unknown>,
): Promise<void> {
  await prisma.user.update({
    where: { id: userId },
    data: patch,
  });
}

async function handleCheckoutCompleted(
  session: Stripe.Checkout.Session,
): Promise<void> {
  const userId =
    session.client_reference_id ?? session.metadata?.userId ?? null;
  const customerId = stripeObjectId(session.customer);
  const subscriptionId = stripeObjectId(session.subscription);
  const user =
    (await findUserById(userId)) ??
    (await findUserByStripeCustomer(customerId));
  if (!user) {
    logger.warn(
      {
        eventType: "checkout.session.completed",
        hasCustomer: Boolean(customerId),
      },
      "Stripe checkout completed with no matching user",
    );
    return;
  }
  await applyUserPatch(user.id, {
    ...(customerId ? { stripeCustomerId: customerId } : {}),
    ...(subscriptionId ? { stripeSubscriptionId: subscriptionId } : {}),
  });
}

async function handleSubscriptionUpsert(
  sub: Stripe.Subscription,
): Promise<void> {
  const user = await findUserForSubscription(sub);
  if (!user) {
    logger.warn(
      { eventType: "customer.subscription", subscriptionId: sub.id },
      "Stripe subscription event with no matching user",
    );
    return;
  }
  const patch = patchFromSubscription(
    sub,
    new Date(),
    user.subscriptionGraceUntil,
  );
  await applyUserPatch(user.id, {
    ...patch,
    stripeCustomerId: patch.stripeCustomerId ?? user.stripeCustomerId,
  });
}

async function handleSubscriptionDeleted(
  sub: Stripe.Subscription,
): Promise<void> {
  const user = await findUserForSubscription(sub);
  if (!user) {
    logger.warn(
      { eventType: "customer.subscription.deleted", subscriptionId: sub.id },
      "Stripe subscription deleted with no matching user",
    );
    return;
  }
  await applyUserPatch(user.id, patchFromDeletion(sub));
}

async function handleInvoicePaymentFailed(
  invoice: Stripe.Invoice,
): Promise<void> {
  const subscriptionId = invoiceSubscriptionId(invoice);
  const customerId = invoiceCustomerId(invoice);
  const user =
    (await findUserByStripeSubscription(subscriptionId)) ??
    (await findUserByStripeCustomer(customerId)) ??
    (await findUserById(invoice.metadata?.userId ?? null));
  if (!user) {
    logger.warn(
      { eventType: "invoice.payment_failed" },
      "Stripe invoice.payment_failed with no matching user",
    );
    return;
  }
  await applyUserPatch(
    user.id,
    patchFromPaymentFailed(new Date(), user.subscriptionGraceUntil),
  );
}

function disputeCustomerId(dispute: Stripe.Dispute): string | null {
  const rec = dispute as Stripe.Dispute & {
    customer?: string | { id?: string };
  };
  const direct = stripeObjectId(rec.customer ?? null);
  if (direct) return direct;
  const charge = dispute.charge;
  if (charge && typeof charge === "object") {
    return stripeObjectId(charge.customer ?? null);
  }
  return null;
}

async function handleDisputeCreated(dispute: Stripe.Dispute): Promise<void> {
  const customerId = disputeCustomerId(dispute);
  const user = await findUserByStripeCustomer(customerId);
  if (!user) {
    logger.warn(
      { eventType: "charge.dispute.created", disputeId: dispute.id },
      "Stripe dispute with no matching user",
    );
    return;
  }
  await applyUserPatch(user.id, patchFromDisputeCreated());
}

async function handleDisputeClosed(dispute: Stripe.Dispute): Promise<void> {
  if (dispute.status !== "won") return;
  const customerId = disputeCustomerId(dispute);
  const user = await findUserByStripeCustomer(customerId);
  if (!user) return;
  if (user.subscriptionStatus !== SubscriptionStatus.EXPIRED) return;
  if (!user.stripeSubscriptionId) return;
  // Won disputes restore ACTIVE only when a subscription id is still on file.
  // Period end is unknown here; fail closed unless subscription.updated follows.
  await applyUserPatch(user.id, {
    subscriptionStatus: SubscriptionStatus.ACTIVE,
    subscriptionGraceUntil: null,
  });
}

async function dispatch(event: Stripe.Event): Promise<void> {
  switch (event.type) {
    case "checkout.session.completed": {
      const session = asCheckoutSession(event.data.object);
      if (session) await handleCheckoutCompleted(session);
      return;
    }
    case "customer.subscription.created":
    case "customer.subscription.updated": {
      const sub = asSubscription(event.data.object);
      if (sub) await handleSubscriptionUpsert(sub);
      return;
    }
    case "customer.subscription.deleted": {
      const sub = asSubscription(event.data.object);
      if (sub) await handleSubscriptionDeleted(sub);
      return;
    }
    case "invoice.payment_failed": {
      const invoice = asInvoice(event.data.object);
      if (invoice) await handleInvoicePaymentFailed(invoice);
      return;
    }
    case "charge.dispute.created": {
      const dispute = asDispute(event.data.object);
      if (dispute) await handleDisputeCreated(dispute);
      return;
    }
    case "charge.dispute.closed": {
      const dispute = asDispute(event.data.object);
      if (dispute) await handleDisputeClosed(dispute);
      return;
    }
    default:
      return;
  }
}

export async function processStripeEvent(
  event: Stripe.Event,
): Promise<{ duplicate: boolean; ignored: boolean }> {
  if (!HANDLED_TYPES.has(event.type)) {
    return { duplicate: false, ignored: true };
  }

  const existing = await prisma.stripeWebhookEvent.findUnique({
    where: { id: event.id },
    select: { id: true },
  });
  if (existing) {
    return { duplicate: true, ignored: false };
  }

  await dispatch(event);

  try {
    await prisma.stripeWebhookEvent.create({
      data: { id: event.id, type: event.type },
    });
  } catch (err) {
    const code =
      err && typeof err === "object" && "code" in err
        ? String((err as { code?: string }).code)
        : "";
    if (code === "P2002") {
      return { duplicate: true, ignored: false };
    }
    throw err;
  }

  return { duplicate: false, ignored: false };
}

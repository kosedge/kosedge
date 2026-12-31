import { prisma } from "@/lib/db";
import { subscriptionIdFromInvoice } from "@/lib/billing/sync";

/**
 * Order-independent join from fields actually delivered on 2026-12-16.endive
 * (stripe 23.4.0). Invoice.payments is includable, not delivered
 * (Invoices.d.ts payments?: ApiList<InvoicePayment>). Checkout.Session.payment_intent
 * is for payment mode only (Checkout/Sessions.d.ts). InvoicePayment.payment.charge
 * is only surfaced when the charge has no PaymentIntent (InvoicePayments.d.ts).
 *
 *   invoice.paid / invoice.payment_succeeded → invoice id → customer + sub + user
 *   invoice_payment.paid → payment_intent id → invoice id
 *   charge.succeeded → charge id → payment_intent id
 *   dispute → payment_intent (or charge → PI) → invoice → sub/user
 */

function asString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function idFromExpandable(value: unknown): string | null {
  const direct = asString(value);
  if (direct) return direct;
  if (value && typeof value === "object" && "id" in value) {
    return asString((value as { id: unknown }).id);
  }
  return null;
}

export type PaymentJoinLookup = {
  userId: string;
  subscriptionId: string | null;
};

export type PendingDisputeRow = {
  disputeId: string;
  chargeId: string | null;
  paymentIntentId: string | null;
  eventCreated: number;
  status: string | null;
  closed: boolean;
  createdAt: Date;
};

export type ClosedDisputeRow = {
  disputeId: string;
  status: string;
  eventCreated: number;
};

export function invoiceIdFromObject(
  obj: Record<string, unknown>,
): string | null {
  return asString(obj.id);
}

export function customerIdFromInvoice(
  obj: Record<string, unknown>,
): string | null {
  return idFromExpandable(obj.customer);
}

export function subscriptionFromInvoiceObject(
  obj: Record<string, unknown>,
): string | null {
  return subscriptionIdFromInvoice(obj);
}

export function paymentIntentFromInvoicePayment(obj: Record<string, unknown>): {
  paymentIntentId: string | null;
  invoiceId: string | null;
} {
  const payment = obj.payment;
  const rec =
    payment && typeof payment === "object"
      ? (payment as { payment_intent?: unknown })
      : {};
  return {
    paymentIntentId: idFromExpandable(rec.payment_intent),
    invoiceId: idFromExpandable(obj.invoice),
  };
}

export function idsFromCharge(obj: Record<string, unknown>): {
  chargeId: string | null;
  paymentIntentId: string | null;
} {
  return {
    chargeId: asString(obj.id),
    paymentIntentId: idFromExpandable(obj.payment_intent),
  };
}

export async function upsertInvoiceMap(input: {
  invoiceId: string;
  customerId: string | null;
  subscriptionId: string | null;
}): Promise<void> {
  let userId: string | null = null;
  if (input.customerId) {
    const user = await prisma.user.findUnique({
      where: { stripeCustomerId: input.customerId },
      select: { id: true },
    });
    userId = user?.id ?? null;
  }
  await prisma.stripeInvoiceMap.upsert({
    where: { invoiceId: input.invoiceId },
    create: {
      invoiceId: input.invoiceId,
      customerId: input.customerId,
      subscriptionId: input.subscriptionId,
      userId,
    },
    update: {
      customerId: input.customerId ?? undefined,
      subscriptionId: input.subscriptionId ?? undefined,
      userId: userId ?? undefined,
    },
  });
}

export async function upsertPaymentIntentMap(input: {
  paymentIntentId: string;
  invoiceId: string | null;
}): Promise<void> {
  await prisma.stripePaymentIntentMap.upsert({
    where: { paymentIntentId: input.paymentIntentId },
    create: {
      paymentIntentId: input.paymentIntentId,
      invoiceId: input.invoiceId,
    },
    update: {
      invoiceId: input.invoiceId ?? undefined,
    },
  });
}

export async function upsertChargeMap(input: {
  chargeId: string;
  paymentIntentId: string;
}): Promise<void> {
  await prisma.stripeChargeMap.upsert({
    where: { chargeId: input.chargeId },
    create: {
      chargeId: input.chargeId,
      paymentIntentId: input.paymentIntentId,
    },
    update: {
      paymentIntentId: input.paymentIntentId,
    },
  });
}

export async function lookupPaymentJoin(input: {
  chargeId?: string | null;
  paymentIntentId?: string | null;
}): Promise<PaymentJoinLookup | null> {
  let paymentIntentId = input.paymentIntentId ?? null;
  if (!paymentIntentId && input.chargeId) {
    const charge = await prisma.stripeChargeMap.findUnique({
      where: { chargeId: input.chargeId },
      select: { paymentIntentId: true },
    });
    paymentIntentId = charge?.paymentIntentId ?? null;
  }
  if (!paymentIntentId) return null;

  const piRow = await prisma.stripePaymentIntentMap.findUnique({
    where: { paymentIntentId },
    select: { invoiceId: true },
  });
  if (!piRow?.invoiceId) return null;

  const invoice = await prisma.stripeInvoiceMap.findUnique({
    where: { invoiceId: piRow.invoiceId },
  });
  if (!invoice) return null;

  let userId = invoice.userId;
  if (!userId && invoice.customerId) {
    const user = await prisma.user.findUnique({
      where: { stripeCustomerId: invoice.customerId },
      select: { id: true },
    });
    userId = user?.id ?? null;
  }
  if (!userId) return null;
  return { userId, subscriptionId: invoice.subscriptionId };
}

export async function findClosedDispute(
  disputeId: string,
): Promise<ClosedDisputeRow | null> {
  return prisma.stripeClosedDispute.findUnique({
    where: { disputeId },
  });
}

export async function recordClosedDispute(input: {
  disputeId: string;
  status: string;
  eventCreated: number;
}): Promise<void> {
  await prisma.stripeClosedDispute.upsert({
    where: { disputeId: input.disputeId },
    create: {
      disputeId: input.disputeId,
      status: input.status,
      eventCreated: input.eventCreated,
    },
    update: {
      status: input.status,
      eventCreated: input.eventCreated,
    },
  });
}

export async function persistPendingDispute(input: {
  disputeId: string;
  chargeId: string | null;
  paymentIntentId: string | null;
  eventCreated: number;
  status?: string | null;
  closed?: boolean;
}): Promise<void> {
  if (!input.closed) {
    const closed = await prisma.stripeClosedDispute.findUnique({
      where: { disputeId: input.disputeId },
    });
    if (closed) return;
    const existing = await prisma.stripePendingDispute.findUnique({
      where: { disputeId: input.disputeId },
    });
    if (existing?.closed) return;
  }
  await prisma.stripePendingDispute.upsert({
    where: { disputeId: input.disputeId },
    create: {
      disputeId: input.disputeId,
      chargeId: input.chargeId,
      paymentIntentId: input.paymentIntentId,
      eventCreated: input.eventCreated,
      status: input.status ?? null,
      closed: input.closed === true,
    },
    update: {
      chargeId: input.chargeId ?? undefined,
      paymentIntentId: input.paymentIntentId ?? undefined,
      eventCreated: input.eventCreated,
      status: input.status ?? undefined,
      closed: input.closed === true ? true : undefined,
    },
  });
}

export async function listPendingDisputes(): Promise<PendingDisputeRow[]> {
  return prisma.stripePendingDispute.findMany();
}

export async function deletePendingDispute(disputeId: string): Promise<void> {
  await prisma.stripePendingDispute.deleteMany({ where: { disputeId } });
}

export const PENDING_DISPUTE_ALERT_MS = 60 * 60 * 1000;

export type PendingDisputeAlert = {
  disputeId: string;
  createdAt: string;
};

export function pendingDisputesOlderThanOneHour(
  rows: { disputeId: string; createdAt: Date }[],
  now = new Date(),
): PendingDisputeAlert[] {
  return rows
    .filter(
      (row) =>
        now.getTime() - row.createdAt.getTime() > PENDING_DISPUTE_ALERT_MS,
    )
    .map((row) => ({
      disputeId: row.disputeId,
      createdAt: row.createdAt.toISOString(),
    }));
}

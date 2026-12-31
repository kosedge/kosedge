import { prisma } from "@/lib/db";
import { subscriptionIdFromInvoice } from "@/lib/billing/sync";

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

export type PaymentMappingLookup = {
  userId: string;
  subscriptionId: string | null;
};

/**
 * Pinned API 2026-12-16.endive Invoice: subscription lives at
 * parent.subscription_details.subscription (Invoice.Parent.SubscriptionDetails).
 * Charge / PaymentIntent ids come from Invoice.payments[].payment.
 */
export function paymentIdsFromInvoice(obj: Record<string, unknown>): {
  chargeId: string | null;
  paymentIntentId: string | null;
  subscriptionId: string | null;
} {
  const subscriptionId = subscriptionIdFromInvoice(obj);
  let chargeId: string | null = null;
  let paymentIntentId: string | null = null;
  const payments = obj.payments;
  const list =
    payments && typeof payments === "object" && "data" in payments
      ? (payments as { data?: unknown }).data
      : null;
  if (Array.isArray(list)) {
    for (const row of list) {
      if (!row || typeof row !== "object") continue;
      const payment = (row as { payment?: unknown }).payment;
      if (!payment || typeof payment !== "object") continue;
      const rec = payment as {
        charge?: unknown;
        payment_intent?: unknown;
      };
      chargeId = chargeId ?? idFromExpandable(rec.charge);
      paymentIntentId = paymentIntentId ?? idFromExpandable(rec.payment_intent);
    }
  }
  return { chargeId, paymentIntentId, subscriptionId };
}

export function paymentIdsFromInvoicePayment(obj: Record<string, unknown>): {
  chargeId: string | null;
  paymentIntentId: string | null;
  invoiceId: string | null;
} {
  const payment = obj.payment;
  const rec =
    payment && typeof payment === "object"
      ? (payment as { charge?: unknown; payment_intent?: unknown })
      : {};
  return {
    chargeId: idFromExpandable(rec.charge),
    paymentIntentId: idFromExpandable(rec.payment_intent),
    invoiceId: idFromExpandable(obj.invoice),
  };
}

export async function upsertPaymentMapping(input: {
  userId: string;
  subscriptionId: string | null;
  chargeId: string | null;
  paymentIntentId: string | null;
}): Promise<void> {
  if (!input.chargeId && !input.paymentIntentId) return;
  if (input.chargeId) {
    await prisma.stripePaymentMapping.upsert({
      where: { chargeId: input.chargeId },
      create: {
        chargeId: input.chargeId,
        paymentIntentId: input.paymentIntentId,
        userId: input.userId,
        subscriptionId: input.subscriptionId,
      },
      update: {
        userId: input.userId,
        subscriptionId: input.subscriptionId,
        paymentIntentId: input.paymentIntentId ?? undefined,
      },
    });
  }
  if (input.paymentIntentId) {
    const existing = await prisma.stripePaymentMapping.findUnique({
      where: { paymentIntentId: input.paymentIntentId },
    });
    if (existing) {
      await prisma.stripePaymentMapping.update({
        where: { id: existing.id },
        data: {
          userId: input.userId,
          subscriptionId: input.subscriptionId,
          chargeId: input.chargeId ?? existing.chargeId,
        },
      });
      return;
    }
    if (!input.chargeId) {
      await prisma.stripePaymentMapping.create({
        data: {
          paymentIntentId: input.paymentIntentId,
          userId: input.userId,
          subscriptionId: input.subscriptionId,
        },
      });
    }
  }
}

export async function lookupPaymentMapping(input: {
  chargeId?: string | null;
  paymentIntentId?: string | null;
}): Promise<PaymentMappingLookup | null> {
  if (input.chargeId) {
    const byCharge = await prisma.stripePaymentMapping.findUnique({
      where: { chargeId: input.chargeId },
      select: { userId: true, subscriptionId: true },
    });
    if (byCharge) return byCharge;
  }
  if (input.paymentIntentId) {
    const byPi = await prisma.stripePaymentMapping.findUnique({
      where: { paymentIntentId: input.paymentIntentId },
      select: { userId: true, subscriptionId: true },
    });
    if (byPi) return byPi;
  }
  return null;
}

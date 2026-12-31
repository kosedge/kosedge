import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db";

export const PENDING_CHECKOUT_TTL_MS = 30 * 60 * 1000;

function isUniqueConstraintError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: string }).code === "P2002"
  );
}

export async function claimPendingCheckout(
  userId: string,
  plan: string,
): Promise<{ idempotencyKey: string; id: string }> {
  const now = new Date();
  const existing = await prisma.stripePendingCheckout.findUnique({
    where: { userId_plan: { userId, plan } },
  });
  if (existing && existing.expiresAt.getTime() > now.getTime()) {
    return { idempotencyKey: existing.idempotencyKey, id: existing.id };
  }
  if (existing) {
    const deleted = await prisma.stripePendingCheckout.deleteMany({
      where: { id: existing.id, expiresAt: { lte: now } },
    });
    if (deleted.count === 0) {
      const raced = await prisma.stripePendingCheckout.findUnique({
        where: { userId_plan: { userId, plan } },
      });
      if (raced && raced.expiresAt.getTime() > now.getTime()) {
        return { idempotencyKey: raced.idempotencyKey, id: raced.id };
      }
    }
  }
  const idempotencyKey = `checkout:${userId}:${plan}:${randomUUID()}`;
  try {
    const row = await prisma.stripePendingCheckout.create({
      data: {
        userId,
        plan,
        idempotencyKey,
        expiresAt: new Date(now.getTime() + PENDING_CHECKOUT_TTL_MS),
      },
    });
    return { idempotencyKey: row.idempotencyKey, id: row.id };
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      const raced = await prisma.stripePendingCheckout.findUnique({
        where: { userId_plan: { userId, plan } },
      });
      if (raced) {
        return { idempotencyKey: raced.idempotencyKey, id: raced.id };
      }
    }
    throw err;
  }
}

export async function attachPendingCheckoutSession(
  pendingId: string,
  sessionId: string,
  stripeExpiresAt?: Date | null,
): Promise<void> {
  await prisma.stripePendingCheckout.updateMany({
    where: { id: pendingId },
    data: {
      sessionId,
      ...(stripeExpiresAt ? { stripeExpiresAt } : {}),
    },
  });
}

export async function clearPendingCheckoutsForUser(
  userId: string,
): Promise<void> {
  await prisma.stripePendingCheckout.deleteMany({ where: { userId } });
}

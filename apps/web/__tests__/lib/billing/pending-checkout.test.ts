import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMemoryBillingDb } from "./harness/memory-billing-db";

const db = createMemoryBillingDb();

vi.mock("@/lib/db", () => ({
  prisma: db.prisma,
}));

const {
  attachPendingCheckoutSession,
  claimPendingCheckout,
  PENDING_CHECKOUT_TTL_MS,
} = await import("@/lib/billing/pending-checkout");

describe("pending checkout lease", () => {
  beforeEach(async () => {
    db.reset();
    await db.prisma.user.create({
      data: {
        id: "user_1",
        email: "owner@example.com",
      },
    });
  });

  afterEach(() => {
    db.reset();
  });

  it("atomically deletes only an expired row before issuing a new key", async () => {
    const first = await claimPendingCheckout("user_1", "monthly");
    const row = db.pendingCheckouts.find((p) => p.id === first.id)!;
    row.expiresAt = new Date(Date.now() - 1000);

    const second = await claimPendingCheckout("user_1", "monthly");
    expect(second.idempotencyKey).not.toBe(first.idempotencyKey);
    expect(db.pendingCheckouts).toHaveLength(1);
    expect(db.pendingCheckouts[0].idempotencyKey).toBe(second.idempotencyKey);
  });

  it("does not delete a live row that was refreshed during the expired check", async () => {
    const first = await claimPendingCheckout("user_1", "monthly");
    const original = db.pendingCheckouts.find((p) => p.id === first.id)!;
    original.expiresAt = new Date(Date.now() - 1000);

    const deleteMany = db.prisma.stripePendingCheckout.deleteMany.bind(
      db.prisma.stripePendingCheckout,
    );
    db.prisma.stripePendingCheckout.deleteMany = async (args) => {
      original.expiresAt = new Date(Date.now() + PENDING_CHECKOUT_TTL_MS);
      return deleteMany(args);
    };

    try {
      const raced = await claimPendingCheckout("user_1", "monthly");
      expect(raced.id).toBe(first.id);
      expect(raced.idempotencyKey).toBe(first.idempotencyKey);
      expect(db.pendingCheckouts).toHaveLength(1);
    } finally {
      db.prisma.stripePendingCheckout.deleteMany = deleteMany;
    }
  });

  it("attaches a session only if the pending row still exists", async () => {
    const pending = await claimPendingCheckout("user_1", "monthly");
    await db.prisma.stripePendingCheckout.deleteMany({
      where: { id: pending.id },
    });
    await attachPendingCheckoutSession(
      pending.id,
      "cs_gone",
      new Date("2027-01-01T00:00:00.000Z"),
    );
    expect(db.pendingCheckouts).toHaveLength(0);
  });

  it("stores Stripe session expires_at on attach", async () => {
    const pending = await claimPendingCheckout("user_1", "monthly");
    const stripeExpiresAt = new Date("2027-01-01T00:30:00.000Z");
    await attachPendingCheckoutSession(
      pending.id,
      "cs_test_1",
      stripeExpiresAt,
    );
    expect(db.pendingCheckouts[0].sessionId).toBe("cs_test_1");
    expect(db.pendingCheckouts[0].stripeExpiresAt?.toISOString()).toBe(
      stripeExpiresAt.toISOString(),
    );
  });
});

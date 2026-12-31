import { beforeEach, describe, expect, it, vi } from "vitest";
import { SubscriptionStatus } from "#prisma";
import subscriptionCreated from "./fixtures/subscription-created.json";
import invoiceFailed from "./fixtures/invoice-payment-failed.json";
import disputeCreated from "./fixtures/charge-dispute-created.json";
import subscriptionDeleted from "./fixtures/subscription-deleted.json";
import chargeRefundedFull from "./fixtures/charge-refunded-full.json";
import chargeRefundedPartial from "./fixtures/charge-refunded-partial.json";
import chargeRefundedDisputed from "./fixtures/charge-refunded-disputed.json";
import type { StripeEventLike } from "@/lib/billing/webhooks";

const createEvent = vi.fn();
const findEvent = vi.fn();
const updateEvent = vi.fn();
const deleteEvent = vi.fn();
const findUnique = vi.fn();
const updateUser = vi.fn();
const updateManyUser = vi.fn();

vi.mock("@/lib/db", () => ({
  prisma: {
    stripeWebhookEvent: {
      create: (...args: unknown[]) => createEvent(...args),
      findUnique: (...args: unknown[]) => findEvent(...args),
      update: (...args: unknown[]) => updateEvent(...args),
      delete: (...args: unknown[]) => deleteEvent(...args),
    },
    user: {
      findUnique: (...args: unknown[]) => findUnique(...args),
      update: (...args: unknown[]) => updateUser(...args),
      updateMany: (...args: unknown[]) => updateManyUser(...args),
    },
  },
}));

vi.mock("@/lib/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const { processStripeEvent } = await import("@/lib/billing/webhooks");

const userRow = {
  id: "user_1",
  lastStripeEventCreated: null,
  lastStripeEventId: null,
  stripeCustomerId: "cus_test_1",
  stripeSubscriptionId: "sub_test_1",
  billingDisputeOpen: false,
  billingDisputeId: null,
  billingDisputeEventCreated: null,
};

function asEvent(raw: unknown): StripeEventLike {
  return raw as StripeEventLike;
}

describe("processStripeEvent", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createEvent.mockResolvedValue({ id: "evt", status: "PROCESSING" });
    findEvent.mockResolvedValue(null);
    updateEvent.mockResolvedValue({});
    deleteEvent.mockResolvedValue({});
    findUnique.mockResolvedValue(userRow);
    updateUser.mockResolvedValue({});
    updateManyUser.mockResolvedValue({ count: 1 });
    process.env.STRIPE_GRACE_PERIOD_DAYS = "3";
    process.env.STRIPE_PRICE_MONTHLY = "price_test_monthly";
  });

  it("is idempotent on duplicate Stripe event ids", async () => {
    createEvent.mockRejectedValue({ code: "P2002", message: "dup" });
    findEvent.mockResolvedValue({
      status: "DONE",
      processedAt: new Date(),
    });
    const result = await processStripeEvent(asEvent(subscriptionCreated));
    expect(result).toBe("duplicate");
    expect(updateManyUser).not.toHaveBeenCalled();
  });

  it("syncs subscription.created to ACTIVE", async () => {
    const result = await processStripeEvent(asEvent(subscriptionCreated));
    expect(result).toBe("processed");
    expect(updateManyUser).toHaveBeenCalled();
    const data = updateManyUser.mock.calls[0][0].data;
    expect(data.subscriptionStatus).toBe(SubscriptionStatus.ACTIVE);
    expect(data.stripeCustomerId).toBe("cus_test_1");
    expect(data.stripeSubscriptionId).toBe("sub_test_1");
    expect(data.subscriptionPlan).toBe("monthly");
    expect(data.lastStripeEventId).toBe("evt_test_subscription_created");
  });

  it("sets PAST_DUE + grace on invoice.payment_failed", async () => {
    const result = await processStripeEvent(asEvent(invoiceFailed));
    expect(result).toBe("processed");
    const data = updateManyUser.mock.calls[0][0].data;
    expect(data.subscriptionStatus).toBe(SubscriptionStatus.PAST_DUE);
    expect(data.graceUntil).toBeInstanceOf(Date);
  });

  it("revokes on charge.dispute.created", async () => {
    const result = await processStripeEvent(asEvent(disputeCreated));
    expect(result).toBe("processed");
    const data = updateManyUser.mock.calls[0][0].data;
    expect(data.subscriptionStatus).toBe(SubscriptionStatus.EXPIRED);
    expect(data.billingDisputeOpen).toBe(true);
    expect(data.billingDisputeId).toBe("dp_test_1");
    expect(data.graceUntil).toBeNull();
  });

  it("expires on subscription.deleted", async () => {
    const result = await processStripeEvent(asEvent(subscriptionDeleted));
    expect(result).toBe("processed");
    const data = updateManyUser.mock.calls[0][0].data;
    expect(data.subscriptionStatus).toBe(SubscriptionStatus.EXPIRED);
  });

  it("expires on a full refund with no dispute", async () => {
    const result = await processStripeEvent(asEvent(chargeRefundedFull));
    expect(result).toBe("processed");
    expect(updateManyUser).toHaveBeenCalled();
    const data = updateManyUser.mock.calls[0][0].data;
    expect(data.subscriptionStatus).toBe(SubscriptionStatus.EXPIRED);
    expect(data.graceUntil).toBeNull();
    expect(data.billingDisputeOpen).toBe(false);
  });

  it("leaves entitlement unchanged on a partial refund", async () => {
    const result = await processStripeEvent(asEvent(chargeRefundedPartial));
    expect(result).toBe("processed");
    expect(updateManyUser).not.toHaveBeenCalled();
  });

  it("leaves entitlement to the dispute handler when the charge is disputed", async () => {
    const result = await processStripeEvent(asEvent(chargeRefundedDisputed));
    expect(result).toBe("processed");
    expect(updateManyUser).not.toHaveBeenCalled();
  });

  it("acks unknown types without user writes", async () => {
    const result = await processStripeEvent({
      id: "evt_ignored",
      type: "ping",
      created: 1,
      livemode: false,
      data: { object: {} },
    });
    expect(result).toBe("ignored");
    expect(updateManyUser).not.toHaveBeenCalled();
    expect(updateEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "DONE" }),
      }),
    );
  });

  it("marks the ledger FAILED when the handler throws so Stripe can retry", async () => {
    updateManyUser.mockRejectedValue(new Error("db down"));
    await expect(
      processStripeEvent(asEvent(subscriptionCreated)),
    ).rejects.toThrow("db down");
    expect(updateEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "evt_test_subscription_created" },
        data: expect.objectContaining({ status: "FAILED" }),
      }),
    );
    expect(deleteEvent).not.toHaveBeenCalled();
  });
});

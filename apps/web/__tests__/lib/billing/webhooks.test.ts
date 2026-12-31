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
const updateManyEvent = vi.fn();
const deleteEvent = vi.fn();
const findUnique = vi.fn();
const updateUser = vi.fn();
const updateManyUser = vi.fn();
const findInvoiceMap = vi.fn();
const upsertInvoiceMap = vi.fn();
const findPiMap = vi.fn();
const upsertPiMap = vi.fn();
const findChargeMap = vi.fn();
const upsertChargeMap = vi.fn();
const findPendingDisputes = vi.fn();
const findPendingDispute = vi.fn();
const upsertPendingDispute = vi.fn();
const deletePendingDisputes = vi.fn();
const findClosedDispute = vi.fn();
const upsertClosedDispute = vi.fn();
const deletePending = vi.fn();

vi.mock("@/lib/db", () => ({
  prisma: {
    stripeWebhookEvent: {
      create: (...args: unknown[]) => createEvent(...args),
      findUnique: (...args: unknown[]) => findEvent(...args),
      update: (...args: unknown[]) => updateEvent(...args),
      updateMany: (...args: unknown[]) => updateManyEvent(...args),
      delete: (...args: unknown[]) => deleteEvent(...args),
    },
    user: {
      findUnique: (...args: unknown[]) => findUnique(...args),
      update: (...args: unknown[]) => updateUser(...args),
      updateMany: (...args: unknown[]) => updateManyUser(...args),
    },
    stripeInvoiceMap: {
      findUnique: (...args: unknown[]) => findInvoiceMap(...args),
      upsert: (...args: unknown[]) => upsertInvoiceMap(...args),
    },
    stripePaymentIntentMap: {
      findUnique: (...args: unknown[]) => findPiMap(...args),
      upsert: (...args: unknown[]) => upsertPiMap(...args),
    },
    stripeChargeMap: {
      findUnique: (...args: unknown[]) => findChargeMap(...args),
      upsert: (...args: unknown[]) => upsertChargeMap(...args),
    },
    stripePendingDispute: {
      findMany: (...args: unknown[]) => findPendingDisputes(...args),
      findUnique: (...args: unknown[]) => findPendingDispute(...args),
      upsert: (...args: unknown[]) => upsertPendingDispute(...args),
      deleteMany: (...args: unknown[]) => deletePendingDisputes(...args),
    },
    stripeClosedDispute: {
      findUnique: (...args: unknown[]) => findClosedDispute(...args),
      upsert: (...args: unknown[]) => upsertClosedDispute(...args),
    },
    stripePendingCheckout: {
      deleteMany: (...args: unknown[]) => deletePending(...args),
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
  subscriptionStatus: SubscriptionStatus.ACTIVE,
  billingDisputeOpen: false,
  billingDisputeId: null,
  billingDisputeEventCreated: null,
  refundRevokedAt: null,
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
    updateManyEvent.mockResolvedValue({ count: 1 });
    deleteEvent.mockResolvedValue({});
    findUnique.mockResolvedValue(userRow);
    updateUser.mockResolvedValue({});
    updateManyUser.mockResolvedValue({ count: 1 });
    findInvoiceMap.mockResolvedValue({
      invoiceId: "in_test_1",
      customerId: "cus_test_1",
      subscriptionId: "sub_test_1",
      userId: "user_1",
    });
    findPiMap.mockResolvedValue({
      paymentIntentId: "pi_test_1",
      invoiceId: "in_test_1",
    });
    findChargeMap.mockResolvedValue({
      chargeId: "ch_test_1",
      paymentIntentId: "pi_test_1",
    });
    upsertInvoiceMap.mockResolvedValue({});
    upsertPiMap.mockResolvedValue({});
    upsertChargeMap.mockResolvedValue({});
    findPendingDisputes.mockResolvedValue([]);
    findPendingDispute.mockResolvedValue(null);
    upsertPendingDispute.mockResolvedValue({});
    deletePendingDisputes.mockResolvedValue({ count: 0 });
    findClosedDispute.mockResolvedValue(null);
    upsertClosedDispute.mockResolvedValue({});
    deletePending.mockResolvedValue({ count: 0 });
    process.env.STRIPE_GRACE_PERIOD_DAYS = "3";
    process.env.STRIPE_PRICE_MONTHLY = "price_test_monthly";
  });

  it("is idempotent on duplicate Stripe event ids", async () => {
    createEvent.mockRejectedValue({ code: "P2002", message: "dup" });
    updateManyEvent.mockResolvedValue({ count: 0 });
    const result = await processStripeEvent(asEvent(subscriptionCreated));
    expect(result).toBe("duplicate");
    expect(updateManyUser).not.toHaveBeenCalled();
    expect(updateManyEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: "evt_test_subscription_created",
          OR: expect.any(Array),
        }),
      }),
    );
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
    expect(data.refundRevokedAt).toBeInstanceOf(Date);
  });

  it("fails closed on an unmapped dispute (UNRESOLVED_DISPUTE)", async () => {
    findInvoiceMap.mockResolvedValue(null);
    findPiMap.mockResolvedValue(null);
    findChargeMap.mockResolvedValue(null);
    await expect(
      processStripeEvent(asEvent(disputeCreated)),
    ).rejects.toMatchObject({ code: "UNRESOLVED_DISPUTE" });
    expect(updateManyUser).not.toHaveBeenCalled();
    expect(upsertPendingDispute).toHaveBeenCalled();
    expect(updateManyEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "FAILED" }),
      }),
    );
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
    expect(updateManyEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: "evt_ignored",
          claimToken: expect.any(String),
        }),
        data: expect.objectContaining({ status: "DONE" }),
      }),
    );
  });

  it("marks the ledger FAILED when the handler throws so Stripe can retry", async () => {
    updateManyUser.mockRejectedValue(new Error("db down"));
    await expect(
      processStripeEvent(asEvent(subscriptionCreated)),
    ).rejects.toThrow("db down");
    expect(updateManyEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: "evt_test_subscription_created",
          claimToken: expect.any(String),
        }),
        data: expect.objectContaining({ status: "FAILED" }),
      }),
    );
    expect(deleteEvent).not.toHaveBeenCalled();
  });

  it("does not swallow P2002 on entitlement writes; ledger stays FAILED", async () => {
    updateManyUser.mockRejectedValue({ code: "P2002", message: "unique" });
    await expect(
      processStripeEvent(asEvent(subscriptionCreated)),
    ).rejects.toMatchObject({ code: "P2002" });
    expect(updateManyEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "FAILED" }),
      }),
    );
    const statuses = updateManyEvent.mock.calls.map(
      (call) => call[0]?.data?.status,
    );
    expect(statuses).not.toContain("DONE");
  });

  it("retries a revocation write once then fails the ledger", async () => {
    updateManyUser
      .mockRejectedValueOnce(new Error("transient"))
      .mockRejectedValueOnce(new Error("still down"));
    await expect(processStripeEvent(asEvent(disputeCreated))).rejects.toThrow(
      "still down",
    );
    expect(updateManyUser).toHaveBeenCalledTimes(2);
    expect(updateManyEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "FAILED" }),
      }),
    );
  });

  it("reclaims FAILED rows only when the atomic claim count is 1", async () => {
    createEvent.mockRejectedValue({ code: "P2002", message: "dup" });
    updateManyEvent.mockResolvedValueOnce({ count: 1 }).mockResolvedValue({
      count: 1,
    });
    const result = await processStripeEvent(asEvent(subscriptionCreated));
    expect(result).toBe("processed");
    expect(updateManyEvent.mock.calls[0][0].where).toEqual(
      expect.objectContaining({
        id: "evt_test_subscription_created",
        OR: expect.any(Array),
      }),
    );
    expect(updateManyEvent.mock.calls[0][0].data).toEqual(
      expect.objectContaining({
        status: "PROCESSING",
        claimToken: expect.any(String),
      }),
    );
  });
});

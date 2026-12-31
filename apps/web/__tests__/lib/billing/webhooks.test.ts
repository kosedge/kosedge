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
const deleteEvent = vi.fn();
const findUnique = vi.fn();
const updateUser = vi.fn();

vi.mock("@/lib/db", () => ({
  prisma: {
    stripeWebhookEvent: {
      create: (...args: unknown[]) => createEvent(...args),
      delete: (...args: unknown[]) => deleteEvent(...args),
    },
    user: {
      findUnique: (...args: unknown[]) => findUnique(...args),
      update: (...args: unknown[]) => updateUser(...args),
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
  stripeCustomerId: "cus_test_1",
  stripeSubscriptionId: "sub_test_1",
  billingDisputeOpen: false,
};

function asEvent(raw: unknown): StripeEventLike {
  return raw as StripeEventLike;
}

describe("processStripeEvent", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createEvent.mockResolvedValue({ id: "evt" });
    deleteEvent.mockResolvedValue({});
    findUnique.mockResolvedValue(userRow);
    updateUser.mockResolvedValue({});
    process.env.STRIPE_GRACE_PERIOD_DAYS = "3";
    process.env.STRIPE_PRICE_MONTHLY = "price_test_monthly";
  });

  it("is idempotent on duplicate Stripe event ids", async () => {
    createEvent.mockRejectedValue({ code: "P2002", message: "dup" });
    const result = await processStripeEvent(asEvent(subscriptionCreated));
    expect(result).toBe("duplicate");
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("syncs subscription.created to ACTIVE", async () => {
    const result = await processStripeEvent(asEvent(subscriptionCreated));
    expect(result).toBe("processed");
    expect(updateUser).toHaveBeenCalled();
    const data = updateUser.mock.calls[0][0].data;
    expect(data.subscriptionStatus).toBe(SubscriptionStatus.ACTIVE);
    expect(data.stripeCustomerId).toBe("cus_test_1");
    expect(data.stripeSubscriptionId).toBe("sub_test_1");
    expect(data.subscriptionPlan).toBe("monthly");
  });

  it("sets PAST_DUE + grace on invoice.payment_failed", async () => {
    const result = await processStripeEvent(asEvent(invoiceFailed));
    expect(result).toBe("processed");
    const data = updateUser.mock.calls[0][0].data;
    expect(data.subscriptionStatus).toBe(SubscriptionStatus.PAST_DUE);
    expect(data.graceUntil).toBeInstanceOf(Date);
  });

  it("revokes on charge.dispute.created", async () => {
    const result = await processStripeEvent(asEvent(disputeCreated));
    expect(result).toBe("processed");
    const data = updateUser.mock.calls[0][0].data;
    expect(data.subscriptionStatus).toBe(SubscriptionStatus.EXPIRED);
    expect(data.billingDisputeOpen).toBe(true);
    expect(data.graceUntil).toBeNull();
  });

  it("expires on subscription.deleted", async () => {
    const result = await processStripeEvent(asEvent(subscriptionDeleted));
    expect(result).toBe("processed");
    const data = updateUser.mock.calls[0][0].data;
    expect(data.subscriptionStatus).toBe(SubscriptionStatus.EXPIRED);
  });

  it("expires on a full refund with no dispute", async () => {
    const result = await processStripeEvent(asEvent(chargeRefundedFull));
    expect(result).toBe("processed");
    expect(updateUser).toHaveBeenCalled();
    const data = updateUser.mock.calls[0][0].data;
    expect(data.subscriptionStatus).toBe(SubscriptionStatus.EXPIRED);
    expect(data.graceUntil).toBeNull();
    expect(data.billingDisputeOpen).toBe(false);
  });

  it("leaves entitlement unchanged on a partial refund", async () => {
    const result = await processStripeEvent(asEvent(chargeRefundedPartial));
    expect(result).toBe("processed");
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("leaves entitlement to the dispute handler when the charge is disputed", async () => {
    const result = await processStripeEvent(asEvent(chargeRefundedDisputed));
    expect(result).toBe("processed");
    expect(updateUser).not.toHaveBeenCalled();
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
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("deletes the ledger row when the handler throws so Stripe can retry", async () => {
    updateUser.mockRejectedValue(new Error("db down"));
    await expect(
      processStripeEvent(asEvent(subscriptionCreated)),
    ).rejects.toThrow("db down");
    expect(deleteEvent).toHaveBeenCalledWith({
      where: { id: "evt_test_subscription_created" },
    });
  });
});

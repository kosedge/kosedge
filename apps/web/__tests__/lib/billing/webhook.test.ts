import { beforeEach, describe, expect, it, vi } from "vitest";
import { SubscriptionStatus } from "#prisma";
import {
  checkoutSessionFixture,
  disputeFixture,
  invoiceFixture,
  stripeEvent,
  subscriptionFixture,
} from "./fixtures";

const findUniqueUser = vi.fn();
const updateUser = vi.fn();
const findUniqueEvent = vi.fn();
const createEvent = vi.fn();

vi.mock("@/lib/db", () => ({
  prisma: {
    user: {
      findUnique: findUniqueUser,
      update: updateUser,
    },
    stripeWebhookEvent: {
      findUnique: findUniqueEvent,
      create: createEvent,
    },
  },
}));

vi.mock("@/lib/logger", () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const { processStripeEvent } = await import("@/lib/billing/webhook");

const entitledUser = {
  id: "user-1",
  stripeCustomerId: "cus_test_1",
  stripeSubscriptionId: "sub_test_1",
  subscriptionGraceUntil: null,
  subscriptionStatus: SubscriptionStatus.ACTIVE,
};

describe("processStripeEvent", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    findUniqueEvent.mockResolvedValue(null);
    createEvent.mockResolvedValue({ id: "evt" });
    findUniqueUser.mockResolvedValue(entitledUser);
    updateUser.mockResolvedValue(entitledUser);
  });

  it("is idempotent: skips already-recorded event ids", async () => {
    findUniqueEvent.mockResolvedValue({ id: "evt_dup" });
    const result = await processStripeEvent(
      stripeEvent(
        "customer.subscription.created",
        subscriptionFixture(),
        "evt_dup",
      ),
    );
    expect(result.duplicate).toBe(true);
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("ignores unhandled event types without writing entitlement", async () => {
    const result = await processStripeEvent(stripeEvent("ping", { id: "ok" }));
    expect(result.ignored).toBe(true);
    expect(updateUser).not.toHaveBeenCalled();
    expect(createEvent).not.toHaveBeenCalled();
  });

  it("syncs subscription created/updated onto the user", async () => {
    await processStripeEvent(
      stripeEvent("customer.subscription.created", subscriptionFixture()),
    );
    expect(updateUser).toHaveBeenCalled();
    const data = updateUser.mock.calls[0][0].data;
    expect(data.subscriptionStatus).toBe(SubscriptionStatus.ACTIVE);
    expect(data.stripeCustomerId).toBe("cus_test_1");
    expect(createEvent).toHaveBeenCalled();
  });

  it("expires entitlement on subscription deleted", async () => {
    await processStripeEvent(
      stripeEvent(
        "customer.subscription.deleted",
        subscriptionFixture({ status: "canceled" }),
      ),
    );
    const data = updateUser.mock.calls[0][0].data;
    expect(data.subscriptionStatus).toBe(SubscriptionStatus.EXPIRED);
    expect(data.subscriptionGraceUntil).toBeNull();
  });

  it("marks PAST_DUE on invoice.payment_failed", async () => {
    await processStripeEvent(
      stripeEvent("invoice.payment_failed", invoiceFixture()),
    );
    const data = updateUser.mock.calls[0][0].data;
    expect(data.subscriptionStatus).toBe(SubscriptionStatus.PAST_DUE);
    expect(data.subscriptionGraceUntil).toBeInstanceOf(Date);
  });

  it("restores ACTIVE when a dispute is closed as won", async () => {
    findUniqueUser.mockResolvedValue({
      ...entitledUser,
      subscriptionStatus: SubscriptionStatus.EXPIRED,
    });
    await processStripeEvent(
      stripeEvent("charge.dispute.closed", disputeFixture({ status: "won" })),
    );
    const data = updateUser.mock.calls[0][0].data;
    expect(data.subscriptionStatus).toBe(SubscriptionStatus.ACTIVE);
  });

  it("revokes on charge.dispute.created", async () => {
    await processStripeEvent(
      stripeEvent("charge.dispute.created", disputeFixture()),
    );
    const data = updateUser.mock.calls[0][0].data;
    expect(data.subscriptionStatus).toBe(SubscriptionStatus.EXPIRED);
    expect(data.subscriptionGraceUntil).toBeNull();
  });

  it("links customer id from checkout.session.completed", async () => {
    findUniqueUser.mockResolvedValue({
      ...entitledUser,
      stripeCustomerId: null,
      stripeSubscriptionId: null,
    });
    await processStripeEvent(
      stripeEvent("checkout.session.completed", checkoutSessionFixture()),
    );
    expect(updateUser).toHaveBeenCalledWith({
      where: { id: "user-1" },
      data: {
        stripeCustomerId: "cus_test_1",
        stripeSubscriptionId: "sub_test_1",
      },
    });
  });

  it("does not invent a user when metadata is missing", async () => {
    findUniqueUser.mockResolvedValue(null);
    await processStripeEvent(
      stripeEvent(
        "customer.subscription.created",
        subscriptionFixture({ metadata: {} }),
      ),
    );
    expect(updateUser).not.toHaveBeenCalled();
    expect(createEvent).toHaveBeenCalled();
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SubscriptionStatus } from "#prisma";
import { createMemoryBillingDb } from "./harness/memory-billing-db";
import checkoutCompleted from "./fixtures/checkout-session-completed.json";
import subscriptionCreated from "./fixtures/subscription-created-future-period.json";
import subscriptionCancelAtPeriodEnd from "./fixtures/subscription-updated-cancel-at-period-end.json";
import subscriptionDeleted from "./fixtures/subscription-deleted-after-cancel.json";
import invoiceFailed from "./fixtures/invoice-payment-failed.json";
import type { StripeEventLike } from "@/lib/billing/webhooks";
import { logPayloadContainsEmail } from "@/lib/billing/log";

const db = createMemoryBillingDb();
const info = vi.fn();
const warn = vi.fn();
const error = vi.fn();

vi.mock("@/lib/db", () => ({
  prisma: db.prisma,
}));

vi.mock("@/lib/logger", () => ({
  logger: { info, warn, error },
  logError: vi.fn(),
}));

const { processStripeEvent } = await import("@/lib/billing/webhooks");

const PII_EMAIL = "pii-should-not-log@example.com";

function asEvent(raw: unknown): StripeEventLike {
  return structuredClone(raw) as StripeEventLike;
}

function withCreated(
  raw: unknown,
  created: number,
  id: string,
): StripeEventLike {
  const event = asEvent(raw);
  event.id = id;
  event.created = created;
  return event;
}

function withPii(raw: unknown): StripeEventLike {
  const event = asEvent(raw);
  const obj = event.data.object;
  obj.customer_email = PII_EMAIL;
  const metadata = (obj.metadata as Record<string, unknown> | undefined) ?? {};
  metadata.email = PII_EMAIL;
  obj.metadata = metadata;
  return event;
}

function collectedLogs(): unknown[] {
  return [...info.mock.calls, ...warn.mock.calls, ...error.mock.calls];
}

async function seedUser() {
  await db.prisma.user.create({
    data: {
      id: "user_1",
      email: PII_EMAIL,
      name: "PII Name",
      password: "hashed",
    },
  });
}

describe("stripe webhook event ordering (synthetic fixtures)", () => {
  const originalGrace = process.env.STRIPE_GRACE_PERIOD_DAYS;
  const originalPrice = process.env.STRIPE_PRICE_MONTHLY;

  beforeEach(() => {
    db.reset();
    vi.clearAllMocks();
    process.env.STRIPE_GRACE_PERIOD_DAYS = "3";
    process.env.STRIPE_PRICE_MONTHLY = "price_test_monthly";
  });

  afterEach(() => {
    if (originalGrace === undefined)
      delete process.env.STRIPE_GRACE_PERIOD_DAYS;
    else process.env.STRIPE_GRACE_PERIOD_DAYS = originalGrace;
    if (originalPrice === undefined) delete process.env.STRIPE_PRICE_MONTHLY;
    else process.env.STRIPE_PRICE_MONTHLY = originalPrice;
  });

  it("duplicate: same event id is acknowledged and does not write twice", async () => {
    await seedUser();
    const event = asEvent(subscriptionCreated);
    expect(await processStripeEvent(event)).toBe("processed");
    expect(await processStripeEvent(event)).toBe("duplicate");
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.ACTIVE,
    );
    expect(db.events.filter((e) => e.id === event.id)).toHaveLength(1);
  });

  it("replayed: Stripe retry of the same id is a duplicate no-op", async () => {
    await seedUser();
    const event = asEvent(subscriptionCreated);
    await processStripeEvent(event);
    const before = { ...db.userById("user_1")! };
    expect(await processStripeEvent(asEvent(event))).toBe("duplicate");
    const after = db.userById("user_1")!;
    expect(after.subscriptionStatus).toBe(before.subscriptionStatus);
    expect(after.lastStripeEventCreated).toBe(before.lastStripeEventCreated);
  });

  it("out-of-order: older created snapshot is skipped after a newer update", async () => {
    await seedUser();
    const newer = withCreated(
      subscriptionCancelAtPeriodEnd,
      2_000_000_000,
      "evt_newer_cancel",
    );
    const older = withCreated(
      subscriptionCreated,
      1_700_000_000,
      "evt_older_created",
    );

    expect(await processStripeEvent(newer)).toBe("processed");
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.CANCELLED,
    );

    expect(await processStripeEvent(older)).toBe("processed");
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.CANCELLED,
    );
    expect(db.userById("user_1")?.lastStripeEventCreated).toBe(2_000_000_000);
  });

  it("delayed: a later update still applies after an earlier create", async () => {
    await seedUser();
    expect(await processStripeEvent(asEvent(subscriptionCreated))).toBe(
      "processed",
    );
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.ACTIVE,
    );
    expect(
      await processStripeEvent(asEvent(subscriptionCancelAtPeriodEnd)),
    ).toBe("processed");
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.CANCELLED,
    );
    expect(db.userById("user_1")?.cancelAtPeriodEnd).toBe(true);
  });

  it("delayed checkout.completed after subscribe does not rewind the watermark", async () => {
    await seedUser();
    expect(await processStripeEvent(asEvent(subscriptionCreated))).toBe(
      "processed",
    );
    const afterCreated = db.userById("user_1")!.lastStripeEventCreated;
    expect(afterCreated).toBe(subscriptionCreated.created);

    expect(await processStripeEvent(asEvent(checkoutCompleted))).toBe(
      "processed",
    );
    const afterCheckout = db.userById("user_1")!;
    expect(afterCheckout.stripeCustomerId).toBe("cus_test_1");
    expect(afterCheckout.stripeSubscriptionId).toBe("sub_test_1");
    expect(afterCheckout.lastStripeEventCreated).toBe(afterCreated);

    const staleInvoice = withCreated(
      invoiceFailed,
      checkoutCompleted.created,
      "evt_stale_invoice_after_delayed_checkout",
    );
    expect(await processStripeEvent(staleInvoice)).toBe("processed");
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.ACTIVE,
    );
  });

  it("deleted then delayed created stays expired", async () => {
    await seedUser();
    expect(await processStripeEvent(asEvent(subscriptionDeleted))).toBe(
      "processed",
    );
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.EXPIRED,
    );
    expect(await processStripeEvent(asEvent(subscriptionCreated))).toBe(
      "processed",
    );
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.EXPIRED,
    );
  });

  it("does not log PII from the event payload or the user row", async () => {
    await seedUser();
    expect(await processStripeEvent(withPii(subscriptionCreated))).toBe(
      "processed",
    );
    expect(await processStripeEvent(withPii(invoiceFailed))).toBe("processed");
    const logs = collectedLogs();
    expect(logPayloadContainsEmail(logs)).toBe(false);
    expect(JSON.stringify(logs)).not.toContain(PII_EMAIL);
    expect(JSON.stringify(logs)).not.toContain("PII Name");
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SubscriptionStatus } from "#prisma";
import { createMemoryBillingDb } from "./harness/memory-billing-db";
import checkoutCompleted from "./fixtures/checkout-session-completed.json";
import checkoutOtherSub from "./fixtures/checkout-session-completed-other-sub.json";
import subscriptionCreated from "./fixtures/subscription-created-future-period.json";
import subscriptionCancelAtPeriodEnd from "./fixtures/subscription-updated-cancel-at-period-end.json";
import subscriptionDeleted from "./fixtures/subscription-deleted-after-cancel.json";
import invoiceFailed from "./fixtures/invoice-payment-failed.json";
import chargeRefundedOldSub from "./fixtures/charge-refunded-old-subscription.json";
import chargeRefundedFull from "./fixtures/charge-refunded-full.json";
import chargeRefundedNoInvoice from "./fixtures/charge-refunded-no-invoice.json";
import chargeRefundedUnexpandedInvoice from "./fixtures/charge-refunded-unexpanded-invoice.json";
import disputeCreated from "./fixtures/charge-dispute-created.json";
import disputeCreatedChargeOnly from "./fixtures/charge-dispute-created-charge-only.json";
import disputeClosedWon from "./fixtures/charge-dispute-closed-won.json";
import disputeClosedWonChargeOnly from "./fixtures/charge-dispute-closed-won-charge-only.json";
import invoicePaid from "./fixtures/invoice-paid.json";
import invoicePaidOld from "./fixtures/invoice-paid-old-subscription.json";
import invoicePaymentPaid from "./fixtures/invoice-payment-paid.json";
import invoicePaymentPaidOld from "./fixtures/invoice-payment-paid-old-subscription.json";
import chargeSucceeded from "./fixtures/charge-succeeded.json";
import chargeSucceededOld from "./fixtures/charge-succeeded-old-subscription.json";
import checkoutNewSub from "./fixtures/checkout-session-completed-new-sub.json";
import checkoutUnpaid from "./fixtures/checkout-session-completed-unpaid.json";
import invoicePaymentSucceeded from "./fixtures/invoice-payment-succeeded.json";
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

const { processStripeEvent, WEBHOOK_CLAIM_LEASE_MS, UNRESOLVED_DISPUTE_CODE } =
  await import("@/lib/billing/webhooks");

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

function withCheckoutSubStatus(raw: unknown, status: string): StripeEventLike {
  const event = asEvent(raw);
  const existing = event.data.object.subscription;
  const subId = typeof existing === "string" ? existing : "sub_new_2";
  event.data.object.subscription = {
    id: subId,
    object: "subscription",
    status,
  };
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

async function seedPaymentJoin() {
  expect(await processStripeEvent(asEvent(invoicePaid))).toBe("processed");
  expect(await processStripeEvent(asEvent(invoicePaymentPaid))).toBe(
    "processed",
  );
  expect(await processStripeEvent(asEvent(chargeSucceeded))).toBe("processed");
}

async function seedMappedSubscription() {
  await seedUser();
  expect(await processStripeEvent(asEvent(subscriptionCreated))).toBe(
    "processed",
  );
  await seedPaymentJoin();
}

async function processMaybeUnresolved(
  event: StripeEventLike,
): Promise<"processed" | "duplicate" | "ignored" | "unresolved"> {
  try {
    return await processStripeEvent(event);
  } catch (err) {
    if (
      err &&
      typeof err === "object" &&
      "code" in err &&
      (err as { code?: string }).code === UNRESOLVED_DISPUTE_CODE
    ) {
      return "unresolved";
    }
    throw err;
  }
}

function permutations<T>(items: T[]): T[][] {
  if (items.length <= 1) return [items];
  return items.flatMap((item, index) =>
    permutations([...items.slice(0, index), ...items.slice(index + 1)]).map(
      (rest) => [item, ...rest],
    ),
  );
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

  it("concurrent: older distinct event writing last does not regress entitlements", async () => {
    await seedUser();
    const newer = withCreated(
      subscriptionCancelAtPeriodEnd,
      2_000_000_000,
      "evt_concurrent_newer",
    );
    const older = withCreated(
      subscriptionCreated,
      1_700_000_000,
      "evt_concurrent_older",
    );
    expect(await processStripeEvent(newer)).toBe("processed");
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.CANCELLED,
    );
    expect(db.userById("user_1")?.lastStripeEventId).toBe(
      "evt_concurrent_newer",
    );
    expect(await processStripeEvent(older)).toBe("processed");
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.CANCELLED,
    );
    expect(db.userById("user_1")?.lastStripeEventCreated).toBe(2_000_000_000);
    expect(db.userById("user_1")?.lastStripeEventId).toBe(
      "evt_concurrent_newer",
    );
  });

  it("same-second tie-break: higher event id wins; lower id writing last is ignored", async () => {
    await seedUser();
    const created = 1_800_000_000;
    const lower = withCreated(
      subscriptionCreated,
      created,
      "evt_same_second_aaa",
    );
    const higher = withCreated(
      subscriptionCancelAtPeriodEnd,
      created,
      "evt_same_second_zzz",
    );
    expect(await processStripeEvent(higher)).toBe("processed");
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.CANCELLED,
    );
    expect(await processStripeEvent(lower)).toBe("processed");
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.CANCELLED,
    );
    expect(db.userById("user_1")?.lastStripeEventId).toBe(
      "evt_same_second_zzz",
    );

    db.reset();
    await seedUser();
    expect(await processStripeEvent(lower)).toBe("processed");
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.ACTIVE,
    );
    expect(await processStripeEvent(higher)).toBe("processed");
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.CANCELLED,
    );
    expect(db.userById("user_1")?.lastStripeEventId).toBe(
      "evt_same_second_zzz",
    );
  });

  it("stale refund for an old subscription does not expire current access", async () => {
    await seedMappedSubscription();
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.ACTIVE,
    );
    expect(await processStripeEvent(asEvent(invoicePaidOld))).toBe("processed");
    expect(await processStripeEvent(asEvent(invoicePaymentPaidOld))).toBe(
      "processed",
    );
    expect(await processStripeEvent(asEvent(chargeSucceededOld))).toBe(
      "processed",
    );
    expect(await processStripeEvent(asEvent(chargeRefundedOldSub))).toBe(
      "processed",
    );
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.ACTIVE,
    );
    expect(db.userById("user_1")?.stripeSubscriptionId).toBe("sub_test_1");
  });

  it("stale dispute won with a different dispute id leaves the open dispute", async () => {
    await seedMappedSubscription();
    expect(await processStripeEvent(asEvent(disputeCreated))).toBe("processed");
    expect(db.userById("user_1")?.billingDisputeOpen).toBe(true);
    expect(db.userById("user_1")?.billingDisputeId).toBe("dp_test_1");

    const otherWon = asEvent(disputeClosedWon);
    otherWon.id = "evt_test_dispute_closed_other";
    otherWon.created = disputeClosedWon.created + 10;
    otherWon.data = {
      object: {
        ...disputeClosedWon.data.object,
        id: "dp_other",
      },
    };
    expect(await processStripeEvent(otherWon)).toBe("processed");
    expect(db.userById("user_1")?.billingDisputeOpen).toBe(true);
    expect(db.userById("user_1")?.billingDisputeId).toBe("dp_test_1");
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.EXPIRED,
    );
  });

  it("stale dispute won with an older created ts leaves the open dispute", async () => {
    await seedMappedSubscription();
    expect(await processStripeEvent(asEvent(disputeCreated))).toBe("processed");
    const olderWon = asEvent(disputeClosedWon);
    olderWon.id = "evt_test_dispute_closed_older";
    olderWon.created = disputeCreated.created - 50;
    expect(await processStripeEvent(olderWon)).toBe("processed");
    expect(db.userById("user_1")?.billingDisputeOpen).toBe(true);
    expect(db.userById("user_1")?.billingDisputeId).toBe("dp_test_1");
  });

  it("matching newer dispute won clears billingDisputeOpen", async () => {
    await seedMappedSubscription();
    expect(await processStripeEvent(asEvent(disputeCreated))).toBe("processed");
    expect(await processStripeEvent(asEvent(disputeClosedWon))).toBe(
      "processed",
    );
    expect(db.userById("user_1")?.billingDisputeOpen).toBe(false);
    expect(db.userById("user_1")?.billingDisputeId).toBeNull();
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.EXPIRED,
    );
  });

  it("stale checkout does not overwrite an existing different subscription id", async () => {
    await seedUser();
    expect(await processStripeEvent(asEvent(subscriptionCreated))).toBe(
      "processed",
    );
    expect(db.userById("user_1")?.stripeSubscriptionId).toBe("sub_test_1");
    expect(await processStripeEvent(asEvent(checkoutOtherSub))).toBe(
      "processed",
    );
    expect(db.userById("user_1")?.stripeSubscriptionId).toBe("sub_test_1");
    expect(db.userById("user_1")?.stripeCustomerId).toBe("cus_test_1");
  });

  it("checkout unique-constraint on id fill does not ack 200", async () => {
    await seedUser();
    await db.prisma.user.create({
      data: {
        id: "user_other",
        email: "other@example.com",
        stripeCustomerId: "cus_other",
        stripeSubscriptionId: "sub_stale_other",
      },
    });
    await expect(
      processStripeEvent(asEvent(checkoutOtherSub)),
    ).rejects.toMatchObject({ code: "P2002" });
    expect(db.events.find((e) => e.id === checkoutOtherSub.id)?.status).toBe(
      "FAILED",
    );
    expect(db.userById("user_1")?.stripeSubscriptionId).not.toBe(
      "sub_stale_other",
    );
  });

  it("reprocesses a FAILED ledger row instead of returning duplicate", async () => {
    await seedUser();
    expect(await processStripeEvent(asEvent(subscriptionCreated))).toBe(
      "processed",
    );
    const row = db.events.find((e) => e.id === subscriptionCreated.id);
    expect(row?.status).toBe("DONE");
    row!.status = "FAILED";
    expect(await processStripeEvent(asEvent(subscriptionCreated))).toBe(
      "processed",
    );
    expect(db.events.find((e) => e.id === subscriptionCreated.id)?.status).toBe(
      "DONE",
    );
  });

  it("reprocesses a PROCESSING row stuck beyond the timeout", async () => {
    await seedUser();
    expect(await processStripeEvent(asEvent(subscriptionCreated))).toBe(
      "processed",
    );
    const row = db.events.find((e) => e.id === subscriptionCreated.id)!;
    row.status = "PROCESSING";
    row.claimedAt = new Date(Date.now() - WEBHOOK_CLAIM_LEASE_MS - 1_000);
    row.processedAt = new Date(Date.now() - WEBHOOK_CLAIM_LEASE_MS - 1_000);
    expect(await processStripeEvent(asEvent(subscriptionCreated))).toBe(
      "processed",
    );
    expect(row.status).toBe("DONE");
  });

  it("stale full refund of the current sub still expires (sticky)", async () => {
    await seedUser();
    const newer = withCreated(
      subscriptionCreated,
      2_000_000_000,
      "evt_newer_active",
    );
    expect(await processStripeEvent(newer)).toBe("processed");
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.ACTIVE,
    );
    const olderRefund = withCreated(
      chargeRefundedFull,
      1_700_000_000,
      "evt_older_refund_current",
    );
    expect(await processStripeEvent(olderRefund)).toBe("processed");
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.EXPIRED,
    );
    expect(db.userById("user_1")?.lastStripeEventCreated).toBe(2_000_000_000);
  });

  it("same-sub subscription event does not clear a sticky refund", async () => {
    await seedUser();
    expect(await processStripeEvent(asEvent(subscriptionCreated))).toBe(
      "processed",
    );
    expect(await processStripeEvent(asEvent(chargeRefundedFull))).toBe(
      "processed",
    );
    const laterSame = withCreated(
      subscriptionCreated,
      subscriptionCreated.created + 50,
      "evt_later_same_sub",
    );
    expect(await processStripeEvent(laterSame)).toBe("processed");
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.EXPIRED,
    );
  });

  it("a different newer active subscription clears a sticky refund", async () => {
    await seedUser();
    expect(await processStripeEvent(asEvent(subscriptionCreated))).toBe(
      "processed",
    );
    expect(await processStripeEvent(asEvent(chargeRefundedFull))).toBe(
      "processed",
    );
    const newerOther = withCreated(
      subscriptionCreated,
      2_000_000_100,
      "evt_newer_other_sub",
    );
    newerOther.data.object.id = "sub_new_2";
    expect(await processStripeEvent(newerOther)).toBe("processed");
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.ACTIVE,
    );
    expect(db.userById("user_1")?.stripeSubscriptionId).toBe("sub_new_2");
  });

  it("stale dispute.created still revokes (sticky)", async () => {
    await seedUser();
    const newer = withCreated(
      subscriptionCreated,
      2_000_000_000,
      "evt_newer_before_dispute",
    );
    expect(await processStripeEvent(newer)).toBe("processed");
    await seedPaymentJoin();
    const olderDispute = withCreated(
      disputeCreated,
      1_700_000_000,
      "evt_older_dispute",
    );
    expect(await processStripeEvent(olderDispute)).toBe("processed");
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.EXPIRED,
    );
    expect(db.userById("user_1")?.billingDisputeOpen).toBe(true);
  });

  it("unresolved full refund (no invoice field) fail-closes when the customer matches", async () => {
    await seedUser();
    expect(await processStripeEvent(asEvent(subscriptionCreated))).toBe(
      "processed",
    );
    expect(await processStripeEvent(asEvent(chargeRefundedNoInvoice))).toBe(
      "processed",
    );
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.EXPIRED,
    );
  });

  it("unexpanded invoice id string fail-closes when the customer matches", async () => {
    await seedUser();
    expect(await processStripeEvent(asEvent(subscriptionCreated))).toBe(
      "processed",
    );
    expect(
      await processStripeEvent(asEvent(chargeRefundedUnexpandedInvoice)),
    ).toBe("processed");
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.EXPIRED,
    );
  });

  it("logs DUAL_PAID_SUBSCRIPTION without PII when a second sub id arrives", async () => {
    await seedUser();
    expect(await processStripeEvent(asEvent(subscriptionCreated))).toBe(
      "processed",
    );
    const second = withCreated(
      subscriptionCreated,
      subscriptionCreated.created + 10,
      "evt_second_paid_sub",
    );
    second.data.object.id = "sub_second";
    expect(await processStripeEvent(second)).toBe("processed");
    const payloads = warn.mock.calls.map((call) => call[0]);
    expect(
      payloads.some(
        (ctx) =>
          ctx &&
          typeof ctx === "object" &&
          (ctx as { code?: string }).code === "DUAL_PAID_SUBSCRIPTION",
      ),
    ).toBe(true);
    expect(JSON.stringify(payloads)).not.toContain(PII_EMAIL);
  });

  it("fails closed with UNRESOLVED_DISPUTE when the charge cannot be mapped", async () => {
    await seedUser();
    expect(await processStripeEvent(asEvent(subscriptionCreated))).toBe(
      "processed",
    );
    await expect(
      processStripeEvent(asEvent(disputeCreated)),
    ).rejects.toMatchObject({ code: UNRESOLVED_DISPUTE_CODE });
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.ACTIVE,
    );
    const logs = JSON.stringify(collectedLogs());
    expect(logs).toContain(UNRESOLVED_DISPUTE_CODE);
    expect(logs).not.toContain(PII_EMAIL);
    expect(db.events.find((e) => e.id === disputeCreated.id)?.status).toBe(
      "FAILED",
    );
    expect(
      db.pendingDisputes.some((row) => row.disputeId === "dp_test_1"),
    ).toBe(true);
  });

  it("invoice.paid stores a mapping and does not grant while revoked", async () => {
    await seedUser();
    expect(await processStripeEvent(asEvent(subscriptionCreated))).toBe(
      "processed",
    );
    expect(await processStripeEvent(asEvent(chargeRefundedFull))).toBe(
      "processed",
    );
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.EXPIRED,
    );
    const watermarkAfterRefund = db.userById("user_1")!.lastStripeEventCreated;
    expect(await processStripeEvent(asEvent(invoicePaymentSucceeded))).toBe(
      "processed",
    );
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.EXPIRED,
    );
    expect(db.userById("user_1")?.lastStripeEventCreated).toBe(
      watermarkAfterRefund,
    );
    expect(
      db.invoiceMaps.some((m) => m.invoiceId === "in_test_succeeded"),
    ).toBe(true);
  });

  it("a newer different checkout.session.completed clears refundRevokedAt without granting", async () => {
    await seedUser();
    expect(await processStripeEvent(asEvent(subscriptionCreated))).toBe(
      "processed",
    );
    expect(await processStripeEvent(asEvent(chargeRefundedFull))).toBe(
      "processed",
    );
    expect(db.userById("user_1")?.refundRevokedAt).toBeInstanceOf(Date);
    const watermarkAfterRefund = db.userById("user_1")!.lastStripeEventCreated;
    expect(
      await processStripeEvent(withCheckoutSubStatus(checkoutNewSub, "active")),
    ).toBe("processed");
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.EXPIRED,
    );
    expect(db.userById("user_1")?.stripeSubscriptionId).toBe("sub_new_2");
    expect(db.userById("user_1")?.refundRevokedAt).toBeNull();
    expect(db.userById("user_1")?.lastStripeEventCreated).toBe(
      checkoutNewSub.created,
    );
    expect(db.userById("user_1")?.lastStripeEventId).toBe(checkoutNewSub.id);
    expect(watermarkAfterRefund).toBe(chargeRefundedFull.created);
    expect(db.userById("user_1")?.subscriptionEnd).toBeInstanceOf(Date);

    const newerOther = withCreated(
      subscriptionCreated,
      2_000_000_201,
      "evt_sub_after_checkout_clear",
    );
    newerOther.data.object.id = "sub_new_2";
    expect(await processStripeEvent(newerOther)).toBe("processed");
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.ACTIVE,
    );
    expect(db.userById("user_1")?.stripeSubscriptionId).toBe("sub_new_2");
  });

  it("P14 delta-5: paused sub-A update cannot reactivate after refund then checkout B", async () => {
    await seedUser();
    expect(await processStripeEvent(asEvent(subscriptionCreated))).toBe(
      "processed",
    );
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.ACTIVE,
    );
    expect(db.userById("user_1")?.stripeSubscriptionId).toBe("sub_test_1");

    let releaseRead: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      releaseRead = resolve;
    });
    let sawRead: (() => void) | undefined;
    const readSeen = new Promise<void>((resolve) => {
      sawRead = resolve;
    });
    let paused = false;
    db.interceptUserFindUnique(async (_args, row) => {
      if (
        !paused &&
        row?.subscriptionStatus === SubscriptionStatus.ACTIVE &&
        row.stripeSubscriptionId === "sub_test_1"
      ) {
        paused = true;
        const snapshot = { ...row };
        sawRead?.();
        await gate;
        return snapshot;
      }
      return row;
    });

    const pausedA = withCreated(
      subscriptionCreated,
      2_000_000_250,
      "evt_paused_sub_a_updated",
    );
    const aPromise = processStripeEvent(pausedA);
    await readSeen;

    expect(await processStripeEvent(asEvent(chargeRefundedFull))).toBe(
      "processed",
    );
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.EXPIRED,
    );
    expect(db.userById("user_1")?.refundRevokedAt).toBeInstanceOf(Date);
    expect(db.userById("user_1")?.stripeSubscriptionId).toBe("sub_test_1");

    expect(
      await processStripeEvent(withCheckoutSubStatus(checkoutNewSub, "active")),
    ).toBe("processed");
    expect(db.userById("user_1")?.refundRevokedAt).toBeNull();
    expect(db.userById("user_1")?.stripeSubscriptionId).toBe("sub_new_2");
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.EXPIRED,
    );
    expect(db.userById("user_1")?.lastStripeEventCreated).toBe(
      checkoutNewSub.created,
    );

    releaseRead?.();
    expect(await aPromise).toBe("processed");
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.EXPIRED,
    );
    expect(db.userById("user_1")?.stripeSubscriptionId).toBe("sub_new_2");
    expect(db.userById("user_1")?.refundRevokedAt).toBeNull();
    expect(db.userById("user_1")?.lastStripeEventId).toBe(checkoutNewSub.id);

    const bGrant = withCreated(
      subscriptionCreated,
      2_000_000_300,
      "evt_sub_b_after_race",
    );
    bGrant.data.object.id = "sub_new_2";
    expect(await processStripeEvent(bGrant)).toBe("processed");
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.ACTIVE,
    );
    expect(db.userById("user_1")?.stripeSubscriptionId).toBe("sub_new_2");
    expect(db.userById("user_1")?.refundRevokedAt).toBeNull();
  });

  it("B2 interleaving: checkout refund-clear loses when a concurrent earlier subscription update moves the watermark", async () => {
    await seedUser();
    expect(await processStripeEvent(asEvent(subscriptionCreated))).toBe(
      "processed",
    );
    expect(await processStripeEvent(asEvent(chargeRefundedFull))).toBe(
      "processed",
    );
    expect(db.userById("user_1")?.refundRevokedAt).toBeInstanceOf(Date);
    expect(db.userById("user_1")?.stripeSubscriptionId).toBe("sub_test_1");

    db.interceptUserUpdateMany(({ where }) => {
      const filter = where.refundRevokedAt;
      if (
        filter &&
        typeof filter === "object" &&
        "not" in filter &&
        (filter as { not?: unknown }).not === null
      ) {
        const row = db.userById("user_1")!;
        row.lastStripeEventCreated = checkoutNewSub.created + 1;
        row.lastStripeEventId = "evt_concurrent_earlier_sub_updated";
        row.stripeSubscriptionId = "sub_test_1";
      }
    });

    expect(
      await processStripeEvent(withCheckoutSubStatus(checkoutNewSub, "active")),
    ).toBe("processed");
    const user = db.userById("user_1")!;
    expect(user.refundRevokedAt).toBeInstanceOf(Date);
    expect(user.subscriptionStatus).toBe(SubscriptionStatus.EXPIRED);
    expect(user.stripeSubscriptionId).toBe("sub_test_1");

    const earlierSameSub = withCreated(
      subscriptionCreated,
      subscriptionCreated.created,
      "evt_earlier_sub_after_checkout_clear_race",
    );
    expect(await processStripeEvent(earlierSameSub)).toBe("processed");
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.EXPIRED,
    );
    expect(db.userById("user_1")?.refundRevokedAt).toBeInstanceOf(Date);
    expect(db.userById("user_1")?.stripeSubscriptionId).toBe("sub_test_1");
  });

  it("unpaid checkout.session.completed does not clear a refund revocation", async () => {
    await seedUser();
    expect(await processStripeEvent(asEvent(subscriptionCreated))).toBe(
      "processed",
    );
    expect(await processStripeEvent(asEvent(chargeRefundedFull))).toBe(
      "processed",
    );
    expect(await processStripeEvent(asEvent(checkoutUnpaid))).toBe("processed");
    expect(db.userById("user_1")?.refundRevokedAt).toBeInstanceOf(Date);
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.EXPIRED,
    );
  });

  it("refund then trial checkout stays revoked", async () => {
    await seedUser();
    expect(await processStripeEvent(asEvent(subscriptionCreated))).toBe(
      "processed",
    );
    expect(await processStripeEvent(asEvent(chargeRefundedFull))).toBe(
      "processed",
    );
    expect(db.userById("user_1")?.refundRevokedAt).toBeInstanceOf(Date);
    const trialCheckout = asEvent(checkoutNewSub);
    trialCheckout.id = "evt_test_checkout_trial_new_sub";
    trialCheckout.data.object.payment_status = "no_payment_required";
    expect(await processStripeEvent(trialCheckout)).toBe("processed");
    const user = db.userById("user_1")!;
    expect(user.refundRevokedAt).toBeInstanceOf(Date);
    expect(user.subscriptionStatus).toBe(SubscriptionStatus.EXPIRED);
    expect(user.stripeSubscriptionId).toBe("sub_test_1");
  });

  it("refund then trialing sub update stays revoked", async () => {
    await seedUser();
    expect(await processStripeEvent(asEvent(subscriptionCreated))).toBe(
      "processed",
    );
    expect(await processStripeEvent(asEvent(chargeRefundedFull))).toBe(
      "processed",
    );
    expect(db.userById("user_1")?.refundRevokedAt).toBeInstanceOf(Date);
    const trialSub = withCreated(
      subscriptionCreated,
      2_000_000_201,
      "evt_trial_sub_b",
    );
    trialSub.data.object.id = "sub_new_2";
    trialSub.data.object.status = "trialing";
    expect(await processStripeEvent(trialSub)).toBe("processed");
    const user = db.userById("user_1")!;
    expect(user.refundRevokedAt).toBeInstanceOf(Date);
    expect(user.subscriptionStatus).toBe(SubscriptionStatus.EXPIRED);
    expect(user.stripeSubscriptionId).toBe("sub_test_1");
  });

  it("refund then paid checkout clears the refund marker without granting", async () => {
    await seedUser();
    expect(await processStripeEvent(asEvent(subscriptionCreated))).toBe(
      "processed",
    );
    expect(await processStripeEvent(asEvent(chargeRefundedFull))).toBe(
      "processed",
    );
    expect(db.userById("user_1")?.refundRevokedAt).toBeInstanceOf(Date);
    expect(
      await processStripeEvent(withCheckoutSubStatus(checkoutNewSub, "active")),
    ).toBe("processed");
    const user = db.userById("user_1")!;
    expect(user.refundRevokedAt).toBeNull();
    expect(user.subscriptionStatus).toBe(SubscriptionStatus.EXPIRED);
    expect(user.stripeSubscriptionId).toBe("sub_new_2");
  });

  it("paid checkout with unexpanded subscription id leaves refund marker set; later active clears", async () => {
    await seedUser();
    expect(await processStripeEvent(asEvent(subscriptionCreated))).toBe(
      "processed",
    );
    expect(await processStripeEvent(asEvent(chargeRefundedFull))).toBe(
      "processed",
    );
    const afterRefund = db.userById("user_1")!;
    expect(afterRefund.refundRevokedAt).toBeInstanceOf(Date);
    expect(afterRefund.stripeSubscriptionId).toBe("sub_test_1");
    const watermarkCreated = afterRefund.lastStripeEventCreated;
    const watermarkId = afterRefund.lastStripeEventId;

    const unexpanded = asEvent(checkoutNewSub);
    expect(typeof unexpanded.data.object.subscription).toBe("string");
    expect(await processStripeEvent(unexpanded)).toBe("processed");
    const afterCheckout = db.userById("user_1")!;
    expect(afterCheckout.refundRevokedAt).toBeInstanceOf(Date);
    expect(afterCheckout.subscriptionStatus).toBe(SubscriptionStatus.EXPIRED);
    expect(afterCheckout.stripeSubscriptionId).toBe("sub_test_1");
    expect(afterCheckout.lastStripeEventCreated).toBe(watermarkCreated);
    expect(afterCheckout.lastStripeEventId).toBe(watermarkId);

    const laterActive = withCreated(
      subscriptionCreated,
      2_000_000_250,
      "evt_unexpanded_then_active",
    );
    laterActive.data.object.id = "sub_new_2";
    laterActive.data.object.status = "active";
    expect(await processStripeEvent(laterActive)).toBe("processed");
    const user = db.userById("user_1")!;
    expect(user.refundRevokedAt).toBeNull();
    expect(user.subscriptionStatus).toBe(SubscriptionStatus.ACTIVE);
    expect(user.stripeSubscriptionId).toBe("sub_new_2");
  });

  it("refund then paid trial checkout (setup fee) stays revoked", async () => {
    await seedUser();
    expect(await processStripeEvent(asEvent(subscriptionCreated))).toBe(
      "processed",
    );
    expect(await processStripeEvent(asEvent(chargeRefundedFull))).toBe(
      "processed",
    );
    expect(db.userById("user_1")?.refundRevokedAt).toBeInstanceOf(Date);
    const paidTrial = withCheckoutSubStatus(checkoutNewSub, "trialing");
    paidTrial.id = "evt_test_checkout_paid_trial";
    paidTrial.data.object.payment_status = "paid";
    expect(await processStripeEvent(paidTrial)).toBe("processed");
    const user = db.userById("user_1")!;
    expect(user.refundRevokedAt).toBeInstanceOf(Date);
    expect(user.subscriptionStatus).toBe(SubscriptionStatus.EXPIRED);
    expect(user.stripeSubscriptionId).toBe("sub_test_1");
  });

  it("refund then trial later becoming active on the new sub clears", async () => {
    await seedUser();
    expect(await processStripeEvent(asEvent(subscriptionCreated))).toBe(
      "processed",
    );
    expect(await processStripeEvent(asEvent(chargeRefundedFull))).toBe(
      "processed",
    );
    expect(db.userById("user_1")?.refundRevokedAt).toBeInstanceOf(Date);
    expect(db.userById("user_1")?.stripeSubscriptionId).toBe("sub_test_1");

    const paidTrial = withCheckoutSubStatus(checkoutNewSub, "trialing");
    paidTrial.id = "evt_test_checkout_trial_then_active";
    paidTrial.data.object.payment_status = "paid";
    expect(await processStripeEvent(paidTrial)).toBe("processed");
    expect(db.userById("user_1")?.refundRevokedAt).toBeInstanceOf(Date);
    expect(db.userById("user_1")?.stripeSubscriptionId).toBe("sub_test_1");

    const laterActive = withCreated(
      subscriptionCreated,
      2_000_000_250,
      "evt_sub_b_becomes_active",
    );
    laterActive.data.object.id = "sub_new_2";
    laterActive.data.object.status = "active";
    expect(await processStripeEvent(laterActive)).toBe("processed");
    const user = db.userById("user_1")!;
    expect(user.refundRevokedAt).toBeNull();
    expect(user.subscriptionStatus).toBe(SubscriptionStatus.ACTIVE);
    expect(user.stripeSubscriptionId).toBe("sub_new_2");
  });

  it("B2 interleaving: grant updateMany loses when refundRevokedAt is set concurrently", async () => {
    await seedMappedSubscription();
    db.interceptUserUpdateMany(({ where }) => {
      if (where.refundRevokedAt === null) {
        const row = db.userById("user_1")!;
        row.refundRevokedAt = new Date();
        row.subscriptionStatus = SubscriptionStatus.EXPIRED;
      }
    });
    const grant = withCreated(
      subscriptionCancelAtPeriodEnd,
      2_000_000_200,
      "evt_grant_interleaved",
    );
    expect(await processStripeEvent(grant)).toBe("processed");
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.EXPIRED,
    );
    expect(db.userById("user_1")?.refundRevokedAt).toBeInstanceOf(Date);
    expect(db.userById("user_1")?.cancelAtPeriodEnd).toBe(false);
  });

  it("sticky matrix: non-clearing events keep refund and dispute revocations", async () => {
    const laterInvoiceFailed = withCreated(
      invoiceFailed,
      2_000_000_300,
      "evt_matrix_invoice_failed",
    );
    const laterSameSub = withCreated(
      subscriptionCreated,
      2_000_000_301,
      "evt_matrix_same_sub",
    );
    const laterCheckoutSame = withCreated(
      checkoutCompleted,
      2_000_000_302,
      "evt_matrix_checkout_same",
    );
    const laterDeleted = withCreated(
      subscriptionDeleted,
      2_000_000_303,
      "evt_matrix_deleted",
    );

    await seedUser();
    expect(await processStripeEvent(asEvent(subscriptionCreated))).toBe(
      "processed",
    );
    expect(await processStripeEvent(asEvent(chargeRefundedFull))).toBe(
      "processed",
    );
    for (const event of [
      laterInvoiceFailed,
      laterSameSub,
      laterCheckoutSame,
      laterDeleted,
    ]) {
      expect(await processStripeEvent(event)).toBe("processed");
      expect(db.userById("user_1")?.subscriptionStatus).toBe(
        SubscriptionStatus.EXPIRED,
      );
    }

    db.reset();
    await seedMappedSubscription();
    expect(await processStripeEvent(asEvent(disputeCreated))).toBe("processed");
    for (const event of [
      withCreated(invoiceFailed, 2_000_000_400, "evt_matrix_d_failed"),
      withCreated(subscriptionCreated, 2_000_000_401, "evt_matrix_d_same"),
      withCreated(checkoutNewSub, 2_000_000_402, "evt_matrix_d_checkout"),
      withCreated(
        subscriptionCancelAtPeriodEnd,
        2_000_000_403,
        "evt_matrix_d_updated",
      ),
    ]) {
      expect(await processStripeEvent(event)).toBe("processed");
      expect(db.userById("user_1")?.billingDisputeOpen).toBe(true);
      expect(db.userById("user_1")?.subscriptionStatus).toBe(
        SubscriptionStatus.EXPIRED,
      );
    }
  });

  it("mapping-only events do not advance the watermark so a later-delivered earlier subscription.created still applies", async () => {
    await seedUser();
    const lateInvoice = withCreated(
      invoicePaid,
      2_000_000_000,
      "evt_late_invoice_paid",
    );
    const latePayment = withCreated(
      invoicePaymentPaid,
      2_000_000_001,
      "evt_late_invoice_payment_paid",
    );
    const lateCharge = withCreated(
      chargeSucceeded,
      2_000_000_002,
      "evt_late_charge_succeeded",
    );
    expect(await processStripeEvent(lateInvoice)).toBe("processed");
    expect(await processStripeEvent(latePayment)).toBe("processed");
    expect(await processStripeEvent(lateCharge)).toBe("processed");
    expect(db.userById("user_1")?.lastStripeEventCreated).toBeNull();
    expect(db.userById("user_1")?.subscriptionStatus).toBeNull();

    expect(await processStripeEvent(asEvent(subscriptionCreated))).toBe(
      "processed",
    );
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.ACTIVE,
    );
    expect(db.userById("user_1")?.lastStripeEventCreated).toBe(
      subscriptionCreated.created,
    );
    expect(db.userById("user_1")?.lastStripeEventId).toBe(
      subscriptionCreated.id,
    );
  });

  it("charge.succeeded upserts by charge id after a PI-only invoice_payment.paid row", async () => {
    await seedUser();
    expect(await processStripeEvent(asEvent(subscriptionCreated))).toBe(
      "processed",
    );
    expect(await processStripeEvent(asEvent(invoicePaid))).toBe("processed");
    expect(await processStripeEvent(asEvent(invoicePaymentPaid))).toBe(
      "processed",
    );
    expect(await processStripeEvent(asEvent(chargeSucceeded))).toBe(
      "processed",
    );
    const chargeRetry = asEvent(chargeSucceeded);
    chargeRetry.id = "evt_test_charge_succeeded_upsert";
    expect(await processStripeEvent(chargeRetry)).toBe("processed");
    expect(db.chargeMaps).toHaveLength(1);
    expect(db.chargeMaps[0]).toMatchObject({
      chargeId: "ch_test_1",
      paymentIntentId: "pi_test_1",
    });
    expect(db.paymentIntentMaps).toHaveLength(1);
  });

  it("a later mapping event applies a pending unresolved dispute immediately", async () => {
    await seedUser();
    expect(await processStripeEvent(asEvent(subscriptionCreated))).toBe(
      "processed",
    );
    await expect(
      processStripeEvent(asEvent(disputeCreated)),
    ).rejects.toMatchObject({ code: UNRESOLVED_DISPUTE_CODE });
    expect(db.pendingDisputes).toHaveLength(1);
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.ACTIVE,
    );

    expect(await processStripeEvent(asEvent(invoicePaid))).toBe("processed");
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.ACTIVE,
    );
    expect(await processStripeEvent(asEvent(invoicePaymentPaid))).toBe(
      "processed",
    );
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.EXPIRED,
    );
    expect(db.userById("user_1")?.billingDisputeOpen).toBe(true);
    expect(db.userById("user_1")?.billingDisputeId).toBe("dp_test_1");
    expect(db.pendingDisputes).toHaveLength(0);
    expect(db.userById("user_1")?.lastStripeEventCreated).toBe(
      subscriptionCreated.created,
    );
  });

  it("redelivered dispute.created does not reopen a recorded closed dispute", async () => {
    await seedMappedSubscription();
    expect(await processStripeEvent(asEvent(disputeCreated))).toBe("processed");
    expect(await processStripeEvent(asEvent(disputeClosedWon))).toBe(
      "processed",
    );
    expect(db.userById("user_1")?.billingDisputeOpen).toBe(false);
    expect(db.closedDisputes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ disputeId: "dp_test_1", status: "won" }),
      ]),
    );

    const replay = asEvent(disputeCreated);
    replay.id = "evt_test_dispute_created_redelivered";
    expect(await processStripeEvent(replay)).toBe("processed");
    expect(db.userById("user_1")?.billingDisputeOpen).toBe(false);
    expect(db.userById("user_1")?.billingDisputeId).toBeNull();
    expect(db.pendingDisputes).toHaveLength(0);
  });

  it("unresolved dispute.closed is persisted pending and applied when the join completes", async () => {
    await seedUser();
    expect(await processStripeEvent(asEvent(subscriptionCreated))).toBe(
      "processed",
    );
    await expect(
      processStripeEvent(asEvent(disputeClosedWon)),
    ).rejects.toMatchObject({ code: UNRESOLVED_DISPUTE_CODE });
    expect(db.pendingDisputes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          disputeId: "dp_test_1",
          closed: true,
          status: "won",
        }),
      ]),
    );
    expect(db.closedDisputes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ disputeId: "dp_test_1", status: "won" }),
      ]),
    );
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.ACTIVE,
    );
    expect(db.userById("user_1")?.billingDisputeOpen).toBe(false);

    await seedPaymentJoin();
    expect(db.pendingDisputes).toHaveLength(0);
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.ACTIVE,
    );
    expect(db.userById("user_1")?.billingDisputeOpen).toBe(false);
  });

  const joinEvents = [
    { name: "invoice.paid", raw: invoicePaid },
    { name: "invoice_payment.paid", raw: invoicePaymentPaid },
    { name: "charge.succeeded", raw: chargeSucceeded },
    { name: "charge.dispute.created", raw: disputeCreated },
  ] as const;

  for (const order of permutations([...joinEvents])) {
    const label = order.map((step) => step.name).join(" → ");
    it(`arrival order ${label} completes dispute revocation`, async () => {
      await seedUser();
      expect(await processStripeEvent(asEvent(subscriptionCreated))).toBe(
        "processed",
      );
      for (const step of order) {
        const result = await processMaybeUnresolved(asEvent(step.raw));
        expect(["processed", "unresolved"]).toContain(result);
      }
      const user = db.userById("user_1");
      expect(user?.subscriptionStatus).toBe(SubscriptionStatus.EXPIRED);
      expect(user?.billingDisputeOpen).toBe(true);
      expect(user?.billingDisputeId).toBe("dp_test_1");
      expect(db.pendingDisputes).toHaveLength(0);
    });
  }

  const chargeOnlyJoinEvents = [
    { name: "invoice.paid", raw: invoicePaid },
    { name: "invoice_payment.paid", raw: invoicePaymentPaid },
    { name: "charge.succeeded", raw: chargeSucceeded },
    { name: "charge.dispute.created", raw: disputeCreatedChargeOnly },
  ] as const;

  for (const order of permutations([...chargeOnlyJoinEvents])) {
    const label = order.map((step) => step.name).join(" → ");
    it(`charge-only arrival order ${label} completes dispute revocation`, async () => {
      await seedUser();
      expect(await processStripeEvent(asEvent(subscriptionCreated))).toBe(
        "processed",
      );
      for (const step of order) {
        const result = await processMaybeUnresolved(asEvent(step.raw));
        expect(["processed", "unresolved"]).toContain(result);
      }
      const user = db.userById("user_1");
      expect(user?.subscriptionStatus).toBe(SubscriptionStatus.EXPIRED);
      expect(user?.billingDisputeOpen).toBe(true);
      expect(user?.billingDisputeId).toBe("dp_test_1");
      expect(db.pendingDisputes).toHaveLength(0);
    });
  }

  it("charge-only unresolved dispute.closed is applied when the join completes", async () => {
    await seedUser();
    expect(await processStripeEvent(asEvent(subscriptionCreated))).toBe(
      "processed",
    );
    await expect(
      processStripeEvent(asEvent(disputeClosedWonChargeOnly)),
    ).rejects.toMatchObject({ code: UNRESOLVED_DISPUTE_CODE });
    expect(db.pendingDisputes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          disputeId: "dp_test_1",
          closed: true,
          status: "won",
          chargeId: "ch_test_1",
          paymentIntentId: null,
        }),
      ]),
    );

    await seedPaymentJoin();
    expect(db.pendingDisputes).toHaveLength(0);
    expect(db.userById("user_1")?.billingDisputeOpen).toBe(false);
    expect(db.closedDisputes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ disputeId: "dp_test_1", status: "won" }),
      ]),
    );
  });
});

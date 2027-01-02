import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SubscriptionStatus, UserRole } from "#prisma";
import { createMemoryBillingDb } from "./harness/memory-billing-db";
import checkoutCompleted from "./fixtures/checkout-session-completed.json";
import subscriptionCreated from "./fixtures/subscription-created-future-period.json";
import subscriptionCancelAtPeriodEnd from "./fixtures/subscription-updated-cancel-at-period-end.json";
import subscriptionDeleted from "./fixtures/subscription-deleted-after-cancel.json";
import invoiceFailed from "./fixtures/invoice-payment-failed.json";
import invoicePaid from "./fixtures/invoice-paid.json";
import invoicePaymentPaid from "./fixtures/invoice-payment-paid.json";
import chargeSucceeded from "./fixtures/charge-succeeded.json";
import disputeCreated from "./fixtures/charge-dispute-created.json";
import chargeRefundedFull from "./fixtures/charge-refunded-full.json";
import chargeRefundedPartial from "./fixtures/charge-refunded-partial.json";
import { isSubscriptionEntitled } from "@/lib/billing/entitlement";
import type { StripeEventLike } from "@/lib/billing/webhooks";

const db = createMemoryBillingDb();
const auth = vi.fn();
const sessionsCreate = vi.fn();
const portalCreate = vi.fn();

vi.mock("@/lib/db", () => ({
  prisma: db.prisma,
}));

vi.mock("@/lib/auth", () => ({
  auth: () => auth(),
}));

vi.mock("@/lib/billing/stripe", () => ({
  getStripe: () => ({
    checkout: { sessions: { create: sessionsCreate } },
    billingPortal: { sessions: { create: portalCreate } },
  }),
}));

vi.mock("@/lib/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  logError: vi.fn(),
}));

vi.mock("bcryptjs", () => ({
  hash: vi.fn(async () => "hashed-password-placeholder"),
}));

const {
  processStripeEvent,
  HANDLED_STRIPE_EVENT_TYPES,
  MAPPING_ONLY_STRIPE_EVENT_TYPES,
} = await import("@/lib/billing/webhooks");
const {
  getProAccessState,
  getEntitledProAccessState,
  isOpenAccessPreviewEnabled,
  isEntitledProUser,
} = await import("@/lib/auth/pro");
const { POST: registerPost } = await import("@/app/api/auth/register/route");
const { POST: checkoutPost } = await import("@/app/api/billing/checkout/route");
const { POST: portalPost } = await import("@/app/api/billing/portal/route");

const ENV_KEYS = [
  "STRIPE_SECRET_KEY",
  "STRIPE_WEBHOOK_SECRET",
  "STRIPE_LIVE_ENABLED",
  "STRIPE_GRACE_PERIOD_DAYS",
  "STRIPE_PRICE_WEEKLY",
  "STRIPE_PRICE_MONTHLY",
  "STRIPE_PRICE_YEARLY",
  "AUTH_URL",
  "CHECKOUT_ENABLED",
  "OPEN_ACCESS_PREVIEW",
  "NEXT_PUBLIC_OPEN_ACCESS_PREVIEW",
] as const;

const originals: Record<string, string | undefined> = {};
for (const key of ENV_KEYS) originals[key] = process.env[key];

function restoreEnv() {
  for (const key of ENV_KEYS) {
    if (originals[key] === undefined) delete process.env[key];
    else process.env[key] = originals[key];
  }
}

function applyTestBillingEnv() {
  process.env.CHECKOUT_ENABLED = "true";
  process.env.STRIPE_SECRET_KEY = "sk_test_placeholder_not_real";
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_test_placeholder_not_real";
  process.env.STRIPE_PRICE_WEEKLY = "price_test_weekly";
  process.env.STRIPE_PRICE_MONTHLY = "price_test_monthly";
  process.env.STRIPE_PRICE_YEARLY = "price_test_yearly";
  process.env.STRIPE_GRACE_PERIOD_DAYS = "3";
  process.env.AUTH_URL = "http://localhost:3000";
  process.env.OPEN_ACCESS_PREVIEW = "false";
  process.env.NEXT_PUBLIC_OPEN_ACCESS_PREVIEW = "false";
  delete process.env.STRIPE_LIVE_ENABLED;
}

function asEvent(raw: unknown): StripeEventLike {
  return raw as StripeEventLike;
}

async function signInHarnessUser() {
  auth.mockResolvedValue({
    user: { id: "user_1", email: "visitor@example.com" },
  });
}

describe("paid subscription lifecycle (in-memory DB, no Stripe network)", () => {
  beforeEach(() => {
    db.reset();
    vi.clearAllMocks();
    applyTestBillingEnv();
    auth.mockResolvedValue(null);
    sessionsCreate.mockResolvedValue({
      id: "cs_test_1",
      url: "https://checkout.stripe.com/test-mock",
    });
    portalCreate.mockResolvedValue({
      url: "https://billing.stripe.com/test-mock",
    });
  });

  afterEach(() => {
    restoreEnv();
  });

  it("documents the webhook contract the Stripe draft must honor", () => {
    expect(HANDLED_STRIPE_EVENT_TYPES).toEqual([
      "checkout.session.completed",
      "customer.subscription.created",
      "customer.subscription.updated",
      "customer.subscription.deleted",
      "invoice.paid",
      "invoice.payment_succeeded",
      "invoice_payment.paid",
      "invoice.payment_failed",
      "charge.succeeded",
      "charge.dispute.created",
      "charge.dispute.closed",
      "charge.refunded",
    ]);
    expect(MAPPING_ONLY_STRIPE_EVENT_TYPES).toEqual([
      "invoice.paid",
      "invoice.payment_succeeded",
      "invoice_payment.paid",
      "charge.succeeded",
    ]);
  });

  it("walks visitor → signup → pricing checkout start → entitled → cancel → expired", async () => {
    // Visitor: no session.
    expect(await getProAccessState()).toBe("unauthenticated");
    expect(await getEntitledProAccessState()).toBe("unauthenticated");

    const checkoutWhileLoggedOut = await checkoutPost(
      new Request("http://localhost/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: "monthly" }),
      }),
    );
    expect(checkoutWhileLoggedOut.status).toBe(401);
    expect(sessionsCreate).not.toHaveBeenCalled();

    // Signup: register creates a USER with no subscription.
    const registerRes = await registerPost(
      new Request("http://localhost/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "visitor@example.com",
          password: "password123",
          name: "Visitor",
        }),
      }),
    );
    expect(registerRes.status).toBe(202);
    const registered = await registerRes.json();
    expect(registered).toEqual({
      ok: true,
      message: "Thanks. Continue to sign in with your email and password.",
    });
    expect(registered.user).toBeUndefined();
    const created = db.userById("user_1");
    expect(created?.email).toBe("visitor@example.com");
    expect(created?.role).toBe(UserRole.USER);
    expect(created?.subscriptionStatus).toBeNull();

    await signInHarnessUser();
    expect(await getProAccessState()).toBe("forbidden");
    expect(await isEntitledProUser()).toBe(false);

    const portalBeforeCustomer = await portalPost();
    expect(portalBeforeCustomer.status).toBe(400);
    expect(portalCreate).not.toHaveBeenCalled();

    // Checkout start: mocked Stripe session URL only.
    const checkoutRes = await checkoutPost(
      new Request("http://localhost/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: "monthly" }),
      }),
    );
    expect(checkoutRes.status).toBe(200);
    const checkoutBody = await checkoutRes.json();
    expect(checkoutBody.url).toBe("https://checkout.stripe.com/test-mock");
    expect(sessionsCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "subscription",
        client_reference_id: "user_1",
        metadata: { userId: "user_1", plan: "monthly" },
        line_items: [{ price: "price_test_monthly", quantity: 1 }],
      }),
      expect.objectContaining({
        idempotencyKey: expect.stringMatching(/^checkout:user_1:monthly:/),
      }),
    );

    // checkout.session.completed attaches customer ids but does not grant Pro.
    expect(await processStripeEvent(asEvent(checkoutCompleted))).toBe(
      "processed",
    );
    const afterCheckout = db.userById("user_1");
    expect(afterCheckout?.stripeCustomerId).toBe("cus_test_1");
    expect(afterCheckout?.stripeSubscriptionId).toBe("sub_test_1");
    expect(afterCheckout?.subscriptionStatus).toBeNull();
    expect(await getProAccessState()).toBe("forbidden");

    // subscription.created → ACTIVE with a future period end → entitled.
    expect(await processStripeEvent(asEvent(subscriptionCreated))).toBe(
      "processed",
    );
    const active = db.userById("user_1");
    expect(active?.subscriptionStatus).toBe(SubscriptionStatus.ACTIVE);
    expect(active?.subscriptionPlan).toBe("monthly");
    expect(active?.subscriptionEnd?.toISOString()).toBe(
      "2030-01-01T00:00:00.000Z",
    );
    expect(await getProAccessState()).toBe("authorized");
    expect(await isEntitledProUser()).toBe(true);

    sessionsCreate.mockClear();
    const doubleCheckout = await checkoutPost(
      new Request("http://localhost/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: "yearly" }),
      }),
    );
    expect(doubleCheckout.status).toBe(409);
    expect((await doubleCheckout.json()).code).toBe("SUBSCRIPTION_ACTIVE");
    expect(sessionsCreate).not.toHaveBeenCalled();

    const portalRes = await portalPost();
    expect(portalRes.status).toBe(200);
    expect((await portalRes.json()).url).toBe(
      "https://billing.stripe.com/test-mock",
    );

    // Cancel at period end: CANCELLED, still entitled through current_period_end.
    expect(
      await processStripeEvent(asEvent(subscriptionCancelAtPeriodEnd)),
    ).toBe("processed");
    const cancelled = db.userById("user_1");
    expect(cancelled?.subscriptionStatus).toBe(SubscriptionStatus.CANCELLED);
    expect(cancelled?.cancelAtPeriodEnd).toBe(true);
    expect(await getProAccessState()).toBe("authorized");
    expect(
      isSubscriptionEntitled({
        role: cancelled!.role,
        subscriptionStatus: cancelled!.subscriptionStatus,
        subscriptionEnd: cancelled!.subscriptionEnd,
        now: new Date("2029-12-31T00:00:00.000Z"),
      }),
    ).toBe(true);
    expect(
      isSubscriptionEntitled({
        role: cancelled!.role,
        subscriptionStatus: cancelled!.subscriptionStatus,
        subscriptionEnd: cancelled!.subscriptionEnd,
        now: new Date("2030-01-02T00:00:00.000Z"),
      }),
    ).toBe(false);

    // Immediate expire after subscription.deleted.
    expect(await processStripeEvent(asEvent(subscriptionDeleted))).toBe(
      "processed",
    );
    const expired = db.userById("user_1");
    expect(expired?.subscriptionStatus).toBe(SubscriptionStatus.EXPIRED);
    expect(await getProAccessState()).toBe("forbidden");
    expect(await isEntitledProUser()).toBe(false);
  });

  it("fails closed: no session, expired subscription, DB error", async () => {
    expect(await getProAccessState()).toBe("unauthenticated");
    expect(await getEntitledProAccessState()).toBe("unauthenticated");

    await registerPost(
      new Request("http://localhost/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "visitor@example.com",
          password: "password123",
        }),
      }),
    );
    await signInHarnessUser();

    const expiredRow = db.userById("user_1")!;
    expiredRow.subscriptionStatus = SubscriptionStatus.EXPIRED;
    expiredRow.subscriptionEnd = new Date("2030-01-01T00:00:00.000Z");
    expect(await getProAccessState()).toBe("forbidden");

    expiredRow.subscriptionStatus = SubscriptionStatus.ACTIVE;
    expiredRow.subscriptionEnd = new Date("2020-01-01T00:00:00.000Z");
    expect(await getProAccessState()).toBe("forbidden");

    db.failFindUnique(new Error("db down"));
    expect(await getProAccessState()).toBe("forbidden");
    expect(await getEntitledProAccessState()).toBe("forbidden");
    expect(await isEntitledProUser()).toBe(false);

    db.clearOverrides();
    db.failFindUnique(new Error("db down"));
    const checkoutOnDbError = await checkoutPost(
      new Request("http://localhost/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: "monthly" }),
      }),
    );
    expect(checkoutOnDbError.status).toBe(500);
    expect(sessionsCreate).not.toHaveBeenCalled();

    db.clearOverrides();
    await processStripeEvent(asEvent(checkoutCompleted));
    db.failUpdate(new Error("db down"));
    await expect(
      processStripeEvent(asEvent(subscriptionCreated)),
    ).rejects.toThrow("db down");
    expect(db.events.find((e) => e.id === subscriptionCreated.id)?.status).toBe(
      "FAILED",
    );
  });

  it("OPEN_ACCESS_PREVIEW fail-closed behavior is unchanged", async () => {
    delete process.env.OPEN_ACCESS_PREVIEW;
    delete process.env.NEXT_PUBLIC_OPEN_ACCESS_PREVIEW;
    expect(isOpenAccessPreviewEnabled()).toBe(false);
    expect(await getProAccessState()).toBe("unauthenticated");

    process.env.OPEN_ACCESS_PREVIEW = "maybe";
    expect(isOpenAccessPreviewEnabled()).toBe(false);

    process.env.OPEN_ACCESS_PREVIEW = "1";
    expect(isOpenAccessPreviewEnabled()).toBe(false);

    process.env.NEXT_PUBLIC_OPEN_ACCESS_PREVIEW = "true";
    delete process.env.OPEN_ACCESS_PREVIEW;
    expect(isOpenAccessPreviewEnabled()).toBe(false);
    expect(await getProAccessState()).toBe("unauthenticated");
    expect(await isEntitledProUser()).toBe(false);

    process.env.OPEN_ACCESS_PREVIEW = "true";
    expect(isOpenAccessPreviewEnabled()).toBe(true);
    expect(await getProAccessState()).toBe("authorized");
    // Insights / entitled path still ignores the preview override.
    expect(await getEntitledProAccessState()).toBe("unauthenticated");
    expect(await isEntitledProUser()).toBe(false);
  });

  it("past-due is entitled only inside grace; dispute revokes a paid USER", async () => {
    await registerPost(
      new Request("http://localhost/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "visitor@example.com",
          password: "password123",
        }),
      }),
    );
    await signInHarnessUser();
    await processStripeEvent(asEvent(checkoutCompleted));
    await processStripeEvent(asEvent(subscriptionCreated));
    expect(await getProAccessState()).toBe("authorized");

    await processStripeEvent(asEvent(invoicePaid));
    await processStripeEvent(asEvent(invoicePaymentPaid));
    await processStripeEvent(asEvent(chargeSucceeded));

    expect(await processStripeEvent(asEvent(invoiceFailed))).toBe("processed");
    const pastDue = db.userById("user_1")!;
    expect(pastDue.subscriptionStatus).toBe(SubscriptionStatus.PAST_DUE);
    expect(pastDue.graceUntil).toBeInstanceOf(Date);
    expect(await getProAccessState()).toBe("authorized");
    expect(
      isSubscriptionEntitled({
        role: pastDue.role,
        subscriptionStatus: pastDue.subscriptionStatus,
        subscriptionEnd: pastDue.subscriptionEnd,
        graceUntil: pastDue.graceUntil,
        now: new Date(pastDue.graceUntil!.getTime() + 1000),
      }),
    ).toBe(false);

    expect(await processStripeEvent(asEvent(disputeCreated))).toBe("processed");
    const disputed = db.userById("user_1")!;
    expect(disputed.subscriptionStatus).toBe(SubscriptionStatus.EXPIRED);
    expect(disputed.billingDisputeOpen).toBe(true);
    expect(await getProAccessState()).toBe("forbidden");
  });

  it("CoS D4: full refund expires; partial refund leaves entitlement", async () => {
    await registerPost(
      new Request("http://localhost/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "visitor@example.com",
          password: "password123",
        }),
      }),
    );
    await signInHarnessUser();
    await processStripeEvent(asEvent(checkoutCompleted));
    await processStripeEvent(asEvent(subscriptionCreated));
    expect(await getProAccessState()).toBe("authorized");

    expect(await processStripeEvent(asEvent(chargeRefundedPartial))).toBe(
      "processed",
    );
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.ACTIVE,
    );
    expect(await getProAccessState()).toBe("authorized");

    expect(await processStripeEvent(asEvent(chargeRefundedFull))).toBe(
      "processed",
    );
    expect(db.userById("user_1")?.subscriptionStatus).toBe(
      SubscriptionStatus.EXPIRED,
    );
    expect(await getProAccessState()).toBe("forbidden");
  });
});

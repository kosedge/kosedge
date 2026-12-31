import type Stripe from "stripe";

export const TEST_WEBHOOK_SECRET = "whsec_test_fixture_not_a_real_secret";
export const TEST_STRIPE_SECRET = "sk_test_fixture_not_a_real_secret";

const nowUnix = Math.floor(Date.now() / 1000);
const periodEndUnix = nowUnix + 30 * 24 * 60 * 60;

export function subscriptionFixture(
  overrides: Partial<Stripe.Subscription> & {
    items?: { data: Array<Record<string, unknown>> };
    metadata?: Record<string, string>;
  } = {},
): Stripe.Subscription {
  const base = {
    id: "sub_test_1",
    object: "subscription" as const,
    status: "active" as const,
    cancel_at_period_end: false,
    customer: "cus_test_1",
    start_date: nowUnix,
    ended_at: null,
    metadata: { userId: "user-1" },
    items: {
      object: "list" as const,
      data: [
        {
          id: "si_test_1",
          object: "subscription_item" as const,
          current_period_start: nowUnix,
          current_period_end: periodEndUnix,
          price: { id: "price_test_monthly", object: "price" as const },
        },
      ],
    },
    ...overrides,
  };
  return base as unknown as Stripe.Subscription;
}

export function checkoutSessionFixture(
  overrides: Record<string, unknown> = {},
): Stripe.Checkout.Session {
  return {
    id: "cs_test_1",
    object: "checkout.session",
    mode: "subscription",
    client_reference_id: "user-1",
    customer: "cus_test_1",
    subscription: "sub_test_1",
    metadata: { userId: "user-1", plan: "monthly" },
    ...overrides,
  } as unknown as Stripe.Checkout.Session;
}

export function invoiceFixture(
  overrides: Record<string, unknown> = {},
): Stripe.Invoice {
  return {
    id: "in_test_1",
    object: "invoice",
    customer: "cus_test_1",
    metadata: {},
    parent: {
      type: "subscription_details",
      quote_details: null,
      subscription_details: {
        subscription: "sub_test_1",
        metadata: { userId: "user-1" },
      },
    },
    ...overrides,
  } as unknown as Stripe.Invoice;
}

export function disputeFixture(
  overrides: Record<string, unknown> = {},
): Stripe.Dispute {
  return {
    id: "dp_test_1",
    object: "dispute",
    status: "needs_response",
    charge: { id: "ch_test_1", object: "charge", customer: "cus_test_1" },
    customer: "cus_test_1",
    ...overrides,
  } as unknown as Stripe.Dispute;
}

export function stripeEvent<T>(
  type: string,
  object: T,
  id = `evt_test_${type.replace(/\./g, "_")}`,
): Stripe.Event {
  return {
    id,
    object: "event",
    type,
    data: { object },
    livemode: false,
    api_version: "2026-12-16.endive",
    created: nowUnix,
    pending_webhooks: 1,
    request: { id: null, idempotency_key: null },
  } as unknown as Stripe.Event;
}

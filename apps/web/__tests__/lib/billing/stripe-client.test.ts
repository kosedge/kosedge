import { afterEach, describe, expect, it } from "vitest";
import { BILLING_ENV } from "@/lib/billing/env-names";
import { BillingConfigError } from "@/lib/billing/errors";
import { TEST_STRIPE_SECRET, TEST_WEBHOOK_SECRET } from "./fixtures";

describe("Stripe test-mode client", () => {
  afterEach(() => {
    delete process.env[BILLING_ENV.STRIPE_SECRET_KEY];
    delete process.env[BILLING_ENV.STRIPE_WEBHOOK_SECRET];
  });

  it("refuses missing and live keys without calling Stripe", async () => {
    const { getStripeClient } = await import("@/lib/billing/stripe-client");
    delete process.env[BILLING_ENV.STRIPE_SECRET_KEY];
    expect(() => getStripeClient()).toThrow(BillingConfigError);

    process.env[BILLING_ENV.STRIPE_SECRET_KEY] = "sk_live_should_never_be_used";
    expect(() => getStripeClient()).toThrow(BillingConfigError);
  });

  it("accepts a test-mode key prefix", async () => {
    process.env[BILLING_ENV.STRIPE_SECRET_KEY] = TEST_STRIPE_SECRET;
    const { getStripeClient, isStripeTestSecret } =
      await import("@/lib/billing/stripe-client");
    expect(isStripeTestSecret(TEST_STRIPE_SECRET)).toBe(true);
    const client = getStripeClient();
    expect(client).toBeTruthy();
  });

  it("verifies webhook signatures with local HMAC (no network)", async () => {
    const Stripe = (await import("stripe")).default;
    const { verifyStripeWebhookEvent } =
      await import("@/lib/billing/stripe-client");
    process.env[BILLING_ENV.STRIPE_WEBHOOK_SECRET] = TEST_WEBHOOK_SECRET;
    const payload = JSON.stringify({
      id: "evt_test_sig",
      object: "event",
      type: "customer.subscription.created",
      data: { object: { id: "sub_test_1", object: "subscription" } },
    });
    const signature = Stripe.webhooks.generateTestHeaderString({
      payload,
      secret: TEST_WEBHOOK_SECRET,
    });
    const event = verifyStripeWebhookEvent(payload, signature);
    expect(event.id).toBe("evt_test_sig");
  });

  it("rejects missing secret, missing signature, and bad HMAC", async () => {
    const { verifyStripeWebhookEvent } =
      await import("@/lib/billing/stripe-client");
    const { StripeWebhookSignatureError } =
      await import("@/lib/billing/errors");
    delete process.env[BILLING_ENV.STRIPE_WEBHOOK_SECRET];
    expect(() => verifyStripeWebhookEvent("{}", "t=1,v1=abc")).toThrow(
      BillingConfigError,
    );

    process.env[BILLING_ENV.STRIPE_WEBHOOK_SECRET] = TEST_WEBHOOK_SECRET;
    expect(() => verifyStripeWebhookEvent("{}", null)).toThrow(
      StripeWebhookSignatureError,
    );
    expect(() => verifyStripeWebhookEvent("{}", "t=1,v1=deadbeef")).toThrow(
      StripeWebhookSignatureError,
    );
  });
});

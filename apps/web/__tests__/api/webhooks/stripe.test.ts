import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Stripe from "stripe";
import subscriptionCreated from "../../lib/billing/fixtures/subscription-created.json";

const processStripeEvent = vi.fn();

vi.mock("@/lib/billing/webhooks", () => ({
  processStripeEvent: (...args: unknown[]) => processStripeEvent(...args),
}));

vi.mock("@/lib/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const WEBHOOK_SECRET = "whsec_test_placeholder_not_real";
const stripe = new Stripe("sk_test_placeholder_not_real");

function signedRequest(payload: string, secret = WEBHOOK_SECRET) {
  const header = stripe.webhooks.generateTestHeaderString({
    payload,
    secret,
  });
  return new Request("http://localhost/api/webhooks/stripe", {
    method: "POST",
    headers: { "stripe-signature": header },
    body: payload,
  });
}

describe("POST /api/webhooks/stripe", () => {
  const originalSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const originalKey = process.env.STRIPE_SECRET_KEY;
  const originalLive = process.env.STRIPE_LIVE_ENABLED;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.STRIPE_WEBHOOK_SECRET = WEBHOOK_SECRET;
    process.env.STRIPE_SECRET_KEY = "sk_test_placeholder_not_real";
    delete process.env.STRIPE_LIVE_ENABLED;
    processStripeEvent.mockResolvedValue("processed");
  });

  afterEach(() => {
    if (originalSecret === undefined) delete process.env.STRIPE_WEBHOOK_SECRET;
    else process.env.STRIPE_WEBHOOK_SECRET = originalSecret;
    if (originalKey === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = originalKey;
    if (originalLive === undefined) delete process.env.STRIPE_LIVE_ENABLED;
    else process.env.STRIPE_LIVE_ENABLED = originalLive;
  });

  it("verifies a real Stripe test signature without calling the live API", async () => {
    const { POST } = await import("@/app/api/webhooks/stripe/route");
    const payload = JSON.stringify(subscriptionCreated);
    const res = await POST(signedRequest(payload));
    expect(res.status).toBe(200);
    expect(processStripeEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "evt_test_subscription_created",
        type: "customer.subscription.created",
        livemode: false,
      }),
    );
  });

  it("rejects a bad signature", async () => {
    const { POST } = await import("@/app/api/webhooks/stripe/route");
    const payload = JSON.stringify(subscriptionCreated);
    const res = await POST(signedRequest(payload, "whsec_wrong"));
    expect(res.status).toBe(400);
    expect(processStripeEvent).not.toHaveBeenCalled();
  });

  it("fails closed when STRIPE_WEBHOOK_SECRET is missing", async () => {
    delete process.env.STRIPE_WEBHOOK_SECRET;
    const { POST } = await import("@/app/api/webhooks/stripe/route");
    const res = await POST(
      new Request("http://localhost/api/webhooks/stripe", {
        method: "POST",
        headers: { "stripe-signature": "t=1,v1=abc" },
        body: "{}",
      }),
    );
    expect(res.status).toBe(503);
  });

  it("rejects livemode events while STRIPE_LIVE_ENABLED is closed", async () => {
    const { POST } = await import("@/app/api/webhooks/stripe/route");
    const liveEvent = { ...subscriptionCreated, livemode: true };
    const payload = JSON.stringify(liveEvent);
    const res = await POST(signedRequest(payload));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe("LIVE_MODE_LOCKED");
    expect(processStripeEvent).not.toHaveBeenCalled();
  });

  it("declares a 60s maxDuration so the claim lease outlives the route", async () => {
    const route = await import("@/app/api/webhooks/stripe/route");
    expect(route.maxDuration).toBe(60);
  });

  it("rejects test-mode events when STRIPE_LIVE_ENABLED is true", async () => {
    process.env.STRIPE_LIVE_ENABLED = "true";
    const { POST } = await import("@/app/api/webhooks/stripe/route");
    const payload = JSON.stringify(subscriptionCreated);
    const res = await POST(signedRequest(payload));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe("TEST_MODE_IN_LIVE");
    expect(processStripeEvent).not.toHaveBeenCalled();
  });
});

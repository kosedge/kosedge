import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Stripe from "stripe";
import subscriptionCreated from "../../lib/billing/fixtures/subscription-created-future-period.json";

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

describe("POST /api/webhooks/stripe fail-closed extras", () => {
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

  it("rejects a missing stripe-signature header", async () => {
    const { POST } = await import("@/app/api/webhooks/stripe/route");
    const res = await POST(
      new Request("http://localhost/api/webhooks/stripe", {
        method: "POST",
        body: JSON.stringify(subscriptionCreated),
      }),
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe("SIGNATURE_MISSING");
    expect(processStripeEvent).not.toHaveBeenCalled();
  });

  it("returns 500 when the handler/DB throws so Stripe can retry", async () => {
    processStripeEvent.mockRejectedValue(new Error("db down"));
    const { POST } = await import("@/app/api/webhooks/stripe/route");
    const payload = JSON.stringify(subscriptionCreated);
    const res = await POST(signedRequest(payload));
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.code).toBe("HANDLER_FAILED");
  });
});

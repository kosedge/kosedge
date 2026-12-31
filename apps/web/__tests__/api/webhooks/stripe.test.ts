import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Stripe from "stripe";
import { BILLING_ENV } from "@/lib/billing/env-names";
import { TEST_WEBHOOK_SECRET } from "../../lib/billing/fixtures";

const processStripeEvent = vi.fn();

vi.mock("@/lib/billing/webhook", () => ({
  processStripeEvent: (...args: unknown[]) => processStripeEvent(...args),
}));

vi.mock("@/lib/logger", () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const { POST } = await import("@/app/api/webhooks/stripe/route");

function requestWith(payload: string, signature: string | null): Request {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (signature) headers.set("stripe-signature", signature);
  return new Request("http://localhost/api/webhooks/stripe", {
    method: "POST",
    headers,
    body: payload,
  });
}

describe("POST /api/webhooks/stripe", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env[BILLING_ENV.STRIPE_WEBHOOK_SECRET] = TEST_WEBHOOK_SECRET;
    processStripeEvent.mockResolvedValue({ duplicate: false, ignored: false });
  });

  afterEach(() => {
    delete process.env[BILLING_ENV.STRIPE_WEBHOOK_SECRET];
  });

  it("returns 503 when the webhook secret env is unset", async () => {
    delete process.env[BILLING_ENV.STRIPE_WEBHOOK_SECRET];
    const res = await POST(requestWith("{}", "t=1,v1=abc"));
    expect(res.status).toBe(503);
    expect(processStripeEvent).not.toHaveBeenCalled();
  });

  it("returns 400 for missing or invalid signatures", async () => {
    const missing = await POST(requestWith("{}", null));
    expect(missing.status).toBe(400);
    const bad = await POST(requestWith("{}", "t=1,v1=deadbeef"));
    expect(bad.status).toBe(400);
    expect(processStripeEvent).not.toHaveBeenCalled();
  });

  it("accepts a locally signed fixture and records the event", async () => {
    const payload = JSON.stringify({
      id: "evt_test_route",
      object: "event",
      type: "customer.subscription.updated",
      data: { object: { id: "sub_test_1", object: "subscription" } },
    });
    const signature = Stripe.webhooks.generateTestHeaderString({
      payload,
      secret: TEST_WEBHOOK_SECRET,
    });
    const res = await POST(requestWith(payload, signature));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.received).toBe(true);
    expect(processStripeEvent).toHaveBeenCalledTimes(1);
  });

  it("returns 500 when processing throws so Stripe retries", async () => {
    processStripeEvent.mockRejectedValue(new Error("db down"));
    const payload = JSON.stringify({
      id: "evt_test_fail",
      object: "event",
      type: "invoice.payment_failed",
      data: { object: { id: "in_test_1", object: "invoice" } },
    });
    const signature = Stripe.webhooks.generateTestHeaderString({
      payload,
      secret: TEST_WEBHOOK_SECRET,
    });
    const res = await POST(requestWith(payload, signature));
    expect(res.status).toBe(500);
  });
});

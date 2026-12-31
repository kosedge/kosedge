import { beforeEach, describe, expect, it, vi } from "vitest";
import { SubscriptionStatus } from "#prisma";

const auth = vi.fn();
const findUnique = vi.fn();
const sessionsCreate = vi.fn();

vi.mock("@/lib/auth", () => ({
  auth: () => auth(),
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    user: {
      findUnique: (...args: unknown[]) => findUnique(...args),
    },
  },
}));

vi.mock("@/lib/billing/stripe", () => ({
  getStripe: () => ({
    checkout: { sessions: { create: sessionsCreate } },
  }),
}));

describe("POST /api/billing/checkout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.STRIPE_SECRET_KEY = "sk_test_placeholder_not_real";
    process.env.STRIPE_PRICE_MONTHLY = "price_test_monthly";
    process.env.AUTH_URL = "http://localhost:3000";
    delete process.env.STRIPE_LIVE_ENABLED;
    auth.mockResolvedValue({
      user: { id: "user_1", email: "a@example.com" },
    });
    findUnique.mockResolvedValue({
      id: "user_1",
      email: "a@example.com",
      stripeCustomerId: null,
    });
    sessionsCreate.mockResolvedValue({
      id: "cs_test_1",
      url: "https://checkout.stripe.com/test",
    });
  });

  it("creates a test-mode checkout session from env price IDs", async () => {
    const { POST } = await import("@/app/api/billing/checkout/route");
    const res = await POST(
      new Request("http://localhost/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: "monthly" }),
      }),
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.url).toBe("https://checkout.stripe.com/test");
    expect(sessionsCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "subscription",
        client_reference_id: "user_1",
        line_items: [{ price: "price_test_monthly", quantity: 1 }],
      }),
      expect.objectContaining({
        idempotencyKey: "checkout:user_1:monthly",
      }),
    );
  });

  it("requires a signed-in user", async () => {
    auth.mockResolvedValue(null);
    const { POST } = await import("@/app/api/billing/checkout/route");
    const res = await POST(
      new Request("http://localhost/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: "monthly" }),
      }),
    );
    expect(res.status).toBe(401);
    expect(sessionsCreate).not.toHaveBeenCalled();
  });

  it("fails closed when the plan price env is unset", async () => {
    delete process.env.STRIPE_PRICE_YEARLY;
    const { POST } = await import("@/app/api/billing/checkout/route");
    const res = await POST(
      new Request("http://localhost/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: "yearly" }),
      }),
    );
    expect(res.status).toBe(503);
    expect(sessionsCreate).not.toHaveBeenCalled();
  });

  it("refuses checkout when an active subscription already exists", async () => {
    findUnique.mockResolvedValue({
      id: "user_1",
      email: "a@example.com",
      stripeCustomerId: "cus_test_1",
      subscriptionStatus: SubscriptionStatus.ACTIVE,
      subscriptionEnd: new Date("2030-01-01T00:00:00.000Z"),
    });
    const { POST } = await import("@/app/api/billing/checkout/route");
    const res = await POST(
      new Request("http://localhost/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: "monthly" }),
      }),
    );
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.code).toBe("SUBSCRIPTION_ACTIVE");
    expect(body.error).toBe(
      "A subscription already exists. Manage it from billing.",
    );
    expect(sessionsCreate).not.toHaveBeenCalled();
  });

  it("never invokes Stripe when the secret key is missing", async () => {
    delete process.env.STRIPE_SECRET_KEY;
    const { POST } = await import("@/app/api/billing/checkout/route");
    const res = await POST(
      new Request("http://localhost/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: "monthly" }),
      }),
    );
    expect(res.status).toBe(503);
    expect(sessionsCreate).not.toHaveBeenCalled();
  });

  it("returns 409 with a fixed body on Stripe idempotency conflicts", async () => {
    sessionsCreate.mockRejectedValue({ type: "idempotency_error" });
    const { POST } = await import("@/app/api/billing/checkout/route");
    const res = await POST(
      new Request("http://localhost/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: "monthly" }),
      }),
    );
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.code).toBe("CHECKOUT_IN_PROGRESS");
    expect(body.error).toBe(
      "A checkout session is already in progress. Manage it from billing.",
    );
  });
});

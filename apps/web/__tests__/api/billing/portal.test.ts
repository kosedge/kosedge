import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.fn();
const findUnique = vi.fn();
const portalCreate = vi.fn();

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
    billingPortal: { sessions: { create: portalCreate } },
  }),
}));

describe("POST /api/billing/portal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.STRIPE_SECRET_KEY = "sk_test_placeholder_not_real";
    process.env.AUTH_URL = "http://localhost:3000";
    delete process.env.STRIPE_LIVE_ENABLED;
    auth.mockResolvedValue({
      user: { id: "user_1", email: "a@example.com" },
    });
    findUnique.mockResolvedValue({ stripeCustomerId: "cus_test_1" });
    portalCreate.mockResolvedValue({ url: "https://billing.stripe.com/test" });
  });

  it("returns a customer portal URL", async () => {
    const { POST } = await import("@/app/api/billing/portal/route");
    const res = await POST();
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.url).toBe("https://billing.stripe.com/test");
    expect(portalCreate).toHaveBeenCalledWith({
      customer: "cus_test_1",
      return_url: "http://localhost:3000/account/billing",
    });
  });

  it("fails closed without a Stripe customer", async () => {
    findUnique.mockResolvedValue({ stripeCustomerId: null });
    const { POST } = await import("@/app/api/billing/portal/route");
    const res = await POST();
    expect(res.status).toBe(400);
    expect(portalCreate).not.toHaveBeenCalled();
  });

  it("requires sign-in", async () => {
    auth.mockResolvedValue(null);
    const { POST } = await import("@/app/api/billing/portal/route");
    const res = await POST();
    expect(res.status).toBe(401);
  });
});

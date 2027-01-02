import { beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.fn();
const findUniqueMock = vi.fn();
const createSessionMock = vi.fn();
const getStripeClientMock = vi.fn();
const getConfiguredPlanMock = vi.fn();
const getBillingOriginMock = vi.fn();

vi.mock("@/lib/auth", () => ({
  auth: () => authMock(),
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    user: { findUnique: findUniqueMock },
  },
}));

vi.mock("@/lib/billing/stripe-client", () => ({
  getStripeClient: () => getStripeClientMock(),
}));

vi.mock("@/lib/billing/plans", () => ({
  getConfiguredPlan: (key: string) => getConfiguredPlanMock(key),
}));

vi.mock("@/lib/billing/origin", () => ({
  getBillingOrigin: () => getBillingOriginMock(),
}));

vi.mock("@/lib/logger", () => ({
  logError: vi.fn(),
  logger: { error: vi.fn(), warn: vi.fn() },
}));

const { POST } = await import("@/app/api/billing/checkout/route");

function post(body: unknown): Request {
  return new Request("http://localhost/api/billing/checkout", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/billing/checkout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getBillingOriginMock.mockReturnValue("http://127.0.0.1:3000");
    getStripeClientMock.mockReturnValue({
      checkout: { sessions: { create: createSessionMock } },
    });
    getConfiguredPlanMock.mockReturnValue({
      key: "monthly",
      stripePriceId: "price_test_monthly",
      configured: true,
    });
    authMock.mockResolvedValue({ user: { id: "user-1", email: "a@b.co" } });
    findUniqueMock.mockResolvedValue({
      id: "user-1",
      email: "a@b.co",
      stripeCustomerId: null,
    });
    createSessionMock.mockResolvedValue({
      url: "https://checkout.stripe.com/c/pay/cs_test_1",
    });
  });

  it("requires a session", async () => {
    authMock.mockResolvedValue(null);
    const res = await POST(post({ plan: "monthly" }));
    expect(res.status).toBe(401);
    expect(createSessionMock).not.toHaveBeenCalled();
  });

  it("rejects unknown plans", async () => {
    const res = await POST(post({ plan: "lifetime" }));
    expect(res.status).toBe(400);
    expect(createSessionMock).not.toHaveBeenCalled();
  });

  it("returns 503 when the price id env is unset", async () => {
    getConfiguredPlanMock.mockReturnValue(null);
    const res = await POST(post({ plan: "monthly" }));
    expect(res.status).toBe(503);
    expect(createSessionMock).not.toHaveBeenCalled();
  });

  it("creates a mocked Checkout Session and returns the url", async () => {
    const res = await POST(post({ plan: "monthly" }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.url).toContain("checkout.stripe.com");
    expect(createSessionMock).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "subscription",
        client_reference_id: "user-1",
        line_items: [{ price: "price_test_monthly", quantity: 1 }],
      }),
    );
  });
});

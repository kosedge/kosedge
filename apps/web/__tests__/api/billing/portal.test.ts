import { beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.fn();
const findUniqueMock = vi.fn();
const createPortalMock = vi.fn();
const getStripeClientMock = vi.fn();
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

vi.mock("@/lib/billing/origin", () => ({
  getBillingOrigin: () => getBillingOriginMock(),
}));

vi.mock("@/lib/logger", () => ({
  logError: vi.fn(),
  logger: { error: vi.fn(), warn: vi.fn() },
}));

const { POST } = await import("@/app/api/billing/portal/route");

describe("POST /api/billing/portal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getBillingOriginMock.mockReturnValue("http://127.0.0.1:3000");
    getStripeClientMock.mockReturnValue({
      billingPortal: { sessions: { create: createPortalMock } },
    });
    createPortalMock.mockResolvedValue({
      url: "https://billing.stripe.com/p/session/test",
    });
  });

  it("requires a session", async () => {
    authMock.mockResolvedValue(null);
    const res = await POST();
    expect(res.status).toBe(401);
    expect(createPortalMock).not.toHaveBeenCalled();
  });

  it("returns 409 when the user has no Stripe customer", async () => {
    authMock.mockResolvedValue({ user: { id: "user-1" } });
    findUniqueMock.mockResolvedValue({
      id: "user-1",
      stripeCustomerId: null,
    });
    const res = await POST();
    expect(res.status).toBe(409);
    expect(createPortalMock).not.toHaveBeenCalled();
  });

  it("creates a mocked Customer Portal session", async () => {
    authMock.mockResolvedValue({ user: { id: "user-1" } });
    findUniqueMock.mockResolvedValue({
      id: "user-1",
      stripeCustomerId: "cus_test_1",
    });
    const res = await POST();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.url).toContain("billing.stripe.com");
    expect(createPortalMock).toHaveBeenCalledWith({
      customer: "cus_test_1",
      return_url: "http://127.0.0.1:3000/account/billing",
    });
  });
});

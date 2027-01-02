import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { SubscriptionStatus } from "#prisma";

const auth = vi.fn();
const findUnique = vi.fn();
const sessionsCreate = vi.fn();

type PendingRow = {
  id: string;
  userId: string;
  plan: string;
  sessionId: string | null;
  idempotencyKey: string;
  expiresAt: Date;
};

const pendingRows: PendingRow[] = [];

vi.mock("@/lib/auth", () => ({
  auth: () => auth(),
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    user: {
      findUnique: (...args: unknown[]) => findUnique(...args),
    },
    stripePendingCheckout: {
      findUnique: async ({
        where,
      }: {
        where: { userId_plan?: { userId: string; plan: string }; id?: string };
      }) => {
        if (where.id) {
          return pendingRows.find((row) => row.id === where.id) ?? null;
        }
        if (where.userId_plan) {
          return (
            pendingRows.find(
              (row) =>
                row.userId === where.userId_plan!.userId &&
                row.plan === where.userId_plan!.plan,
            ) ?? null
          );
        }
        return null;
      },
      create: async ({
        data,
      }: {
        data: Omit<PendingRow, "id" | "sessionId"> & {
          id?: string;
          sessionId?: string | null;
        };
      }) => {
        const row: PendingRow = {
          id: data.id ?? `pend_${pendingRows.length + 1}`,
          userId: data.userId,
          plan: data.plan,
          sessionId: data.sessionId ?? null,
          idempotencyKey: data.idempotencyKey,
          expiresAt: data.expiresAt,
        };
        pendingRows.push(row);
        return row;
      },
      delete: async ({ where }: { where: { id: string } }) => {
        const idx = pendingRows.findIndex((row) => row.id === where.id);
        if (idx >= 0) pendingRows.splice(idx, 1);
        return {};
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<PendingRow>;
      }) => {
        const row = pendingRows.find((item) => item.id === where.id);
        if (!row) throw Object.assign(new Error("missing"), { code: "P2025" });
        Object.assign(row, data);
        return row;
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<PendingRow> & { stripeExpiresAt?: Date | null };
      }) => {
        const row = pendingRows.find((item) => item.id === where.id);
        if (!row) return { count: 0 };
        Object.assign(row, data);
        return { count: 1 };
      },
      deleteMany: async ({
        where,
      }: {
        where: { userId?: string; id?: string; expiresAt?: { lte?: Date } };
      }) => {
        let count = 0;
        for (let i = pendingRows.length - 1; i >= 0; i -= 1) {
          const row = pendingRows[i];
          if (where.userId && row.userId !== where.userId) continue;
          if (where.id && row.id !== where.id) continue;
          if (
            where.expiresAt?.lte &&
            row.expiresAt.getTime() > where.expiresAt.lte.getTime()
          ) {
            continue;
          }
          pendingRows.splice(i, 1);
          count += 1;
        }
        return { count };
      },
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
    pendingRows.length = 0;
    process.env.CHECKOUT_ENABLED = "true";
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
        idempotencyKey: expect.stringMatching(/^checkout:user_1:monthly:/),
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

  it("issues a new idempotency key after the pending checkout expires", async () => {
    const { POST } = await import("@/app/api/billing/checkout/route");
    const req = () =>
      new Request("http://localhost/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: "monthly" }),
      });
    expect((await POST(req())).status).toBe(200);
    const firstKey = sessionsCreate.mock.calls[0][1].idempotencyKey as string;
    pendingRows[0].expiresAt = new Date(Date.now() - 1_000);
    sessionsCreate.mockClear();
    expect((await POST(req())).status).toBe(200);
    const secondKey = sessionsCreate.mock.calls[0][1].idempotencyKey as string;
    expect(secondKey).not.toBe(firstKey);
    expect(secondKey).toMatch(/^checkout:user_1:monthly:/);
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
      "Checkout could not be started. Please try again later.",
    );
  });
});

afterAll(() => {
  delete process.env.CHECKOUT_ENABLED;
});

describe("POST /api/billing/checkout when paid checkout is off", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    pendingRows.length = 0;
    delete process.env.CHECKOUT_ENABLED;
    process.env.STRIPE_SECRET_KEY = "sk_test_placeholder_not_real";
    process.env.STRIPE_PRICE_MONTHLY = "price_test_monthly";
    process.env.AUTH_URL = "http://localhost:3000";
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

  const request = (body: string) =>
    new Request("http://localhost/api/billing/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    });

  it.each([undefined, "", "false", "0", "1", "yes", "on", "TRUE"])(
    "returns a fixed 403 without creating a checkout when CHECKOUT_ENABLED=%s",
    async (value) => {
      if (value !== undefined) process.env.CHECKOUT_ENABLED = value;
      const { POST } = await import("@/app/api/billing/checkout/route");
      for (const body of [JSON.stringify({ plan: "monthly" }), "not json"]) {
        const res = await POST(request(body));
        expect(res.status).toBe(403);
        expect(await res.json()).toEqual({
          error: "Paid checkout is not available.",
          code: "CHECKOUT_DISABLED",
        });
        expect(res.headers.get("Cache-Control")).toBe("no-store");
      }
      expect(sessionsCreate).not.toHaveBeenCalled();
      expect(findUnique).not.toHaveBeenCalled();
      expect(pendingRows).toHaveLength(0);
    },
  );

  it("returns the same 403 when Stripe is unconfigured and the visitor is signed out", async () => {
    delete process.env.STRIPE_SECRET_KEY;
    auth.mockResolvedValue(null);
    const { POST } = await import("@/app/api/billing/checkout/route");
    const res = await POST(request(JSON.stringify({ plan: "monthly" })));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({
      error: "Paid checkout is not available.",
      code: "CHECKOUT_DISABLED",
    });
    expect(sessionsCreate).not.toHaveBeenCalled();
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { SubscriptionStatus } from "#prisma";
import { logPayloadContainsEmail } from "@/lib/billing/log";

const getStaffAccessState = vi.fn();
const findMany = vi.fn();
const findPendingDisputes = vi.fn();
const loadOfflineStripeSubscriptions = vi.fn();

vi.mock("@/lib/auth/staff", () => ({
  getStaffAccessState,
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    user: {
      findMany: (...args: unknown[]) => findMany(...args),
    },
    stripePendingDispute: {
      findMany: (...args: unknown[]) => findPendingDisputes(...args),
    },
  },
}));

vi.mock("@/lib/billing/offline-stripe", () => ({
  loadOfflineStripeSubscriptions: (...args: unknown[]) =>
    loadOfflineStripeSubscriptions(...args),
}));

vi.mock("@/lib/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const { GET } =
  await import("@/app/api/internal/ops/billing-reconciliation/route");

describe("GET /api/internal/ops/billing-reconciliation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    findMany.mockResolvedValue([]);
    findPendingDisputes.mockResolvedValue([]);
    loadOfflineStripeSubscriptions.mockResolvedValue([]);
  });

  it("returns 401 for anonymous callers", async () => {
    getStaffAccessState.mockResolvedValue("unauthenticated");
    const res = await GET();
    expect(res.status).toBe(401);
    expect(findMany).not.toHaveBeenCalled();
    expect(loadOfflineStripeSubscriptions).not.toHaveBeenCalled();
  });

  it("returns 403 for free (non-staff) users", async () => {
    getStaffAccessState.mockResolvedValue("forbidden");
    const res = await GET();
    expect(res.status).toBe(403);
    expect(findMany).not.toHaveBeenCalled();
  });

  it("returns 403 for Pro non-staff", async () => {
    getStaffAccessState.mockResolvedValue("forbidden");
    const res = await GET();
    expect(res.status).toBe(403);
  });

  it("returns 200 for staff with a read-only offline report and no PII", async () => {
    getStaffAccessState.mockResolvedValue("authorized");
    findMany.mockResolvedValue([
      {
        id: "user_1",
        stripeCustomerId: "cus_test_1",
        stripeSubscriptionId: "sub_test_1",
        subscriptionStatus: SubscriptionStatus.ACTIVE,
        subscriptionEnd: new Date("2027-01-31T00:00:00.000Z"),
        cancelAtPeriodEnd: false,
        email: "must-not-select@example.com",
      },
    ]);
    loadOfflineStripeSubscriptions.mockResolvedValue([
      {
        id: "sub_test_1",
        customer: "cus_test_1",
        status: "active",
        currentPeriodEnd: new Date("2027-01-31T00:00:00.000Z"),
        cancelAtPeriodEnd: false,
      },
    ]);

    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("X-Robots-Tag")).toMatch(/noindex/);
    expect(res.headers.get("Cache-Control")).toMatch(/no-store/);
    const body = await res.json();
    expect(body.stripeSource).toBe("offline-mock");
    expect(body.readOnly).toBe(true);
    expect(body.counts.matched).toBe(1);
    expect(body.pendingUnresolvedDisputesOlderThanOneHour).toEqual([]);
    expect(JSON.stringify(body)).not.toContain("must-not-select@example.com");
    expect(logPayloadContainsEmail(body)).toBe(false);
    expect(findMany).toHaveBeenCalledWith({
      select: {
        id: true,
        stripeCustomerId: true,
        stripeSubscriptionId: true,
        subscriptionStatus: true,
        subscriptionEnd: true,
        cancelAtPeriodEnd: true,
      },
    });
  });

  it("lists pending unresolved disputes older than one hour", async () => {
    getStaffAccessState.mockResolvedValue("authorized");
    const stale = new Date(Date.now() - 2 * 60 * 60 * 1000);
    findPendingDisputes.mockResolvedValue([
      { disputeId: "dp_stale_recon", createdAt: stale },
    ]);
    const res = await GET();
    const body = await res.json();
    expect(body.pendingUnresolvedDisputesOlderThanOneHour).toEqual([
      {
        disputeId: "dp_stale_recon",
        createdAt: stale.toISOString(),
      },
    ]);
    expect(JSON.stringify(body)).not.toContain("must-not-select");
  });
});

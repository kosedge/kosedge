import { describe, expect, it } from "vitest";
import {
  classifySubscription,
  hasBillingLedger,
  loadSubscriptionActivity,
  notWiredSubscriptionAdapter,
  queryBillingCounts,
} from "@/lib/ops-dashboard/subscription";

describe("hasBillingLedger", () => {
  it("is false on this branch (PR #722 not merged)", () => {
    expect(hasBillingLedger({})).toBe(false);
    expect(hasBillingLedger({ user: {} })).toBe(false);
    expect(hasBillingLedger(null)).toBe(false);
  });

  it("is true when stripeWebhookEvent exists", () => {
    expect(
      hasBillingLedger({ stripeWebhookEvent: { count: async () => 0 } }),
    ).toBe(true);
  });
});

describe("classifySubscription", () => {
  it("is unknown + not wired when billing tables are absent", () => {
    const item = classifySubscription(notWiredSubscriptionAdapter());
    expect(item.state).toBe("unknown");
    expect(item.detail).toMatch(/not wired/i);
    expect(item.facts?.wired).toBe(false);
  });

  it("is unknown when the wired query fails", () => {
    const item = classifySubscription({
      wired: true,
      ok: false,
      reason: "billing query failed",
    });
    expect(item.state).toBe("unknown");
  });

  it("is ok with counts when the mock adapter returns data", () => {
    const item = classifySubscription({
      wired: true,
      ok: true,
      counts: {
        active: 3,
        cancelled: 1,
        expired: 0,
        trial: 2,
        webhookEvents: 9,
      },
    });
    expect(item.state).toBe("ok");
    expect(item.facts?.active).toBe(3);
    expect(item.facts?.webhookEvents).toBe(9);
  });
});

describe("queryBillingCounts mock adapter", () => {
  it("returns counts from a mock prisma-shaped client", async () => {
    const client = {
      user: {
        count: async ({ where }: { where: { subscriptionStatus: string } }) => {
          const map: Record<string, number> = {
            ACTIVE: 4,
            CANCELLED: 1,
            EXPIRED: 2,
            TRIAL: 0,
          };
          return map[where.subscriptionStatus] ?? 0;
        },
      },
      stripeWebhookEvent: { count: async () => 12 },
    };
    const result = await queryBillingCounts(client);
    expect(result).toEqual({
      wired: true,
      ok: true,
      counts: {
        active: 4,
        cancelled: 1,
        expired: 2,
        trial: 0,
        webhookEvents: 12,
      },
    });
  });

  it("fails closed when the mock throws", async () => {
    const result = await queryBillingCounts({
      user: {
        count: async () => {
          throw new Error("db");
        },
      },
    });
    expect(result).toEqual({
      wired: true,
      ok: false,
      reason: "billing query failed",
    });
  });
});

describe("loadSubscriptionActivity", () => {
  it("returns not wired when the ledger is missing", async () => {
    const result = await loadSubscriptionActivity({
      user: { count: async () => 1 },
    });
    expect(result).toEqual(notWiredSubscriptionAdapter());
  });
});

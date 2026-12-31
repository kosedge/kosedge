import type { OpsPanelItem } from "./types";

export type SubscriptionCounts = {
  active: number;
  cancelled: number;
  expired: number;
  trial: number;
  webhookEvents?: number;
};

export type SubscriptionAdapterResult =
  | { wired: false; reason: string }
  | { wired: true; ok: true; counts: SubscriptionCounts }
  | { wired: true; ok: false; reason: string };

/**
 * Billing ledger from PR #722 (StripeWebhookEvent). Until that PR is
 * merged, the dashboard stays "not wired" even though User.subscriptionStatus
 * already exists — those fields are not the billing tables.
 */
export function hasBillingLedger(client: unknown): boolean {
  if (!client || typeof client !== "object") return false;
  return "stripeWebhookEvent" in client;
}

export function classifySubscription(
  result: SubscriptionAdapterResult,
): OpsPanelItem {
  if (!result.wired) {
    return {
      id: "subscription",
      label: "Subscription activity",
      state: "unknown",
      detail: result.reason || "not wired",
      facts: { wired: false },
    };
  }
  if (!result.ok) {
    return {
      id: "subscription",
      label: "Subscription activity",
      state: "unknown",
      detail: result.reason || "billing query failed",
      facts: { wired: true },
    };
  }
  const { counts } = result;
  return {
    id: "subscription",
    label: "Subscription activity",
    state: "ok",
    detail: `${counts.active} active`,
    facts: {
      wired: true,
      active: counts.active,
      cancelled: counts.cancelled,
      expired: counts.expired,
      trial: counts.trial,
      webhookEvents: counts.webhookEvents ?? null,
    },
  };
}

export function notWiredSubscriptionAdapter(): SubscriptionAdapterResult {
  return {
    wired: false,
    reason: "not wired — billing tables require merged PR #722",
  };
}

type Countable = {
  count: (args?: unknown) => Promise<number>;
};

type BillingClient = {
  user: Countable;
  stripeWebhookEvent?: Countable;
};

/** Used in tests; production calls this only when the ledger model exists. */
export async function queryBillingCounts(
  client: BillingClient,
): Promise<SubscriptionAdapterResult> {
  try {
    const [active, cancelled, expired, trial, webhookEvents] =
      await Promise.all([
        client.user.count({ where: { subscriptionStatus: "ACTIVE" } }),
        client.user.count({ where: { subscriptionStatus: "CANCELLED" } }),
        client.user.count({ where: { subscriptionStatus: "EXPIRED" } }),
        client.user.count({ where: { subscriptionStatus: "TRIAL" } }),
        client.stripeWebhookEvent
          ? client.stripeWebhookEvent.count()
          : Promise.resolve(null),
      ]);
    return {
      wired: true,
      ok: true,
      counts: {
        active,
        cancelled,
        expired,
        trial,
        webhookEvents: webhookEvents ?? undefined,
      },
    };
  } catch {
    return { wired: true, ok: false, reason: "billing query failed" };
  }
}

export async function loadSubscriptionActivity(
  prisma: unknown,
): Promise<SubscriptionAdapterResult> {
  if (!hasBillingLedger(prisma)) {
    return notWiredSubscriptionAdapter();
  }
  return queryBillingCounts(prisma as BillingClient);
}

import { SubscriptionStatus } from "#prisma";

/**
 * Offline, read-only compare of mocked Stripe subscriptions vs stored
 * entitlements. Never calls Stripe. Never includes email/name/PII.
 */

export const STRIPE_LIVE_STATUSES = [
  "active",
  "trialing",
  "past_due",
  "unpaid",
  "incomplete",
] as const;

export type MockedStripeSubscription = {
  id: string;
  customer: string;
  status: string;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
};

export type StoredEntitlementRow = {
  userId: string;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  subscriptionStatus: SubscriptionStatus | null;
  subscriptionEnd: Date | null;
  cancelAtPeriodEnd: boolean;
};

export type ReconciliationKind = "missing" | "extra" | "expired";

export type ReconciliationFinding = {
  kind: ReconciliationKind;
  stripeSubscriptionId: string | null;
  stripeCustomerId: string | null;
  userId: string | null;
  detail: string;
};

export type ReconciliationReport = {
  generatedAt: string;
  stripeSource: "offline-mock";
  readOnly: true;
  stripeSubscriptionCount: number;
  storedEntitlementCount: number;
  counts: {
    missing: number;
    extra: number;
    expired: number;
    matched: number;
  };
  findings: ReconciliationFinding[];
};

export function stripeSubscriptionIsLive(status: string): boolean {
  return (STRIPE_LIVE_STATUSES as readonly string[]).includes(status);
}

export function storedEntitlementIsLive(
  row: StoredEntitlementRow,
  now: Date,
): boolean {
  const status = row.subscriptionStatus;
  if (status == null || status === SubscriptionStatus.EXPIRED) return false;
  if (status === SubscriptionStatus.PAST_DUE) return true;
  if (
    status === SubscriptionStatus.ACTIVE ||
    status === SubscriptionStatus.CANCELLED ||
    status === SubscriptionStatus.TRIAL
  ) {
    return Boolean(
      row.subscriptionEnd && row.subscriptionEnd.getTime() > now.getTime(),
    );
  }
  return false;
}

function storedPeriodEnded(row: StoredEntitlementRow, now: Date): boolean {
  const status = row.subscriptionStatus;
  if (
    status !== SubscriptionStatus.ACTIVE &&
    status !== SubscriptionStatus.CANCELLED &&
    status !== SubscriptionStatus.TRIAL &&
    status !== SubscriptionStatus.PAST_DUE
  ) {
    return false;
  }
  return Boolean(
    row.subscriptionEnd && row.subscriptionEnd.getTime() <= now.getTime(),
  );
}

function finding(
  kind: ReconciliationKind,
  row: Partial<
    Pick<
      ReconciliationFinding,
      "stripeSubscriptionId" | "stripeCustomerId" | "userId"
    >
  >,
  detail: string,
): ReconciliationFinding {
  return {
    kind,
    stripeSubscriptionId: row.stripeSubscriptionId ?? null,
    stripeCustomerId: row.stripeCustomerId ?? null,
    userId: row.userId ?? null,
    detail,
  };
}

/**
 * Compare mocked Stripe subscriptions with stored entitlements.
 * Classification:
 * - missing: Stripe has a live sub, stored row is absent or not live
 * - extra: stored row is live, Stripe has no matching live sub
 * - expired: stored status still looks paid but current_period_end is past
 * Matched pairs are counted and omitted from findings.
 */
export function reconcileEntitlements(
  stored: StoredEntitlementRow[],
  stripeSubs: MockedStripeSubscription[],
  options: { now?: Date; generatedAt?: string } = {},
): ReconciliationReport {
  const now = options.now ?? new Date();
  const findings: ReconciliationFinding[] = [];
  let matched = 0;

  const billedStored = stored.filter(
    (row) => row.stripeCustomerId || row.stripeSubscriptionId,
  );

  const bySubId = new Map<string, StoredEntitlementRow>();
  const byCustomer = new Map<string, StoredEntitlementRow>();
  for (const row of billedStored) {
    if (row.stripeSubscriptionId) bySubId.set(row.stripeSubscriptionId, row);
    if (row.stripeCustomerId) byCustomer.set(row.stripeCustomerId, row);
  }

  const matchedUserIds = new Set<string>();
  const extraUserIds = new Set<string>();

  for (const row of billedStored) {
    if (storedPeriodEnded(row, now)) {
      findings.push(
        finding(
          "expired",
          {
            userId: row.userId,
            stripeCustomerId: row.stripeCustomerId,
            stripeSubscriptionId: row.stripeSubscriptionId,
          },
          "stored entitlement period has ended",
        ),
      );
      extraUserIds.add(row.userId);
    }
  }

  for (const sub of stripeSubs) {
    const row = bySubId.get(sub.id) ?? byCustomer.get(sub.customer) ?? null;
    if (stripeSubscriptionIsLive(sub.status)) {
      if (row && storedEntitlementIsLive(row, now)) {
        matched += 1;
        matchedUserIds.add(row.userId);
      } else {
        findings.push(
          finding(
            "missing",
            {
              userId: row?.userId ?? null,
              stripeCustomerId: sub.customer,
              stripeSubscriptionId: sub.id,
            },
            row
              ? "Stripe live subscription is not reflected as a live stored entitlement"
              : "Stripe live subscription has no stored entitlement",
          ),
        );
      }
    } else if (row && storedEntitlementIsLive(row, now)) {
      if (!extraUserIds.has(row.userId)) {
        findings.push(
          finding(
            "extra",
            {
              userId: row.userId,
              stripeCustomerId: row.stripeCustomerId,
              stripeSubscriptionId: row.stripeSubscriptionId,
            },
            "stored entitlement is live; Stripe subscription is not",
          ),
        );
        extraUserIds.add(row.userId);
      }
    }
  }

  for (const row of billedStored) {
    if (matchedUserIds.has(row.userId) || extraUserIds.has(row.userId)) {
      continue;
    }
    if (!storedEntitlementIsLive(row, now)) continue;
    const stripeMatch = row.stripeSubscriptionId
      ? stripeSubs.find((s) => s.id === row.stripeSubscriptionId)
      : stripeSubs.find((s) => s.customer === row.stripeCustomerId);
    if (stripeMatch && stripeSubscriptionIsLive(stripeMatch.status)) continue;
    findings.push(
      finding(
        "extra",
        {
          userId: row.userId,
          stripeCustomerId: row.stripeCustomerId,
          stripeSubscriptionId: row.stripeSubscriptionId,
        },
        "stored entitlement is live; no matching Stripe subscription",
      ),
    );
  }

  const counts = {
    missing: findings.filter((f) => f.kind === "missing").length,
    extra: findings.filter((f) => f.kind === "extra").length,
    expired: findings.filter((f) => f.kind === "expired").length,
    matched,
  };

  return {
    generatedAt: options.generatedAt ?? now.toISOString(),
    stripeSource: "offline-mock",
    readOnly: true,
    stripeSubscriptionCount: stripeSubs.length,
    storedEntitlementCount: billedStored.length,
    counts,
    findings,
  };
}

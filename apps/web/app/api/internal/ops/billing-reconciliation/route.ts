import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getStaffAccessState } from "@/lib/auth/staff";
import { INTERNAL_OPS_HEADERS } from "@/lib/ops-dashboard/headers";
import { sanitizeOpsPayload } from "@/lib/ops-dashboard/sanitize";
import { loadOfflineStripeSubscriptions } from "@/lib/billing/offline-stripe";
import { reconcileEntitlements } from "@/lib/billing/reconciliation";
import { pendingDisputesOlderThanOneHour } from "@/lib/billing/payment-mapping";
import { logger } from "@/lib/logger";
import { billingLogContext } from "@/lib/billing/log";

export const dynamic = "force-dynamic";

function json(body: unknown, status: number) {
  return NextResponse.json(body, { status, headers: INTERNAL_OPS_HEADERS });
}

/**
 * Staff-only, read-only reconciliation of mocked Stripe subscriptions vs
 * stored entitlements. Never calls Stripe. The Stripe snapshot is test-filled
 * only. Payload has internal ids only.
 */
export async function GET() {
  const access = await getStaffAccessState();
  if (access === "unauthenticated") {
    return json({ error: "Unauthorized" }, 401);
  }
  if (access !== "authorized") {
    return json({ error: "Forbidden" }, 403);
  }

  const [stored, stripeSubs, pendingDisputes] = await Promise.all([
    prisma.user.findMany({
      select: {
        id: true,
        stripeCustomerId: true,
        stripeSubscriptionId: true,
        subscriptionStatus: true,
        subscriptionEnd: true,
        cancelAtPeriodEnd: true,
      },
    }),
    loadOfflineStripeSubscriptions(),
    prisma.stripePendingDispute.findMany({
      select: { disputeId: true, createdAt: true },
    }),
  ]);

  const entitlements = reconcileEntitlements(
    stored.map((row) => ({
      userId: row.id,
      stripeCustomerId: row.stripeCustomerId,
      stripeSubscriptionId: row.stripeSubscriptionId,
      subscriptionStatus: row.subscriptionStatus,
      subscriptionEnd: row.subscriptionEnd,
      cancelAtPeriodEnd: row.cancelAtPeriodEnd,
    })),
    stripeSubs,
  );
  const report = {
    ...entitlements,
    pendingUnresolvedDisputesOlderThanOneHour:
      pendingDisputesOlderThanOneHour(pendingDisputes),
  };

  logger.info(
    billingLogContext({
      type: "billing.reconciliation",
      result: "ok",
    }),
    "billing reconciliation report generated",
  );

  return json(sanitizeOpsPayload(report), 200);
}

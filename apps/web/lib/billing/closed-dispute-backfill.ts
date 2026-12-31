/**
 * FILE ONLY helpers for the pre-launch closed-dispute backfill.
 * Not imported from request handlers. No Stripe HTTP. No live calls.
 *
 * Historical disputes that closed before `060_billing_closed_dispute.sql`
 * must be upserted into StripeClosedDispute so a redelivered
 * `dispute.created` cannot reopen them.
 */

export const CLOSED_DISPUTE_BACKFILL_STATUSES = [
  "won",
  "lost",
  "closed",
  "warning_closed",
] as const;

export type ClosedDisputeBackfillStatus =
  (typeof CLOSED_DISPUTE_BACKFILL_STATUSES)[number];

export type ClosedDisputeBackfillRow = {
  disputeId: string;
  status: string;
  eventCreated: number;
};

export function isClosedDisputeBackfillStatus(
  status: string,
): status is ClosedDisputeBackfillStatus {
  return (CLOSED_DISPUTE_BACKFILL_STATUSES as readonly string[]).includes(
    status,
  );
}

export function closedDisputeBackfillRow(dispute: {
  id?: string | null;
  status?: string | null;
  created?: number | null;
}): ClosedDisputeBackfillRow | null {
  const disputeId = typeof dispute.id === "string" ? dispute.id.trim() : "";
  const status =
    typeof dispute.status === "string" ? dispute.status.trim() : "";
  const eventCreated = dispute.created;
  if (!disputeId || !isClosedDisputeBackfillStatus(status)) return null;
  if (
    typeof eventCreated !== "number" ||
    !Number.isFinite(eventCreated) ||
    eventCreated <= 0
  ) {
    return null;
  }
  return { disputeId, status, eventCreated };
}

export function assertTestModeClosedDisputeBackfill(opts: {
  liveEnabled: boolean;
  secretKey: string;
}): void {
  if (opts.liveEnabled) {
    throw new Error("closed-dispute backfill refuses STRIPE_LIVE_ENABLED=true");
  }
  if (!opts.secretKey.startsWith("sk_test_")) {
    throw new Error("closed-dispute backfill requires a sk_test_ secret key");
  }
}

export async function runClosedDisputeBackfill(opts: {
  apply: boolean;
  listDisputes: () => Promise<
    Array<{
      id?: string | null;
      status?: string | null;
      created?: number | null;
    }>
  >;
  upsert: (row: ClosedDisputeBackfillRow) => Promise<void>;
}): Promise<{ considered: number; upserted: number; skipped: number }> {
  const disputes = await opts.listDisputes();
  let considered = 0;
  let upserted = 0;
  let skipped = 0;
  for (const dispute of disputes) {
    considered += 1;
    const row = closedDisputeBackfillRow(dispute);
    if (!row) {
      skipped += 1;
      continue;
    }
    if (opts.apply) {
      await opts.upsert(row);
    }
    upserted += 1;
  }
  return { considered, upserted, skipped };
}

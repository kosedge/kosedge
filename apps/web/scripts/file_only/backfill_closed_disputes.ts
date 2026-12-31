/**
 * FILE ONLY. Manual pre-launch. Do not import from the app. Do not run in CI.
 *
 * Lists Stripe disputes with status won/lost/closed (and warning_closed) in
 * test mode and upserts StripeClosedDispute rows. Apply 060 first.
 *
 * Default is dry-run (no writes). Pass --apply to upsert.
 *
 *   pnpm --filter @kosedge/web exec tsx scripts/file_only/backfill_closed_disputes.ts
 *   pnpm --filter @kosedge/web exec tsx scripts/file_only/backfill_closed_disputes.ts --apply
 *
 * Test-mode-safe: refuses live keys and STRIPE_LIVE_ENABLED=true. Never a
 * live Stripe call from this default path.
 */
import {
  getStripeSecretKey,
  isStripeLiveEnabled,
} from "../../lib/billing/config";
import {
  assertTestModeClosedDisputeBackfill,
  runClosedDisputeBackfill,
} from "../../lib/billing/closed-dispute-backfill";
import { recordClosedDispute } from "../../lib/billing/payment-mapping";
import { getStripe } from "../../lib/billing/stripe";

function wantsApply(argv: string[]): boolean {
  return argv.includes("--apply");
}

async function listTestModeDisputes(): Promise<
  Array<{
    id?: string | null;
    status?: string | null;
    created?: number | null;
  }>
> {
  const stripe = getStripe();
  const rows: Array<{
    id?: string | null;
    status?: string | null;
    created?: number | null;
  }> = [];
  let startingAfter: string | undefined;
  for (;;) {
    const page = await stripe.disputes.list({
      limit: 100,
      ...(startingAfter ? { starting_after: startingAfter } : {}),
    });
    for (const dispute of page.data) {
      rows.push({
        id: dispute.id,
        status: dispute.status,
        created: dispute.created,
      });
    }
    if (!page.has_more || page.data.length === 0) break;
    const last = page.data[page.data.length - 1];
    if (!last?.id) break;
    startingAfter = last.id;
    if (rows.length >= 10_000) break;
  }
  return rows;
}

async function main(): Promise<void> {
  assertTestModeClosedDisputeBackfill({
    liveEnabled: isStripeLiveEnabled(),
    secretKey: getStripeSecretKey(),
  });
  const apply = wantsApply(process.argv.slice(2));
  const result = await runClosedDisputeBackfill({
    apply,
    listDisputes: listTestModeDisputes,
    upsert: (row) => recordClosedDispute(row),
  });
  process.stdout.write(
    `${apply ? "applied" : "dry-run"} considered=${result.considered} closed=${result.upserted} skipped=${result.skipped}\n`,
  );
}

const invoked = (process.argv[1] ?? "")
  .replace(/\\/g, "/")
  .includes("backfill_closed_disputes");
if (invoked) {
  main().catch((err: unknown) => {
    const message = err instanceof Error ? err.message : "backfill failed";
    process.stderr.write(`${message}\n`);
    process.exitCode = 1;
  });
}

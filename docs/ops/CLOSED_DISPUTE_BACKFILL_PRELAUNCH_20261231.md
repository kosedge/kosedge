# Closed-dispute backfill (pre-launch, before 060 is live)

**Status:** FILE ONLY. Manual pre-launch. **Do not run in CI.** **Do not call live Stripe.**  
**Date:** 2026-12-31  
**Packet:** billing recovery P14 delta-5. Draft PR only. No merge to `deploy-vercel` or `main`. No Railway.

`060_billing_closed_dispute.sql` adds `StripeClosedDispute`. Webhook `dispute.closed` records rows going forward. Disputes that already ended (`won` / `lost` / `closed`) **before** 060 was applied are missing from that ledger, so a redelivered `dispute.created` could reopen them.

This backfill reads Stripe disputes in **test mode** and upserts closed-dispute rows (id + status + `eventCreated`). It does not grant, revoke, or change customer-facing copy.

## Guards

- Default is **dry-run** (counts only; no database writes).
- `--apply` upserts via the existing `recordClosedDispute` helper.
- Refuses `STRIPE_LIVE_ENABLED=true`.
- Refuses any secret that is not `sk_test_…`.
- Not imported from request handlers. Not referenced from GitHub Actions.

## Order

1. Apply `apps/web/prisma/file_only_migrations/060_billing_closed_dispute.sql` on the target database (still file-only until an owner applies it).
2. Dry-run the script against Stripe **test mode**.
3. Re-run with `--apply` once the dry-run count looks right.
4. After go-live, `dispute.closed` keeps the ledger current; do not schedule this script.

## How to run (manual)

From the repo root, with test-mode `STRIPE_SECRET_KEY` and `DATABASE_URL` in the environment:

```bash
pnpm --filter @kosedge/web exec tsx apps/web/scripts/file_only/backfill_closed_disputes.ts
pnpm --filter @kosedge/web exec tsx apps/web/scripts/file_only/backfill_closed_disputes.ts --apply
```

Statuses upserted: `won`, `lost`, `closed`, `warning_closed`. Open statuses (`needs_response`, `under_review`, …) are skipped.

## What it does not do

- No live-mode Stripe HTTP.
- No CI job.
- No webhook endpoint changes.
- No customer-facing strings.
- No entitlement grant or watermark write.

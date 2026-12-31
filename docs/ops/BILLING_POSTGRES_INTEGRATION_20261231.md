# Billing Postgres integration (057–060) — 2026-12-31

**Status:** DRAFT. File-only migrations stay file-only. This document is for a
disposable local or CI Postgres. **Do not apply 057–060 to production or
Railway.** **Do not call live Stripe.**

**PR:** draft against `cursor/rc-integration-20261231`. No merge to
`deploy-vercel` or `main`.

## What this proves

P14 noted that PR Checks skipped the SQL/Postgres step for billing recovery
because that step is gated on `infra/db` / model-service paths, not
`apps/web/prisma/file_only_migrations/`. Default web Vitest uses an in-memory
harness. This integration:

1. Applies the **web base schema** (Prisma SQL migrations plus a User/Account
   bootstrap — Prisma `20260129194513_init` does not create `"User"`), a stub
   `nfl_market_projections` table (warehouse `games(id)` FK omitted), then
   file-only **057 → 058 → 059 → 060** in that order.
2. Inserts a **legacy EXPIRED user** after 058 and before 059. 059 must set
   `refundRevokedAt`. A legacy ACTIVE user must stay `refundRevokedAt IS NULL`.
3. Diffs billing tables against `apps/web/prisma/schema.prisma`.
4. Runs **real concurrent transactions** (duplicate event id, out-of-order
   watermark, refund → paid checkout B → stale sub-A write, dispute revoke).
   Only a paid, valid subscription may grant access.

## How to run (local, synthetic)

Postgres must be loopback. Example DSN (password is local-only; do not commit
real secrets):

```bash
export DATABASE_URL='postgresql://billingpg:billingpg@127.0.0.1:5432/billing_pg'
export BILLING_PG_INTEGRATION=1
bash scripts/ci/billing-postgres-integration.sh
```

The script creates a `billing_pg_<hex>` database, applies schema, runs
`pnpm --filter @kosedge/web run test:billing-pg`, then drops that database.

CI uses the existing `postgres:16` service (`migtest` / `migtest`) when billing
Postgres paths change. The historical **SQL migration integrity** step still
runs only for `infra/db` / model-service — that skip is unchanged and must not
be reported as a pass for 057–060.

## Apply order

| Step                  | Source                                               | Role                                                         |
| --------------------- | ---------------------------------------------------- | ------------------------------------------------------------ |
| Base sports           | `prisma/migrations/20260129194513_init`              | Prisma sports tables                                         |
| Base User             | `file_only_migrations/integration_base_web_user.sql` | `"User"` / Account / Session so later ALTER/FK succeed       |
| Stripe billing        | `prisma/migrations/20261231120000_stripe_billing`    | customer/sub ids, `lastStripeEventCreated`, webhook ledger   |
| Lifecycle / retention | `20261231180000_*`, `20261231190000_*`               | account tokens, retention tables                             |
| NFL stub              | `integration_base_nfl_market_projections_stub.sql`   | 057 target without warehouse `games`                         |
| 057                   | `057_nfl_model_kei_fair_columns.sql`                 | model/kei fair columns + append-only ledger                  |
| 058                   | `058_billing_webhook_watermark.sql`                  | `lastStripeEventId`, dispute id/created, ledger status/claim |
| Legacy fixture        | INSERT EXPIRED + ACTIVE users                        | 059 backfill subject                                         |
| 059                   | `059_billing_payment_mapping.sql`                    | maps, pending checkout, `refundRevokedAt` + EXPIRED backfill |
| 060                   | `060_billing_closed_dispute.sql`                     | closed-dispute ledger + pending closed flag                  |

057–060 remain **not** Prisma migrate revisions.

## Rollback (operator, not automated)

These statements are the reverse of additive file-only SQL. They destroy
billing-recovery columns/tables. They do **not** restore which EXPIRED users
were refund-revoked vs merely expired. Take a dump first.

**060**

```sql
DROP TABLE IF EXISTS "StripeClosedDispute";
ALTER TABLE "StripePendingDispute" DROP COLUMN IF EXISTS "status";
ALTER TABLE "StripePendingDispute" DROP COLUMN IF EXISTS "closed";
```

**059** — cannot un-backfill `refundRevokedAt` into “unknown”. Dropping the
column loses the sticky-revoke predicate.

```sql
ALTER TABLE "StripePendingCheckout" DROP CONSTRAINT IF EXISTS "StripePendingCheckout_userId_fkey";
DROP TABLE IF EXISTS "StripePendingCheckout";
DROP TABLE IF EXISTS "StripePendingDispute";
DROP TABLE IF EXISTS "StripeChargeMap";
DROP TABLE IF EXISTS "StripePaymentIntentMap";
ALTER TABLE "StripeInvoiceMap" DROP CONSTRAINT IF EXISTS "StripeInvoiceMap_userId_fkey";
DROP TABLE IF EXISTS "StripeInvoiceMap";
ALTER TABLE "User" DROP COLUMN IF EXISTS "refundRevokedAt";
```

**058**

```sql
DROP INDEX IF EXISTS "StripeWebhookEvent_status_idx";
ALTER TABLE "StripeWebhookEvent" DROP COLUMN IF EXISTS "claimedAt";
ALTER TABLE "StripeWebhookEvent" DROP COLUMN IF EXISTS "claimToken";
ALTER TABLE "StripeWebhookEvent" DROP COLUMN IF EXISTS "status";
DROP TYPE IF EXISTS "StripeWebhookEventStatus";
ALTER TABLE "User" DROP COLUMN IF EXISTS "billingDisputeEventCreated";
ALTER TABLE "User" DROP COLUMN IF EXISTS "billingDisputeId";
ALTER TABLE "User" DROP COLUMN IF EXISTS "lastStripeEventId";
```

**057** — warehouse. Dropping fair columns loses stored model/kei pairs.
The ledger is append-only; drop the trigger before the table.

```sql
DROP TRIGGER IF EXISTS trg_nfl_fair_adjustment_ledger_append_only ON nfl_fair_adjustment_ledger;
DROP FUNCTION IF EXISTS nfl_fair_adjustment_ledger_append_only();
DROP TABLE IF EXISTS nfl_fair_adjustment_ledger;
ALTER TABLE nfl_market_projections
  DROP COLUMN IF EXISTS model_fair_spread_home,
  DROP COLUMN IF EXISTS model_fair_total,
  DROP COLUMN IF EXISTS model_fair_home_ml,
  DROP COLUMN IF EXISTS model_fair_away_ml,
  DROP COLUMN IF EXISTS model_fair_home_win_prob,
  DROP COLUMN IF EXISTS model_fair_away_win_prob,
  DROP COLUMN IF EXISTS kei_fair_spread_home,
  DROP COLUMN IF EXISTS kei_fair_total,
  DROP COLUMN IF EXISTS kei_fair_home_ml,
  DROP COLUMN IF EXISTS kei_fair_away_ml,
  DROP COLUMN IF EXISTS kei_fair_home_win_prob,
  DROP COLUMN IF EXISTS kei_fair_away_win_prob;
```

Integration stubs (`integration_base_*`) are not production objects.

## Defects found on real Postgres (fixed here)

1. **First grant on a never-subscribed user.** `grantingWhere` required
   `subscriptionStatus <> EXPIRED`. In SQL that predicate is UNKNOWN when
   status is NULL, so `updateMany` matched 0 rows and the user stayed
   unsubscribed. The in-memory harness treated `null !== EXPIRED` as true.
   Non-clearing grants now also allow `subscriptionStatus IS NULL`. An
   EXPIRED user still cannot be reactivated by a sub that is not the stored
   sub.
2. **058–060 used `TIMESTAMPTZ`.** Prisma DateTime without `@db.Timestamptz`
   is `TIMESTAMP(3)`. File-only SQL now uses `TIMESTAMP(3)` so the applied
   schema matches `schema.prisma`.

## Guards

- Refuses `STRIPE_LIVE_ENABLED=true`.
- Refuses DATABASE_URL hosts that look like Railway / Neon / Supabase / AWS /
  Render / production.
- Allows `localhost`, `127.0.0.1`, `::1`, and CI `postgres`.
- No live Stripe HTTP. No customer-facing string changes.
- Default `pnpm test` **excludes** `*.pg.test.ts` so existing CI is unchanged
  when this job is skipped.

## NFL / CFB flags

Unchanged: `NFL_EDGE_BOARD_PUBLIC_ENABLED` and `CFB_EDGE_BOARD_PUBLIC_ENABLED`
stay false. This work does not touch public boards.

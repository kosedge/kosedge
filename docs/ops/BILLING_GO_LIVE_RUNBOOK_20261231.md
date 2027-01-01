# Billing go-live runbook — 2026-12-31

**Operator:** Ryan Kos.  
**Status:** DRAFT runbook. File-only SQL is still file-only until Ryan applies it.  
**Code SoT:** RC `cursor/rc-integration-20261231` including #755 (billing recovery) and #758 (Postgres integration).  
**Do not** merge this runbook PR to `deploy-vercel` or `main` as a substitute for Ryan’s go-live approval.

Never paste secret values into chat, tickets, or this file. Use **env var NAMES** only (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `DATABASE_URL`, …).

Steps marked **RYAN APPROVAL REQUIRED** must not run until Ryan says yes for that step.

---

## 1. Preconditions — **RYAN APPROVAL REQUIRED** (all of them)

Do not apply SQL, flip live, or ship to `deploy-vercel` until Ryan has explicitly approved each item:

| #   | Decision                     | What Ryan is approving                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Current code default                                                                                                                                                                       |
| --- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1a  | **Live Stripe** (D5)         | Turn on live mode at all                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Locked. `STRIPE_LIVE_ENABLED` must be the exact string `true` (trimmed, case-insensitive) or live keys are refused (`LIVE_KEY_LOCKED`). Live webhook events return `400 LIVE_MODE_LOCKED`. |
| 1b  | **Prices / SKUs** (D1)       | Real Stripe Price IDs in `STRIPE_PRICE_WEEKLY`, `STRIPE_PRICE_MONTHLY`, `STRIPE_PRICE_YEARLY`. Display labels (`KOS_PRO_DISPLAY_PRICE_*`) are UI only and are **not** entitlement.                                                                                                                                                                                                                                                                                                                                              | D1 still OWNER / open. No prices were invented in recovery.                                                                                                                                |
| 1c  | **D2 grace**                 | Keep 3-day failed-payment grace, or set `STRIPE_GRACE_PERIOD_DAYS` (`0` = fail-closed immediately, max 30). Invalid values fall back to **3**.                                                                                                                                                                                                                                                                                                                                                                                  | CoS A on #722: default **3**. Grace date is **not** customer-facing copy.                                                                                                                  |
| 1d  | **D3 dispute**               | Immediate revoke for a paid USER on `charge.dispute.created` (sticky `billingDisputeOpen`).                                                                                                                                                                                                                                                                                                                                                                                                                                     | Keep immediate revoke.                                                                                                                                                                     |
| 1e  | **D4 refund**                | Full refund of the **current** subscription → expire now (`refundRevokedAt` set). Partial / disputed charge → entitlement unchanged.                                                                                                                                                                                                                                                                                                                                                                                            | Keep that split.                                                                                                                                                                           |
| 1f  | **Won-dispute-then-renewal** | After `charge.dispute.closed` with status `won`, code **clears** `billingDisputeOpen` and **does not grant**. A won dispute alone never restores access. For a refund-revoked user, an `active` event on a newer, different subscription clears the marker (`sub.created`/`updated`), and a checkout clears it only when paid AND its subscription is `active`; trials never clear it; it's blocked while a dispute is open. For an EXPIRED user with no refund marker, a same-sub event (`active` or `trial`) restores access. | Implemented in #755 / #758 / this tightening. **Not** an owner decision in D1–D5. Ryan must accept or reject this before live.                                                             |
| 1g  | **Merge / deploy**           | Which commit ships to production Vercel project `kosedge` (branch **`deploy-vercel`** only). Railway model-service stays C10 HOLD (`workflow_dispatch` + `CLEAR`).                                                                                                                                                                                                                                                                                                                                                              | Billing lives on **www** (Vercel `apps/web`). Do not set Vercel Production Branch to `restore-working-ui`.                                                                                 |

Also confirm before any later step:

- Coming Soon stays ON. `NFL_EDGE_BOARD_PUBLIC_ENABLED` and `CFB_EDGE_BOARD_PUBLIC_ENABLED` stay **false**.
- Webhook handler API pin is `2026-12-16.endive` (`STRIPE_API_VERSION` in `apps/web/lib/billing/stripe.ts`).
- Production URL for the webhook is `https://www.kosedge.com/api/webhooks/stripe` (`POST`, `maxDuration=60`).

Stop here if any of 1a–1g is not approved.

---

## 2. Take a DB dump first, and verify it — **RYAN APPROVAL REQUIRED** (dump of the live/account DB)

Work as a role that can read the account database. Use `"$DATABASE_URL"` from the environment; do not print it.

```bash
set -euo pipefail
# Session TZ must be UTC for dump + later SQL (see step 9 TZ caveat).
export PGOPTIONS="-c TimeZone=UTC"

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
DUMP="billing-pre-058-${STAMP}.dump"

pg_dump --no-owner --no-acl --format=custom --file="$DUMP" "$DATABASE_URL"
pg_restore --list "$DUMP" | tee "billing-pre-058-${STAMP}.toc"
```

**Verify the dump before touching schema:**

```bash
test -s "$DUMP"
pg_restore --list "$DUMP" | grep -E '"User"|"StripeWebhookEvent"'
# Optional restore check into a disposable empty DB you create (never the live name):
# createdb billing_dump_verify && pg_restore --no-owner --dbname=billing_dump_verify "$DUMP"
```

Keep the dump off the app repo. Do not commit it. If the list/restore check fails, **stop**.

---

## 3. Confirm no environment ever applied the TIMESTAMPTZ versions of 058–060

Early drafts of 058–060 used `TIMESTAMPTZ`. #758 rewrote them to Prisma `TIMESTAMP(3)` (`timestamp without time zone`). `ADD COLUMN IF NOT EXISTS` **will not** convert an existing `timestamptz` column.

Run this **READ-ONLY** query on **each** environment that might have seen those files (local, preview, Railway, production). `"$DATABASE_URL"` only. It does not write.

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "SET TIME ZONE 'UTC';" -c "
SELECT table_name, column_name, udt_name
FROM information_schema.columns
WHERE table_schema = 'public'
  AND (
    (table_name = 'User' AND column_name IN ('refundRevokedAt','lastStripeEventId','billingDisputeId','billingDisputeEventCreated'))
    OR (table_name = 'StripeWebhookEvent' AND column_name IN ('status','claimToken','claimedAt'))
    OR (table_name IN (
      'StripeInvoiceMap','StripePaymentIntentMap','StripeChargeMap',
      'StripePendingDispute','StripeClosedDispute','StripePendingCheckout'
    ))
  )
ORDER BY table_name, column_name;
"
```

**Pass:** either the billing-recovery columns/tables are **absent** (clean apply of current files), or they exist with `udt_name = timestamp` (or enums / `text` / `int4` / `bool` as in Prisma) — **never** `timestamptz`.

**Fail:** any `udt_name = timestamptz`. **Stop.** Do not apply 058–060 on top. That needs a reviewed conversion (not in this runbook).

---

## 4. Apply 058 → 059 → 060 in order — **RYAN APPROVAL REQUIRED** (apply on that environment)

### 4a. Required Prisma base (check before 058)

058 alters `User` and `StripeWebhookEvent`, which come from the Prisma migrations, not from 058–060. Before applying 058, confirm the target account DB already has the Prisma base through `20261231120000_stripe_billing` (tables `User` and `StripeWebhookEvent` exist):

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "
SELECT to_regclass('public.\"User\"') AS user_table,
       to_regclass('public.\"StripeWebhookEvent\"') AS webhook_event_table;
SELECT migration_name, finished_at FROM \"_prisma_migrations\" ORDER BY started_at;
"
```

**Pass:** both tables exist, and `20261231120000_stripe_billing` is listed as finished. Otherwise **stop**; do not apply 058–060 on an incomplete base.

**Fresh or disaster-recovery database (empty DB), baseline sequence:**

```bash
# From apps/web, with DATABASE_URL pointing at the NEW empty DB (never the live name).
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/20260129194513_init/migration.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/file_only_migrations/integration_base_web_user.sql
pnpm exec prisma migrate resolve --applied 20260129194513_init
pnpm exec prisma migrate deploy
```

Why: `prisma migrate deploy` on an empty DB fails at `20261231120000_stripe_billing` (P3018 / SQLSTATE 42704, `type "SubscriptionStatus" does not exist`), because `20260129194513_init` creates the sports tables but not `User`/`Account`/`Session`/`VerificationToken`. Those come from `integration_base_web_user.sql`, which is not a Prisma migration. Applying that file without baselining makes `prisma migrate deploy` fail with P3005 (non-empty schema without migration history). Then re-run the check above, and only then apply **058 → 059 → 060, in that order**.

### 4b. Warnings

- **Apply 058, 059 and 060 BEFORE #747's code serves webhooks.** If #747's code goes live first, `POST /api/webhooks/stripe` returns `500 HANDLER_FAILED` for Stripe events, and paying customers do not get Pro (observed in the Dec 31 rehearsal, pre-058 probe).
- **Never glob `05*.sql`.** A mirror copy of 057, `apps/web/prisma/file_only_migrations/057_nfl_model_kei_fair_columns.sql`, sits beside 058–060. 057 belongs to the NFL warehouse and must not be applied to the account DB. Name each billing file explicitly.
- **059 marks every legacy `EXPIRED` user as refund-revoked** (`refundRevokedAt` set). Pre-059 rows do not record whether `EXPIRED` came from a natural expiry or a refund, so after 059 the two cannot be told apart. Those users regain access only through a newer, different `active` subscription (see 1f). Do not clear `refundRevokedAt` by hand to "fix" this.

Files (still not Prisma migrate revisions):

- `apps/web/prisma/file_only_migrations/058_billing_webhook_watermark.sql`
- `apps/web/prisma/file_only_migrations/059_billing_payment_mapping.sql`
- `apps/web/prisma/file_only_migrations/060_billing_closed_dispute.sql`

Do **not** apply 057 here (NFL warehouse fair columns; not billing go-live).

From the repo checkout that contains the TIMESTAMP(3) files (RC after #758):

```bash
set -euo pipefail
export PGOPTIONS="-c TimeZone=UTC"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "SET TIME ZONE 'UTC';" \
  -f apps/web/prisma/file_only_migrations/058_billing_webhook_watermark.sql

psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "
SELECT column_name, udt_name FROM information_schema.columns
 WHERE table_schema='public' AND table_name='User'
   AND column_name IN ('lastStripeEventId','billingDisputeId','billingDisputeEventCreated');
SELECT column_name, udt_name FROM information_schema.columns
 WHERE table_schema='public' AND table_name='StripeWebhookEvent'
   AND column_name IN ('status','claimToken','claimedAt');
SELECT COUNT(*) FILTER (WHERE status IS NULL) AS null_status
  FROM \"StripeWebhookEvent\";
"
```

058 expected: those User columns exist (`text` / `int4`); webhook `status` is enum `StripeWebhookEventStatus`; `claimedAt` is `timestamp`; `null_status = 0`.

Pre-059 snapshot: one row per `subscriptionStatus` with its count. Do **not** select `refundRevokedAt` here; the column is added by 059, and querying it before 059 fails with `ERROR: column "refundRevokedAt" does not exist`. The `refundRevokedAt` checks are the post-059 queries below.

Then 059. **059 marks every current `EXPIRED` user as refund-revoked** (`refundRevokedAt = COALESCE(refundRevokedAt, updatedAt, NOW())` where status is `EXPIRED` and the column is null). ACTIVE / other statuses stay `refundRevokedAt IS NULL`.

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "
SELECT \"subscriptionStatus\", COUNT(*) AS n
  FROM \"User\" GROUP BY 1 ORDER BY 1;
"   # snapshot BEFORE 059 (no refundRevokedAt: that column does not exist until 059)

psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "SET TIME ZONE 'UTC';" \
  -f apps/web/prisma/file_only_migrations/059_billing_payment_mapping.sql

psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "
SELECT COUNT(*) FILTER (WHERE \"subscriptionStatus\" = 'EXPIRED' AND \"refundRevokedAt\" IS NULL) AS expired_unmarked
  FROM \"User\";
SELECT COUNT(*) FILTER (WHERE \"subscriptionStatus\" = 'EXPIRED' AND \"refundRevokedAt\" IS NOT NULL) AS expired_marked
  FROM \"User\";
SELECT to_regclass('public.\"StripeInvoiceMap\"') AS invoice_map,
       to_regclass('public.\"StripePendingCheckout\"') AS pending_checkout;
"
```

059 expected: `expired_unmarked = 0`; `StripeInvoiceMap` and `StripePendingCheckout` exist.

Then 060:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "SET TIME ZONE 'UTC';" \
  -f apps/web/prisma/file_only_migrations/060_billing_closed_dispute.sql

psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "
SELECT to_regclass('public.\"StripeClosedDispute\"') AS closed_ledger;
SELECT column_name FROM information_schema.columns
 WHERE table_schema='public' AND table_name='StripePendingDispute'
   AND column_name IN ('status','closed');
"
```

060 expected: `StripeClosedDispute` exists; pending dispute has `status` and `closed`.

If any statement errors, **stop**. **Restore from the step-2 dump** — **RYAN APPROVAL REQUIRED** + **DESTRUCTIVE**. Do not continue to webhooks or live.

---

## 5. Stripe webhook endpoint — **RYAN APPROVAL REQUIRED** (production URL and `STRIPE_WEBHOOK_SECRET`)

**Do not call Stripe from this repo** to inspect or set the endpoint. Use the Dashboard.

**Dashboard path:** [https://dashboard.stripe.com](https://dashboard.stripe.com) → **Developers** → **Webhooks** → the www endpoint (or **Add endpoint**).

1. **URL:** `https://www.kosedge.com/api/webhooks/stripe`
2. **API version:** `2026-12-16.endive` (must equal `STRIPE_API_VERSION`). Wrong version = missing fields (`invoice.parent.subscription_details`, charge-only disputes).
3. **Events** — exact `HANDLED_STRIPE_EVENT_TYPES` from `apps/web/lib/billing/webhooks.ts`:
   - `checkout.session.completed`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   - `invoice.paid`
   - `invoice.payment_succeeded`
   - `invoice_payment.paid`
   - `invoice.payment_failed`
   - `charge.succeeded`
   - `charge.dispute.created`
   - `charge.dispute.closed`
   - `charge.refunded`
4. **Signing secret** — set env **`STRIPE_WEBHOOK_SECRET`** (name only) on Vercel project `kosedge` for the Production environment (Vercel → project **kosedge** → **Settings** → **Environment Variables**). Never commit or paste the `whsec_…` value. Also required: **`STRIPE_SECRET_KEY`** (`sk_test_…` until live is approved).
5. Keep a **test-mode** endpoint and a **live-mode** endpoint separate. Test events while `STRIPE_LIVE_ENABLED=true` return `400 TEST_MODE_IN_LIVE`; live events while it is off return `400 LIVE_MODE_LOCKED`.

Mapping-only types (`invoice.paid`, `invoice.payment_succeeded`, `invoice_payment.paid`, `charge.succeeded`) must stay on the endpoint so disputes can join; they do not advance the entitlement watermark.

---

## 6. Closed-dispute backfill

Historical `won` / `lost` / `closed` / `warning_closed` disputes from before 060 are missing from `StripeClosedDispute`. A redelivered `charge.dispute.created` could reopen them.

**Test mode (allowed by the script):**

After 060 is applied, with `STRIPE_SECRET_KEY` a `sk_test_…` key and `STRIPE_LIVE_ENABLED` **not** `true`:

```bash
# Dry-run (counts only; no DB writes)
pnpm --filter @kosedge/web exec tsx scripts/file_only/backfill_closed_disputes.ts

# Apply — **RYAN APPROVAL REQUIRED**
pnpm --filter @kosedge/web exec tsx scripts/file_only/backfill_closed_disputes.ts --apply
```

The script **refuses** `STRIPE_LIVE_ENABLED=true` and any key that is not `sk_test_…`. It is not in CI.

**Live backfill:** a reviewed live-mode opt-in **does not exist yet**. Do not run this script against live Stripe. Do not set `STRIPE_LIVE_ENABLED=true` to “make it work.” If live historical closed disputes must be imported, that is a **new** reviewed tool — **RYAN APPROVAL REQUIRED**, and it is **not** this script.

---

## 7. Enabling `STRIPE_LIVE_ENABLED` — **RYAN APPROVAL REQUIRED**

Order after 1–6 (test backfill done; live backfill still blocked):

1. **RYAN APPROVAL REQUIRED:** merge the billing RC (or a reviewed subset) to **`deploy-vercel`**. Production Gate must be green. This runbook PR is **not** that merge.
2. Confirm www: `curl -sS https://www.kosedge.com/api/ping`
3. Put **live** `STRIPE_SECRET_KEY` (`sk_live_…`) and the **live** `STRIPE_WEBHOOK_SECRET` on Vercel project `kosedge` Production (names only). Price IDs: `STRIPE_PRICE_WEEKLY`, `STRIPE_PRICE_MONTHLY`, `STRIPE_PRICE_YEARLY` for live prices Ryan approved in 1b.
4. Set `STRIPE_LIVE_ENABLED` to `true` (exact; `isStripeLiveEnabled()` trims and lowercases). Redeploy so the process sees it.
5. Point the **live** Dashboard webhook at `https://www.kosedge.com/api/webhooks/stripe` with API version `2026-12-16.endive` and the event list in step 5.
6. Confirm test-mode events are rejected (`TEST_MODE_IN_LIVE`) and live events are accepted.

To roll live off: set `STRIPE_LIVE_ENABLED` to anything other than `true` (or remove it) and redeploy. Live keys then fail closed (`LIVE_KEY_LOCKED`). Live webhook events return `LIVE_MODE_LOCKED`.

---

## 8. Smoke test plan

### 8a. Test mode (before step 7)

Use Stripe test cards and the **test** Dashboard. Do not enable live.

| #   | Action                                                        | Expect                                                                                                                                                                                                                                                            |
| --- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `POST /api/billing/checkout` for monthly while logged in      | Checkout session; `STRIPE_PRICE_MONTHLY` must be set                                                                                                                                                                                                              |
| 2   | Pay with a test card                                          | `checkout.session.completed` does **not** grant; `customer.subscription.created` (paid/active) **does** grant `ACTIVE`                                                                                                                                            |
| 3   | Duplicate webhook delivery (Dashboard → resend same event id) | Second is `duplicate`; status unchanged                                                                                                                                                                                                                           |
| 4   | Full refund of that subscription                              | `EXPIRED`, `refundRevokedAt` set; access gone for USER                                                                                                                                                                                                            |
| 5   | Paid checkout for a **new** sub after refund                  | Production webhooks never expand `subscription`, so the checkout event **leaves** `refundRevokedAt` set (fail-closed; does not move stored sub or watermark). Marker is cleared by `customer.subscription.created`/`updated` with status `active` on the new sub. |
| 6   | Unpaid checkout                                               | No clear, no grant                                                                                                                                                                                                                                                |
| 7   | `invoice.payment_failed`                                      | `PAST_DUE` + grace from `STRIPE_GRACE_PERIOD_DAYS` (not shown in customer copy)                                                                                                                                                                                   |
| 8   | `charge.dispute.created` (mapped)                             | Sticky revoke; `UNRESOLVED_DISPUTE` + non-2xx if unmapped                                                                                                                                                                                                         |
| 9   | Already-subscribed checkout                                   | `409 SUBSCRIPTION_ACTIVE`                                                                                                                                                                                                                                         |

Staff recon (ADMIN): `/internal/ops/billing-reconciliation` — offline mocked Stripe list only (never live HTTP).

### 8b. Live, one real low-value purchase and refund — **RYAN APPROVAL REQUIRED**

Only after step 7, only if Ryan approves a **single** real charge (prefer weekly / lowest live price Ryan set in 1b):

1. Ryan (or a designated mailbox) checks out once on www.
2. Confirm `ACTIVE`, webhook ledger `DONE` for that event id (query by id; no PII in logs).
3. Refund that payment in the **live** Dashboard.
4. Confirm `EXPIRED` + `refundRevokedAt` for that user only.
5. **Stop.** No second live charge unless Ryan approves another.

---

## 9. Monitoring and alerts

| Signal                                                             | Where                                                                                                                                                                                                                                                                                                           | What to do                                                                                                                                                                                                                                                                                            |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`ACCOUNT_UNAVAILABLE`**                                          | App logs (`code: ACCOUNT_UNAVAILABLE`, class `AccountDatabaseUnavailable`). Customer copy is the generic account-unavailable sentence — do not change it here. Auth/account routes return 503.                                                                                                                  | Account DB / `DATABASE_URL` is unreachable (`P1000`/`P1001`/`P1002`/`P1017`/`P2024` or driver “can't reach”). Restore DB connectivity. Logs must not contain connection strings or emails.                                                                                                            |
| **`UNRESOLVED_DISPUTE`**                                           | Billing warn log (`code: UNRESOLVED_DISPUTE`, eventId + type only). Webhook returns non-2xx (`HANDLER_FAILED` 500) so Stripe retries. Pending row in `StripePendingDispute`.                                                                                                                                    | Join maps missing. A later `invoice.paid` / `invoice_payment.paid` / `charge.succeeded` should apply the revoke. If it sits, inspect maps by **ids only** (no PII).                                                                                                                                   |
| **Pending-dispute alert**                                          | Staff page `/internal/ops/billing-reconciliation` field `pendingUnresolvedDisputesOlderThanOneHour` (dispute id + `createdAt` ISO). Same payload on `GET /api/internal/ops/billing-reconciliation` (ADMIN). Threshold: **1 hour** (`PENDING_DISPUTE_ALERT_MS`). There is **no** pager/webhook from this helper. | Treat any id older than one hour as stuck mapping.                                                                                                                                                                                                                                                    |
| **TZ caveat**                                                      | 058–060 columns are Prisma `TIMESTAMP(3)` (**without** time zone), not `timestamptz`. 059 backfill uses `NOW()` / `updatedAt`. Webhook times are Unix `event.created` via Prisma.                                                                                                                               | Always `SET TIME ZONE 'UTC'` (or `PGOPTIONS=-c TimeZone=UTC`) for apply, verify, and ad-hoc SQL. A non-UTC session makes `NOW()` a local clock stored as naive timestamp and **skews** `refundRevokedAt` vs webhook Date rows. #758 exists because an earlier TIMESTAMPTZ draft did not match Prisma. |
| **`LIVE_MODE_LOCKED` / `TEST_MODE_IN_LIVE` / `SIGNATURE_INVALID`** | Webhook 400 + billing warn                                                                                                                                                                                                                                                                                      | Endpoint mode vs `STRIPE_LIVE_ENABLED` / `STRIPE_WEBHOOK_SECRET` mismatch.                                                                                                                                                                                                                            |
| **`DUAL_PAID_SUBSCRIPTION`**                                       | Billing log, no PII                                                                                                                                                                                                                                                                                             | Second paid sub id while one is already paid-like.                                                                                                                                                                                                                                                    |

---

## 10. Rollback — **RYAN APPROVAL REQUIRED**

**Migration rollback is destructive and untested.** It was written as the reverse of additive SQL in `docs/ops/BILLING_POSTGRES_INTEGRATION_20261231.md`. It has **not** been run against production, Railway, or a restored dump as a drill. It **cannot** restore which `EXPIRED` users were refund-revoked vs merely expired. Prefer **restore the step-2 dump**.

**Live flag (non-destructive):** remove or unset `STRIPE_LIVE_ENABLED` (or set it to anything but `true`) on Vercel `kosedge` Production and redeploy. Optionally rotate `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` in the Dashboard and Vercel (names only).

**SQL reverse (last resort, after dump restore is impossible):** 060, then 059, then 058. See the rollback SQL in `docs/ops/BILLING_POSTGRES_INTEGRATION_20261231.md`. Do not drop 057 (NFL) as part of a billing rollback.

---

## Env var NAMES (no values)

| Name                                                                   | Role                                             |
| ---------------------------------------------------------------------- | ------------------------------------------------ |
| `DATABASE_URL`                                                         | Account Postgres                                 |
| `STRIPE_SECRET_KEY`                                                    | `sk_test_…` until 7; `sk_live_…` only after 1a+7 |
| `STRIPE_WEBHOOK_SECRET`                                                | Dashboard signing secret                         |
| `STRIPE_LIVE_ENABLED`                                                  | Must be `true` to use live keys / live events    |
| `STRIPE_PRICE_WEEKLY` / `STRIPE_PRICE_MONTHLY` / `STRIPE_PRICE_YEARLY` | Live/test Price IDs (D1)                         |
| `STRIPE_GRACE_PERIOD_DAYS`                                             | D2; default 3                                    |
| `KOS_PRO_DISPLAY_PRICE_*`                                              | UI labels only                                   |
| `AUTH_URL` or `SITE_URL`                                               | Checkout origin (`getBillingOrigin`)             |

## What this runbook does not do

- No code change, no CI job, no live Stripe call from the repo, no Railway `CLEAR`, no merge to `deploy-vercel`.
- No customer-facing string edits.
- No live closed-dispute backfill (opt-in does not exist).

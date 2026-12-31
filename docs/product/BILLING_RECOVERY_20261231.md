# Billing recovery — 2026-12-31

**Status:** DRAFT. Do not merge. Do not mark ready. Do not push to `deploy-vercel`.  
**Base:** `cursor/rc-integration-20261231` @ `122fa652` (RC head; this branch is merged onto it).  
**Scope:** billing recovery, account billing status, staff reconciliation. Other agents own the general customer journey and CBB/NBA surfaces.

Preflight inspected the Stripe test-mode stack already on the RC (`apps/web/lib/billing/*`, `app/api/billing/*`, `app/api/webhooks/stripe`, `/account/billing`, `docs/product/SUBSCRIPTION_BILLING_AUDIT_20261231.md`, `PAID_JOURNEY_TEST_PLAN_20261231.md`, ops dashboard subscription panel). Prices were not invented.

## Preflight classification

| Item                                                                       | Class                   | Notes                                                                                 |
| -------------------------------------------------------------------------- | ----------------------- | ------------------------------------------------------------------------------------- |
| Stripe test-mode client + live-key lock                                    | EXISTING AND VERIFIED   | `config.ts`, `stripe.ts`; config + webhook tests                                      |
| Published display prices (`$5.99` / `$12.99` / `$116.91`)                  | EXISTING AND VERIFIED   | `plans.ts`; D1 still OWNER                                                            |
| Checkout session create                                                    | EXISTING AND VERIFIED   | `POST /api/billing/checkout`                                                          |
| Customer portal                                                            | EXISTING AND VERIFIED   | `POST /api/billing/portal` + Manage billing button                                    |
| Webhook signature + livemode lock                                          | EXISTING AND VERIFIED   | `stripe.test.ts`, `stripe-fail-closed.test.ts`                                        |
| Duplicate event-id ledger                                                  | EXISTING AND VERIFIED   | unique `StripeWebhookEvent.id`                                                        |
| `subscription.created` → ACTIVE + access                                   | EXISTING AND VERIFIED   | paid-journey lifecycle                                                                |
| Cancel at period end → CANCELLED, entitled until end                       | EXISTING AND VERIFIED   | entitlement + lifecycle (engine). Customer copy was missing.                          |
| `subscription.deleted` → EXPIRED, access revoked                           | EXISTING AND VERIFIED   | lifecycle                                                                             |
| `invoice.payment_failed` → PAST_DUE + 3-day grace                          | EXISTING AND VERIFIED   | engine. Customer notice was missing.                                                  |
| Dispute immediate revoke (CoS D3)                                          | EXISTING AND VERIFIED   |                                                                                       |
| Refund full expire / partial unchanged (CoS D4)                            | EXISTING AND VERIFIED   |                                                                                       |
| Stale-event helper `shouldApplyEvent`                                      | EXISTING BUT UNVERIFIED | unit test only; no duplicate/out-of-order/delayed/replay sequence tests               |
| `/account/billing` field dump                                              | EXISTING BUT UNVERIFIED | raw status/dates; no failed-payment notice, no renewal sentence, no cancel-until copy |
| Checkout while already subscribed                                          | MISSING                 | no double-charge guard                                                                |
| Monotonic `lastStripeEventCreated` on delayed `checkout.session.completed` | MISSING                 | delayed checkout could rewind the watermark                                           |
| Offline Stripe vs stored entitlement recon report                          | MISSING                 | ops panel counts activity only                                                        |
| Staff-only recon API/page                                                  | MISSING                 |                                                                                       |
| Explicit no-PII billing log test                                           | MISSING                 | handlers logged eventId/type; no email, but untested                                  |
| Pre-#722 “no Stripe” product park                                          | SUPERSEDED              | RC already includes test-mode billing (#722)                                          |
| Ops “not wired until #722”                                                 | SUPERSEDED on this RC   | ledger model is present; counts still used. Recon is additive.                        |

## What this PR adds

- Customer billing notices: incomplete/past-due payment + portal CTA (keep vs restore from current entitlement; the grace date is not shown — it is webhook processing time, not in the Terms), cancel-at-period-end with access until a **future stored period-end date** when still paid-entitled (that date may be a paid period end **or a trial end**, not always a paid date; past-due cancelers follow grace, which is not customer copy), and a renewal date only when that stored end is still in the future. Expired complimentary PRO/ADMIN stay entitled and do not see “Pro access has ended.”
- Webhook ordering tests (duplicate, out-of-order, delayed, replay) and an **atomic** watermark (`UPDATE … WHERE` lastStripeEventCreated/id; 0 rows = STALE_IGNORED). Same-second tie-break by event id (F5).
- Checkout 409 `SUBSCRIPTION_ACTIVE` (“A subscription already exists. Manage it from billing.”) when a live paid subscription already exists; Stripe idempotency key `checkout:{userId}:{plan}` while an open session exists. Idempotency conflicts return 409 `CHECKOUT_IN_PROGRESS`.
- Offline, read-only reconciliation report (missing / extra / expired) at `/internal/ops/billing-reconciliation` and `GET /api/internal/ops/billing-reconciliation`, gated by existing ADMIN staff auth. **F8: the Stripe snapshot is test-filled only** (`setOfflineStripeSubscriptionsForTests`); production loads an empty list. Never live Stripe HTTP.
- Billing log whitelist (eventId/type/result/code/livemode only).
- **F9:** `experimental.authInterrupts: true` in `apps/web/next.config.ts` so Next.js `forbidden()` returns 403 (not a 500) on staff pages that call it.

File-only SQL (never applied): `apps/web/prisma/file_only_migrations/058_billing_webhook_watermark.sql`.

## Owner / CoS decisions (not reopened)

This PR does **not** invent prices (D1) and does **not** enable live Stripe (D5).

| Decision                  | Choice used here                                                                                                                      | Source                                        |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| D1 prices / SKUs          | Published UI labels only; Price IDs stay env                                                                                          | OWNER, open                                   |
| D2 failed-payment grace   | **Keep existing 3-day grace** (`STRIPE_GRACE_PERIOD_DAYS`, default 3). Past-due is entitled only while `graceUntil` is in the future. | CoS A on #722. Left as owner-overridable env. |
| D3 dispute                | Keep immediate revoke for paid USER                                                                                                   | CoS A                                         |
| D4 refund without dispute | Keep full refund → expire now; partial → unchanged                                                                                    | CoS                                           |
| D5 live go-live           | Stay test-mode. Offline recon uses a mocked Stripe list; **never** Stripe HTTP.                                                       | OWNER, open                                   |

If the owner later wants zero grace (fail-closed immediately on `invoice.payment_failed`), set `STRIPE_GRACE_PERIOD_DAYS=0`. This PR does not change the default.

## Invariants (HOLD)

- Coming Soon stays ON. `NFL_EDGE_BOARD_PUBLIC_ENABLED` and `CFB_EDGE_BOARD_PUBLIC_ENABLED` stay false.
- Draft only. No merge, no Railway, no live Stripe, no sends, no sealed-season names.

## P14 security follow-up (this revision)

| Finding                  | Fix                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1 concurrent watermark  | Conditional `user.updateMany` with `lastStripeEventCreated` + `lastStripeEventId`; 0 rows = STALE_IGNORED                                                                                                                                                                                                                                                     |
| F2 refund / dispute      | Resolve sub from payment_intent → invoice → subscription (or expanded invoice). Unexpanded invoice/PI strings + matching customer **fail-closed revoke**. Full refund and dispute.created are **sticky** (ignore watermark). Later subscription events restore only a different, newer, active sub id. Dispute won/closed still requires matching id + newer. |
| F3 stale checkout ids    | `fillNullCheckoutIds` is conditional `updateMany` WHERE id AND stripe\*Id IS NULL; never overwrite a different existing subscription id from a stale event; P2002 is a handled result on id fills only (not entitlement writes)                                                                                                                               |
| F4 livemode exact match  | Live event + live unlocked → 400 `LIVE_MODE_LOCKED`. Test event + `STRIPE_LIVE_ENABLED=true` → 400 `TEST_MODE_IN_LIVE`. Uses existing `isStripeLiveEnabled()`                                                                                                                                                                                                 |
| F5 same-second tie-break | In scope: lexicographic `lastStripeEventId < event.id`                                                                                                                                                                                                                                                                                                        |
| F6 ledger status         | Atomic claim: `updateMany` WHERE id AND (FAILED OR (PROCESSING AND claimedAt < now-10m)), set claimToken+claimedAt, proceed only if count=1. Status writes are claim-token conditional. Route `maxDuration=60`. Legacy rows backfill DONE; enum not TEXT.                                                                                                     |
| F7 checkout race         | Stable idempotency key `checkout:{userId}:{plan}`; Stripe idempotency errors → 409 `CHECKOUT_IN_PROGRESS` via billing log whitelist. Second paid sub id logs `DUAL_PAID_SUBSCRIPTION` (no PII).                                                                                                                                                               |
| F8 offline recon         | Test-filled snapshot only                                                                                                                                                                                                                                                                                                                                     |
| F9 `forbidden()`         | `experimental.authInterrupts: true`                                                                                                                                                                                                                                                                                                                           |

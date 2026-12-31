# Billing recovery — 2026-12-31

**Status:** DRAFT. Do not merge. Do not mark ready. Do not push to `deploy-vercel`.  
**Base:** `cursor/rc-integration-20261231` @ `b89298e0` (draft PR #747).  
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

- Customer billing notices: failed payment + portal CTA, cancel-at-period-end with access until the paid date, renewal date.
- Webhook ordering tests (duplicate, out-of-order, delayed, replay) and monotonic event watermark.
- Checkout 409 `SUBSCRIPTION_ACTIVE` when a live paid subscription already exists.
- Offline, read-only reconciliation report (missing / extra / expired) at `/internal/ops/billing-reconciliation` and `GET /api/internal/ops/billing-reconciliation`, gated by existing ADMIN staff auth.
- Billing log whitelist (eventId/type/result/code/livemode only).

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

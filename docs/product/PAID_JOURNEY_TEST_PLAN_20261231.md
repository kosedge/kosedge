# Paid subscription journey — test plan (2026-12-31)

**Status:** harness on this DRAFT PR. Not live. Not merged.  
**Stacked on:** `cursor/subscription-billing-test-mode-9754` (draft PR [#722](https://github.com/kosedge/kosedge/pull/722)).  
**Does not modify:** billing source owned by the Stripe job (`apps/web/lib/billing/*`, `apps/web/app/api/billing/*`, `apps/web/app/api/webhooks/stripe/*`, `/account/billing`, pricing/legal/trust pages).  
**Authority:** launch-prep brief 5 — visitor → signup → pricing → checkout start → entitlement active → cancel → expired, mocks/fixtures and local test DB only.

Related: OPEN_ACCESS_PREVIEW fail-closed from PR [#676](https://github.com/kosedge/kosedge/pull/676) is **asserted unchanged**. CoS 2026-12-31 on PR #722 set D2 = A, D3 = A, D4 (full refund expires; partial unchanged), D6 = B. **D1 (SKUs) and D5 (live) remain OWNER.** This harness does not choose prices or live go-live.

---

## 1. What this plan covers

| Step                 | Expected                                                                                                | Test                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Visitor              | `getProAccessState() === unauthenticated`; checkout 401                                                 | Vitest lifecycle; Playwright `/account/billing` → sign-in |
| Signup               | `POST /api/auth/register` → `USER`, no subscription                                                     | Vitest lifecycle (in-memory User row)                     |
| Pricing              | Public `/pricing` renders; no Stripe hosts                                                              | Playwright; ProPricing component                          |
| Checkout start       | Signed-in `POST /api/billing/checkout` returns a **mocked** session URL; Stripe HTTP never invoked      | Vitest lifecycle; ProPricing fetch mock                   |
| Checkout completed   | `checkout.session.completed` attaches customer ids **and does not grant Pro**                           | Vitest lifecycle                                          |
| Entitlement active   | `customer.subscription.created` → `ACTIVE` + future `subscriptionEnd` → authorized                      | Vitest lifecycle                                          |
| Cancel at period end | `customer.subscription.updated` + `cancel_at_period_end` → `CANCELLED`, still entitled until period end | Vitest lifecycle                                          |
| Expired              | `customer.subscription.deleted` → `EXPIRED` → forbidden                                                 | Vitest lifecycle                                          |
| Failed payment       | `invoice.payment_failed` → `PAST_DUE`; entitled only while `graceUntil` is future                       | Vitest lifecycle                                          |
| Dispute              | `charge.dispute.created` → `EXPIRED` + `billingDisputeOpen` for paid USER                               | Vitest lifecycle                                          |
| Full refund          | `charge.refunded` full, no dispute → `EXPIRED` (CoS D4)                                                 | Vitest lifecycle                                          |
| Partial refund       | `charge.refunded` partial → entitlement unchanged (CoS D4)                                              | Vitest lifecycle                                          |

CI must not call Stripe, Odds, email, or Railway. Fixtures use `sk_test_` / `whsec_` **placeholders** (names and fake values only).

---

## 2. Fail-closed cases (must stay red)

| Case                                              | Expected                                                                                               |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| No session                                        | checkout 401; portal 401; `getProAccessState` = `unauthenticated`; `/account/billing` → `/auth/signin` |
| Expired / past `subscriptionEnd` on `ACTIVE`      | `forbidden`                                                                                            |
| `EXPIRED` status even with a future end           | `forbidden`                                                                                            |
| DB error on entitlement read                      | `forbidden` (never authorized)                                                                         |
| DB error on checkout user lookup                  | 500; Stripe `sessions.create` not called                                                               |
| DB error inside webhook handler                   | handler throws; ledger row deleted so Stripe can retry; route 500 `HANDLER_FAILED`                     |
| Missing / bad webhook signature                   | 400; `processStripeEvent` not called                                                                   |
| Missing `STRIPE_WEBHOOK_SECRET`                   | 503                                                                                                    |
| Livemode event while `STRIPE_LIVE_ENABLED` closed | 400 `LIVE_MODE_LOCKED` (covered on PR #722)                                                            |

---

## 3. OPEN_ACCESS_PREVIEW (unchanged)

Copied from PR #676 / `apps/web/lib/auth/pro.ts`. This harness **re-asserts**; it does not change the flag.

- Unset, invalid, `false`, aliases (`1` / `yes` / `on` / `0` / `off`) → closed.
- Only the exact server string `true` (trim, case-insensitive) on **`OPEN_ACCESS_PREVIEW`** opens general Pro surfaces.
- `NEXT_PUBLIC_OPEN_ACCESS_PREVIEW` is UI-only and **must never** grant server Pro.
- `getEntitledProAccessState` / `isEntitledProUser` **ignore** the preview override (Insights desk notes).

---

## 4. How tests run

### Vitest (PR Checks / `pnpm test`) — required CI path

No Postgres, no Stripe network. In-memory User + `StripeWebhookEvent` ledger:

```bash
pnpm --filter @kosedge/web exec vitest run \
  __tests__/lib/billing/paid-journey.lifecycle.test.ts \
  __tests__/components/billing/ProPricing.journey.test.tsx \
  __tests__/api/webhooks/stripe-fail-closed.test.ts
```

Also included in the full web suite (`pnpm test`) and the critical-path job (`pnpm test:web:critical`).

### Playwright (`apps/web/e2e/paid-journey.spec.ts`)

Public pages + fail-closed HTTP only. Aborts any `*.stripe.com` request. Does **not** create accounts or drive Checkout.

`test.fixme` marks the live Stripe Checkout page pending — **no paid API calls, no test-card charges**.

E2E Smoke workflow still targets `main` / `develop` only. Do not enable it on this stacked draft.

---

## 5. Webhook contract (expected; owned by PR #722)

Handled types (`HANDLED_STRIPE_EVENT_TYPES`):

1. `checkout.session.completed` — attach `stripeCustomerId` / `stripeSubscriptionId`; **not** an entitlement grant.
2. `customer.subscription.created` / `updated` — snapshot → `ACTIVE` / `CANCELLED` / `TRIAL` / `PAST_DUE` / `EXPIRED`.
3. `customer.subscription.deleted` — `EXPIRED`.
4. `invoice.payment_failed` — `PAST_DUE` + `graceUntil` (`STRIPE_GRACE_PERIOD_DAYS`, default 3).
5. `charge.dispute.created` — immediate revoke for paid `USER` (CoS D3 = A).
6. `charge.dispute.closed` — `won` clears the flag; lost stays revoked.
7. `charge.refunded` — full, no dispute → expire now; partial or disputed → unchanged (CoS D4).

Unknown types ack `ignored` with no user write. Duplicate Stripe event ids return `duplicate`.

---

## 6. Out of scope (on purpose)

- No live or test-mode Stripe API from CI. No purchases. No email. No Railway.
- No edits to sealed seasons or `data/`.
- No `NFL_EDGE_BOARD_PUBLIC_ENABLED` / `CFB_EDGE_BOARD_PUBLIC_ENABLED` flips. Coming Soon stays ON. NFL remains NO-GO.
- No Production Gate merge, no `deploy-vercel` push.
- D1 SKUs and D5 live go-live remain **OWNER** on PR #722.

---

## 7. Owner / CoS decisions (exact choices — PR #722)

This harness does not add choices. CoS 2026-12-31 on the Stripe draft:

- **D1** price/tier catalog — **OWNER (open):** A ($5.99/$12.99/$116.91) | B (monthly $19.99 + yearly) | C ($7.99/$14.99/$99). UI labels currently match A as config defaults; Stripe Price IDs stay env-only.
- **D2** failed-payment grace — CoS **A** (3 days)
- **D3** dispute — CoS **A** (immediate revoke for paid USER)
- **D4** refund without dispute — CoS: full refund expires now; partial leaves entitlement unchanged
- **D5** live go-live — **OWNER (open):** A stay test-mode | B `STRIPE_LIVE_ENABLED=true` after live Prices exist
- **D6** KOS-21 / Notion #9 park — CoS **B** (reopened as launch work in the audit; Linear not written from that PR)

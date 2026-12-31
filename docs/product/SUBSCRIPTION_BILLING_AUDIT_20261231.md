# Subscription billing audit — 2026-12-31

**Status:** test-mode implementation on this DRAFT PR. Not live. Not merged.  
**Base:** `deploy-vercel` @ `b0dcedfd800c173435b828e9b6d99d80484d6b3f`  
**Authority:** owner asked to make paid Pro work end-to-end in **TEST MODE**, ready for launch.  
**Prior park:** Notion #9 / Linear KOS-21 (“Subscription / Paywall — PARKED until launch”, “No Stripe/SKU invent”, 2026-09-04). This DRAFT does not reopen that Linear issue and does not invent live SKUs.

Related: OPEN_ACCESS_PREVIEW fail-closed from PR [#676](https://github.com/kosedge/kosedge/pull/676) is **left intact**.

---

## 1. What existed before this PR

### Auth and sessions

- NextAuth.js v5 (Auth.js), Credentials provider, **JWT sessions**.
- Sign up: `POST /api/auth/register` → bcryptjs → `User` with role `USER`.
- Sign in: `/auth/signin` → JWT with `id` + `role`.
- Session is **not** the entitlement source of truth. Pro pages and APIs re-read the database via `getProAccessState()` / `getEntitledProAccessState()`.

### How Pro entitlement was decided (`apps/web/lib/auth/pro.ts`)

Authorized if **any** of:

1. Server `OPEN_ACCESS_PREVIEW` is exactly `"true"` (trim, case-insensitive) — **opt-in launch override**, fail-closed otherwise. `NEXT_PUBLIC_OPEN_ACCESS_PREVIEW` is UI-only and must never grant server Pro. (PR #676; unchanged.)
2. Role `ADMIN` or `PRO`.
3. `subscriptionStatus === ACTIVE` **and** `subscriptionEnd > now`.

Fail-closed: missing user, DB/auth errors, expired `ACTIVE`, `CANCELLED`/`EXPIRED`/`TRIAL` without a matching rule → `forbidden`.

Insights desk notes use `isEntitledProUser()` and **ignore** the preview override.

### Stripe / payments

**None.** Docs listed `POST /api/webhooks/stripe` as “Future”. No `stripe` dependency, no checkout, no portal, no webhook handler, no customer IDs. Pricing CTAs sent paid users to `/auth/signup?callbackUrl=/pricing`.

`User` already had `subscriptionStatus` / `subscriptionPlan` / `subscriptionStart` / `subscriptionEnd`. No Stripe columns. No webhook idempotency table. Auth models exist in `schema.prisma`; they are **not** in the committed SQL init migration (pre-existing drift).

### Pricing UI and gating

- `/pricing` — `ProPricing` with **hardcoded** marketing copy `$5.99` / `$12.99` / `$116.91`. Those were not Stripe Price IDs and were not an owner CLEAR.
- `/pro/*` gated by `app/(pro)/pro/layout.tsx` via `getProAccessState()`. Unauth → sign-in; signed-in non-Pro → `/pricing`.
- `/account/billing` did not exist. UserMenu “Account Settings” pointed at `/pro` (NFL overview redirect).
- `proxy.ts` rate-limits `/api/*`. Webhooks would have been 429-able.

### Env

No `STRIPE_*` names in `.env.example`. Preview override documented as fail-closed.

---

## 2. Target flow (this DRAFT, test mode)

```
signup (/auth/signup)
  → signed-in USER, not Pro
  → /pricing  (display amounts from KOS_PRO_DISPLAY_PRICE_* or "Set at checkout")
  → POST /api/billing/checkout { plan }
       fail-closed if STRIPE_SECRET_KEY missing, live key locked, or STRIPE_PRICE_* unset
  → Stripe Checkout (test mode; client_reference_id + metadata.userId)
  → Stripe POST /api/webhooks/stripe  (stripe-signature, STRIPE_WEBHOOK_SECRET)
       constructEventAsync on raw body
       insert StripeWebhookEvent.id (duplicate → 200, skip)
       sync User subscription fields
  → entitlement: DB role / subscription / grace / dispute  (never client flags)
  → renewal: customer.subscription.updated / invoice paid path via subscription.updated
  → cancel at period end: status CANCELLED, access until subscriptionEnd
  → cancel immediate / subscription.deleted: EXPIRED, no access
  → invoice.payment_failed: PAST_DUE + graceUntil (STRIPE_GRACE_PERIOD_DAYS, default 3)
  → charge.dispute.created: billingDisputeOpen, EXPIRED immediately (paid USER)
  → refund without dispute: not auto-handled (owner decision)
  → customer portal: POST /api/billing/portal → Stripe Billing Portal (test)
```

Live Stripe (`sk_live_…`, `livemode: true`) is **locked** until `STRIPE_LIVE_ENABLED` is exactly `true`.

---

## 3. Gaps this PR closes

| Gap                                   | Fix                                                                 |
| ------------------------------------- | ------------------------------------------------------------------- |
| No checkout                           | `POST /api/billing/checkout` — test-mode session, price ID from env |
| No webhooks                           | `POST /api/webhooks/stripe` — signature + idempotent ledger         |
| No entitlement sync                   | created / updated / deleted / payment_failed / dispute              |
| No grace                              | `PAST_DUE` + `graceUntil`; access only while grace is in the future |
| No portal                             | `POST /api/billing/portal` + `/account/billing`                     |
| Hardcoded prices                      | Removed from `ProPricing`; env/config placeholders only             |
| Client flags                          | Entitlement stays server/DB; `NEXT_PUBLIC_*` still cannot grant Pro |
| Webhook 429                           | `/api/webhooks/stripe` skipped by rate limiter                      |
| Cancel-at-period-end still locked out | `CANCELLED` with future `subscriptionEnd` is entitled               |
| Fail-open live keys                   | `sk_live_` refused unless `STRIPE_LIVE_ENABLED=true`                |

PR #676 behavior is unchanged: unset/invalid/`false` preview → closed; only exact server `"true"` opens; public env does not grant Pro.

---

## 4. Env var NAMES (values never logged)

| Name                                           | Role                                                |
| ---------------------------------------------- | --------------------------------------------------- |
| `STRIPE_SECRET_KEY`                            | Test `sk_test_…` (live locked)                      |
| `STRIPE_WEBHOOK_SECRET`                        | Endpoint signing secret                             |
| `STRIPE_PRICE_WEEKLY` / `_MONTHLY` / `_YEARLY` | Stripe Price IDs                                    |
| `STRIPE_GRACE_PERIOD_DAYS`                     | Default `3` if unset/invalid                        |
| `STRIPE_LIVE_ENABLED`                          | Exact `"true"` to allow live keys / livemode events |
| `KOS_PRO_DISPLAY_PRICE_*`                      | Optional UI labels only                             |
| `AUTH_URL` / `SITE_URL`                        | Checkout success/cancel + portal return origin      |
| `OPEN_ACCESS_PREVIEW`                          | Existing fail-closed override (unchanged)           |

---

## 5. Owner decisions (exact choices)

These are **not** made in this DRAFT. Pick one per row.

### D1 — Price / tier catalog (create matching test-mode Prices in Stripe, then set `STRIPE_PRICE_*`)

The UI no longer ships dollar amounts. Historical marketing copy on `/pricing` was `$5.99` weekly / `$12.99` monthly / `$116.91` yearly (`$12.99 × 9`). That is **not** an approved SKU.

| Option | Weekly | Monthly | Yearly                  | Notes                                            |
| ------ | ------ | ------- | ----------------------- | ------------------------------------------------ |
| **A**  | $5.99  | $12.99  | $116.91                 | Restore prior marketing copy                     |
| **B**  | —      | $19.99  | $179.88 (2 months free) | Drop weekly; simpler ops                         |
| **C**  | $7.99  | $14.99  | $99.00                  | Weekly as a trial-ish on-ramp; annual under $100 |

Also set `KOS_PRO_DISPLAY_PRICE_WEEKLY` / `_MONTHLY` / `_YEARLY` to the chosen labels, or leave unset (“Set at checkout”).

**Choice needed:** `D1 = A | B | C` (or write-in).

### D2 — Failed-payment grace

Implemented default: **3 days** (`STRIPE_GRACE_PERIOD_DAYS`). Past-due is **not** entitled after grace, even if `current_period_end` is later.

| Option | Meaning                                                   |
| ------ | --------------------------------------------------------- |
| **A**  | Keep 3 days                                               |
| **B**  | 7 days                                                    |
| **C**  | 0 days (revoke as soon as `invoice.payment_failed` lands) |

**Choice needed:** `D2 = A | B | C`.

### D3 — Dispute / chargeback

Implemented: `charge.dispute.created` immediately sets `billingDisputeOpen` and `EXPIRED` for paid `USER`. Complimentary `PRO`/`ADMIN` roles stay authorized. `charge.dispute.closed` with `status=won` clears the flag; lost stays revoked.

| Option | Meaning                                                            |
| ------ | ------------------------------------------------------------------ |
| **A**  | Keep immediate revoke (current)                                    |
| **B**  | Keep access until the dispute is `lost`                            |
| **C**  | Also revoke complimentary `PRO` when that user has an open dispute |

**Choice needed:** `D3 = A | B | C`.

### D4 — Refund without a dispute

Not implemented. Stripe `charge.refunded` is not in the handler list.

| Option | Meaning                                                          |
| ------ | ---------------------------------------------------------------- |
| **A**  | Treat full refund like subscription.deleted (expire now)         |
| **B**  | Ignore refunds; only subscription + dispute events change access |
| **C**  | Expire only on refund of the latest invoice                      |

**Choice needed:** `D4 = A | B | C`.

### D5 — Production go-live

| Option | Meaning                                                                                                             |
| ------ | ------------------------------------------------------------------------------------------------------------------- |
| **A**  | Stay test-mode until a separate CLEAR; do not set `STRIPE_LIVE_ENABLED`                                             |
| **B**  | After D1 Prices exist in **live** Stripe, set `STRIPE_LIVE_ENABLED=true` and live `STRIPE_*` on Vercel (not in git) |

**Choice needed:** `D5 = A | B`.

### D6 — Reopen product park

| Option | Meaning                                                         |
| ------ | --------------------------------------------------------------- |
| **A**  | Leave KOS-21 / Notion #9 parked; this DRAFT is engineering-only |
| **B**  | Reopen #9 / KOS-21 as launch work after D1–D5                   |

**Choice needed:** `D6 = A | B`.

---

## 6. What is still not in this PR (on purpose)

- No live Stripe API calls, no purchases, no Railway, no merge, no `deploy-vercel` push.
- No Odds / C10 / production-smoke / CFB soak changes.
- `NFL_EDGE_BOARD_PUBLIC_ENABLED` and `CFB_EDGE_BOARD_PUBLIC_ENABLED` stay false.
- Coming Soon stays ON. NFL remains NO-GO.
- No automatic `role=PRO` on subscribe (paid access is subscription fields; role stays complimentary/admin).
- Success URL does not grant Pro by itself — webhooks do.

---

## 7. Apply / operate (test mode)

1. Owner creates three **test-mode** Stripe Prices; set `STRIPE_PRICE_*`.
2. Set `STRIPE_SECRET_KEY` (`sk_test_…`) and `STRIPE_WEBHOOK_SECRET` on the web app.
3. Point Stripe test webhook at `https://<host>/api/webhooks/stripe` for the handled event types.
4. Run Prisma migration `20261231120000_stripe_billing` against the **web** Postgres (not Railway model-service; not sealed `data/`).
5. Sign up → checkout with Stripe test cards → confirm `/account/billing` and `/pro/*` after the webhook.
6. Portal: “Manage billing” on `/account/billing`.
7. Do not flip `STRIPE_LIVE_ENABLED` without D5.

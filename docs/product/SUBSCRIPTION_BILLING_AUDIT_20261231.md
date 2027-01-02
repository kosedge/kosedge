# Subscription billing audit — 2026-12-31

Status: **test-mode implementation on this branch**. Not live. No production deploy. Prices and live-mode cutover are owner decisions.

## What existed before this change

Kos Edge already had accounts and a Pro **gate**. It did **not** have a payment path.

| Surface           | State                                                                                                                                                                                         |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Auth              | NextAuth.js v5 (Auth.js), Credentials provider, JWT sessions (`apps/web/lib/auth/config.ts`)                                                                                                  |
| Signup / signin   | `/auth/signup` → `POST /api/auth/register` (bcryptjs) → auto `signIn`; `/auth/signin`                                                                                                         |
| Pro entitlement   | `apps/web/lib/auth/pro.ts`: `ADMIN`/`PRO` **or** `subscriptionStatus === ACTIVE` with `subscriptionEnd > now`. Errors fail closed.                                                            |
| Preview override  | `OPEN_ACCESS_PREVIEW` exact `"true"` (trim, case-insensitive) opens Pro. `NEXT_PUBLIC_OPEN_ACCESS_PREVIEW` is UI-only and must never grant server Pro. PR #676 behavior kept.                 |
| Paid routes       | `app/(pro)/pro/layout.tsx` via `getProAccessState()`. Unauthenticated → `/auth/signin`; forbidden → `/pricing`.                                                                               |
| Pricing UI        | `/pricing` + `ProPricing` with **hardcoded** `$5.99` / `$12.99` / `$116.91`. CTA sent paid users to signup, not Checkout.                                                                     |
| Account / billing | No billing page. UserMenu “Account Settings” pointed at `/pro` (NFL overview redirect).                                                                                                       |
| Stripe            | Documented as future (`docs/API.md`, `AUTH_SETUP.md`). **Zero** checkout, webhook, portal, or Stripe SDK.                                                                                     |
| Schema            | `User.subscriptionStatus/Plan/Start/End`. Enum: ACTIVE, CANCELLED, EXPIRED, TRIAL. No Stripe ids, no grace, no webhook ledger. CANCELLED-until-period-end was documented but not implemented. |
| Middleware        | Next.js 16 `proxy.ts`: rate limit APIs + `x-pathname`. No Pro gate in proxy (layout handles it).                                                                                              |

Paid Pro was a **manual DB/role** grant, not a subscription.

## Target flow (implemented in test mode)

```
signup/signin
    → /pricing (server catalog; display prices from env placeholders)
    → POST /api/billing/checkout { plan }   [session required]
    → Stripe Checkout (test keys only, mode=subscription)
    → webhook: checkout.session.completed (link customer + subscription ids)
    → webhook: customer.subscription.created|updated  (ACTIVE / CANCELLED / PAST_DUE / TRIAL)
    → entitlement: isPaidEntitlementActive() on the server
    → /pro/* layout fail-closed
    → renew: subscription.updated keeps period end
    → cancel at period end: CANCELLED + access until subscriptionEnd
    → invoice.payment_failed: PAST_DUE + graceUntil
    → customer.subscription.deleted: EXPIRED, grace cleared
    → charge.dispute.created: EXPIRED immediately (fail closed)
    → charge.dispute.closed (won): ACTIVE if a subscription id is still on file
    → POST /api/billing/portal → Stripe Customer Portal
    → /account/billing (status, grace, portal; not behind /pro)
```

Staff `PRO` / `ADMIN` roles remain independent grants. Stripe-paid users stay `USER` + subscription fields so cancel/expire can take access away.

## Entitlement rules (fail closed)

Authorized only if:

1. Role is `ADMIN` or `PRO`, **or**
2. `ACTIVE` / `TRIAL` / `CANCELLED` **and** `subscriptionEnd` is in the future, **or**
3. `PAST_DUE` **and** (`subscriptionGraceUntil` **or** `subscriptionEnd`) is in the future.

Otherwise forbidden. Missing dates, unknown status, `EXPIRED`, DB errors → forbidden.

`OPEN_ACCESS_PREVIEW` still wraps general Pro surfaces only (`getProAccessState`). Insights desk notes still use `isEntitledProUser()` and ignore the preview flag.

No client-side flag, cookie, or `NEXT_PUBLIC_*` value can grant Pro.

## Env var names (values never logged)

| Name                                              | Role                                                   |
| ------------------------------------------------- | ------------------------------------------------------ |
| `STRIPE_SECRET_KEY`                               | Test-mode secret (`sk_test_…` only; live keys refused) |
| `STRIPE_WEBHOOK_SECRET`                           | Webhook HMAC (`constructEvent`)                        |
| `STRIPE_PRICE_ID_WEEKLY` / `_MONTHLY` / `_YEARLY` | Stripe Price ids                                       |
| `STRIPE_PRICE_DISPLAY_*`                          | Optional UI strings; unset shows `—`                   |
| `STRIPE_GRACE_PERIOD_DAYS`                        | Unset → 3; invalid → 0 (fail closed); max 30           |
| `AUTH_URL`                                        | Checkout/portal return origin                          |

## Webhook contract

- Raw body + `stripe-signature`. Unset secret → **503**. Bad HMAC → **400**.
- Idempotency: `StripeWebhookEvent.id` = Stripe event id. Duplicates return 200 and skip work.
- Processing errors → **500** so Stripe retries.
- `/api/webhooks/*` is excluded from IP rate limits (signature is the auth).
- `/api/billing/*` uses the auth-write limiter.
- Handler uses event payloads only for entitlement writes (no live Stripe retrieve on the webhook happy path). Tests never call the Stripe HTTP API.

## Owner decisions (exact choices)

These are **not** made in this PR. Pick one per question.

### 1. Tier design and list prices (required before launch)

Display prices and Stripe Price ids are env placeholders. The UI no longer ships `$5.99` / `$12.99` / `$116.91`.

**Option A — Monthly + yearly only (recommended for launch)**

- Kill weekly. One “Most popular” monthly and a yearly discount.
- Simplest support, fewer dunning states, easier tax.
- Tradeoff: no cheap trial-week.

**Option B — Weekly / monthly / yearly (matches current card layout)**

- Keep all three keys already wired: `weekly` / `monthly` / `yearly`.
- Tradeoff: weekly churn and support load; owner still must set the three amounts.

**Option C — Monthly only at launch**

- Ship one Price id. Hide weekly/yearly until they have ids in env (`configured: false` already disables the CTA).
- Tradeoff: slower ARPU; easiest Stripe catalog.

Fill in **exact cents** and create matching **test** Price objects, then set `STRIPE_PRICE_ID_*` + `STRIPE_PRICE_DISPLAY_*`. This PR will not invent numbers.

### 2. Grace after `invoice.payment_failed`

Code default is **3 days** when `STRIPE_GRACE_PERIOD_DAYS` is unset.

- **G0:** `0` — Pro off as soon as Stripe marks past_due (strictest fail-closed).
- **G3:** `3` — keep current default (recommended).
- **G7:** `7` — align with Stripe Smart Retry window; more access after a failed card.

### 3. Dispute / chargeback

This PR **revokes Pro immediately** on `charge.dispute.created`.

- **D1:** Keep immediate revoke (current).
- **D2:** Keep access until the dispute is lost (requires a later change).

### 4. Live-mode cutover (out of scope)

Test keys only. Going live means: owner creates live Prices, sets live `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` in Vercel, and a follow-up PR that allows `sk_live_` (explicitly refused today).

### 5. Who is `PRO` role vs paid subscription

Current: `PRO`/`ADMIN` are staff/comp. Paid users are `USER` + Stripe fields.

- **R1:** Keep that split (current).
- **R2:** Also set `role=PRO` on paid subscribe (harder to expire correctly).

## What this PR does **not** do

- No merge, no production deploy, no Railway, no live Stripe calls.
- NFL / CFB public boards stay Coming Soon (`NFL_EDGE_BOARD_PUBLIC_ENABLED` / `CFB_EDGE_BOARD_PUBLIC_ENABLED` false).
- No C10 secret-header / production-smoke / CFB soak work.
- No `data/` changes.
- Tax, invoices-by-email, annual coupons, and gift comps are unset.

## Launch checklist (after owner choices)

1. Create Stripe **test** Product + Prices; set env names above in Vercel Preview.
2. Stripe Dashboard → webhook to `/api/webhooks/stripe` for the event list in `docs/API.md`.
3. Enable Customer Portal in the Stripe test dashboard.
4. Subscribe with `4242…` in test Checkout; confirm `/account/billing` + `/pro/welcome`.
5. Cancel in Portal; confirm access through period end, then EXPIRED.
6. Fail a renewal in test; confirm PAST_DUE grace then drop.
7. Only then consider live-mode as a separate, owner-approved change.

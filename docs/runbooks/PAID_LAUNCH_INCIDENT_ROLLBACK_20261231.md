# Paid launch incident and rollback runbook

**Date:** 2026-12-31  
**Status:** DRAFT — documentation only. SLOs are **CoS-approved targets, owner may revise**. **No production action taken.** Do not merge as a deploy. Do not page, refund, email customers, or promote a Vercel deployment from this PR.  
**Base:** `deploy-vercel` @ `b0dcedfd`  
**Vercel project:** `kosedge` (www.kosedge.com). Ignore leftover project `kosedge-vercel-push`.  
**Railway:** deliberately **offline**. Do **not** `railway up`, restart api/worker/beat, or treat model-service `/health` as in-scope.  
**Boards:** `NFL_EDGE_BOARD_PUBLIC_ENABLED` / `CFB_EDGE_BOARD_PUBLIC_ENABLED` stay **false**. Coming Soon **ON**. NFL **NO-GO**.

SLOs (**CoS-approved targets, owner may revise**): [`docs/ops/PAID_LAUNCH_SLO_20261231.md`](../ops/PAID_LAUNCH_SLO_20261231.md).  
Vercel rollback SoT in-repo: [`docs/DEPLOYMENT.md`](../DEPLOYMENT.md) § Rollback Procedure → Vercel (**Promote to Production**).

Customer templates in § RB-07 are **not sent**. CoS-approved comms: **A** commander-approved send only from `support@kosedge.com`. Do not post to Slack or any other channel from this packet.

---

## Shared rules

1. **No secrets in tickets or chat.** Env **names** only (`DATABASE_URL`, `AUTH_SECRET`, `NEXT_PUBLIC_SENTRY_DSN`, Stripe secret **names**). Never paste values, `.env`, or webhook signatures.
2. **No paid API calls** from this runbook’s “detection” curls except `GET /api/ping` and public HTML. Do not create Stripe sessions, charges, or refunds until the owner authorizes a live incident.
3. **Do not change feature flags** to ungate boards or paid chrome as a “fix.”
4. **Do not rematerialize** sealed seasons or touch `data/`.
5. **Evidence first**, then mitigate. Capture timestamps in UTC.

### Owners

| Role               | Who                          | Notes                                     |
| ------------------ | ---------------------------- | ----------------------------------------- |
| Incident commander | Ryan Kos                     | Declares severity, authorize refund/email |
| Web / Vercel       | Ryan (platform)              | Promote / Instant Rollback on `kosedge`   |
| Billing / Stripe   | Ryan until delegated         | Dashboard only; no key dump               |
| Auth / Postgres    | Ryan (platform)              | `DATABASE_URL` host status, Auth.js       |
| Customer comms     | Ryan / `support@kosedge.com` | Templates in RB-07; **do not send** here  |
| CoS                | process                      | No production buttons                     |

### Severity — CoS-APPROVED (A) SEV1–4, owner may revise

| Sev  | Meaning                                  | Example                          |
| ---- | ---------------------------------------- | -------------------------------- |
| SEV1 | Paid path down for all users             | Auth 500s, checkout 5xx, DB down |
| SEV2 | Paid path broken for a subset or delayed | Webhooks lag, entitlement drift  |
| SEV3 | Billing correctness, no outage           | Double charge, missed refund     |
| SEV4 | Cosmetic / single user                   | One failed login                 |

Owner may revise to B SEV1/SEV2 only or C defer until checkout live.

---

## Vercel rollback (matches existing practice)

Repo procedure (`docs/DEPLOYMENT.md`):

1. Open [Vercel Dashboard](https://vercel.com) → project **`kosedge`** (www.kosedge.com).
2. **Deployments**.
3. Find the last **known-good production** deployment (not a Preview; not `restore-working-ui`).
4. Click **Promote to Production**.

Equivalent current Vercel Instant Rollback (no rebuild; routing-layer): Dashboard **Instant Rollback**, or CLI `vercel rollback <previous-production-deployment-url>` / `vercel promote <deployment-url>`. Prefer a deployment that previously served production. Confirm Production Gate was green on that SHA.

**Do not:**

- Point Production Branch at `restore-working-ui`
- `git revert` on `deploy-vercel` as the first move (auto-deploy can race the promote)
- Redeploy a broken SHA
- Promote a Preview without confirming it is the last-good production build
- Touch Railway

**Verify after promote:** `GET https://www.kosedge.com/api/ping` → 200 `{ ok: true, ts }`. Then `/auth/signin` HTML 200. Then checkout only if billing is live.

**This PR does not promote, rollback, or deploy.**

---

## RB-01 — Webhook failures

### Trigger

Stripe Dashboard shows failed / pending deliveries, or Vercel 5xx on `POST /api/webhooks/stripe`, or pino `billing.webhook.failed` (when that event exists). Customers paid but Pro not granted within the webhook persist SLO (CoS-approved p95 30 s; dormant until billing is live).

### Detection

- Stripe Dashboard → Developers → Webhooks → endpoint for `www.kosedge.com/api/webhooks/stripe` → failed events (event **id** + **type** only).
- Vercel Observability: `/api/webhooks/stripe` status and p95.
- Sentry alert name `paid-launch-webhook-errors` / `paid-launch-webhook-signature` (NOT LIVE; see SLO doc).
- Vercel Runtime Logs query name `pino-billing-webhook-failed`.
- Do **not** replay events or click “Resend” until commander authorizes.

### Owner

Billing / Stripe + Web / Vercel. Commander if SEV1 (all new subs stuck).

### Steps

1. Confirm ping is up (`GET /api/ping`). If ping is down, this is a web outage — use RB-06, not a Stripe resend.
2. Classify:
   - **Signature** (`stripe-signature` verify fail): signing secret name mismatch (`STRIPE_WEBHOOK_SECRET` or whatever the billing PR named). Rotate/compare **in Stripe + Vercel UIs**, never in chat.
   - **Handler 5xx / timeout:** read pino `err.message` (no payload dump). Check DB (RB-05).
   - **4xx from our app:** bad event type or missing user — inspect event **id** only.
   - **Stripe retries exhausted:** note event ids.
3. If deploy-related (errors started at a SHA): RB-06 promote last-good.
4. If handler is healthy: commander may authorize Stripe “Resend” for specific event ids (idempotent handler required).
5. Spot-check one User row: `subscriptionStatus` / `subscriptionEnd` vs Stripe subscription status. No production SQL from this doc unless commander opens a live incident.
6. Do not grant Pro by manually flipping `role` except as a documented commander exception (then RB-02 evidence).

### Rollback

- App regression: **Promote to Production** last-good (see Vercel rollback above).
- Bad webhook secret: restore previous Vercel env **name** binding in dashboard (no git rollback of secrets). Redeploy only if env injection requires it.
- Do not disable the webhook endpoint as the first fix (events queue / drop).

### Evidence to capture

- UTC start/end, Stripe event ids + types, HTTP status from Vercel, deployment SHA/URL, whether resend was used (yes/no + ids), Sentry issue ids, pino `event` names. No signatures, no customer card data, no secret values.

---

## RB-02 — Entitlement drift

### Trigger

Customer paid (Stripe shows `active`) but app treats them as `forbidden` (`getEntitledProAccessState` in `apps/web/lib/auth/pro.ts`), **or** app shows Pro while Stripe is `canceled`/`unpaid`. `billing.entitlement.mismatch` if that pino event exists.

### Detection

- Support ticket vs Stripe customer/subscription status (Dashboard).
- User fields (Prisma): `role`, `subscriptionStatus` (`ACTIVE` / `CANCELLED` / `EXPIRED` / `TRIAL`), `subscriptionPlan`, `subscriptionStart`, `subscriptionEnd`.
- JWT session may still hold an old `role` until the user re-auths (`session.strategy: jwt` in `apps/web/lib/auth/config.ts`).
- Sentry alert name `paid-launch-entitlement-drift` (NOT LIVE).
- `OPEN_ACCESS_PREVIEW` must stay unset/false in production — a `"true"` override would **mask** drift by authorizing everyone. Do not enable it as a fix.

### Owner

Billing + Auth. Commander if more than a handful of users or any unpaid Pro grant.

### Steps

1. Identify **direction**: paid-but-locked vs unpaid-but-open.
2. Confirm webhook path (RB-01) delivered `customer.subscription.*` / `checkout.session.completed` (names; billing PR may extend).
3. Check `subscriptionEnd > now` — `ACTIVE` with a past end is treated as not entitled.
4. Check `role` ADMIN/PRO vs subscription fields. Role-based Pro bypasses subscription dates.
5. If JWT stale: user signs out/in. Do not tell them to “clear cookies” as the first step unless session cookie is corrupt.
6. Correction (commander-approved): replay webhook **or** write the User subscription fields to match Stripe. Record who/when. Prefer webhook replay for audit.
7. If many users after a deploy: RB-06.

### Rollback

- Code that changed entitlement logic: **Promote to Production** last-good.
- Preview override: ensure `OPEN_ACCESS_PREVIEW` is not `"true"` (fail-closed).
- Do not bulk-update `role` to `PRO` to “make the site work.”

### Evidence to capture

- User id (not password), Stripe customer/subscription ids, before/after `subscriptionStatus` + `subscriptionEnd`, webhook event ids, SHA, whether JWT re-login was required, count of affected users.

---

## RB-03 — Double charge / refund

### Trigger

Customer reports two charges, or Stripe shows two invoices/charges for one intended checkout, or a refund was requested / failed / applied twice.

### Detection

- Stripe Dashboard: Customers → payments/invoices for that email. Compare charge ids, amounts, timestamps, `checkout.session` ids.
- Webhook duplicates without idempotency can grant twice; they should **not** create a second Stripe charge by themselves. Two charges usually mean two Checkout sessions or two invoice items.
- Do **not** issue refunds, create adjustments, or call Stripe APIs from this PR or from an agent without commander approval.
- No live payment calls.

### Owner

Billing. Commander **must** approve any refund. Comms via RB-07 templates only after approval.

### Steps

1. Freeze: do not click refund until amount, currency, and charge ids are written down.
2. Classify:
   - **Two successful Checkout sessions** (customer double-clicked): refund the later charge if commander agrees.
   - **Invoice + immediate charge** (misconfigured): refund the duplicate; fix config after.
   - **Webhook double-grant** with **one** charge: entitlement-only (RB-02), not a refund.
   - **Failed refund / partial:** stop; commander + Stripe Dashboard only.
3. After an authorized refund: confirm User entitlement still matches remaining paid period (do not leave Pro if both charges refunded).
4. If handler created extra Stripe objects: billing owner disables the buggy path; RB-06 if it shipped in a web deploy.

### Rollback

- Code: **Promote to Production** last-good so no further double checkout.
- Money movement: Stripe Dashboard refund of the **duplicate charge id** only, commander-approved. Not a Vercel promote.
- Do not “undo” by charging again.

### Evidence to capture

- Charge ids, invoice ids, checkout session ids, amounts, currency, timestamps UTC, refund id if any, user id, whether entitlement was changed, commander approval note. No PAN/CVC, no secret keys.

---

## RB-04 — Auth outage

### Trigger

Users cannot sign in or register. `/auth/signin` 5xx, `/api/auth/*` 5xx, JSON `AuthError`, or Sentry alert `paid-launch-auth-5xx` (NOT LIVE). Distinct from “invalid email or password.”

### Detection

- `GET https://www.kosedge.com/api/ping` — if this fails, treat as web/deploy (RB-06) or platform.
- `GET https://www.kosedge.com/auth/signin` — HTML 200 expected.
- Vercel logs: `/api/auth/*`, pino `apiError`, query name `pino-auth-session-error`.
- Sentry issues with `AuthError` or Auth.js stack.
- Rate limit: auth write **10/min/IP**, auth read **60/min** (`apps/web/lib/security/rate-limit.ts`). CoS 429 policy **A**: many 429s from one IP ≠ SLO burn and ≠ outage; many IPs 429 → RB-04 still, possible attack.
- Prisma errors in authorize() → RB-05.

### Owner

Auth / Postgres + Web / Vercel.

### Steps

1. Split: ping down → RB-06/platform. Ping up, auth 500 → continue.
2. If DB errors: RB-05.
3. If `AUTH_SECRET` / `AUTH_URL` mis-set after a deploy: do not print values. Confirm names exist in Vercel Production env. Last-good promote if the SHA broke config.
4. If JWT cookie / `trustHost` HTML-vs-JSON (`Unexpected token '<'`): existing handler wraps 500 JSON — capture one response body **without** cookies.
5. If 429 storm: identify path (`/api/auth/signin` vs register). Do not raise limiter in a panic without commander.
6. Register-only vs sign-in-only: `POST /api/auth/register` vs credentials authorize.

### Rollback

- Deploy regression: **Promote to Production** last-good.
- Env: restore previous Production env bindings in Vercel UI; promote/redeploy only if required for injection.
- Do not disable auth routes.

### Evidence to capture

- UTC, ping status, auth HTTP codes, sample `AuthError` message (no tokens), SHA, 429 vs 500 split, Sentry issue ids, whether DB was also failing.

---

## RB-05 — Database unreachable

### Trigger

Prisma / Postgres errors on Vercel functions: register, sign-in `authorize`, entitlement reads. Sentry `paid-launch-db-unreachable` (NOT LIVE). Users forbidden or 500 while the site “looks up.”

### Detection

- **`GET /api/ping` can still be 200.** Ping does not use `DATABASE_URL`. Do not declare “DB is fine” from ping.
- Vercel Runtime Logs: `DATABASE_URL is required at runtime for Prisma operations.` or connection timeout / `P1001`-style Prisma messages. Redact connection strings if a log line included one.
- Sentry server issues mentioning Prisma / `lib/db.ts`.
- Managed Postgres vendor dashboard (whatever `DATABASE_URL` points at — name the vendor in the incident doc, not the URL).

### Owner

Auth / Postgres + Web / Vercel. Commander for SEV1.

### Steps

1. Confirm ping vs auth: ping 200 + auth/register 500 is the classic split.
2. In Vercel Production env: confirm `DATABASE_URL` **name** is present for Production (not Preview-only). No value copy.
3. Vendor status page / dashboard: CPU, connections, failover.
4. Do not run `prisma migrate deploy` during an outage unless commander + this was a migration-caused outage (then RB-06 may still be safer: promote pre-migration web **only if** the DB schema is compatible with last-good app — **do not** migrate backward from this doc).
5. If connection pool exhausted: vendor scale / kill idle (vendor UI). No app pool change in a hurry unless already a known knob.
6. After DB is back: RB-01 (webhooks may have 5xx’d), RB-02 (entitlement lag).

### Rollback

- App that crashed the DB (bad query shipped): **Promote to Production** last-good.
- Vendor outage: wait / vendor failover. Vercel promote will **not** fix a down database.
- Never paste `DATABASE_URL`. Never `pg_dump` to the repo or `data/`.

### Evidence to capture

- Ping vs auth HTTP codes, Prisma error **code** (not connection string), vendor incident id, SHA, duration UTC, webhook backlog yes/no, connection-limit vs network vs missing env.

---

## RB-06 — Bad deploy rollback (Vercel)

### Trigger

Errors, blank/wrong UI, auth/checkout/webhook 5xx, or SLO burn **starting at a production deployment** of project `kosedge` after a merge to `deploy-vercel` (Git integration; Root Directory `apps/web`).

### Detection

- Vercel → `kosedge` → Deployments: current Production SHA vs last-good.
- `GET /api/ping` and a known path (`/auth/signin`, `/pricing`).
- Sentry: “first seen” aligned with deploy time.
- GitHub: Production Gate on that SHA (must have been green to merge; still can be a runtime bug).
- **Not** Railway. **Not** `kosedge-vercel-push`.

### Owner

Web / Vercel. Commander declares rollback.

### Steps

1. Record current Production deployment **URL**, **id**, and **SHA** (evidence). Do not roll back yet if the bug is only Railway (out of scope / already offline).
2. Identify last-good production deployment that served www.kosedge.com.
3. Follow **Vercel rollback** above: Deployments → last-good → **Promote to Production** (or Instant Rollback / `vercel rollback` / `vercel promote` to that production deployment).
4. Wait for alias switch (seconds; no rebuild on Instant Rollback / promote of a production deployment).
5. Verify ping, sign-in page, and (if live) checkout GET (no purchase).
6. Hold further merges to `deploy-vercel` until the bad SHA is understood. This draft PR must stay **draft** and must not be the rollback vehicle.
7. Git: optional later revert PR into `deploy-vercel` so Git and Vercel match — **separate**, after promote, owner-approved. Promote-first so customers recover without waiting for CI.

### Rollback

The promote **is** the rollback. To undo a mistaken promote, Promote / Instant Rollback back to the deployment you left.

### Evidence to capture

- Bad deployment URL/id/SHA, last-good URL/id/SHA, who clicked Promote, UTC, ping before/after, Sentry volume before/after, Production Gate links, confirmation Production Branch is still `deploy-vercel`.

---

## RB-07 — Customer communication templates (NOT SENT)

**Do not send.** Paste into Gmail/support only after commander approval. From: `support@kosedge.com`. No betting advice, no PLAY tags, no NFL board promises, no secret details.

### T1 — Auth outage

Subject: Kos Edge sign-in is interrupted

We are aware some people cannot sign in to Kos Edge right now. We are working on it and will email this address when sign-in is stable again. You do not need to reset your password unless we say so. If you just purchased Pro, keep your receipt — we will honor the paid period.

### T2 — Checkout / payment delay

Subject: Kos Edge checkout delay

Checkout or Pro activation is delayed. If you were charged, keep your receipt. We will match your account to the payment and email you when Pro is on. Do not check out a second time unless we ask you to.

### T3 — Webhook / entitlement delay (paid, not Pro yet)

Subject: Your Kos Edge Pro access

We received your payment and are finishing account activation. You should not be charged again. If Pro is not on within [OWNER fills duration], reply to this email with the address you used at checkout (no card numbers).

### T4 — Double charge

Subject: Duplicate Kos Edge charge

We see more than one charge and are reviewing charge ids. If we confirm a duplicate, we will refund the extra charge to the original payment method. You do not need to dispute with your bank yet. We will send the refund id when it exists.

### T5 — Refund received

Subject: Kos Edge refund

A refund of [amount + currency] was submitted to your original payment method. Bank timing varies. Your Pro access is [on through DATE / off, OWNER fills].

### T6 — Rollback / bad deploy

Subject: Kos Edge site restored

We rolled production back to a known-good version of the site. Please refresh and try again. If something still fails, reply with the page URL and the time (include time zone). No action needed on your subscription.

### T7 — Database / widespread error

Subject: Kos Edge is degraded

Parts of Kos Edge (sign-in or Pro) are unavailable because of a backend data issue. The public status check may still look up. We are on it and will follow up. No need to create a second account.

### T8 — Resolved

Subject: Kos Edge — issue resolved

The issue starting at [UTC] is resolved as of [UTC]. Please refresh. If you paid during the window and Pro is still off, reply with the email on the receipt.

**CoS-APPROVED (A) comms:** commander-approved send only. Do **not** send from this PR. Do **not** post to Slack or any other channel. Owner may revise to B (one-line banner on `/`, separate UI PR) or C (no customer email until checkout is live).

---

## Cross-check matrix

| Runbook | Ping 200? | Typical 5xx path              | First rollback                     |
| ------- | --------- | ----------------------------- | ---------------------------------- |
| RB-01   | usually   | `/api/webhooks/stripe`        | Promote if app; else Stripe resend |
| RB-02   | yes       | none (logic / lag)            | Promote if logic; else replay      |
| RB-03   | yes       | checkout create               | Promote to stop dupes; refund $    |
| RB-04   | maybe     | `/api/auth/*`                 | Promote or RB-05                   |
| RB-05   | **yes**   | register / authorize / pro.ts | Vendor; promote only if app-caused |
| RB-06   | maybe     | any new path                  | **Promote to Production**          |

---

## Out of scope (this packet)

- Railway restore, `deploy-railway.yml`, C10 CLEAR
- NFL/CFB Edge Board reopen, PLAY tags
- Sending the templates
- Creating Sentry/Vercel alerts (names only in the SLO doc)
- Stripe live mode tests, purchases, refunds
- Editing billing/checkout implementation (parallel job)

# Paid launch SLOs — web, auth, checkout, webhooks

**Date:** 2026-12-31  
**Status:** CoS-approved targets, owner may revise. Packet remains **DRAFT** (no production action, no merge).  
**Base:** `deploy-vercel` @ `b0dcedfd` (PR #718 merged)  
**Surfaces:** www.kosedge.com (Vercel project `kosedge`) — paid subscription launch  
**Authority:** Ryan Kos (owner may revise). CoS recorded 2026-12-31.

Railway model-service is **deliberately offline**. These SLOs do **not** cover Railway `/health`, CFB soak, or NFL Edge Board. `NFL_EDGE_BOARD_PUBLIC_ENABLED` and `CFB_EDGE_BOARD_PUBLIC_ENABLED` stay **false**. Coming Soon stays **ON**. NFL remains **NO-GO**.

This document names existing Sentry / pino / Vercel surfaces only. It does not print credential values. Env **names** only: `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_AUTH_TOKEN`, `LOG_LEVEL`, `DATABASE_URL`, `AUTH_SECRET`, `AUTH_URL`.

---

## 0. How to read this

| Mark             | Meaning                                                                           |
| ---------------- | --------------------------------------------------------------------------------- |
| **CoS-APPROVED** | Target recorded by CoS 2026-12-31. Owner may revise. Not a live page until wired. |
| **OWNER**        | Follow-up the owner may still change (readiness probe, alert wiring).             |
| **MEASURE**      | How we would observe the target with tools already in the stack.                  |
| **NOT LIVE**     | Alert / dashboard name to create in Sentry or Vercel UI — not created.            |

These numbers are **CoS-approved targets, owner may revise**. They are not wired as Sentry/Vercel pages in this PR.

---

## 1. Measurement sources (existing only)

| Source                        | What it is                                                                                    | Secret names (not values) |
| ----------------------------- | --------------------------------------------------------------------------------------------- | ------------------------- |
| `GET /api/ping`               | Public liveness. Body `{ ok: true, ts: <epoch ms> }`. No DB, no env dump.                     | none                      |
| Vercel Runtime Logs           | JSON **pino** lines from `apps/web/lib/logger.ts` (`level`, `env`, `err.message`, `apiError`) | `LOG_LEVEL`               |
| Vercel Observability          | Project `kosedge` — function errors, latency, status codes                                    | —                         |
| Sentry (Next.js SDK)          | `sentry.client.config.ts` / `sentry.server.config.ts` / `sentry.edge.config.ts`               | `NEXT_PUBLIC_SENTRY_DSN`  |
| Sentry Session Replay         | Client only; `maskAllText: true`, `blockAllMedia: true`                                       | same DSN                  |
| Production Smoke / `api/ping` | `scripts/ci/production-smoke.sh`, `scripts/prod-smoke.sh` — **do not run from this PR**       | —                         |

**Ping is liveness, not readiness.** Auth, checkout, and entitlement all need Postgres via `DATABASE_URL`. If the database is down, `/api/ping` can still return 200. That is intentional so the probe never leaks connection errors. See runbook **RB-05**.

No new DB-connected health route is added. A readiness probe that returned connection strings, Prisma errors, or env dumps would be sensitive; a boolean `{ ok, db: "up"|"down" }` is an **OWNER** follow-up (owner may revise), not this draft.

---

## 2. Error budget window

**CoS-APPROVED (B):** rolling **30 days**, UTC, excluding:

- Vercel platform incidents (status.vercel.com)
- Planned maintenance announced ≥ 60 minutes ahead
- Client 4xx caused by bad credentials, validation, or rate limit (429) on a single IP

**CoS-APPROVED (A) — 429 policy:** single-IP 429 is **not** an SLO burn (auth write limiter is 10/min). Sustained multi-IP 429 is an incident (RB-04), not an error-budget burn.

Owner may revise window to A calendar month UTC or C launch week only; 429 policy to B multi-IP burn.

---

## 3. Web app SLO (www.kosedge.com)

Applies to Vercel production aliases on project `kosedge` (not `kosedge-vercel-push`).

| Indicator     | **CoS-APPROVED** target                     | **MEASURE**                                              |
| ------------- | ------------------------------------------- | -------------------------------------------------------- |
| Availability  | 99.9% of `GET /api/ping` → 200 + `ok: true` | Curl / uptime check; Vercel 5xx on `/api/ping`           |
| Ping latency  | p95 < 500 ms                                | Vercel Observability on `/api/ping`                      |
| HTML TTFB `/` | p95 < 2000 ms                               | Vercel Observability on `/`                              |
| Function 5xx  | < 1.0% of invocations                       | Vercel Observability; Sentry server issues               |
| Client errors | No new high-volume issue group unexplained  | Sentry Issues, project bound to `NEXT_PUBLIC_SENTRY_DSN` |

**CoS-APPROVED (B) web availability:** 99.9% (~43 min / 30d). Owner may revise to A 99.5% or C 99.95%.

**CoS-APPROVED (B) web 5xx:** < 1%. Owner may revise to A 2% or C 0.5%.

Coming Soon / gated Pro pages returning 401/403 to anonymous users are **success** for this SLO, not errors.

---

## 4. Auth SLO

Stack: Auth.js (`next-auth`) credentials provider, JWT session, pages `/auth/signin`, `/auth/signup`, `/auth/error`, handlers `GET|POST /api/auth/*`. Register: `POST /api/auth/register`. Entitlement read: `apps/web/lib/auth/pro.ts` (`User.role`, `subscriptionStatus`, `subscriptionEnd`).

| Indicator             | **CoS-APPROVED** target                            | **MEASURE**                                     |
| --------------------- | -------------------------------------------------- | ----------------------------------------------- |
| Auth route 5xx        | < 0.5% of `/api/auth/*` requests                   | Vercel status on `/api/auth/*`; Sentry          |
| Sign-in p95           | < 1500 ms (credentials authorize + session cookie) | Vercel latency `/api/auth/callback/credentials` |
| Register 5xx          | < 0.5% of `POST /api/auth/register`                | Vercel + pino `apiError`                        |
| False “invalid login” | No incident of valid users systematically rejected | Support tickets + Sentry `AuthError`            |

Invalid email/password (`result.error` → “Invalid email or password”) is **user error**, not burn. `AuthError` JSON 500 from `apps/web/app/api/auth/[...nextauth]/route.ts` **is** burn.

**CoS-APPROVED (B) auth 5xx:** < 0.5%. Owner may revise to A 1.0% or C 0.1%.

**CoS-APPROVED (B) auth p95:** < 1500 ms. Owner may revise to A 3000 ms or C 800 ms.

---

## 5. Checkout SLO

Checkout is **not fully launched** as of this draft (`ProPricing` still routes paid-plan users to `/auth/signup?callbackUrl=/pricing`). Stripe checkout + webhook lifecycle is a parallel billing track. These numbers apply **when** hosted checkout is live. Do not call Stripe, create sessions, or take payment from this document.

Intended paths (names only; do not implement here): checkout session create API, Stripe Checkout redirect, success return URL, `POST /api/webhooks/stripe` (documented in `docs/API.md`).

| Indicator                      | **CoS-APPROVED** target                   | **MEASURE** (once live)                                   |
| ------------------------------ | ----------------------------------------- | --------------------------------------------------------- |
| Checkout session create 2xx    | ≥ 99.5% of attempts excluding user cancel | pino event `billing.checkout.created` / `.failed`         |
| Time to Stripe-hosted checkout | p95 < 3 s                                 | Vercel latency on checkout route                          |
| Payment → entitlement write    | p95 < 60 s                                | webhook `billing.entitlement.updated` minus checkout time |
| User-cancel / 3DS abandon      | excluded from availability                | Stripe session status `expired` / `canceled` (Dashboard)  |

**CoS-APPROVED (B) checkout success:** ≥ 99.5%. Owner may revise to A 99.0% or C 99.9%.

**CoS-APPROVED (B) payment-to-entitlement:** p95 < 60 s. Owner may revise to A 120 s or C 15 s.

**CoS-APPROVED (A) checkout go-live:** these checkout SLOs are **dormant** until the billing owner declares hosted checkout live. Do not page on checkout/webhook SLO burn while signup-only. Owner may revise to B immediate (will false-alert).

---

## 6. Webhook processing SLO

Intended endpoint: `POST /api/webhooks/stripe` with header `stripe-signature`. Stripe retries non-2xx. Idempotency on event id is required so retries never double-charge or double-grant.

| Indicator                   | **CoS-APPROVED** target                       | **MEASURE** (once live)                                  |
| --------------------------- | --------------------------------------------- | -------------------------------------------------------- |
| HTTP ACK 2xx                | p95 < 5 s from request start                  | Vercel latency `/api/webhooks/stripe`                    |
| Event → entitlement persist | p95 < 30 s                                    | pino `billing.webhook.received` → `.entitlement.updated` |
| Signature verify failures   | < 5 events / 15 min in steady state           | pino `billing.webhook.failed` reason=`signature`         |
| Duplicate delivery          | 0 double charges; 0 double entitlement grants | Stripe event id vs User row; Stripe Dashboard            |
| ACK 5xx / timeout           | < 1% of deliveries                            | Vercel 5xx on webhook route; Stripe webhook log          |

Do not log raw payloads, signatures, or secret names’ **values**. Log Stripe **event id** and **event type** only.

Webhook SLOs follow checkout go-live **A** (dormant until billing is live).

**CoS-APPROVED (B) webhook ACK:** p95 < 5 s. Owner may revise to A 10 s or C 2 s.

**CoS-APPROVED (B) webhook persist:** p95 < 30 s. Owner may revise to A 60 s or C 10 s.

---

## 7. Proposed pino event names (billing path, when it lands)

Existing logger: `apps/web/lib/logger.ts` — `logError` / `logInfo` / `logWarn`. Production = JSON to Vercel Runtime Logs. `handleApiError` already sets `apiError: true`.

**PROPOSED** structured `event` field for the billing job to emit (do not implement in this PR):

| `event`                        | When                                 | Allowed fields (ids only)  |
| ------------------------------ | ------------------------------------ | -------------------------- |
| `billing.checkout.created`     | Checkout session created             | `userId`, `sessionId`      |
| `billing.checkout.failed`      | Session create threw                 | `userId`, `code`           |
| `billing.webhook.received`     | Request accepted, before verify      | `stripeEventId`, `type`    |
| `billing.webhook.verified`     | Signature OK                         | `stripeEventId`, `type`    |
| `billing.webhook.failed`       | Verify or handler error              | `stripeEventId`, `reason`  |
| `billing.webhook.duplicate`    | Idempotent skip                      | `stripeEventId`            |
| `billing.entitlement.updated`  | `subscriptionStatus` / dates written | `userId`, `status`, `plan` |
| `billing.entitlement.mismatch` | Stripe vs User row disagree          | `userId`, `stripeEventId`  |
| `auth.signin.failed`           | Handler 500, not bad password        | `code`                     |
| `auth.session.error`           | JWT/session exception                | `code`                     |

Never log: passwords, `AUTH_SECRET`, `DATABASE_URL`, Stripe secret keys, webhook signing secrets, full `stripe-signature` header, card numbers, PII beyond `userId`.

---

## 8. Alerts — names only (NOT LIVE)

Create in **Sentry Alerts** for the project bound to `NEXT_PUBLIC_SENTRY_DSN`. Do not create them in this PR. Thresholds below match **CoS-approved** SLOs; alert wiring is still **NOT LIVE**.

| Alert name                      | Condition (CoS-aligned, **NOT LIVE**)                                          | Maps to          |
| ------------------------------- | ------------------------------------------------------------------------------ | ---------------- |
| `paid-launch-web-error-rate`    | Issue volume on production > 20 events / 10 min                                | Web 5xx          |
| `paid-launch-web-new-issue`     | First seen high-priority issue on `prod`                                       | Web              |
| `paid-launch-auth-5xx`          | Filter `url` contains `/api/auth` or message `AuthError`, > 5 / 10 min         | Auth             |
| `paid-launch-checkout-errors`   | Tag `event:billing.checkout.failed` or checkout route 5xx, any in 5 min        | Checkout         |
| `paid-launch-webhook-errors`    | Tag `event:billing.webhook.failed` or `/api/webhooks/stripe` 5xx, > 3 / 10 min | Webhooks         |
| `paid-launch-webhook-signature` | `billing.webhook.failed` reason=`signature`, > 5 / 15 min                      | Secrets mismatch |
| `paid-launch-entitlement-drift` | `billing.entitlement.mismatch`, any                                            | Entitlement      |
| `paid-launch-db-unreachable`    | Prisma / `DATABASE_URL` connection errors, > 3 / 5 min                         | DB               |

**Vercel** (Observability → Alerts), names only:

| Alert name                    | Condition (CoS-aligned, **NOT LIVE**)        |
| ----------------------------- | -------------------------------------------- |
| `vercel-kosedge-ping-down`    | `/api/ping` not 200 for 2 consecutive checks |
| `vercel-kosedge-function-5xx` | Function 5xx rate > 1% for 10 min            |
| `vercel-kosedge-auth-p95`     | `/api/auth/*` p95 > 1500 ms for 10 min       |
| `vercel-kosedge-webhook-p95`  | `/api/webhooks/stripe` p95 > 5 s for 10 min  |

**Pino / Vercel log saved queries** (Runtime Logs filter strings, names only):

| Query name                    | Filter (field names)                 |
| ----------------------------- | ------------------------------------ |
| `pino-api-errors`             | `apiError:true` `level:ERROR`        |
| `pino-billing-webhook-failed` | `event:billing.webhook.failed`       |
| `pino-entitlement-mismatch`   | `event:billing.entitlement.mismatch` |
| `pino-auth-session-error`     | `event:auth.session.error`           |

**CoS-APPROVED (A) paging:** Sentry + Vercel **email the owner** only. Do **not** post to Slack or any other channel from this packet. Owner may revise to B Slack (needs a webhook URL env **name** later) or C no pages until checkout is live.

---

## 9. Dashboards — names only (NOT LIVE)

Use existing Sentry and Vercel UIs. Do not add a third vendor.

| Dashboard name                   | Where  | Widgets (names)                                                                   |
| -------------------------------- | ------ | --------------------------------------------------------------------------------- |
| `Paid Launch — Web`              | Sentry | Error count, affected users, `/api/ping` transactions, `/` transactions           |
| `Paid Launch — Auth`             | Sentry | `/api/auth/*` transactions, `AuthError` issues, register 4xx vs 5xx               |
| `Paid Launch — Checkout`         | Sentry | checkout route transactions, `billing.checkout.*` (when tagged)                   |
| `Paid Launch — Webhooks`         | Sentry | `/api/webhooks/stripe` transactions, `billing.webhook.*`, `billing.entitlement.*` |
| `kosedge production overview`    | Vercel | Invocations, error rate, p75/p95 duration, top paths                              |
| `kosedge runtime logs — billing` | Vercel | Saved view: `event:billing.` prefix                                               |

Sentry **Performance** (tracesSampleRate 0.1 in production) and **Replays** (errors 100%, sessions 10%, text masked) already exist in SDK config. Do not raise sample rates in this PR.

---

## 10. Health probe contract (this PR)

`GET /api/ping` is the public check:

- **200** JSON `{ "ok": true, "ts": <number> }`
- No other keys (no env, DB status, versions that embed secrets, stack traces)
- `force-dynamic` — not a cached 200 from a dead deploy
- Covered by unit test `apps/web/__tests__/api/ping.test.ts`

Do **not** scrape production from CI in this PR. Do **not** hit Stripe. Do **not** hit Railway.

---

## 11. Decision log — CoS-approved, owner may revise

Recorded 2026-12-31 by Chief of Staff. Status: **CoS-approved targets, owner may revise.**

| Decision              | Choices                              | Pick | Date       | Initials |
| --------------------- | ------------------------------------ | ---- | ---------- | -------- |
| Error-budget window   | A month / B 30d / C week             | B    | 2026-12-31 | CoS      |
| 429 policy            | A ignore single-IP / B multi-IP burn | A    | 2026-12-31 | CoS      |
| Web availability      | A 99.5 / B 99.9 / C 99.95            | B    | 2026-12-31 | CoS      |
| Web 5xx               | A 2% / B 1% / C 0.5%                 | B    | 2026-12-31 | CoS      |
| Auth 5xx              | A 1% / B 0.5% / C 0.1%               | B    | 2026-12-31 | CoS      |
| Auth p95              | A 3s / B 1.5s / C 0.8s               | B    | 2026-12-31 | CoS      |
| Checkout success      | A 99 / B 99.5 / C 99.9               | B    | 2026-12-31 | CoS      |
| Payment → entitlement | A 120s / B 60s / C 15s               | B    | 2026-12-31 | CoS      |
| Checkout go-live      | A dormant / B immediate              | A    | 2026-12-31 | CoS      |
| Webhook ACK p95       | A 10s / B 5s / C 2s                  | B    | 2026-12-31 | CoS      |
| Webhook persist p95   | A 60s / B 30s / C 10s                | B    | 2026-12-31 | CoS      |
| Paging                | A email owner / B Slack / C none     | A    | 2026-12-31 | CoS      |

Companion runbook: [`docs/runbooks/PAID_LAUNCH_INCIDENT_ROLLBACK_20261231.md`](../runbooks/PAID_LAUNCH_INCIDENT_ROLLBACK_20261231.md).

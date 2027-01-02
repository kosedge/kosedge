# Prelaunch security review packet — 2026-12-31

**Status:** DRAFT — names only. Not authorization to rotate, restore, deploy, or CLEAR.

**Assembled from:** `docs/security/CREDENTIAL_ROTATION_CHECKLIST.md`,
`docs/security/CONTROLLED_RESTORATION_CHECKLIST.md`, plus billing items for
the paid-subscription launch.

**Base SHA:** `b0dcedfd` (`deploy-vercel`, PR #718 merged). Railway api /
worker / beat remain **deliberately offline**.

This packet does **not** read, print, copy, or rewrite real secrets, Railway
variables, Vercel env, `.env`, `odds-api-keys.ts`, crontab, or key files.
Presence of any named credential in production is **unverified** until a
separately authorized names-only RO check (G5).

---

## Rotation remains Ryan's decision

**Credential rotation remains Ryan's decision.** This packet is a checklist
and an inventory of **names**. It is not a CLEAR.

Ryan written authorization is required before any rotation step. Each
rotation CLEAR must name the **secret**, **window**, and **rollback owner**.
ADD116: never redeploy an artifact built with an exposed credential — fresh
build from a clean SHA after any exposure.

PR #677 redacts Odds keys in logs; it does not rotate.

---

## Standing locks (unchanged by this packet)

- Railway: model-service / api / worker / beat remain offline
- Coming Soon ON (`NFL_EDGE_BOARD_PUBLIC_ENABLED = false`,
  `CFB_EDGE_BOARD_PUBLIC_ENABLED = false`)
- NFL NO-GO · CERT = 0
- No spending, no paid Odds, no sealed-season reads
- No Vercel/Railway env writes from this draft
- Draft PRs stay draft unless Ryan marks ready / merges

---

## 1. Credential inventory (names only)

Owner for every production credential: **Ryan (Kos Edge Analytics)**.
Rotation prerequisite for every row: **Ryan written CLEAR naming the
secret, window, and rollback owner**; dual-write / overlap if callers cannot
atomically switch; fail-closed if a side is missed (503/401, not 200);
retire the old value; record name + timestamp (not the value) in the ops
register; ADD116 fresh build if the old value was ever in a built artifact.

Do not open values to confirm presence.

### 1.1 Core app / gate secrets

| Name                  | Owner                                                                                                                               | Blast radius                                                                                                                                                                                                                 | Rotation prerequisite                                                                                                     |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `INTERNAL_API_SECRET` | Ryan. Stored on Vercel (`apps/web`) and Railway model-service **api** (and worker if HTTP ops are used). Header `x-kosedge-secret`. | Every non-`GET /health` model-service route (C10 default-deny). Web BFF `/today`, entitled assemble, and server-side model-service fetches. Unset → 503; mismatch → 401. Must be **identical** across api + Vercel + worker. | Dual-write on Vercel **and** Railway before retiring the old value. Confirm fail-closed. Do not log the new value.        |
| `AUTH_SECRET`         | Ryan. Vercel / NextAuth (Auth.js v5). Schema min 32 chars (`apps/web/lib/config/env.ts`).                                           | Signs JWT sessions. Compromise ⇒ session mint/forge for all users. Rotation invalidates existing sessions.                                                                                                                   | Generate out-of-band; update Vercel; expect all users to re-auth. Do not ship a build that logged the old value (ADD116). |
| `CRON_SECRET`         | Ryan. Vercel cron Bearer for `/api/cron/*` (warm-page-data, `apps/web/vercel.json`).                                                | Anyone with the Bearer can hit cron routes (CDN warm). Production fail-closed if unset (`authorizeCron`).                                                                                                                    | Update Vercel env and confirm cron Authorization header still matches. Constant-time compare (`secretsEqual`).            |
| `OPEN_ACCESS_PREVIEW` | Ryan. Server-only Pro override.                                                                                                     | Exact `"true"` (trim, case-insensitive) grants Pro to everyone. Unset / aliases fail-closed. `NEXT_PUBLIC_OPEN_ACCESS_PREVIEW` is UI-only and **must not** grant server Pro.                                                 | Not a cryptographic secret; treat as a launch flag. Keep unset/false for paid launch unless Ryan CLEARs a preview window. |

### 1.2 Data stores (URLs embed passwords)

| Name                    | Owner                                                                                                                                                                                           | Blast radius                                                                            | Rotation prerequisite                                                                                                                                                                                                                  |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`          | Ryan. Vercel web + Railway api/worker/beat. Password lives **inside** the URL. Platform may also inject `PGHOST` / `PGUSER` / `PGPASSWORD` / `PGPORT` / `PGDATABASE` (names only; do not open). | All user, session, subscription, and warehouse rows. Full read/write of Postgres.       | Rotate DB password in Railway Postgres, then update every consumer URL **without** logging. Confirm web + api fail-closed on auth errors. Record Postgres **public TCP proxy** status (record only; no Railway calls from this draft). |
| `REDIS_URL`             | Ryan. Vercel (rate-limit / cache) and Railway worker/beat. Password may be inside the URL.                                                                                                      | Rate-limit state, cache, Celery broker if `CELERY_BROKER_URL` is unset.                 | Rotate Redis password; update Vercel + Railway. Broker URLs must be redacted in `/health/celery` (`redact_broker_url`).                                                                                                                |
| `CELERY_BROKER_URL`     | Ryan. Railway worker + beat. Falls back to `REDIS_URL`.                                                                                                                                         | Enqueue / steal Celery tasks (odds pulls, remats). Paid Odds spend if beat is restored. | Same as Redis. Paid pulls must stay paused by default on any worker/beat restart.                                                                                                                                                      |
| `CELERY_RESULT_BACKEND` | Ryan. Railway worker. Falls back to `REDIS_URL`.                                                                                                                                                | Task result store.                                                                      | Rotate with Redis.                                                                                                                                                                                                                     |

### 1.3 Odds API (paid; no live pulls from this draft)

| Name                     | Owner                                                                                               | Blast radius                                                      | Rotation prerequisite                                                                                                           |
| ------------------------ | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `ODDS_API_KEY`           | Ryan. Vercel web + Railway model-service (same The Odds API account).                               | Live odds spend / 401 if deactivated. Fair-lines Current overlay. | Rotate in vendor dashboard, then Vercel + Railway together. **No paid pulls** to validate. Log redaction (PR #677) must remain. |
| `ODDS_API_KEY_BACKUP`    | Ryan. Fallback key.                                                                                 | Same account credits if primary is exhausted or revoked.          | Rotate independently of primary; keep one live during overlap.                                                                  |
| `ODDS_WIDGET_ACCESS_KEY` | Ryan. Server-only widget embed (`ODDS_WIDGET_ACCESS_KEY` in env schema). Never sent to the browser. | Widget embed impersonation.                                       | Rotate in The Odds API widget settings; update Vercel server env only.                                                          |
| `ODDS_API_KEY_ACTIVE`    | Ryan. Mode selector (`auto` / `primary` / `backup`). Not a key value.                               | Chooses which named key is used. `embedded` is retired.           | Not a rotation; confirm it is not `embedded`.                                                                                   |

Do **not** open `odds-api-keys.ts`. Embedded fallback is retired.

### 1.4 OAuth (if configured)

Google / GitHub providers are **commented out** in `apps/web/lib/auth/config.ts`.
Inventory the names anyway; rotate only if present.

| Name                   | Owner                             | Blast radius                                                         | Rotation prerequisite                                                                                    |
| ---------------------- | --------------------------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `GOOGLE_CLIENT_ID`     | Ryan / Google Cloud OAuth client. | Identifies the OAuth app (not a secret).                             | Recreate client in Google Cloud if the secret is rotated.                                                |
| `GOOGLE_CLIENT_SECRET` | Ryan.                             | Account linking / sign-in as any Google user who authorizes the app. | Rotate in Google Cloud + Vercel. Providers are currently commented out — confirm unused before skipping. |
| `GITHUB_CLIENT_ID`     | Ryan / GitHub OAuth app.          | Identifies the OAuth app.                                            | Recreate GitHub OAuth app if needed.                                                                     |
| `GITHUB_CLIENT_SECRET` | Ryan.                             | Same as Google client secret for GitHub identities.                  | Rotate in GitHub Developer Settings + Vercel.                                                            |

### 1.5 Observability / vendor tokens

| Name                     | Owner                                                     | Blast radius                                                  | Rotation prerequisite                                                  |
| ------------------------ | --------------------------------------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `NEXT_PUBLIC_SENTRY_DSN` | Ryan. Build-inlined public DSN.                           | Event injection into the Sentry project (not full org admin). | Rotate DSN in Sentry; new web build required.                          |
| `SENTRY_AUTH_TOKEN`      | Ryan. CI / release upload.                                | Source map upload, project write.                             | Rotate in Sentry + Vercel / GitHub Actions.                            |
| `NFL_ALERT_WEBHOOK_URL`  | Ryan. Slack-style inbound webhook name in `.env.example`. | Post to the ops channel.                                      | Rotate webhook in Slack + env. **This packet does not post to Slack.** |
| `OPS_ALERT_WEBHOOK_URL`  | Ryan. Same class as NFL alerts.                           | Post to ops.                                                  | Same as above.                                                         |

### 1.6 GitHub Actions / Railway deploy (C10)

| Name                                                                                                                     | Owner                                                   | Blast radius                                                                                                                                               | Rotation prerequisite                                                                                                                |
| ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `RAILWAY_TOKEN`                                                                                                          | Ryan. GitHub Actions secret for `deploy-railway.yml`.   | `railway up` of api/worker/beat **if** dispatch + `confirm_c10_clear=CLEAR` + `confirm_services=api,worker,beat`. Trailing newline → header parse failure. | Rotate in Railway project `brave-art` + GitHub. Any dispatch with CLEAR is itself a Ryan decision. This draft does **not** dispatch. |
| `RAILWAY_PROJECT_ID` / `RAILWAY_ENVIRONMENT` / `RAILWAY_SERVICE_API` / `RAILWAY_SERVICE_WORKER` / `RAILWAY_SERVICE_BEAT` | Ryan. Optional GitHub secrets / workflow env **names**. | Scopes which Railway objects a token can touch.                                                                                                            | Not credentials; record names. Do not call Railway.                                                                                  |
| Old model-service **deploy hook** (`.github/workflows/deploy.yml`, `main` / `v*` only)                                   | Ryan. Hook liveness UNKNOWN.                            | Could roll a model-service image outside C10 dispatch.                                                                                                     | Record status only. Do not probe. Confirm merge of this packet cannot `railway up`.                                                  |

### 1.7 Other named vendor / ops keys (source names; presence unverified)

Rotate only if Ryan confirms they are in production. Names from
`apps/web/.env.example` and in-repo callers — **no values opened**.

| Name                                                                              | Owner                                     | Blast radius                                        | Rotation prerequisite                                               |
| --------------------------------------------------------------------------------- | ----------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------- |
| `CFBD_API_KEY` / `CFBD_KEY`                                                       | Ryan. CollegeFootballData.                | CFB roster / schedule pulls (paid or quota).        | Vendor rotate + env. No live pulls from this draft.                 |
| `KENPOM_API_KEY`                                                                  | Ryan.                                     | KenPom ratings ingest.                              | Vendor rotate + env.                                                |
| `SPORTSDATA_API_KEY` / `SPORTSDATA_REPLAY_KEY`                                    | Ryan.                                     | SportsDataIO CBB / replay.                          | Vendor rotate + env.                                                |
| `VISUAL_CROSSING_API_KEY` / `VISUALCROSSING_API_KEY`                              | Ryan. Optional weather.                   | Visual Crossing quota.                              | Vendor rotate + Railway model-service.                              |
| `FUTURE_API_KEY`                                                                  | Ryan. Placeholder name in `.env.example`. | UNKNOWN until Ryan says what it binds.              | Confirm unused or rotate.                                           |
| `NFL_COM_BEARER_TOKEN`                                                            | Ryan.                                     | NFL.com API session.                                | Rotate with NFL.com client credentials.                             |
| `NFL_COM_CLIENT_ID`                                                               | Ryan.                                     | Identifies NFL.com client.                          | Recreate client if secret rotates.                                  |
| `NFL_COM_CLIENT_KEY` / `NFL_COM_CLIENT_SECRET` / `NFL_COM_DEVICE_ID`              | Ryan.                                     | NFL.com auth material.                              | Rotate as a set.                                                    |
| `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` / `AWS_ENDPOINT_URL` / `AWS_REGION` | Ryan. R2/S3-compatible.                   | Object store read/write (NCAAM hydrate, DR remote). | Rotate access key in Cloudflare R2 / AWS; update env pair together. |
| `R2_ACCESS_KEY_ID` / `R2_ACCOUNT_ID` / `CF_ACCOUNT_ID`                            | Ryan. Cloudflare R2 aliases.              | Same blast as AWS pair for R2.                      | Rotate with R2 API token.                                           |
| `NFL_DR_REMOTE_URI`                                                               | Ryan. URI name (may embed credentials).   | DR backup destination.                              | Treat URI as secret if it has a key; rotate storage creds first.    |

### 1.8 Local / operator material (F-4; t5896u)

| Name                                      | Owner                                                          | Blast radius                                                                    | Rotation prerequisite                                                                                                     |
| ----------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Crontab or local plaintext key (F-4)      | Ryan / operator laptops. **Do not open crontab or key files.** | UNKNOWN until Ryan inventories names. Out-of-repo callers are UNKNOWN (C10 G3). | Ryan inventories **names only**. Any plaintext copy is retired as part of the same CLEAR as the matching production name. |
| Embedded Odds key file `odds-api-keys.ts` | Ryan. **Do not open.**                                         | Retired embedded fallback; leftover value would be a second live key.           | Confirm file is not loaded; rotate vendor keys if it ever held a live value.                                              |

### 1.9 Billing — Stripe (canonical names; not yet in env schema)

No `stripe` package in `pnpm-lock.yaml`. No `STRIPE_*` names in
`apps/web/lib/config/env.ts`. `docs/API.md` documents a **future**
`POST /api/webhooks/stripe` that verifies header `stripe-signature`.
Prisma `User` has `subscriptionStatus` / `subscriptionPlan` /
`subscriptionStart` / `subscriptionEnd` — no Stripe customer id column
yet. Parallel billing work owns implementation; this packet **names only**.

| Name                                                                                | Owner                                                                                                                                                                  | Blast radius                                                                                                                         | Rotation prerequisite                                                                                                                                         |
| ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `STRIPE_SECRET_KEY`                                                                 | Ryan. Stripe Dashboard → API keys (secret). **Server-only** on Vercel. Never `NEXT_PUBLIC_*`. Not needed on Railway unless a model-service path charges (it must not). | Create customers, PaymentIntents, subscriptions, refunds. Full charge authority for the Stripe account.                              | Rotate in Stripe Dashboard (roll key). Update Vercel server env only. Dual-write if in-flight requests overlap. Never log. ADD116 if a build ever inlined it. |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`                                                | Ryan. Stripe publishable key. The **only** Stripe credential allowed in the browser bundle.                                                                            | Client-side Stripe.js / Checkout. Cannot charge alone; can be restricted by domain in Dashboard.                                     | Rotate publishable key in Stripe + new web build (build-inlined).                                                                                             |
| `STRIPE_WEBHOOK_SECRET`                                                             | Ryan. Stripe webhook **signing secret** (`whsec_…` class). Endpoint: `POST /api/webhooks/stripe`. Header: `stripe-signature`.                                          | Forgery of `customer.subscription.*`, `invoice.*`, `checkout.session.completed` — attacker could grant or revoke Pro without paying. | Rotate by creating a new webhook endpoint or rolling the signing secret in Dashboard; update Vercel; verify signatures fail-closed on mismatch.               |
| `STRIPE_RESTRICTED_KEY` (optional least-privilege stand-in for `STRIPE_SECRET_KEY`) | Ryan. Stripe restricted key with charges / customers / subscriptions / webhook-endpoints scopes only.                                                                  | Same product surface, narrower Dashboard ACL (no Connect, no file exports, no other products).                                       | Prefer this over a full secret key for the web runtime. Rotate like `STRIPE_SECRET_KEY`.                                                                      |

Test vs live: `sk_test_` / `pk_test_` / `whsec_` test endpoint vs live.
**Owner decision:** live keys are a Ryan CLEAR. This packet does not
purchase, create customers, or call Stripe.

---

## 2. Least privilege (billing + existing gates)

- **Stripe secret** stays on Vercel server env. Not in `NEXT_PUBLIC_*`, not
  in client components, not on Railway api/worker/beat, not in checkout
  query strings, not in Sentry breadcrumbs.
- **Stripe publishable** is the only client-visible payment credential.
  Restrict by website domain in Stripe Dashboard.
- **Webhook signing secret** is used only by `POST /api/webhooks/stripe`.
  Do not share it with cron, model-service, or browser.
- Prefer `STRIPE_RESTRICTED_KEY` (charges/customers/subscriptions only)
  over a full secret key for the web runtime.
- **C10:** `INTERNAL_API_SECRET` on model-service; public allowlist is
  exact `GET /health` only. Docs/OpenAPI off in production
  (`KOSEDGE_ENABLE_DOCS` ignored when `KOSEDGE_ENV` /
  `RAILWAY_ENVIRONMENT` is production).
- **Coming Soon flags** stay false. `OPEN_ACCESS_PREVIEW` stays unset
  unless Ryan CLEARs a preview window.
- **Odds keys** on the services that pull odds (Railway) and the web
  overlay; widget key server-only.
- **Postgres:** app role should not be a superuser; public TCP proxy
  status is a record-only item (see restoration §5).
- **GitHub `RAILWAY_TOKEN`:** project token, not account token; C10
  dispatch + CLEAR still required.

---

## 3. Logging redaction

### 3.1 In place (do not regress)

- PR #677 — Odds API query credentials (`apiKey` / `api_key`) via
  `services/model-service/src/logging_sanitize.py`
  (`OddsCredentialLogFilter`). Installed on root + Celery loggers.
- `redact_broker_url` — Celery `/health` broker/backend passwords.
- NFL route `_redact_odds_api_error` strips key material from
  `odds_feed_error`.
- Gate B: constant-time compare; do not log `INTERNAL_API_SECRET` or
  `CRON_SECRET` on mismatch.

### 3.2 Payment data (required before live Stripe)

Web `apps/web/lib/logger.ts` (pino) has **no** `redact` paths today.
Before live keys:

- [ ] Never log PAN, CVC, bank account, raw `stripe-signature`,
      `STRIPE_SECRET_KEY`, or `STRIPE_WEBHOOK_SECRET`.
- [ ] Webhook handler logs **event id + type** only, not the full
      Stripe payload (PII / payment method).
- [ ] Pino `redact` paths for
      `stripe-signature`, `authorization`, `cookie`, `password`,
      `req.headers["stripe-signature"]`, `STRIPE_SECRET_KEY`,
      `STRIPE_WEBHOOK_SECRET`.
- [ ] Sentry: strip payment headers and Stripe env names from
      request data (`sendDefaultPii` off).
- [ ] Do not put Stripe objects on `odds_feed_error` or Celery traces.

### 3.3 Confirm

- [ ] Log redaction (PR #677) still in place
- [ ] Payment redaction merged before first live webhook

---

## 4. Session security

Source: `apps/web/lib/auth/config.ts`, `config.edge.ts`, `lib/auth/index.ts`,
`lib/auth/pro.ts`, `lib/auth/secret-compare.ts`, `lib/security/headers.ts`,
`lib/security/rate-limit.ts`. Auth.js v5 (`next-auth@5.0.0-beta.30` in
`pnpm-lock.yaml`).

| Control          | Current (names / behavior only)                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Launch check                                                                                                                                                                                                                 |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Session strategy | JWT (`session.strategy: "jwt"`). Prisma `Session` table exists but is unused.                                                                                                                                                                                                                                                                                                                                                                                                                        | Confirm JWT is intended for paid launch (stateless; revoke = rotate `AUTH_SECRET` or wait expiry).                                                                                                                           |
| Cookie flags     | Explicit in Node `auth/config.ts`: sessionToken `httpOnly` + `sameSite: "lax"`; callbackUrl and csrfToken `sameSite: "lax"`. Auth.js still applies `Secure` / `__Secure-` on HTTPS.                                                                                                                                                                                                                                                                                                                  | Record production cookie name/flags from a **non-secret** response header review (Set-Cookie attribute names only).                                                                                                          |
| `trustHost`      | `trustHost: true` in Node config. `AUTH_TRUST_HOST` named in `.env.example`.                                                                                                                                                                                                                                                                                                                                                                                                                         | Required behind Vercel proxy so session JSON is not HTML. Keep true on www.                                                                                                                                                  |
| `AUTH_SECRET`    | Min 32 chars. Signs JWTs.                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Rotate is Ryan's decision; rotation logs everyone out.                                                                                                                                                                       |
| Password hashing | bcryptjs **12 rounds** on `POST /api/auth/register`.                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Keep ≥12.                                                                                                                                                                                                                    |
| CSRF             | NextAuth built-in for sign-in. Account `/api/account/data-request` POST/GET allow only **configured** origins (canonical site/auth URL; Vercel preview hosts when `VERCEL_ENV` is not production; `http://localhost` in development). Do not trust `Host` / `X-Forwarded-Host`. Origin `null`/unparsable does not fall back to Referer. Reject `Sec-Fetch-Site` cross-site / same-site. Delete requires password reauth and 5/user + 20/IP per 15 minutes before bcrypt. Fulfillment stays disabled. | Keep NextAuth CSRF. Keep data-request origin + reauth checks.                                                                                                                                                                |
| Secret compare   | `secretsEqual` / `timingSafeEqual` for `INTERNAL_API_SECRET` and `CRON_SECRET`. Never `===`.                                                                                                                                                                                                                                                                                                                                                                                                         | Keep.                                                                                                                                                                                                                        |
| Pro entitlement  | Role `PRO`/`ADMIN` or `subscriptionStatus=ACTIVE` with valid `subscriptionEnd`. `OPEN_ACCESS_PREVIEW` exact `"true"` only (PR #676).                                                                                                                                                                                                                                                                                                                                                                 | Paid launch: keep preview **unset**. Stripe webhooks must write subscription columns without opening Pro via the preview flag.                                                                                               |
| Rate limit       | Auth write 10 / 60s; auth read 60 / 60s; Redis if `REDIS_URL` set. Delete reauth: 5 per user and 20 per IP per 15 minutes (in-process; counted before bcrypt).                                                                                                                                                                                                                                                                                                                                       | Confirm Redis on Vercel for multi-instance.                                                                                                                                                                                  |
| Security headers | CSP, `X-Frame-Options: DENY`, nosniff, Referrer-Policy, Permissions-Policy, HSTS in production.                                                                                                                                                                                                                                                                                                                                                                                                      | Stripe.js / Checkout domains may need CSP `script-src` / `connect-src` / `frame-src` additions — names: `https://js.stripe.com`, `https://hooks.stripe.com`, `https://api.stripe.com`. Do not widen CSP until billing lands. |
| Cron             | Vercel `Authorization: Bearer CRON_SECRET`.                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Fail-closed in production if unset.                                                                                                                                                                                          |

---

## 5. Dependency audit summary (lockfile metadata only)

No live `pnpm audit` / paid advisory API from this draft. Versions below
are **resolved lockfile / pin metadata**.

### 5.1 Web (`pnpm-lock.yaml`)

- `lockfileVersion`: **9.0**
- `packageManager`: **pnpm@10.29.2** (root `package.json`)
- **No `stripe` / `@stripe/*` package** in the lockfile
- Resolved security-adjacent versions:
  - `next@16.1.3`
  - `next-auth@5.0.0-beta.30` (specifier `^5.0.0-beta.25`)
  - `react@19.2.3` / `react-dom@19.2.3`
  - `bcryptjs@2.4.3`
  - `@prisma/client@7.4.0` / `prisma@7.4.0`
  - `pg@8.18.0`
  - `ioredis@5.9.3`
  - `pino@9.14.0`
  - `@sentry/nextjs@10.38.0`
  - `zod@4.3.6`
  - `dompurify@3.3.1` / `isomorphic-dompurify@2.36.0`
  - `rate-limiter-flexible` specifier `^5.0.3`

### 5.2 Model-service (`services/model-service/requirements.txt`)

- `fastapi==0.115.0`
- `uvicorn[standard]==0.30.6`
- `celery==5.4.0`
- `redis==5.0.8`
- `python-dotenv==1.0.1`
- `SQLAlchemy==2.0.32`
- `psycopg[binary]==3.2.1`
- `requests==2.32.3`
- `httpx==0.27.2`
- `tenacity==9.0.0`
- `structlog==24.4.0`
- `numpy==2.4.2`
- `scikit-learn==1.9.0`

No Stripe SDK in Python pins.

### 5.3 CI secret scan

`.github/workflows/secret-scan.yml` (Gitleaks) runs on PRs to `main` /
`develop` only — **not** on `deploy-vercel`. Production Gate does not
replace it.

### 5.4 Launch checks (Ryan)

- [ ] Add Stripe packages via a **separate** billing PR; pin in lockfile
      before live keys
- [ ] Re-run advisory review (pnpm audit / pip-audit) as a Ryan-authorized
      step — not done here
- [ ] Confirm `next-auth` stays on a beta line Ryan accepts, or pin a
      stable Auth.js release

---

## 6. Controlled restoration sequence (assembled; do not run)

Each step needs its own authorization. This packet does **not** restore,
merge, deploy, or CLEAR Railway.

### 6.1 Database preservation (separate workstream)

- [ ] Billing / limits check (Hobby invoice questions resolved)
- [ ] Fresh Postgres backup + Redis copy **before** Jan 11, 2027 1:00 PM ET
      backup expiry
- [ ] Off-Railway `pg_dump` verified; Redis inventory only
- [ ] App services stay off

### 6.2 C10 default-deny service guard

- [ ] Implementation independently reviewed (IMV or designated reviewer)
- [ ] Isolated pytest evidence filed (synthetic secrets only)
- [ ] G3 out-of-repo callers recorded (names only)
- [ ] G5 `INTERNAL_API_SECRET` presence confirmed names-only (CLEAR-gated RO)
- [ ] Closure record filed
- [ ] **Separate** merge decision to `deploy-vercel` (not this draft)

### 6.3 Gate B (no waiver on this track)

- [ ] `/today` fail-closed + constant-time compare
- [ ] Assemble entitled + private (no public CDN KEI)
- [ ] KEI JSON / pack not imported by client components
- [ ] Preview / cron secrets fail-closed; `OPEN_ACCESS_PREVIEW` exact
      `"true"` only (PR #676)
- [ ] Coming Soon flags remain false
- [ ] Log redaction (PR #677) still in place
- [ ] Independent review of Gate B
- [ ] Payment log redaction (this packet §3.2) before live Stripe

### 6.4 Deploy isolation re-check

- [ ] `.github/workflows/deploy-railway.yml` still `workflow_dispatch` +
      `confirm_c10_clear=CLEAR` + `confirm_services=api,worker,beat`
- [ ] `deploy.yml` model-service hook status recorded (`main` / `v*` only)
- [ ] Merge of any guard / this packet must **not** `railway up`
      api/worker/beat

### 6.5 Security posture

- [ ] Credential rotation decision at pre-launch review — **Ryan's
      decision**; deferred until that CLEAR
- [ ] Postgres public TCP proxy status recorded (record only)
- [ ] ADD116: no restore of an artifact built with an exposed credential

### 6.6 Beat / worker Odds API

- [ ] Impact assessment delivered and accepted
- [ ] Paid pulls paused by default on any worker/beat restart

### 6.7 IMV sign-off

- [ ] IMV (or designated independent reviewer) signs off on the guard
      **and** the restore record
- [ ] This packet alone is **not** IMV closure

### 6.8 Ryan written restore authorization

Must name:

- [ ] Service(s)
- [ ] Git SHA
- [ ] Time window
- [ ] Rollback owner

Any `deploy-railway.yml` dispatch with `CLEAR` is itself a Ryan decision.

### 6.9 Staged restore (only after 6.1–6.8)

- [ ] Pinned clean build from the authorized SHA
- [ ] Internal only; Coming Soon ON; NFL NO-GO
- [ ] `/health` content assertions (no sensitive write/spend)
- [ ] No publication; no paid Odds unless separately authorized
- [ ] No live Stripe charges unless separately authorized

---

## 7. Rotation procedure (do not run from this draft)

Each item needs its own Ryan written CLEAR naming the secret, window, and
rollback owner:

- [ ] Generate new secret out-of-band (password manager / platform UI)
- [ ] Dual-write / overlap window if callers cannot atomically switch
- [ ] Update Vercel + Railway **without** logging the value
- [ ] Confirm fail-closed behavior if a side is missed (503/401, not 200)
- [ ] Retire the old value
- [ ] Record rotation in the ops register (name + timestamp, not the value)
- [ ] ADD116: fresh build after any exposure; never restore the old artifact

---

## 8. Explicitly out of scope here

- Reading current values
- Railway variable writes or any Railway action
- Vercel env writes
- Odds key rotation
- Postgres password rotation
- Stripe live/test API calls, purchases, customer creates
- Crontab edits
- Opening `.env`, `odds-api-keys.ts`, or key files
- Merging this draft, marking ready, or pushing to `deploy-vercel` / `main`
- Slack posts
- Flipping `NFL_EDGE_BOARD_PUBLIC_ENABLED` or
  `CFB_EDGE_BOARD_PUBLIC_ENABLED`

---

## 9. Owner decisions (exact choices)

Ryan picks one per row. This packet does not pick for him.

| ID  | Decision                                          | Choice A                                                     | Choice B                                                      |
| --- | ------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------- |
| D1  | Rotate production credentials before paid launch? | **ROTATE** — Ryan CLEAR per name, window, rollback owner     | **DEFER** — ship with current values; record date             |
| D2  | Stripe key environment?                           | **TEST-ONLY** until a separate live-key CLEAR                | **LIVE** keys on Vercel at launch                             |
| D3  | Stripe secret form?                               | **RESTRICTED** key (`STRIPE_RESTRICTED_KEY`) for web runtime | **FULL** `STRIPE_SECRET_KEY`                                  |
| D4  | `OPEN_ACCESS_PREVIEW` at paid launch?             | **UNSET / closed** (required for real billing)               | **`"true"`** preview window (Ryan CLEAR)                      |
| D5  | JWT vs database sessions?                         | **KEEP JWT**                                                 | **SWITCH** to Prisma `Session` (revoke-without-secret-rotate) |
| D6  | Postgres public TCP proxy?                        | **RECORD then CLOSE** if open                                | **RECORD then LEAVE** (Ryan accepts exposure)                 |
| D7  | Old model-service deploy hook?                    | **DISABLE** if still live                                    | **LEAVE** (`main`/`v*` only; record)                          |
| D8  | Restore Railway api/worker/beat?                  | **HOLD** (current)                                           | **RESTORE** only with service + SHA + window + rollback owner |
| D9  | Paid Odds on worker/beat restart?                 | **PAUSED by default** (required)                             | **ENABLE** only with separate spend CLEAR                     |
| D10 | Coming Soon / NFL NO-GO?                          | **KEEP false / NO-GO**                                       | **UN-GATE** only with Ryan/CoS CLEAR (not this packet)        |

**Default of this packet:** D1–D10 are unanswered. Rotation remains Ryan's
decision (D1). No choice above is implied by assembling this checklist.

# C10 default-deny service guard (draft lane)

Draft-only documentation for the model-service default-deny envelope.
This file is **not** a restore authorization and **not** an IMV closure.

## Public allowlist

Exact path only:

- `GET /health` — liveness. Returns `status`, `service`, deploy identity
  (`git_sha`, Railway ids, `process_type`). No write or Odds spend.
  Subpaths (`/health/db`, `/health/celery`, readiness, prometheus) are
  **not** public.

Every other HTTP route, including all `/api/jobs/*` and `/docs` /
`/redoc` / `/openapi.json`, requires header `x-kosedge-secret` matching
`INTERNAL_API_SECRET` (constant-time). Unset/empty secret → **503**.
Mismatch/missing header → **401**.

## Docs / OpenAPI

Disabled unless `KOSEDGE_ENABLE_DOCS` is `1`/`true`/`yes` **and** the
environment is not production (`KOSEDGE_ENV` / `RAILWAY_ENVIRONMENT`).
Production never serves interactive docs even if the flag is set.

## G3 — non-repo callers (UNKNOWN; not invented)

In-repo HTTP callers updated on this branch:

- `scripts/nfl/*.sh` job triggers (fail closed if `INTERNAL_API_SECRET` unset)
- `apps/web` server-side model-service fetches (send `x-kosedge-secret` when
  the web secret is configured)
- `scripts/ci/production-smoke.sh` — `/health` stays unauthenticated;
  `/cfb/season-engine/status` requires the header after restore

Not in this repo (Platform Reliability / Ryan; names only; no secret reads):

- Railway beat/worker — in-repo beat schedules **Celery tasks**, not HTTP
  `/api/jobs/*`. Any out-of-repo cron hitting HTTP jobs is **UNKNOWN**.
- Operator laptops, Cursor/agent curls, saved Mac runbooks
- Vercel → Railway `MODEL_SERVICE_URL` (web BFF already sends the header
  when `INTERNAL_API_SECRET` is set on Vercel)
- `.github/workflows/deploy.yml` model-service deploy hook (push to `main` /
  `v*` only; not `deploy-vercel`) — hook liveness UNKNOWN (no Railway calls)

## G5 — env prerequisite (CLEAR-gated RO; not performed here)

`INTERNAL_API_SECRET` must be set, non-empty, and identical on:

- model-service (api) — required or the process fail-closes 503 on every
  non-`/health` request
- Vercel / `apps/web` — required for `/today` and for entitled-or-secret
  assemble when the caller is not a Pro session
- worker (if HTTP ops are used) — same header contract

This draft **does not read** Railway variables, Vercel env, `.env`, or
`odds-api-keys.ts`. Presence is unverified until a separately authorized
names-only RO check.

Post-merge closure (draft, names only): `docs/security/C10_GATE_B_CLOSURE_20261231.md`.

## What this draft does not do

No merge to `deploy-vercel`. No Railway CLEAR. No restore. No credential
rotation. No live testing against production.

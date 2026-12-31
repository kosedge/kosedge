# Ops dashboard — launch requirement (2026-12-31)

Staff can see system health at a glance before and after launch.

Draft PR only. Not a merge, deploy, or Railway CLEAR.

Slack input taken: keep failed smoke checks visible until a later run is
green; distinguish C10 expected-offline from a verified pass. Railway is
never shown as OK while containment holds.

## Acceptance criteria

| ID  | Criterion                                                                                                                 | Result                                                                                                                      |
| --- | ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| A1  | Staff-only dashboard at `/internal/ops`                                                                                   | **PASS** — `apps/web/app/internal/ops/page.tsx`                                                                             |
| A2  | Same snapshot as JSON at `GET /api/internal/ops`                                                                          | **PASS**                                                                                                                    |
| A3  | Gate is existing ADMIN role (staff). Fail-closed. `OPEN_ACCESS_PREVIEW` does not open it                                  | **PASS** — `lib/auth/staff.ts`                                                                                              |
| A4  | Anonymous → 401 (API) or redirect to sign-in (page)                                                                       | **PASS** — `__tests__/api/internal/ops.test.ts`, page contract                                                              |
| A5  | Pro non-staff → 403                                                                                                       | **PASS**                                                                                                                    |
| A6  | Staff (ADMIN) → 200                                                                                                       | **PASS**                                                                                                                    |
| A7  | Fail closed on auth/DB errors (forbidden, not open)                                                                       | **PASS**                                                                                                                    |
| A8  | Noindex: page metadata + `X-Robots-Tag` + `private, no-store`                                                             | **PASS**                                                                                                                    |
| A9  | Server-side only; no client fetch to model-service                                                                        | **PASS** — `OpsDashboard` has no `use client` / `fetch`                                                                     |
| A10 | No secrets in the payload (secret-shaped keys/values redacted)                                                            | **PASS** — `sanitizeOpsPayload`                                                                                             |
| A11 | Data freshness per sport from existing libraries                                                                          | **PASS** — NFL uses `nfl-data-freshness`; other sports UNKNOWN / not wired                                                  |
| A12 | Model health from existing readiness endpoints                                                                            | **PASS** — NFL production-readiness + CFB season-engine; others UNKNOWN                                                     |
| A13 | Service availability: web ping + Railway. C10 → Railway **OFFLINE-EXPECTED**, never OK even on HTTP 200                   | **PASS** — unit tests in `service-availability.test.ts`                                                                     |
| A14 | Subscription counts from billing tables if PR #722 merged; otherwise "not wired"                                          | **PASS** — ledger detect `stripeWebhookEvent`; mock adapter in tests                                                        |
| A15 | Smoke: latest production-smoke result; failures remain listed                                                             | **PASS**                                                                                                                    |
| A16 | C10 secret-header callers, production-smoke scripts, SEO/sitemap, billing, pricing/legal, account auth, `data/` untouched | **PASS** — this diff stays in `/internal`, `/api/internal/ops`, `lib/ops-dashboard`, `lib/auth/staff.ts`, proxy header hook |
| A17 | `NFL_EDGE_BOARD_PUBLIC_ENABLED` and `CFB_EDGE_BOARD_PUBLIC_ENABLED` stay false                                            | **PASS** — contract test                                                                                                    |
| A18 | No Railway actions, no deploys, no paid API / live Stripe                                                                 | **PASS**                                                                                                                    |

## Panel state logic

States: `OK` / `DEGRADED` / `OFFLINE-EXPECTED` / `UNKNOWN`.

- **C10 holds** (`C10_CONTAINMENT_HOLDS` unset or not `"false"`): Railway-backed freshness, model health, and Railway services are **OFFLINE-EXPECTED**. A live `/health` 200 is ignored. That is containment, not a pass.
- **Web ping** is Vercel www (`SITE_URL` / `AUTH_URL` / `https://www.kosedge.com/api/ping`) and can still be OK.
- **Subscription** is UNKNOWN + "not wired" until PR #722's billing ledger is on the branch.
- **Smoke** reads GitHub Actions `production-smoke.yml` (optional `OPS_GITHUB_TOKEN` / `GITHUB_TOKEN` — names only). Failed check names stay on the panel until a later run is green.

## Tests

- `__tests__/lib/auth/staff.test.ts`
- `__tests__/api/internal/ops.test.ts`
- `__tests__/lib/ops-dashboard/*.test.ts` (c10, freshness, model-health, service-availability, subscription, smoke, sanitize, headers, snapshot, page-contract)

Local evidence on this head:

- Web Vitest: **200 files / 1322 passed**
- Critical-path gate: **7 files / 43 passed** (staff 100%, API route 100%, Railway classifier 92.6% lines)
- `tsc --noEmit` + Next production build: green (`/internal/ops` and `/api/internal/ops` are dynamic)
- Anonymous curl of production `next start`: API **401** + `X-Robots-Tag: noindex`; page Next redirect digest to `/auth/signin?callbackUrl=/internal/ops` + noindex meta

Critical-path gate also runs staff + Railway offline-expected vs pass + API auth.

## Owner choices (exact)

1. **Staff identity** — keep **ADMIN-only**, or add a `STAFF` role / email allowlist later? **Implemented: ADMIN-only.**
2. **C10 dashboard probe** — keep default containment (`C10_CONTAINMENT_HOLDS` unset ⇒ holds), or set `C10_CONTAINMENT_HOLDS=false` on Vercel after a written Railway CLEAR so model-service `/health` can become OK?
3. **robots.txt `/internal`** — PR #724 owns sitemap/robots. After that merges, add `Disallow: /internal`? **This PR uses page metadata + `X-Robots-Tag` only.**
4. **Billing panel** — leave UNKNOWN until #722 merges, or count `User.subscriptionStatus` now without the Stripe ledger? **Implemented: not wired until `stripeWebhookEvent` exists.**
5. **Smoke on Vercel** — leave unauthenticated GitHub public API, or set `OPS_GITHUB_TOKEN` (name only) on Vercel so job-level failures always load?
6. **Sports without a freshness library** (CFB/NBA/MLB/NHL/WNBA/NCAAM) — keep UNKNOWN, or authorize new probes after C10 restore?

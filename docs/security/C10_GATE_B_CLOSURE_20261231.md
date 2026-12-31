# C10 / Gate B post-merge closure — 2026-12-31

Draft-only record. **Do not merge this PR. Do not mark it ready.**
Does not restore Railway. Does not rotate credentials. Does not read
secret **values**. Env vars are named only.

Parent merge: PR #718 → `deploy-vercel` at
`b0dcedfd800c173435b828e9b6d99d80484d6b3f` (2026-12-31).
Vercel production is on that commit. Railway model-service / worker /
beat / Postgres / Redis stay **OFFLINE**.

Contract: `services/model-service/src/ops_auth.py` +
`apps/web/lib/auth/internal-secret.ts`

- Env var **NAME**: `INTERNAL_API_SECRET`
- Header **NAME**: `x-kosedge-secret`
- Unset / empty / whitespace → fail closed (503 on the guard; outbound
  callers in this PR do not send an empty header)
- Mismatch / missing header → 401
- Public allowlist remains exact `GET /health` only

Coming Soon stays ON: `NFL_EDGE_BOARD_PUBLIC_ENABLED = false`,
`CFB_EDGE_BOARD_PUBLIC_ENABLED = false`.

---

## Caller inventory (merged #718 + this closure)

Status is **FIXED** / **DOCUMENTED** / **OPEN**.

### Model-service HTTP callers (in-repo)

| Caller                                                                     | Path                                                                                                                               | Status                                      |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| C10 guard                                                                  | `services/model-service/src/service_guard.py`                                                                                      | FIXED (#718)                                |
| Ops auth helper                                                            | `services/model-service/src/ops_auth.py` (`configured_internal_api_secret`, `outbound_kosedge_secret_headers`)                     | FIXED (#718 + this PR outbound helper)      |
| NFL job scripts                                                            | `scripts/nfl/*.sh` sourcing `scripts/nfl/_internal_api_auth.sh`                                                                    | FIXED (#718)                                |
| Production smoke                                                           | `scripts/ci/production-smoke.sh` — `/health` unauth; engine status sends header when env is set, treats 401/503 as pass when unset | FIXED (#718)                                |
| DepthSot deploy smoke                                                      | `scripts/ci/railway-depth-sot-deploy-smoke.sh`                                                                                     | FIXED (#718; names only)                    |
| Web BFF model-service fetches (fair-lines, edges, season-engine, props, …) | `apps/web/lib/*` send `x-kosedge-secret` **when** `env.INTERNAL_API_SECRET` is set (optional; request still goes)                  | DOCUMENTED (#718; not fail-closed outbound) |
| `fetchNflProductionReadiness`                                              | `apps/web/lib/nfl-production-readiness.ts` → `GET /health/nfl-production-readiness`                                                | **FIXED** (this PR; fail closed)            |
| `fetchNflDataFreshness`                                                    | `apps/web/lib/nfl-data-freshness.ts` → `GET /health/nfl-data-freshness`                                                            | **FIXED** (this PR; fail closed)            |
| KEI NFL export                                                             | `apps/web/scripts/export_kei_lines_nfl.py` → `GET /nfl/fair-lines`                                                                 | **FIXED** (this PR; fail closed)            |
| Camp Desk HTTP remat fallback                                              | `nfl_camp_sot_queue.py` `http_props_layer_remat` → `POST /nfl/ops/rebuild-props-layers`                                            | **FIXED** (this PR; fail closed)            |
| Weekly operate health probe                                                | `scripts/nfl/run_weekly_operate.py` → exact `/health`                                                                              | DOCUMENTED (public allowlist)               |

### Web BFF / Gate B (in-repo)

| Caller                               | Path                                                                    | Status                                                                                                    |
| ------------------------------------ | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `/today` (staff)                     | `app/api/edge-board/[sport]/today/route.ts`, `ncaam/today`              | FIXED (#718; secret-only)                                                                                 |
| Assemble + season-engine APIs        | Pro session **or** internal secret                                      | FIXED (#718)                                                                                              |
| NFL season-engine final smoke        | `scripts/nfl/final_smoke_season_engine.py` → `/api/nfl/season-engine/*` | **FIXED** (this PR: send header when env present; report 401/503 clearly when absent; never empty header) |
| Fair-lines / edges-desk / line-curve | Pro session only — see §3                                               | DOCUMENTED (gating pinned by tests; **access unchanged**)                                                 |

### Device / out of process

| Caller                                               | Path                                                                             | Status                                                        |
| ---------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Android CBB widget                                   | `apps/android-odds-widget/.../OddsWorker.kt` → `GET /api/edge-board/ncaam/today` | **DOCUMENTED** (no secret in APK; TODO comment; design below) |
| Mac launchd / cron hitting model-service or `/today` | not in repo                                                                      | **OPEN** — `UNVERIFIED_EXTERNAL`                              |
| Ad-hoc curls / operator laptops / Cursor agents      | not in repo                                                                      | **OPEN** — `UNVERIFIED_EXTERNAL`                              |
| Uptime monitors (www, `/health`, engine status)      | not in repo                                                                      | **OPEN** — `UNVERIFIED_EXTERNAL`                              |

### G5 value parity

| Check                                                                       | Status                                                                                                           |
| --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Env **NAME** `INTERNAL_API_SECRET` consistent on web + model-service source | FIXED (source scan; this PR)                                                                                     |
| Header **NAME** `x-kosedge-secret` consistent                               | FIXED (source scan; this PR)                                                                                     |
| No `NEXT_PUBLIC_INTERNAL_API_SECRET`                                        | FIXED (already #718; re-pinned)                                                                                  |
| Value identical on Vercel + Railway api/worker                              | **OPEN** — owner's prelaunch security review. This pass does **not** read Railway, Vercel, `.env`, or key files. |

---

## Tests added

Synthetic secrets only (`test-synthetic-secret-not-real`). No live
Railway, no Odds spend, no `.env` reads.

**Vitest (apps/web)**

- `outboundInternalSecretHeaders` fail-closed / never empty —
  `__tests__/lib/auth/internal-secret.test.ts`
- `fetchNflProductionReadiness` fail-closed + sends header —
  `__tests__/lib/nfl-production-readiness.test.ts`
- `fetchNflDataFreshness` fail-closed + sends header —
  `__tests__/lib/nfl-data-freshness.test.ts`
- Pro-gated routes pin **current** gating (Pro session; secret is not a
  bypass) — `__tests__/lib/auth/c10-gate-b-pro-routes.test.ts`
- G5 name scan + widget does not embed the server secret —
  `__tests__/lib/auth/c10-g5-secret-name.test.ts`

**Pytest (model-service / C10 subset)**

- `outbound_kosedge_secret_headers` — `tests/test_ops_auth.py`
- HTTP remat fail-closed + header — `tests/test_nfl_camp_sot_http_remat_auth.py`
- G5 names + smoke header helper — `tests/test_c10_g5_secret_name.py`

Existing C10 pytest (`test_service_guard`, `test_ops_auth`, book / DepthSot
ops) is unchanged in contract. PR Quality Checks now also run the two new
C10 files.

**Local results (this pass)**

- Web vitest main: **191 files, 1265 passed**
- Web vitest critical (`vitest.critical.config.ts`): **4 files, 21 passed**
- C10 pytest subset (ops_auth, service_guard, book/depth-sot ops, HTTP remat
  auth, G5 names): **757 passed**

---

## 3. Pro-gated routes — inventory (access unchanged)

These web routes are **not** on the C10 model-service allowlist; they are
Next.js BFFs. They do **not** call `gateEntitledOrInternalSecret` or
`verifyInternalApiSecret`. A valid `x-kosedge-secret` does **not** grant
access. Tests pin that.

### `GET /api/nfl/fair-lines`

- **Auth path:** Pro session via `getProAccessState()` → 401
  `Unauthorized` + `private,no-store` if not `authorized`. Then Coming
  Soon (`isNflFairLinesCustomerSurfaceClosed()`) → 503 empty board.
- **Callers:** `NflFairLinesClient` (`/pro/nfl/fair-lines`); page sits
  under `app/(pro)/pro/layout.tsx` which also redirects unauthenticated
  users. Server-side `fetchNflFairLines` (season-engine survivor) talks
  to model-service directly, not this route.
- **Siblings (same Pro gate, not Coming Soon):**
  `/api/{nba,mlb,nhl,wnba,cfb,ncaaf}/fair-lines` — Pro session; honest
  empty / model proxy. Callers: `/pro/[sport]/fair-lines` pages +
  existing `pro-gated-access-cache` tests.
- **Current behavior:** unauthenticated → 401; Pro + Coming Soon ON →
  503; secret header ignored.

### `GET /api/nfl/edges-desk`

- **Auth path:** Pro session only (`getProAccessState`). Then football
  public-numbers kill switch → 503 `nfl_edge_board_unavailable`.
- **Callers:** `NflEdgesDeskClient` (`/pro/nfl/edges`).
- **Current behavior:** same as fair-lines (401 / Coming Soon 503).
  Secret header ignored.

### `GET|POST /api/line-curve` and `POST /api/line-curve/optimize`

- **Auth path:** Pro session only. Research-only; no live Odds fetch; no
  PLAY chrome.
- **Callers:** `LineCurveResearchPanel` from `/pro/nfl/line-curve` and
  `/pro/cfb/line-curve` (cookie session; no secret header).
- **Current behavior:** unauthenticated → 401; Pro → 200 research
  payload (often `closed(...)` without an injected snapshot). Secret
  header ignored.

### Options (not implemented)

**A — Keep Pro-gated (current).** Subscriber desks stay behind the Pro
session. Ops curls cannot use `INTERNAL_API_SECRET` on these routes.
Matches product: numbers are customer surfaces, not staff `/today`.
Lowest blast radius.

**B — Move to the C10 secret path (`verifyInternalApiSecret` / staff
only).** Breaks the Pro UI unless the browser is given the server secret
(unacceptable) or every desk is rebuilt as a BFF that already holds the
secret. Would lock out paying Pro users.

**C — Both (`gateEntitledOrInternalSecret`).** Pro UI keeps working; ops
smokes can use the header (same as assemble / season-engine). Widens the
staff path onto customer number surfaces. Useful later for
`final_smoke`-style checks against fair-lines JSON, but it is an access
**change** and is out of scope here.

This PR implements **A**. Choose B or C only with a separate written
access decision.

---

## 4. Android CBB widget — design proposal (no APK secret)

**Fact:** `OddsWorker.kt` GETs
`https://www.kosedge.com/api/edge-board/ncaam/today` with no header.
After Gate B that route is **staff-only** (`verifyInternalApiSecret`).
The widget will get 401/503. Embedding `INTERNAL_API_SECRET` in the
APK is forbidden — anything on a device can be extracted.

A **TODO** in `OddsWorker.kt` points here. No other widget code change.

### Do not

- Ship `INTERNAL_API_SECRET` / `x-kosedge-secret` in the app, BuildConfig,
  or a resource file.
- Re-open `/today` as public CDN (Gate B).
- Turn on `NFL_EDGE_BOARD_PUBLIC_ENABLED` / `CFB_EDGE_BOARD_PUBLIC_ENABLED`.

### Option W1 — Scoped, revocable widget token (recommended)

Mint a **separate** secret, e.g. env **NAME** `NCAAM_WIDGET_READ_TOKEN`
(name only; do not confuse with `INTERNAL_API_SECRET` or
`ODDS_WIDGET_ACCESS_KEY`, which is the Odds-API HTML widget proxy).

- Header e.g. `x-kosedge-widget-token` (distinct from `x-kosedge-secret`).
- Scope: `GET /api/edge-board/ncaam/today` (or a new
  `/api/widget/ncaam/today`) read-only. No assemble, no season-engine, no
  ops.
- Rate-limit + `private,no-store`.
- Rotate independently of C10. Revoke = rotate that one env on Vercel;
  APK update can follow a staged dual-read if needed.
- Device still holds _a_ token, but blast radius is one read-only feed.

### Option W2 — Read-only public-ish endpoint

New route that returns a **thinned** slate (team names, start times,
maybe market lines already on a public board) with no KEI / edges /
staff diagnostics. Kill-switchable. Broader scraping surface than W1.

### Option W3 — Leave broken until restore

Honest: widget refresh fails until W1/W2 ships. Acceptable while Railway
is offline and CBB is not a launch surface.

**Recommendation:** W1 when the widget is needed; W3 until then. Never
embed the C10 secret.

---

## UNVERIFIED_EXTERNAL

Not in this repo; names only; no secret reads; no live probes from this
pass:

1. **Mac launchd / cron** — any local plist or crontab that curls
   model-service `/api/jobs/*`, `/nfl/ops/*`, or web `/today` /
   season-engine without `INTERNAL_API_SECRET`.
2. **Ad-hoc curls** — operator laptops, Cursor/agent one-offs, saved
   runbooks that still omit `x-kosedge-secret`.
3. **Uptime monitors** — checks of www, Railway `/health` (still public),
   or engine-status URLs. `/health` stays unauthenticated; any other
   path will 401/503 without the header.

Owner action: inventory those jobs by **name** before Railway restore.
Do not paste values into tickets.

---

## G5 — value parity stays OPEN

Source **NAMES** are consistent (`INTERNAL_API_SECRET`,
`x-kosedge-secret`) across `apps/web` and `services/model-service`.
This PR does not read production env stores.

Value parity (Vercel ↔ Railway api ↔ worker, if HTTP ops are used)
remains **OPEN** for the owner's prelaunch security review
(`docs/security/CREDENTIAL_ROTATION_CHECKLIST.md`). A CLEAR-gated
names-only RO check is still required before restore.

---

## Hard locks honored

- No merge; PR is draft; base `deploy-vercel`; no push to `main` /
  `deploy-vercel`.
- No Railway actions or deploys.
- No `.env` / Odds key / credential value reads or logs.
- Coming Soon flags unchanged.
- No `data/` or sealed-season edits.
- No paid API calls.

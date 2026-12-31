# Degraded mode — 31 December 2026

**Status:** DRAFT. Do not merge. Do not mark ready. Do not push to `deploy-vercel`.  
**PR base:** `cursor/rc-integration-20261231` (RC draft PR #747, head `fe9356f7`).  
**Locks:** Railway stays offline. No production deploys. `NFL_EDGE_BOARD_PUBLIC_ENABLED` and `CFB_EDGE_BOARD_PUBLIC_ENABLED` stay false. Coming Soon ON. NFL NO-GO. No paid API calls, live Stripe, or email.

Railway model-service, worker, Postgres, and Redis are **deliberately offline**. This packet is the customer-experience and operator-visibility check for that state: honest unavailable copy, no fake or stale numbers presented as current, no internal error details, no hung requests, authorization fail-closed.

## 1. Inspection of what already existed on the RC branch

Classification is as of RC head `fe9356f7`. This PR does not duplicate those surfaces.

| Area                                                             | Status                                   | Notes                                                                                                                                                                              |
| ---------------------------------------------------------------- | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/product/SUBSCRIPTION_VALUE_20261231.md`                    | **EXISTING AND VERIFIED**                | Free vs Pro table, sample preview, upgrade CTAs. Vitest covers gates, pages, and “Sample data”. Prices unchanged.                                                                  |
| `docs/ops/SUPPORT_OPERATIONS_20261231.md`                        | **EXISTING AND VERIFIED**                | Desk kit, macros (including model-offline), status-page **design** (not implemented). Riley RETURN already applied on RC.                                                          |
| `lib/ops-dashboard/` + `/internal/ops` + `GET /api/internal/ops` | **EXISTING AND VERIFIED**                | Staff-only, fail-closed, C10 never a pass, sanitize, noindex. Model health for NBA/NHL/MLB/WNBA was “not wired”.                                                                   |
| `GET /api/health`                                                | **EXISTING AND VERIFIED**                | Web liveness `{ ok: true, service: "web" }` only. No DB/Redis/secrets.                                                                                                             |
| Pro layout / `getProAccessState`                                 | **EXISTING AND VERIFIED**                | Fail-closed to `forbidden` on DB errors. Open-access preview fail-closed. This PR adds an explicit DB-down unit test.                                                              |
| Sign-in / sign-up                                                | **EXISTING BUT UNVERIFIED**              | Sign-in already uses generic copy. Register already maps DB errors to `An internal error occurred` in non-development. Signup now filters unsafe `data.error` strings.             |
| NBA / WNBA / MLB KEI desks (`/pro/{sport}/fair-lines`)           | **EXISTING BUT UNVERIFIED**              | Already had `modelUnreachableCopy` banners. Unverified at page-render when the model is down. Worker build ids and raw `slate: upstream_error` leaked.                             |
| NHL KEI                                                          | **EXISTING BUT UNVERIFIED**              | Lived on the generic `[sport]/fair-lines` page (also being edited in PRs #743 / #748). File fallback via `resolveKeiGames` could present stale JSON as current.                    |
| CBB KEI                                                          | **EXISTING AND VERIFIED** (architecture) | File-backed on web (`getKeiLines` / bundled JSON). Independent of Railway. Empty copy on the hub table leaked a pipeline path.                                                     |
| KEI hub `/pro/kei-lines`                                         | **EXISTING BUT UNVERIFIED**              | Cards still say “View lines”. Football cards land on Coming soon. Model-backed sports now redirect to dedicated fair-lines desks.                                                  |
| Odds compare `/odds/[sport]` + `/api/odds/[sport]/compare`       | **EXISTING BUT UNVERIFIED**              | Client shell + error copy existed. Fetch failures could return a 200 empty board (“No odds data yet”) or an unlabeled prior cache. Redis down already failed open to memory/empty. |
| Pricing / subscription table KEI row                             | **EXISTING AND VERIFIED** (entitlement)  | KEI lines stay **Included** for Pro. That is an access claim, not a live-Railway claim. **Not changed.**                                                                           |
| `docs/release/DEGRADED_MODE_20261231.md`                         | **MISSING** → this file                  |                                                                                                                                                                                    |
| Per-sport customer KEI availability on the ops dashboard         | **MISSING** → added                      | Default-off live probes.                                                                                                                                                           |
| NFL / CFB public Edge Board gating                               | **SUPERSEDED / owned elsewhere**         | Do not edit. PRs #743, #745, #748. Flags stay false.                                                                                                                               |

NFL edge-board gating files, `resolve-kei-lines.ts`, `lib/build-edge-board-rows.ts`, and `app/(pro)/pro/[sport]/fair-lines/page.tsx` were **not** edited.

## 2. What customers currently see (after this PR, Railway still offline)

These are customer-facing truths while C10 holds. No restore ETA.

| Surface                                                                                     | Visitor / subscriber sees                                                                                                                                                                                                                                                      |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Marketing site, `/pricing`, home sample preview                                             | Static. Sample data labeled. KEI row still **Included** (Pro entitlement). Football rows **Coming soon**.                                                                                                                                                                      |
| `/api/health`, `/api/ping`                                                                  | Web process up. Not a model-service promise.                                                                                                                                                                                                                                   |
| `/auth/signin`                                                                              | Form. Auth/DB failure → generic “Invalid email or password” / “An error occurred. Please try again.” No stack.                                                                                                                                                                 |
| `/auth/signup`                                                                              | Form. DB down → generic registration failure. No Prisma/SQL.                                                                                                                                                                                                                   |
| `/pro/*` (gated)                                                                            | Unauthenticated → sign-in. DB error while signed in → treated as not entitled (`/pricing`). Fail-closed.                                                                                                                                                                       |
| `/pro/nba/fair-lines`, `/pro/wnba/fair-lines`, `/pro/mlb/fair-lines`, `/pro/nhl/fair-lines` | Honest **Model data temporarily unavailable.** No worker build ids, no raw `slate: upstream_error`, no leftover rows from an error payload.                                                                                                                                    |
| `/pro/kei-lines/{nba,nhl,mlb,wnba}`                                                         | Redirect to the dedicated fair-lines desk above.                                                                                                                                                                                                                               |
| `/pro/kei-lines/ncaam`                                                                      | CBB file-backed table. Empty → “No KEI lines … We do not invent numbers.” No pipeline path.                                                                                                                                                                                    |
| `/odds/{sport}`                                                                             | Shell loads. If the compare API has no keys: empty slate copy. If keys are set and every fetch fails with no prior snapshot: **Odds temporarily unavailable.** If a prior snapshot exists after a failed refresh: rows shown with **Last good snapshot — not a live refresh.** |
| NFL / CFB public boards and football KEI                                                    | Coming soon (unchanged).                                                                                                                                                                                                                                                       |
| `/internal/ops`                                                                             | Staff only. New **Customer KEI availability** panel.                                                                                                                                                                                                                           |

## 3. Fixes in this PR (CX only)

1. **NBA / WNBA / MLB / NHL KEI desks** — if the model returns an error, do not render lines as current. Show `MODEL_DATA_UNAVAILABLE_COPY`. Hide worker build ids and raw slate codes.
2. **Dedicated NHL fair-lines page** — so NHL does not use the generic `[sport]` file fallback (that file is owned by other RC agents). Catch path in `nhl-fair-lines.ts` no longer returns `err.message`.
3. **KEI hub sport route** — NBA/NHL/MLB/WNBA redirect to those desks (same pattern as NFL).
4. **CBB KEI empty table** — customer copy; no `data/processed/kei_lines_*.json`.
5. **Odds compare** — fetch failure with no snapshot → HTTP 503 generic error (client error state). Prior snapshot after a failed refresh → `stale: true` and a labeled banner. Redis down does not hang (existing `getCache` catch → null).
6. **Signup** — reject secret/stack-shaped `data.error` strings.
7. **Ops dashboard** — per-sport customer KEI availability. Live probes **default off** (`OPS_SPORT_AVAILABILITY_PROBES` must be exactly `true`). While C10 holds, NBA/NHL/MLB/WNBA are **OFFLINE-EXPECTED** even if a probe would 200. CBB is file-backed. Football is Coming soon (not an incident).

## 4. Pricing table vs live availability (documented gap)

The comparison table is **not** wired to Railway. Changing KEI from Included to Coming soon would contradict the RC product decision (hub is every-sport Pro access; football KEI is the Coming soon note).

**Gap (accepted):** a subscriber reading `/pricing` sees KEI **Included** while NBA/NHL/MLB/WNBA desks cannot print live numbers until model-service is restored. The desks themselves now tell that truth. Operator truth is the new ops panel. Support macro 5.8 already covers model-offline tickets.

Do not auto-rewrite plan cells from C10. That would mix entitlement with containment.

## 5. Tests (mocked dependencies only)

| File                                                                                                  | Exercises                                                                                                                          |
| ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `__tests__/app/degraded-mode-customer-pages.test.tsx`                                                 | Real NBA/WNBA/MLB/NHL fair-lines pages, CBB empty table, OddsCompareBoard error + stale, KEI redirects, pricing KEI still Included |
| `__tests__/api/odds-compare-degraded.test.ts`                                                         | Compare route: no keys (no paid call), Redis down + fetch throw → 503 generic, expired Redis snapshot → `stale: true`              |
| `__tests__/lib/ops-dashboard/customer-kei-availability.test.ts`                                       | Probe flag fail-closed; C10 never a pass; CBB file-backed; football product hold                                                   |
| `__tests__/lib/ops-dashboard/snapshot.test.ts`                                                        | Panel present; probe not called when default-off + C10                                                                             |
| `__tests__/lib/auth/pro.test.ts`                                                                      | DB throw → `forbidden`                                                                                                             |
| Existing `__tests__/api/health.test.ts`, `__tests__/api/internal/ops.test.ts`, register DB-error test | Unchanged, still pass                                                                                                              |

No live Stripe, no Odds API paid calls, no Railway, no `data/` reads.

## 6. Operator flag

| Env                             | Default                      | Effect                                                                                                                      |
| ------------------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `OPS_SPORT_AVAILABILITY_PROBES` | unset / not `true` → **off** | Classify NBA/NHL/MLB/WNBA from architecture + C10. No fair-lines HTTP.                                                      |
| same, exactly `true`            | off unless set               | After C10 is cleared, staff ops may probe `/{sport}/fair-lines` for **reachability only**. Empty 200 is not a content pass. |

`C10_CONTAINMENT_HOLDS` remains fail-closed (holds unless exactly `false`). This PR does not start Railway.

## 7. Out of scope

- Plans, prices, marketing claims
- NFL/CFB public flags, certs, edge-board assemble
- Status page implementation (`/status`)
- Restoring Railway, Vercel production, Stripe live, email
- Sealed `data/`, secrets, `.env`

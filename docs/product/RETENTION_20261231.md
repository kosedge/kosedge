# Retention (P4) — 2026-12-31

Launch requirement: subscribers have personal reasons to come back.

All surfaces live under `/pro/retention*` and `/api/pro/retention/*`, behind the existing Pro layout + `getProAccessState()` gate.

Storage is additive Prisma schema (`RetentionWatchlistItem`, `RetentionAlertRule`, `UserRetentionPrefs`) plus an in-memory repository. Runtime does not write Postgres. Delivery is a no-op channel only. Weekly HTML is viewable in-app and is never sent.

NFL Edge Board / CFB Edge Board public flags are unchanged (stay false). Synthetic catalog is CFB DEV only.

## Acceptance criteria

| ID  | Criterion                                                                                                    | How measured                                                                                                                | Result                                                |
| --- | ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| R1  | Pro-gated watchlists for teams and games: add, remove, list                                                  | Unit tests `memory-store.test.ts` + API `routes.test.ts`; UI at `/pro/retention/watchlist`                                  | PASS                                                  |
| R2  | Configurable alert rules: line-move threshold, game start, new Insight                                       | `alert-rules.test.ts` covers fire / no-fire for each kind                                                                   | PASS                                                  |
| R3  | Preview of what would fire, without sending                                                                  | `POST /api/pro/retention/alerts/preview` returns hits with `delivery.kind=noop` and `sent=false`                            | PASS                                                  |
| R4  | Delivery channel is an interface with a NO-OP implementation only — no email, push, or SMS, no provider SDKs | `delivery.test.ts` asserts registry keys `["noop"]`, `send()` never delivers, and source has no provider imports            | PASS                                                  |
| R5  | Saved-preferences API namespaced as `UserRetentionPrefs`                                                     | `GET`/`PUT /api/pro/retention/preferences` returns `namespace: UserRetentionPrefs`; onboarding fields are not on this model | PASS                                                  |
| R6  | Weekly personalized report HTML from watchlist + DEV/synthetic fixtures                                      | `report.test.ts` + `GET /api/pro/retention/report`; HTML includes watchlist labels and “In-app only”                        | PASS                                                  |
| R7  | Report is viewable in-app only and never sent                                                                | Report payload `sent: false`, `delivery: "never"`; generator does not import a delivery channel                             | PASS                                                  |
| R8  | Additive Prisma models; no production DB writes                                                              | Schema + unused migration SQL; `getWiredRetentionStoreImpl() === "memory"`; store module does not import Prisma             | PASS                                                  |
| R9  | In-memory repository used in tests                                                                           | `InMemoryRetentionStore` constructed per test via `resetRetentionRepository()`                                              | PASS                                                  |
| R10 | All retention routes stay behind the Pro gate                                                                | `isPublicProPath("/pro/retention*") === false`; API 401/403 when unauthorized/forbidden                                     | PASS                                                  |
| R11 | No live sends, no provider SDKs, no paid APIs                                                                | Delivery source scan; no Stripe/Odds calls in this diff                                                                     | PASS                                                  |
| R12 | CI green on the draft PR (PR Quality Checks + Production Gate)                                               | GitHub Actions on this PR                                                                                                   | pending at authoring; recorded in the PR after checks |

## Coordination with onboarding

Retention owns `UserRetentionPrefs` only (`timezone`, `weeklyDigestDay`, `weeklyDigestHour`, `alertLineMoves`, `alertGameStarts`, `alertNewInsights`, `defaultSportKey`).

Onboarding should not add those fields to a shared prefs table. Favorite-sport / first-run wizard fields belong on an onboarding-namespaced model.

Prisma models have `userId` columns and **no** `User` `@relation`, so account/onboarding PRs can extend `User` without merge conflicts on this branch.

## Owner decisions (left open)

See the pull request for exact choices.

# P1 Customer experience — 2026-12-31

Launch requirement: a paying subscriber lands in a premium Pro experience.

Draft PR only. No merge, no production deploy, Railway stays offline, Coming Soon ON, NFL NO-GO.

## Decisions made in this PR

- **`/pro` is the Pro dashboard home** (also `/pro/dashboard`). It no longer redirects to `/pro/nfl/overview`. NFL public numbers stay Coming Soon; sending every subscriber there first is not a premium landing.
- **Preferences persist in the in-memory store only.** `UserPreference` is additive Prisma schema. Runtime never calls `prisma.userPreference`.
- **Billing links to `/pricing`.** Account-auth and billing pages belong to sibling drafts.
- **Mobile drawer lives in `ProMobileNav`**, mounted on Pro home chrome and `SportProHeader` (so public Edge Board / Odds get the same 375px menu).

## Acceptance criteria

| ID    | Criterion                                                                                                    | Result                                                                     |
| ----- | ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| P1-01 | Paying-subscriber home at `/pro` and `/pro/dashboard` behind the existing Pro gate                           | PASS (pages under `app/(pro)/pro`, layout still calls `getProAccessState`) |
| P1-02 | Home shows the user's sports, latest Insights, board status per sport, account/billing links                 | PASS                                                                       |
| P1-03 | NFL and CFB board status is honest **Coming Soon**; flags stay `false`                                       | PASS (`footballBoardFlagsAreDark`)                                         |
| P1-04 | Empty states do not invent numbers, ATS, ROI, or ticket counts                                               | PASS                                                                       |
| P1-05 | First-run onboarding: sports, odds format, timezone                                                          | PASS (`/pro/onboarding`)                                                   |
| P1-06 | Preferences save through an interface + in-memory store; Prisma model additive; no production DB writes      | PASS (`USE_PRISMA_PREFERENCE_STORE = false`)                               |
| P1-07 | Responsive nav + drawer, keyboard (Escape, focus restore) and screen-reader (`role=dialog`, `aria-expanded`) | PASS                                                                       |
| P1-08 | `/pro/ncaam/kei-lines` 308 → `/pro/ncaam/fair-lines` (matcher includes ncaam with the other sports)          | PASS (`next.config.ts` `permanent: true` = 308)                            |
| P1-09 | `/record/{nba,mlb,nhl,wnba,ncaam}` is **Not yet tracked**, not "Unknown sport token"                         | PASS                                                                       |
| P1-10 | Vitest component tests for dashboard, onboarding, nav                                                        | PASS                                                                       |
| P1-11 | Playwright 375px viewport test (drawer + record page)                                                        | PASS (2/2 local: `/record/nba` + Edge Board drawer)                        |
| P1-12 | No performance claims on the new surfaces                                                                    | PASS                                                                       |
| P1-13 | `NFL_EDGE_BOARD_PUBLIC_ENABLED` / `CFB_EDGE_BOARD_PUBLIC_ENABLED` remain false                               | PASS (untouched constants)                                                 |

## Tests

- `apps/web/__tests__/components/pro/ProDashboardHome.test.tsx`
- `apps/web/__tests__/components/pro/ProOnboardingFlow.test.tsx`
- `apps/web/__tests__/components/pro/ProMobileNav.test.tsx`
- `apps/web/__tests__/lib/preferences-store.test.ts`
- `apps/web/__tests__/lib/pro-board-status.test.ts`
- `apps/web/__tests__/lib/record-sports.test.ts`
- `apps/web/__tests__/api/pro-preferences.test.ts`
- `apps/web/e2e/p1-mobile-viewport.spec.ts`

## Owner choices left

1. **Keep `/pro` as dashboard vs restore the NFL overview redirect** after NFL CLEAR.
2. **When to apply `UserPreference` to Postgres** (schema is additive; init SQL never created `User`). Apply only after Railway is online and auth migrations exist.
3. **Retarget Billing** from `/pricing` to the sibling billing route when PR #722 lands.
4. **Wire UserMenu** "Pro Dashboard" from `/pro/welcome` to `/pro` (left untouched; account-auth draft owns that file).

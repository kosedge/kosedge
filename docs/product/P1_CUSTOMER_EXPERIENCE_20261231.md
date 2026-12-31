# P1 Customer experience — 2026-12-31

Launch requirement: a paying subscriber lands in a premium Pro experience.

Draft PR only. No merge, no production deploy, Railway stays offline, Coming Soon ON, NFL NO-GO.

## CoS decisions (final, 2026-12-31)

1. **`/pro` is the permanent Pro dashboard.** Do not restore the NFL overview redirect. NFL is a card on this home (Coming Soon until CLEAR).
2. **`UserPreference` stays schema-only in this PR** (no SQL migration). Apply it to Postgres in the migration batch after the account database is restored, which is after **2027-01-04**.
3. **Billing links stay on `/pricing` until PR #722 merges.** Then retarget to `/account/billing`. Tracked as `TODO(#722)` on `PRO_BILLING_HREF`.
4. **UserMenu “Pro Dashboard” points at `/pro` now.**

## Decisions in this PR

- Preferences persist in the in-memory store only. Runtime never calls `prisma.userPreference`.
- Mobile drawer lives in `ProMobileNav`, mounted on Pro home chrome and `SportProHeader`.

## Acceptance criteria

| ID    | Criterion                                                                                                    | Result |
| ----- | ------------------------------------------------------------------------------------------------------------ | ------ |
| P1-01 | Paying-subscriber home at `/pro` and `/pro/dashboard` behind the existing Pro gate                           | PASS   |
| P1-02 | Home shows the user's sports, latest Insights, board status per sport, account/billing links                 | PASS   |
| P1-03 | NFL and CFB board status is honest **Coming Soon**; flags stay `false`                                       | PASS   |
| P1-04 | Empty states do not invent numbers, ATS, ROI, or ticket counts                                               | PASS   |
| P1-05 | First-run onboarding: sports, odds format, timezone                                                          | PASS   |
| P1-06 | Preferences save through an interface + in-memory store; Prisma model additive; no production DB writes      | PASS   |
| P1-07 | Responsive nav + drawer, keyboard (Escape, focus restore) and screen-reader (`role=dialog`, `aria-expanded`) | PASS   |
| P1-08 | `/pro/ncaam/kei-lines` 308 → `/pro/ncaam/fair-lines`                                                         | PASS   |
| P1-09 | `/record/{nba,mlb,nhl,wnba,ncaam}` is **Not yet tracked**, not "Unknown sport token"                         | PASS   |
| P1-10 | Vitest component tests for dashboard, onboarding, nav                                                        | PASS   |
| P1-11 | Playwright 375px viewport test (drawer + record page)                                                        | PASS   |
| P1-12 | No performance claims on the new surfaces                                                                    | PASS   |
| P1-13 | `NFL_EDGE_BOARD_PUBLIC_ENABLED` / `CFB_EDGE_BOARD_PUBLIC_ENABLED` remain false                               | PASS   |
| P1-14 | `/pro` remains the dashboard permanently (no NFL overview redirect)                                          | PASS   |
| P1-15 | No `UserPreference` SQL migration in this PR; Jan 4 restore batch is documented                              | PASS   |
| P1-16 | Billing href is `/pricing` with `TODO(#722)` to `/account/billing`                                           | PASS   |
| P1-17 | UserMenu “Pro Dashboard” → `/pro`                                                                            | PASS   |

## Tests

- `apps/web/__tests__/components/pro/ProDashboardHome.test.tsx`
- `apps/web/__tests__/components/pro/ProOnboardingFlow.test.tsx`
- `apps/web/__tests__/components/pro/ProMobileNav.test.tsx`
- `apps/web/__tests__/components/auth/UserMenu.test.tsx`
- `apps/web/__tests__/lib/preferences-store.test.ts`
- `apps/web/__tests__/lib/pro-board-status.test.ts`
- `apps/web/__tests__/lib/pro-billing-href.test.ts`
- `apps/web/__tests__/lib/record-sports.test.ts`
- `apps/web/__tests__/api/pro-preferences.test.ts`
- `apps/web/e2e/p1-mobile-viewport.spec.ts`

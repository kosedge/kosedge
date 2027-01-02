# RC final customer QA — 2026-12-31

**Status:** DRAFT. Not reviewed by Riley/P14. Not an approval of anything.
Does not authorize merge to `deploy-vercel` or `main`.

**RC SHA at branch:** `0e8b5bb1f7031b869d7ec9a582a83a4ee3ddb63e`
(`cursor/rc-integration-20261231`).

**Scope:** sign-in, onboarding, dashboard, pricing / Free vs Pro, mobile
navigation, account and subscription pages. Local Vitest render with
synthetic data, including `innerWidth = 375`. Reused
`__tests__/app/customer-journey.integration.test.tsx` and
`__tests__/app/subscriber-lifecycle.integration.test.tsx`.

**Locks:** `NFL_EDGE_BOARD_PUBLIC_ENABLED` and
`CFB_EDGE_BOARD_PUBLIC_ENABLED` stay **false**
(`apps/web/lib/cfb-edge-board-public.ts:31-32`). Coming Soon **ON**. No
prices, plans, legal terms, billing logic, or security-check edits. No
performance claims.

**#765:** left as-is (no edits on that branch).

---

## AGE_REQUIREMENT_NOTICE (import follow)

Terms page `apps/web/app/terms/page.tsx:3-10` imports
`AGE_REQUIREMENT_NOTICE` from `@/lib/legal/trust-ui`.

**Value:** `"You must be 21 or older to use KosEdge."`
at `apps/web/lib/legal/trust-ui.ts:23`.

---

## Fixes on this branch

| Defect                                                                                                           | Before                                                                            | After                                                                                                                       | Test                                                                                                            |
| ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Pro mobile sports list treated NFL/CFB like live desks (href to overview with no Coming soon).                   | `apps/web/components/pro/nav/ProMobileNav.tsx` sport links showed only `s.label`. | When the public football flag is off, append existing `FOOTBALL_PUBLIC_NUMBERS_HEADING` (`"Coming soon"`). Hrefs unchanged. | `__tests__/components/pro/ProMobileNav.test.tsx`; `__tests__/app/customer-journey.integration.test.tsx` (375px) |
| Anonymous UserMenu Sign In / Sign Up below 44px touch target. Menu items except Sign Out also lacked `min-h-11`. | `apps/web/components/auth/UserMenu.tsx` `px-4 py-2` / `block px-3 py-2`.          | `inline-flex min-h-11` / `flex min-h-11`. No copy change.                                                                   | `__tests__/components/auth/UserMenu.test.tsx`; customer-journey integration                                     |
| Dashboard CTA `Open NFL overview` read as a live product while the public flag is false.                         | `ProDashboardHome.tsx` CTA was label-only.                                        | Same Coming soon placement as mobile nav while `isFootballPublicFlagOff`. Link kept.                                        | `__tests__/components/pro/ProDashboardHome.test.tsx` (flag false / true)                                        |
| Onboarding NFL/CFB chips had no Coming soon.                                                                     | `ProOnboardingFlow.tsx` showed `s.fullName` only.                                 | Append Coming soon while flags are false. Checkbox still selectable.                                                        | `__tests__/components/pro/ProOnboardingFlow.test.tsx` (flag false / true)                                       |
| Sign-in text links below 44px.                                                                                   | `signin/page.tsx` forgot-password / sign-up / home links.                         | `inline-flex min-h-11`. No copy change.                                                                                     | `__tests__/app/auth/signin-links.test.tsx`                                                                      |

Flags were not flipped. Prices were not changed.

---

## Changed customer-facing strings (Riley)

Only placement of an **existing** heading. No new wording invented.

| Surface                                 | String        | Notes                                                                                                      |
| --------------------------------------- | ------------- | ---------------------------------------------------------------------------------------------------------- |
| Pro mobile sports nav, NFL and CFB rows | `Coming soon` | Placement only. `FOOTBALL_PUBLIC_NUMBERS_HEADING` (`apps/web/lib/cfb-edge-board-public.ts:206`).           |
| Dashboard board CTA, NFL and CFB        | `Coming soon` | Placement only, next to `Open {label} overview`. Hidden when the matching public flag is true.             |
| Onboarding sport chips, NFL and CFB     | `Coming soon` | Placement only, after `s.fullName`. Selection still allowed. Hidden when the matching public flag is true. |

UserMenu: **no string changes**.

---

## Unfixed findings (file:line)

| Finding                                                                                                                                                                                            | File:line                                                                                                                |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Dashboard footer lists every sport label including NFL and CFB with no Coming soon.                                                                                                                | `apps/web/components/pro/dashboard/ProDashboardHome.tsx:209-211`                                                         |
| SiteHeader logo image uses `alt=""`; the adjacent wordmark supplies the link name.                                                                                                                 | `apps/web/components/layout/SiteHeader.tsx:26-44`                                                                        |
| Public SiteHeader Sign In/Sign Up live in `md+` `PublicAccountNav` only; small viewports use the hamburger (`lg:hidden`). Existing journey test covers the hamburger.                              | `apps/web/components/layout/SiteHeader.tsx:54-66`                                                                        |
| Pricing Free vs Pro table already marks football rows Coming soon; KEI hub stays Included with “Football KEI Coming soon” in the description. Not a defect; recorded so it is not “fixed” as live. | `apps/web/lib/config/subscription-value.ts:186-237`; `apps/web/components/subscription/FeatureComparisonTable.tsx:42-48` |

Did not run Playwright e2e (main/develop-gated; would need a local server).
Did not start Railway, Stripe, or send mail. Synthetic Vitest only.

---

## Journey reuse

- `__tests__/app/customer-journey.integration.test.tsx` — header/footer,
  UserMenu, dashboard billing/account/support links, homepage Pro CTA,
  plus this PR’s 375px NFL/CFB Coming soon and Sign In `min-h-11`.
- `__tests__/app/subscriber-lifecycle.integration.test.tsx` — locked
  prices `$0` / `$5.99` / `$12.99` / `$116.91`, football flags false,
  Coming soon heading, empty Insights body source.

---

## Document control

|        |                                                                 |
| ------ | --------------------------------------------------------------- |
| File   | `docs/release/RC_CUSTOMER_QA_20261231.md`                       |
| PR     | draft against `cursor/rc-integration-20261231`                  |
| Do not | merge to `deploy-vercel` / `main`; fold into RC from this agent |

# Customer journey integration — 2026-12-31

Draft PR only. Base: `cursor/rc-integration-20261231`. Do not merge. Do not
mark ready. Do not push to `deploy-vercel` / `main`. Local / synthetic tests
only.

This note is the **preflight register** for the paying-subscriber path:

landing → pricing / FAQ → signup / signin → onboarding → Pro dashboard →
account settings → cancellation / support.

CBB/NBA product desks and Stripe webhook / failed-payment handling are other
agents. This PR does not change prices, NFL model code, or Coming Soon flags.

## Coverage classification

| Surface                                     | Classification                      | Notes                                                                                                                                   |
| ------------------------------------------- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Trust / FAQ / footer / RG                   | EXISTING AND VERIFIED               | PR #721 + RC `/support`. Tests in `trust-pages.test.tsx`.                                                                               |
| Pricing display + Free vs Pro table         | EXISTING AND VERIFIED               | Config + ProPricing. Amounts unchanged.                                                                                                 |
| Signup / register enumeration               | EXISTING AND VERIFIED               | 202 accepted contract.                                                                                                                  |
| Password reset / verify / export stub APIs  | EXISTING AND VERIFIED               | Lifecycle routes. Mail remains NoOp.                                                                                                    |
| Pro dashboard / onboarding / ProMobileNav   | EXISTING AND VERIFIED               | P1 PR #734. `/pro` stays the desk.                                                                                                      |
| Paid-journey Vitest (mocked Stripe)         | EXISTING AND VERIFIED               | Another agent owns webhook depth.                                                                                                       |
| Live Stripe Checkout UI                     | EXISTING BUT UNVERIFIED             | `test.fixme` — no paid API in CI.                                                                                                       |
| UserMenu                                    | EXISTING BUT UNVERIFIED → **fixed** | Component existed; **was not mounted**. Account Settings pointed at `/pro`.                                                             |
| Public mobile nav                           | MISSING → **fixed**                 | Header dumped five links in a row (overflow). Reuses Pro drawer.                                                                        |
| `/account` settings UI                      | MISSING → **fixed**                 | Data-request API existed with no page.                                                                                                  |
| Age gate / cookie notice on marketing pages | EXISTING BUT UNVERIFIED → **fixed** | Only mounted under `/pro` and `/auth` Providers. Now root `LegalNotices`.                                                               |
| Billing href from Pro chrome                | SUPERSEDED                          | `#722` is on the RC; `PRO_BILLING_HREF` is `/account/billing`.                                                                          |
| Homepage Pro CTA → `/pro/nfl/overview`      | SUPERSEDED                          | CoS: `/pro` is the desk. CTA retargeted.                                                                                                |
| Account DB / model-service down             | EXISTING BUT UNVERIFIED → **fixed** | Entitlement already fail-closed. Account pages now show a friendly 503 copy. Model KEI desks already use `MODEL_DATA_UNAVAILABLE_COPY`. |
| Authenticated Playwright session            | EXISTING BUT UNVERIFIED             | Documented gap: no live account DB in CI. Vitest uses synthetic sessions.                                                               |
| CBB/NBA boards                              | SUPERSEDED                          | Other agent.                                                                                                                            |
| Stripe webhooks / PAST_DUE                  | SUPERSEDED                          | Other agent.                                                                                                                            |

Register encoded in `apps/web/lib/customer-journey.ts` and asserted by
`customer-journey.integration.test.tsx` plus `e2e/customer-journey.spec.ts`.

## Owner decisions (this PR)

1. **Mount UserMenu** on public and Pro chrome via a SessionProvider island.
   Marketing pages still do not wrap the whole document in session.
2. **`/account`** is the settings desk (billing, support, export/delete stub).
   Fail-closed if Prisma is unreachable — no email, no plan fields.
3. **Pro billing chrome → `/account/billing`** because #722 is on the RC.
   Public `/pricing` stays the catalog. Displayed prices are not changed.
4. **Support** from Pro home and UserMenu is `/support` (not `/contact`).
5. **Post-login callback** keeps the Pro path when it is a safe relative URL.
   External / protocol-relative callbacks fall back to `/pro`.
6. **Age gate + cookie notice** run site-wide from root layout. Playwright
   pre-accepts them except one fresh-visitor spec.

## Invariants (HOLD)

- `NFL_EDGE_BOARD_PUBLIC_ENABLED` and `CFB_EDGE_BOARD_PUBLIC_ENABLED` stay false.
- Coming Soon stays ON. No NFL/CFB public edge boards.
- No live Stripe, mail, or Railway. No Prisma migrate. No price edits.
- Account export/delete remains a received stub. Never lists other users.

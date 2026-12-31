# Subscription value — 31 December 2026

**Status:** DRAFT. Do not merge. Do not mark ready. Do not push to `deploy-vercel`.  
**PR base:** `cursor/trust-legal-pricing-7b4d` (PR #721). Prices are unchanged.

A visitor can see what is free, what Pro unlocks, and what is Coming soon. Rows are driven by one config (`apps/web/lib/config/subscription-value.ts`). Each row maps to a real route and the gate that actually protects it.

## Acceptance criteria

| ID  | Criterion                                                                                                                                                                                                                                                                      | Result |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| A1  | Single config file drives the Free vs Pro comparison table.                                                                                                                                                                                                                    | PASS   |
| A2  | Every comparison row maps to a real App Router page file that exists.                                                                                                                                                                                                          | PASS   |
| A3  | Every comparison row’s gate matches `lib/auth` (`getProAccessState` Pro layout, `isEntitledProUser` Insights, `isPublicProPath` open Pro docs, else public).                                                                                                                   | PASS   |
| A4  | Features that are not live are labeled **Coming soon** and never shown as live Included. NFL public/Pro surfaces stay Coming soon. CFB model numbers (Pro slate, project-game, KEI, projections) stay Coming soon until a CFB cert exists. Football public flags stay `false`. | PASS   |
| A5  | `/pricing` and the home page render a product preview that uses static fictional SAMPLE rows only.                                                                                                                                                                             | PASS   |
| A6  | The **Sample data** label is always rendered on the preview (no hide flag). Never real picks or performance.                                                                                                                                                                   | PASS   |
| A7  | Upgrade CTAs sit at Free/Pro boundaries (comparison, preview, Insights teasers/locked notes) and do not call a payment provider.                                                                                                                                               | PASS   |
| A8  | Displayed prices stay `$0` / `$5.99` / `$12.99` / `$116.91`. This PR does not edit `apps/web/lib/config/pricing.ts`.                                                                                                                                                           | PASS   |
| A9  | `NFL_EDGE_BOARD_PUBLIC_ENABLED` and `CFB_EDGE_BOARD_PUBLIC_ENABLED` stay false.                                                                                                                                                                                                | PASS   |
| A10 | Draft PR only. No merge, no Railway, no sealed `data/` searches, no secret reads.                                                                                                                                                                                              | PASS   |

A2–A4, A6, A8 are enforced by Vitest (`subscription-value-gate`, `product-preview`, `feature-comparison-table`, `subscription-value-pages`, Insights boundary).

## What changed

- Config: `apps/web/lib/config/subscription-value.ts`
- UI: comparison table, sample-data preview, shared upgrade CTA
- `/pricing` composes the table + preview under the existing plan cards (PR #721 cards untouched)
- Home hero no longer mounts the Edge Board client; it shows the sample preview plus a featured comparison
- Insights paywall/teaser CTAs go to `/pricing#subscription-compare` instead of bouncing through `/pro`

## Slack notes taken

- NFL stays Coming soon / NO-GO — do not sell it as live Pro.
- Do not change public list prices.
- Prefer a static sample over shipping the Edge Board client on the homepage (aligned with the public-web quality pass).
- Leave founding-member / Stripe live / Railway restore to the owner.

## Owner decisions (decided by Chief, 2026-12-31)

1. **NFL in the comparison table** — NFL rows stay labeled Coming soon. Do not hide them.
2. **CFB Pro tools as “live”** — Mark all CFB model numbers (Pro slate, project-game, projections and the like) Coming soon. Draft PR #748 gates CFB Pro desks closed until a CFB cert exists; the comparison table must not sell them as Included. **KEI lines** (`/pro/kei-lines`) stays **Included** — that hub is every sport (NBA, NHL, CBB, MLB, WNBA live for Pro); football KEI is noted Coming soon, not the whole row.
3. **Upgrade destination before billing merges** — Upgrade CTAs stay on `/pricing` and signup until #722 is reviewed.
4. **Homepage Edge Board client** — The homepage keeps the static sample preview.
5. **Founding Member tier** — Founding Member stays out of the table until prices are approved.

## Intentionally untouched

- `apps/web/lib/config/pricing.ts` and legal/trust copy (PR #721)
- Stripe / billing (PR #722)
- SEO metadata / sitemap (PR #724)
- C10 closure docs, production-smoke, CFB soak CI
- Sealed `data/`, Railway, Coming Soon flags

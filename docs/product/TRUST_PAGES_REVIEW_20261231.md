# Trust pages review — 31 December 2026

**Status:** DRAFT – REQUIRES OWNER/COUNSEL REVIEW BEFORE LAUNCH  
**PR:** draft only. Do not merge. Do not mark ready. Do not push to `deploy-vercel`.

This note lists every claim and product choice on the trust / legal / pricing surfaces that needs an owner or counsel sign-off. Copy is plain and accurate as a starting draft. It is **not** legal advice and is **not** ready to ship as-is.

## Audit (what existed)

| Surface               | Before this draft                                                  | Gap                                                                                    |
| --------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| `/terms`              | Live page, last updated 8 Aug 2026                                 | No draft marker. Age was “often 21+”, not a hard 21+ rule. No dedicated RG page.       |
| `/privacy`            | Live page, last updated 8 Aug 2026                                 | No draft marker. Children section said under 18. Cookies described; no on-site notice. |
| `/disclaimer`         | Live page with 1-800-GAMBLER and entertainment language            | No draft marker. No `/responsible-gaming` link.                                        |
| `/responsible-gaming` | **404**                                                            | Required.                                                                              |
| `/about`              | Live page                                                          | Outcome-adjacent “we promise” language. No 21+ / entertainment notice.                 |
| `/contact`            | Live page                                                          | No FAQ / RG page links.                                                                |
| `/faq`                | **404**                                                            | Required.                                                                              |
| `/pricing`            | Live page with **$5.99/week, $12.99/month, $116.91/year**          | Prices were hardcoded in `ProPricing.tsx`. They are **not approved**.                  |
| Footer                | Privacy, Terms, Contact, Disclaimer (homepage duplicated the list) | Missing Pricing, About, FAQ, Responsible Gaming.                                       |
| Cookie notice         | Missing                                                            | GA4 still loads in root layout.                                                        |
| Age gate              | Missing (copy only)                                                | No 21+ confirmation UI. Terms vs Privacy age wording conflicted.                       |

Coming Soon on Edge Boards was **not** changed.

## What this draft added

- `/pricing` still shows the **same live amounts**: Free `$0`, Weekly `$5.99`, Monthly `$12.99`, Yearly `$116.91`. Those strings now live in one config (`apps/web/lib/config/pricing.ts`) so the cards cannot drift. CTAs still go to signup / hub. **No Stripe / checkout calls.**
- `/faq` and `/responsible-gaming` are new routes (they were 404). Footer (`SiteFooter`) links Pricing, About, FAQ, Contact, Terms, Privacy, Disclaimer, Responsible Gaming. Homepage uses the same footer.
- `/terms`, `/privacy`, `/disclaimer`, `/responsible-gaming` use `LegalPageShell`: HTML comment + on-page banner + `data-legal-status` = `DRAFT – REQUIRES OWNER/COUNSEL REVIEW BEFORE LAUNCH`.
- Age copy is **consistent 21+** (Terms no longer says “often 21+”; Privacy no longer says “under 18”). That consistency is **not** counsel-approved — see choice 5.
- Client `AgeGate` (21+) and `CookieNotice` mounted from `Providers`. Legal/help paths are age-gate exempt: `/terms`, `/privacy`, `/disclaimer`, `/responsible-gaming`, `/contact`.
- Tests: render + links for the trust pages, footer, live pricing config, age gate, cookie notice.

## OWNER DECISION — displayed prices (not approved)

The public `/pricing` page already shows these list prices. This draft **does not** remove them or replace them with “coming soon,” because that would change live behavior on merge.

| Plan    | Displayed amount | Cadence   |
| ------- | ---------------- | --------- |
| Free    | `$0`             | —         |
| Weekly  | `$5.99`          | per week  |
| Monthly | `$12.99`         | per month |
| Yearly  | `$116.91`        | per year  |

**These prices are not approved.** They are an **OWNER DECISION**. Until you choose, they remain display-only (no payment-provider charge from this page).

Exact choice:

- **Keep** `$5.99` / `$12.99` / `$116.91` as the public list prices, **or**
- **Change** the display strings in `apps/web/lib/config/pricing.ts` to different amounts, **or**
- **Unpublish** paid amounts later (separate change; not this PR).

## Claims that need owner or counsel sign-off

Each row is an **exact choice**. Until you pick, the draft stays unpublished.

### Entity and contact

1. **Legal entity name** — Keep “KosEdge Analytics”, or replace with the registered entity (and state of formation)?
2. **Support inbox** — Is `support@kosedge.com` the monitored address for product, privacy, and billing, or should those split?
3. **Governing law** — Keep Commonwealth of Virginia, USA, or name a different jurisdiction (and venue / arbitration)?
4. **Registered agent / mailing address** — Publish a physical address on Terms/Privacy/Contact, or email-only?

### Age and responsible gaming (counsel)

5. **Hard 21+ rule (counsel)** — Draft now uses one site-wide line: _“You must be 21 or older to use KosEdge.”_ Before: Terms said “often 21+”; Privacy said not directed at children under 18. **Keep 21+ everywhere, or keep 21+ only on gambling-adjacent surfaces and use 18 (or 13) for Privacy/COPPA?**
6. **Age-gate storage** — Keep browser `localStorage` confirmation, or require account-level attestation?
7. **Age-gate exemptions** — Keep legal/contact pages readable without confirming age, or gate the entire origin?
8. **Help line** — Keep **1-800-GAMBLER** and ncpgambling.org as the primary resources, or add state-specific numbers?
9. **Under-21 decline** — Keep “leave the site” copy only, or also block further navigation with a hard wall?

### Product positioning (copy already avoids win rate / ROI / records)

10. **Entertainment notice** — Keep the exact sentence _“For entertainment and informational purposes, not betting advice. No guarantees.”_ on legal pages, footer, and about/FAQ?
11. **Not a sportsbook** — Keep the claim that KosEdge does not take bets or hold deposits?
12. **No sportsbook partners** — Keep “we do not name specific sportsbooks as partners,” including on Contact “Business / partnerships”?
13. **Limitation of liability cap** — Keep “amount paid in the prior 12 months, or $0 if you paid nothing,” or set a different cap?
14. **Indemnity** — Keep the user indemnity clause, drop it, or narrow it?

### Privacy and cookies

15. **Analytics** — GA4 loads in `app/layout.tsx` today. Keep loading analytics before cookie acknowledgement (current honest copy), or block GA until opt-in?
16. **Cookie notice** — Keep “OK” acknowledgement only, or add Reject / cookie-category controls?
17. **Children’s section (counsel)** — Draft says the product is not directed at anyone under **21** (was 18). Confirm 21, or revert to 13/16/18 COPPA-style language while keeping 21+ on gambling copy?
18. **“We do not sell personal information”** — Keep this CCPA-style statement, or limit it after a data-map?
19. **Processors named** — Keep generic “hosting, analytics, auth, payments,” or list vendors by name?

### Pricing and billing

20. **Displayed prices (OWNER DECISION)** — Keep `$5.99` / `$12.99` / `$116.91` on `/pricing`, change the config strings, or unpublish later? **Not approved today.**
21. **Free plan label** — Keep `$0`, or show “Free” with no dollar amount?
22. **Plan set** — Keep Free / Weekly / Monthly / Yearly cards, or drop/add a plan?
23. **Checkout** — Who is the processor, and is refund policy “stated at purchase or required by law” enough?
24. **Free tier promise** — Draft says the free tier may not remain free. Keep that, or commit to a permanent free surface?

### Launch

25. **Draft banners** — Remove `DRAFT – REQUIRES OWNER/COUNSEL REVIEW BEFORE LAUNCH` from HTML comments, `data-legal-status`, and the on-page gold banner only after counsel signs this list?
26. **Last-updated date** — Keep 31 December 2026, or stamp the date of counsel approval?

## Out of scope (intentionally untouched)

- Edge Board Coming Soon flags (`NFL_EDGE_BOARD_PUBLIC_ENABLED`, `CFB_EDGE_BOARD_PUBLIC_ENABLED`).
- Railway, model-service, worker, beat, sealed `data/` seasons.
- C10 secret-header callers and `docs/security/C10_GATE_B_CLOSURE_*`.
- Production-smoke and CFB soak CI.
- Live Stripe / payment-provider calls.

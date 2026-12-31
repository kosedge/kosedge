# Measurement contract — paid subscription funnel (#13)

Date: 2026-12-31  
Status: draft for launch prep  
Property: existing GA4 `G-W8W90FWPT7` only  
Code: `apps/web/lib/analytics/**`

This is the #13 funnel analytics measurement contract. It is a typed event
catalog on the **single existing GA4 tag**. Do not add a second gtag, a second
GA4 property, or a GTM container.

Automatic GA4 `page_view` / enhanced measurement still fire from
`@next/third-parties/google` in `apps/web/app/layout.tsx`. Catalog events below
are **additive custom events** on that same tag.

## Owner decisions (exact choices)

1. **One tag.** Funnel events use `GA4_MEASUREMENT_ID = G-W8W90FWPT7`. No second
   measurement ID.
2. **Custom `ke_*` names.** Do **not** dual-fire GA4 recommended events
   (`sign_up`, `begin_checkout`, `purchase`) in this contract. Dual-firing would
   double-count. Aliases can be added later as an explicit product decision.
3. **No PII.** Catalog parameters are enumerations, pathnames, plan code, and
   optional numeric `value` + `currency`. No email, name, phone, IP, `user_id`,
   Stripe customer id, or query strings.
4. **Identity.** Rely on GA4 `client_id`. Do not call `gtag('set', { user_id })`.
5. **Consent default.** Custom events send when gtag/dataLayer is present unless
   `window.__keAnalyticsConsent === "denied"`. Unset = today's always-on GA4.
6. **Call sites in this brief.** Public pages this job owns: `/` (discovery),
   `/insights` and `/methodology` (free value). Signup / pricing / checkout /
   cancel / renewal helpers are exported for other jobs; those pages are not
   edited here (pricing/legal/trust and Stripe billing are parallel work).

## Event catalog

| Stage             | Event key           | GA4 event name         | When to fire                 | Parameters                                                            |
| ----------------- | ------------------- | ---------------------- | ---------------------------- | --------------------------------------------------------------------- |
| Discovery         | `discovery`         | `ke_discovery`         | Marketing/home land          | `surface`, `page_path`                                                |
| Free value view   | `free_value_view`   | `ke_free_value_view`   | Free Insights or Methodology | `surface`, `page_path`                                                |
| Pricing view      | `pricing_view`      | `ke_pricing_view`      | Pricing page view            | `surface`, `page_path`, optional `plan_code`                          |
| Signup start      | `signup_start`      | `ke_signup_start`      | Signup form shown            | `surface`, `page_path`, optional `method`                             |
| Signup complete   | `signup_complete`   | `ke_signup_complete`   | Account created              | `surface`, `page_path`, optional `method`                             |
| Checkout start    | `checkout_start`    | `ke_checkout_start`    | Checkout session started     | `surface`, `page_path`, `plan_code`, `plan_interval`                  |
| Checkout complete | `checkout_complete` | `ke_checkout_complete` | Paid subscription created    | same + optional `value`, `currency`                                   |
| Cancel            | `cancel`            | `ke_cancel`            | Subscription canceled        | `surface`, `plan_code`, optional `plan_interval`                      |
| Renewal           | `renewal`           | `ke_renewal`           | Subscription renewed         | `surface`, `plan_code`, optional `plan_interval`, `value`, `currency` |

Event names are `[a-z0-9_]{1,40}` and prefixed `ke_` so they cannot collide with
GA4 automatically collected events.

## Allowed parameters

| Param           | Type   | Allowed values                                                                           | Notes                                                                                       |
| --------------- | ------ | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `surface`       | enum   | `home`, `insights`, `methodology`, `pricing`, `signup`, `checkout`, `billing`, `unknown` | Required                                                                                    |
| `page_path`     | string | Pathname only, max 100 chars                                                             | Query and hash stripped. Helper fills from `location.pathname` in the browser when omitted. |
| `plan_code`     | enum   | `pro`                                                                                    | Not a Stripe price or customer id                                                           |
| `plan_interval` | enum   | `month`, `year`                                                                          |                                                                                             |
| `method`        | enum   | `credentials`                                                                            | Signup only. Do not send OAuth email.                                                       |
| `value`         | number | Finite, `>= 0`                                                                           | Checkout complete / renewal only. Amount, not an identity.                                  |
| `currency`      | enum   | `USD`                                                                                    | Required by GA4 if `value` is sent                                                          |

Unknown keys are rejected. The helper never forwards extra fields.

## Forbidden (PII)

Never send: `email`, `name`, `display_name`, `username`, `phone`, `address`,
`ip`, `user_id`, `uid`, `customer_id`, `stripe_customer_id`, `password`, card
PAN, or any string that matches `local@domain.tld`.

`page_path` is stripped to pathname so `/auth/signup?email=` cannot leak into
GA4. Callers that pass an email as `page_path` are rejected.

Enforced in `apps/web/lib/analytics/pii.ts` and covered by unit tests.

## Consent consideration (privacy review)

**Current state:** root layout loads one GA4 tag with no consent management
platform. The public privacy policy describes analytics cookies as needed to
run the site. This brief does **not** edit `/privacy` (legal/trust job).

**Contract behavior:** `trackFunnelEvent` no-ops when
`window.__keAnalyticsConsent === "denied"`. Unset or `"granted"` follows the
existing always-on tag. This is a hook for a CMP, not a CMP.

**Ask for privacy review before EEA/UK paid acquisition:**

- Add a CMP and Google Consent Mode v2 (`analytics_storage` default denied in
  EEA/UK) on the **same** measurement ID — still no second tag.
- Decide whether analytics is strictly necessary vs. requiring opt-in.
- If Consent Mode ships, wire the CMP to set `__keAnalyticsConsent` and the
  official `gtag('consent', 'update', …)` calls. Do not add a duplicate gtag.
- US-only launch can keep the current always-on default; document that choice
  in the privacy policy update, not in this catalog.

Custom funnel events must not run ahead of whatever consent default privacy
review sets. The helper already blocks on explicit deny.

## Call sites

| Event                                        | Wired in this PR                                                             | Intended owner of later wiring |
| -------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------ |
| `ke_discovery`                               | `apps/web/app/page.tsx`                                                      | this brief                     |
| `ke_free_value_view`                         | `apps/web/app/(docs)/insights/page.tsx`, `apps/web/app/methodology/page.tsx` | this brief                     |
| `ke_pricing_view`                            | helper only                                                                  | pricing/legal/trust job        |
| `ke_signup_start` / `ke_signup_complete`     | helper only                                                                  | auth/signup (not Stripe)       |
| `ke_checkout_*` / `ke_cancel` / `ke_renewal` | helper only                                                                  | Stripe billing job             |

Client beacon: `FunnelPageView` in `apps/web/lib/analytics/FunnelPageView.tsx`.
Named helpers (`trackPricingView`, `trackCheckoutComplete`, …) are the API for
other jobs. Import from `@/lib/analytics` or `@/lib/analytics/events`.

## Implementation notes

- `buildFunnelEvent` is pure and is what tests assert.
- `trackFunnelEvent` sends via `window.gtag('event', name, params)` when
  present, else `window.dataLayer.push(['event', name, params])`.
- Missing gtag (ad blocker, script not loaded) → `{ ok: true, sent: false }`.
  Do not throw.
- Server components must not call `trackFunnelEvent` directly; use
  `FunnelPageView`.

## Out of scope

- Second analytics vendor or GTM
- Stake / PLAY tags, NFL public board, Coming Soon flags
- Editing privacy, terms, pricing, Stripe checkout, sitemap, robots
- Paid API calls, live payment, email send

# RC gap-pass new customer-visible strings — 2026-12-31

Riley fact-gate: **every customer-visible string this pass adds**.
Branch: `cursor/rc-integration-20261231` (draft PR #747).
Scope: `/support` page + footer “Support” link. No season year other than 2024.
Not in this list: `/api/health` JSON (`{ok:true,service:"web"}` — not a customer surface), Lighthouse/perf changes (no copy).

Sources only: existing `/contact` copy and public facts already stated in `#730` (`docs/ops/SUPPORT_OPERATIONS_20261231.md`). No new phone numbers. No published response-time hours (desk §4 aims stay internal).

## Footer (`TRUST_FOOTER_LINKS`)

- Support → `/support`

## `/support` document metadata (title + description)

- Support
- Email Kos Edge Support at support@kosedge.com. Response times vary; we're a focused desk, not a call center.

## `/support` visible body

Inherited from `/contact` (same wording, new URL):

- Support _(page h1; `/contact` h1 is Contact)_
- We read everything. Response times vary; we're a focused desk, not a call center.
- Business / partnerships
- Same inbox is fine for now — include "Business" in the subject line. We do not name sportsbooks as partners on this site.
- Before you write
- Account / billing issues → include the email on the account
- Data / privacy requests → say so clearly in the subject
- Product feedback → welcomed; specific beats vague
- Common questions → see the FAQ
- Responsible gambling
- 1-800-GAMBLER
- ncpgambling.org
- Responsible Gaming
- Built on Data. Driven by Edge.

First publication of `#730` public kit language (restatement, not new claims):

- Email support@kosedge.com is the default paid-product intake. No phone queue. No live chat at launch.
- What support exists to do
- Restore access to an account the customer already paid for.
- Answer billing questions (receipt, renewal, cancel, refund-request routing).
- Record data / display issues honestly, without promising a number will change.
- Refer responsible-gaming requests to independent help lines. Kos Edge does not counsel.
- Support does not exist to handicap, to override Coming Soon, to "make a PLAY," or to argue a model vs a market. NFL and CFB public boards stay Coming Soon. Support will not enable those surfaces from a message.
- How to write
- Start the subject with one of:
- [BILLING]
- [ACCESS]
- [DATA]
- [RG]
- [PRIVACY]
- [BUSINESS]
- If this is about billing or access, include the email on the account. If it is a data issue, include the sport / page URL. Do not send full card numbers, CVV, bank passwords, or session cookies.
- Common questions → … or Contact _(Contact was not in this `/contact` bullet)_
- Billing, cancel, and refund copy follow Terms and Privacy. Support does not invent a refund window.
- If you need help with gambling behavior, skip the wait: _( `/contact` omits “skip the wait”; `#730` RG macro includes it)_

## Explicitly not published (still internal to `#730`)

- 1 business day / same calendar day / any §4 desk aim
- Extra helplines (1-800-MY-RESET, GamCare, or others not already on `/contact`)
- Uptime %, accuracy, win-rate, or a public SLA
- Any season year

## Perf (step 3)

No customer-visible strings added or changed.

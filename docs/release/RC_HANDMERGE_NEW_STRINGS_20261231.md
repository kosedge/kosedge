# RC gap-pass new customer-visible strings — 2026-12-31

Riley fact-gate: **every customer-visible string this pass adds or changes**.
Branch: `cursor/rc-integration-20261231` (draft PR #747).
Scope: `/support` page + footer “Support” link + Free vs Pro comparison labels. No season year other than 2024.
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
- Same inbox is fine for now — include "Business" in the subject line.
- Before you write
- Account / billing issues → include the email on the account
- Data / privacy requests → say so clearly in the subject
- Product feedback → welcomed; specific beats vague
- Responsible gambling
- 1-800-GAMBLER
- ncpgambling.org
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
- Billing, cancel, and refund copy follow Terms and Privacy. Support does not invent a refund window.
- If you need help with gambling behavior, skip the wait: _( `/contact` omits “skip the wait”; `#730` RG macro includes it)_

## Explicitly not published (still internal to `#730`)

- 1 business day / same calendar day / any §4 desk aim
- Extra helplines (1-800-MY-RESET, GamCare, or others not already on `/contact`)
- Uptime %, accuracy, win-rate, or a public SLA
- Any season year

## Perf (step 3)

No customer-visible strings added or changed.

## Riley RETURN on `/support` (applied after 9e1e1634)

Cuts only. Helpline number unchanged. `/contact` unchanged (#721 gated copy).

- F1 — deleted: We do not name sportsbooks as partners on this site.
- F2 — deleted: Common questions → see the FAQ or Contact
- F3 — deleted from the Responsible gambling paragraph: the `·` separator and the “Responsible Gaming” → `/responsible-gaming` link. Remaining: 1-800-GAMBLER · ncpgambling.org

## Free vs Pro comparison (Chief, 2026-12-31)

Pro cell on these rows changes from **Included** to **Coming soon**. The badge “Coming soon” already existed on NFL / public CFB rows.

New or changed descriptions (table subtitle under the feature name):

- Route exists and is Pro-gated. Product is Coming soon until a CFB cert exists.
- Entitled KEI line desk. Football KEI Coming soon.

New feature name (row added):

- CFB projections

Rows that now show Coming soon instead of Included:

- CFB Pro slate
- CFB project-game
- CFB projections

**KEI lines** (`/pro/kei-lines`) stays **Included**. That hub is every sport (NBA, NHL, CBB, MLB, WNBA live for Pro; NFL/CFB Coming soon). Note on the row: Football KEI Coming soon.

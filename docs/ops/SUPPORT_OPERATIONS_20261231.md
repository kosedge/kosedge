# Support operations kit — paid subscription launch prep

**Date:** 2026-12-31  
**Status:** DRAFT — desk procedure only. Not a customer SLA. Not a legal policy.  
**Inbox (existing public address):** `support@kosedge.com`  
**Public contact surface (do not edit in this kit):** `/contact`  
**Authority:** owner (Ryan Kos). This file does not authorize deploys, Railway restore, flag flips, or payment calls.

**Locks that apply while this kit is in force**

- `NFL_EDGE_BOARD_PUBLIC_ENABLED` stays **false**. `CFB_EDGE_BOARD_PUBLIC_ENABLED` stays **false**. Coming Soon stays **ON**. NFL **NO-GO**.
- Railway model-service (api / worker / beat) is **deliberately offline** (C10 HOLD). Support must not tell customers the model API is live.
- No paid API calls, purchases, live payment calls, or outbound email from this document. Macros are copy for humans to paste after the owner has chosen a mailbox.
- Refunds, cancellation, and billing copy defer to checkout terms and `/terms`. This kit does not invent a refund window.
- Macros in this file contain **no performance promises**: no win-rate, no edge, no uptime %, no accuracy claims, no “we’ll always reply in X.”

Related public pages (owned elsewhere; this kit does not change them): `/contact`, `/terms`, `/privacy`, `/disclaimer`.

---

## 1. Purpose

Kos Edge is a paid analytics subscription (when checkout is live), not a sportsbook and not a call center. Support exists to:

1. Restore **access** to an account the customer already paid for.
2. Answer **billing** questions (receipt, renewal, cancel, refund-request routing).
3. Record **data / display issues** honestly, without promising a number will change.
4. **Refer** responsible-gaming requests to independent help lines. Kos Edge does not counsel.

Support does **not** exist to handicap, to override Coming Soon, to “make a PLAY,” or to argue a model vs a market.

---

## 2. Contact intake

### 2.1 Channels (launch)

| Channel                        | Use                            | Notes                                                                   |
| ------------------------------ | ------------------------------ | ----------------------------------------------------------------------- |
| Email to `support@kosedge.com` | Default paid-product intake    | Address already published on `/contact`, `/terms`, `/privacy`.          |
| `/contact` page                | How customers find the inbox   | “We read everything. Response times vary.” Do not contradict that line. |
| In-product “Business” subject  | Partnerships, press, wholesale | Same inbox; tag `business`.                                             |
| Payment-processor receipts     | Billing proof                  | Processor sends receipts. Support does not generate card charges.       |
| Status page (design in §8)     | Outage / maintenance truth     | Not a ticket inbox.                                                     |

No phone queue. No live chat at launch unless the owner later chooses a shared-inbox vendor that includes chat (cost = **owner decision**).

### 2.2 What every incoming message should contain

Ask once, in the first reply, if missing. Do not stall a responsible-gaming referral on missing fields.

| Field                                                 | Why                                          |
| ----------------------------------------------------- | -------------------------------------------- |
| Account email (the address used at signup / checkout) | Access and billing lookup                    |
| Approximate purchase or renewal date                  | Receipt / period matching                    |
| Category (see §3)                                     | Routing and target                           |
| Sport / page URL if it is a data issue                | Repro without fishing through sealed seasons |
| Browser + whether they are signed in                  | Access vs cache vs Coming Soon               |
| What they already tried                               | Avoid duplicate processor lookups            |

**Do not ask for:** full card numbers, CVV, bank passwords, Stripe secret keys, `.env` values, Railway tokens, or session cookies. If a customer pastes a secret, do not store it in macros, tickets, or chat. Tell them to rotate it. Record only that a credential was exposed.

### 2.3 Subject tags (customer-facing request)

Ask customers to start the subject with one of:

```
[BILLING] …
[ACCESS] …
[DATA] …
[RG] …
[PRIVACY] …
[BUSINESS] …
```

If they do not, the desk tags it on first touch. `[RG]` is always first-touch even if mixed with billing.

### 2.4 First-touch checklist (desk)

1. Tag category + severity (S1–S4, §6).
2. Confirm account email. If none, reply with the intake questions — except `[RG]`, which gets the referral macro immediately.
3. Search the mailbox for the same email (duplicate threads).
4. If the site is in an open incident, point at the status page (once it exists) **and** still answer the personal request (receipt / cancel).
5. Never flip product flags, never “temporarily enable” NFL/CFB public boards, never restart Railway from a ticket.

### 2.5 Hours and timezone

Internal desk clock: **US Eastern**. Governing law on `/terms` is Virginia. Public copy stays “response times vary.” Internal targets are in §4 and are **not** printed in macros.

---

## 3. Categories

Use exactly these four product categories plus two administrative tags.

### 3.1 Billing

Examples: missing receipt, double charge, renewal date, failed card, “what did I pay,” tax invoice, plan name.

Desk action: look up the customer in the payment processor **dashboard the owner already has** (no new live payment API calls from this kit). Reply with facts from that record. Do not invent charges.

### 3.2 Access

Examples: cannot sign in, Pro features behind a wall, email not verified, subscription shows expired while they believe they paid, password reset mail missing.

Desk action: confirm the account email, subscription status, and whether the surface they want is **Coming Soon** (NFL/CFB public boards) vs a true auth failure. If Coming Soon, say so. Do not grant a one-off board override.

### 3.3 Data issue

Examples: a page is blank, a number looks stale, a player/team is missing, a slate did not load, “your total doesn’t match the book.”

Desk action: capture sport, URL, timestamp (customer local + ET), and a screenshot if they have one. File internally. Do **not** promise a recut, a new projection, or that a sealed season will be opened. Do not search or cite sealed seasons (2017–19, 2022–23, 2025, 2026 warehouse). If Railway is offline, say the model service is not serving live numbers; do not guess.

### 3.4 Responsible gaming referral

Examples: “I need to stop betting,” “this is hurting me,” family members asking how to help, self-exclusion from Kos Edge, any language of harm.

Desk action: send the RG macro **on first touch**. Do not debate. Do not upsell. Do not ask them to “take a break from the model.” Offer account cancellation / pause per §5.3 if they also want the subscription stopped. Kos Edge is not a treatment provider.

### 3.5 Administrative tags (not customer categories)

| Tag        | Use                                                                                    |
| ---------- | -------------------------------------------------------------------------------------- |
| `privacy`  | Access / correct / delete account data (route per `/privacy`; escalate S2)             |
| `business` | Partnerships, press, affiliates                                                        |
| `legal`    | Subpoena, demand letter, terms fight — escalate S1 to owner, do not reply from a macro |
| `abuse`    | Scraping, credential stuffing, threats — escalate S1                                   |

---

## 4. Response targets (internal only)

These are **desk aims**, not customer-facing promises. Do not paste them into macros. Do not publish them as an SLA. The `/contact` page already says response times vary.

| Category                               | First reply aim                                | Close aim                                              | Notes                                            |
| -------------------------------------- | ---------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------ |
| Responsible gaming referral            | Same calendar day, first human or canned touch | Closed when referral + (optional) cancel/pause is sent | Never wait on billing lookup                     |
| Billing — receipt / invoice            | 1 business day                                 | 2 business days                                        | Processor lookup                                 |
| Billing — cancel (end of period)       | 1 business day                                 | 2 business days                                        | Confirm period-end; no “instant disappear” claim |
| Billing — refund request               | 1 business day acknowledge                     | Owner decision; see §6                                 | Do not approve from a macro                      |
| Access                                 | 1 business day                                 | 2 business days                                        | Distinguish Coming Soon vs auth                  |
| Data issue                             | 1 business day acknowledge                     | When a true fact exists; otherwise “logged”            | No ETA for model fixes                           |
| Privacy request                        | 1 business day acknowledge                     | Owner + `/privacy`                                     | Escalation                                       |
| S1 (security, legal, harm, chargeback) | Owner same calendar day                        | Owner                                                  | §6                                               |

**Business days** = Monday–Friday, US Eastern, excluding US federal holidays. Weekend mail is first-touched the next business day except `[RG]` and S1.

Owner may tighten or loosen these aims (**owner decision**). Until then, use the table.

---

## 5. Macros

**Rules for every macro**

- No performance language: none of “accurate,” “edge,” “beat the book,” “uptime,” “99.x%,” “always on,” “we guarantee,” “you’ll recoup,” “PLAY,” “LEAN,” or a numeric reply-time promise.
- No legal rewrite of `/terms` or `/privacy`. Point at those pages.
- Placeholders are `{{LIKE_THIS}}`. Leave them blank rather than inventing values.
- Sign as Kos Edge Support. Do not impersonate the owner unless the owner is actually sending.

### 5.1 Auto-ack (optional, if the mailbox tool supports it)

```
Subject: Re: {{ORIGINAL_SUBJECT}}

Thanks for writing Kos Edge Support.

We received this message at support@kosedge.com. A person on the desk
will read it. Response times vary; we are a focused desk, not a call
center.

If this is about billing or access, include the email on the account.
If you need help with gambling behavior, skip the wait: 1-800-GAMBLER
and ncpgambling.org — more contacts in the signature of our replies.

Kos Edge Support
https://www.kosedge.com/contact
```

### 5.2 Receipt / invoice

```
Subject: Re: [BILLING] Receipt

Thanks for writing.

Paid Kos Edge charges are processed by our payment processor. We do
not store full card numbers.

Please check the inbox used at checkout for the processor receipt
(including spam). If you still need a copy, reply with:

- the email on the account
- approximate purchase or renewal date
- last four of the card only if you have it (never the full number)

We will look up the processor record we already have for that email
and resend the receipt that exists. We will not create a charge to
produce a receipt.

If you also want to cancel renewal, say so and we will use the
cancellation steps.

Kos Edge Support
https://www.kosedge.com/contact
https://www.kosedge.com/terms
```

### 5.3 Cancellation (end of paid period)

```
Subject: Re: [BILLING] Cancel renewal

Thanks for writing. We will stop future renewal on this account when
the processor record matches the email you gave us.

What cancellation means:

- Renewal stops. You keep access through the period you already paid,
  unless a separate owner decision or applicable law says otherwise.
- We do not promise that a given feature will remain available, and we
  do not credit unused days unless the refund policy at purchase or
  the law requires it.
- After the paid period ends, Pro surfaces that require an active
  subscription will not load for this account.

Please confirm the email on the account: {{ACCOUNT_EMAIL}}

Once confirmed, we will mark the processor subscription not to renew
and reply with the period-end date from that record
({{PERIOD_END_DATE_IF_KNOWN}}).

If you also want a refund of time already paid, say so. Refunds follow
the policy stated at purchase or required by law. That request is
routed to the owner; support will not approve it from this message.

Kos Edge Support
https://www.kosedge.com/terms
```

### 5.4 Refund request (acknowledge only — owner decides)

```
Subject: Re: [BILLING] Refund request

Thanks for writing. We received a refund request for the Kos Edge
account on {{ACCOUNT_EMAIL}}.

Refunds follow the policy stated at purchase or required by law
(see https://www.kosedge.com/terms). Support does not approve or deny
refunds from this mailbox. The owner reviews matching processor
records.

Please send, if you have not already:

- email on the account
- approximate charge date and amount as you see it
- reason for the request (short is fine)
- whether you also want renewal cancelled

Do not send full card numbers.

We will confirm when the owner has a decision. This message is not a
decision and not a timeline.

Kos Edge Support
```

### 5.5 Access — sign-in / Pro wall

```
Subject: Re: [ACCESS] Sign-in

Thanks for writing.

To look at access we need the email on the account. If that is not
the address you are writing from, say which one was used at signup
or checkout.

Common cases:

1) Password reset — use the sign-in page “forgot password” flow for
   that email. Check spam. We will not ask you to paste a password
   into email.
2) Paid, but Pro still blocked — tell us the email and about when
   you paid. We will check the subscription record we have. We will
   not invent an entitlement.
3) A football board or number that still says Coming Soon — that is
   an intentional product hold, not an account defect. We cannot
   enable it from support.

Reply with the account email and which URL you are trying to open.

Kos Edge Support
https://www.kosedge.com/contact
```

### 5.6 Access — Coming Soon / NFL NO-GO (do not imply a date)

```
Subject: Re: [ACCESS] Coming Soon

Thanks for writing.

Some Kos Edge surfaces are intentionally not public, including NFL
and CFB public boards while Coming Soon is on. That is a product
hold, not a billing failure on your account.

We cannot turn those surfaces on from support, and we are not giving
a public date in this email.

If you cannot sign in to something that is already listed as
available on the site, reply with the account email and the URL.

Kos Edge Support
```

### 5.7 Data issue (log, no recut promise)

```
Subject: Re: [DATA] Report

Thanks for writing. We logged this as a data / display report. That
is not a promise that a number will change.

Please send (if missing):

- page URL
- sport
- what you saw vs what you expected, in one or two sentences
- date/time you saw it (and timezone)
- whether you were signed in
- a screenshot if you have one

Do not send account passwords. We will not open historical seasons
or rerun production jobs from a support thread.

If the site is fully down, check any status page we have published
and retry later. We do not quote uptime and we do not estimate when
a model will return.

Kos Edge Support
```

### 5.8 Data issue when Railway / model-service is offline

```
Subject: Re: [DATA] Model / live numbers

Thanks for writing.

Live model-service endpoints are not running right now. That is an
operations hold, not something we can reverse from this inbox.

Kos Edge still publishes the marketing site and account pages on
www.kosedge.com. Surfaces that need the model API will not return
live numbers until the owner restores that service through the
existing production process.

We logged your report. We are not giving a restore time in this
email.

If your question is billing, receipt, or cancel, say so and we will
handle that on the account email.

Kos Edge Support
```

### 5.9 Responsible gaming referral (first touch; always)

```
Subject: Re: Help with gambling

Thanks for writing. If gambling is no longer fun, or you want help
for yourself or someone else, please use independent resources.
Kos Edge is not a sportsbook and is not a treatment provider. We
do not counsel.

United States

- 1-800-GAMBLER (1-800-426-2537)
- National Problem Gambling Helpline: 1-800-MY-RESET
  (1-800-697-3738) — call or text
  https://www.ncpgambling.org
- Alternate NCPG number also published for SMS: 1-800-522-4700
- Gamblers Anonymous: 855-222-5542
  https://www.gamblersanonymous.org
- Gam-Anon (family / others affected): 844-475-4213
  https://www.gam-anon.org

United Kingdom

- National Gambling Helpline (GamCare): 0808 8020 133
  https://www.gamcare.org.uk
- GambleAware: https://www.gambleaware.org

Canada and other regions

- Responsible Gambling Council: https://www.responsiblegambling.org
- Local resources where you live (state, provincial, or national
  helplines)

If you also want this Kos Edge subscription cancelled or not
renewed, reply with the email on the account and we will run the
cancellation steps. That is optional and separate from getting help.

Kos Edge Support
https://www.kosedge.com/disclaimer
https://www.kosedge.com/contact
```

### 5.10 Privacy / data request (acknowledge; escalate)

```
Subject: Re: [PRIVACY] Request

Thanks for writing. We received a privacy request for
{{ACCOUNT_EMAIL}}.

Kos Edge handles access, correction, and deletion as described at
https://www.kosedge.com/privacy. This mailbox will route your
request to the owner. This message is not a completion notice.

Please confirm:

- the email on the account
- whether you want access, correction, deletion, or another right
  you believe applies where you live

We will not ask for a password. We will not complete a deletion
from a macro.

Kos Edge Support
```

### 5.11 Close / no further action

```
Subject: Re: {{ORIGINAL_SUBJECT}}

We are closing this thread on our side with the last facts we sent.
If something new comes up, write support@kosedge.com with a new
subject and the email on the account.

Kos Edge Support
```

### 5.12 What macros must never say

- Any win rate, ROI, CLV, or “our line was right.”
- Any uptime, latency, or “we’re back to normal performance.”
- Any date that NFL/CFB public boards will ship.
- Any refund already “approved” or “on the way” before the owner says so.
- Any request that the customer place a bet, or that they should not.
- Any medical, legal, or tax advice.

---

## 6. Escalation to owner

Owner = Ryan Kos. Escalation is a **human handoff**, not a bot, not Slack-from-this-kit (this kit does not post to Slack).

### 6.1 Severity

| Sev | Meaning                                                        | Examples                                                                                                                   | Who                         |
| --- | -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| S1  | Harm, legal, security, money we cannot reverse from a template | Chargeback, stolen account, leaked secret, subpoena, self-harm language beyond RG referral, payment-processor account lock | Owner same calendar day     |
| S2  | Owner judgment required                                        | Refund exception, privacy deletion, press, partnership, “honorary Pro”                                                     | Owner within 1 business day |
| S3  | Desk can close with macros                                     | Receipt, cancel-at-period-end, Coming Soon explanation, data-issue log                                                     | Desk                        |
| S4  | Noise / spam                                                   | Unsolicited SEO, scrape offers                                                                                             | Desk; do not feed           |

### 6.2 Always escalate (do not macro-close)

- Refund of money already captured, including “goodwill.”
- Chargeback or processor dispute.
- Any request to change another person’s account.
- Privacy deletion or export of a full account.
- Threats, doxxing, or law-enforcement contact.
- Asking support to enable NFL/CFB public flags, restore Railway, or run a rematerialize.
- Customer pasted credentials, keys, or `.env` contents.
- Press / podcast / affiliate deal (`business` + S2).
- Responsible-gaming message that also describes an immediate safety emergency: send the RG macro **and** escalate S1. Support is not emergency services; in the US, 911 remains the public emergency number.

### 6.3 Escalation packet (internal)

When handing to the owner, include only:

1. Ticket / thread ID and timestamp (ET).
2. Category + Sev.
3. Account email (not passwords).
4. What the customer asked, in one sentence.
5. What the desk already sent (macro names).
6. Processor facts already visible (last four, amount, period end) — **values from the dashboard, not from guessed env vars**.
7. Recommended owner choice (approve refund / deny / cancel only / legal).

Do not paste secret env names’ **values**. Names of systems are fine: Stripe dashboard, Vercel project `kosedge`, Railway project (offline).

### 6.4 After owner decides

Desk sends a short factual reply: approved / not approved / cancelled / more info needed. Still no performance language. File the decision on the thread.

---

## 7. Support email provider comparison

**Scope:** names and **public pricing pages** only. No signups, no trials started from this kit, no purchases. **Cost for every option below is an owner decision.** Prices change; this table does not quote them.

Launch default until the owner picks otherwise: keep using the existing `support@kosedge.com` mailbox on whatever host already receives it. Switching hosts is an owner change, not a support-desk change.

### 7.1 Mailbox (custom domain `kosedge.com`)

| Provider                                | Role                                           | Public pricing page                                                                    | Cost               | Fit note (non-price)                                                    |
| --------------------------------------- | ---------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------ | ----------------------------------------------------------------------- |
| Google Workspace                        | Business Gmail + Groups for `support@`         | https://workspace.google.com/pricing                                                   | **Owner decision** | Familiar shared label / alias. Not a ticketing product.                 |
| Microsoft 365 Business                  | Outlook + shared mailbox                       | https://www.microsoft.com/en-us/microsoft-365/business/microsoft-365-plans-and-pricing | **Owner decision** | Same: mailbox, not a help desk.                                         |
| Fastmail                                | Independent business mail, custom domain       | https://www.fastmail.com/pricing/                                                      | **Owner decision** | Small-desk mail without Google/Microsoft suite.                         |
| Proton Mail (custom domain / Workspace) | Encrypted mailbox, custom domain on paid plans | https://proton.me/mail/pricing · https://proton.me/business/pricing                    | **Owner decision** | Strong privacy story; shared-inbox features are limited vs a help desk. |

### 7.2 Shared inbox / help desk (sits on top of `support@`)

| Provider   | Role                              | Public pricing page                    | Cost               | Fit note (non-price)                                                  |
| ---------- | --------------------------------- | -------------------------------------- | ------------------ | --------------------------------------------------------------------- |
| Help Scout | Shared inbox, saved replies, Docs | https://www.helpscout.com/pricing/     | **Owner decision** | Matches a 1–2 person paid-SaaS desk. Free plan exists per their page. |
| Freshdesk  | Ticketing + shared inbox          | https://freshdesk.com/pricing          | **Owner decision** | Heavier than launch volume likely needs.                              |
| Zendesk    | Full support suite                | https://www.zendesk.com/pricing/       | **Owner decision** | Enterprise-shaped; extra product surface.                             |
| Front      | Shared inbox + ticketing          | https://front.com/pricing              | **Owner decision** | Strong collaboration; more seats than a solo desk may want.           |
| Zoho Desk  | Ticketing                         | https://www.zoho.com/desk/pricing.html | **Owner decision** | Bundles with Zoho suite if the owner already lives there.             |
| FreeScout  | Self-hosted help desk             | https://freescout.net/                 | **Owner decision** | No vendor inbox fee; owner runs the box. Not a signup from this kit.  |

### 7.3 How to choose (still owner decision)

Pick **mailbox only** if volume stays at a few threads per day and Ryan is the only reader.

Pick **mailbox + Help Scout-class shared inbox** if a second person will answer, or if saved replies / collision-avoidance matter.

Do not pick a vendor in this PR. Do not start a trial. Record the choice in a later owner note.

---

## 8. Status page design

This is a **design**, not an implementation. This kit does not add `/status`, does not touch sitemap/robots, and does not buy a vendor.

### 8.1 Job of the page

Tell paying customers, in one screen, whether **www**, **sign-in**, **checkout / billing portal**, and **model-backed desks** are up, degraded, or intentionally off. It is a truth board. It is not marketing and not an uptime report.

**Never on the page:** win rates, KEI quality, “edge vs market,” SLA percentages, “all systems performing well” as filler, restore ETAs we do not have.

### 8.2 Public URL (owner picks one)

| Option                | URL shape                                 | Cost                                  | Note                                                                                                         |
| --------------------- | ----------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| A. Static page on www | `https://www.kosedge.com/status`          | **Owner decision** (engineering time) | Simple; goes down if Vercel www is down. Parallel jobs own SEO/sitemap — do not ship this path from this PR. |
| B. Separate subdomain | `https://status.kosedge.com`              | **Owner decision**                    | Stays readable if www is down, if hosted off Vercel.                                                         |
| C. Vendor-hosted      | vendor subdomain + optional custom domain | **Owner decision**                    | See §8.6.                                                                                                    |

Recommendation to owner (not executed): **B or C**, so an www outage is still explainable.

### 8.3 Components (fixed list)

Use short names. Map each to the real system without dumping internals.

| Component shown   | Underlying (internal)                        | Launch truth to seed                                                      |
| ----------------- | -------------------------------------------- | ------------------------------------------------------------------------- |
| Website           | Vercel project `kosedge`, www.kosedge.com    | Operational unless Vercel says otherwise                                  |
| Sign-in           | NextAuth / account pages on www              | Operational unless auth is broken                                         |
| Billing           | Payment processor checkout + customer portal | Operational when checkout is live; otherwise “Not launched” — do not fake |
| Model service     | Railway api / worker / beat                  | **Offline by design** (C10 HOLD) until an independent Railway CLEAR       |
| NFL public boards | `NFL_EDGE_BOARD_PUBLIC_ENABLED`              | **Coming Soon** (not an incident)                                         |
| CFB public boards | `CFB_EDGE_BOARD_PUBLIC_ENABLED`              | **Coming Soon** (not an incident)                                         |

Coming Soon is a **product state**, not a red incident. Show it as “Not public” or “Coming Soon,” never “Major outage.”

### 8.4 Component statuses (only these words)

| Status                   | When to use                                                          |
| ------------------------ | -------------------------------------------------------------------- |
| Operational              | We believe the component is serving its published function           |
| Degraded                 | Works, with a known gap (example: checkout up, receipt mail delayed) |
| Partial outage           | Some users or some routes fail                                       |
| Major outage             | Component does not serve                                             |
| Maintenance              | Planned, with a start; end time only if the owner has one            |
| Not public / Coming Soon | Flag-gated; not an incident                                          |
| Offline (hold)           | Railway C10-style intentional stop                                   |

Past 90-day uptime bars are optional and **off by default**. If a vendor draws one automatically, do not advertise it as a promise.

### 8.5 Incident post template (public)

```
Title: {{SHORT_FACT}}   e.g. "Model service offline" / "Sign-in errors"
Severity: Degraded | Partial outage | Major outage | Maintenance
Components: {{LIST}}
State: Investigating | Identified | Monitoring | Resolved

What we know
- {{one factual sentence}}

What we do not know
- {{or "nothing further yet"}}

What you can do
- Billing / cancel / receipt: email support@kosedge.com
- Responsible gambling help: 1-800-GAMBLER · ncpgambling.org

What we are not saying
- We are not quoting a restore time unless the owner has set one.
- We are not claiming model quality, board edges, or site speed.
```

Update cadence (internal): S1 every 30–60 minutes while investigating; otherwise when the fact changes. No empty “we’re still working” spam.

**Resolved** posts say what is working again. They do not say “performance is back” or “faster than before.”

### 8.6 Status-page vendors (names + public pricing pages; cost = owner decision)

| Provider                              | Public pricing page                                   | Cost               | Fit note (non-price)                                                        |
| ------------------------------------- | ----------------------------------------------------- | ------------------ | --------------------------------------------------------------------------- |
| Atlassian Statuspage                  | https://www.atlassian.com/software/statuspage/pricing | **Owner decision** | Includes a free tier per their page; subscriber caps by plan.               |
| Instatus                              | https://instatus.com/pricing                          | **Owner decision** | Free starter page per their page; custom domain on paid.                    |
| Better Stack (status page + monitors) | https://betterstack.com/pricing                       | **Owner decision** | Bundles monitors; owner must still not treat probe times as a customer SLA. |
| Status.io                             | https://status.io/pricing                             | **Owner decision** | Hosted page + custom domain.                                                |

A **static markdown file** on a host the owner already pays for is also valid. Cost = **owner decision** (usually $0 extra). Someone must still update it during an incident.

### 8.7 What not to monitor from the status page

- Individual game lines, KEI, or PLAY tags.
- Celery queues, beat lag, or internal worker names.
- Sealed-season warehouses.
- Payment-processor **test** clocks.
- Any probe that would call a paid third-party API.

Monitors, if any, should hit: `https://www.kosedge.com/api/ping` and the public `/contact` page. Railway `/health` is **not** a public customer promise while the service is held offline; do not list it as Operational.

### 8.8 Subscriber notifications

Email subscribers are optional (**owner decision**). If enabled: opt-in only, no marketing on that list, include an unsubscribe. Do not auto-enroll paying customers.

---

## 9. Responsible-gaming contacts (desk copy)

Send §5.9 as-is. Keep this list with the macros. Kos Edge does not endorse a clinic; these are public referral points.

| Region                                                             | Contact                              | Link / number                                    |
| ------------------------------------------------------------------ | ------------------------------------ | ------------------------------------------------ |
| US (on current `/contact` and `/disclaimer`)                       | 1-800-GAMBLER                        | 1-800-426-2537                                   |
| US (NCPG National Problem Gambling Helpline, 2026 public branding) | 1-800-MY-RESET                       | 1-800-697-3738 (call or text)                    |
| US                                                                 | NCPG site                            | https://www.ncpgambling.org                      |
| US                                                                 | NCPG SMS alternate published by NCPG | 1-800-522-4700                                   |
| US                                                                 | Gamblers Anonymous                   | 855-222-5542 · https://www.gamblersanonymous.org |
| US / international                                                 | Gam-Anon (families)                  | 844-475-4213 · https://www.gam-anon.org          |
| UK                                                                 | GamCare National Gambling Helpline   | 0808 8020 133 · https://www.gamcare.org.uk       |
| UK                                                                 | GambleAware                          | https://www.gambleaware.org                      |
| Canada / broader                                                   | Responsible Gambling Council         | https://www.responsiblegambling.org              |

If a customer is in immediate physical danger, tell them to use local emergency services (911 in the US). Then escalate S1. Support does not stay on the line as a crisis counselor.

Self-exclusion from Kos Edge: treat as cancellation (§5.3) plus a note on the account “do not market.” Do not build a new product flag in this kit.

---

## 10. Launch-week desk script (human)

1. Confirm `support@kosedge.com` still receives mail (owner mailbox login — no secrets in this file).
2. Paste macros into the chosen tool (or a local text file if mailbox-only).
3. Seed the status page (when owner has chosen A/B/C) with **current** truth: www as it is; model service **Offline (hold)**; NFL/CFB **Coming Soon**.
4. Do not send a “we’re live” blast from support.
5. First paid-customer ticket: billing or access only until macros are proven.
6. End of each day: count open threads by category. Escalate anything older than the §4 aim.

---

## 11. Owner decisions (exact choices)

Nothing in this kit is chosen until the owner marks one box per row. Defaults in the “Draft lean” column are recommendations only.

| ID  | Decision                                        | Choices                                                                                                                                      | Draft lean                  |
| --- | ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| D1  | Who reads `support@` on launch                  | (a) Owner only (b) Owner + named deputy                                                                                                      | (a)                         |
| D2  | Mail host                                       | (a) Keep current host of `support@kosedge.com` (b) Google Workspace (c) Microsoft 365 (d) Fastmail (e) Proton                                | (a) until volume hurts      |
| D3  | Help-desk layer                                 | (a) None — mailbox labels only (b) Help Scout (c) Freshdesk (d) Zendesk (e) Front (f) Zoho Desk (g) FreeScout self-host                      | (a) or (b)                  |
| D4  | Spend on D2+D3                                  | **Owner decision** (see public pricing pages in §7; this kit does not pick a plan or price)                                                  | —                           |
| D5  | Adopt §4 internal targets as-is                 | (a) Yes (b) Tighter (write hours) (c) Looser                                                                                                 | (a)                         |
| D6  | Refund exceptions outside purchase policy / law | (a) Never (b) Owner case-by-case (c) Write a public window on legal pages — **not this PR**                                                  | (b)                         |
| D7  | Status page location                            | (a) None at launch (b) `/status` on www (c) `status.kosedge.com` static (d) Atlassian Statuspage (e) Instatus (f) Better Stack (g) Status.io | (a) or (c)                  |
| D8  | Status-page spend                               | **Owner decision** (public pricing pages in §8.6)                                                                                            | —                           |
| D9  | Status email subscribers                        | (a) Off (b) Opt-in                                                                                                                           | (a)                         |
| D10 | Seed Railway component as                       | (a) Offline (hold) (b) Hide the component until CLEAR                                                                                        | (a) — hiding is less honest |
| D11 | Publish 90-day uptime bars                      | (a) No (b) Yes                                                                                                                               | (a)                         |
| D12 | Deputy may approve refunds                      | (a) No — owner only (b) Yes up to $X (owner writes X)                                                                                        | (a)                         |

---

## 12. Out of scope / do not do from this kit

- Merge this draft, mark the PR ready, or push to `deploy-vercel` / `main`.
- Deploy Vercel or Railway; `workflow_dispatch` CLEAR; restore api/worker/beat.
- Flip `NFL_EDGE_BOARD_PUBLIC_ENABLED` or `CFB_EDGE_BOARD_PUBLIC_ENABLED`.
- Edit `/contact`, `/terms`, `/privacy`, `/disclaimer`, pricing pages, sitemap, robots, Stripe billing paths, C10 docs, or `production-smoke`.
- Open sealed seasons or write under `data/`.
- Send mail, create vendor accounts, or run live payment calls.
- Quote vendor prices in later replies; keep pointing at the public pricing URL and **owner decision**.

---

## 13. Document control

|                      |                                                                            |
| -------------------- | -------------------------------------------------------------------------- |
| File                 | `docs/ops/SUPPORT_OPERATIONS_20261231.md`                                  |
| Kind                 | DRAFT ops kit                                                              |
| Customer-legal SoT   | `/terms`, `/privacy`, `/disclaimer`, checkout copy                         |
| Customer-contact SoT | `/contact` + `support@kosedge.com`                                         |
| Next edit            | Owner marks §11; then (separate PR) optional mailbox/status implementation |

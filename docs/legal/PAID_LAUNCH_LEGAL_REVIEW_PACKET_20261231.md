# Kos Edge paid-launch legal / compliance review packet

**Status:** DRAFT for counsel. Not legal advice. Not a clearance.  
**Date:** 31 December 2026  
**Audience:** Owner (Ryan Kos / KosEdge) + outside counsel  
**Scope:** Docs-only packet. No page files edited. No checkout, billing, or trust-page copy changed.

---

## How to use this packet

Each numbered issue:

1. Quotes **current live site text** and URL (verified 2026-12-31 against production).
2. Notes the matching **source file** on `deploy-vercel` @ `b0dcedfd`.
3. Where a **trust-pages draft** exists (PR #721, not live), quotes that draft separately and still treats its pre-selects as unsigned.
4. Lists **options** (product / copy / process).
5. Marks **owner / counsel decision** as an exact choice. Nothing here is a settled legal conclusion.

Items that look like law are **questions for counsel**, with a **source link** when a statute, rule, or official FAQ is cited. Where no official source was confirmed, the packet says so and does **not** invent a citation.

**This document does not:** opine that KosEdge is or is not a sportsbook, tout, gambling advertiser, or “seller” of personal information; decide which state automatic-renewal statutes apply; or approve launch copy.

---

## 0. Snapshot and sources

### 0.1 What was reviewed (live)

Fetched 2026-12-31 from production (www.kosedge.com). Copy matched `deploy-vercel` HEAD `b0dcedfd800c173435b828e9b6d99d80484d6b3f` (PR #718 merged).

| Surface                                                   | Live URL                            | Source file                                                           | Last-updated on page |
| --------------------------------------------------------- | ----------------------------------- | --------------------------------------------------------------------- | -------------------- |
| Terms of Service                                          | https://www.kosedge.com/terms       | `apps/web/app/terms/page.tsx`                                         | August 8, 2026       |
| Privacy Policy                                            | https://www.kosedge.com/privacy     | `apps/web/app/privacy/page.tsx`                                       | August 8, 2026       |
| Disclaimer                                                | https://www.kosedge.com/disclaimer  | `apps/web/app/disclaimer/page.tsx`                                    | _(none)_             |
| Contact                                                   | https://www.kosedge.com/contact     | `apps/web/app/contact/page.tsx`                                       | _(none)_             |
| Pricing (adjacent; owned by parallel job — **read only**) | https://www.kosedge.com/pricing     | `apps/web/app/pricing/page.tsx`, `apps/web/components/ProPricing.tsx` | n/a                  |
| Home (marketing contrast)                                 | https://www.kosedge.com/            | `apps/web/app/page.tsx`                                               | n/a                  |
| Sign up (no age / terms checkbox)                         | https://www.kosedge.com/auth/signup | `apps/web/app/auth/signup/page.tsx`                                   | n/a                  |

Footer legal nav (home + `SiteFooter`): Privacy, Terms, Contact, Disclaimer.

### 0.2 Trust-pages draft (read only — not live)

Live www.kosedge.com still matches `b0dcedfd`. A **parallel draft** landed after this packet’s first pass:

|                  |                                                                                                                  |
| ---------------- | ---------------------------------------------------------------------------------------------------------------- |
| PR               | [https://github.com/kosedge/kosedge/pull/721](https://github.com/kosedge/kosedge/pull/721) (DRAFT; do not merge) |
| Branch           | `cursor/trust-legal-pricing-7b4d`                                                                                |
| Head (when read) | `53017117a222eab1338edc9d947b1a9721cb8599`                                                                       |
| Sign-off list    | `docs/product/TRUST_PAGES_REVIEW_20261231.md` on that branch                                                     |

**This packet does not edit any file owned by that job.** Quotes below are from GitHub file contents on that ref, not from production.

Draft banner on legal pages: `DRAFT – REQUIRES OWNER/COUNSEL REVIEW BEFORE LAUNCH`.

Shared constants (`apps/web/lib/legal/trust-ui.ts` on #721):

> You must be 21 or older to use KosEdge.  
> For entertainment and informational purposes, not betting advice. No guarantees.  
> 1-800-GAMBLER · ncpgambling.org · support@kosedge.com

Live vs draft (counsel still decides; draft is **not** clearance):

| Topic              | Live (www, this packet’s quotes)                                                                           | Draft PR #721 (not live)                                                                                                                                                                                                                                                                                                                 |
| ------------------ | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Age                | Privacy “under 18”; Terms “often 21+”; Disclaimer “in many jurisdictions … 21 or older to gamble”; no gate | Site-wide **“You must be 21 or older to use KosEdge.”** Privacy: “not directed at anyone under 21.” Client `AgeGate` (`localStorage` `kosedge.age-gate.confirmed-21`). Exempt paths: `/terms` `/privacy` `/disclaimer` `/responsible-gaming` `/contact`. **`/faq` is not exempt.** Decline: message + helpline; no hard navigation wall. |
| Refund / cancel    | Terms: “Refunds follow the policy stated at purchase or required by law.” Pricing: “Cancel anytime.”       | Same refund sentence. Adds “Prices and benefits **will be** shown at purchase **when billing is live**.” Pricing amounts unchanged (`$5.99` / `$12.99` / `$116.91`) — marked **not approved**.                                                                                                                                           |
| Auto-renew         | “Subscriptions renew until canceled per the checkout terms”                                                | Same sentence. Still no checkout consent UI.                                                                                                                                                                                                                                                                                             |
| Responsible gaming | Disclaimer + Contact only; `/responsible-gaming` **404**                                                   | New `/responsible-gaming`; Terms/Disclaimer/Contact/footer/age-gate link it. Helpline still **1-800-GAMBLER**.                                                                                                                                                                                                                           |
| Privacy / cookies  | Generic “analytics cookies”; no banner; GA4 always on                                                      | Names **Google Analytics**; “A cookie notice appears on first visit.” `CookieNotice` is **OK only**; Privacy: “Dismissing the cookie notice … **does not currently block analytics**.”                                                                                                                                                   |
| New routes         | —                                                                                                          | `/faq`, `/responsible-gaming`                                                                                                                                                                                                                                                                                                            |
| Footer             | Privacy, Terms, Contact, Disclaimer                                                                        | Pricing, About, FAQ, Contact, Terms, Privacy, Disclaimer, Responsible Gaming                                                                                                                                                                                                                                                             |

Draft owner/counsel list in `TRUST_PAGES_REVIEW_20261231.md` (choices 1–26) overlaps this packet’s §9. **Neither list is signed.** Prefer this packet’s sourced options (especially 1-800-GAMBLER vs 1-800-522-4700, 18 vs 21, ROSCA/ARL) when the two drafts pre-select differently.

### 0.3 What is _not_ live yet (observed in source; not a conclusion)

- Paid checkout is not wired. `ProPricing` comment: “Until checkout is fully launched, route paid-plan users through signup/pricing.” Paid CTAs send users to `/auth/signup?callbackUrl=/pricing`.
- No Stripe (or other processor) route, webhook, or env-name appears in this SHA’s web app. `docs/API.md` still labels `POST /api/webhooks/stripe` as **Future**. Parallel Stripe-billing work is out of scope; do not assume a processor from this packet.
- Sign-up collects email, optional name, password (min 8). No age attestation, no Terms/Privacy checkbox, no responsible-gaming acknowledgment.
- No cookie-consent / CMP component (`CookieBanner` / `cookie consent` search in `apps/web` source: none).
- GA4 loads on every page via root layout (`GoogleAnalytics` + measurement ID `G-W8W90FWPT7` in `apps/web/lib/analytics/ga4.ts` — ID is a public client identifier, not a secret).
- Prisma `User` has `subscriptionStatus` / `subscriptionPlan` (`weekly` \| `monthly` \| `yearly`) / dates. Entitlement is role or `ACTIVE` + unexpired `subscriptionEnd`. There is no in-product cancel/refund UI in this SHA.

### 0.4 Locks observed (launch ops; not legal)

`NFL_EDGE_BOARD_PUBLIC_ENABLED` and `CFB_EDGE_BOARD_PUBLIC_ENABLED` remain false in `.env.example` comments. Railway services are deliberately offline. This packet does not change flags, CI, or C10 files.

---

## 1. Refund and cancellation policy

**Question for counsel.**

### 1.1 Current site text

**https://www.kosedge.com/terms** — Subscriptions / Pro:

> Prices and benefits are shown at purchase  
> Billing is handled by our payment processor  
> Subscriptions renew until canceled per the checkout terms  
> We may change pricing or plan features with notice where required  
> Refunds follow the policy stated at purchase or required by law

**https://www.kosedge.com/pricing** (and `ProPricing.tsx`):

> No pick-selling. Process over vibes. Cancel anytime.

Weekly card:

> Full Pro desk for a short look. Cancel anytime.

Paid-plan footnote:

> Cancel anytime • Instant access

`apps/web/app/pricing/page.tsx` footer (present in source; confirm in UI when checkout is live):

> Taxes may apply. Cancel anytime. Upgrade/downgrade anytime.

**https://www.kosedge.com/contact**:

> Account / billing issues → include the email on the account

Contact path is email-only: `support@kosedge.com`. No stated SLA, no in-account cancel button, no refund window, no “unused days” language, no chargeback policy.

### 1.2 Observation (fact, not law)

Terms **defer** refunds to “the policy stated at purchase or required by law.” Pricing **promises** cancel anytime. There is currently **no purchase flow** and therefore **no purchase-stated refund policy**. If paid launch turns on auto-renew without a written refund/cancel policy at the charge step, Terms and Pricing will conflict, and the “stated at purchase” pointer will point at nothing.

### 1.3 Options (product + copy)

| ID  | Option                                                                                                                                                                   | Notes for counsel                                                                                                                                                               |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | **No refunds; cancel stops future renewals only.** Access continues through the paid period. State that clearly at checkout, in Terms, and in the post-purchase receipt. | Aligns “cancel anytime” with “no cash refund” if both are disclosed. Counsel: is “cancel anytime” misleading without the no-refund clause in the same view?                     |
| R2  | **Pro-rata refund on unused time** (weekly / monthly; annual pro-rata or unused months).                                                                                 | Operationally heavier; may reduce chargebacks. Counsel: interaction with processor dispute rules.                                                                               |
| R3  | **Short cooling-off window** (e.g. 24h / 3 days / 7 days) then R1.                                                                                                       | Common SaaS pattern. Counsel: some state automatic-renewal statutes address refunds after cancel; do not assume a federal cooling-off right for digital goods without a source. |
| R4  | **Annual plan: no refund after X days; monthly/weekly: R1 or R3.**                                                                                                       | Yearly is `$116.91` on the pricing page — treat as a distinct disclosure.                                                                                                       |
| R5  | **Case-by-case goodwill refunds** via `support@kosedge.com` only, with a public “we may refund at our discretion” sentence.                                              | Counsel: does discretionary language undercut a firm no-refund clause?                                                                                                          |

### 1.4 Placement options

- Checkout checkbox + order confirmation email (retainable).
- Dedicated `/refunds` or a Terms subsection that Pricing links.
- In-account **Cancel subscription** control (same medium as sign-up — see Issue 2).

### 1.5 Owner / counsel decision

**QUESTION FOR COUNSEL + OWNER — pick one:**

- [ ] **R1** No refunds; cancel = no future charges; access through period end
- [ ] **R2** Pro-rata unused time
- [ ] **R3** Cooling-off then R1. Window: **\_** days
- [ ] **R4** Split by plan (specify): **\_**
- [ ] **R5** Discretionary only
- [ ] Other (write): **\_**

**Cancel mechanism (must match the chosen policy):**

- [ ] In-account one-click cancel before next charge
- [ ] Email cancel to `support@kosedge.com` (state processing time)
- [ ] Processor customer portal (name the processor when billing job lands — **do not invent**)
- [ ] Combination: **\_**

**Who implements copy after counsel signs:** trust-pages job (#721) / billing job — **not this packet**.

**Trust-pages draft (#721) vs this issue:** still uses “Refunds follow the policy stated at purchase or required by law” and does **not** pick R1–R5. Pricing still says cancel anytime. Treat #721 as implementing **placement**, not a refund decision.

---

## 2. Auto-renewal disclosure

**Question for counsel.**

### 2.1 Current site text

**https://www.kosedge.com/terms**:

> Subscriptions renew until canceled per the checkout terms

**https://www.kosedge.com/pricing** (live):

Plans shown: Free `$0`; Weekly `$5.99 per week`; Monthly `$12.99 per month`; Yearly `$116.91 per year`.

> Cancel anytime.

No checkout page currently discloses: that the plan **automatically renews at the same cadence and price unless canceled**; the **renewal date**; **how to cancel before the next charge**; or that **yearly auto-renews for another year**.

Sign-up (**https://www.kosedge.com/auth/signup**) does not mention billing, renewal, or Terms.

### 2.2 Source links (federal and selected states) — for counsel to apply, not conclusions

Counsel should determine **whether** each instrument applies to KosEdge’s facts (internet negative-option sale of a digital analytics subscription to consumers in that state). This packet does **not** conclude applicability.

| Instrument                                                    | Why it is on the list                                                                                                                                                                                            | Official / primary source                                                                                                                                                                                                                                                                           |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ROSCA § 4                                                     | Online negative-option / auto-renew charges: disclose material terms **before** taking billing info; express informed consent; simple stop-recurring mechanism                                                   | [15 U.S.C. § 8403](https://www.law.cornell.edu/uscode/text/15/8403) (House: [uscode.house.gov t15/s8403](https://uscode.house.gov/us/usc/t15/s8403/))                                                                                                                                               |
| FTC Act § 5                                                   | Unfair / deceptive acts (including subscription practices)                                                                                                                                                       | [15 U.S.C. § 45](https://www.law.cornell.edu/uscode/text/15/45)                                                                                                                                                                                                                                     |
| 2024 FTC “Click to Cancel” / Negative Option Rule **vacated** | 8th Circuit vacated the 2024 amendments; FTC recodified the **pre-2024** (1973 prenotification) rule effective **2026-02-12**. An ANPRM followed in March 2026; **not a live 2024-style rule** as of this packet | [Federal Register 2026-02866](https://www.federalregister.gov/documents/2026/02/12/2026-02866/revision-of-the-negative-option-rule-withdrawal-of-the-cars-rule-removal-of-the-non-compete-rule-to); case name in that notice: petitions consolidated in the 8th Circuit                             |
| California Automatic Renewal Law                              | Clear/conspicuous auto-renew terms; retainable acknowledgment; easy cancel; **annual** renewal notice windows                                                                                                    | [Cal. Bus. & Prof. Code §§ 17600–17606](https://leginfo.legislature.ca.gov/faces/codes_displayText.xhtml?article=9&chapter=1.&division=7.&lawCode=BPC&part=3.&title=) (see especially [§ 17602](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=BPC&sectionNum=17602.)) |
| New York automatic renewal                                    | Material terms before consent; affirmative consent; cancel as easy as consent / same medium; retainable notice; annual / trial reminder windows                                                                  | [N.Y. GBL § 527-a](https://www.nysenate.gov/legislation/laws/GBS/527-A)                                                                                                                                                                                                                             |

**Not inventoried here as a complete 50-state survey.** Counsel should add Vermont, D.C., Colorado, Illinois, and any other mini-ROSCA / ARL that counsel treats as in-scope for launch geo. Do not treat this table as exhaustive.

### 2.3 Gaps vs current copy (factual)

| ROSCA-style element (from § 8403 text)                   | Present on live site?                                                                                           |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Clear text of **all material terms before billing info** | No checkout; Terms say “per the checkout terms.” Pricing shows price + “Cancel anytime,” not renewal mechanics. |
| Express informed consent **before charge**               | Sign-up has no consent checkbox. No charge flow in this SHA.                                                    |
| Simple mechanism to **stop recurring charges**           | Contact email only. Pricing says cancel anytime; no control exists.                                             |

California § 17602 (if counsel finds it applies) additionally discusses: retainable acknowledgment; cancellation described in that acknowledgment; and, for an **initial term of one year or longer**, a notice **15–45 days** before renewal. Yearly plan on site is `$116.91 per year`.

### 2.4 Options

| ID  | Option                                                                                                                                                                                                         |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1  | **Checkout-gated consent:** unchecked box “I authorize KosEdge to charge $X every [week/month/year] until I cancel. I can cancel at [path].” Link Terms + refund policy. Do not collect PAN until that screen. |
| A2  | **Processor-hosted billing portal** as the cancel path, named in Terms and receipt. Counsel: is that “as easy as sign-up” under NY § 527-a if sign-up is on-site and cancel is off-site?                       |
| A3  | **In-account cancel that is immediately effective** for future charges, plus email confirmation.                                                                                                               |
| A4  | **Do not sell annual auto-renew at launch** (monthly/weekly only) until annual-notice ops exist.                                                                                                               |
| A5  | **No auto-renew** (prepaid, expires; user re-buys). Avoids negative-option design; worse conversion.                                                                                                           |

### 2.5 Owner / counsel decision

**QUESTION FOR COUNSEL + OWNER — pick one primary model:**

- [ ] **A1 + A3** On-site consent + on-site cancel
- [ ] **A1 + A2** On-site consent + processor cancel portal
- [ ] **A4** No yearly SKU until notice ops exist
- [ ] **A5** Prepaid, no auto-renew
- [ ] Other: **\_**

**Geo at launch (drives which ARLs to design for):**

- [ ] US all states
- [ ] US excluding: **\_**
- [ ] Virginia residents only at first
- [ ] Other: **\_**

**Annual reminder email (if yearly SKU ships):**

- [ ] Yes, 15–45 days pre-renewal (CA-shaped)
- [ ] Yes, counsel-specified window: **\_**
- [ ] No yearly SKU

**Trust-pages draft (#721) vs this issue:** Terms still say “Subscriptions renew until canceled per the checkout terms.” No clickwrap, no renewal date, no cancel control. Draft does **not** close ROSCA/ARL questions.

---

## 3. Age rule consistency (18 vs 21+)

**Question for counsel.**

### 3.1 Current site text (inconsistent)

**https://www.kosedge.com/privacy** — Children:

> KosEdge is not directed at children under 18. We do not knowingly collect their data.

**https://www.kosedge.com/terms** — Eligibility:

> You must be able to form a binding contract and comply with the laws where you live. Where gambling is regulated by age, you must meet that age (often 21+). If betting is illegal where you are, do not use this information to wager.

**https://www.kosedge.com/disclaimer** — Your responsibility:

> In many jurisdictions you must be 21 or older to gamble. If betting is illegal where you are, do not use this information to wager.

**https://www.kosedge.com/auth/signup:** no age field, no 18+/21+ checkbox.

**https://www.kosedge.com/contact** and footer: no age line.

### 3.2 Source links showing **variation in sports-betting age** (examples, not a 50-state chart)

These sources regulate **sports betting / lottery wagering**, not (on their face) an analytics website. Counsel must decide whether KosEdge should **mirror wagering age**, **contract age (18 in most US states)**, or **split** (18 to subscribe; 21+ to use for wagering).

| Jurisdiction                     | Age in cited text                                      | Source                                                                                                                                                                                                                                        |
| -------------------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Virginia (sports bet)            | Under 21 may not have a sports bet accepted            | [Va. Code § 58.1-4040](https://law.lis.virginia.gov/vacode/58.1-4040/); permit-holder age verification [11VAC5-80-50](https://law.lis.virginia.gov/admincode/title11/agency5/chapter80/section50/)                                            |
| Montana (lottery / sports wager) | May not be sold to / purchased by persons under **18** | [Mont. Code Ann. § 23-7-302](https://mca.legmt.gov/bills/MCA/title_0230/chapter_0070/part_0030/section_0020/0230-0070-0030-0020.html); age verification [ARM 2.63.410](https://www.law.cornell.edu/regulations/montana/Mont-Admin-r-2.63.410) |
| COPPA (federal, children online) | Under **13** (parental consent for covered collection) | [FTC COPPA Rule](https://www.ftc.gov/legal-library/browse/rules/childrens-online-privacy-protection-rule-coppa)                                                                                                                               |

Privacy’s “under 18” is **not** the same as COPPA’s 13. Terms’ “often 21+” is **not** true in every US sports-betting state (Montana 18 is a documented counterexample). Disclaimer’s “in many jurisdictions you must be 21” is closer to a description, but still not a site rule.

### 3.3 Options

| ID  | Option                                                                                                                                                         | Copy implication                                                                       |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| G1  | **Hard 21+ to create an account / subscribe.** Attestation at sign-up + Terms + Privacy aligned to 21.                                                         | Simplest US sports-betting-adjacent posture. Excludes 18–20 even where wagering is 18. |
| G2  | **18+ to subscribe; 21+ (or local legal age) to use the product to wager.** Privacy stays 18; Terms/Disclaimer keep wagering-age warning; sign-up attests 18+. | Matches “analytics vs betting” split if counsel accepts it.                            |
| G3  | **18+ everywhere; wagering-age warning only.**                                                                                                                 | Aligns Privacy; weakens 21+ language.                                                  |
| G4  | **Local legal age to wager, 18+ to view.** Same as G2 with geo/IP later (heavy).                                                                               | Do not ship geo-block without counsel + ops.                                           |

### 3.4 Owner / counsel decision

**QUESTION FOR COUNSEL + OWNER — pick one:**

- [ ] **G1** 21+ account
- [ ] **G2** 18+ account; wagering-age warning (local law / often 21)
- [ ] **G3** 18+ only
- [ ] **G4** Other: **\_**

**Sign-up attestation:**

- [ ] Required checkbox (text drafted by counsel)
- [ ] Date-of-birth field + block under chosen age
- [ ] Neither (counsel accepts browsewrap eligibility only)

**Align live copy after the choice (trust-pages job #721, not this PR):** Privacy “children under 18”; Terms “often 21+”; Disclaimer “21 or older to gamble.”

**Trust-pages draft (#721) already implemented G1 in unpublished copy:** “You must be 21 or older to use KosEdge.” Their review doc choice 5 still asks counsel to keep 21+ everywhere **or** split 21+ gambling vs 13/16/18 COPPA. Age gate is `localStorage`, not account attestation (their choices 6–7). **Question for counsel:** G1 on a research-analytics site may over-block 18–20 users in states where sports wagering is 18 (Montana example in §3.2). Draft is not a signed G1.

---

## 4. Responsible gaming placement

**Question for counsel.**

### 4.1 Current site text and placement

**https://www.kosedge.com/disclaimer** — heading “Responsible gambling”:

> If betting is no longer fun, or you need help, resources are available:  
> 1-800-GAMBLER  
> ncpgambling.org  
> Local responsible-gambling resources in your area

Tel link: `tel:18004262537`. External: `https://www.ncpgambling.org`.

**https://www.kosedge.com/contact** — heading “Responsible gambling”:

> If you need help with gambling behavior: 1-800-GAMBLER · ncpgambling.org

**Not on:** home, pricing, sign-up, terms, privacy, footer (footer is Privacy / Terms / Contact / Disclaimer only), Pro chrome, Edge Board.

Home marketing (**https://www.kosedge.com/**) uses betting language **without** a helpline:

> Data-driven sports betting built around best-line shopping, strict thresholds, bankroll tools, and tracking that respects the long game.  
> Sharper Data. Smarter Bets.  
> Threshold-based. Long-term focused. Built for disciplined bettors.

### 4.2 Helpline number — NCPG’s own 2025 change (source, not a KosEdge duty finding)

NCPG published that as of **2025-09-29** it **no longer** operates 1-800-GAMBLER as the National Problem Gambling Helpline™, and uses **1-800-522-4700** instead; it also flags **trademark** control of 1-800-GAMBLER by the Council on Compulsive Gambling of New Jersey.

Source: [NCPG Helpline Stakeholder FAQ](https://www.ncpgambling.org/helpline-stakeholder-faq/) (page still live 2026-12-31; FAQ dated 2025-09-29). NCPG states it cannot advise on state rules that still **require** 1-800-GAMBLER vs trademark permission.

**Question for counsel:** May KosEdge keep `1-800-GAMBLER` + `ncpgambling.org` as today; switch to `1-800-522-4700`; show both; and/or add state-specific numbers if counsel concludes advertising rules for **sports-betting operators** do or do not attach to an analytics subscription?

### 4.3 Example state advertising rules (operators — applicability to KosEdge is a counsel question)

Do **not** treat these as automatically binding on a non-licensee analytics site. They illustrate why placement and number choice matter **if** counsel classifies marketing as gambling advertising.

| Example                                                                | What the cited text requires of **its** regulated advertisers               | Source                                                                                                                                               |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| New York (casino / mobile sports wagering advertising)                 | Problem-gambling hotline; NY-specific examples include 877-8-HOPENY         | [NY Gaming Commission — Advertising restrictions](https://gaming.ny.gov/advertising-restrictions) (PML § 1363; 9 NYCRR § 5325.6 quoted on that page) |
| Colorado (licensed gaming advertising, rule text effective 2026-01-14) | Prominent “Gambling problem? Call or TEXT 1-800-GAMBLER” on listed ad types | [Colorado SBG Rule 29 PDF](https://sbg.colorado.gov/sites/sbg/files/documents/Rule29-011426.pdf)                                                     |
| Virginia sports-betting **permit holder** ads                          | Among other items: do not target persons under 21                           | [Va. Code § 58.1-4034(E)](https://law.lis.virginia.gov/vacodefull/title58.1/chapter40/article2/)                                                     |

### 4.4 Options

| ID  | Option                                                                                                                |
| --- | --------------------------------------------------------------------------------------------------------------------- |
| H1  | Keep helpline **only** on Disclaimer + Contact (status quo).                                                          |
| H2  | Add a **sitewide footer** line (helpline + link) on every page that uses `SiteFooter` **and** the home custom footer. |
| H3  | Add helpline on **pricing + checkout + sign-up** (paid funnel).                                                       |
| H4  | Add helpline on **home hero** (betting marketing surface).                                                            |
| H5  | Replace or pair 1-800-GAMBLER with **1-800-522-4700** per NCPG FAQ; keep ncpgambling.org.                             |
| H6  | Geo-specific numbers (NY HOPENY, etc.) — only if counsel says operator-style ad rules apply.                          |

### 4.5 Owner / counsel decision

**QUESTION FOR COUNSEL + OWNER:**

**Placement (select all that apply):**

- [ ] **H1** Disclaimer + Contact only
- [ ] **H2** Global footer
- [ ] **H3** Paid funnel
- [ ] **H4** Home / betting marketing
- [ ] **H6** Geo numbers (list): **\_**

**Number / mark:**

- [ ] Keep 1-800-GAMBLER + ncpgambling.org
- [ ] Switch to 1-800-522-4700 + ncpgambling.org
- [ ] Show both
- [ ] Counsel to obtain CCGNJ permission if 1-800-GAMBLER is retained

**Does counsel treat KosEdge consumer marketing as “gambling advertising” under any named state rule?**

- [ ] No — RG is voluntary / reputational
- [ ] Yes, in states: **\_**
- [ ] Unsure; do not run paid ads until classified

**Trust-pages draft (#721) vs this issue:** Adds `/responsible-gaming` and footer/age-gate links (**H2/H3-adjacent**). Helpline remains **1-800-GAMBLER** (their choice 8). Does **not** put the helpline on the live home hero. NCPG FAQ (2025-09-29) about 1-800-GAMBLER trademark / 1-800-522-4700 is **not** reflected in #721 — still **question for counsel**.

---

## 5. Privacy disclosures — analytics and payments

**Question for counsel.**

### 5.1 Current site text

**https://www.kosedge.com/privacy** (last updated August 8, 2026):

> **Account data** — email, name/display name, password or auth tokens if you create an account  
> **Subscription / billing data** — handled by our payment processor; we do not store full card numbers  
> **Usage data** — pages viewed, feature use, device/browser basics, approximate location from IP  
> **Communications** — messages you send us (support, feedback)  
> **Cookies / similar tech** — session, preference, and analytics cookies needed to run the site

> We share data only with service providers who help us operate (hosting, analytics, auth, payments), or when required by law. Providers process data under their own terms.

> We do not sell your personal information.

> Control cookies via browser settings.

> Depending on where you live, you may have additional rights under applicable privacy law. Contact us to exercise them.

Privacy questions: Contact page or `support@kosedge.com`.

**What Privacy does _not_ name:** Google Analytics / GA4, Google LLC, Vercel, any payment processor, Sentry, NextAuth cookie names, ad/cross-context “share,” a “Do Not Sell or Share” link, retention periods, lawful bases, international transfers, or a cookie table.

### 5.2 What the product actually loads (source facts)

| Mechanism                                                    | Where                                                                             | Named on Privacy page?                  |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------- | --------------------------------------- |
| GA4 via `@next/third-parties/google` `GoogleAnalytics`       | `apps/web/app/layout.tsx` (all pages)                                             | No (generic “analytics”)                |
| Measurement ID `G-W8W90FWPT7`                                | `apps/web/lib/analytics/ga4.ts`                                                   | No                                      |
| CSP allows `googletagmanager.com` and `google-analytics.com` | `apps/web/lib/security/headers.ts`                                                | No                                      |
| Session: NextAuth JWT (`session.strategy: "jwt"`)            | `apps/web/lib/auth/config.ts`                                                     | “auth tokens” / cookies only in general |
| Optional Sentry (`NEXT_PUBLIC_SENTRY_DSN`)                   | `apps/web/sentry.*.config.ts`, README                                             | No                                      |
| Payments                                                     | Not implemented in this SHA; Terms/Privacy already speak of a “payment processor” | Processor unnamed                       |
| Cookie consent / Google Consent Mode                         | Not present                                                                       | N/A                                     |

GA4 is third-party JavaScript that can set cookies and send usage data (including IP-derived location, which Privacy already mentions as “approximate location from IP”) to Google. Whether that is a “sale” or “share” under CPRA is **question for counsel** (see 5.3). There is no in-product opt-out except “browser settings.”

### 5.3 Source links (privacy — applicability is a counsel question)

| Topic                                                                                                    | Source                                                                                                                                                                                                                                             |
| -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CPRA / CCPA right to opt out of **sale or sharing**; “Do Not Sell or Share My Personal Information”      | [Cal. Civ. Code § 1798.120](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=CIV&sectionNum=1798.120.)                                                                                                                  |
| CCPA “business” thresholds and definitions (counsel must apply)                                          | [Cal. Civ. Code Title 1.81.5](https://leginfo.legislature.ca.gov/faces/codes_displayText.xhtml?division=3.&lawCode=CIV&part=4.&title=1.81.5.)                                                                                                      |
| Virginia CDPA **thresholds** (100,000 consumers **or** 25,000 + >50% revenue from selling personal data) | [Va. Code § 59.1-576](https://law.lis.virginia.gov/vacode/59.1-576/); VA OAG summary current as of 2026-07-01: [PDF](https://www.oag.state.va.us/CONSUMER-PROTECTION/files/tips-and-info/Virginia-Consumer-Data-Protection-Act-Summary-7-1-26.pdf) |
| CAN-SPAM (if marketing email is sent)                                                                    | [FTC CAN-SPAM guide](https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business)                                                                                                                                       |
| COPPA (under 13)                                                                                         | [FTC COPPA Rule](https://www.ftc.gov/legal-library/browse/rules/childrens-online-privacy-protection-rule-coppa)                                                                                                                                    |

**Question for counsel:** At launch volume, is KosEdge a CCPA “business”? A VCDPA “controller”? Does GA4 (and any future ads pixel) constitute CPRA “share”? Does “we do not sell” without a share/opt-out link create a mismatch if Google is a third party receiving identifiers?

### 5.4 Options

| ID  | Option                                                                                                                                                                                                                      |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1  | **Name processors in Privacy:** GA4 (Google), hosting (Vercel), auth (NextAuth / [db host]), payments (**name when billing job lands**), optional Sentry. Link each provider’s policy.                                      |
| P2  | **Cookie table** (strictly necessary vs analytics vs marketing) + CMP / consent banner before GA4 loads.                                                                                                                    |
| P3  | **Load GA4 only after consent** (or IP-geo EU/UK/CA). Until then, first-party analytics only.                                                                                                                               |
| P4  | **Remove GA4** until Privacy + consent catch up.                                                                                                                                                                            |
| P5  | **Do Not Sell or Share** link + GPC honoring — if counsel finds CPRA share/sale.                                                                                                                                            |
| P6  | **Privacy request path:** dedicated `privacy@` or in-product; stated response time. Contact today is the same `support@` inbox.                                                                                             |
| P7  | **Payments:** state that card data is collected by [processor], KosEdge stores token / last4 / subscription id only (confirm against billing job; do not guess fields). PCI language only if counsel/processor requires it. |

### 5.5 Owner / counsel decision

**Analytics:**

- [ ] **P4** No GA4 at paid launch
- [ ] **P2+P3** CMP then GA4
- [ ] **P1 only** (name GA4; keep always-on) — counsel accepts
- [ ] Other: **\_**

**CPRA / “sell” vs “share”:**

- [ ] Counsel concludes no sale/share; keep “we do not sell”; no DNSMPI link
- [ ] Add DNSMPI + GPC because of GA4 / ads
- [ ] Other: **\_**

**VCDPA:**

- [ ] Below threshold / not in scope at launch (counsel)
- [ ] In scope — add VA consumer-rights section
- [ ] Unknown — measure unique consumer count before claiming either

**Payments disclosure (when processor is chosen):**

- [ ] Name processor + link in Privacy **before** first charge
- [ ] Generic “payment processor” is enough (counsel)

**Trust-pages draft (#721) vs this issue:** Names Google Analytics; cookie banner is **OK-only** and **does not block GA4** (honest copy; their choices 15–16). Still says “We do not sell your personal information” with no CPRA share/opt-out link (choice 18). Processors still generic except GA (choice 19). Maps to **P1-partial**, not P2+P3.

---

## 6. State-issues checklist for **marketing a betting-analytics subscription**

**Question for counsel.** This is a **worklist**, not a finding that any listed statute applies. Marketing contrast is quoted so counsel can classify the product.

### 6.1 How the site describes itself (tension)

**Analytics / not a book (legal pages):**

https://www.kosedge.com/terms:

> KosEdge provides sports analytics, projections, tools, and educational content for entertainment and informational purposes.  
> It is not a sportsbook, financial advisor, or betting service. Nothing here is financial, legal, or betting advice.

https://www.kosedge.com/disclaimer:

> Nothing on this site is financial, legal, tax, or betting advice.  
> KosEdge is not a sportsbook, broker, or advisor. We do not place bets for you and we do not tell you that you must wager.  
> Model outputs, KEI lines, edges, tags (including PLAY / LEAN) … are research estimates, not guarantees and not instructions to bet.

https://www.kosedge.com/pricing:

> No pick-selling. Process over vibes.

**Betting-forward marketing (home):**

https://www.kosedge.com/:

> Data-driven sports betting …  
> Sharper Data. Smarter Bets.  
> Built for disciplined bettors.

**About** (https://www.kosedge.com/about): “professional multi-sport analytics and **handicapping** desk”; “We promise that betting with a real process beats betting without one.”

**Question for counsel:** For advertising, consumer-protection, and gambling-adjacent rules, is the product (a) information/software, (b) tout / pick service despite “No pick-selling,” (c) gambling advertising, or (d) mixed? PLAY / LEAN tags and “Smarter Bets” are the sharpest facts.

### 6.2 Checklist (counsel to mark In / Out / N/A)

Use one row per issue. “Source” is a starting official link, **not** a conclusion that it binds KosEdge.

| #   | Issue                                                                     | Why it appears in this launch                                                                                                                                                                                                                                 | Starting source                                                                                                                                                          | Counsel: In scope?     |
| --- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------- |
| S1  | **Product classification** (software vs tout vs gambling ad)              | Home vs Terms/Disclaimer/Pricing conflict                                                                                                                                                                                                                     | FTC Act § 5 [15 U.S.C. § 45](https://www.law.cornell.edu/uscode/text/15/45)                                                                                              | [ ] In [ ] Out [ ] N/A |
| S2  | **Where marketing may run** (paid social, search, affiliates, email, SMS) | No geo fence; no ad-review SOP in these pages                                                                                                                                                                                                                 | Same + state AG UDAP statutes (counsel to list)                                                                                                                          | [ ] In [ ] Out [ ] N/A |
| S3  | **Age in ads** (21+ vs 18+ creative; no underage targeting)               | VA permit-holder ads must not target under 21 **if** that statute is analogized                                                                                                                                                                               | [Va. Code § 58.1-4034(E)](https://law.lis.virginia.gov/vacodefull/title58.1/chapter40/article2/)                                                                         | [ ] In [ ] Out [ ] N/A |
| S4  | **Helpline in ads**                                                       | Some **licensee** rules require a named number on ads                                                                                                                                                                                                         | NY: [gaming.ny.gov/advertising-restrictions](https://gaming.ny.gov/advertising-restrictions); CO Rule 29 PDF above                                                       | [ ] In [ ] Out [ ] N/A |
| S5  | **States where sports betting is illegal**                                | Terms/Disclaimer tell users not to wager if illegal; marketing still national                                                                                                                                                                                 | Counsel: 50-state wagering map is **not** copied here; use a current regulator/AGA map at review time                                                                    | [ ] In [ ] Out [ ] N/A |
| S6  | **UIGEA**                                                                 | Federal prohibition on certain **gambling-business** funding; typically about bets, not software — **counsel to confirm**                                                                                                                                     | [31 U.S.C. §§ 5361–5367](https://www.law.cornell.edu/uscode/text/31/5361)                                                                                                | [ ] In [ ] Out [ ] N/A |
| S7  | **“Pick-selling” / tout / guaranteed-winner claims**                      | Pricing says “No pick-selling”; PLAY/LEAN and win-language still exist. **No current uniform federal “tout license” was confirmed for this packet.** Counsel should survey state consumer and gambling-adjacent tout rules rather than rely on a missing cite | Do not invent. Start with § 5 deception + KosEdge’s own “not instructions to bet”                                                                                        | [ ] In [ ] Out [ ] N/A |
| S8  | **Performance / win-rate / ROI claims**                                   | Disclaimer: past results do not guarantee future; home still “Smarter Bets”                                                                                                                                                                                   | FTC advertising substantiation (counsel); Disclaimer page                                                                                                                | [ ] In [ ] Out [ ] N/A |
| S9  | **Testimonials / affiliates / “I beat the book with KosEdge”**            | None observed on the four legal pages; may appear in future email/social                                                                                                                                                                                      | [FTC Endorsement Guides](https://www.ftc.gov/business-guidance/resources/ftcs-endorsement-guides-what-people-are-asking)                                                 | [ ] In [ ] Out [ ] N/A |
| S10 | **Auto-renew in ads** (“Cancel anytime” without renewal/price)            | Live pricing headline                                                                                                                                                                                                                                         | ROSCA § 8403; CA ARL; NY § 527-a (links in § 2)                                                                                                                          | [ ] In [ ] Out [ ] N/A |
| S11 | **Email marketing**                                                       | Privacy: “Opt out of non-essential marketing email.” No CAN-SPAM footer specified; **this packet did not send email**                                                                                                                                         | [FTC CAN-SPAM](https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business)                                                                   | [ ] In [ ] Out [ ] N/A |
| S12 | **SMS / TCPA**                                                            | No SMS product observed                                                                                                                                                                                                                                       | Counsel if SMS is planned; do not cite a rule as applying today                                                                                                          | [ ] In [ ] Out [ ] N/A |
| S13 | **Minors / COPPA / under-16 CPRA share**                                  | No age gate; GA4 on all pages                                                                                                                                                                                                                                 | COPPA; [§ 1798.120(c)](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=CIV&sectionNum=1798.120.)                                             | [ ] In [ ] Out [ ] N/A |
| S14 | **Governing law / venue vs consumer home state**                          | Terms: Commonwealth of **Virginia**, conflict-of-law carve-out                                                                                                                                                                                                | https://www.kosedge.com/terms — “Governing law.” Entity form (LLC/Inc/DBA) is **not** stated on the site                                                                 | [ ] In [ ] Out [ ] N/A |
| S15 | **Sales / use tax on digital subscriptions**                              | Pricing: “Taxes may apply.” No tax-inclusive prices                                                                                                                                                                                                           | Tax counsel / SST / economic nexus — **not** a betting statute                                                                                                           | [ ] In [ ] Out [ ] N/A |
| S16 | **Fantasy vs betting surfaces**                                           | Pro features list fantasy draft desk **and** edges/tags                                                                                                                                                                                                       | Some states treat fantasy contests separately (e.g. VA fantasy chapter cited in sports-betting definitions). Counsel: does mixed merchandising change advertising class? | [ ] In [ ] Out [ ] N/A |
| S17 | **College / youth-sports sensitivity**                                    | CFB is a product line; VA sports-betting statute restricts some college / youth bets **for permit holders**                                                                                                                                                   | [Va. Code § 58.1-4039](https://law.lis.virginia.gov/vacodefull/title58.1/chapter40/article2/)                                                                            | [ ] In [ ] Out [ ] N/A |
| S18 | **International (GDPR / UK GDPR / CASL)**                                 | Site is English / US-framed; no geo block                                                                                                                                                                                                                     | Out of packet unless counsel expands geo                                                                                                                                 | [ ] In [ ] Out [ ] N/A |
| S19 | **Platform ad policies** (Meta, Google, X, Apple)                         | Not law; can still block betting-adjacent ads                                                                                                                                                                                                                 | Platform policies at buy time                                                                                                                                            | [ ] In [ ] Out [ ] N/A |
| S20 | **Record retention of ads + checkout consents**                           | ROSCA / ARL / UDAP defense                                                                                                                                                                                                                                    | Counsel retention schedule                                                                                                                                               | [ ] In [ ] Out [ ] N/A |

### 6.3 Marketing copy options (once classified)

| ID  | Option                                                                                                    |
| --- | --------------------------------------------------------------------------------------------------------- |
| M1  | **Align home to Terms:** drop “sports betting” / “Smarter Bets”; use “analytics / handicapping research.” |
| M2  | **Keep betting voice; add RG + 21+/local-age + not-a-book on the same hero.**                             |
| M3  | **Two tracks:** public site = analytics; paid ads = counsel-approved subset of states + RG unit.          |
| M4  | **No paid media until S1 is decided.** Organic site only.                                                 |

### 6.4 Owner / counsel decision

**Classification (exact choice):**

- [ ] Information / software only (M1)
- [ ] Betting-adjacent marketing allowed with RG + age (M2)
- [ ] State-limited paid ads (M3) — states: **\_**
- [ ] M4 freeze paid media
- [ ] Other: **\_**

**PLAY / LEAN customer tags at paid launch:**

- [ ] Allowed with current Disclaimer language
- [ ] Relabel to research-only terms (no PLAY)
- [ ] Hide until NFL NO-GO lifts _(ops lock, not a legal conclusion)_

---

## 7. Cross-cutting items (still questions)

### 7.1 Clickwrap vs browsewrap

Live sign-up has **no** “I agree to Terms and Privacy” control. Terms say: “By using the site, you agree…”

**QUESTION FOR COUNSEL:** Require clickwrap before account create and before first charge?

- [ ] Yes, both
- [ ] Charge only
- [ ] Browsewrap sufficient

### 7.2 Legal entity name

Site uses **KosEdge Analytics** (Terms/Privacy) and **Kos Edge Analytics** (metadata, header). No LLC/Inc, no address, no registered agent.

**QUESTION FOR OWNER + COUNSEL:** Legal name for Terms, Privacy, checkout descriptor, and tax invoices: **\_**

### 7.3 Stale “Last updated”

Terms and Privacy: **August 8, 2026**. Paid launch will change material billing/privacy facts.

**QUESTION:** Counsel rewrites before first charge, then bump the date.

- [ ] Yes, blocking
- [ ] Ship current pages; patch within **\_** days

### 7.4 Single inbox

`support@kosedge.com` is support, billing, privacy, and business. Contact says response times vary.

**QUESTION:** Split `privacy@` / `billing@` before launch?

- [ ] Yes
- [ ] No, one inbox with subject-line tags (as Contact already asks)

### 7.5 Limitation of liability / betting losses

https://www.kosedge.com/terms:

> To the fullest extent permitted by law, KosEdge is not liable for betting losses, consequential damages, or decisions you make using the site. Our total liability … is limited to the amount you paid us in the 12 months before the claim (or $0 if you paid nothing).

**QUESTION FOR COUNSEL:** Enforceability against consumers in VA and in user home states; whether paid Pro changes the $0 clause enough to require a consumer-specific wrap.

### 7.6 Processor + tax + descriptor

Do not name a processor until the billing job does. Counsel should still require: legal name on card descriptor; tax handling for `$5.99` / `$12.99` / `$116.91`; refund path matching Issue 1.

---

## 8. Suggested order of work (ops, not a legal opinion)

1. Counsel classification (S1) + age (G*) + auto-renew model (A*) + refund (R\*).
2. Reconcile this packet with **draft PR #721** (`TRUST_PAGES_REVIEW_20261231.md` choices 1–26). Do not merge #721 until those and this §9 are signed. This packet does **not** edit those files.
3. Billing job implements checkout consent, receipt, cancel, processor name in Privacy.
4. Marketing freeze or rewrite (M\*) **after** S1. Home “Smarter Bets” is still live and is **not** rewritten in #721’s hero.
5. Re-read #721 if it moves after this packet.

---

## 9. Owner / counsel decision log (exact choices)

Fill in a single letter/ID per row. Blank = not decided.

| Topic                          | Choice ID | #721 draft pre-select?                       | Initials | Date |
| ------------------------------ | --------- | -------------------------------------------- | -------- | ---- |
| Refund / cancel policy         | R\_       | No (same live deferral)                      |          |      |
| Cancel mechanism               |           | No                                           |          |      |
| Auto-renew model               | A\_       | No (same “checkout terms”)                   |          |      |
| Launch geo                     |           | No                                           |          |      |
| Age rule                       | G\_       | **G1 copy in draft only** — unsigned         |          |      |
| Sign-up attestation            |           | AgeGate `localStorage`, not account          |          |      |
| RG placement                   | H\_       | New `/responsible-gaming` + footer           |          |      |
| Helpline number                |           | **1-800-GAMBLER** (unsigned; see NCPG FAQ)   |          |      |
| Gambling-ad classification     |           | No                                           |          |      |
| Analytics (GA4)                | P\_       | Name GA; OK banner; does not block           |          |      |
| CPRA sell/share                |           | Still “we do not sell”                       |          |      |
| VCDPA                          |           | No                                           |          |      |
| Name processor before charge   |           | Still generic                                |          |      |
| Marketing posture              | M\_       | Legal pages; home hero still live            |          |      |
| PLAY / LEAN tags               |           | Disclaimer dropped “(including PLAY / LEAN)” |          |      |
| Clickwrap                      |           | Browsewrap + age gate                        |          |      |
| Legal entity string            |           | Still “KosEdge Analytics”                    |          |      |
| Last-updated rewrite blocking? |           | Draft stamps 31 Dec 2026                     |          |      |
| Inbox split                    |           | Still `support@kosedge.com`                  |          |      |

---

## 10. Appendix — verbatim live quotes (2026-12-31)

### Terms — https://www.kosedge.com/terms

> These Terms govern your use of kosedge.com and related services operated by KosEdge Analytics ("KosEdge," "we," "us").

> You must be able to form a binding contract and comply with the laws where you live. Where gambling is regulated by age, you must meet that age (often 21+). If betting is illegal where you are, do not use this information to wager.

> Subscriptions renew until canceled per the checkout terms

> Refunds follow the policy stated at purchase or required by law

> These Terms are governed by the laws of the Commonwealth of Virginia, USA, without regard to conflict-of-law rules, unless mandatory local law says otherwise.

### Privacy — https://www.kosedge.com/privacy

> Subscription / billing data — handled by our payment processor; we do not store full card numbers

> Cookies / similar tech — session, preference, and analytics cookies needed to run the site

> We do not sell your personal information.

> Control cookies via browser settings.

> KosEdge is not directed at children under 18. We do not knowingly collect their data.

### Disclaimer — https://www.kosedge.com/disclaimer

> In many jurisdictions you must be 21 or older to gamble.

> If betting is no longer fun, or you need help, resources are available: 1-800-GAMBLER · ncpgambling.org

### Contact — https://www.kosedge.com/contact

> Account / billing issues → include the email on the account  
> Data / privacy requests → say so clearly in the subject

> If you need help with gambling behavior: 1-800-GAMBLER · ncpgambling.org

### Pricing — https://www.kosedge.com/pricing

> No pick-selling. Process over vibes. Cancel anytime.

> Weekly $5.99 per week · Monthly $12.99 per month · Yearly $116.91 per year

### Home — https://www.kosedge.com/

> Data-driven sports betting built around best-line shopping…  
> Sharper Data. Smarter Bets.

---

### Trust-pages draft — selected quotes (not live)

Source: GitHub `cursor/trust-legal-pricing-7b4d` @ `53017117` / [PR #721](https://github.com/kosedge/kosedge/pull/721). Proposed routes `/responsible-gaming` and `/faq` are **404 on production**.

Age (Terms / Privacy / Disclaimer / RG / AgeGate):

> You must be 21 or older to use KosEdge.

Privacy cookies (draft):

> session and preference cookies needed to run the site, plus analytics cookies (including Google Analytics) used to understand usage. A cookie notice appears on first visit.

> Dismissing the cookie notice records that you saw it; it does not currently block analytics

Cookie notice button label: **OK** (no Reject).

Refund (draft Terms):

> Refunds follow the policy stated at purchase or required by law

Auto-renew (draft Terms):

> Subscriptions renew until canceled per the checkout terms

Helpline (draft RG / Terms / Disclaimer / Contact / AgeGate):

> 1-800-GAMBLER

---

_End of packet. Forward-only from 2026-12-31. Re-issue if PR #721 or billing drafts change the quoted copy._

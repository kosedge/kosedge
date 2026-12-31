---
status: draft
do_not_publish: true
product: launch-evergreen
as_of: 2027-01-02
timezone: America/New_York
writer: Morgan Hale
riley_gate: sit
institutional_memory: no prior grades
---

# DRAFT — DO NOT PUBLISH. CLV is a diagnostic. Not a religion.

**By Morgan Hale** · Kos Edge Analytics · NHL Central desk
**Sport:** Multi-sport (process)
**Category:** Desk explainer (evergreen) — not a desk handicap
**Angle:** Closing line value audits timing and information. It does not grade a single ticket. It does not replace a threshold.
**Date:** January 2, 2027
**Timestamp:** January 2, 2027 · America/New_York
**Kos Edge / KEI:** **no house print** — educational; no live KEI pull
**Market (street):** n/a — educational; no live board pull
**Sources:** `/insights/doctrine/clv-is-a-diagnostic`; `/methodology` “Tracking and accountability”; `/pro/model-transparency`; product CLV definition in `apps/web/lib/nfl-clv-semantics.ts` (copy SoT for NFL wording)

Structure first.

Open is the first legal snapshot. Close is the last snapshot strictly before kickoff. Post-kickoff rows are not the close. Identical first and last scrapes are pushes. They are not losses. They are not “how often we beat the close.”

Positive CLV, in the NFL wording this desk already ships, means the market moved toward the recommended side after the play was implied. Better number than the later line. Beat the close on that market. That is the definition. Not a rate. Not a season report.

What it is good for: sample-level process. Entries early relative to information. Or better shopping. Also the inverse. Consistent worse-than-close buys. Timing or discipline is broken even when the scoreboard looks fine.

What it is not. Not a substitute for edge thresholds. Not proof a single win was sharp. Not a reason to bet a number that no longer clears fair. Positive CLV with bad thresholds still loses money. The religion remains: fair number, threshold, price.

Kos Edge tracks CLV so the desk can tell the truth about process. Methodology says it plainly: CLV is useful. It is not the whole religion. Do not imply CLV from a short live sample. Model Transparency already forbids that.

This filing prints no beat-close rate. No n. No ROI. Live tracking that is incomplete stays unlabeled until closes exist. CLV rates stay unpublished until performance reporting has passed independent validation.

**Handicapper’s Note**
Fair number: n/a — educational; no house print
Market number: n/a — no street stamp
Lean: **Pass**
Confidence: **1/5**
Key risk: Quoting an unlabeled “positive CLV rate,” or treating one ticket’s close as a skill grade.

This analysis is for informational and educational purposes only. Sports betting involves risk. Please bet responsibly. Past performance does not guarantee future results. Kos Edge Analytics is not responsible for any financial losses.

---

## Riley fact-gate checklist (DRAFT — SIT)

**Gate status:** SIT — do not CLEAR. Do not publish.

**Locks:** public NFL/CFB Edge Boards stay false · Coming Soon ON · NFL NO-GO · no PLAY/LEAN · no performance/ROI/win-rate claims.

**Institutional memory:** `no prior grades`

### Hard-gate A–F

- [x] A. Market numbers — none
- [x] B. KEI / house — **no house print**
- [x] C. Model outputs — definition only; no CLV rate
- [x] D. Status / injury / transactions — none claimed
- [x] E. Attribution — doctrine, methodology, product CLV copy SoT
- [x] F. Dates — as-of 2027-01-02 America/New_York

### Claim list

| #   | Claim                                                                                                                                                                    | SoT class                       | Trace                                                                                                                                                                                                     | Gate |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| 1   | CLV checks whether you bought a better number than the market’s final opinion                                                                                            | Kos Edge methodology            | `/insights/doctrine/clv-is-a-diagnostic`                                                                                                                                                                  | SIT  |
| 2   | CLV is a diagnostic, not the whole religion                                                                                                                              | Kos Edge methodology            | `/methodology` “Tracking and accountability”; `/insights/doctrine/clv-is-a-diagnostic`                                                                                                                    | SIT  |
| 3   | Positive CLV with bad thresholds still loses money; do not grade single bets on CLV                                                                                      | Kos Edge methodology            | `/insights/doctrine/clv-is-a-diagnostic` key points                                                                                                                                                       | SIT  |
| 4   | NFL product definition: movement of the recommended side from first captured price (open) to last captured price (close); positive = beat the close                      | Kos Edge SoT (product copy)     | `apps/web/lib/nfl-clv-semantics.ts` `NFL_CLV_DEFINITION`; `/pro/model-transparency`                                                                                                                       | SIT  |
| 5   | Open = first legal snapshot; close = last snapshot strictly before kickoff; post-kickoff is not close                                                                    | Kos Edge SoT (product copy)     | `nfl-clv-semantics.ts` `NFL_CLV_TIMESTAMPS`                                                                                                                                                               | SIT  |
| 6   | Identical first/last scrapes are pushes, not losses, and are not “how often we beat the close”                                                                           | Kos Edge SoT (product copy)     | `nfl-clv-semantics.ts` `NFL_CLV_LIVE_INCOMPLETE_NOTE`                                                                                                                                                     | SIT  |
| 7   | Do not invent KEI or imply CLV from a short live sample                                                                                                                  | Kos Edge methodology            | `/pro/model-transparency` “We do not…”                                                                                                                                                                    | SIT  |
| 8   | This filing prints no beat-close rate, n, ATS, or ROI                                                                                                                    | Honesty / no performance claims | packet lock; chrome as-of 2027-01-02 ET                                                                                                                                                                   | SIT  |
| 9   | Over a sample, CLV can indicate early entries relative to information or better shopping; consistently buying worse than close can indicate broken timing or discipline. | Kos Edge methodology            | `apps/web/lib/insights/content/doctrine.ts` clv-is-a-diagnostic “What CLV is good for”                                                                                                                    | SIT  |
| 10  | Kos Edge tracks CLV so the desk can tell the truth about process. Live tracking that is incomplete stays unlabeled until closes exist.                                   | Kos Edge methodology            | `apps/web/lib/insights/content/doctrine.ts` clv-is-a-diagnostic “What CLV is not”; `apps/web/lib/nfl-clv-semantics.ts` `NFL_CLV_LIVE_INCOMPLETE_NOTE`; `apps/web/app/(pro)/pro/[sport]/tracking/page.tsx` | SIT  |

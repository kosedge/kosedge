---
status: draft
do_not_publish: true
product: launch-evergreen
as_of: 2027-01-02
timezone: America/New_York
writer: Casey Voss
riley_gate: sit
institutional_memory: no prior grades
---

# DRAFT — DO NOT PUBLISH. How KEI works: three layers, one board number

**By Casey Voss** · Kos Edge Analytics · NFC North desk
**Sport:** Multi-sport (process)
**Category:** Desk explainer (evergreen) — not a desk handicap
**Angle:** Model is research. KEI is the board number. Edge is only versus the market you can bet.
**Date:** January 2, 2027
**Timestamp:** January 2, 2027 · America/New_York
**Kos Edge / KEI:** **no house print** — educational; no live KEI pull
**Market (street):** n/a — educational; no live board pull
**Sources:** `/methodology`; `/pro/model-transparency`; `/insights/doctrine/model-vs-kei-vs-market`; `style-bible.md` House vs Street; `docs/security/CONTROLLED_RESTORATION_CHECKLIST.md`; `apps/web/lib/cfb-edge-board-public.ts`; `services/model-service/src/services/nfl_model_handicap.py`

Three layers. Not one number with three names.

Model is research fair. Simulation and structure. It does not write a ticket.
The NFL model is not independently validated; NFL edges stay off until it is.

KEI is the published handicap after Model plus late information. The intended KEI reprice folds in injury, rest, weather, confirmation, and market structure when it is real. For NFL, the injury-report cadence reprice path is library-only and is not wired into published fair lines. That is the board number the desk stands next to.

Edge is KEI versus the best available market. Never model versus market for a tag. Never a story versus a close.

A handicap reprice can make KEI differ from Model; for NFL, if no blend was applied and no desk factor fires, Model equals KEI (identity). If the price is not there, the desk passes.

Writers do not mint KEI. They pull it. No print means the chrome says **no house print**. That is a numbers rule, not a style choice. Riley gates it like juice.

House versus street is the job. Stand next to our number. Do not invent one to look covered. Do not collapse the three layers so a research gap looks like a bet.

Sport stacks change. The contract does not. NFL talks EPA and depth. CFB talks roster and QB situation. CBB, NBA, MLB, NHL, WNBA keep their own efficiency and availability. Same honesty bar: real model when ready, identity when not, no fake precision.

This piece does not price a game. It tells you which column is which when a board is live. Until that board is live, there is no house print here.

**Handicapper’s Note**
Fair number: n/a — educational; no house print
Market number: n/a — no street stamp
Lean: **Pass**
Confidence: **1/5**
Key risk: Treating Model output as a bet slip, or stamping a KEI figure that was never pulled.

This analysis is for informational and educational purposes only. Sports betting involves risk. Please bet responsibly. Past performance does not guarantee future results. Kos Edge Analytics is not responsible for any financial losses.

---

## Riley fact-gate checklist (DRAFT — SIT)

**Gate status:** SIT — do not CLEAR. Do not publish.

**Locks:** public NFL/CFB Edge Boards stay false · Coming Soon ON · NFL NO-GO · no PLAY/LEAN · no performance/ROI/win-rate claims.

**Institutional memory:** `no prior grades`

### Hard-gate A–F

- [x] A. Market numbers — none; chrome is n/a educational
- [x] B. KEI / house — **no house print**; no minted code
- [x] C. Model outputs — process only; no invented fair
- [x] D. Status / injury / transactions — none claimed
- [x] E. Attribution — methodology / doctrine pages
- [x] F. Dates — as-of 2027-01-02 America/New_York

### Claim list

| #   | Claim                                                                                                                                                                                                                                                                                     | SoT class             | Trace                                                                                                                                                          | Gate |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| 1   | Every serious number follows Model → KEI → Edge                                                                                                                                                                                                                                           | Kos Edge methodology  | `/methodology` “The core contract”                                                                                                                             | SIT  |
| 2   | Model is independent research fair from the simulation / efficiency engine                                                                                                                                                                                                                | Kos Edge methodology  | `/methodology`; `/pro/model-transparency` term “Model”                                                                                                         | SIT  |
| 3   | KEI is the published handicap after Model plus late information. The intended KEI reprice folds in injury, rest, weather, confirmation, and market structure when it is real. For NFL, the injury-report cadence reprice path is library-only and is not wired into published fair lines. | Kos Edge methodology  | `/methodology`; `/pro/model-transparency` term “KEI”; `/insights/doctrine/model-vs-kei-vs-market`; `services/model-service/src/services/nfl_model_handicap.py` | SIT  |
| 4   | Edge is KEI versus the best available market — never Model versus market for PLAY/LEAN                                                                                                                                                                                                    | Kos Edge methodology  | `/methodology`; `/pro/model-transparency` term “Edge / Tag”                                                                                                    | SIT  |
| 5   | NFL Model can differ from KEI when a pre-blend snapshot or a handicap-role reprice exists; otherwise Model equals KEI. If price is not there, pass.                                                                                                                                       | Kos Edge methodology  | `services/model-service/src/services/nfl_model_handicap.py`; `apps/web/app/methodology/page.tsx` core contract                                                 | SIT  |
| 6   | Writers never mint KEI / KEICMB / KEINHL; no print → **no house print**                                                                                                                                                                                                                   | Product chrome law    | `style-bible.md` House vs Street; `docs/writers/EDITOR_FACT_GATE.md` law 5                                                                                     | SIT  |
| 7   | Sport stacks differ; honesty bar does not                                                                                                                                                                                                                                                 | Kos Edge methodology  | `/methodology` “Sport stacks, same standard”                                                                                                                   | SIT  |
| 8   | This filing stamps no live KEI and no street number                                                                                                                                                                                                                                       | Dates / house honesty | chrome as-of 2027-01-02 ET                                                                                                                                     | SIT  |
| 9   | The NFL model is not independently validated; NFL edges stay off until it is.                                                                                                                                                                                                             | Kos Edge methodology  | `docs/security/CONTROLLED_RESTORATION_CHECKLIST.md`; `apps/web/lib/cfb-edge-board-public.ts`                                                                   | SIT  |

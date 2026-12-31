# Riley packet — Launch 2027 evergreen drafts

**Editor:** Riley Nash  
**As-of:** 2027-01-02 · America/New_York  
**SOP:** `docs/writers/EDITOR_FACT_GATE.md`  
**Calendar:** `docs/writers/LAUNCH_CONTENT_CALENDAR_20270102.md`  
**Institutional memory:** `no prior grades`

## Packet verdict

**SIT — do not CLEAR. Do not publish.**

These six filings are educational. Chrome is honest: **no house print**, **no street stamp**, Lean **Pass**. There is nothing to mint and nothing to chase. A CLEAR would be a later CoS decision after a dedicated publish PR — not this draft.

## Locks (do not waive)

| Lock                                | State on this packet                      |
| ----------------------------------- | ----------------------------------------- |
| `NFL_EDGE_BOARD_PUBLIC_ENABLED`     | stays false                               |
| `CFB_EDGE_BOARD_PUBLIC_ENABLED`     | stays false                               |
| Coming Soon                         | stays ON                                  |
| NFL NO-GO                           | holds                                     |
| NFL model validation                | Not independently validated               |
| PLAY / LEAN stake tags              | not used                                  |
| Performance / ROI / win-rate claims | none in copy                              |
| KEI / KEICMB / KEINHL mint          | none                                      |
| Live board / Railway                | not pulled (Railway deliberately offline) |

## Piece index

| File                                   | Writer        | House          | Street            | Lean | Gate |
| -------------------------------------- | ------------- | -------------- | ----------------- | ---- | ---- |
| `how-kei-works-casey-voss.md`          | Casey Voss    | no house print | n/a — educational | Pass | SIT  |
| `line-shopping-reese-quinn.md`         | Reese Quinn   | no house print | n/a — educational | Pass | SIT  |
| `bankroll-discipline-taylor-brooks.md` | Taylor Brooks | no house print | n/a — educational | Pass | SIT  |
| `clv-explained-morgan-hale.md`         | Morgan Hale   | no house print | n/a — educational | Pass | SIT  |
| `pass-is-a-position-avery-cole.md`     | Avery Cole    | no house print | n/a — educational | Pass | SIT  |
| `make-our-number-first-casey-voss.md`  | Casey Voss    | no house print | n/a — educational | Pass | SIT  |

## Hard-gate A–F (packet-level)

- **A. Market numbers.** No primary street number. Fail if a later edit stamps DK / FD / juice without a live Compare Odds pull.
- **B. KEI / house.** Every piece says **no house print**. Fail if a KEI figure appears without a live pull.
- **C. Model outputs.** Process language only. Fail if a fair, expected_wins, or edge magnitude is invented.
- **D. Status / injury / transactions.** None claimed. Fail if a roster or injury claim lands without official / named-beat SoT.
- **E. Attribution.** Methodology and doctrine pages only. Fail if a beat is invented or ESPN is used as market SoT.
- **F. Dates.** As-of **2027-01-02 America/New_York**. Fail if undated “current” market language appears.

## Claim SoT classes allowed here

| Class                      | What counts for this packet                                                  |
| -------------------------- | ---------------------------------------------------------------------------- |
| Kos Edge methodology pages | `/methodology`, `/pro/model-transparency`, `/insights/doctrine/*`, `/about`  |
| Product chrome law         | `style-bible.md`, `output-formatting.md`, `docs/writers/EDITOR_FACT_GATE.md` |
| Street                     | not used (educational)                                                       |
| Status / injury            | not used                                                                     |

Internal `data/ops/` reports, performance rates, and lab scorecards are **not** SoT for this packet. Do not paste them into evergreen copy.

## Kickback triggers (loud)

1. Any win-rate, ROI, ATS, or “we beat the close X%” sentence.
2. Any minted KEI / KEICMB / KEINFL / KEINBA figure.
3. Any playoff or CFP side, total, or PLAY/LEAN.
4. Any “current” juice or spread without an as-of and a live board.
5. Voice edits dressed as fact fixes — out of scope.

The NFL model is not independently validated; NFL edges stay off until it is. Cite `docs/security/CONTROLLED_RESTORATION_CHECKLIST.md` and `apps/web/lib/cfb-edge-board-public.ts`.

Voice stays UNLOCKED. Riley does not homogenize Casey / Reese / Morgan / Taylor / Avery.

## Report path

Writer first on claim defects. CoS if a piece is being promoted from this folder into `desk-2026`. Do not escalate to Ryan unless CoS says so.

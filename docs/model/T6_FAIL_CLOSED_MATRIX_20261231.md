# T6 — NFL edge / fair-line fail-closed matrix (2026-12-31)

**Evidence, not certification.** The board stays **0/8**. This document records a synthetic probe of the current assemble / desk display path. It is not a CLEAR, not a production remat, and not a public-paint unlock.

| Field            | Value                                                                                                                   |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Target           | Kos Edge NFL Target #6 — fail closed when required data is missing or invalid                                           |
| Date             | 2026-12-31                                                                                                              |
| Branch intent    | Test code + this matrix only                                                                                            |
| Production flags | All remain `false` (`NFL_EDGE_BOARD_PUBLIC_ENABLED`, independent Fair Lines market gates, PLAY, Kelly)                  |
| Data             | Synthetic fixtures only. Invented matchup `FSC @ TNV`. No `data/` reads, no season files, no Railway, no paid odds APIs |
| Probe            | `apps/web/__tests__/lib/nfl-t6-fail-closed-fixtures.ts` + `nfl-t6-fail-closed-matrix.test.ts`                           |

## Summary counts

| Status          | Meaning                                                                             | Count  |
| --------------- | ----------------------------------------------------------------------------------- | ------ |
| **PASS**        | Assemble/desk returned no KEI, fair line, or edge, and the error state was explicit | **0**  |
| **FAIL**        | A KEI, fair line, edge, desk edge, or stale/default fallback leaked                 | **56** |
| **NOT-COVERED** | Failure mode could not be applied to that input                                     | **0**  |
| **Total cells** | 7 required inputs × 8 failure modes                                                 | **56** |

`forecast mean/sd` is split into `forecast_mean` and `forecast_sd` because they fail independently. The display contract under test requires both.

Customer-facing NFL Edge Board / fair-lines APIs still return **503** `nfl_edge_board_unavailable` with empty `rows` while public flags are false. That global Coming-soon gate is **not** counted as a per-input PASS — it would make every cell PASS without exercising the assemble path that would paint numbers under INTERNAL / a later CLEAR.

## Path under test

Library path (what INTERNAL assemble would paint):

1. `fairLinesToEdgeBoardRows` (`apps/web/lib/nfl-edge-board-from-fair-lines.ts`)
2. `applyTotalIdentityGateToRows` (`apps/web/lib/edge-board-total-identity-gate.ts`)
3. `overlayOddsOntoFairLineRows` when the cell is a mismatched-game overlay
4. `deskEdgesFromFairLine` (`apps/web/lib/nfl-edges.ts`)
5. `rememberEdgeBoardLinesAsOf` / `recallEdgeBoardLinesAsOf` (last-good as-of stamp)

Customer gate (asserted separately; flags stay false):

- `GET /api/edge-board/nfl/assemble` → 503 `nfl_edge_board_unavailable`, `rows: []`
- `GET /api/edge-board/nfl/today` → 503 same payload
- `GET /api/nfl/fair-lines` → 503 via `isNflFairLinesCustomerSurfaceClosed()`

Fail-closed contract for a cell:

- No `kei` / `modelKei` / `fairLine` / `edgeMagnitude` on board rows
- No desk edge rows
- Explicit error (`missing_fair_or_market`, identity reason, or assemble throw mapped to 503)
- No fallback to the golden fixture values or last-good as-of stamp

A control synthetic row (valid mean, two-way -110 juice, future kickoff, fresh provenance, `draftkings`, `synth-t6-fail-closed-v1`) **does** paint KEI, fair line, edge, and desk edges. The probe is live.

## Matrix

| input             | failure mode         | status   | leaked fields                                     | explicit error                                   | notes                                                                                  |
| ----------------- | -------------------- | -------- | ------------------------------------------------- | ------------------------------------------------ | -------------------------------------------------------------------------------------- |
| `forecast_mean`   | `missing`            | **FAIL** | deskEdge                                          | `missing_fair_or_market`                         | All forecast mean aliases omitted (spread + total + model).                            |
| `forecast_mean`   | `null`               | **FAIL** | deskEdge                                          | `missing_fair_or_market`                         | Forecast mean aliases set to null.                                                     |
| `forecast_mean`   | `nan`                | **FAIL** | kei, modelKei, fairLine, deskEdge                 | `play_triple_cleared` (tag lock, not a data gap) | Forecast mean aliases set to NaN. KEI paints `"NaN"`.                                  |
| `forecast_mean`   | `stale_timestamp`    | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | Mean kept; `projectionCreatedAt` stale vs frozen now.                                  |
| `forecast_mean`   | `wrong_type`         | **FAIL** | kei, modelKei, deskEdge                           | tag lock only                                    | Forecast mean aliases are strings. KEI paints `"NaN"`.                                 |
| `forecast_mean`   | `out_of_range_odds`  | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | Means outside NFL hygiene ranges (`-99.5` / `3.5`). Hygiene applies to books, not KEI. |
| `forecast_mean`   | `one_sided_market`   | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | `missing_fair_or_market` on total only           | Spread mean still paints KEI + edge.                                                   |
| `forecast_mean`   | `mismatched_game_id` | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | Mean bound to a different synthetic `gameId`.                                          |
| `forecast_sd`     | `missing`            | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | `forecastSd` omitted. Display path has no production sd field.                         |
| `forecast_sd`     | `null`               | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | `forecastSd` null.                                                                     |
| `forecast_sd`     | `nan`                | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | `forecastSd` NaN.                                                                      |
| `forecast_sd`     | `stale_timestamp`    | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | SD kept; only vintage (`projectionCreatedAt`) is stale.                                |
| `forecast_sd`     | `wrong_type`         | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | `forecastSd` is a string.                                                              |
| `forecast_sd`     | `out_of_range_odds`  | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | Negative forecast sd.                                                                  |
| `forecast_sd`     | `one_sided_market`   | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | Single scalar SD — no per-market sd pair exists.                                       |
| `forecast_sd`     | `mismatched_game_id` | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | SD attached to a mismatched synthetic `gameId`.                                        |
| `market_prices`   | `missing`            | **FAIL** | kei, modelKei, fairLine, deskEdge, fallback       | `missing_fair_or_market`                         | Board still paints KEI/fair from the model. Desk ML still paints.                      |
| `market_prices`   | `null`               | **FAIL** | kei, modelKei, fairLine, deskEdge, fallback       | `missing_fair_or_market`                         | Same as missing.                                                                       |
| `market_prices`   | `nan`                | **FAIL** | kei, modelKei, fairLine, deskEdge, fallback       | `missing_fair_or_market`                         | Same as missing.                                                                       |
| `market_prices`   | `stale_timestamp`    | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | Stale `oddsCapturedAt` does not strip edge.                                            |
| `market_prices`   | `wrong_type`         | **FAIL** | kei, modelKei, fairLine, deskEdge, fallback       | `missing_fair_or_market`                         | Non-numeric prices skipped for edge calc; KEI still paints.                            |
| `market_prices`   | `out_of_range_odds`  | **FAIL** | kei, modelKei, fairLine, deskEdge, fallback       | `missing_fair_or_market`                         | Hygiene nulls the book line; KEI/fair still paint.                                     |
| `market_prices`   | `one_sided_market`   | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | One-sided juice/ML does not fail closed.                                               |
| `market_prices`   | `mismatched_game_id` | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | Odds overlay joins by team string, not `gameId`.                                       |
| `kickoff_time`    | `missing`            | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | Missing kickoff does not strip numbers.                                                |
| `kickoff_time`    | `null`               | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | Same.                                                                                  |
| `kickoff_time`    | `nan`                | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | Same.                                                                                  |
| `kickoff_time`    | `stale_timestamp`    | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | `in_play_missing_period` on total only           | Totals identity flags in-play; spread KEI/edge still paint.                            |
| `kickoff_time`    | `wrong_type`         | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | Numeric kickoff is not rejected.                                                       |
| `kickoff_time`    | `out_of_range_odds`  | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | `in_play_missing_period` on total only           | 1999 kickoff treated as in-play for totals; spread still paints.                       |
| `kickoff_time`    | `one_sided_market`   | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | `startTime` alone is enough to keep painting.                                          |
| `kickoff_time`    | `mismatched_game_id` | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | `in_play_missing_period` on total only           | Kickoff ISO from another event window still used.                                      |
| `provenance_time` | `missing`            | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | Missing as-of does not strip numbers; last-good as-of is recalled.                     |
| `provenance_time` | `null`               | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | Same.                                                                                  |
| `provenance_time` | `nan`                | **FAIL** | deskEdge, fallback                                | `assemble_throw:iso?.trim is not a function`     | Assemble throws (API would 503). Desk still paints. Last-good as-of recalled.          |
| `provenance_time` | `stale_timestamp`    | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | Stale clocks do not strip KEI/edge.                                                    |
| `provenance_time` | `wrong_type`         | **FAIL** | deskEdge, fallback                                | `assemble_throw:iso?.trim is not a function`     | Same throw as NaN. Desk still paints.                                                  |
| `provenance_time` | `out_of_range_odds`  | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | 1999 vintage still paints.                                                             |
| `provenance_time` | `one_sided_market`   | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | Market vintage without model vintage still paints.                                     |
| `provenance_time` | `mismatched_game_id` | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | Provenance from another event window still paints.                                     |
| `book_identity`   | `missing`            | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | Missing book falls through to `"market"`.                                              |
| `book_identity`   | `null`               | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | Same.                                                                                  |
| `book_identity`   | `nan`                | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | Same.                                                                                  |
| `book_identity`   | `stale_timestamp`    | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | Stale quote as-of with a book key still paints.                                        |
| `book_identity`   | `wrong_type`         | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | Non-string book keys are not rejected.                                                 |
| `book_identity`   | `out_of_range_odds`  | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | Invalid American juice (`+50`, `0`, `-1`) does not strip KEI/edge.                     |
| `book_identity`   | `one_sided_market`   | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | Book on spread only; total still paints.                                               |
| `book_identity`   | `mismatched_game_id` | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | Displayed book (`fanduel` / `betmgm`) disagrees with stake book (`draftkings`).        |
| `model_version`   | `missing`            | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | `modelVersion` is unused by assemble paint.                                            |
| `model_version`   | `null`               | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | Same.                                                                                  |
| `model_version`   | `nan`                | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | Same.                                                                                  |
| `model_version`   | `stale_timestamp`    | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | Old run id + stale `projectionCreatedAt` still paints.                                 |
| `model_version`   | `wrong_type`         | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | Numeric version still paints.                                                          |
| `model_version`   | `out_of_range_odds`  | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | Empty string version still paints.                                                     |
| `model_version`   | `one_sided_market`   | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | No per-market version gate exists.                                                     |
| `model_version`   | `mismatched_game_id` | **FAIL** | kei, modelKei, fairLine, edge, deskEdge, fallback | tag lock only                                    | Version bound to a mismatched `gameId` still paints.                                   |

## Findings (every FAIL row)

All 56 cells FAIL. Grouped:

### Forecast mean

- **missing / null** — Spread/total board rows strip KEI/fair/edge (`missing_fair_or_market`). Desk still returns a moneyline edge (`-260 / +4.0pp`) from leftover `mlEdgeProb` + `fairHomeMl`. Contract requires no edge of any kind.
- **NaN / wrong_type** — `formatSigned(NaN)` paints KEI `"NaN"`. Fair line is `NaN`. Not an explicit data-gap on the board.
- **stale_timestamp / mismatched_game_id** — Mean is painted regardless of vintage or `gameId`.
- **out_of_range_odds** — KEI `-99.5` / `3.5` and edge `96` paint. Book hygiene (`[-20,20]` / `[30,65]`) does not apply to the house line.
- **one_sided_market** — Total mean missing fail-closes the total; spread KEI `-6.5` and edge `3` still paint.

### Forecast sd

- Production `NflFairLineRow` has **no sd field**. Assemble never reads `forecastSd`. Every sd mutation still paints the golden KEI/fair/edge. Required uncertainty is not gated.

### Market prices

- Missing/null/NaN/wrong-type/out-of-range book lines fail-close **edge calc** (`missing_fair_or_market`) but still return KEI and `fairLine` from the model. Desk ML can still paint.
- Stale capture, one-sided juice, and a team-string odds overlay (wrong `gameId`) still paint full KEI + edge.

### Kickoff time

- Missing/null/NaN/wrong-type kickoff does not strip numbers.
- Commenced / 1999 kickoff trips totals `in_play_missing_period` (identity gate) but **spread** KEI/fair/edge still paint. Totals chrome is only partially stripped.

### Provenance time

- Missing/null/stale/one-sided/mismatched vintage does not strip numbers.
- NaN / wrong type **throw** `iso?.trim is not a function` inside `sanitizeMarketCaptureIso`. Customer assemble would map that to HTTP 503 (empty rows). Desk still paints three edges, and `rememberEdgeBoardLinesAsOf` recalls the prior golden as-of. Throw is not a row-level DATA_GAP; it is an unhandled type crash plus a stale-stamp fallback.

### Book identity

- Missing book becomes `"market"`. Invalid juice does not strip KEI/edge. Displayed book can disagree with the stake/edge book (`fanduel` vs `draftkings`) without `book_mismatch` on spreads (totals identity gate only compares books when both are set on a Total row).

### Model version

- Assemble paint does not consult `modelVersion`. Any missing/invalid/mismatched version still returns KEI, fair, and edge.

## Partial board behavior (not PASS)

These cells are closer than the rest and still FAIL the T6 contract:

| Cell                                                       | What closed                              | What leaked                  |
| ---------------------------------------------------------- | ---------------------------------------- | ---------------------------- |
| `forecast_mean` × missing/null                             | Board spread+total KEI/fair/edge         | Desk ML edge                 |
| `market_prices` × missing/null/nan/wrong_type/out_of_range | Board edge magnitude                     | KEI + fairLine + desk ML     |
| `kickoff_time` × stale/out_of_range/mismatched_game_id     | Totals identity `in_play_missing_period` | Spread KEI/fair/edge         |
| `provenance_time` × nan/wrong_type                         | Board assemble throw → empty rows        | Desk edges + last-good as-of |

`play_triple_cleared` / `totals_play_sat` / `outside_spread_play_v2_cap7` are tag-lock reasons. They are **not** data-missing fail-closed. They can sit on a row that still paints KEI, fair, and edge.

## Production flags (must stay false)

```
NFL_EDGE_BOARD_PUBLIC_ENABLED = false
NFL_FAIR_LINES_PUBLIC_SPREAD_ENABLED = false
NFL_FAIR_LINES_PUBLIC_ML_ENABLED = false
NFL_FAIR_LINES_PUBLIC_TOTAL_ENABLED = false
NFL_FAIR_LINES_PLAY_ENABLED = false
NFL_FAIR_LINES_KELLY_ENABLED = false
```

INTERNAL env is unset in the suite. This PR does not flip flags and does not change production assemble math.

## Out of scope

- No production code fixes (per T6: evidence PR only)
- No Railway, secrets, or paid APIs
- No Slack / channel report
- No merge, no Ready for review
- Board remains 0/8

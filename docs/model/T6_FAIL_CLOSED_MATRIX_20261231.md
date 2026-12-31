# T6 — NFL edge / fair-line fail-closed matrix (2026-12-31)

**Evidence, not certification.** The board stays **0/8**. This document records a synthetic probe of the assemble / desk display path after the T6 fail-closed gate. It is not a CLEAR, not a production remat, and not a public-paint unlock.

| Field            | Value                                                                                                                   |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Target           | Kos Edge NFL Target #6 — fail closed when required data is missing or invalid                                           |
| Date             | 2026-12-31                                                                                                              |
| Branch intent    | Assemble-boundary fail-closed gate + flipped matrix (expected-PASS)                                                     |
| Production flags | All remain `false` (`NFL_EDGE_BOARD_PUBLIC_ENABLED`, independent Fair Lines market gates, PLAY, Kelly)                  |
| Data             | Synthetic fixtures only. Invented matchup `FSC @ TNV`. No `data/` reads, no season files, no Railway, no paid odds APIs |
| Probe            | `apps/web/__tests__/lib/nfl-t6-fail-closed-fixtures.ts` + `nfl-t6-fail-closed-matrix.test.ts`                           |
| Gate             | `apps/web/lib/nfl-assemble-fail-closed.ts` (display-only; no model-math / threshold change)                             |

## Summary counts

| Status          | Meaning                                                                             | Count  |
| --------------- | ----------------------------------------------------------------------------------- | ------ |
| **PASS**        | Assemble/desk returned no KEI, fair line, or edge, and the error state was explicit | **56** |
| **FAIL**        | A KEI, fair line, edge, desk edge, or stale/default fallback leaked                 | **0**  |
| **NOT-COVERED** | Failure mode could not be applied to that input                                     | **0**  |
| **Total cells** | 7 required inputs × 8 failure modes                                                 | **56** |

`forecast mean/sd` is split into `forecast_mean` and `forecast_sd` because they fail independently. The display contract under test requires both.

Customer-facing NFL Edge Board / fair-lines APIs still return **503** `nfl_edge_board_unavailable` with empty `rows` while public flags are false. That global Coming-soon gate is **not** counted as a per-input PASS — it would make every cell PASS without exercising the assemble path that would paint numbers under INTERNAL / a later CLEAR.

## Path under test

The 56 cells call the **production display functions** (not a test-only helper):

1. `assembleNflFailClosedBoardRows` → `fairLinesToEdgeBoardRows` + identity + overlay + `applyNflFailClosedFromFairLines`
2. `deskEdgesFromFairLine(..., { failClosed })` — same opts `fetchNflEdgesDesk` passes
3. `presentNflFailClosedFairLines` — same present `GET /api/nfl/fair-lines` applies after fetch

Production entrypoints (gate on the real request path):

| Entrypoint                                                                     | File                                                                            | Gate                                                                             |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `GET /api/edge-board/nfl/assemble` week1                                       | `assemble/route.ts` → `loadAssembledEdgeBoardRows` → `assembleNflEdgeBoardRows` | `applyNflFailClosedFromFairLines`                                                |
| `GET /api/edge-board/nfl/assemble` full                                        | `assemble/route.ts` governed snapshot                                           | `applyNflFailClosedToAssembledBoard`                                             |
| `GET /api/edge-board/nfl/today`                                                | `today/route.ts` → `assembleEdgeBoardRows`                                      | same as week1 assemble                                                           |
| `getEdgeBoardRows` / `getTonightGames`                                         | `edge-board-tonight.ts` → `loadAssembledEdgeBoardRows`                          | same as week1 assemble                                                           |
| `GET /api/nfl/edges-desk`                                                      | `edges-desk/route.ts` → `fetchNflEdgesDesk`                                     | `deskEdgesFromFairLine({ failClosed })` + today-ML gate                          |
| `GET /api/nfl/fair-lines`                                                      | `fair-lines/route.ts` → `fetchNflFairLines` then present                        | `presentNflFailClosedFairLines`                                                  |
| NFL fair-lines / edges / edge-board RSC shells                                 | `app/(pro)/pro/nfl/{fair-lines,edges,edge-board}/page.tsx`                      | client-fetch the APIs above (or Coming-soon 503)                                 |
| Pick'em / survivor / prediction-market / execution / slate `fetchNflFairLines` | raw model mapping (not KEI/edge display)                                        | no — means stay for those surfaces; board/desk/fair-line customer APIs are gated |

Customer public gate (asserted separately; flags stay false):

- `GET /api/edge-board/nfl/assemble` → 503 `nfl_edge_board_unavailable`, `rows: []`
- `GET /api/edge-board/nfl/today` → 503 same payload
- `GET /api/nfl/fair-lines` → 503 via `isNflFairLinesCustomerSurfaceClosed()`

Fail-closed contract for a cell:

- No `kei` / `modelKei` / `fairLine` / `edgeMagnitude` on the gated market(s)
- No desk edge rows for the gated market(s)
- Explicit reason code (not a tag-lock-only reason)
- No fallback to the golden fixture values or last-good as-of stamp

A control synthetic row (valid mean, two-way -110 juice, future kickoff, fresh provenance, `draftkings`, `synth-t6-fail-closed-v1`) **does** paint KEI, fair line, edge, and desk edges. The probe is live.

Per-market gating: spread, total, and moneyline are evaluated independently. `one_sided_market` cells fail-close only the incomplete market (the valid side may still paint). Every other failure mode fail-closes all three markets so leftover ML/desk edges cannot paint.

## Matrix

| input             | failure mode         | status   | leaked fields | explicit error               | notes                                                                        |
| ----------------- | -------------------- | -------- | ------------- | ---------------------------- | ---------------------------------------------------------------------------- |
| `forecast_mean`   | `missing`            | **PASS** | —             | `missing_forecast_mean`      | All forecast mean aliases omitted (spread + total + model).                  |
| `forecast_mean`   | `null`               | **PASS** | —             | `missing_forecast_mean`      | Forecast mean aliases set to null.                                           |
| `forecast_mean`   | `nan`                | **PASS** | —             | `invalid_forecast_mean`      | Forecast mean aliases set to NaN. No `"NaN"` KEI paint.                      |
| `forecast_mean`   | `stale_timestamp`    | **PASS** | —             | `stale_provenance`           | Mean kept; `projectionCreatedAt` stale vs frozen now.                        |
| `forecast_mean`   | `wrong_type`         | **PASS** | —             | `invalid_forecast_mean`      | Forecast mean aliases are strings.                                           |
| `forecast_mean`   | `out_of_range_odds`  | **PASS** | —             | `forecast_mean_out_of_range` | Means outside existing hygiene ranges (`[-20,20]` / `[30,65]`).              |
| `forecast_mean`   | `one_sided_market`   | **PASS** | —             | `missing_forecast_mean`      | Total mean removed; spread may still paint (independent).                    |
| `forecast_mean`   | `mismatched_game_id` | **PASS** | —             | `game_id_mismatch`           | Mean bound to a different synthetic `gameId`.                                |
| `forecast_sd`     | `missing`            | **PASS** | —             | `missing_forecast_sd`        | `forecastSd` omitted.                                                        |
| `forecast_sd`     | `null`               | **PASS** | —             | `missing_forecast_sd`        | `forecastSd` null.                                                           |
| `forecast_sd`     | `nan`                | **PASS** | —             | `invalid_forecast_sd`        | `forecastSd` NaN.                                                            |
| `forecast_sd`     | `stale_timestamp`    | **PASS** | —             | `stale_provenance`           | SD kept; its only vintage (`projectionCreatedAt`) is stale.                  |
| `forecast_sd`     | `wrong_type`         | **PASS** | —             | `invalid_forecast_sd`        | `forecastSd` is a string.                                                    |
| `forecast_sd`     | `out_of_range_odds`  | **PASS** | —             | `forecast_sd_out_of_range`   | Negative forecast sd.                                                        |
| `forecast_sd`     | `one_sided_market`   | **PASS** | —             | `missing_forecast_sd`        | Spread sd only; total and ML have no sd.                                     |
| `forecast_sd`     | `mismatched_game_id` | **PASS** | —             | `game_id_mismatch`           | SD attached to a mismatched synthetic `gameId`.                              |
| `market_prices`   | `missing`            | **PASS** | —             | `missing_market_price`       | All market line and juice fields omitted. KEI/fair/edge stripped.            |
| `market_prices`   | `null`               | **PASS** | —             | `missing_market_price`       | Market prices and juice set to null.                                         |
| `market_prices`   | `nan`                | **PASS** | —             | `invalid_market_price`       | Market prices and juice set to NaN.                                          |
| `market_prices`   | `stale_timestamp`    | **PASS** | —             | `stale_provenance`           | Market numbers kept; `oddsCapturedAt` is stale.                              |
| `market_prices`   | `wrong_type`         | **PASS** | —             | `invalid_market_price`       | Market prices are non-numeric types.                                         |
| `market_prices`   | `out_of_range_odds`  | **PASS** | —             | `market_price_out_of_range`  | Lines outside existing hygiene range; juice `\|price\|<100`.                 |
| `market_prices`   | `one_sided_market`   | **PASS** | —             | `one_sided_market`           | Only one side of juice / ML posted.                                          |
| `market_prices`   | `mismatched_game_id` | **PASS** | —             | `market_game_id_mismatch`    | Odds overlay without matching `gameId` is rejected (no team-string join).    |
| `kickoff_time`    | `missing`            | **PASS** | —             | `missing_kickoff`            | `startTime` and `gameDate` omitted.                                          |
| `kickoff_time`    | `null`               | **PASS** | —             | `missing_kickoff`            | Kickoff fields null.                                                         |
| `kickoff_time`    | `nan`                | **PASS** | —             | `invalid_kickoff`            | Kickoff fields are NaN.                                                      |
| `kickoff_time`    | `stale_timestamp`    | **PASS** | —             | `kickoff_in_play`            | Kickoff already commenced relative to frozen now.                            |
| `kickoff_time`    | `wrong_type`         | **PASS** | —             | `invalid_kickoff`            | Kickoff fields are numbers, not ISO strings. Numeric epoch is not parsed.    |
| `kickoff_time`    | `out_of_range_odds`  | **PASS** | —             | `kickoff_out_of_range`       | Kickoff far outside the product window.                                      |
| `kickoff_time`    | `one_sided_market`   | **PASS** | —             | `one_sided_kickoff`          | Only `startTime` present; `gameDate` removed.                                |
| `kickoff_time`    | `mismatched_game_id` | **PASS** | —             | `game_id_mismatch`           | Kickoff ISO belongs to a different synthetic `gameId`.                       |
| `provenance_time` | `missing`            | **PASS** | —             | `missing_provenance`         | `oddsCapturedAt` and `projectionCreatedAt` omitted. Last-good as-of cleared. |
| `provenance_time` | `null`               | **PASS** | —             | `missing_provenance`         | Provenance timestamps null. Last-good as-of cleared.                         |
| `provenance_time` | `nan`                | **PASS** | —             | `invalid_provenance`         | Provenance timestamps are NaN. Reason code, no throw.                        |
| `provenance_time` | `stale_timestamp`    | **PASS** | —             | `stale_provenance`           | Both provenance clocks older than 6h stale window.                           |
| `provenance_time` | `wrong_type`         | **PASS** | —             | `invalid_provenance`         | Provenance timestamps are non-string types. Reason code, no throw.           |
| `provenance_time` | `out_of_range_odds`  | **PASS** | —             | `provenance_out_of_range`    | Provenance clocks far outside the product window.                            |
| `provenance_time` | `one_sided_market`   | **PASS** | —             | `one_sided_provenance`       | Market vintage present; model vintage missing.                               |
| `provenance_time` | `mismatched_game_id` | **PASS** | —             | `stale_provenance`           | Provenance stamps from another event window are stale vs frozen now.         |
| `book_identity`   | `missing`            | **PASS** | —             | `missing_book`               | Missing book is **not** renamed `"market"`.                                  |
| `book_identity`   | `null`               | **PASS** | —             | `missing_book`               | Same.                                                                        |
| `book_identity`   | `nan`                | **PASS** | —             | `invalid_book`               | Book identity fields are NaN.                                                |
| `book_identity`   | `stale_timestamp`    | **PASS** | —             | `stale_provenance`           | Book key kept; quote as-of is stale.                                         |
| `book_identity`   | `wrong_type`         | **PASS** | —             | `invalid_book`               | Book identity fields are non-string types.                                   |
| `book_identity`   | `out_of_range_odds`  | **PASS** | —             | `invalid_juice`              | Book juice is not a valid American price (`\|price\|≥100`).                  |
| `book_identity`   | `one_sided_market`   | **PASS** | —             | `missing_book`               | Book identity only on spread; total fail-closes independently.               |
| `book_identity`   | `mismatched_game_id` | **PASS** | —             | `book_mismatch`              | Displayed book must equal the stake book.                                    |
| `model_version`   | `missing`            | **PASS** | —             | `missing_model_version`      | `modelVersion` omitted.                                                      |
| `model_version`   | `null`               | **PASS** | —             | `missing_model_version`      | `modelVersion` null.                                                         |
| `model_version`   | `nan`                | **PASS** | —             | `invalid_model_version`      | `modelVersion` is NaN.                                                       |
| `model_version`   | `stale_timestamp`    | **PASS** | —             | `stale_provenance`           | Old run id + stale `projectionCreatedAt`.                                    |
| `model_version`   | `wrong_type`         | **PASS** | —             | `invalid_model_version`      | `modelVersion` is a number.                                                  |
| `model_version`   | `out_of_range_odds`  | **PASS** | —             | `missing_model_version`      | `modelVersion` is an empty string.                                           |
| `model_version`   | `one_sided_market`   | **PASS** | —             | `missing_model_version`      | Pin only on spread; total and ML have no pin.                                |
| `model_version`   | `mismatched_game_id` | **PASS** | —             | `game_id_mismatch`           | Version bound to a mismatched synthetic `gameId`.                            |

## Design (how 56 PASS)

One validation layer at the assemble boundary (`nfl-assemble-fail-closed.ts`):

- **Per-market:** spread / total / ML each require their own mean, sd, prices, juice, and book (ML has no book field on the production row).
- **Shared:** kickoff (ISO `startTime` + `gameDate`), both provenance clocks, `gameId` pin, and `modelVersion` pin (`synth-t6-fail-closed-v1`).
- Invalid market → strip `kei` / `modelKei` / `fairLine` / `edgeMagnitude` / desk edge; stamp `decision.reason`.
- Missing book is left blank — never rewritten to `"market"`. Displayed book must equal stake book.
- `sanitizeMarketCaptureIso` returns `null` on NaN / non-string (no throw). Invalid provenance/kickoff **clears** last-good as-of.
- Hygiene constants are reused, not retuned (`SPREAD_MIN/MAX`, `TOTAL_MIN/MAX`, `ML_AMERICAN_ABS_MIN`, `MARKET_ASOF_STALE_MS`).
- Inner math helpers (`fairLinesToEdgeBoardRows` without the wrap, `deskEdgesFromFairLine` without `failClosed`) stay ungated so unit tests of convert/desk arithmetic stay green. Production board / desk / fair-line **display** entrypoints always run the gate.
- Production contract is payload-pinned (`strictMissing: false`, `requireForecastSd: false`, overlay mode `self`) so optional blanks on live rows do not wipe the board; present-but-invalid values still fail closed. The T6 matrix passes the strict T6 contract into those same functions.
- Golden: valid synthetic input is byte-identical gated vs ungated (board, desk, fair-line present).

`play_triple_cleared` / `totals_play_sat` / `outside_spread_play_v2_cap7` remain tag-lock reasons on a still-valid one-sided market. They are not counted as the data-gap reason; the gated market always carries an explicit T6 code.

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

- No Railway, secrets, or paid APIs
- No Slack / channel report
- No merge, no Ready for review
- Board remains 0/8
- Synthetic data only — never `data/` or season files

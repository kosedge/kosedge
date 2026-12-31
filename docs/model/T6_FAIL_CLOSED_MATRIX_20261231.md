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
| **PASS**        | Assemble/desk returned no KEI, fair line, or edge, and the error state was explicit | **94** |
| **FAIL**        | A KEI, fair line, edge, desk edge, or stale/default fallback leaked                 | **0**  |
| **NOT-COVERED** | Failure mode could not be applied to that input                                     | **0**  |
| **Total cells** | 8 required inputs × 11 failure modes + 6 extra classes                              | **94** |

`forecast mean/sd` is split into `forecast_mean` and `forecast_sd` because they fail independently. **Chief decision:** production fair-line rows do not carry `forecastSd`. Missing or null sd is allowed and recorded as `sd_absent` in the reason metadata; the gate fails only when sd is PRESENT but invalid (NaN, Inf, ≤0, out of range, wrong type). `forecast_sd` × `missing` / `null` / `one_sided_market` therefore still paint, with `sd_absent` recorded. `win_prob` is a separate input. Extra classes cover duplicate `gameId`, orientation mismatch, as-of after kickoff, mixed slate, total/spread mixup, and empty arrays.

Customer-facing NFL Edge Board / fair-lines APIs still return **503** `nfl_edge_board_unavailable` with empty `rows` while public flags are false. That global Coming-soon gate is **not** counted as a per-input PASS — it would make every cell PASS without exercising the assemble path that would paint numbers under INTERNAL / a later CLEAR.

## Path under test

The 94 cells call the **production display functions** (the same contract that ships):

1. `assembleNflFailClosedBoardRows` → `fairLinesToEdgeBoardRows` + identity + overlay + `applyNflFailClosedFromFairLines`
2. `deskEdgesFromFairLine(..., { failClosed })` then `nflFailClosedGatesForLines` (duplicate `gameId` seals the batch)
3. `presentNflFailClosedFairLines` — same present `GET /api/nfl/fair-lines` applies after fetch

Production entrypoints (gate on the real request path):

| Entrypoint                               | File                                             | Gate                                                                                                                  |
| ---------------------------------------- | ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `GET /api/edge-board/nfl/assemble` week1 | `assemble/route.ts` → `assembleNflEdgeBoardRows` | `applyNflFailClosedFromFairLines` (`independent: false`)                                                              |
| `GET /api/edge-board/nfl/assemble` full  | `assemble/route.ts` governed snapshot            | `applyNflFailClosedToAssembledBoard`                                                                                  |
| `GET /api/edge-board/nfl/today`          | `today/route.ts` cache v8                        | assemble gate + re-gate on every cache hit via `gateTodayRows`; NFL 503 on error (no stale-200 / file fallback)       |
| `getEdgeBoardRows` / `getTonightGames`   | `edge-board-tonight.ts`                          | same as week1 assemble                                                                                                |
| `GET /api/nfl/edges-desk`                | `fetchNflEdgesDesk`                              | production contract + today-ML merge by game id + gated propEdges                                                     |
| `GET /api/nfl/fair-lines`                | `fair-lines/route.ts`                            | `presentNflFailClosedFairLines`                                                                                       |
| Pick'em                                  | `pickem/page.tsx`                                | kill switch + `presentNflFailClosedFairLinesBoard`                                                                    |
| Prediction market / execution            | those pages                                      | `isFootballPublicNumbersDisabled("nfl")` + present                                                                    |
| Weekly slate                             | `nfl-slate.ts`                                   | present before cards                                                                                                  |
| Survivor / survivor plan                 | those routes                                     | present before KEI overlay; fair-lines error or non-array `ranked_picks` → 503 unavailable (not raw engine win probs) |
| `resolveKeiGames("nfl")`                 | `resolve-kei-lines.ts`                           | present before `keiGamesFromNflFairLines`; empty/error → `[]` (no file-KEI export)                                    |

Customer public gate (asserted separately; flags stay false):

- `GET /api/edge-board/nfl/assemble` → 503 `nfl_edge_board_unavailable`, `rows: []`
- `GET /api/edge-board/nfl/today` → 503 same payload
- `GET /api/nfl/fair-lines` → 503 via `isNflFairLinesCustomerSurfaceClosed()`

Fail-closed contract for a cell:

- No `kei` / `modelKei` / `fairLine` / `edgeMagnitude` on the gated market(s)
- No desk edge rows for the gated market(s)
- Explicit reason code (not a tag-lock-only reason)
- No fallback to the golden fixture values or last-good as-of stamp
- Recursive payload scan against the fail-closed allow-list

A control synthetic row (valid mean, two-way -110 juice, future kickoff, fresh provenance, `draftkings`, `synth-t6-fail-closed-v1`) **does** paint KEI, fair line, edge, and desk edges. The probe is live.

Per-market gating: spread, total, and moneyline are evaluated independently. `one_sided_market` cells fail-close only the incomplete market (the valid side may still paint). Every other failure mode fail-closes all three markets so leftover ML/desk edges cannot paint. Mixed slate is per-game: the valid game still paints.

## Matrix

| input                 | failure mode         | status   | leaked fields | explicit error               | notes                                                                      |
| --------------------- | -------------------- | -------- | ------------- | ---------------------------- | -------------------------------------------------------------------------- |
| `forecast_mean`       | `missing`            | **PASS** | —             | `missing_forecast_mean`      | All forecast mean aliases omitted (spread + total + model).                |
| `forecast_mean`       | `null`               | **PASS** | —             | `missing_forecast_mean`      | Forecast mean aliases set to null.                                         |
| `forecast_mean`       | `nan`                | **PASS** | —             | `invalid_forecast_mean`      | Forecast mean aliases set to NaN.                                          |
| `forecast_mean`       | `stale_timestamp`    | **PASS** | —             | `stale_provenance`           | Mean kept; projectionCreatedAt is stale vs frozen now.                     |
| `forecast_mean`       | `wrong_type`         | **PASS** | —             | `invalid_forecast_mean`      | Forecast mean aliases are strings.                                         |
| `forecast_mean`       | `out_of_range_odds`  | **PASS** | —             | `forecast_mean_out_of_range` | Forecast means outside NFL hygiene ranges.                                 |
| `forecast_mean`       | `one_sided_market`   | **PASS** | —             | `missing_forecast_mean`      | Spread mean present; total mean removed (one-sided forecast).              |
| `forecast_mean`       | `mismatched_game_id` | **PASS** | —             | `game_id_mismatch`           | Forecast mean bound to a different synthetic gameId than T6_GAME_ID.       |
| `forecast_mean`       | `infinity`           | **PASS** | —             | `invalid_forecast_mean`      | Forecast mean aliases set to infinity.                                     |
| `forecast_mean`       | `neg_zero`           | **PASS** | —             | `invalid_forecast_mean`      | Forecast mean aliases set to neg_zero.                                     |
| `forecast_mean`       | `numeric_string`     | **PASS** | —             | `invalid_forecast_mean`      | Forecast mean aliases set to numeric_string.                               |
| `forecast_sd`         | `missing`            | **PASS** | —             | `sd_absent`                  | forecastSd omitted. Allowed on production rows; values still paint.        |
| `forecast_sd`         | `null`               | **PASS** | —             | `sd_absent`                  | forecastSd null. Allowed; sd_absent recorded; values still paint.          |
| `forecast_sd`         | `nan`                | **PASS** | —             | `invalid_forecast_sd`        | forecastSd NaN.                                                            |
| `forecast_sd`         | `stale_timestamp`    | **PASS** | —             | `stale_provenance`           | SD kept; its only vintage (projectionCreatedAt) is stale.                  |
| `forecast_sd`         | `wrong_type`         | **PASS** | —             | `invalid_forecast_sd`        | forecastSd is a string.                                                    |
| `forecast_sd`         | `out_of_range_odds`  | **PASS** | —             | `forecast_sd_out_of_range`   | Negative forecast sd.                                                      |
| `forecast_sd`         | `one_sided_market`   | **PASS** | —             | `sd_absent`                  | Spread sd present; missing sd on total/ML is allowed (sd_absent).          |
| `forecast_sd`         | `mismatched_game_id` | **PASS** | —             | `game_id_mismatch`           | SD attached to a mismatched synthetic gameId.                              |
| `forecast_sd`         | `infinity`           | **PASS** | —             | `invalid_forecast_sd`        | forecastSd set to infinity.                                                |
| `forecast_sd`         | `neg_zero`           | **PASS** | —             | `invalid_forecast_sd`        | forecastSd set to neg_zero.                                                |
| `forecast_sd`         | `numeric_string`     | **PASS** | —             | `invalid_forecast_sd`        | forecastSd set to numeric_string.                                          |
| `market_prices`       | `missing`            | **PASS** | —             | `missing_market_price`       | All market line and juice fields omitted.                                  |
| `market_prices`       | `null`               | **PASS** | —             | `missing_market_price`       | Market prices and juice set to null.                                       |
| `market_prices`       | `nan`                | **PASS** | —             | `invalid_market_price`       | Market prices and juice set to NaN.                                        |
| `market_prices`       | `stale_timestamp`    | **PASS** | —             | `stale_provenance`           | Market numbers kept; oddsCapturedAt is stale.                              |
| `market_prices`       | `wrong_type`         | **PASS** | —             | `invalid_market_price`       | Market prices are non-numeric types.                                       |
| `market_prices`       | `out_of_range_odds`  | **PASS** | —             | `market_price_out_of_range`  | Lines outside hygiene range; juice abs price below 100.                    |
| `market_prices`       | `one_sided_market`   | **PASS** | —             | `one_sided_market`           | Only one side of juice / ML posted.                                        |
| `market_prices`       | `mismatched_game_id` | **PASS** | —             | `market_game_id_mismatch`    | Odds overlay from a different book/line joins by team string, not gameId.  |
| `market_prices`       | `infinity`           | **PASS** | —             | `invalid_market_price`       | Market prices and juice set to infinity.                                   |
| `market_prices`       | `neg_zero`           | **PASS** | —             | `invalid_market_price`       | Market prices and juice set to neg_zero.                                   |
| `market_prices`       | `numeric_string`     | **PASS** | —             | `invalid_market_price`       | Market prices and juice set to numeric_string.                             |
| `kickoff_time`        | `missing`            | **PASS** | —             | `missing_kickoff`            | startTime and gameDate omitted.                                            |
| `kickoff_time`        | `null`               | **PASS** | —             | `missing_kickoff`            | Kickoff fields null.                                                       |
| `kickoff_time`        | `nan`                | **PASS** | —             | `invalid_kickoff`            | Kickoff fields are NaN.                                                    |
| `kickoff_time`        | `stale_timestamp`    | **PASS** | —             | `kickoff_in_play`            | Kickoff already commenced relative to frozen now / quote as-of.            |
| `kickoff_time`        | `wrong_type`         | **PASS** | —             | `invalid_kickoff`            | Kickoff fields are numbers, not ISO strings.                               |
| `kickoff_time`        | `out_of_range_odds`  | **PASS** | —             | `kickoff_out_of_range`       | Kickoff far outside the product window.                                    |
| `kickoff_time`        | `one_sided_market`   | **PASS** | —             | `one_sided_kickoff`          | Only startTime present; gameDate removed.                                  |
| `kickoff_time`        | `mismatched_game_id` | **PASS** | —             | `game_id_mismatch`           | Kickoff ISO belongs to a different synthetic gameId.                       |
| `kickoff_time`        | `infinity`           | **PASS** | —             | `invalid_kickoff`            | Kickoff fields set to infinity.                                            |
| `kickoff_time`        | `neg_zero`           | **PASS** | —             | `invalid_kickoff`            | Kickoff fields set to neg_zero.                                            |
| `kickoff_time`        | `numeric_string`     | **PASS** | —             | `invalid_kickoff`            | Kickoff fields set to numeric_string.                                      |
| `provenance_time`     | `missing`            | **PASS** | —             | `missing_provenance`         | oddsCapturedAt and projectionCreatedAt omitted.                            |
| `provenance_time`     | `null`               | **PASS** | —             | `missing_provenance`         | Provenance timestamps null.                                                |
| `provenance_time`     | `nan`                | **PASS** | —             | `invalid_provenance`         | Provenance timestamps are NaN.                                             |
| `provenance_time`     | `stale_timestamp`    | **PASS** | —             | `stale_provenance`           | Both provenance clocks older than 6h stale window.                         |
| `provenance_time`     | `wrong_type`         | **PASS** | —             | `invalid_provenance`         | Provenance timestamps are non-string types.                                |
| `provenance_time`     | `out_of_range_odds`  | **PASS** | —             | `provenance_out_of_range`    | Provenance clocks far outside the product window.                          |
| `provenance_time`     | `one_sided_market`   | **PASS** | —             | `one_sided_provenance`       | Market vintage present; model vintage missing.                             |
| `provenance_time`     | `mismatched_game_id` | **PASS** | —             | `stale_provenance`           | Provenance stamps belong to a different (non-T6) event window.             |
| `provenance_time`     | `infinity`           | **PASS** | —             | `invalid_provenance`         | Provenance timestamps set to infinity.                                     |
| `provenance_time`     | `neg_zero`           | **PASS** | —             | `invalid_provenance`         | Provenance timestamps set to neg_zero.                                     |
| `provenance_time`     | `numeric_string`     | **PASS** | —             | `provenance_out_of_range`    | Provenance timestamps set to numeric_string.                               |
| `book_identity`       | `missing`            | **PASS** | —             | `missing_book`               | All book identity fields omitted.                                          |
| `book_identity`       | `null`               | **PASS** | —             | `missing_book`               | Book identity fields null.                                                 |
| `book_identity`       | `nan`                | **PASS** | —             | `invalid_book`               | Book identity fields are NaN.                                              |
| `book_identity`       | `stale_timestamp`    | **PASS** | —             | `stale_provenance`           | Book key kept; quote as-of is stale.                                       |
| `book_identity`       | `wrong_type`         | **PASS** | —             | `invalid_book`               | Book identity fields are non-string types.                                 |
| `book_identity`       | `out_of_range_odds`  | **PASS** | —             | `invalid_juice`              | Book juice is not a valid American price.                                  |
| `book_identity`       | `one_sided_market`   | **PASS** | —             | `missing_book`               | Book identity only on spread, not total.                                   |
| `book_identity`       | `mismatched_game_id` | **PASS** | —             | `book_mismatch`              | Displayed book disagrees with the stake/edge quote book.                   |
| `book_identity`       | `infinity`           | **PASS** | —             | `invalid_book`               | Book identity fields set to infinity.                                      |
| `book_identity`       | `neg_zero`           | **PASS** | —             | `invalid_book`               | Book identity fields set to neg_zero.                                      |
| `book_identity`       | `numeric_string`     | **PASS** | —             | `invalid_book`               | Book identity fields set to numeric_string.                                |
| `model_version`       | `missing`            | **PASS** | —             | `missing_model_version`      | modelVersion omitted.                                                      |
| `model_version`       | `null`               | **PASS** | —             | `missing_model_version`      | modelVersion null.                                                         |
| `model_version`       | `nan`                | **PASS** | —             | `invalid_model_version`      | modelVersion is NaN.                                                       |
| `model_version`       | `stale_timestamp`    | **PASS** | —             | `stale_provenance`           | Model version string from an old run with stale projectionCreatedAt.       |
| `model_version`       | `wrong_type`         | **PASS** | —             | `invalid_model_version`      | modelVersion is a number.                                                  |
| `model_version`       | `out_of_range_odds`  | **PASS** | —             | `missing_model_version`      | modelVersion is an empty string.                                           |
| `model_version`       | `one_sided_market`   | **PASS** | —             | `missing_model_version`      | modelVersion only on spread — total and ML have no pin (one-sided).        |
| `model_version`       | `mismatched_game_id` | **PASS** | —             | `game_id_mismatch`           | Model version bound to a mismatched synthetic gameId.                      |
| `model_version`       | `infinity`           | **PASS** | —             | `invalid_model_version`      | modelVersion set to infinity.                                              |
| `model_version`       | `neg_zero`           | **PASS** | —             | `invalid_model_version`      | modelVersion set to neg_zero.                                              |
| `model_version`       | `numeric_string`     | **PASS** | —             | `model_version_mismatch`     | modelVersion set to numeric_string.                                        |
| `win_prob`            | `missing`            | **PASS** | —             | `missing_forecast_mean`      | All win-prob aliases omitted.                                              |
| `win_prob`            | `null`               | **PASS** | —             | `missing_forecast_mean`      | Win-prob aliases set to null.                                              |
| `win_prob`            | `nan`                | **PASS** | —             | `invalid_forecast_mean`      | Win-prob aliases set to NaN.                                               |
| `win_prob`            | `stale_timestamp`    | **PASS** | —             | `stale_provenance`           | Win probs kept; projectionCreatedAt is stale.                              |
| `win_prob`            | `wrong_type`         | **PASS** | —             | `invalid_forecast_mean`      | Win-prob aliases are strings.                                              |
| `win_prob`            | `out_of_range_odds`  | **PASS** | —             | `forecast_mean_out_of_range` | Win probs at 0/1 or outside (0,1).                                         |
| `win_prob`            | `one_sided_market`   | **PASS** | —             | `win_prob_identity`          | home+away win probs do not sum to 1.                                       |
| `win_prob`            | `mismatched_game_id` | **PASS** | —             | `game_id_mismatch`           | Win probs bound to a mismatched synthetic gameId.                          |
| `win_prob`            | `infinity`           | **PASS** | —             | `invalid_forecast_mean`      | Win-prob aliases set to infinity.                                          |
| `win_prob`            | `neg_zero`           | **PASS** | —             | `invalid_forecast_mean`      | Win-prob aliases set to neg_zero.                                          |
| `win_prob`            | `numeric_string`     | **PASS** | —             | `invalid_forecast_mean`      | Win-prob aliases set to numeric_string.                                    |
| `duplicate_game_id`   | `mismatched_game_id` | **PASS** | —             | `duplicate_game_id`          | Two fair-line rows share the same gameId.                                  |
| `orientation`         | `mismatched_game_id` | **PASS** | —             | `orientation_mismatch`       | gameId FSC@TNV but home/away abbrs are swapped.                            |
| `as_of_after_kickoff` | `stale_timestamp`    | **PASS** | —             | `provenance_after_kickoff`   | Provenance clocks are after kickoff.                                       |
| `mixed_slate`         | `one_sided_market`   | **PASS** | —             | `one_sided_market`           | One valid game plus one one-sided-juice game; valid game must still paint. |
| `total_spread_mixup`  | `out_of_range_odds`  | **PASS** | —             | `forecast_mean_out_of_range` | Total aliases hold a spread; spread aliases hold a total.                  |
| `empty_array`         | `missing`            | **PASS** | —             | `empty_slate`                | Empty fair-line array. Assemble must fail closed with a reason.            |

## Design (how 94 PASS)

One validation layer at the assemble boundary (`nfl-assemble-fail-closed.ts`):

- **One contract.** Production paths and the T6 matrix use the same strict evaluate. Non-empty `gameId`, model pin, kickoff, both provenance clocks, two-sided market/juice, and book. Missing or invalid values fail closed.
- **Per-market:** spread / total / ML each require their own mean, sd, prices, juice, and book (ML has no book field on the production row). Win probs must be in (0, 1) with `|home+away−1| ≤ 1e-6`. `firstNumber` validates every present alias.
- **Shared:** kickoff (ISO `startTime` + `gameDate`), both provenance clocks, `gameId` pin, and `modelVersion` pin (`synth-t6-fail-closed-v1`).
- Invalid market → strip KEI/fair/edge plus `homeWinProb`/`awayWinProb`, `publishTag`, `actionLabel`, `modelConfidence*`, `playTo*`, `decisionMarketLine`, `keyNumberCross`; `decision` reduces to `{reason}`. Fair-line also nulls `decision`, `keiReprice`, `modelEqualsKei`.
- Missing book is left blank — never rewritten to `"market"`. Displayed book must equal stake book. Numeric-string books are invalid.
- Overlay `gameId` is checked before treating other-game overlays as skip.
- Unparseable painted numbers fail (not missing/ok). `linesAsOf` / `book` are not copied onto both sides of assembled rows.
- `sanitizeMarketCaptureIso` returns `null` on NaN / non-string (no throw). Invalid provenance/kickoff **clears** last-good as-of. Empty `fair.lines` does not fall back to the file-KEI export.
- Hygiene constants are reused, not retuned (`SPREAD_MIN/MAX`, `TOTAL_MIN/MAX`, `ML_AMERICAN_ABS_MIN`, `MARKET_ASOF_STALE_MS`).
- Inner math helpers (`fairLinesToEdgeBoardRows` without the wrap, `deskEdgesFromFairLine` without `failClosed`) stay ungated so unit tests of convert/desk arithmetic stay green. Production board / desk / fair-line **display** entrypoints always run the gate.
- Golden: valid synthetic input is byte-identical gated vs ungated (board, desk, fair-line present). PLAY/LEAN multi-game slate with populated `decision` and `keiReprice` is also byte-identical.
- Converter emits **two** rows per game (Spread + Total). A Moneyline board row is out of scope (overlayKind treats non-Total as spread; ML-book identity unfinished) — future PR. ML gating coverage is desk + fair-line present + a **test-only** ML row.
- Full-slate snapshot WRITE stamps converter provenance (`modelVersion`, `projectionCreatedAt`, `oddsCapturedAt`, stake books, numeric juice). Old stored snapshots without those fields fail closed per market (correct); regenerate after restore. Read does not backfill. Goldens use a synthetic stored-snapshot shape — never a real snapshot file.
- **N-A:** no full-slate snapshot writer ships in this repo (`nfl-edge-board-assemble-window.test.ts` — no `edge_board_full_slate_nfl.json` until B/D). Do not invent one. Any future writer must call `stampNflFullSlateSnapshotRows`. Persisted-shape golden is `JSON.parse(JSON.stringify(stamped rows))`.
- Today cache-hit golden goes through `today/route.ts`'s redis cache path (mocked `getCache`), not a second assembled pass. A bad cached row fail-closes per market.
- N-C: `presentTodayRows` = gate then `scrubEdgeBoardAssembleCustomerRows` on the customer/staff JSON for in-memory hit, redis hit, and fresh. Fresh caches **gated-unscrubbed** rows (`gated` into memory + redis); scrub is response-only so the next hit can re-gate. `getEdgeBoardRows` (tonight) gates then scrubs and does not cache. Formatted `kei` / `book` / juice strings remain; `modelVersion` is absent on customer/staff JSON.
- N-E: survivor returns 503 when `ranked_picks` is not an array (no raw engine body).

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

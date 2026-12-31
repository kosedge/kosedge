# Model transparency claims — Riley Nash fact gate

**Date:** 2026-12-31  
**Owner:** Riley Nash (Editor) — hard fact gate for NEW public copy  
**Pages:** `/methodology`, `/limitations`, `/pro/model-transparency`  
**SoT for new sentences:** `apps/web/lib/model-transparency-public.ts` (`TRANSPARENCY_CLAIMS`)  
**SoT for hub product map:** `apps/web/lib/model-transparency-hub.ts`

Kick back any claim that cannot be traced. Do not invent grades, records, or performance figures. Confidence language is mechanism only — never accuracy.

Performance figures may appear **only** via `VerifiedPerformanceRecords` after an approved row in `apps/web/lib/verified-performance-records.json`. That file ships **empty**.

---

## A. New public claims (`TRANSPARENCY_CLAIMS`)

| ID         | Sentence                                                                                                                                                                                                                                            | Cite                                                                                                                                                                                          | Pages                         |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| C-STATUS-1 | Our NFL model has not yet passed independent validation; NFL edges stay off until it does.                                                                                                                                                          | apps/web/lib/cfb-edge-board-public.ts (NFL_EDGE_BOARD_PUBLIC_ENABLED); docs/ops/NFL_FAIR_LINES_PRODUCTION_CERT_PRODUCT_2026-09-17.md; docs/security/CONTROLLED_RESTORATION_CHECKLIST.md       | methodology, limitations, hub |
| C-STATUS-2 | CFB public number boards stay dark independently while CFB_EDGE_BOARD_PUBLIC_ENABLED is false.                                                                                                                                                      | apps/web/lib/cfb-edge-board-public.ts; docs/ops/FOOTBALL_NUMBERS_REOPENING_TRACKER.md                                                                                                         | methodology, limitations      |
| C-PERF-1   | Performance reporting is pending independent validation.                                                                                                                                                                                            | apps/web/lib/verified-performance-records.json; docs/ops/NFL_FAIR_LINES_PRODUCTION_CERT_PRODUCT_2026-09-17.md                                                                                 | methodology, limitations, hub |
| C-PERF-2   | These pages do not publish a historical record, win rate, ROI, CLV figure, or backtest number until a row is approved in the verified-performance config with an independent validation id.                                                         | apps/web/lib/verified-performance-records.ts; apps/web/components/VerifiedPerformanceRecords.tsx                                                                                              | methodology, limitations, hub |
| C-KEI-1    | KEI is the Kos Edge Index: the published handicap after Model plus late information.                                                                                                                                                                | apps/web/lib/kei-brand.ts; apps/web/lib/model-transparency-hub.ts; apps/web/lib/nfl-decision-engine.ts                                                                                        | methodology                   |
| C-KEI-2    | Model is the research fair — a simulation / strength snapshot. It does not drive PLAY or LEAN on its own.                                                                                                                                           | apps/web/lib/nfl-decision-engine.ts; services/model-service/src/services/nfl_model_handicap.py                                                                                                | methodology                   |
| C-KEI-3    | Edge and tags compare KEI to the best available market price — never Model versus market for PLAY or LEAN.                                                                                                                                          | apps/web/lib/nfl-decision-engine.ts; apps/web/lib/nfl-tag-policy.ts                                                                                                                           | methodology, limitations      |
| C-KEI-4    | On NFL fair-line rows, spreadHome and totalMean are aliases of the KEI handicap.                                                                                                                                                                    | apps/web/lib/nfl-fair-lines.ts                                                                                                                                                                | methodology                   |
| C-KEI-5    | The Model column can differ from KEI when a pre-blend snapshot or a handicap-role reprice exists; otherwise Model equals KEI (identity). Cosmetic deltas are not invented.                                                                          | services/model-service/src/services/nfl_model_handicap.py                                                                                                                                     | methodology, limitations      |
| C-KEI-6    | The intended KEI reprice folds in injury / QB confirmation, rest, travel, and weather while leaving Model research fair frozen.                                                                                                                     | services/model-service/src/services/nfl_kei_week1_reprice.py; services/model-service/src/services/nfl_injury_kei_cadence.py; docs/runbooks/nfl-kickoff-injury-kei.md                          | methodology                   |
| C-KEI-7    | Week 1 published fair and edge currently use a fail-closed identity binder, so Week 1 KEI cannot write handicap columns that drive published fair or edge.                                                                                          | services/model-service/src/services/nfl_kei_week1_reprice.py                                                                                                                                  | methodology, limitations      |
| C-KEI-8    | The injury-report cadence reprice path is library-only and is not wired into published fair lines.                                                                                                                                                  | services/model-service/src/services/nfl_model_handicap.py                                                                                                                                     | methodology, limitations      |
| C-KEI-9    | Estimates on this platform are research estimates, not instructions to bet and not a profitability promise.                                                                                                                                         | apps/web/app/disclaimer/page.tsx ("What our numbers are — and are not" and "No warranties")                                                                                                   | methodology, limitations      |
| C-CONF-1   | Confidence is a process score used as a gate alongside edge magnitude. Edge size and confidence stay separate — they are not one blended accuracy score.                                                                                            | apps/web/lib/nfl-tag-policy.ts; apps/web/lib/nfl-decision-engine.ts                                                                                                                           | methodology, limitations      |
| C-CONF-2   | Unless a different base is supplied, the score starts at a tier base of 0.72.                                                                                                                                                                       | apps/web/lib/nfl-tag-policy.ts (CONFIDENCE_TIER_BASE); apps/web/lib/nfl-decision-engine.ts (assessConfidence)                                                                                 | methodology                   |
| C-CONF-3   | Unresolved injury, unstable scheme, unresolved weather, unresolved QB, conflicting inputs, and thin liquidity each reduce the score. A missing injury wire fails closed as not clear.                                                               | apps/web/lib/nfl-decision-engine.ts (assessConfidence, resolveInjuryClear)                                                                                                                    | methodology, limitations      |
| C-CONF-4   | Scores map to LOW below 0.55, MEDIUM from 0.55 up to but not including 0.75, and HIGH at 0.75 and above. Those bands are process labels. They are not hit rates and not a claim that a number is accurate.                                          | apps/web/lib/nfl-decision-engine.ts (confidenceBand)                                                                                                                                          | methodology, limitations      |
| C-CONF-6   | HIGH confidence chrome is not currently reachable because the tier base 0.72 is below the HIGH cut 0.75.                                                                                                                                            | apps/web/lib/nfl-dead-tiers.ts (HIGH_CONFIDENCE_BAND_REACHABLE)                                                                                                                               | methodology, limitations      |
| C-CONF-7   | PLAY tags also require the confidence score to clear 0.55 (CONFIDENCE_PLAY_MIN).                                                                                                                                                                    | apps/web/lib/nfl-tag-policy.ts; apps/web/lib/nfl-decision-engine.ts (confidenceOkForPlay)                                                                                                     | methodology                   |
| C-DATA-1   | Market prices are pulled from The Odds API (the-odds-api.com).                                                                                                                                                                                      | apps/web/lib/odds-api.ts                                                                                                                                                                      | methodology, limitations      |
| C-DATA-2   | Play-by-play, roster, and depth packaging use nflverse identities.                                                                                                                                                                                  | docs/NFL_DATA_PLATFORM.md; scripts/nfl/package_season_engine_depth_2026.py; services/model-service/src/services/nfl_game_boxes_spine.py                                                       | methodology                   |
| C-DATA-3   | Weather for KEI uses Open-Meteo or National Weather Service forecasts when available. Indoor / dome roofs skip weather. Missing weather does not invent climatology and does not move KEI.                                                          | services/model-service/src/services/nfl_rest_weather_feed.py; services/model-service/src/services/nfl_kei_week1_reprice.py; services/model-service/src/services/nfl_rest_weather_game_card.py | methodology, limitations      |
| C-DATA-4   | NFL news and camp notes may include ESPN and other named wires, including RotoWire RSS. Those feeds are not a pricing engine.                                                                                                                       | apps/web/lib/nfl-espn-news.ts; apps/web/lib/nfl-camp-desk.ts; apps/web/lib/model-transparency-hub.ts                                                                                          | methodology                   |
| C-DATA-5   | Fantasy ADP, when shown, is FantasyPros consensus ADP.                                                                                                                                                                                              | apps/web/lib/fantasy/adp-fantasypros.ts                                                                                                                                                       | methodology                   |
| C-DATA-6   | Depth charts on product boards are a packaged model depth chart, not a live Club Desk injury feed.                                                                                                                                                  | apps/web/lib/nfl-surface-honesty.ts                                                                                                                                                           | methodology, limitations      |
| C-DATA-7   | Compare Odds designated books are DraftKings, FanDuel, BetMGM, BetRivers, Hard Rock Bet, Fanatics, Bovada, Caesars (williamhill_us), BetOnline, Bet365, Circa, and Betr. Bet365, Circa, and Betr are not carried for NFL on The Odds API in us/us2. | apps/web/lib/odds-api.ts (ALLOWED_BOOKS, NFL_ODDS_API_NOT_CARRIED_BOOKS)                                                                                                                      | methodology, limitations      |
| C-CAD-1    | Injury → KEI windows (America/New_York): midweek Thursday 16:00 ET (affected games), Friday final 16:00 ET (full slate), gameday inactives about 90 minutes before kickoff, and post-game with no KEI change (Tuesday power-rating update only).    | services/model-service/src/services/nfl_injury_kei_cadence.py (DEFAULT_WINDOWS); docs/runbooks/nfl-kickoff-injury-kei.md                                                                      | methodology                   |
| C-CAD-2    | Those windows are designed to update source-of-truth depth, Active power ratings, KEI handicap, and Edge tags versus the current market. They do not overwrite Model research fair midweek.                                                         | services/model-service/src/services/nfl_injury_kei_cadence.py; docs/runbooks/nfl-kickoff-injury-kei.md                                                                                        | methodology, limitations      |
| C-LIM-1    | Spread PLAY may fire only when absolute spread edge is at least 2.5 points and below 7.0 points (policy spread_play_v2_cap7).                                                                                                                       | NFL_SPREAD_PLAY_LOCKED.md; apps/web/lib/nfl-spread-play-lock.ts                                                                                                                               | methodology, limitations      |
| C-LIM-2    | Totals PLAY is sat. Totals may be LEAN or PASS, never PLAY, until a separate authorization.                                                                                                                                                         | NFL_SPREAD_PLAY_LOCKED.md; apps/web/lib/nfl-spread-play-lock.ts (TOTAL_PLAY_ENABLED)                                                                                                          | methodology, limitations      |
| C-LIM-3    | Prop PLAY stake tags stay off (NFL_PROPS_PLAY_STAKE_ELIGIBLE is false).                                                                                                                                                                             | apps/web/lib/nfl-dead-tiers.ts; NFL_SPREAD_PLAY_LOCKED.md                                                                                                                                     | methodology, limitations      |
| C-LIM-4    | Independent Fair Lines market gates for spread, moneyline, and total default to false. PLAY and Kelly chrome stay suppressed.                                                                                                                       | apps/web/lib/cfb-edge-board-public.ts; docs/ops/NFL_FAIR_LINES_PRODUCTION_CERT_PRODUCT_2026-09-17.md                                                                                          | limitations                   |
| C-LIM-5    | Honest empty, preseason, markets-only, and engine-warming states are shown instead of inventing board rows.                                                                                                                                         | apps/web/lib/model-service-status.ts; apps/web/lib/edge-board-kei-availability.ts; apps/web/lib/nfl-season-engine-format.ts                                                                   | methodology, limitations      |
| C-LIM-6    | KosEdge does not invent KEI, copy books into KEI cells, or imply CLV from a short live sample.                                                                                                                                                      | apps/web/components/EdgeBoard.tsx; apps/web/lib/build-edge-board-rows.ts; apps/web/lib/nfl-clv-semantics.ts                                                                                   | methodology, limitations      |
| C-LIM-8    | Fantasy Model rank is projection order, not recommended pick order.                                                                                                                                                                                 | apps/web/components/pro/nfl/fantasy/FantasyDraftDeskClient.tsx ("Projection order — not recommended pick order")                                                                              | methodology                   |
| C-LIM-9    | Open QB competition widens uncertainty and lowers confidence rather than locking a fake spread.                                                                                                                                                     | services/model-service/src/services/nfl_kei_week1_reprice.py                                                                                                                                  | limitations                   |
| C-LIM-10   | KosEdge does not sell locks, pick-service instructions, or a sure thing.                                                                                                                                                                            | apps/web/app/disclaimer/page.tsx; apps/web/app/about/page.tsx                                                                                                                                 | methodology, limitations      |

---

## B. Hub product-map sentences (`model-transparency-hub.ts`)

These describe product surfaces, not historical performance. B-ids follow claim-list order. B-34 is deleted.

### Contract

| ID   | Term       | Meaning                                                                                                             | Cite                                                                                                                      |
| ---- | ---------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| B-01 | Model      | Research fair — a pure sim / strength snapshot. It does not drive PLAY or LEAN on its own.                          | apps/web/lib/kei-lines.ts; services/model-service/src/services/nfl_model_handicap.py; apps/web/lib/nfl-decision-engine.ts |
| B-02 | KEI        | Final handicap. Model plus late information and reprice — desk factors such as injury, rest, weather, confirmation. | services/model-service/src/services/nfl_kei_week1_reprice.py; services/model-service/src/services/nfl_model_handicap.py   |
| B-03 | Edge / Tag | KEI versus the best available market only — never pure Model versus market for PLAY or LEAN.                        | apps/web/lib/nfl-decision-engine.ts; apps/web/lib/nfl-tag-policy.ts                                                       |
| B-04 | Estimates  | Numbers are research estimates, not instructions to bet and not a profitability promise.                            | apps/web/app/disclaimer/page.tsx                                                                                          |

### We show

| ID   | Sentence                                                                                                         | Cite                                                                                                                                                |
| ---- | ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| B-05 | Honest empty, preseason, markets-only, and engine-warming states — no fake rows to fill a board.                 | apps/web/lib/model-service-status.ts; apps/web/lib/edge-board-kei-availability.ts; apps/web/lib/nfl-season-engine-format.ts                         |
| B-06 | Thin sample and low-depth runs labeled as such.                                                                  | apps/web/lib/nfl-season-engine-format.ts; services/model-service/src/services/nfl_season_engine/efficiency_backbone.py ("Thin samples are labeled") |
| B-07 | Fantasy: Model rank is projection order, not recommended pick order. ADP-aware advice lives on Builder and Mock. | apps/web/components/pro/nfl/fantasy/FantasyDraftDeskClient.tsx; apps/web/lib/fantasy/mock-cpu.ts                                                    |

### We don't

| ID   | Sentence                                                                                | Cite                                                                                                        |
| ---- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| B-08 | We do not invent KEI, copy books into KEI cells, or imply CLV from a short live sample. | apps/web/components/EdgeBoard.tsx; apps/web/lib/build-edge-board-rows.ts; apps/web/lib/nfl-clv-semantics.ts |
| B-09 | We do not sell locks, pick-service instructions, or a sure thing.                       | apps/web/app/disclaimer/page.tsx; apps/web/app/about/page.tsx                                               |

### Glossary

**Desk status (PRESEASON / data stale)**

| ID   | Sentence                                                                                                            | Cite                                                                                                                                       |
| ---- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| B-10 | PRESEASON / production no-go: PLAY stake tags stay research-only until readiness is go.                             | apps/web/lib/nfl-production-readiness.ts; apps/web/lib/nfl-publish-policy.ts                                                               |
| B-11 | data stale: boards may use the last owned snapshot; do not treat PLAY tags as live stakes until freshness recovers. | docs/NFL_DATA_RESILIENCE.md; services/model-service/data_platform_nfl/freshness.py                                                         |
| B-12 | Freshness and readiness probes still gate PLAY tags. Policy lives here — not on product boards.                     | apps/web/lib/nfl-production-readiness.ts; services/model-service/data_platform_nfl/freshness.py; apps/web/components/pro/SportProShell.tsx |
| B-13 | Historical performance reporting is pending independent validation. No result is independently certified.           | apps/web/lib/cfb-edge-board-public.ts; docs/security/CONTROLLED_RESTORATION_CHECKLIST.md; apps/web/lib/verified-performance-records.json   |

**Edge Board**

| ID   | Sentence                                                                        | Cite                                                                                                                        |
| ---- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| B-14 | The action board: KEI versus the best market on the slate.                      | apps/web/lib/nfl-decision-engine.ts; apps/web/lib/nfl-tag-policy.ts                                                         |
| B-15 | Tags (PASS / LEAN / PLAY) compare KEI to current books — never Model to market. | apps/web/lib/nfl-decision-engine.ts; apps/web/lib/nfl-tag-policy.ts                                                         |
| B-16 | Empty, markets-only, and warming states stay honest. Not a pick ticker.         | apps/web/lib/model-service-status.ts; apps/web/lib/edge-board-kei-availability.ts; apps/web/lib/nfl-season-engine-format.ts |

**KEI Lines**

| ID   | Sentence                                                   | Cite                                                                                      |
| ---- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| B-17 | Published handicap after Model plus late information.      | apps/web/lib/nfl-fair-lines.ts; services/model-service/src/services/nfl_model_handicap.py |
| B-18 | The Model column is research fair and can differ from KEI. | apps/web/lib/nfl-fair-lines.ts; services/model-service/src/services/nfl_model_handicap.py |
| B-19 | Edges and tags still use KEI versus market only.           | apps/web/lib/nfl-fair-lines.ts; services/model-service/src/services/nfl_model_handicap.py |

**Weekly slate / matchups**

| ID   | Sentence                                                                        | Cite                                                                        |
| ---- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| B-20 | The week's games, matchup briefs, and slate snapshot.                           | apps/web/lib/nfl-slate.ts; apps/web/app/(pro)/pro/nfl/slate/[date]/page.tsx |
| B-21 | Not a second pricing engine — lines and tags still come from KEI versus market. | apps/web/lib/model-transparency-hub.ts; apps/web/lib/nfl-decision-engine.ts |

**Survivor**

| ID   | Sentence                                                                                      | Cite                                                                                                              |
| ---- | --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| B-22 | Season-path planner: remaining teams, byes, and suggested paths.                              | `services/model-service/src/services/nfl_season_engine/__init__.py; apps/web/app/(pro)/pro/nfl/survivor/page.tsx` |
| B-23 | This week % on the desk is KEI SU win probability (same as Pick’em) when a fair line joins.   | apps/web/lib/nfl-survivor-kei.ts                                                                                  |
| B-24 | Path / save / pick-now still use the season engine. Interactive runs are low-depth estimates. | apps/web/lib/nfl-survivor-kei.ts; apps/web/components/pro/nfl/SeasonEngineSurvivorPlannerClient.tsx               |
| B-25 | Packaged depth as-of is not a live injury feed. Path % is research, not a promise.            | apps/web/lib/model-transparency-hub.ts; apps/web/lib/nfl-surface-honesty.ts                                       |

**Fantasy**

| ID   | Sentence                                                                                             | Cite                                                                                                               |
| ---- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| B-26 | In-season landing is this week’s DFS slate. Mock rooms are parked.                                   | docs/ops/NFL_INSEASON_WEEKLY_OS_v1.md                                                                              |
| B-27 | Draft board (hidden) still uses Value Δ + Wait/Take. Model rank is projection order, not pick order. | docs/ops/NFL_INSEASON_WEEKLY_OS_v1.md; apps/web/lib/fantasy/load-desk.ts; apps/web/lib/fantasy/value-aware-recs.ts |
| B-28 | ADP source and freshness stay on the board. Missing K/DST stay empty until they exist.               | apps/web/lib/fantasy/adp-fantasypros.ts; apps/web/lib/fantasy/load-desk.ts                                         |

**Pick’em**

| ID   | Sentence                                                                            | Cite                                                                           |
| ---- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| B-29 | Two cards: ATS (default) and Straight up. Rank is 1–N, not a stake.                 | apps/web/lib/nfl-pickem.ts; apps/web/app/(pro)/pro/nfl/fantasy/pickem/page.tsx |
| B-30 | ATS side is KEI vs the stake line (DK → FD → consensus). SU side is the KEI winner. | apps/web/lib/nfl-pickem.ts                                                     |
| B-31 | PLAY / LEAN only change sort order. Research estimates, not instructions to bet.    | apps/web/lib/nfl-pickem.ts; apps/web/app/disclaimer/page.tsx                   |

**Game Boxes / Season Model**

| ID   | Sentence                                                                               | Cite                                                                                                                                                             |
| ---- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B-32 | One production spine: player-game means for boxes; season totals are the sum of weeks. | services/model-service/src/services/nfl_player_production.py; services/model-service/src/services/nfl_game_boxes_spine.py; apps/web/lib/nfl-weekly-props-live.ts |
| B-33 | True PR, Game Boxes, and Survivor share that engine — not three stories.               | `services/model-service/src/services/nfl_season_engine/__init__.py; apps/web/app/(pro)/pro/nfl/model/page.tsx`                                                   |
| B-35 | Preseason boards are labeled as such.                                                  | apps/web/lib/nfl-truth-label.ts; apps/web/components/pro/HonestStatusBanner.tsx                                                                                  |

**Power Ratings**

| ID   | Sentence                                                      | Cite                                                                                 |
| ---- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| B-36 | Strength snapshot that feeds the model — not a bet card.      | apps/web/lib/power-ratings.ts; apps/web/app/(pro)/pro/power-ratings/[sport]/page.tsx |
| B-37 | Rank order reflects team strength — research, not a bet card. | apps/web/app/(pro)/pro/power-ratings/[sport]/page.tsx                                |
| B-38 | Current pin is Method B compressed strength.                  | apps/web/lib/power-ratings.ts                                                        |

**Club Desk / Injuries & News**

| ID   | Sentence                                                          | Cite                                                         |
| ---- | ----------------------------------------------------------------- | ------------------------------------------------------------ |
| B-39 | Club Desk: dated KosEdge notes with citations, not an X timeline. | apps/web/lib/nfl-camp-desk.ts; apps/web/lib/nfl-espn-news.ts |
| B-40 | Injuries & News: the feed when it is posted.                      | apps/web/lib/nfl-camp-desk.ts; apps/web/lib/nfl-espn-news.ts |
| B-41 | Neither is a pricing engine.                                      | apps/web/lib/nfl-camp-desk.ts; apps/web/lib/nfl-espn-news.ts |

**Insights / Doctrine**

| ID   | Sentence                                                                                    | Cite                                                                                                            |
| ---- | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| B-42 | Evergreen process writing — how the desk thinks, not live numbers.                          | apps/web/lib/insights/content/doctrine.ts; apps/web/app/methodology/page.tsx; apps/web/app/limitations/page.tsx |
| B-43 | Methodology, Limitations, and About stay the public long-form. This hub is the product map. | apps/web/lib/insights/content/doctrine.ts; apps/web/app/methodology/page.tsx; apps/web/app/limitations/page.tsx |

**Props**

| ID   | Sentence                                                              | Cite                                                                                                |
| ---- | --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| B-44 | Weekly player means from the same production spine as fantasy.        | services/model-service/src/services/nfl_player_production.py; apps/web/lib/nfl-weekly-props-live.ts |
| B-45 | Edge versus market when a book is joined. No PLAY / LEAN stake tags.  | apps/web/lib/nfl-weekly-props-live.ts; apps/web/lib/nfl-dead-tiers.ts                               |
| B-46 | 2026 preseason receiving grain is labeled. Not a profitability claim. | apps/web/lib/nfl-weekly-props-live.ts                                                               |

---

## C. Explicitly not claimed (do not clear)

- Any win rate, ROI, CLV figure, ATS record, or backtest MAE / Brier.
- Previously displayed historical performance figures on /pro/model-transparency.
- That Week 1 KEI currently moves published fair/edge (publish path is fail-closed identity).
- That injury cadence is live on published fair lines (library-only, not wired).
- That HIGH confidence is earnable at the current 0.72 tier base.
- That Coming Soon is off, or that NFL is CLEAR.
- NFL board “0/8 targets”, CERT=0, or any internal scoreboard tally (stays internal).

### Publication gate (not a public sentence)

`independentValidationId` is stamped **only** by the Model Validation Lead (the independent validator) after a ruling. Publishing that row still needs **owner sign-off**. Documented in `apps/web/lib/verified-performance-records.ts` schema comments. Riley / CoS / writers must not mint this id.

---

## Gate

Riley: CLEAR or KICK BACK per `docs/writers/EDITOR_FACT_GATE.md`. Voice is unlocked; do not homogenize. Wrong numbers are bugs.

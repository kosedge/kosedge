# Target #4 fixture-backed test results (T-01…T-16)

Branch: `cursor/target4-display-contract-r1-c07a`  
Base: `deploy-vercel` @ `f5e3bb58ccbe5a8892fed2a01f347c2308394a2f`  
Coming Soon: ON (`NFL_EDGE_BOARD_PUBLIC_ENABLED = false`, `isNflFairLinesCustomerSurfaceClosed() === true`)

## Python pytest — `services/model-service/tests/test_nfl_t4_display_contract.py`

**20 collected / 20 passed** (T-01…T-12, T-14, plus D1/D2/D3).

| ID | Result | Notes |
| --- | --- | --- |
| T-01 | PASS | All 207: `fair_home_spread = −lower_median(M)` matches fixture `fair_home_spread_median`. |
| T-02 | PASS | All 207: `fair_total = E[T]` (≤ 1e−9); expected margin/total labeled means. |
| T-03 | PASS | All 207: `{home_win, tie, away_win}` sum to 1 (≤ 1e−12); no-tie shares from unrounded values. |
| T-04 | PASS | Fair ML from unrounded no-tie shares; label `Fair ML · ties excluded`. |
| T-05 | PASS | `2024_17_IND_NYG` H +102 / A −102; `even = false`. |
| T-06 | PASS | Exact 0.5/0.5 → Even; shares that would round to ±100 clamp to ±101. |
| T-07 | PASS | Five median-0 games stay PK with unequal no-tie win probs (`2024_06_CIN_NYG`, `2024_16_DEN_LAC`, `2024_19_LAC_HOU`, `2024_07_SEA_ATL`, `2024_10_NYJ_ARI`). |
| T-08 | PASS | 103 integer PTV spreads + 95 integer PTV totals: push > 0; half/quarter push = 0. Includes `2024_18_CAR_ATL`, `2024_18_JAX_IND`, `2024_19_WAS_TB`. |
| T-09 | PASS | 13 quarter-point spread consensus lines flagged. |
| T-10 | PASS | Home-team sign on all 207 including 5 neutral sites. |
| T-11 | PASS | Hamilton display groups sum to 100.0%; repeat-run identical. |
| T-12 | PASS | No `nfl_simulator` / Gaussian-draw source; DISC-07 fair ML overwritten from joint, not stored −999. |
| T-14 | PASS | Fresh 29 (`PTV <= 7d`) present as a distinct cohort with contract fields. |
| D1 | PASS | Single-book (`2024_06_CIN_NYG`, `2024_17_IND_NYG`) `source=book`, `is_consensus=false`, DraftKings; multi-book keep consensus. |
| D2 | PASS | Neutral / home / unknown venue states; unknown does not coerce to home/false. |
| D3 | PASS | Four 2024 rematches match own odds by event_id / week / commence; ambiguous pair fails closed. |

## TypeScript/Vitest — `apps/web/__tests__/lib/nfl-t4-display-contract.test.ts`

**12 collected / 12 passed.**

| ID | Result | Notes |
| --- | --- | --- |
| T-05 | PASS | Card string `H +102 / A -102`; never Even or −100/−100. |
| T-06 | PASS | `Even / Even` only at exact 0.5/0.5; else `H -101 / A +101`. |
| T-07 | PASS | Five median pick'ems format as `PK`. |
| T-09 | PASS | 13 quarter-point spreads keep `.25`/`.75` and `consensus` on card + Edge Board. |
| T-10 | PASS | Card KEI and Edge Board KEI/current use the same home-team sign strings. |
| T-11 | PASS | Displayed ML groups sum to 100%; Hamilton deterministic. |
| T-13 | PASS | Card vs Edge Board formatted strings identical on all 207. |
| T-14 | PASS | Writes card + Edge Board HTML for fresh 29 + IND@NYG + integer-push + quarter + median pick'em. |
| T-15 | PASS | Public NFL flags false; `/api/nfl/fair-lines` still 503-closed; page still `Coming soon`. |
| D1 | PASS | T-14 fixtures/HTML: single-book prints DraftKings (not consensus); multi-book keep consensus. |
| D2 | PASS | Renderer stamps `data-site="neutral"` / `"home"`; omits `data-site` when unknown. |

## T-16 regression

| Suite | Result |
| --- | --- |
| Web typecheck (`tsc --noEmit`) | PASS |
| Web NFL-related Vitest (`__tests__/lib/nfl-*.test.ts` + edge-action-smoke-284 + football-public-numbers) | **67 files / 520 tests passed** |
| Python T4 + hygiene + moneyline publish + KEI publish gate + surface integrity | **47 passed** |
| Python tests that import FastAPI / `requests` | Collection ERROR on this VM (`ModuleNotFoundError: fastapi`, `requests`). Pre-existing environment gap at `f5e3bb58` — not introduced by this branch. No paid API calls were made. |

## Rendered evidence

`data/ops/target4-display-contract-r1/rendered/`

- Fresh PTV ≤7d: `2024_18_BUF_NE`
- Integer-line push: `2024_18_CAR_ATL`
- Quarter-point consensus: `2024_06_JAX_CHI` (`+1.25` / `46.75 consensus`)
- Fair ML clamp: `2024_17_IND_NYG` (`H +102 / A -102`, market `+2 DraftKings`)
- Median pick'em: `2024_06_CIN_NYG` (`PK`, `H -101 / A +101`, market `+5.5 DraftKings`)

Gallery: `rendered/screenshots/t4-evidence-gallery.png`

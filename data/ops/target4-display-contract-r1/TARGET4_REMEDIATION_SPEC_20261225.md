# TARGET4_REMEDIATION_SPEC_20261225 — LOCKED Target #4 display/API remediation spec (non-production branch)

- **STATUS: LOCKED SPEC for implementation on a non-production branch.** Implementation itself is Phase 2 and is not performed by this document.
- **Authority:** Root ruling 2026-12-25 12:40 PM EST (`ROOT_RULING_TARGET4_REMEDIATION_20261225.md`): "Authorize a locked remediation spec and implementation on a non-production branch… This ruling authorizes zero merges to main, deploys, or live publication."
- **Deployed-version finding:** `DEPLOYED_SHA_AUDIT_20261225.md` — web `kosedge.com` = `f5e3bb58ccbe5a8892fed2a01f347c2308394a2f` (`deploy-vercel`); backend model-service = **unknown**.
- **Base for the implementation branch:** `deploy-vercel` @ `f5e3bb58ccbe5a8892fed2a01f347c2308394a2f`. Proposed branch: `remediation/target4-display-contract-r1`. Not `main` @ `dfae65ab` (diverged; lacks the fair-lines route and card; not deployed).
- **Inputs referenced:** R1 freeze `TARGET4_JOINT_DISTRIBUTION_FREEZE_R1.md` (sha256 `f6ca09e93c135da518a99282785e8482cf74bb8e8adc12cfe0ee4cf1d1036f75`); R1 builder `target4_joint_builder_R1.py` (`c82012c18a77b9aa5e72a5932c1946be52b2de02ada57b1a6e70fbfa2f0aad77`); internal preview fixture table `target4_joint_display_by_game_2024_dev.csv` (`086c379f905d7247e65aa4df8a4e9fb4df6666f1430a0bb1eec44235999bef0d`, 269 rows, 207 eligible, 29 fresh); preview cards `target4_internal_preview_cards_2024_dev.csv` (`cd8f06c719b0b58145c1d895da6ebb6105576c8067a92f8a6a315cc19b5131f7`).
- **Scope:** display/API contract only. No model change, no refit, no rescoring, no change to the R1 joint mathematics. Spread, total and moneyline all remain product outputs (none omitted or narrowed).
- Target #4 OPEN · Board 0/8 · CERT 0 · NFL NO-GO · Coming Soon ON.

## 0. HARD STOP (binding on the implementation branch)

1. Non-production branch ONLY, created from `f5e3bb58`. **ZERO merges** to `main` or `deploy-vercel`; **ZERO pushes** to `deploy-vercel` (pushes to `deploy-vercel` have produced Vercel production deployments); **ZERO deploys**; **ZERO live publication**; zero Vercel/Railway changes.
2. Coming Soon stays ON; the customer-surface closure (`isNflFairLinesCustomerSurfaceClosed()`, public NFL spread/ML/total flags false, `/api/nfl/fair-lines` 503 when closed) must be unchanged.
3. Zero credits; zero sealed or locked reads (2022–23, 2025, 2026 sealed; 2017–19 H locked). Only existing 2024 DEV fixtures.
4. No secrets, `.env`, crontab or key reads.
5. Return for a separate verification ruling: branch name + branch SHA, the API contract as implemented, fixture-backed test results, and rendered evidence (card and Edge Board) from the branch.

## 1. Requirement R-A — Versioned joint distribution (R1) as the single source of truth

| ID | Requirement | Test |
|---|---|---|
| R-A1 | Spread, total and moneyline fields for a game are all derived from one discrete joint score distribution P(S_home, S_away) built by the locked R1 construction (R1 freeze §2), identified by `joint_distribution_version = "KE-T4-JOINT-R1"` and a per-game `joint_table_sha256` (SHA-256 of the canonical serialized joint table). | For every fixture, recompute each market field from the referenced joint table and assert equality (raw floats within 1e−12). |
| R-A2 | Retire the 1,200 continuous Gaussian Monte Carlo draws (`nfl_simulator.py` L604–607, L684–706 on `f5e3bb58`) as the source of any displayed or API-returned spread, total, win probability or fair moneyline on the NFL fair-lines path. | Static test: the fair-lines payload builder does not call the Gaussian-draw market path; fixture test: payload values equal R1-derived values, not regenerated Gaussian values. |
| R-A3 | Retire mixed sourcing: top-level `fair_home_ml` / `fair_away_ml` read from the stored row (`routes/nfl.py` L4399–4400) while spread/total/win probabilities come from the resolved live handicap (L4197–4200). Every market field comes from the same joint. | Fixture test on DISC-07 games 2024_06_DET_DAL, 2024_13_LV_KC, 2024_16_CLE_CIN: fair ML equals the value derived from the joint's unrounded conditional shares. |
| R-A4 | The payload carries `joint_distribution_version`, `joint_table_sha256`, and `contract_version = "KE-T4-DISPLAY-CONTRACT-v1"`. | Schema test. |
| R-A5 | The R1 mathematics, support truncations and modeling assumptions are unchanged (σ_team 10.0182, ρ 0, key-number and tie weights fixed). | Joint tables for the 269 fixtures match the committed R1 tables (cell-wise ≤ 1e−12 or identical hash). |

## 2. Requirement R-B — Fair spread and fair total

Definitions (margin M = S_home − S_away; total T = S_home + S_away):

| ID | Requirement |
|---|---|
| R-B1 | `fair_home_spread = −median(M)`, where `median(M) = min{ m : CDF_M(m) ≥ 0.50 }` over the joint's margin support (ascending). This is the lower median; no interpolation, no averaging of neighbours. |
| R-B2 | `expected_margin_mean = E[M]` and `expected_total_mean = E[T]` are exposed as separate fields and displayed, where shown, with an explicit "mean" label. They are never substituted for the fair spread. |
| R-B3 | Fair total keeps the **current** definition. Current published fair total equals the joint expectation: on the 207 eligible fixtures, max \|if_total_published − E[T]\| = 0.00502 (2-dp rounding), and current vs Target #4 card total strings differ on 0/207. Therefore `fair_total = E[T]` = `expected_total_mean`. The implementation must verify this mapping from the joint table for every fixture (\|fair_total − Σ t·P(T=t)\| ≤ 1e−9) and must not switch to median(T). `median_total` may be exposed only as a diagnostic, labeled. |
| R-B4 | A fair spread of 0 (pick'em) is displayed as pick'em even if one side has a higher win probability. This is valid (Root: "A discrete median can be pick'em while one side has a higher win probability"). No coherence rule may force the spread sign to follow the win-probability side. |

Fixture anchors (R1 joint table `086c379f…`):

| game_id | median(M) | fair_home_spread | E[M] (mean) | p_home cond. no-tie | note |
|---|---:|---:|---:|---:|---|
| 2024_19_LAC_HOU (fresh 29) | 0 | 0 (pick'em) | −0.004925 | 0.499849 | median pick'em; R1 conditional share is near 50%. The published (pre-remediation) card showed spread 0.00 with win probs 52.6% / 47.4% and ML −111 / +111 (DISC-08); after remediation the ML must follow the joint's conditional shares. |
| 2024_06_CIN_NYG | 0 | 0 | +0.056705 | 0.501697 | median pick'em, home conditional share > 50% — valid |
| 2024_16_DEN_LAC | 0 | 0 | +0.051464 | 0.501571 | median pick'em, home conditional share > 50% — valid |
| 2024_07_SEA_ATL | 0 | 0 | −0.017978 | 0.499458 | median pick'em |
| 2024_10_NYJ_ARI | 0 | 0 | −0.057057 | 0.498282 | median pick'em |
| 2024_17_IND_NYG | −1 | +1.00 | −0.177640 | 0.494590 | see R-C4 |

All five eligible median-pick'em games: 2024_06_CIN_NYG, 2024_07_SEA_ATL, 2024_10_NYJ_ARI, 2024_16_DEN_LAC, 2024_19_LAC_HOU.

## 3. Requirement R-C — Moneyline, ties and pushes: API contract

| ID | Requirement |
|---|---|
| R-C1 | `moneyline_probs = { home_win, tie, away_win }`: **unconditional** raw floats from the joint, summing to 1 within 1e−12. Raw floats are preserved (full precision) for all price calculations. Display percentages use R-E4. |
| R-C2 | Conditional no-tie shares `p_home_no_tie = home_win / (1 − tie)`, `p_away_no_tie = away_win / (1 − tie)`, computed from the **unrounded** raw probabilities. Exposed as `moneyline_probs_no_tie = { home, away }`. |
| R-C3 | Fair moneylines are derived from the unrounded conditional shares: for p > 0.5, ML = −100·p/(1−p); for p < 0.5, ML = +100·(1−p)/p; round half away from zero to an integer. Label: **`Fair ML · ties excluded`**. Each side's price is computed independently from its own share (no mirroring shortcut that hides rounding). |
| R-C4 | **Even rule.** A side is displayed as `Even` only under the exact-50/50 condition below. Display `Even / Even` **only** when the unrounded conditional shares are exactly 0.5 / 0.5. If a non-50/50 share rounds to ±100, display ±101 with the sign implied by the share (favourite −101, underdog +101), so −100/−100 can never appear for unequal shares. Fix for `2024_17_IND_NYG`: published −100 / −100 must become the joint-derived **H +102 / A −102** (conditional home 0.494590). |
| R-C5 | `spread_outcome_probs = { home_cover, push, away_cover }` at the **stated** spread line L (home-team sign): home_cover = P(M + L > 0), push = P(M + L = 0), away_cover = P(M + L < 0). Raw floats + display percentages. The stated line and its source (`market_consensus` / `book`) and whether it is a quarter-point consensus are included. |
| R-C6 | `total_outcome_probs = { over, push, under }` at the stated total line U: over = P(T > U), push = P(T = U), under = P(T < U). Raw floats + display percentages. |
| R-C7 | Integer lines: push > 0 (on the 207: all 103 integer PTV spread lines and all 95 integer PTV total lines have positive push). Half-point and quarter-point lines: push = 0. Each group sums to 1 within 1e−12. |
| R-C8 | If no stated market line exists for a game, the outcome-probability objects are `null` with `line_status = "no_stated_line"`; they are not computed at the fair line unless explicitly labeled `at_fair_line`. |

### 3.1 API payload (contract `KE-T4-DISPLAY-CONTRACT-v1`)

```json
{
  "contract_version": "KE-T4-DISPLAY-CONTRACT-v1",
  "joint_distribution_version": "KE-T4-JOINT-R1",
  "joint_table_sha256": "<hex>",
  "game_id": "2024_17_IND_NYG",
  "home_team": "NYG", "away_team": "IND", "neutral_site": false,
  "spread_sign_convention": "home_team",
  "fair_home_spread": 1.0,
  "fair_spread_definition": "negative_lower_median_margin",
  "expected_margin_mean": -0.177640,
  "fair_total": 44.139380,
  "fair_total_definition": "expected_total_mean",
  "expected_total_mean": 44.139380,
  "moneyline_probs": { "home_win": 0.492515, "tie": 0.004195, "away_win": 0.503289 },
  "moneyline_probs_display_pct": { "home_win": 49.3, "tie": 0.4, "away_win": 50.3 },
  "moneyline_probs_no_tie": { "home": 0.494590, "away": 0.505410 },
  "fair_moneyline": { "home": 102, "away": -102, "label": "Fair ML · ties excluded", "even": false },
  "market_spread": { "home_line": 2.0, "source": "market_consensus", "is_consensus": true, "is_quarter_point_consensus": false },
  "spread_outcome_probs": { "home_cover": 0.0, "push": 0.0, "away_cover": 0.0, "line_status": "stated" },
  "market_total": { "line": 43.5, "source": "market_consensus", "is_consensus": true, "is_quarter_point_consensus": false },
  "total_outcome_probs": { "over": 0.0, "push": 0.0, "under": 0.0, "line_status": "stated" }
}
```

Illustrative values: probability numbers for 2024_17_IND_NYG moneyline fields are from the committed R1 fixture table (rounded here for illustration); outcome-probability zeros are placeholders to be filled from the joint at the stated line. Field names may be adapted to existing snake_case/camelCase conventions, but every field and its semantics must be present and documented in the returned API contract.

## 4. Requirement R-D — One API payload and one shared formatter

| ID | Requirement |
|---|---|
| R-D1 | The NFL fair-lines card (`NflFairLinesClient.tsx`) and the Edge Board (`nfl-edge-board-from-fair-lines.ts`) consume the **same** API payload (contract above) and format every market field through **one shared formatter module**. No surface recomputes a market value from a different source. |
| R-D2 | Retire the mapper fallbacks that mix top-level and handicap fields (`nfl-fair-lines.ts` L483–525) for market values. |
| R-D3 | Raw probabilities are preserved in the payload; display rounding happens only in the shared formatter. |
| R-D4 | Parity test: for every fixture, the formatted strings produced for the card and for the Edge Board are identical for fair spread, fair total, market spread, market total, win/tie/away, fair ML, and outcome probabilities. |

## 5. Requirement R-E — Signs, precision, consensus labels, probability rounding

| ID | Requirement |
|---|---|
| R-E1 | **Home-team spread sign** for both model (fair) and market spreads on **both** surfaces. Negative = home favoured. Retire the Edge Board conversion of market spreads to the away convention (`awaySpreadFromHome`, L117–120). Neutral-site games use the designated home/away sides. |
| R-E2 | Spread and total lines: **up to two decimal places**, consistently on both surfaces, so quarter-point values (.25 / .75) survive. Remove the Edge Board 1-dp spread formatting (`formatSigned`, L39–43) and any 1-dp total formatting that would alter a quarter-point value. Trailing zeros may be trimmed only if the value is unchanged (e.g. 3.50 → 3.5 is acceptable; 3.25 must stay 3.25). |
| R-E3 | A market line that is an average across books (consensus), including averaged quarter-point consensus values, carries an explicit **`consensus`** label. Quarter-point consensus lines on the 207: spread 13 (2024_06_JAX_CHI, 2024_07_KC_SF, 2024_10_NYG_CAR, 2024_11_KC_BUF, 2024_18_BUF_NE, 2024_18_CIN_PIT, 2024_18_HOU_TEN, 2024_18_KC_DEN, 2024_18_MIA_NYJ, 2024_18_NYG_PHI, 2024_18_SF_ARI, 2024_20_LA_PHI, 2024_21_WAS_PHI); total 7. |
| R-E4 | **Deterministic largest-remainder (Hamilton) rounding** for every displayed probability group, at 1 decimal percent (units of 0.1%, total 1000 units): compute q_i = 1000·p_i; give each ⌊q_i⌋; distribute the remaining 1000 − Σ⌊q_i⌋ units one each to the largest fractional remainders; ties in remainder broken by fixed group order (home_win, tie, away_win; home_cover, push, away_cover; over, push, under; no-tie: home, away). Applies to `home/tie/away`, `cover/push/loss`, `over/push/under`, and the 2-way `no-tie` pair. Every displayed group sums to exactly 100.0%. |
| R-E5 | Fair ML is never computed from rounded display percentages; only from unrounded raw shares (R-C3). |

## 6. Requirement R-F — Fixture-backed acceptance tests and rendered evidence

Fixtures: the 269 R1 forecast rows / **207 eligible 2024 DEV games**, from the committed internal preview table (`086c379f…`) or regenerated from the pinned R1 builder with identical tables. The **29 verified fresh games (PTV ≤7d)** are a distinct cohort in every report: 2024_18_BUF_NE, 2024_18_CAR_ATL, 2024_18_CHI_GB, 2024_18_CIN_PIT, 2024_18_CLE_BAL, 2024_18_HOU_TEN, 2024_18_JAX_IND, 2024_18_KC_DEN, 2024_18_LAC_LV, 2024_18_MIA_NYJ, 2024_18_MIN_DET, 2024_18_NO_TB, 2024_18_NYG_PHI, 2024_18_SEA_LA, 2024_18_SF_ARI, 2024_18_WAS_DAL, 2024_19_DEN_BUF, 2024_19_GB_PHI, 2024_19_LAC_HOU, 2024_19_MIN_LA, 2024_19_PIT_BAL, 2024_19_WAS_TB, 2024_20_BAL_BUF, 2024_20_HOU_KC, 2024_20_LA_PHI, 2024_20_WAS_DET, 2024_21_BUF_KC, 2024_21_WAS_PHI, 2024_22_KC_PHI. PTV >30d (178) and CTO (196) stay separate; no pooled market numbers.

| Test | Assertion |
|---|---|
| T-01 All 207 | `fair_home_spread = −min{m : CDF(m) ≥ 0.5}` from the joint; equals fixture `fair_home_spread_median`. |
| T-02 All 207 | `fair_total = E[T]` from the joint (≤ 1e−9); `expected_margin_mean`, `expected_total_mean` present and labeled means. |
| T-03 All 207 | `home_win + tie + away_win = 1` (≤ 1e−12); conditional shares from unrounded values. |
| T-04 All 207 | Fair ML equals R-C3 applied to unrounded conditional shares; label `Fair ML · ties excluded`. |
| T-05 2024_17_IND_NYG | Fair ML H +102 / A −102; not −100/−100; `even = false`. |
| T-06 Even rule | Synthetic exact 0.5/0.5 conditional shares → `Even / Even`; synthetic shares rounding to ±100 but not exactly 0.5 → ±101 with correct sign. (No eligible fixture has exact 50/50 shares.) |
| T-07 Median pick'em | 2024_19_LAC_HOU and the other four median-0 games display fair spread pick'em; test passes even when one side's win probability exceeds the other; no rule flags this as incoherent. |
| T-08 Integer pushes | All 103 integer PTV spread lines and 95 integer PTV total lines: push > 0; half/quarter lines: push = 0; groups sum to 1. Include fresh integer-spread games 2024_18_CAR_ATL, 2024_18_JAX_IND, 2024_19_WAS_TB. |
| T-09 Quarter-point consensus | All 13 quarter-point spread and 7 quarter-point total consensus lines keep 2 decimals on card and Edge Board and carry the `consensus` label. |
| T-10 Signs | Model and market spreads use home-team sign on card and Edge Board for all 207, including neutral sites 2024_06_JAX_CHI, 2024_07_NE_JAX, 2024_10_NYG_CAR, 2024_19_MIN_LA, 2024_22_KC_PHI. |
| T-11 Rounding sums | Every displayed probability group sums to exactly 100.0% on all 207; Hamilton tie-break deterministic (repeat run identical). |
| T-12 Single source | Static and fixture checks for R-A2/R-A3/R-D2: no Gaussian-draw market source, no stored-ML source, no mixed fallback. |
| T-13 Surface parity | Card vs Edge Board formatted strings identical for all 207 (R-D4). |
| T-14 Fresh 29 | Dedicated highlight report for the 29 fresh games: all contract fields, rendered card and Edge Board strings; market comparison kept as the distinct cohort (market remains ahead on spread Brier 0.248212 vs model 0.275850 and moneyline 0.207822 vs 0.234608; totals 0.251085 vs 0.245998). The remediation does not change model probabilities relative to the market. |
| T-15 Coming Soon | Existing closure tests unchanged and passing; `/api/nfl/fair-lines` still 503 when closed and 401 when unauthorized; public NFL flags still false. |
| T-16 Regression | Existing web and model-service test suites pass on the branch, or any pre-existing failure is shown to pre-exist at `f5e3bb58`. |

**Rendered evidence:** screenshots or rendered HTML/text of the NFL card and Edge Board on the branch (internal/local render only) for the 29 fresh games plus 2024_17_IND_NYG, 2024_19_LAC_HOU, at least one integer-line push game and at least one quarter-point consensus game.

**Discrepancy closure map:** DISC-02 → R-A1/R-A2; DISC-03 → R-C5/R-C6; DISC-04 → R-C1/R-C2; DISC-05 → R-B1; DISC-06 → R-C4; DISC-07 → R-A3/R-C3; DISC-08 → R-B4 (valid case) + R-C3; DISC-09 → R-E4; DISC-10 → R-E1/R-E2; DISC-11 → R-E2/R-B3; DISC-12/DISC-13 → market-check records (consensus label R-E3); DISC-01 → resolved for web by `DEPLOYED_SHA_AUDIT_20261225.md` (backend unknown); DISC-14 → Coming Soon stays ON, live verification needs a separate Root ruling.

## 7. Return package for the separate verification ruling

1. Branch name and branch head SHA, plus the base SHA (`f5e3bb58`) and confirmation of zero merges/deploys.
2. API contract as implemented (schema + example payloads).
3. Fixture-backed test files, logs and pass counts for T-01…T-16.
4. Rendered evidence for card and Edge Board.
5. SHA-256 manifest of all branch artifacts.

Target #4 OPEN · Board 0/8 · CERT 0 · NFL NO-GO · Coming Soon ON.

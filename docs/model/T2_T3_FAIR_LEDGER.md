# T2 / T3 fair field separation and adjustment ledger

Stacked on the T2/T3 evidence branch. Synthetic plumbing only.

## T2 — raw model fair vs KEI-adjusted fair

Keep the pair as separate fields end to end. Missing sides stay **null**.
Never copy model into KEI or KEI into model.

| Namespace                                                                                     | Meaning                                                                           |
| --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `model_fair_*` / `model_*`                                                                    | Research / pre-blend Monte Carlo fair                                             |
| `kei_fair_*` / `handicap_*`                                                                   | KEI-adjusted product line                                                         |
| `spread_home`, `total_mean`, `fair_home_ml`, `fair_away_ml`, `home_win_prob`, `away_win_prob` | **Deprecated aliases of `kei_fair_*`** — kept for wire compatibility, not deleted |

SQL: `infra/db/057_nfl_model_kei_fair_columns.sql` (and the Prisma file-only mirror) adds the explicit columns. **Not applied.**

## T3 — append-only adjustment ledger

Entry shape: `timestamp`, `source`, `reason`, `magnitude`, `before`, `after`.

Invariant: `sum(magnitude) == adjusted - raw`.

Emitted by:

- framework `factor_contributions` (running from raw 0)
- rest/weather `FactorLog`
- Week-1 KEI `FactorEntry`
- injury KEI reprice (`diagnostics.injury_kei_reprice.ledger`, append, do not overwrite)

Display `keiReprice` passes timestamp / source / magnitude / before / after through.

## Remaining GAP

NFL manual fair-override ledger: no path. Still xfail. Do not invent a desk override.

## Customer-visible behavior (Fair Lines / tags)

- Model spread / total / ML show **—** when the research side was never stamped. Previously those cells identity-filled from KEI.
- Decision-engine tags use KEI only. If KEI is missing they are unavailable (no fallback onto model).
- Deprecated top-level `spread_home` / `fair_home_ml` still serialize the KEI line.

Public NFL flags and PLAY/Kelly stay false. Board stays 0/8. Not a CLEAR.

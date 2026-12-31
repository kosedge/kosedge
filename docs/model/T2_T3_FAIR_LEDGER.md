# T2 / T3 fair field separation and adjustment ledger

Stacked on the T2/T3 evidence branch. Synthetic plumbing only.

## T2 — raw model fair vs KEI-adjusted fair

Keep the pair as separate fields end to end. Missing sides stay **null**.
Never copy model into KEI or KEI into model.

A research write recovers the model from **before** supervised overlay and
totals calibration (pre-blend when blend recorded). Post-overlay values are
never stamped as the model. A stale existing stamp does not survive a re-sim.

| Namespace                                                                                     | Meaning                                                                           |
| --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `model_fair_*` / `model_*`                                                                    | Research / pre-blend / pre-overlay Monte Carlo fair                               |
| `kei_fair_*` / `handicap_*`                                                                   | KEI-adjusted product line                                                         |
| `spread_home`, `total_mean`, `fair_home_ml`, `fair_away_ml`, `home_win_prob`, `away_win_prob` | **Deprecated aliases of `kei_fair_*`** — kept for wire compatibility, not deleted |

SQL: `infra/db/057_nfl_model_kei_fair_columns.sql` (and the Prisma file-only mirror) adds the explicit columns **and** an append-only `nfl_fair_adjustment_ledger` table with a trigger that rejects UPDATE/DELETE. **Not applied.**

## T3 — append-only adjustment ledger

Entry shape: `timestamp`, `source`, `reason`, `magnitude`, `before`, `after`.
Optional `market`: `spread` (home-perspective points) · `total` (points) · `ml` (home win prob).

Invariant (enforced at emit; fail closed — omit a lying chain):
`sum(magnitude) == KEI − raw` within stored precision (0.01 lines / 1e-4 prob).

Each market's model→KEI chain starts at the **raw model** (not the initial KEI)
and ends at published KEI:

- market blend
- supervised overlay
- totals calibration
- injury reprice (append, including injury **total**)
- Week-1 / rest-weather applied factors (library path)

Framework `factor_contributions` are a **model-construction** decomposition
from 0, with margin converted to spread (`magnitude = −margin`). They are not
a second start-at-KEI chain.

Timestamps come from a captured snapshot as_of the run consumed (odds
`captured_at`, injury / pack as_of, weather `provider_as_of`) fed into
`NflGameInputs.as_of` via `nfl_ledger_as_of_from_run_inputs`. Each pending
slate item carries its own `ledger_as_of`; the storage loop stamps from that
item (never a leftover loop-level variable). Kickoff / `start_time` / `now()`
are **not** ledger timestamps. Weather `provider_as_of` is the provider's
issue or generation time (NWS `updateTime` / `generatedAt`; Open-Meteo only
when the payload exposes one). Forecast `valid_at` (hourly slot nearest
kickoff) is **not** a ledger timestamp. Weather HTTP `fetched_at` and TTL
cache `as_of` are not ledger timestamps. Never wall clock. Never a fixed
constant.
`snapshot_id` is not a timestamp. Never backdate backfills. A missing captured
time flags that row `ledger_status=provenance_missing` (unavailable family)
and fail-closes per row. `_resolve_nfl_projection_created_at` is CLV
`created_at` only — it must not feed ledger `as_of`.

When the model is missing, `ledger_status=model_unavailable` — the chain is
not started from KEI / `old_spread`.

`fair_ledger_ok` is consumed per row (tasks write + fair-lines route). A
missing ledger reports `unavailable` / `unknown`, never `ok`. Injury reprice
does not promote missing or `unavailable` to `ok`. A broken
invariant flags `ledger_status=ledger_invariant_failed`, **keeps** the failing
chain in the stored audit (`by_market` is not cleared), and suppresses ledger
fields only at customer-facing serialization. Does **not** abort the slate.
`fair_ledger` / `fair_ledger_ok` / `ledger_status` are internal until a web
consumer exists.

When the model is missing **and** a market line exists: `publish_tag_*=PASS`
and `action_label_spread` / `action_label_total` (and the nested decision
action) are also PASS (`model_side_unconfirmed`). The web keeps a server PASS
and never rebuilds a stronger EdgeBoard badge from the action label.

Week-1 `ledger_round` residual is capped at `|r| ≤ 0.01`; larger fails the
invariant. Missing `before`/`after` is a failure (never skipped).

`considered_not_applied` factors do **not** receive ledger fields.

Display `keiReprice` passes timestamp / source / magnitude / before / after through.

## Out of fair-line ledger scope

- **AvailabilityAdjustment** (season engine injury paths): strength-model
  ledger (`offense_delta`, share reallocation). Mixed units. Not home-spread /
  total / win-prob.
- **NFL manual fair-override**: no path. Still xfail. Do not invent a desk override.

## Remaining GAP

NFL **manual** fair-override ledger: no path.

## Customer-visible behavior (Fair Lines / tags)

- Fair Lines **Model** spread / total / ML show **—** when the research side was never stamped. Previously those cells identity-filled from KEI.
- Decision-engine tags use **KEI only** for edge. Side-disagreement vs market uses the **true model**. When the model spread (or total) is missing and a market line exists: `publish_tag_*=PASS`, `action_label_spread`/`action_label_total` and the nested decision action are PASS, `stake_eligible=False`, reason `model_side_unconfirmed`. Alignment does **not** restore PLAY or LEAN. The EdgeBoard badge keeps that server PASS.
- Line-curve NFL adapter is **closed** when model spread/total are missing (no fallback onto `spreadHome` / handicap / `totalMean`).
- Deprecated top-level `spread_home` / `fair_home_ml` still serialize the KEI line.

Public NFL flags and PLAY/Kelly stay false. Board stays 0/8. Not a CLEAR.

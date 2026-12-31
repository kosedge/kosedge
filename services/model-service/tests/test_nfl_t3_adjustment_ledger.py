"""T3 evidence — every handicap adjustment must be timestamped and attributed.

Synthetic fixtures only. Does not read data/, call Railway, or flip flags.

Where production has no T3 ledger, tests are xfail with the missing spec.
A synthetic in-test ledger proves the contract the production paths must meet.
"""

from __future__ import annotations

import inspect
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Mapping, Sequence

import pytest

from src.services.nfl_handicapping_framework import compute_nfl_projection_decomposition
from src.services.nfl_injury_kei_cadence import KeiDelta, apply_kei_reprice_to_projection
from src.services.nfl_kei_week1_reprice import apply_week1_kei_reprice
from src.services.nfl_model_handicap import annotate_projection_model_handicap
from src.services.nfl_rest_weather_game_card import apply_rest_weather_game_card
from src.services.nfl_season_engine.injury_paths import AvailabilityAdjustment

T3_REQUIRED = ("timestamp", "source", "reason", "magnitude", "before", "after")
T3_SOURCES = ("injury", "weather", "rest", "travel", "hfa", "manual")


def _assert_t3_entry(entry: Mapping[str, Any]) -> None:
    missing = [k for k in T3_REQUIRED if entry.get(k) in (None, "")]
    assert not missing, f"T3 ledger entry missing {missing}: {dict(entry)}"
    datetime.fromisoformat(str(entry["timestamp"]).replace("Z", "+00:00"))
    assert str(entry["source"]).strip()
    assert str(entry["reason"]).strip()
    mag = float(entry["magnitude"])
    before = float(entry["before"])
    after = float(entry["after"])
    assert after == pytest.approx(before + mag, abs=1e-9)


def _assert_t3_ledger(
    entries: Sequence[Mapping[str, Any]], *, raw: float, adjusted: float
) -> None:
    assert entries, "T3 ledger must contain at least one attributed adjustment"
    for entry in entries:
        _assert_t3_entry(entry)
    attributed = sum(float(e["magnitude"]) for e in entries)
    assert attributed == pytest.approx(adjusted - raw, abs=1e-2)


class SyntheticFairLedger:
    """Spec ledger — what production adjustment paths must emit."""

    def __init__(self, raw: float) -> None:
        self.raw = float(raw)
        self.current = float(raw)
        self.entries: list[dict[str, Any]] = []

    def apply(
        self,
        *,
        source: str,
        reason: str,
        magnitude: float,
        at: datetime,
    ) -> None:
        if source not in T3_SOURCES:
            raise ValueError(f"unknown source {source}")
        before = self.current
        after = before + float(magnitude)
        self.entries.append(
            {
                "timestamp": at.isoformat().replace("+00:00", "Z"),
                "source": source,
                "reason": reason,
                "magnitude": float(magnitude),
                "before": before,
                "after": after,
            }
        )
        self.current = after

    @property
    def adjusted(self) -> float:
        return self.current


def test_t3_synthetic_ledger_attributed_deltas_sum_to_adjusted_minus_raw() -> None:
    t0 = datetime(2024, 12, 31, 16, 0, tzinfo=timezone.utc)
    ledger = SyntheticFairLedger(raw=-3.0)
    ledger.apply(
        source="hfa",
        reason="synthetic home-field prior",
        magnitude=-1.05,
        at=t0,
    )
    ledger.apply(
        source="injury",
        reason="synthetic home QB OUT",
        magnitude=1.50,
        at=t0 + timedelta(hours=1),
    )
    ledger.apply(
        source="weather",
        reason="synthetic outdoor wind 22 mph",
        magnitude=0.40,
        at=t0 + timedelta(hours=2),
    )
    ledger.apply(
        source="rest",
        reason="synthetic short week for home",
        magnitude=0.75,
        at=t0 + timedelta(hours=3),
    )
    ledger.apply(
        source="travel",
        reason="synthetic 3-hour timezone shift",
        magnitude=1.00,
        at=t0 + timedelta(hours=4),
    )
    ledger.apply(
        source="manual",
        reason="synthetic desk override",
        magnitude=-0.50,
        at=t0 + timedelta(hours=5),
    )
    _assert_t3_ledger(ledger.entries, raw=ledger.raw, adjusted=ledger.adjusted)
    assert ledger.adjusted == pytest.approx(-3.0 - 1.05 + 1.50 + 0.40 + 0.75 + 1.00 - 0.50)
    assert {e["source"] for e in ledger.entries} == set(T3_SOURCES)


def _framework_decomp_synthetic() -> dict:
    return compute_nfl_projection_decomposition(
        as_of="2024-12-31T16:00:00Z",
        offense_index_home=1.08,
        offense_index_away=1.01,
        defense_index_home=0.95,
        defense_index_away=1.03,
        rest_days_home=8.0,
        rest_days_away=4.0,
        matchup_adjustments={
            "spread_signal": 0.0,
            "total_signal": 0.0,
            "components": {},
        },
        totals_adjustments={"stdev_points": 0.0, "components": {}},
        injury_nowcast_impact_home=0.20,
        injury_nowcast_impact_away=0.05,
        injury_nowcast_freshness_home_hours=12.0,
        injury_nowcast_freshness_away_hours=12.0,
        injury_nowcast_confidence_home=0.8,
        injury_nowcast_confidence_away=0.8,
        injury_nowcast_offense_multiplier_home=0.96,
        injury_nowcast_offense_multiplier_away=1.0,
        injury_nowcast_defense_multiplier_home=1.0,
        injury_nowcast_defense_multiplier_away=1.0,
        weather_available=True,
        weather_wind_mph=22.0,
        weather_precip_mm=3.0,
        weather_temp_f=18.0,
        travel_available=True,
        travel_miles_home=0.0,
        travel_miles_away=2400.0,
        travel_timezone_delta_home=0.0,
        travel_timezone_delta_away=3.0,
    )


def _ledger_from_framework(decomp: Mapping[str, Any]) -> list[dict[str, Any]]:
    """Map factor_contributions onto the T3 ledger shape (spread orientation)."""
    contribs = decomp.get("factor_contributions") or {}
    entries = []
    for name, block in contribs.items():
        if not isinstance(block, dict):
            continue
        if block.get("applied") is False:
            continue
        entries.append(
            {
                "timestamp": block.get("timestamp") or block.get("as_of"),
                "source": block.get("source") or name,
                "reason": block.get("reason") or block.get("notes") or "",
                "magnitude": block.get("magnitude"),
                "before": block.get("before"),
                "after": block.get("after"),
            }
        )
    return entries


def test_t3_framework_contributions_are_a_ledger() -> None:
    decomp = _framework_decomp_synthetic()
    raw = 0.0
    adjusted = -float(decomp["predicted_margin"])
    _assert_t3_ledger(_ledger_from_framework(decomp), raw=raw, adjusted=adjusted)


def test_t3_week1_factor_entry_is_a_ledger() -> None:
    from src.services.nfl_kei_week1_reprice import SCOPE_SEASON, SCOPE_WEEK, Week1Pack

    incoming = {"spread_home": -3.0, "total_mean": 44.0, "home_win_prob": 0.58}
    new_h, log = apply_week1_kei_reprice(
        handicap=incoming,
        home_abbr="PHI",
        away_abbr="WAS",
        week=SCOPE_WEEK,
        season=SCOPE_SEASON,
        season_type="REG",
        pack=Week1Pack(loaded=True, as_of="2024-09-05T16:00:00Z"),
        game_card={
            "days_rest_home": 10,
            "days_rest_away": 4,
            "short_week": True,
            "timezone_shift": 3,
            "roof": "dome",
        },
    )
    applied = [
        e
        for e in (log.get("applied_factors") or [])
        if e.get("applied") and e.get("before") is not None
    ]
    assert applied, log
    _assert_t3_ledger(
        [
            {
                "timestamp": e.get("timestamp"),
                "source": e.get("source") or e.get("factor"),
                "reason": e.get("reason"),
                "magnitude": e.get("magnitude") if e.get("magnitude") is not None else e.get("spread_pts"),
                "before": e.get("before"),
                "after": e.get("after"),
            }
            for e in applied
        ],
        raw=float(incoming["spread_home"]),
        adjusted=float(new_h["spread_home"]),
    )
    assert log.get("fair_ledger_ok") is True
    for skipped in log.get("considered_not_applied") or []:
        for key in ("timestamp", "before", "after", "magnitude"):
            assert skipped.get(key) in (None, "")


def test_t3_rest_weather_factor_log_is_a_ledger() -> None:
    result = apply_rest_weather_game_card(
        {
            "days_rest_home": 10,
            "days_rest_away": 4,
            "short_week": True,
            "timezone_shift": 3,
            "roof": "outdoor",
            "wind_mph": 22.0,
            "precip": 3.0,
            "temp_f": 15.0,
        },
        as_of="2024-12-31T16:00:00Z",
    )
    raw = -3.0
    adjusted = raw + float(result.spread_delta)
    mapped = []
    running = raw
    for factor in result.applied:
        blob = factor.as_dict()
        mapped.append(
            {
                "timestamp": blob.get("timestamp"),
                "source": blob.get("source") or blob.get("factor"),
                "reason": blob.get("reason"),
                "magnitude": blob.get("spread_pts"),
                "before": blob.get("before", running),
                "after": blob.get("after"),
            }
        )
        running = running + float(blob.get("spread_pts") or 0.0)
    _assert_t3_ledger(mapped, raw=raw, adjusted=adjusted)
    for skipped in result.considered_not_applied:
        blob = skipped.as_dict()
        for key in ("timestamp", "before", "after", "magnitude"):
            assert key not in blob or blob.get(key) in (None, "")


def _synthetic_projection() -> dict:
    markets = {
        "home_win_prob": 0.60,
        "away_win_prob": 0.40,
        "total_mean": 44.0,
        "spread_home": -6.5,
        "fair_home_ml": -160,
        "fair_away_ml": 140,
    }
    projection = {"markets": dict(markets), "game_id": "synth-KC-BUF"}
    annotate_projection_model_handicap(projection, line_role="model")
    return projection


def test_t3_injury_reprice_appends_ledger() -> None:
    projection = _synthetic_projection()
    raw = float(projection["markets"]["spread_home"])

    apply_kei_reprice_to_projection(
        projection,
        home_team="KC",
        away_team="BUF",
        team_deltas={
            "KC": KeiDelta(team="KC", spread_pts=1.5, reasons=["synthetic QB OUT"]),
        },
        as_of="2024-12-31T16:00:00Z",
    )
    apply_kei_reprice_to_projection(
        projection,
        home_team="KC",
        away_team="BUF",
        team_deltas={
            "BUF": KeiDelta(team="BUF", spread_pts=0.5, reasons=["synthetic WR1 OUT"]),
        },
        as_of="2024-12-31T17:00:00Z",
    )
    diag = (projection.get("diagnostics") or {}).get("injury_kei_reprice") or {}
    # A T3 ledger would keep both adjustments. Production keeps only the last write.
    entries = diag.get("ledger") or diag.get("adjustments") or []
    if not entries:
        entries = [
            {
                "timestamp": diag.get("timestamp"),
                "source": "injury",
                "reason": ",".join(diag.get("home_reasons") or [])
                + ","
                + ",".join(diag.get("away_reasons") or []),
                "magnitude": diag.get("net_spread_pts"),
                "before": diag.get("prior_kei_spread_home"),
                "after": projection["markets"]["spread_home"],
            }
        ]
    _assert_t3_ledger(
        entries,
        raw=raw,
        adjusted=float(projection["markets"]["spread_home"]),
    )
    # Two attributed injury deltas must remain, not a single overwritten net.
    assert len(entries) >= 2


def test_t3_season_engine_availability_adjustment_is_out_of_fair_ledger() -> None:
    """MVL: AvailabilityAdjustment is a strength-model ledger, not fair-line."""
    params = inspect.signature(AvailabilityAdjustment.__init__).parameters
    for key in T3_REQUIRED:
        assert key not in params
    adj = AvailabilityAdjustment(
        player_key="synth-qb",
        player_name="Synthetic QB",
        team="KC",
        week=1,
        status="out",
        availability=0.0,
        offense_delta=-0.12,
        freed_target_share=0.08,
        freed_rush_share=0.0,
        realloc_notes="synthetic QB OUT",
    )
    assert adj.offense_delta == -0.12
    assert not hasattr(adj, "before")
    assert not hasattr(adj, "magnitude")


@pytest.mark.xfail(
    strict=True,
    raises=AssertionError,
    reason=(
        "GAP: no NFL fair-line manual-override ledger. MLB has "
        "/mlb/... reason=manual-override; NFL identity manual-reconciliations "
        "do not stamp handicap fair before/after."
    ),
)
def test_t3_gap_nfl_manual_override_fair_ledger_missing() -> None:
    import src.services.nfl_model_handicap as handicap_mod

    builder = getattr(handicap_mod, "apply_manual_fair_override", None)
    assert callable(builder), "NFL manual fair-override ledger function missing"
    result = builder(
        raw_spread=-3.0,
        magnitude=-0.5,
        reason="synthetic desk override",
        timestamp="2024-12-31T18:00:00Z",
        source="manual",
    )
    _assert_t3_ledger(
        result["ledger"],
        raw=-3.0,
        adjusted=float(result["adjusted_spread"]),
    )


def test_t3_hfa_contribution_is_a_ledger_row() -> None:
    decomp = _framework_decomp_synthetic()
    hfa = decomp["factor_contributions"]["home_field_advantage"]
    assert hfa["margin_points"] != 0
    _assert_t3_entry(
        {
            "timestamp": hfa.get("timestamp"),
            "source": hfa.get("source") or "home_field_advantage",
            "reason": hfa.get("notes") or hfa.get("reason"),
            "magnitude": hfa.get("magnitude"),
            "before": hfa.get("before"),
            "after": hfa.get("after"),
        }
    )
    assert hfa["magnitude"] == pytest.approx(-float(hfa["margin_points"]))


def test_t3_model_to_kei_chain_blend_overlay_cal_injury() -> None:
    """One chained ledger: raw model → blend → overlay → cal → injury = KEI."""
    projection = {
        "markets": {
            **{
                "home_win_prob": 0.55,
                "away_win_prob": 0.45,
                "total_mean": 46.0,
                "spread_home": -2.0,
                "fair_home_ml": -120,
                "fair_away_ml": 100,
            },
            "supervised_overlay": {
                "applied": True,
                "base_spread_home": -3.0,
                "base_total_mean": 44.5,
                "base_home_prob": 0.60,
                "spread_weight": 0.5,
                "total_weight": 0.4,
                "supervised_spread_home": -1.0,
                "supervised_total_mean": 48.0,
            },
        },
        "diagnostics": {
            "market_blend": {
                "spread_applied": True,
                "total_applied": True,
                "pre_blend_margin_mean": 6.0,
                "pre_blend_total_mean": 42.0,
                "post_blend_margin_mean": 3.0,
                "post_blend_total_mean": 44.5,
            },
            "research_pre_overlay_markets": {
                "spread_home": -3.0,
                "total_mean": 44.5,
                "home_win_prob": 0.60,
            },
            "research_post_overlay_markets": {
                "spread_home": -2.0,
                "total_mean": 45.9,
                "home_win_prob": 0.55,
            },
            "totals_calibration": {
                "applied": True,
                "base_total": 45.9,
                "calibrated_total": 46.0,
                "delta": 0.1,
                "final_applied": {
                    "applied": True,
                    "calibrated_total": 46.0,
                    "pre_calibration_total": 45.9,
                },
            },
        },
        "game_id": "synth-chain",
    }
    annotate_projection_model_handicap(
        projection, line_role="model", as_of="2024-12-31T16:00:00Z"
    )
    assert projection["model_markets"]["spread_home"] == pytest.approx(-6.0)
    assert projection["model_markets"]["total_mean"] == pytest.approx(42.0)
    ledger = (projection.get("diagnostics") or {}).get("fair_ledger") or {}
    assert ledger.get("fair_ledger_ok") is True
    spread_chain = (ledger.get("by_market") or {}).get("spread") or []
    total_chain = (ledger.get("by_market") or {}).get("total") or []
    _assert_t3_ledger(
        spread_chain,
        raw=float(projection["model_markets"]["spread_home"]),
        adjusted=float(projection["handicap_markets"]["spread_home"]),
    )
    _assert_t3_ledger(
        total_chain,
        raw=float(projection["model_markets"]["total_mean"]),
        adjusted=float(projection["handicap_markets"]["total_mean"]),
    )
    sources_spread = {e["source"] for e in spread_chain}
    sources_total = {e["source"] for e in total_chain}
    assert "market_blend" in sources_spread
    assert "supervised_overlay" in sources_spread
    assert "market_blend" in sources_total
    assert "totals_calibration" in sources_total

    apply_kei_reprice_to_projection(
        projection,
        home_team="KC",
        away_team="BUF",
        team_deltas={
            "KC": KeiDelta(
                team="KC",
                spread_pts=1.0,
                total_pts=0.5,
                reasons=["synthetic injury total"],
            ),
        },
        as_of="2024-12-31T18:00:00Z",
    )
    fair = (projection.get("diagnostics") or {}).get("fair_ledger") or {}
    spread_chain = (fair.get("by_market") or {}).get("spread") or []
    total_chain = (fair.get("by_market") or {}).get("total") or []
    _assert_t3_ledger(
        spread_chain,
        raw=float(projection["model_markets"]["spread_home"]),
        adjusted=float(projection["markets"]["spread_home"]),
    )
    _assert_t3_ledger(
        total_chain,
        raw=float(projection["model_markets"]["total_mean"]),
        adjusted=float(projection["markets"]["total_mean"]),
    )
    assert any(e.get("source") == "injury" for e in spread_chain)
    assert any(e.get("source") == "injury" for e in total_chain)
    assert total_chain[-1]["after"] == pytest.approx(
        float(projection["markets"]["total_mean"])
    )


def test_t3_injury_missing_model_marks_chain_unavailable() -> None:
    projection = {
        "markets": {
            "home_win_prob": 0.58,
            "away_win_prob": 0.42,
            "total_mean": 44.0,
            "spread_home": -3.0,
            "fair_home_ml": -140,
            "fair_away_ml": 120,
        },
        "model_markets": {},
        "game_id": "synth-missing-model",
    }
    apply_kei_reprice_to_projection(
        projection,
        home_team="KC",
        away_team="BUF",
        team_deltas={
            "KC": KeiDelta(
                team="KC",
                spread_pts=1.0,
                total_pts=0.5,
                reasons=["synthetic injury no model"],
            ),
        },
        as_of="2024-12-31T16:00:00Z",
    )
    fair = projection.get("fair_ledger") or {}
    assert fair.get("ledger_status") == "model_unavailable"
    by_market = fair.get("by_market") or {}
    assert not by_market.get("spread")
    assert not by_market.get("total")


def test_t3_fail_closed_per_row_does_not_abort_slate() -> None:
    from src.services.nfl_adjustment_ledger import consume_fair_ledger_fail_closed

    good = {
        "fair_ledger": {
            "fair_ledger_ok": True,
            "ledger_status": "ok",
            "by_market": {"spread": []},
        }
    }
    bad = {
        "fair_ledger": {
            "fair_ledger_ok": False,
            "fair_ledger_error": "synthetic break",
            "by_market": {
                "spread": [
                    {
                        "timestamp": "2024-12-31T16:00:00Z",
                        "source": "injury",
                        "reason": "synthetic",
                        "magnitude": 9.0,
                        "before": 0.0,
                        "after": 9.0,
                    }
                ]
            },
        }
    }
    kei_good: dict = {"applied_factors": [], "fair_ledger_ok": True}
    kei_bad = {
        "fair_ledger_ok": False,
        "applied_factors": [
            {
                "factor": "injury",
                "applied": True,
                "timestamp": "2024-12-31T16:00:00Z",
                "before": -3.0,
                "after": -2.0,
                "magnitude": 1.0,
                "reason": "synthetic",
            }
        ],
    }
    results = []
    for row, kei in ((good, kei_good), (bad, kei_bad)):
        results.append(consume_fair_ledger_fail_closed(row, kei_reprice=kei))
    assert len(results) == 2
    assert results[0]["fair_ledger_ok"] is True
    assert results[1]["fair_ledger_ok"] is False
    assert results[1]["ledger_status"] == "ledger_invariant_failed"
    # N4: keep the failing chain in the stored audit; do not clear by_market.
    stored = (results[1].get("fair_ledger") or {}).get("by_market") or {}
    assert stored.get("spread"), stored
    assert "timestamp" in kei_bad["applied_factors"][0]
    assert kei_bad["applied_factors"][0]["factor"] == "injury"
    assert bad["fair_ledger"]["by_market"]["spread"]
    tasks_src = (
        Path(__file__).resolve().parents[1] / "src" / "tasks.py"
    ).read_text(encoding="utf-8")
    route_src = (
        Path(__file__).resolve().parents[1] / "src" / "routes" / "nfl.py"
    ).read_text(encoding="utf-8")
    assert "consume_fair_ledger_fail_closed" in tasks_src
    assert "consume_fair_ledger_fail_closed" in route_src


def test_t3_live_run_captured_timestamp_stamps_simulate() -> None:
    """Live run: tasks resolver + simulate with captured odds snapshot as_of."""
    from src.services.nfl_adjustment_ledger import nfl_ledger_as_of_from_run_inputs
    from src.services.nfl_simulator import NflGameInputs, simulate_nfl_game

    captured = "2024-12-31T15:00:00Z"
    as_of = nfl_ledger_as_of_from_run_inputs(
        market_lines={"captured_at": captured, "market_spread_home": -3.0},
        injury_nowcast={},
        matchup_pack={},
        weather_payload={"as_of": "2024-12-31T18:00:00Z"},  # TTL clock ignored
    )
    assert as_of == captured
    out = simulate_nfl_game(
        NflGameInputs(
            game_id="synth-live-provenance",
            home_team="KC",
            away_team="BUF",
            as_of=as_of,
            kickoff_utc="2024-12-31T21:00:00Z",
        ),
        simulations=300,
        seed=1,
    )
    assert out.get("ledger_status") != "provenance_missing"
    contribs = (out.get("decomposition") or {}).get("factor_contributions") or {}
    stamped = [
        b.get("timestamp")
        for b in contribs.values()
        if isinstance(b, dict) and b.get("applied") is not False and b.get("timestamp")
    ]
    assert stamped, contribs
    assert all(ts == captured for ts in stamped)


def test_t3_backfill_without_captured_timestamp_is_provenance_missing() -> None:
    """Backfill / completed-game path: no captured snapshot, do not backdate."""
    from src.services.nfl_adjustment_ledger import nfl_ledger_as_of_from_run_inputs
    from src.services.nfl_simulator import NflGameInputs, simulate_nfl_game

    as_of = nfl_ledger_as_of_from_run_inputs(
        market_lines={"market_spread_home": None, "market_total": None},
        injury_nowcast={},
        matchup_pack={},
        weather_payload={"as_of": "2024-12-31T18:00:00Z"},
    )
    assert as_of is None
    out = simulate_nfl_game(
        NflGameInputs(
            game_id="synth-backfill-provenance",
            home_team="KC",
            away_team="BUF",
            as_of=as_of,
            kickoff_utc="2024-12-31T16:00:00Z",
        ),
        simulations=300,
        seed=1,
    )
    assert out.get("ledger_status") == "provenance_missing"
    contribs = (out.get("decomposition") or {}).get("factor_contributions") or {}
    stamped = [
        b
        for b in contribs.values()
        if isinstance(b, dict) and b.get("applied") is not False and b.get("timestamp")
    ]
    assert not stamped, contribs


def test_t3_missing_timestamp_is_provenance_missing() -> None:
    """Missing captured as_of: kickoff on the inputs must not stamp the ledger."""
    from src.services.nfl_adjustment_ledger import nfl_ledger_as_of_from_run_inputs
    from src.services.nfl_simulator import NflGameInputs, simulate_nfl_game

    as_of = nfl_ledger_as_of_from_run_inputs()
    assert as_of is None
    out = simulate_nfl_game(
        NflGameInputs(
            game_id="synth-no-provenance",
            home_team="KC",
            away_team="BUF",
            kickoff_utc="2024-12-31T16:00:00Z",
        ),
        simulations=300,
        seed=1,
    )
    assert out.get("ledger_status") == "provenance_missing"
    contribs = (out.get("decomposition") or {}).get("factor_contributions") or {}
    stamped = [
        b
        for b in contribs.values()
        if isinstance(b, dict) and b.get("applied") is not False and b.get("timestamp")
    ]
    assert not stamped, contribs

    rw = apply_rest_weather_game_card(
        {
            "days_rest_home": 10,
            "days_rest_away": 4,
            "short_week": True,
            "timezone_shift": 3,
            "roof": "dome",
            "kickoff_utc": "2024-12-31T18:00:00Z",
            "start_time": "2024-12-31T18:00:00Z",
        }
    )
    assert rw.ledger_status == "provenance_missing"
    for factor in rw.applied:
        assert factor.timestamp in (None, "")


def test_t3_n3_unrecognized_and_missing_status_never_ok() -> None:
    from src.services.nfl_adjustment_ledger import consume_fair_ledger_fail_closed

    missing_status = consume_fair_ledger_fail_closed(
        {"fair_ledger": {"fair_ledger_ok": True, "by_market": {}}}
    )
    assert missing_status["ledger_status"] == "unknown"
    assert missing_status["fair_ledger_ok"] is False

    bogus = consume_fair_ledger_fail_closed(
        {
            "fair_ledger": {
                "fair_ledger_ok": True,
                "ledger_status": "bogus_ok",
                "by_market": {},
            }
        }
    )
    assert bogus["ledger_status"] == "unknown"
    assert bogus["fair_ledger_ok"] is False


def test_t3_n3_injury_missing_ledger_never_ok() -> None:
    """No fair_ledger blob: injury reprice must not promote missing → ok."""
    projection = {
        "markets": {
            "spread_home": -3.0,
            "total_mean": 44.0,
            "home_win_prob": 0.58,
            "away_win_prob": 0.42,
        },
        "model_markets": {
            "spread_home": -3.0,
            "total_mean": 44.0,
            "home_win_prob": 0.58,
            "away_win_prob": 0.42,
        },
        "game_id": "synth-n3-missing",
    }
    apply_kei_reprice_to_projection(
        projection,
        home_team="KC",
        away_team="BUF",
        team_deltas={
            "KC": KeiDelta(
                team="KC",
                spread_pts=1.0,
                total_pts=0.0,
                reasons=["synthetic missing ledger"],
            ),
        },
        as_of="2024-12-15T16:00:00Z",
    )
    fair = projection.get("fair_ledger") or {}
    assert fair.get("ledger_status") in ("unavailable", "unknown")
    assert fair.get("ledger_status") != "ok"
    assert fair.get("fair_ledger_ok") is not True


def test_t3_n3_injury_blob_missing_status_is_unknown() -> None:
    """Existing blob with no ledger_status: unknown, never ok."""
    projection = {
        "markets": {
            "spread_home": -3.0,
            "total_mean": 44.0,
            "home_win_prob": 0.58,
            "away_win_prob": 0.42,
        },
        "model_markets": {
            "spread_home": -3.0,
            "total_mean": 44.0,
            "home_win_prob": 0.58,
            "away_win_prob": 0.42,
        },
        "game_id": "synth-n3-no-status",
        "diagnostics": {
            "fair_ledger": {
                "fair_ledger_ok": True,
                "by_market": {},
            }
        },
    }
    apply_kei_reprice_to_projection(
        projection,
        home_team="KC",
        away_team="BUF",
        team_deltas={
            "KC": KeiDelta(
                team="KC",
                spread_pts=1.0,
                total_pts=0.0,
                reasons=["synthetic blob missing status"],
            ),
        },
        as_of="2024-12-15T16:00:00Z",
    )
    fair = projection.get("fair_ledger") or {}
    assert fair.get("ledger_status") == "unknown"
    assert fair.get("fair_ledger_ok") is False


def test_t3_n3_injury_unavailable_ledger_never_ok() -> None:
    """Existing unavailable blob: successful append must not coerce to ok."""
    projection = {
        "markets": {
            "spread_home": -3.0,
            "total_mean": 44.0,
            "home_win_prob": 0.58,
            "away_win_prob": 0.42,
        },
        "model_markets": {
            "spread_home": -3.0,
            "total_mean": 44.0,
            "home_win_prob": 0.58,
            "away_win_prob": 0.42,
        },
        "game_id": "synth-n3-unavailable",
        "diagnostics": {
            "fair_ledger": {
                "fair_ledger_ok": False,
                "ledger_status": "unavailable",
                "by_market": {},
            }
        },
    }
    apply_kei_reprice_to_projection(
        projection,
        home_team="KC",
        away_team="BUF",
        team_deltas={
            "KC": KeiDelta(
                team="KC",
                spread_pts=1.0,
                total_pts=0.0,
                reasons=["synthetic unavailable ledger"],
            ),
        },
        as_of="2024-12-15T16:00:00Z",
    )
    fair = projection.get("fair_ledger") or {}
    assert fair.get("ledger_status") == "unavailable"
    assert fair.get("ledger_status") != "ok"
    assert fair.get("fair_ledger_ok") is False


def test_t3_n3_injury_fresh_ledger_is_unavailable_not_ok() -> None:
    projection = {
        "markets": {
            "spread_home": -3.0,
            "total_mean": 44.0,
            "home_win_prob": 0.58,
            "away_win_prob": 0.42,
        },
        "model_markets": {},
        "game_id": "synth-fresh-ledger",
    }
    apply_kei_reprice_to_projection(
        projection,
        home_team="KC",
        away_team="BUF",
        team_deltas={
            "KC": KeiDelta(
                team="KC",
                spread_pts=1.0,
                total_pts=0.0,
                reasons=["synthetic injury fresh ledger"],
            ),
        },
        as_of="2024-12-31T16:00:00Z",
    )
    fair = projection.get("fair_ledger") or {}
    assert fair.get("ledger_status") != "ok"
    assert fair.get("ledger_status") in ("unavailable", "model_unavailable", "unknown")
    assert fair.get("fair_ledger_ok") is not True or fair.get("ledger_status") != "ok"


def test_t3_n4_missing_blob_records_failed_reprice_in_audit() -> None:
    from src.services.nfl_adjustment_ledger import consume_fair_ledger_fail_closed

    store: dict[str, Any] = {}
    kei = {
        "fair_ledger_ok": False,
        "applied_factors": [
            {
                "factor": "injury",
                "applied": True,
                "timestamp": "2024-12-31T16:00:00Z",
                "before": -3.0,
                "after": -2.0,
                "magnitude": 1.0,
                "reason": "synthetic",
            }
        ],
    }
    out = consume_fair_ledger_fail_closed(store, kei_reprice=kei)
    assert out["fair_ledger_ok"] is False
    assert out["ledger_status"] in ("unavailable", "ledger_invariant_failed")
    audit = store.get("audit") or {}
    assert isinstance(audit.get("kei_reprice"), dict)
    assert audit["kei_reprice"]["fair_ledger_ok"] is False
    assert (audit["kei_reprice"].get("applied_factors") or [{}])[0]["factor"] == "injury"


def test_t3_missing_ledger_is_unavailable_never_ok() -> None:
    from src.services.nfl_adjustment_ledger import consume_fair_ledger_fail_closed

    out = consume_fair_ledger_fail_closed({})
    assert out["ledger_status"] in ("unavailable", "unknown")
    assert out["ledger_status"] != "ok"
    assert out["fair_ledger_ok"] is False


def test_t3_customer_payload_omits_internal_ledger_fields() -> None:
    from src.services.nfl_adjustment_ledger import scrub_customer_ledger_fields

    row = {
        "spread_home": -3.0,
        "fair_ledger": {"by_market": {"spread": [{"timestamp": "2024-12-31T16:00:00Z"}]}},
        "fair_ledger_ok": True,
        "ledger_status": "ok",
    }
    scrub_customer_ledger_fields(row)
    assert "fair_ledger" not in row
    assert "fair_ledger_ok" not in row
    assert "ledger_status" not in row
    assert row["spread_home"] == -3.0

    route_src = (
        Path(__file__).resolve().parents[1] / "src" / "routes" / "nfl.py"
    ).read_text(encoding="utf-8")
    assert "scrub_customer_ledger_fields" in route_src
    assert '"fair_ledger": _ledger_wire' not in route_src
    assert '"fair_ledger_ok": _ledger_wire' not in route_src
    assert '"ledger_status": _ledger_wire' not in route_src


def test_t3_none_before_after_and_missing_timestamp_fail_invariant() -> None:
    from src.services.nfl_adjustment_ledger import (
        LedgerInvariantError,
        assert_chain_invariant,
    )

    with pytest.raises(LedgerInvariantError):
        assert_chain_invariant(
            [
                {
                    "timestamp": "2024-12-31T16:00:00Z",
                    "magnitude": 1.0,
                    "before": None,
                    "after": None,
                }
            ],
            raw=-3.0,
            adjusted=-2.0,
            market="spread",
        )
    with pytest.raises(LedgerInvariantError):
        assert_chain_invariant(
            [
                {
                    "timestamp": "nfl-inj-kei-not-a-timestamp",
                    "magnitude": 1.0,
                    "before": -3.0,
                    "after": -2.0,
                }
            ],
            raw=-3.0,
            adjusted=-2.0,
            market="spread",
        )


def test_t3_week1_ledger_round_residual_cap() -> None:
    src = (
        Path(__file__).resolve().parents[1]
        / "src"
        / "services"
        / "nfl_kei_week1_reprice.py"
    ).read_text(encoding="utf-8")
    assert "abs(residual) > LEDGER_TOL" in src
    from src.services.nfl_adjustment_ledger import LEDGER_TOL

    assert LEDGER_TOL == pytest.approx(0.01)


def test_t3_emit_time_invariant_raises_on_broken_chain() -> None:
    from src.services.nfl_adjustment_ledger import (
        LedgerInvariantError,
        assert_chain_invariant,
        ledger_entry,
    )

    broken = [
        ledger_entry(
            source="market_blend",
            reason="synthetic",
            magnitude=1.0,
            before=-6.0,
            after=-5.0,
            timestamp="2024-12-31T16:00:00Z",
            market="spread",
        )
    ]
    with pytest.raises(LedgerInvariantError):
        assert_chain_invariant(broken, raw=-6.0, adjusted=-2.0, market="spread")


def test_t3_tasks_per_game_as_of_does_not_leak_across_slate(monkeypatch: pytest.MonkeyPatch) -> None:
    """REAL run_nfl_market_simulations path: two games, two captured as_of values.

    Fails if the storage loop stamps the leftover loop-level ledger_as_of
    onto every row.
    """
    import json
    import os
    from datetime import date as date_cls

    os.environ.setdefault(
        "DATABASE_URL", "postgresql://test:test@localhost:5432/test"
    )
    from src import tasks
    from src.tasks import run_nfl_market_simulations

    game_a_as_of = "2024-12-15T15:00:00Z"
    game_b_as_of = "2024-12-15T18:00:00Z"
    captured = {
        "synth-2024-kc-buf": game_a_as_of,
        "synth-2024-phi-dal": game_b_as_of,
    }
    weather = {
        "available": True,
        "wind_mph": 8.0,
        "precip_mm": 0.0,
        "temp_f": 42.0,
        "source": "open-meteo",
    }
    travel = {
        "available": True,
        "travel_miles_home": 0.0,
        "travel_miles_away": 200.0,
        "timezone_delta_home": 0.0,
        "timezone_delta_away": 1.0,
    }
    context = {"environment": {"weather": weather, "travel": travel}}
    kickoff_a = datetime(2024, 12, 15, 18, 0, tzinfo=timezone.utc)
    kickoff_b = datetime(2024, 12, 15, 21, 0, tzinfo=timezone.utc)

    rows = [
        type("Row", (), {"_mapping": {
            "game_id": "synth-2024-kc-buf",
            "game_status": "scheduled",
            "game_date": date_cls(2024, 12, 15),
            "start_time": kickoff_a,
            "season_year": 2024,
            "home_team": "Kansas City Chiefs",
            "home_abbr": "KC",
            "away_team": "Buffalo Bills",
            "away_abbr": "BUF",
            "offense_index_home": 1.0,
            "offense_index_away": 1.0,
            "defense_index_home": 1.0,
            "defense_index_away": 1.0,
            "rest_days_home": 7.0,
            "rest_days_away": 7.0,
            "context": context,
        }})(),
        type("Row", (), {"_mapping": {
            "game_id": "synth-2024-phi-dal",
            "game_status": "scheduled",
            "game_date": date_cls(2024, 12, 15),
            "start_time": kickoff_b,
            "season_year": 2024,
            "home_team": "Philadelphia Eagles",
            "home_abbr": "PHI",
            "away_team": "Dallas Cowboys",
            "away_abbr": "DAL",
            "offense_index_home": 1.0,
            "offense_index_away": 1.0,
            "defense_index_home": 1.0,
            "defense_index_away": 1.0,
            "rest_days_home": 7.0,
            "rest_days_away": 7.0,
            "context": context,
        }})(),
    ]

    class _Result:
        def __init__(self, fetched=None):
            self._fetched = fetched or []

        def fetchall(self):
            return self._fetched

        def fetchone(self):
            return None

    class _Session:
        def __init__(self) -> None:
            self.inserts: list[dict[str, Any]] = []
            self.committed = False
            self.closed = False

        def execute(self, sql, params=None):
            query = str(sql)
            if "FROM games g" in query and "nfl_game_context" in query:
                return _Result(rows)
            if "INSERT INTO nfl_market_projections" in query:
                self.inserts.append(dict(params or {}))
                return _Result()
            return _Result()

        def commit(self) -> None:
            self.committed = True

        def rollback(self) -> None:
            return None

        def close(self) -> None:
            self.closed = True

    session = _Session()
    monkeypatch.setattr(tasks, "SessionLocal", lambda: session)
    monkeypatch.setattr(tasks, "_assert_tables_present", lambda *a, **k: None)
    monkeypatch.setattr(tasks, "_load_latest_supervised_fit", lambda *a, **k: None)
    monkeypatch.setattr(tasks, "_load_latest_tuning_config_overrides", lambda *a, **k: None)
    monkeypatch.setattr(tasks, "_fetch_live_nfl_market_lines_by_abbr", lambda: {})
    monkeypatch.setattr(tasks, "fetch_nfl_totals_calibration", lambda *a, **k: {})
    monkeypatch.setattr(tasks, "fetch_latest_matchup_feature_pack", lambda *a, **k: None)
    monkeypatch.setattr(tasks, "fetch_nfl_injury_nowcast", lambda *a, **k: {})
    monkeypatch.setattr(tasks, "_count_completed_reg_games_season", lambda *a, **k: 10)
    monkeypatch.setattr(tasks, "_load_team_strength_priors", lambda *a, **k: {})

    def _consensus(session_arg, *, game_id, **kwargs):
        return {
            "market_spread_home": -3.0,
            "market_total": 44.5,
            "captured_at": captured[str(game_id)],
        }

    monkeypatch.setattr(tasks, "_fetch_nfl_market_consensus_lines", _consensus)

    result = run_nfl_market_simulations(
        game_date="2024-12-15",
        simulations=80,
        prefer_packaged_epa=False,
        force_overlays_off=True,
        include_completed_games=True,
    )
    assert result.get("games_processed") == 2
    assert len(session.inserts) == 2
    by_game = {row["game_id"]: json.loads(row["projection"]) for row in session.inserts}
    assert by_game["synth-2024-kc-buf"]["fair_ledger"]["as_of"] == game_a_as_of
    assert by_game["synth-2024-phi-dal"]["fair_ledger"]["as_of"] == game_b_as_of
    assert by_game["synth-2024-kc-buf"]["fair_ledger"]["as_of"] != game_b_as_of
    assert by_game["synth-2024-phi-dal"]["fair_ledger"]["as_of"] != game_a_as_of

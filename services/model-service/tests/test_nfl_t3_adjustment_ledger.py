"""T3 evidence — every handicap adjustment must be timestamped and attributed.

Synthetic fixtures only. Does not read data/, call Railway, or flip flags.

Where production has no T3 ledger, tests are xfail with the missing spec.
A synthetic in-test ledger proves the contract the production paths must meet.
"""

from __future__ import annotations

import inspect
from datetime import datetime, timedelta, timezone
from typing import Any, Mapping, Sequence

import pytest

from src.services.nfl_handicapping_framework import compute_nfl_projection_decomposition
from src.services.nfl_injury_kei_cadence import KeiDelta, apply_kei_reprice_to_projection
from src.services.nfl_kei_week1_reprice import FactorEntry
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
    assert attributed == pytest.approx(adjusted - raw, abs=1e-9)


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
    t0 = datetime(2026, 12, 31, 16, 0, tzinfo=timezone.utc)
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
    """Map factor_contributions onto the T3 ledger shape (fields often absent)."""
    contribs = decomp.get("factor_contributions") or {}
    entries = []
    for name, block in contribs.items():
        if not isinstance(block, dict):
            continue
        entries.append(
            {
                "timestamp": block.get("timestamp") or block.get("as_of"),
                "source": name,
                "reason": block.get("notes") or "",
                "magnitude": block.get("margin_points"),
                "before": block.get("before"),
                "after": block.get("after"),
            }
        )
    return entries


@pytest.mark.xfail(
    strict=True,
    reason=(
        "GAP: nfl_handicapping_framework.factor_contributions has magnitude + notes "
        "but no timestamp, no before/after, and predicted_margin is already the "
        "sum — there is no raw fair sibling to reconstruct adjusted − raw."
    ),
)
def test_t3_gap_framework_contributions_are_not_a_ledger() -> None:
    decomp = _framework_decomp_synthetic()
    raw = 0.0  # production never stamps a pre-adjustment raw fair
    adjusted = float(decomp["predicted_margin"])
    _assert_t3_ledger(_ledger_from_framework(decomp), raw=raw, adjusted=adjusted)


@pytest.mark.xfail(
    strict=True,
    reason=(
        "GAP: FactorEntry (Week 1 KEI library log) records factor/reason/magnitude "
        "but no ISO timestamp and no before/after per factor. "
        "apply_week1_kei_reprice_for_published_fair is fail-closed identity."
    ),
)
def test_t3_gap_week1_factor_entry_is_not_a_ledger() -> None:
    entry = FactorEntry(
        factor="injury",
        applied=True,
        team="KC",
        direction="home_weaker",
        spread_pts=1.5,
        total_pts=0.0,
        confidence_delta=0.0,
        reason="synthetic QB OUT",
    ).as_dict()
    _assert_t3_entry(
        {
            "timestamp": entry.get("timestamp"),
            "source": entry.get("source") or entry.get("factor"),
            "reason": entry.get("reason"),
            "magnitude": entry.get("spread_pts"),
            "before": entry.get("before"),
            "after": entry.get("after"),
        }
    )


@pytest.mark.xfail(
    strict=True,
    reason=(
        "GAP: rest/weather FactorLog has factor/reason/source/magnitude but no "
        "timestamp and no before/after. Deltas are netted onto spread_delta / "
        "total_delta without a reconstructable raw fair."
    ),
)
def test_t3_gap_rest_weather_factor_log_is_not_a_ledger() -> None:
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
        }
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


@pytest.mark.xfail(
    strict=True,
    reason=(
        "GAP: injury KEI reprice records net prior_kei_spread_home and reasons, "
        "but diagnostics.injury_kei_reprice is overwritten on each call — not an "
        "append-only ledger — and has no ISO timestamp per attributed delta."
    ),
)
def test_t3_gap_injury_reprice_overwrites_instead_of_appending_ledger() -> None:
    projection = _synthetic_projection()
    raw = float(projection["markets"]["spread_home"])

    apply_kei_reprice_to_projection(
        projection,
        home_team="KC",
        away_team="BUF",
        team_deltas={
            "KC": KeiDelta(team="KC", spread_pts=1.5, reasons=["synthetic QB OUT"]),
        },
    )
    apply_kei_reprice_to_projection(
        projection,
        home_team="KC",
        away_team="BUF",
        team_deltas={
            "BUF": KeiDelta(team="BUF", spread_pts=0.5, reasons=["synthetic WR1 OUT"]),
        },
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


@pytest.mark.xfail(
    strict=True,
    reason=(
        "GAP: AvailabilityAdjustment (season-engine injury path) has player/status/"
        "offense_delta but no timestamp, no source enum, and no fair before/after."
    ),
)
def test_t3_gap_season_engine_availability_adjustment_is_not_a_ledger() -> None:
    fields = {
        name: None
        for name in inspect.signature(AvailabilityAdjustment.__init__).parameters
        if name != "self"
    }
    _assert_t3_entry(
        {
            "timestamp": fields.get("timestamp"),
            "source": fields.get("source") or "injury",
            "reason": fields.get("realloc_notes") or "synthetic",
            "magnitude": fields.get("offense_delta"),
            "before": fields.get("before"),
            "after": fields.get("after"),
        }
    )


@pytest.mark.xfail(
    strict=True,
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
        timestamp="2026-12-31T18:00:00Z",
        source="manual",
    )
    _assert_t3_ledger(
        result["ledger"],
        raw=-3.0,
        adjusted=float(result["adjusted_spread"]),
    )


def test_t3_hfa_is_baked_into_predicted_margin_without_timestamp() -> None:
    """Document HFA path: static contribution, no ledger row."""
    decomp = _framework_decomp_synthetic()
    hfa = decomp["factor_contributions"]["home_field_advantage"]
    assert hfa["margin_points"] != 0
    assert "timestamp" not in hfa
    assert "before" not in hfa
    assert "after" not in hfa

"""T2 — raw fair vs KEI-adjusted fair stay separate (null, never copy).

Synthetic fixtures only. Does not read data/, call Railway, or flip flags.
"""

from __future__ import annotations

import json
from pathlib import Path

from src.services.nfl_model_handicap import (
    annotate_projection_model_handicap,
    fair_lines_model_handicap_fields,
    resolve_model_and_handicap,
    snapshot_markets,
)

REPO_ROOT = Path(__file__).resolve().parents[3]
MS_SRC = REPO_ROOT / "services" / "model-service" / "src"


def _markets(
    *,
    spread: float = -3.5,
    total: float = 44.0,
    win: float = 0.58,
    home_ml: int = -140,
    away_ml: int = 120,
) -> dict:
    return {
        "home_win_prob": win,
        "away_win_prob": round(1.0 - win, 4),
        "total_mean": total,
        "spread_home": spread,
        "fair_home_ml": home_ml,
        "fair_away_ml": away_ml,
    }


def _diverged_projection() -> dict:
    """Synthetic model (pre-blend) vs handicap (post-blend) split."""
    return {
        "markets": _markets(spread=-2.0, total=46.5, win=0.55, home_ml=-120, away_ml=100),
        "diagnostics": {
            "market_blend": {
                "spread_applied": True,
                "total_applied": True,
                "pre_blend_margin_mean": 4.2,
                "pre_blend_total_mean": 43.1,
                "post_blend_margin_mean": 2.0,
                "post_blend_total_mean": 46.5,
            }
        },
    }


# ---------------------------------------------------------------------------
# Boundary 1 — model output
# ---------------------------------------------------------------------------


def test_t2_model_output_keeps_raw_and_adjusted_as_separate_fields() -> None:
    projection = _diverged_projection()
    annotate_projection_model_handicap(projection, line_role="model")

    raw_spread = projection["model_markets"]["spread_home"]
    adj_spread = projection["handicap_markets"]["spread_home"]
    raw_total = projection["model_markets"]["total_mean"]
    adj_total = projection["handicap_markets"]["total_mean"]

    assert raw_spread == -4.2
    assert adj_spread == -2.0
    assert raw_total == 43.1
    assert adj_total == 46.5
    assert raw_spread != adj_spread
    assert raw_total != adj_total
    assert projection["model_spread_home"] == raw_spread
    assert projection["handicap_spread_home"] == adj_spread
    # Handicap must not overwrite the model namespace.
    assert projection["model_markets"] is not projection["handicap_markets"]
    assert projection["markets"]["spread_home"] == adj_spread


def test_t2_handicap_reprice_freezes_raw_model() -> None:
    prior = snapshot_markets(_markets(spread=-7.0, total=40.0, home_ml=-180, away_ml=155))
    projection = {
        "markets": _markets(spread=-3.0, total=45.0, home_ml=-145, away_ml=125),
    }
    annotate_projection_model_handicap(
        projection,
        prior_model_markets=prior,
        line_role="handicap",
    )
    assert projection["model_markets"]["spread_home"] == -7.0
    assert projection["handicap_markets"]["spread_home"] == -3.0
    assert projection["model_fair_home_ml"] == -180
    assert projection["handicap_fair_home_ml"] == -145
    assert projection["model_fair_home_ml"] != projection["handicap_fair_home_ml"]


def test_t2_finding_markets_dict_is_post_blend_only() -> None:
    """FINDING: simulate_nfl_game writes one markets.spread_home (post-blend).

    Raw pre-blend lives in diagnostics.market_blend.pre_blend_* until
    annotate_projection_model_handicap recovers it. The markets dict itself
    does not keep a raw_fair sibling.
    """
    sim_src = (MS_SRC / "services" / "nfl_simulator.py").read_text(encoding="utf-8")
    assert 'pre_blend_margin_mean' in sim_src
    assert '"spread_home": round(spread_home, 2)' in sim_src
    assert "raw_fair" not in sim_src
    assert "adjusted_fair" not in sim_src


# ---------------------------------------------------------------------------
# Boundary 2 — API JSON
# ---------------------------------------------------------------------------


def test_t2_api_json_roundtrip_preserves_both_namespaces() -> None:
    projection = _diverged_projection()
    annotate_projection_model_handicap(projection, line_role="model")
    model, handicap = resolve_model_and_handicap(
        projection=projection,
        spread_home=projection["handicap_spread_home"],
        total_mean=projection["handicap_total_mean"],
        home_win_prob=projection["handicap_home_win_prob"],
        away_win_prob=projection["handicap_away_win_prob"],
        fair_home_ml=projection["handicap_fair_home_ml"],
        fair_away_ml=projection["handicap_fair_away_ml"],
    )
    fields = fair_lines_model_handicap_fields(model=model, handicap=handicap)
    payload = {
        "spread_home": fields["handicap_spread_home"],
        "total_mean": fields["handicap_total_mean"],
        "fair_home_ml": fields["handicap_fair_home_ml"],
        "fair_away_ml": fields["handicap_fair_away_ml"],
        **fields,
    }
    wire = json.loads(json.dumps(payload))

    assert wire["model_spread_home"] == -4.2
    assert wire["handicap_spread_home"] == -2.0
    assert wire["spread_home"] == -2.0
    assert wire["model_total_mean"] == 43.1
    assert wire["handicap_total_mean"] == 46.5
    assert wire["model_equals_kei"] is False
    assert wire["model_spread_home"] != wire["handicap_spread_home"]


def test_t2_finding_top_level_fair_columns_are_handicap_aliases() -> None:
    """FINDING: published JSON top-level spread_home / fair_home_ml are KEI aliases."""
    route = (MS_SRC / "routes" / "nfl.py").read_text(encoding="utf-8")
    helper = (MS_SRC / "services" / "nfl_model_handicap.py").read_text(encoding="utf-8")
    assert "fair_lines_deprecated_kei_aliases(" in route
    assert '"spread_home": round(spread_home, 2)' in helper
    assert '"handicap_spread_home": round(spread_home, 2)' in route
    assert "fair_home_ml=_to_int(mapped.get(\"fair_home_ml\"))" in route
    assert "handicap_fair_home_ml" in route
    assert "model_fair_home_ml" in route


def test_t2_finding_sql_insert_stores_one_fair_column_set() -> None:
    """FINDING: nfl_market_projections denormalized columns are handicap-only.

    model_* lives only inside the projection JSONB, not as sibling SQL columns.
    """
    tasks = (MS_SRC / "tasks.py").read_text(encoding="utf-8")
    assert "fair_home_ml, fair_away_ml, projection" in tasks
    assert "model_fair_home_ml" not in tasks.split("INSERT INTO nfl_market_projections")[1][
        :800
    ]


def test_t2_model_ml_stays_null_when_blend_has_no_preblend_ml() -> None:
    """Missing model ML/win stays unavailable — never copied from KEI."""
    projection = _diverged_projection()
    annotate_projection_model_handicap(projection, line_role="model")
    fields = fair_lines_model_handicap_fields(
        model=projection["model_markets"],
        handicap=projection["handicap_markets"],
    )
    assert fields["model_spread_home"] != fields["handicap_spread_home"]
    assert fields["model_fair_home_ml"] is None
    assert fields["model_home_win_prob"] is None
    assert fields["handicap_fair_home_ml"] == -120
    assert fields["kei_fair_home_ml"] == -120
    assert fields["model_fair_spread_home"] == -4.2
    assert fields["kei_fair_spread_home"] == -2.0


def test_t2_null_not_copy_when_model_side_missing() -> None:
    model, handicap = resolve_model_and_handicap(
        projection=None,
        spread_home=-3.0,
        total_mean=44.0,
        home_win_prob=0.55,
        away_win_prob=0.45,
        fair_home_ml=-130,
        fair_away_ml=110,
    )
    assert handicap["spread_home"] == -3.0
    for key in (
        "spread_home",
        "total_mean",
        "home_win_prob",
        "away_win_prob",
        "fair_home_ml",
        "fair_away_ml",
    ):
        assert key not in model or model.get(key) is None
    fields = fair_lines_model_handicap_fields(model=model, handicap=handicap)
    assert fields["model_spread_home"] is None
    assert fields["model_fair_spread_home"] is None
    assert fields["kei_fair_spread_home"] == -3.0
    assert fields["model_equals_kei"] is False


def test_t2_handicap_role_without_prior_model_does_not_copy_kei() -> None:
    projection = {
        "markets": _markets(spread=-2.5, total=47.0),
    }
    annotate_projection_model_handicap(projection, line_role="handicap")
    assert projection["model_markets"] == {}
    assert projection["model_spread_home"] is None
    assert projection["handicap_spread_home"] == -2.5
    assert projection["kei_fair_spread_home"] == -2.5


def test_t2_consumers_do_not_label_kei_alias_as_model() -> None:
    """Guard: a consumer that labels spread_home / handicap as the model fails."""
    paper = (REPO_ROOT / "scripts" / "nfl" / "paper_track_2026.py").read_text(
        encoding="utf-8"
    )
    cal = (REPO_ROOT / "scripts" / "nfl" / "calibration_from_owned_projections.py").read_text(
        encoding="utf-8"
    )
    route = (MS_SRC / "routes" / "nfl.py").read_text(encoding="utf-8")
    adapter = (
        REPO_ROOT / "apps" / "web" / "lib" / "line-curve" / "model-adapter.ts"
    ).read_text(encoding="utf-8")
    assert "AS model_spread_home" not in cal
    assert "p.spread_home AS kei_spread_home" in cal
    assert 'model_s = _f(p.get("spread_home"))' not in paper
    assert 'model_t = _f(p.get("total_mean"))' not in paper
    assert "else kei_s" not in paper
    assert "else kei_t" not in paper
    assert "or kei_s" not in paper
    assert "or kei_t" not in paper
    assert "line_s = model_s if model_s is not None else kei_s" not in paper
    assert "line_t = model_t if model_t is not None else kei_t" not in paper
    assert "_f(mm.get(\"spread_home\")) or" not in paper
    assert "_f(mm.get(\"total_mean\")) or" not in paper
    assert "_first_present(" in paper
    assert "model_spread_home=spread_home" not in route
    assert "model_spread if model_spread is not None else spread_home" not in route
    fn = adapter.split("function modelFromNflFairLine")[1]
    assert "spreadHome ??" not in fn
    assert "handicapSpreadHome" not in fn
    assert "totalMean ??" not in fn


def test_t2_alias_equals_kei_fair() -> None:
    """Deprecated top-level aliases pin to kei_fair_* via the route serializer."""
    from src.services.nfl_model_handicap import fair_lines_deprecated_kei_aliases

    projection = _diverged_projection()
    annotate_projection_model_handicap(projection, line_role="model")
    fields = fair_lines_model_handicap_fields(
        model=projection["model_markets"],
        handicap=projection["handicap_markets"],
    )
    aliases = fair_lines_deprecated_kei_aliases(
        spread_home=fields["kei_fair_spread_home"],
        total_mean=fields["kei_fair_total"],
        home_win_prob=fields["kei_fair_home_win_prob"],
        away_win_prob=fields["kei_fair_away_win_prob"],
        fair_home_ml=fields["kei_fair_home_ml"],
        fair_away_ml=fields["kei_fair_away_ml"],
    )
    payload = {**aliases, **fields}
    assert payload["spread_home"] == payload["kei_fair_spread_home"]
    assert payload["total_mean"] == payload["kei_fair_total"]
    assert payload["fair_home_ml"] == payload["kei_fair_home_ml"]
    assert payload["spread_home"] != payload["model_fair_spread_home"]
    route = (MS_SRC / "routes" / "nfl.py").read_text(encoding="utf-8")
    assert "fair_lines_deprecated_kei_aliases(" in route
    helper = (MS_SRC / "services" / "nfl_model_handicap.py").read_text(encoding="utf-8")
    body = helper.split("def fair_lines_deprecated_kei_aliases")[1].split(
        "def fair_lines_model_handicap_fields"
    )[0]
    assert '"spread_home": round(spread_home, 2)' in body
    assert '"total_mean": round(total_mean, 2)' in body


def test_t2_research_write_no_blend_overlay_does_not_stamp_post_overlay_as_model() -> None:
    """No-blend + overlay: model is overlay.base_*, never the overlaid KEI."""
    projection = {
        "markets": {
            **_markets(spread=-2.0, total=47.0, win=0.52),
            "supervised_overlay": {
                "applied": True,
                "base_spread_home": -6.5,
                "base_total_mean": 43.0,
                "base_home_prob": 0.68,
                "spread_weight": 0.3,
                "total_weight": 0.3,
                "supervised_spread_home": 2.0,
                "supervised_total_mean": 50.0,
            },
        },
        "diagnostics": {
            "market_blend": {"spread_applied": False, "total_applied": False},
        },
    }
    annotate_projection_model_handicap(projection, line_role="model")
    assert projection["model_markets"]["spread_home"] == -6.5
    assert projection["model_markets"]["total_mean"] == 43.0
    assert projection["handicap_markets"]["spread_home"] == -2.0
    assert projection["model_markets"]["spread_home"] != projection["handicap_markets"]["spread_home"]


def test_t2_research_write_resim_clears_stale_model_stamp() -> None:
    """A stale existing stamp must not survive a research re-sim."""
    projection = _diverged_projection()
    projection["model_markets"] = _markets(spread=-99.0, total=99.0)
    annotate_projection_model_handicap(projection, line_role="model")
    assert projection["model_markets"]["spread_home"] == -4.2
    assert projection["model_markets"]["total_mean"] == 43.1
    assert projection["model_markets"]["spread_home"] != -99.0


def test_t2_injury_cadence_missing_model_stays_null() -> None:
    """Synthesize path: missing model is omitted, never copied from KEI."""
    from src.services.nfl_injury_kei_cadence import run_injury_kei_window

    game = {
        "game_id": "NE@SEA",
        "home_team": "SEA",
        "away_team": "NE",
        "kei_spread_home": -3.0,
        "kei_total_mean": 44.0,
        "home_win_prob": 0.58,
        "fair_home_ml": -140,
        "fair_away_ml": 120,
    }
    result = run_injury_kei_window(
        window="midweek",
        season=2024,
        week=2,
        previous_sot=[
            {
                "team": "SEA",
                "player_id": "QB1",
                "position": "QB",
                "depth_order": 1,
                "injury_status": "questionable",
                "is_qb1": True,
            }
        ],
        current_sot=[
            {
                "team": "SEA",
                "player_id": "QB1",
                "position": "QB",
                "depth_order": 1,
                "injury_status": "out",
                "is_qb1": True,
            }
        ],
        games=[game],
        dry_run=True,
    )
    assert result.kei_moves, result.ops_line
    move = result.kei_moves[0]
    assert move.get("model_spread_before") is None
    assert move.get("model_spread_after") is None
    proj = move.get("projection") or {}
    mm = proj.get("model_markets") or {}
    assert mm.get("spread_home") is None
    assert mm.get("total_mean") is None
    assert mm.get("home_win_prob") is None
    assert mm.get("fair_home_ml") is None
    if proj.get("markets"):
        assert proj["markets"]["spread_home"] == move["kei_spread_after"]
        assert proj["markets"].get("home_win_prob") == 0.58


def test_t2_missing_model_and_market_line_forces_spread_pass() -> None:
    """Fail closed: missing model + market line ⇒ spread PASS, no PLAY restore."""
    from src.services.nfl_side_total_publish_policy import (
        apply_action_label_alignment,
        publish_tag,
        publish_tag_from_action_label,
    )

    pub = publish_tag(
        market="spread",
        abs_edge=3.0,
        product_gate_status="GREEN",
        model_spread_home=None,
        market_spread_home=-3.0,
    )
    assert pub["tag"] == "PASS"
    assert pub["stake_eligible"] is False
    assert pub["reason"] == "model_side_unconfirmed"
    assert publish_tag_from_action_label("PLAY") == "PLAY"
    locked = apply_action_label_alignment(
        pub,
        action_label="PLAY",
        product_gate_status="GREEN",
    )
    assert locked["tag"] == "PASS"
    assert locked["stake_eligible"] is False
    assert locked["reason"] == "model_side_unconfirmed"

    total_pub = publish_tag(
        market="total",
        abs_edge=2.7,
        product_gate_status="GREEN",
        model_total=None,
        market_total=44.5,
    )
    assert total_pub["tag"] == "PASS"
    assert total_pub["reason"] == "model_side_unconfirmed"
    total_locked = apply_action_label_alignment(
        total_pub,
        action_label="PLAY",
        product_gate_status="GREEN",
        totals_play_sat=True,
    )
    assert total_locked["tag"] == "PASS"
    assert total_locked["stake_eligible"] is False

    pickem = publish_tag(
        market="spread",
        abs_edge=0.0,
        product_gate_status="GREEN",
        model_spread_home=0.0,
        market_spread_home=-3.0,
    )
    assert pickem["reason"] != "model_side_unconfirmed"

    from src.services.nfl_side_total_publish_policy import (
        downgrade_decision_for_unconfirmed_side,
    )

    decision = {
        "action_label_spread": "PLAY",
        "action_label_total": "PLAY",
        "spread": {"action_label": "PLAY", "actionLabel": "PLAY"},
        "total": {"action_label": "LEAN"},
    }
    downgrade_decision_for_unconfirmed_side(decision, locked, total_locked)
    assert decision["action_label_spread"] == "PASS"
    assert decision["action_label_total"] == "PASS"
    assert decision["spread"]["action_label"] == "PASS"
    assert decision["spread"]["actionLabel"] == "PASS"
    assert decision["total"]["action_label"] == "PASS"

    route_src = (
        Path(__file__).resolve().parents[1] / "src" / "routes" / "nfl.py"
    ).read_text(encoding="utf-8")
    assert "downgrade_decision_for_unconfirmed_side" in route_src


def test_t2_zero_model_spread_survives_first_present() -> None:
    """``0.0`` is a real model spread; ``or`` chains must not drop it."""
    paper = (REPO_ROOT / "scripts" / "nfl" / "paper_track_2026.py").read_text(
        encoding="utf-8"
    )
    helper = paper.split("def _first_present")[1].split("def main")[0]
    assert "if f is not None" in helper
    assert "or _f(" not in helper
    assert "if f is not None:\n            return f" in helper


# ---------------------------------------------------------------------------
# Boundary 3 — display contract is owned by apps/web tests; lock the API keys
# ---------------------------------------------------------------------------


def test_t2_api_display_contract_keys_are_dual_namespace() -> None:
    projection = _diverged_projection()
    annotate_projection_model_handicap(projection, line_role="model")
    fields = fair_lines_model_handicap_fields(
        model=projection["model_markets"],
        handicap=projection["handicap_markets"],
    )
    required = {
        "model_spread_home",
        "handicap_spread_home",
        "model_total_mean",
        "handicap_total_mean",
        "model_fair_home_ml",
        "handicap_fair_home_ml",
        "model_home_win_prob",
        "handicap_home_win_prob",
        "model_fair_spread_home",
        "model_fair_total",
        "kei_fair_spread_home",
        "kei_fair_total",
        "kei_fair_home_ml",
        "kei_fair_away_ml",
    }
    assert required.issubset(fields.keys())

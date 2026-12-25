"""Target #4 display/API contract — fixture-backed T-01…T-12, T-14 (Python)."""

from __future__ import annotations

import csv
import math
from pathlib import Path

import pytest

from src.services.nfl_t4_display_contract import (
    CONTRACT_VERSION,
    FAIR_ML_LABEL,
    FAIR_SPREAD_DEFINITION,
    FAIR_TOTAL_DEFINITION,
    JOINT_DISTRIBUTION_VERSION,
    apply_display_contract_to_fair_line,
    build_display_contract,
    build_r1_joint,
    fair_moneylines_from_no_tie_shares,
    hamilton_round_pct,
    is_integer_line,
    is_quarter_point,
    joint_table_sha256,
    lower_median_margin,
)

REPO = Path(__file__).resolve().parents[3]
FIXTURE = (
    REPO
    / "data"
    / "ops"
    / "target4-display-contract-r1"
    / "target4_joint_display_by_game_2024_dev.csv"
)

FRESH_29 = {
    "2024_18_BUF_NE",
    "2024_18_CAR_ATL",
    "2024_18_CHI_GB",
    "2024_18_CIN_PIT",
    "2024_18_CLE_BAL",
    "2024_18_HOU_TEN",
    "2024_18_JAX_IND",
    "2024_18_KC_DEN",
    "2024_18_LAC_LV",
    "2024_18_MIA_NYJ",
    "2024_18_MIN_DET",
    "2024_18_NO_TB",
    "2024_18_NYG_PHI",
    "2024_18_SEA_LA",
    "2024_18_SF_ARI",
    "2024_18_WAS_DAL",
    "2024_19_DEN_BUF",
    "2024_19_GB_PHI",
    "2024_19_LAC_HOU",
    "2024_19_MIN_LA",
    "2024_19_PIT_BAL",
    "2024_19_WAS_TB",
    "2024_20_BAL_BUF",
    "2024_20_HOU_KC",
    "2024_20_LA_PHI",
    "2024_20_WAS_DET",
    "2024_21_BUF_KC",
    "2024_21_WAS_PHI",
    "2024_22_KC_PHI",
}

MEDIAN_PICKEM = {
    "2024_06_CIN_NYG",
    "2024_07_SEA_ATL",
    "2024_10_NYJ_ARI",
    "2024_16_DEN_LAC",
    "2024_19_LAC_HOU",
}

QUARTER_SPREAD = {
    "2024_06_JAX_CHI",
    "2024_07_KC_SF",
    "2024_10_NYG_CAR",
    "2024_11_KC_BUF",
    "2024_18_BUF_NE",
    "2024_18_CIN_PIT",
    "2024_18_HOU_TEN",
    "2024_18_KC_DEN",
    "2024_18_MIA_NYJ",
    "2024_18_NYG_PHI",
    "2024_18_SF_ARI",
    "2024_20_LA_PHI",
    "2024_21_WAS_PHI",
}

DISC07 = {"2024_06_DET_DAL", "2024_13_LV_KC", "2024_16_CLE_CIN"}
NEUTRAL = {
    "2024_06_JAX_CHI",
    "2024_07_NE_JAX",
    "2024_10_NYG_CAR",
    "2024_19_MIN_LA",
    "2024_22_KC_PHI",
}


def _b(raw: str) -> bool:
    return str(raw).strip().lower() in {"true", "1", "yes"}


def _f(raw: str) -> float | None:
    text = str(raw).strip()
    if not text:
        return None
    return float(text)


def load_rows() -> list[dict]:
    with FIXTURE.open(newline="", encoding="utf-8") as handle:
        return list(csv.DictReader(handle))


@pytest.fixture(scope="module")
def eligible_rows() -> list[dict]:
    rows = [r for r in load_rows() if _b(r["in_eligible_207"])]
    assert len(rows) == 207
    return rows


@pytest.fixture(scope="module")
def contracts(eligible_rows: list[dict]) -> dict[str, dict]:
    out: dict[str, dict] = {}
    for row in eligible_rows:
        stated_spread = _f(row.get("spreads_PTV_line") or "")
        stated_total = _f(row.get("totals_PTV_line") or "")
        out[row["game_id"]] = build_display_contract(
            game_id=row["game_id"],
            home_team=row["home_team"],
            away_team=row["away_team"],
            margin_mu=float(row["margin_mu"]),
            total_mu=float(row["total_mu"]),
            neutral_site=_b(row["neutral_site"]),
            stated_spread=stated_spread,
            stated_total=stated_total,
            spread_is_consensus=stated_spread is not None,
            total_is_consensus=stated_total is not None,
        )
    return out


def test_t01_fair_home_spread_is_negative_lower_median(
    eligible_rows: list[dict], contracts: dict[str, dict]
) -> None:
    for row in eligible_rows:
        c = contracts[row["game_id"]]
        expected = float(row["fair_home_spread_median"])
        assert c["fair_home_spread"] == pytest.approx(expected, abs=1e-12)
        joint = build_r1_joint(float(row["margin_mu"]), float(row["total_mu"]))
        assert c["fair_home_spread"] == pytest.approx(
            -float(lower_median_margin(joint)), abs=1e-12
        )
        assert c["fair_spread_definition"] == FAIR_SPREAD_DEFINITION


def test_t02_fair_total_is_expected_total_mean(
    eligible_rows: list[dict], contracts: dict[str, dict]
) -> None:
    for row in eligible_rows:
        c = contracts[row["game_id"]]
        e_t = float(row["E_total"])
        e_m = float(row["E_margin"])
        assert c["fair_total"] == pytest.approx(e_t, abs=1e-9)
        assert c["expected_total_mean"] == pytest.approx(e_t, abs=1e-9)
        assert c["expected_margin_mean"] == pytest.approx(e_m, abs=1e-9)
        assert c["fair_total_definition"] == FAIR_TOTAL_DEFINITION
        assert c["fair_total"] == c["expected_total_mean"]


def test_t03_moneyline_probs_sum_and_no_tie_from_unrounded(
    eligible_rows: list[dict], contracts: dict[str, dict]
) -> None:
    for row in eligible_rows:
        c = contracts[row["game_id"]]
        ml = c["moneyline_probs"]
        s = ml["home_win"] + ml["tie"] + ml["away_win"]
        assert s == pytest.approx(1.0, abs=1e-12)
        denom = 1.0 - ml["tie"]
        assert c["moneyline_probs_no_tie"]["home"] == pytest.approx(
            ml["home_win"] / denom, abs=1e-12
        )
        assert c["moneyline_probs_no_tie"]["away"] == pytest.approx(
            ml["away_win"] / denom, abs=1e-12
        )
        assert ml["home_win"] == pytest.approx(float(row["p_home_win_uncond"]), abs=1e-12)
        assert ml["tie"] == pytest.approx(float(row["p_tie"]), abs=1e-12)
        assert ml["away_win"] == pytest.approx(float(row["p_away_win_uncond"]), abs=1e-12)


def test_t04_fair_ml_from_unrounded_conditional_shares(
    eligible_rows: list[dict], contracts: dict[str, dict]
) -> None:
    for row in eligible_rows:
        c = contracts[row["game_id"]]
        fair = c["fair_moneyline"]
        assert fair["label"] == FAIR_ML_LABEL
        rebuilt = fair_moneylines_from_no_tie_shares(
            c["moneyline_probs_no_tie"]["home"],
            c["moneyline_probs_no_tie"]["away"],
        )
        assert fair["home"] == rebuilt["home"]
        assert fair["away"] == rebuilt["away"]
        assert fair["even"] is False


def test_t05_ind_nyg_plus_102() -> None:
    rows = {r["game_id"]: r for r in load_rows()}
    row = rows["2024_17_IND_NYG"]
    c = build_display_contract(
        game_id="2024_17_IND_NYG",
        home_team="NYG",
        away_team="IND",
        margin_mu=float(row["margin_mu"]),
        total_mu=float(row["total_mu"]),
        stated_spread=_f(row["spreads_PTV_line"]),
        stated_total=_f(row["totals_PTV_line"]),
        spread_is_consensus=True,
        total_is_consensus=True,
    )
    assert c["fair_home_spread"] == pytest.approx(1.0, abs=1e-12)
    assert c["moneyline_probs_no_tie"]["home"] == pytest.approx(0.494590, abs=1e-6)
    assert c["fair_moneyline"]["home"] == 102
    assert c["fair_moneyline"]["away"] == -102
    assert c["fair_moneyline"]["even"] is False
    assert c["fair_moneyline"]["label"] == FAIR_ML_LABEL


def test_t06_even_rule_synthetic() -> None:
    even = fair_moneylines_from_no_tie_shares(0.5, 0.5)
    assert even["even"] is True
    assert even["home"] is None
    assert even["away"] is None

    # Share that rounds to -100 but is not exact 0.5 → clamp -101.
    p_fav = 100.0 / 200.4  # ≈ 0.498999… wait: p>0.5 for favorite.
    # ML = -100 when p = 0.5 exactly. For p = 100/200.5 ≈ 0.498753 → plus.
    # Favorite rounding to -100: -100*p/(1-p) = -100.5 would round to -100 or -101.
    # p such that -100*p/(1-p) = -100.4 → p/(1-p)=1.004 → p = 1.004/2.004 ≈ 0.500998
    p_home = 1.004 / 2.004
    clamp = fair_moneylines_from_no_tie_shares(p_home, 1.0 - p_home)
    assert clamp["even"] is False
    assert clamp["home"] == -101
    assert clamp["away"] == 101

    p_dog = 0.499001
    dog = fair_moneylines_from_no_tie_shares(p_dog, 1.0 - p_dog)
    assert dog["even"] is False
    assert abs(dog["home"]) >= 101
    assert dog["home"] > 0


def test_t07_median_pickem_valid_with_unequal_win_probs(
    contracts: dict[str, dict],
) -> None:
    for gid in MEDIAN_PICKEM:
        c = contracts[gid]
        assert c["fair_home_spread"] == 0.0
        home = c["moneyline_probs_no_tie"]["home"]
        away = c["moneyline_probs_no_tie"]["away"]
        assert home != away
        assert home + away == pytest.approx(1.0, abs=1e-12)
        # No coherence rule may force spread sign to follow the win-prob side.
        if home > away:
            assert c["fair_home_spread"] == 0.0
        if away > home:
            assert c["fair_home_spread"] == 0.0


def test_t08_integer_pushes(
    eligible_rows: list[dict], contracts: dict[str, dict]
) -> None:
    int_spread = 0
    int_total = 0
    for row in eligible_rows:
        c = contracts[row["game_id"]]
        sp = c["spread_outcome_probs"]
        tot = c["total_outcome_probs"]
        s_line = c["market_spread"]["home_line"]
        t_line = c["market_total"]["line"]
        if s_line is not None and is_integer_line(s_line):
            int_spread += 1
            assert sp["push"] > 0
            assert sp["home_cover"] + sp["push"] + sp["away_cover"] == pytest.approx(
                1.0, abs=1e-12
            )
        elif s_line is not None:
            assert sp["push"] == pytest.approx(0.0, abs=1e-12)
            assert sp["home_cover"] + sp["push"] + sp["away_cover"] == pytest.approx(
                1.0, abs=1e-12
            )
        if t_line is not None and is_integer_line(t_line):
            int_total += 1
            assert tot["push"] > 0
            assert tot["over"] + tot["push"] + tot["under"] == pytest.approx(
                1.0, abs=1e-12
            )
        elif t_line is not None:
            assert tot["push"] == pytest.approx(0.0, abs=1e-12)
    assert int_spread == 103
    assert int_total == 95
    for gid in ("2024_18_CAR_ATL", "2024_18_JAX_IND", "2024_19_WAS_TB"):
        assert is_integer_line(contracts[gid]["market_spread"]["home_line"])
        assert contracts[gid]["spread_outcome_probs"]["push"] > 0


def test_t09_quarter_point_consensus_flag(contracts: dict[str, dict]) -> None:
    found_spread = 0
    for gid in QUARTER_SPREAD:
        c = contracts[gid]
        line = c["market_spread"]["home_line"]
        assert line is not None
        assert is_quarter_point(line)
        assert c["market_spread"]["is_consensus"] is True
        assert c["market_spread"]["is_quarter_point_consensus"] is True
        found_spread += 1
    assert found_spread == 13


def test_t10_home_team_sign_including_neutral(contracts: dict[str, dict]) -> None:
    for gid, c in contracts.items():
        assert c["spread_sign_convention"] == "home_team"
        if gid in NEUTRAL:
            assert c["neutral_site"] is True


def test_t11_hamilton_groups_sum_to_100(contracts: dict[str, dict]) -> None:
    for c in contracts.values():
        ml = c["moneyline_probs_display_pct"]
        assert round(ml["home_win"] + ml["tie"] + ml["away_win"], 10) == 100.0
        nt = c["moneyline_probs_no_tie_display_pct"]
        assert round(nt["home"] + nt["away"], 10) == 100.0
        if c["spread_outcome_probs"]["line_status"] == "stated":
            d = c["spread_outcome_probs"]["display_pct"]
            assert round(d["home_cover"] + d["push"] + d["away_cover"], 10) == 100.0
        if c["total_outcome_probs"]["line_status"] == "stated":
            d = c["total_outcome_probs"]["display_pct"]
            assert round(d["over"] + d["push"] + d["under"], 10) == 100.0
    # Deterministic tie-break: repeat run identical.
    again = hamilton_round_pct([1 / 3, 1 / 3, 1 / 3], ["a", "b", "c"])
    again2 = hamilton_round_pct([1 / 3, 1 / 3, 1 / 3], ["a", "b", "c"])
    assert again == again2
    assert round(sum(again.values()), 10) == 100.0


def test_t12_single_source_no_gaussian_no_stored_ml() -> None:
    contract_src = (
        REPO
        / "services"
        / "model-service"
        / "src"
        / "services"
        / "nfl_t4_display_contract.py"
    ).read_text(encoding="utf-8")
    import ast

    tree = ast.parse(contract_src)
    imported = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            imported.extend(alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom):
            imported.append(node.module or "")
    assert not any("nfl_simulator" in name for name in imported)
    assert "rng.gauss" not in contract_src
    routes = (
        REPO / "services" / "model-service" / "src" / "routes" / "nfl.py"
    ).read_text(encoding="utf-8")
    assert "build_display_contract" in routes
    assert "apply_display_contract_to_fair_line" in routes
    fair_fn = routes.split("def _nfl_fair_lines_impl")[-1].split("\n@router")[0]
    assert "simulate_nfl_game(" not in fair_fn
    assert "rng.gauss" not in fair_fn


def test_t12_disc07_fair_ml_from_joint_not_stored_row() -> None:
    rows = {r["game_id"]: r for r in load_rows() if r["game_id"] in DISC07}
    for gid, row in rows.items():
        c = build_display_contract(
            game_id=gid,
            home_team=row["home_team"],
            away_team=row["away_team"],
            margin_mu=float(row["margin_mu"]),
            total_mu=float(row["total_mu"]),
        )
        rebuilt = fair_moneylines_from_no_tie_shares(
            c["moneyline_probs_no_tie"]["home"],
            c["moneyline_probs_no_tie"]["away"],
        )
        assert c["fair_moneyline"]["home"] == rebuilt["home"]
        payload = apply_display_contract_to_fair_line(
            {"fair_home_ml": -999, "fair_away_ml": -999}, c
        )
        assert payload["fair_home_ml"] == rebuilt["home"]
        assert payload["fair_away_ml"] == rebuilt["away"]


def test_t14_fresh29_cohort(contracts: dict[str, dict]) -> None:
    assert len(FRESH_29) == 29
    missing = FRESH_29 - set(contracts)
    assert not missing
    for gid in FRESH_29:
        c = contracts[gid]
        assert c["contract_version"] == CONTRACT_VERSION
        assert c["joint_distribution_version"] == JOINT_DISTRIBUTION_VERSION
        assert len(c["joint_table_sha256"]) == 64
        assert c["moneyline_probs"]["home_win"] is not None


def test_schema_payload_fields(contracts: dict[str, dict]) -> None:
    c = contracts["2024_17_IND_NYG"]
    for key in (
        "contract_version",
        "joint_distribution_version",
        "joint_table_sha256",
        "fair_home_spread",
        "expected_margin_mean",
        "fair_total",
        "expected_total_mean",
        "moneyline_probs",
        "moneyline_probs_no_tie",
        "fair_moneyline",
        "market_spread",
        "spread_outcome_probs",
        "market_total",
        "total_outcome_probs",
    ):
        assert key in c
    assert c["contract_version"] == CONTRACT_VERSION
    assert math.isfinite(c["expected_margin_mean"])


def test_joint_sha_stable() -> None:
    a = build_r1_joint(-0.177640, 44.139380)
    b = build_r1_joint(-0.177640, 44.139380)
    assert joint_table_sha256(a) == joint_table_sha256(b)
    assert abs(sum(a.values()) - 1.0) <= 1e-12

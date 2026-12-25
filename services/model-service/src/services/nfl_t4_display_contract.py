"""Target #4 display/API contract (KE-T4-DISPLAY-CONTRACT-v1).

Spread, total and moneyline are derived from one versioned R1 discrete joint
score table. This module is the fair-lines display source of truth.

It does not import the NFL simulator, does not run Gaussian Monte Carlo draws,
and does not read stored moneylines as market values.
"""

from __future__ import annotations

import hashlib
import importlib.util
import math
from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, Iterable, List, Mapping, Optional, Sequence, Tuple

JOINT_DISTRIBUTION_VERSION = "KE-T4-JOINT-R1"
CONTRACT_VERSION = "KE-T4-DISPLAY-CONTRACT-v1"
FAIR_ML_LABEL = "Fair ML · ties excluded"
FAIR_SPREAD_DEFINITION = "negative_lower_median_margin"
FAIR_TOTAL_DEFINITION = "expected_total_mean"
SPREAD_SIGN_CONVENTION = "home_team"
RAW_PROB_TOL = 1e-12
MEAN_MATCH_TOL = 1e-9

Joint = Dict[Tuple[int, int], float]


def _load_r1_modules():
    import sys

    freeze = (
        Path(__file__).resolve().parents[4]
        / "data"
        / "ops"
        / "target4-display-contract-r1"
    )
    names = (
        "target4_coherence_contract_R1",
        "target4_joint_builder_R1",
    )
    loaded = {}
    freeze_str = str(freeze)
    if freeze_str not in sys.path:
        sys.path.insert(0, freeze_str)
    for name in names:
        path = freeze / f"{name}.py"
        spec = importlib.util.spec_from_file_location(name, path)
        if spec is None or spec.loader is None:
            raise ImportError(f"unable to load frozen R1 module {name} from {path}")
        mod = importlib.util.module_from_spec(spec)
        sys.modules[name] = mod
        spec.loader.exec_module(mod)
        loaded[name] = mod
    return loaded["target4_joint_builder_R1"], loaded["target4_coherence_contract_R1"]


_joint_r1, _contract_r1 = _load_r1_modules()


def round_half_away_from_zero(value: float) -> int:
    """Round half away from zero to an integer (R-C3). Not banker's rounding."""
    if value >= 0:
        return int(math.floor(value + 0.5))
    return int(math.ceil(value - 0.5))


def is_quarter_point(line: Optional[float], *, eps: float = 1e-9) -> bool:
    if line is None or not math.isfinite(float(line)):
        return False
    frac = abs(float(line)) % 1.0
    return abs(frac - 0.25) <= eps or abs(frac - 0.75) <= eps


def is_integer_line(line: Optional[float], *, eps: float = 1e-9) -> bool:
    if line is None or not math.isfinite(float(line)):
        return False
    return abs(float(line) - round(float(line))) <= eps


def canonical_joint_bytes(joint: Joint) -> bytes:
    lines = [
        f"{h},{a},{joint[(h, a)]:.16e}"
        for (h, a) in sorted(joint.keys())
    ]
    return "\n".join(lines).encode("utf-8")


def joint_table_sha256(joint: Joint) -> str:
    return hashlib.sha256(canonical_joint_bytes(joint)).hexdigest()


@lru_cache(maxsize=512)
def build_r1_joint(margin_mu: float, total_mu: float) -> Joint:
    """Cached R1 joint. Keys are the published Independent Fair means."""
    return _joint_r1.build_discrete_joint_score_dist(float(margin_mu), float(total_mu))


def lower_median_margin(joint: Joint) -> int:
    """median(M) = min{ m : CDF_M(m) >= 0.50 } over ascending margin support."""
    cdf = 0.0
    last_m = 0
    for m, p in sorted(_joint_r1.margin_marginal(joint).items()):
        cdf += p
        last_m = m
        if cdf >= 0.50 - 1e-15:
            return int(m)
    return int(last_m)


def derive_moneyline_probs(joint: Joint) -> Dict[str, float]:
    raw = _joint_r1.moneyline_probs(joint)
    home_win = float(raw["home_win"])
    tie = float(raw["tie"])
    away_win = float(raw["away_win"])
    denom = home_win + away_win
    home_no_tie = home_win / denom if denom > 0 else float("nan")
    away_no_tie = away_win / denom if denom > 0 else float("nan")
    return {
        "home_win": home_win,
        "tie": tie,
        "away_win": away_win,
        "home_no_tie": home_no_tie,
        "away_no_tie": away_no_tie,
    }


def american_ml_from_share(p: float) -> int:
    """Unrounded conditional share → integer American price (R-C3), before Even clamp."""
    if p > 0.5:
        return round_half_away_from_zero(-100.0 * p / (1.0 - p))
    if p < 0.5:
        return round_half_away_from_zero(100.0 * (1.0 - p) / p)
    return 100


def fair_moneylines_from_no_tie_shares(
    p_home: float, p_away: float
) -> Dict[str, Any]:
    """Fair ML · ties excluded. Even / Even only when shares are exact 0.5 / 0.5.

    If a non-50/50 share rounds to ±100, clamp to ±101 with the share's sign
    so −100/−100 can never appear for unequal shares (R-C4).
    """
    even = p_home == 0.5 and p_away == 0.5
    if even:
        return {
            "home": None,
            "away": None,
            "label": FAIR_ML_LABEL,
            "even": True,
        }

    def _one(p: float) -> int:
        ml = american_ml_from_share(p)
        if abs(ml) == 100:
            return -101 if p > 0.5 else 101
        return ml

    return {
        "home": _one(p_home),
        "away": _one(p_away),
        "label": FAIR_ML_LABEL,
        "even": False,
    }


def hamilton_round_pct(
    probs: Sequence[float],
    keys: Sequence[str],
    *,
    units: int = 1000,
) -> Dict[str, float]:
    """Largest-remainder (Hamilton) rounding to 0.1% so the group sums to 100.0.

    q_i = units · p_i; each gets floor(q_i); remaining units go one each to the
    largest fractional remainders. Ties broken by fixed group order (R-E4).
    """
    if len(probs) != len(keys):
        raise ValueError("probs and keys must be the same length")
    if not keys:
        return {}
    q = [units * float(p) for p in probs]
    floors = [int(math.floor(x + 1e-12)) for x in q]
    remaining = units - sum(floors)
    order = list(range(len(keys)))
    order.sort(key=lambda i: (-(q[i] - floors[i]), i))
    extra = [0] * len(keys)
    for k in range(max(0, remaining)):
        extra[order[k]] = 1
    # tenths of a percent → display percent with 1 decimal
    scale = 100.0 / units
    return {keys[i]: (floors[i] + extra[i]) * scale for i in range(len(keys))}


def spread_outcome_probs(joint: Joint, home_line: float) -> Dict[str, float]:
    raw = _joint_r1.spread_probs(joint, home_line)
    return {
        "home_cover": float(raw["cover"]),
        "push": float(raw["push"]),
        "away_cover": float(raw["loss"]),
    }


def total_outcome_probs(joint: Joint, total_line: float) -> Dict[str, float]:
    raw = _joint_r1.total_probs(joint, total_line)
    return {
        "over": float(raw["over"]),
        "push": float(raw["push"]),
        "under": float(raw["under"]),
    }


def _stated_line_meta(
    line: Optional[float],
    book_lines: Optional[Sequence[Optional[float]]] = None,
    *,
    explicit_source: Optional[str] = None,
    explicit_consensus: Optional[bool] = None,
) -> Dict[str, Any]:
    if line is None or not math.isfinite(float(line)):
        return {
            "line": None,
            "source": None,
            "is_consensus": False,
            "is_quarter_point_consensus": False,
            "line_status": "no_stated_line",
        }
    books = [float(x) for x in (book_lines or []) if x is not None and math.isfinite(float(x))]
    n_books = len(books)
    if explicit_source is not None:
        source = explicit_source
    elif n_books > 1:
        source = "market_consensus"
    elif n_books == 1:
        source = "book"
    else:
        source = "market_consensus"
    is_consensus = (
        bool(explicit_consensus)
        if explicit_consensus is not None
        else source == "market_consensus" or n_books > 1
    )
    qtr = is_quarter_point(line)
    return {
        "line": float(line),
        "source": source,
        "is_consensus": is_consensus,
        "is_quarter_point_consensus": bool(is_consensus and qtr),
        "line_status": "stated",
        "n_books": n_books if n_books else None,
    }


def build_display_contract(
    *,
    game_id: str,
    home_team: str,
    away_team: str,
    margin_mu: float,
    total_mu: float,
    neutral_site: bool = False,
    stated_spread: Optional[float] = None,
    stated_total: Optional[float] = None,
    spread_book_lines: Optional[Sequence[Optional[float]]] = None,
    total_book_lines: Optional[Sequence[Optional[float]]] = None,
    spread_source: Optional[str] = None,
    total_source: Optional[str] = None,
    spread_is_consensus: Optional[bool] = None,
    total_is_consensus: Optional[bool] = None,
    joint: Optional[Joint] = None,
) -> Dict[str, Any]:
    """Build the KE-T4-DISPLAY-CONTRACT-v1 payload for one game from R1."""
    table = joint if joint is not None else build_r1_joint(float(margin_mu), float(total_mu))
    means = _joint_r1.joint_means(table)
    median_m = lower_median_margin(table)
    fair_home_spread = float(-median_m)
    expected_margin_mean = float(means["margin"])
    expected_total_mean = float(means["total"])
    ml = derive_moneyline_probs(table)
    fair_ml = fair_moneylines_from_no_tie_shares(ml["home_no_tie"], ml["away_no_tie"])
    ml_display = hamilton_round_pct(
        [ml["home_win"], ml["tie"], ml["away_win"]],
        ["home_win", "tie", "away_win"],
    )
    no_tie_display = hamilton_round_pct(
        [ml["home_no_tie"], ml["away_no_tie"]],
        ["home", "away"],
    )

    spread_meta = _stated_line_meta(
        stated_spread,
        spread_book_lines,
        explicit_source=spread_source,
        explicit_consensus=spread_is_consensus,
    )
    total_meta = _stated_line_meta(
        stated_total,
        total_book_lines,
        explicit_source=total_source,
        explicit_consensus=total_is_consensus,
    )

    if spread_meta["line_status"] == "stated":
        sp = spread_outcome_probs(table, float(spread_meta["line"]))
        sp_display = hamilton_round_pct(
            [sp["home_cover"], sp["push"], sp["away_cover"]],
            ["home_cover", "push", "away_cover"],
        )
        spread_outcomes: Optional[Dict[str, Any]] = {
            **sp,
            "display_pct": sp_display,
            "line_status": "stated",
        }
    else:
        spread_outcomes = None

    if total_meta["line_status"] == "stated":
        tot = total_outcome_probs(table, float(total_meta["line"]))
        tot_display = hamilton_round_pct(
            [tot["over"], tot["push"], tot["under"]],
            ["over", "push", "under"],
        )
        total_outcomes: Optional[Dict[str, Any]] = {
            **tot,
            "display_pct": tot_display,
            "line_status": "stated",
        }
    else:
        total_outcomes = None

    return {
        "contract_version": CONTRACT_VERSION,
        "joint_distribution_version": JOINT_DISTRIBUTION_VERSION,
        "joint_table_sha256": joint_table_sha256(table),
        "game_id": str(game_id),
        "home_team": str(home_team),
        "away_team": str(away_team),
        "neutral_site": bool(neutral_site),
        "spread_sign_convention": SPREAD_SIGN_CONVENTION,
        "fair_home_spread": fair_home_spread,
        "fair_spread_definition": FAIR_SPREAD_DEFINITION,
        "expected_margin_mean": expected_margin_mean,
        "fair_total": expected_total_mean,
        "fair_total_definition": FAIR_TOTAL_DEFINITION,
        "expected_total_mean": expected_total_mean,
        "median_total": _median_total(table),
        "moneyline_probs": {
            "home_win": ml["home_win"],
            "tie": ml["tie"],
            "away_win": ml["away_win"],
        },
        "moneyline_probs_display_pct": ml_display,
        "moneyline_probs_no_tie": {
            "home": ml["home_no_tie"],
            "away": ml["away_no_tie"],
        },
        "moneyline_probs_no_tie_display_pct": no_tie_display,
        "fair_moneyline": fair_ml,
        "market_spread": {
            "home_line": spread_meta["line"],
            "source": spread_meta["source"],
            "is_consensus": spread_meta["is_consensus"],
            "is_quarter_point_consensus": spread_meta["is_quarter_point_consensus"],
            "line_status": spread_meta["line_status"],
        },
        "spread_outcome_probs": spread_outcomes
        if spread_outcomes is not None
        else {"home_cover": None, "push": None, "away_cover": None, "line_status": "no_stated_line"},
        "market_total": {
            "line": total_meta["line"],
            "source": total_meta["source"],
            "is_consensus": total_meta["is_consensus"],
            "is_quarter_point_consensus": total_meta["is_quarter_point_consensus"],
            "line_status": total_meta["line_status"],
        },
        "total_outcome_probs": total_outcomes
        if total_outcomes is not None
        else {"over": None, "push": None, "under": None, "line_status": "no_stated_line"},
    }


def _median_total(joint: Joint) -> int:
    cdf = 0.0
    last_t = 0
    for t, p in sorted(_joint_r1.total_marginal(joint).items()):
        cdf += p
        last_t = t
        if cdf >= 0.50 - 1e-15:
            return int(t)
    return int(last_t)


def average_stated_line(book_lines: Sequence[Optional[float]]) -> Optional[float]:
    vals = [float(x) for x in book_lines if x is not None and math.isfinite(float(x))]
    if not vals:
        return None
    return math.fsum(vals) / len(vals)


def apply_display_contract_to_fair_line(
    row: Dict[str, Any],
    contract: Mapping[str, Any],
) -> Dict[str, Any]:
    """Overwrite fair-lines display/API market fields from the R1 contract.

    Stored Gaussian / mixed-source moneylines are not used.
    """
    fair_spread = contract.get("fair_home_spread")
    fair_total = contract.get("fair_total")
    ml_raw = contract.get("moneyline_probs") or {}
    fair_ml = contract.get("fair_moneyline") or {}
    no_tie = contract.get("moneyline_probs_no_tie") or {}

    row["contract_version"] = CONTRACT_VERSION
    row["joint_distribution_version"] = JOINT_DISTRIBUTION_VERSION
    row["joint_table_sha256"] = contract.get("joint_table_sha256")
    row["display_contract"] = dict(contract)
    row["spread_sign_convention"] = SPREAD_SIGN_CONVENTION
    row["fair_home_spread"] = fair_spread
    row["fair_spread_definition"] = FAIR_SPREAD_DEFINITION
    row["expected_margin_mean"] = contract.get("expected_margin_mean")
    row["fair_total"] = fair_total
    row["fair_total_definition"] = FAIR_TOTAL_DEFINITION
    row["expected_total_mean"] = contract.get("expected_total_mean")
    row["median_total"] = contract.get("median_total")
    row["moneyline_probs"] = dict(ml_raw)
    row["moneyline_probs_display_pct"] = dict(
        contract.get("moneyline_probs_display_pct") or {}
    )
    row["moneyline_probs_no_tie"] = dict(no_tie)
    row["fair_moneyline"] = dict(fair_ml)
    row["market_spread"] = dict(contract.get("market_spread") or {})
    row["spread_outcome_probs"] = contract.get("spread_outcome_probs")
    row["market_total"] = dict(contract.get("market_total") or {})
    row["total_outcome_probs"] = contract.get("total_outcome_probs")

    # Published top-level fields all come from the same joint (R-A1 / R-A3).
    row["spread_home"] = round(float(fair_spread), 2) if fair_spread is not None else None
    row["handicap_spread_home"] = row["spread_home"]
    row["model_spread_home"] = row["spread_home"]
    row["total_mean"] = round(float(fair_total), 2) if fair_total is not None else None
    row["handicap_total_mean"] = row["total_mean"]
    row["model_total_mean"] = row["total_mean"]
    row["home_win_prob"] = ml_raw.get("home_win")
    row["away_win_prob"] = ml_raw.get("away_win")
    row["tie_prob"] = ml_raw.get("tie")
    row["handicap_home_win_prob"] = ml_raw.get("home_win")
    row["handicap_away_win_prob"] = ml_raw.get("away_win")
    row["model_home_win_prob"] = ml_raw.get("home_win")
    row["model_away_win_prob"] = ml_raw.get("away_win")
    row["fair_home_ml"] = fair_ml.get("home")
    row["fair_away_ml"] = fair_ml.get("away")
    row["handicap_fair_home_ml"] = fair_ml.get("home")
    row["handicap_fair_away_ml"] = fair_ml.get("away")
    row["model_fair_home_ml"] = fair_ml.get("home")
    row["model_fair_away_ml"] = fair_ml.get("away")
    row["fair_ml_even"] = bool(fair_ml.get("even"))
    row["fair_ml_label"] = FAIR_ML_LABEL
    row["model_equals_kei"] = True
    row["neutral_site"] = bool(contract.get("neutral_site", row.get("neutral_site")))
    return row


def published_means_from_projection(
    projection: Any,
    spread_home: Optional[float],
    total_mean: Optional[float],
) -> Tuple[Optional[float], Optional[float]]:
    """Independent Fair means that seed the R1 joint (not Gaussian market draws)."""
    margin_mu: Optional[float] = None
    total_mu: Optional[float] = None
    if isinstance(projection, dict):
        for key in (
            "independent_fair_margin_mu",
            "if_margin_mu",
            "margin_mean",
            "expected_margin",
        ):
            val = projection.get(key)
            if val is not None:
                try:
                    margin_mu = float(val)
                    break
                except (TypeError, ValueError):
                    pass
        for key in (
            "independent_fair_total_mu",
            "if_total_mu",
            "total_mean_unrounded",
            "expected_total",
        ):
            val = projection.get(key)
            if val is not None:
                try:
                    total_mu = float(val)
                    break
                except (TypeError, ValueError):
                    pass
        audit = projection.get("audit") if isinstance(projection.get("audit"), dict) else {}
        markets = projection.get("markets") if isinstance(projection.get("markets"), dict) else {}
        if margin_mu is None:
            for blob in (audit, markets, projection):
                val = blob.get("pre_blend_margin_mean") if isinstance(blob, dict) else None
                if val is not None:
                    try:
                        margin_mu = float(val)
                        break
                    except (TypeError, ValueError):
                        pass
        if total_mu is None:
            for blob in (audit, markets, projection):
                val = blob.get("pre_blend_total_mean") if isinstance(blob, dict) else None
                if val is not None:
                    try:
                        total_mu = float(val)
                        break
                    except (TypeError, ValueError):
                        pass
    if margin_mu is None and spread_home is not None:
        margin_mu = -float(spread_home)
    if total_mu is None and total_mean is not None:
        total_mu = float(total_mean)
    return margin_mu, total_mu

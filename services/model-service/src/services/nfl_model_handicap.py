"""NFL model_* (research fair) vs handicap_* (KEI product line) helpers.

Architecture (NFL):
  model_* / model_fair_*  = pre-market-blend Monte Carlo fair (research snapshot)
  kei_fair_* / handicap_* = published product line (post-blend + overlays)
  spread_home / total_mean / fair_home_ml = DEPRECATED aliases of kei_fair_*

Honesty:
  - Missing model or KEI fields stay null. Never copy one namespace into the other.
  - A research write (line_role=model) recovers the model from BEFORE
    supervised overlay and totals calibration (pre-blend when blend ran).
    Post-overlay / post-cal values are never stamped as the model. If the
    pre-adjustment number cannot be recovered, that key stays null.
  - A research re-sim does not keep a stale existing model stamp — recompute
    or clear.
  - A handicap-role reprice preserves stamped model; if model was never
    stamped it stays empty, not filled from the current KEI line.
  - Pre-blend recovers only keys the blend recorded (spread and/or total).
    ML / win-prob stay unavailable on the model side when blend did not
    record a pre-blend sibling.
"""

from __future__ import annotations

from typing import Any, Dict, Optional, Tuple


_MODEL_MARKET_KEYS = (
    "home_win_prob",
    "away_win_prob",
    "total_mean",
    "spread_home",
    "fair_home_ml",
    "fair_away_ml",
)


def snapshot_markets(markets: Dict[str, Any]) -> Dict[str, Any]:
    """Copy present market keys. Does not invent missing keys."""
    out: Dict[str, Any] = {}
    for key in _MODEL_MARKET_KEYS:
        if key in markets:
            out[key] = markets[key]
    return out


def _coerce_model_markets(raw: Any) -> Optional[Dict[str, Any]]:
    if not isinstance(raw, dict) or not raw:
        return None
    snap = snapshot_markets(raw)
    return snap or None


def _to_float(value: Any) -> Optional[float]:
    if value is None:
        return None
    try:
        out = float(value)
    except (TypeError, ValueError):
        return None
    return out if out == out else None  # NaN check


def pre_blend_model_markets_from_diagnostics(
    projection: Dict[str, Any],
    *,
    handicap_markets: Optional[Dict[str, Any]] = None,
) -> Optional[Dict[str, Any]]:
    """Derive research Model markets from diagnostics.market_blend pre_blend_*.

    Returns None when no pre-blend signal exists. Does not copy KEI keys
    (ML / win-prob / the other of spread|total) onto the model side.
    ``handicap_markets`` is accepted for call-compat and is not copied.
    """
    _ = handicap_markets
    diagnostics = projection.get("diagnostics")
    blend = (
        diagnostics.get("market_blend")
        if isinstance(diagnostics, dict)
        else None
    )
    if not isinstance(blend, dict):
        return None

    model: Dict[str, Any] = {}
    diverged = False

    if blend.get("spread_applied"):
        pre_margin = _to_float(blend.get("pre_blend_margin_mean"))
        if pre_margin is not None:
            # Home spread convention: negative = home favored (same as published).
            model["spread_home"] = round(-pre_margin, 2)
            diverged = True

    if blend.get("total_applied"):
        pre_total = _to_float(blend.get("pre_blend_total_mean"))
        if pre_total is not None:
            model["total_mean"] = round(pre_total, 2)
            diverged = True

    return model if diverged else None


def _diag(projection: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    if not isinstance(projection, dict):
        return {}
    block = projection.get("diagnostics")
    return block if isinstance(block, dict) else {}


def _overlay_block(
    markets: Dict[str, Any],
    projection: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    overlay = markets.get("supervised_overlay") if isinstance(markets, dict) else None
    if isinstance(overlay, dict) and overlay:
        return overlay
    block = _diag(projection).get("supervised_overlay")
    return block if isinstance(block, dict) else {}


def _cal_block(projection: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    cal = _diag(projection).get("totals_calibration")
    if not isinstance(cal, dict):
        return {}
    final = cal.get("final_applied")
    return final if isinstance(final, dict) else cal


def post_sim_adjustments_applied(
    markets: Dict[str, Any],
    projection: Optional[Dict[str, Any]] = None,
) -> bool:
    """True when blend, supervised overlay, or totals calibration ran."""
    blend = _diag(projection).get("market_blend")
    blend = blend if isinstance(blend, dict) else {}
    overlay = _overlay_block(markets, projection)
    cal = _cal_block(projection)
    return bool(
        blend.get("spread_applied")
        or blend.get("total_applied")
        or overlay.get("applied")
        or cal.get("applied")
    )


def recover_research_model_markets(
    markets: Dict[str, Any],
    projection: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Raw model = pre-blend, pre-overlay, pre-cal. Never post-overlay.

    If a key cannot be recovered, it is omitted (null), never copied from KEI.
    Identity with current ``markets`` is allowed only when no blend / overlay
    / calibration has been applied — then the sim output *is* the model.
    """
    model: Dict[str, Any] = {}
    blend = _diag(projection).get("market_blend")
    blend = blend if isinstance(blend, dict) else {}
    overlay = _overlay_block(markets, projection)
    cal = _cal_block(projection)
    pre_overlay = _diag(projection).get("research_pre_overlay_markets")
    pre_overlay = pre_overlay if isinstance(pre_overlay, dict) else {}

    blend_spread = bool(blend.get("spread_applied"))
    blend_total = bool(blend.get("total_applied"))
    overlay_on = bool(overlay.get("applied"))

    from_blend = (
        pre_blend_model_markets_from_diagnostics(
            projection,
            handicap_markets=markets,
        )
        if isinstance(projection, dict)
        else None
    )
    if isinstance(from_blend, dict):
        model.update(from_blend)

    def _fill(key: str, *candidates: Any) -> None:
        if key in model and model[key] is not None:
            return
        for raw in candidates:
            val = _to_float(raw) if key in {"spread_home", "total_mean", "home_win_prob", "away_win_prob"} else raw
            if key in {"fair_home_ml", "fair_away_ml"}:
                if raw is None:
                    continue
                model[key] = raw
                return
            if val is not None:
                model[key] = val
                return

    if not blend_spread:
        _fill(
            "spread_home",
            pre_overlay.get("spread_home"),
            overlay.get("base_spread_home") if overlay_on else None,
        )
    if not blend_total:
        _fill(
            "total_mean",
            pre_overlay.get("total_mean"),
            overlay.get("base_total_mean") if overlay_on else None,
            None if overlay_on else cal.get("base_total") or cal.get("pre_calibration_total"),
        )
    # Blend shifts margins then re-counts wins — no pre-blend win sibling.
    if not blend_spread:
        _fill(
            "home_win_prob",
            pre_overlay.get("home_win_prob"),
            overlay.get("base_home_prob") if overlay_on else None,
        )
        if "home_win_prob" in model and model["home_win_prob"] is not None:
            hp = float(model["home_win_prob"])
            model.setdefault("away_win_prob", round(1.0 - hp, 4) if hp == hp else None)
        _fill("fair_home_ml", pre_overlay.get("fair_home_ml"))
        _fill("fair_away_ml", pre_overlay.get("fair_away_ml"))

    if not post_sim_adjustments_applied(markets, projection):
        return snapshot_markets(markets)

    return model


def resolve_model_markets(
    markets: Dict[str, Any],
    *,
    prior_model_markets: Optional[Dict[str, Any]] = None,
    existing_model_markets: Optional[Dict[str, Any]] = None,
    projection: Optional[Dict[str, Any]] = None,
    identity_fill: bool = True,
    keep_existing: Optional[bool] = None,
) -> Dict[str, Any]:
    """Resolve research model markets.

    Handicap reprice (``keep_existing=True``, ``identity_fill=False``): prior
    / existing stamp only — never copy KEI.

    Research write (``keep_existing=False``): recover pre-overlay / pre-cal
    (and pre-blend when recorded). A stale existing stamp does not survive a
    re-sim. ``identity_fill`` only applies when no post-sim adjustment ran.
    """
    if keep_existing is None:
        keep_existing = not identity_fill
    if keep_existing:
        for candidate in (existing_model_markets, prior_model_markets):
            snap = _coerce_model_markets(candidate)
            if snap is not None:
                return snap
        # Handicap reprice: never recover from current KEI / never identity-fill.
        return {}

    recovered = recover_research_model_markets(markets, projection)
    if recovered:
        return recovered
    if identity_fill and not post_sim_adjustments_applied(markets, projection):
        return snapshot_markets(markets)
    return recovered or {}


def annotate_projection_model_handicap(
    projection: Dict[str, Any],
    *,
    prior_model_markets: Optional[Dict[str, Any]] = None,
    line_role: str = "model",
    as_of: Optional[str] = None,
) -> Dict[str, Any]:
    """Stamp model_markets + handicap_markets onto a projection dict in place.

    line_role:
      - "model": research re-sim → recover pre-overlay/pre-cal (pre-blend when
        recorded). Never stamp post-overlay as the model. A stale existing
        stamp is recomputed or cleared.
      - "handicap": later product-only reprice → preserve prior/existing Model;
        handicap = current published markets.
    """
    markets = projection.get("markets")
    if not isinstance(markets, dict):
        return projection

    existing = projection.get("model_markets")
    if line_role == "handicap":
        model_markets = resolve_model_markets(
            markets,
            prior_model_markets=prior_model_markets,
            existing_model_markets=_coerce_model_markets(existing),
            # Do not re-derive from current blend when preserving handicap role.
            projection=None,
            identity_fill=False,
            keep_existing=True,
        )
    else:
        # Fresh research write: ignore stale existing stamp; recover pre-overlay.
        model_markets = resolve_model_markets(
            markets,
            existing_model_markets=None,
            projection=projection,
            identity_fill=True,
            keep_existing=False,
        )

    handicap_markets = snapshot_markets(markets)
    projection["model_markets"] = model_markets
    projection["handicap_markets"] = handicap_markets
    projection["line_role"] = line_role

    # Explicit pair + deprecated KEI aliases for fair-lines consumers.
    projection["model_spread_home"] = model_markets.get("spread_home")
    projection["model_total_mean"] = model_markets.get("total_mean")
    projection["model_home_win_prob"] = model_markets.get("home_win_prob")
    projection["model_away_win_prob"] = model_markets.get("away_win_prob")
    projection["model_fair_home_ml"] = model_markets.get("fair_home_ml")
    projection["model_fair_away_ml"] = model_markets.get("fair_away_ml")
    projection["model_fair_spread_home"] = model_markets.get("spread_home")
    projection["model_fair_total"] = model_markets.get("total_mean")
    projection["model_fair_home_win_prob"] = model_markets.get("home_win_prob")
    projection["model_fair_away_win_prob"] = model_markets.get("away_win_prob")
    projection["handicap_spread_home"] = handicap_markets.get("spread_home")
    projection["handicap_total_mean"] = handicap_markets.get("total_mean")
    projection["handicap_home_win_prob"] = handicap_markets.get("home_win_prob")
    projection["handicap_away_win_prob"] = handicap_markets.get("away_win_prob")
    projection["handicap_fair_home_ml"] = handicap_markets.get("fair_home_ml")
    projection["handicap_fair_away_ml"] = handicap_markets.get("fair_away_ml")
    projection["kei_fair_spread_home"] = handicap_markets.get("spread_home")
    projection["kei_fair_total"] = handicap_markets.get("total_mean")
    projection["kei_fair_home_ml"] = handicap_markets.get("fair_home_ml")
    projection["kei_fair_away_ml"] = handicap_markets.get("fair_away_ml")
    projection["kei_fair_home_win_prob"] = handicap_markets.get("home_win_prob")
    projection["kei_fair_away_win_prob"] = handicap_markets.get("away_win_prob")

    if line_role == "model":
        from src.services.nfl_adjustment_ledger import (
            provenance_timestamp,
            stamp_research_fair_ledger,
        )

        audit = projection.get("audit") if isinstance(projection.get("audit"), dict) else {}
        ts = provenance_timestamp(
            as_of,
            audit.get("projection_created_at"),
            (_diag(projection).get("fair_ledger") or {}).get("timestamp")
            if isinstance(_diag(projection).get("fair_ledger"), dict)
            else None,
        )
        stamp_research_fair_ledger(
            projection,
            model_markets=model_markets,
            handicap_markets=handicap_markets,
            timestamp=ts,
        )
    return projection


def extract_model_markets_from_projection(
    projection: Any,
) -> Optional[Dict[str, Any]]:
    """Pull model_markets from projection JSON (stamped or pre-blend fallback)."""
    if isinstance(projection, str):
        try:
            import json

            projection = json.loads(projection)
        except Exception:
            return None
    if not isinstance(projection, dict):
        return None

    stamped = _coerce_model_markets(projection.get("model_markets"))
    if stamped is not None:
        return stamped

    markets = projection.get("markets")
    if not isinstance(markets, dict):
        markets = {}
    return pre_blend_model_markets_from_diagnostics(
        projection,
        handicap_markets=markets,
    )


def extract_handicap_markets_from_projection(
    projection: Any,
    *,
    fallback_spread: Any = None,
    fallback_total: Any = None,
    fallback_home_win_prob: Any = None,
    fallback_away_win_prob: Any = None,
    fallback_fair_home_ml: Any = None,
    fallback_fair_away_ml: Any = None,
) -> Dict[str, Any]:
    """Handicap = stamped handicap_markets, else published markets/columns."""
    if isinstance(projection, str):
        try:
            import json

            projection = json.loads(projection)
        except Exception:
            projection = None

    if isinstance(projection, dict):
        stamped = _coerce_model_markets(projection.get("handicap_markets"))
        if stamped is not None:
            return stamped
        markets = projection.get("markets")
        if isinstance(markets, dict) and markets:
            return snapshot_markets(markets)

    out: Dict[str, Any] = {}
    if fallback_spread is not None:
        out["spread_home"] = fallback_spread
    if fallback_total is not None:
        out["total_mean"] = fallback_total
    if fallback_home_win_prob is not None:
        out["home_win_prob"] = fallback_home_win_prob
    if fallback_away_win_prob is not None:
        out["away_win_prob"] = fallback_away_win_prob
    if fallback_fair_home_ml is not None:
        out["fair_home_ml"] = fallback_fair_home_ml
    if fallback_fair_away_ml is not None:
        out["fair_away_ml"] = fallback_fair_away_ml
    return out


def resolve_model_and_handicap(
    *,
    projection: Any = None,
    spread_home: Any = None,
    total_mean: Any = None,
    home_win_prob: Any = None,
    away_win_prob: Any = None,
    fair_home_ml: Any = None,
    fair_away_ml: Any = None,
) -> Tuple[Dict[str, Any], Dict[str, Any]]:
    """Resolve (model, handicap). Missing model stays empty — never copy KEI."""
    handicap = extract_handicap_markets_from_projection(
        projection,
        fallback_spread=spread_home,
        fallback_total=total_mean,
        fallback_home_win_prob=home_win_prob,
        fallback_away_win_prob=away_win_prob,
        fallback_fair_home_ml=fair_home_ml,
        fallback_fair_away_ml=fair_away_ml,
    )
    # Prefer published columns when present (authoritative product line).
    if spread_home is not None:
        handicap["spread_home"] = spread_home
    if total_mean is not None:
        handicap["total_mean"] = total_mean
    if home_win_prob is not None:
        handicap["home_win_prob"] = home_win_prob
    if away_win_prob is not None:
        handicap["away_win_prob"] = away_win_prob
    if fair_home_ml is not None:
        handicap["fair_home_ml"] = fair_home_ml
    if fair_away_ml is not None:
        handicap["fair_away_ml"] = fair_away_ml

    model = extract_model_markets_from_projection(projection)
    if model is None:
        model = {}
    return model, handicap


def fair_lines_deprecated_kei_aliases(
    *,
    spread_home: Any,
    total_mean: Any,
    home_win_prob: Any,
    away_win_prob: Any,
    fair_home_ml: Any,
    fair_away_ml: Any,
) -> Dict[str, Any]:
    """Route serializer for deprecated top-level KEI aliases (nfl.py ~4402).

    These are kei_fair_* under the old names. Never model.
    """
    return {
        "home_win_prob": round(home_win_prob, 4) if home_win_prob is not None else None,
        "away_win_prob": round(away_win_prob, 4) if away_win_prob is not None else None,
        "spread_home": round(spread_home, 2) if spread_home is not None else None,
        "total_mean": round(total_mean, 2) if total_mean is not None else None,
        "fair_home_ml": fair_home_ml,
        "fair_away_ml": fair_away_ml,
    }


def fair_lines_model_handicap_fields(
    *,
    model: Dict[str, Any],
    handicap: Dict[str, Any],
) -> Dict[str, Any]:
    """Extra fair-lines payload fields (model_* + kei_fair_* + deprecated aliases).

    Missing model keys stay None. Never copy handicap into model.
    """
    h_spread = handicap.get("spread_home")
    h_total = handicap.get("total_mean")
    h_home_wp = handicap.get("home_win_prob")
    h_away_wp = handicap.get("away_win_prob")
    h_home_ml = handicap.get("fair_home_ml")
    h_away_ml = handicap.get("fair_away_ml")
    m_spread = model.get("spread_home")
    m_total = model.get("total_mean")
    m_home_wp = model.get("home_win_prob")
    m_away_wp = model.get("away_win_prob")
    m_home_ml = model.get("fair_home_ml")
    m_away_ml = model.get("fair_away_ml")

    both_spread = m_spread is not None and h_spread is not None
    both_total = m_total is not None and h_total is not None
    model_equals_kei = bool(
        both_spread
        and both_total
        and _to_float(m_spread) == _to_float(h_spread)
        and _to_float(m_total) == _to_float(h_total)
    )

    return {
        "handicap_spread_home": h_spread,
        "handicap_total_mean": h_total,
        "handicap_home_win_prob": h_home_wp,
        "handicap_away_win_prob": h_away_wp,
        "handicap_fair_home_ml": h_home_ml,
        "handicap_fair_away_ml": h_away_ml,
        "model_spread_home": m_spread,
        "model_total_mean": m_total,
        "model_home_win_prob": m_home_wp,
        "model_away_win_prob": m_away_wp,
        "model_fair_home_ml": m_home_ml,
        "model_fair_away_ml": m_away_ml,
        "model_fair_spread_home": m_spread,
        "model_fair_total": m_total,
        "model_fair_home_win_prob": m_home_wp,
        "model_fair_away_win_prob": m_away_wp,
        "kei_fair_spread_home": h_spread,
        "kei_fair_total": h_total,
        "kei_fair_home_ml": h_home_ml,
        "kei_fair_away_ml": h_away_ml,
        "kei_fair_home_win_prob": h_home_wp,
        "kei_fair_away_win_prob": h_away_wp,
        "model_equals_kei": model_equals_kei,
    }


def extract_prior_model_markets(row: Any) -> Optional[Dict[str, Any]]:
    """Pull model_markets from a prior nfl projection row / mapping.

    Used by injury→KEI handicap reprices so Model research fair stays frozen.
    """
    if row is None:
        return None
    mapping = dict(row._mapping) if hasattr(row, "_mapping") else dict(row)
    proj = mapping.get("projection")
    if isinstance(proj, str):
        try:
            import json

            proj = json.loads(proj)
        except Exception:
            proj = None
    if isinstance(proj, dict):
        stamped = extract_model_markets_from_projection(proj)
        if stamped is not None:
            return stamped
    # Direct model_markets on the row itself (fixture / in-memory).
    direct = _coerce_model_markets(mapping.get("model_markets"))
    if direct is not None:
        return direct
    if isinstance(mapping.get("markets"), dict):
        return extract_model_markets_from_projection(mapping)
    return None

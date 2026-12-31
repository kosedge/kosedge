"""Append-only T3 fair-adjustment ledger.

Each entry is ``(timestamp, source, reason, magnitude, before, after)``.
Optional ``market`` is ``spread`` | ``total`` | ``ml``.

Convention
----------
- spread: home-perspective points (negative = home favored)
- total: points
- ml: home win probability
- framework ``margin_points`` convert to spread via ``magnitude = -margin``

Invariant (enforced at emit): ``sum(magnitude) == adjusted - raw``
within ``LEDGER_TOL`` (matches stored 2-dp lines / 4-dp probs).

Timestamps come from input/provenance time. Never wall clock. Never a
fixed constant. ``considered_not_applied`` rows do not receive ledger fields.

This module does not change spread/total math.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Mapping, MutableMapping, Optional, Sequence

LEDGER_FIELDS = ("timestamp", "source", "reason", "magnitude", "before", "after")
LEDGER_MARKETS = ("spread", "total", "ml")
# Stored lines are 2 decimal points; win probs 4. Fail closed outside that.
LEDGER_TOL = 0.01
LEDGER_TOL_ML = 1e-4
LEDGER_STATUS_OK = "ok"
LEDGER_STATUS_UNKNOWN = "unknown"
LEDGER_STATUS_UNAVAILABLE = "unavailable"
LEDGER_STATUS_PROVENANCE_MISSING = "provenance_missing"
LEDGER_STATUS_MODEL_UNAVAILABLE = "model_unavailable"
LEDGER_STATUS_INVARIANT_FAILED = "ledger_invariant_failed"
CUSTOMER_LEDGER_KEYS = ("fair_ledger", "fair_ledger_ok", "ledger_status")
_STATUS_RANK = {
    LEDGER_STATUS_OK: 0,
    LEDGER_STATUS_UNKNOWN: 1,
    LEDGER_STATUS_UNAVAILABLE: 1,
    LEDGER_STATUS_PROVENANCE_MISSING: 1,
    LEDGER_STATUS_MODEL_UNAVAILABLE: 1,
    LEDGER_STATUS_INVARIANT_FAILED: 2,
}
_FAIL_CLOSED_STATUSES = frozenset(
    {
        LEDGER_STATUS_UNKNOWN,
        LEDGER_STATUS_UNAVAILABLE,
        LEDGER_STATUS_PROVENANCE_MISSING,
        LEDGER_STATUS_INVARIANT_FAILED,
    }
)


class LedgerInvariantError(ValueError):
    """Chain does not reconstruct KEI from raw. Fail closed — do not emit it."""


def provenance_timestamp(*candidates: Any) -> Optional[str]:
    """First parseable ISO-8601 among *candidates*. No wall-clock fallback."""
    for raw in candidates:
        if raw is None or raw == "":
            continue
        if isinstance(raw, datetime):
            dt = raw
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            return (
                dt.astimezone(timezone.utc)
                .replace(microsecond=0)
                .isoformat()
                .replace("+00:00", "Z")
            )
        text = str(raw).strip()
        if not text:
            continue
        try:
            datetime.fromisoformat(text.replace("Z", "+00:00"))
        except ValueError:
            continue
        return text.replace("+00:00", "Z") if text.endswith("+00:00") else text
    return None


def resolve_nfl_ledger_as_of(*captured: Any) -> Optional[str]:
    """First parseable captured snapshot ISO. Never now(), never kickoff.

    Callers pass odds / injury / input-pack timestamps the run consumed.
    Kickoff, start_time, and wall clock must not be in *captured*.
    """
    return provenance_timestamp(*captured)


def _mapping_first(obj: Any, *keys: str) -> Any:
    if not isinstance(obj, Mapping):
        return None
    for key in keys:
        val = obj.get(key)
        if val not in (None, ""):
            return val
    return None


def nfl_ledger_as_of_from_run_inputs(
    *,
    matchup_pack: Any = None,
    injury_nowcast: Any = None,
    weather_payload: Any = None,
    market_lines: Any = None,
) -> Optional[str]:
    """Captured snapshot as_of the run consumed. Same candidate list as tasks.

    Never now(), never kickoff, never weather TTL ``as_of`` (cache write clock),
    never weather ``fetched_at`` (HTTP fetch clock), never forecast
    ``valid_at`` (kickoff hour). Weather contributes only ``provider_as_of``
    (provider issue / generation time). Missing captured time → None →
    ``ledger_status=provenance_missing``. Backfills with no captured snapshot
    also return None (do not backdate).
    """
    injury = injury_nowcast if isinstance(injury_nowcast, Mapping) else {}
    home = injury.get("home") if isinstance(injury.get("home"), Mapping) else {}
    away = injury.get("away") if isinstance(injury.get("away"), Mapping) else {}
    return resolve_nfl_ledger_as_of(
        _mapping_first(market_lines, "captured_at", "as_of"),
        _mapping_first(injury, "as_of", "captured_at", "fetched_at"),
        _mapping_first(home, "as_of", "captured_at", "fetched_at"),
        _mapping_first(away, "as_of", "captured_at", "fetched_at"),
        _mapping_first(matchup_pack, "as_of", "captured_at"),
        # Weather fetch clock (fetched_at / TTL as_of) is not ledger provenance.
        _mapping_first(weather_payload, "provider_as_of"),
    )


def ledger_entry(
    *,
    source: str,
    reason: str,
    magnitude: float,
    before: float,
    after: Optional[float] = None,
    timestamp: Optional[str] = None,
    market: Optional[str] = None,
) -> dict[str, Any]:
    mag = float(magnitude)
    before_f = float(before)
    after_f = float(after) if after is not None else before_f + mag
    out: dict[str, Any] = {
        "timestamp": timestamp,
        "source": str(source),
        "reason": str(reason),
        "magnitude": mag,
        "before": before_f,
        "after": after_f,
    }
    if market:
        out["market"] = str(market)
    return out


def append_ledger(
    store: Optional[list[Mapping[str, Any]]],
    entry: Mapping[str, Any],
) -> list[dict[str, Any]]:
    """Return a new list: existing entries plus ``entry`` (never overwrite)."""
    out: list[dict[str, Any]] = [dict(e) for e in (store or [])]
    out.append(dict(entry))
    return out


def _tol_for_market(market: Optional[str]) -> float:
    if market == "ml":
        return LEDGER_TOL_ML
    return LEDGER_TOL


def _require_iso_timestamp(raw: Any) -> str:
    ts = provenance_timestamp(raw)
    if not ts:
        raise LedgerInvariantError("fair ledger row missing ISO provenance timestamp")
    return ts


def assert_chain_invariant(
    entries: Sequence[Mapping[str, Any]],
    *,
    raw: float,
    adjusted: float,
    market: Optional[str] = None,
    tol: Optional[float] = None,
) -> None:
    """Raise LedgerInvariantError unless sum(magnitudes) == adjusted - raw.

    Missing timestamp, before, or after is a failure — never skip.
    """
    width = float(tol) if tol is not None else _tol_for_market(market)
    if raw != raw or adjusted != adjusted:
        raise LedgerInvariantError("fair ledger raw/adjusted must be finite")
    attributed = 0.0
    for i, entry in enumerate(entries):
        _require_iso_timestamp(entry.get("timestamp"))
        before = entry.get("before")
        after = entry.get("after")
        mag = entry.get("magnitude")
        if before is None or after is None or mag is None:
            raise LedgerInvariantError(
                f"fair ledger row {i} missing before/after/magnitude "
                f"(before={before!r} after={after!r} magnitude={mag!r})"
            )
        try:
            before_f = float(before)
            after_f = float(after)
            mag_f = float(mag)
        except (TypeError, ValueError) as exc:
            raise LedgerInvariantError(
                f"fair ledger row {i} non-numeric before/after/magnitude"
            ) from exc
        attributed += mag_f
        if abs(after_f - (before_f + mag_f)) > width:
            raise LedgerInvariantError(
                f"fair ledger row {i} after != before + magnitude"
            )
    delta = float(adjusted) - float(raw)
    if abs(attributed - delta) > width:
        raise LedgerInvariantError(
            f"fair ledger invariant failed market={market!r}: "
            f"sum(magnitudes)={attributed!r} != adjusted-raw={delta!r} "
            f"(raw={raw!r} adjusted={adjusted!r} tol={width})"
        )
    if entries:
        first_before = float(entries[0]["before"])
        last_after = float(entries[-1]["after"])
        if abs(first_before - float(raw)) > width:
            raise LedgerInvariantError(
                f"fair ledger must start at raw model ({raw!r}), not {first_before!r}"
            )
        if abs(last_after - float(adjusted)) > width:
            raise LedgerInvariantError(
                f"fair ledger must end at published KEI ({adjusted!r}), not {last_after!r}"
            )


def merge_ledger_status(current: Optional[str], incoming: str) -> str:
    """Keep the more severe status (ok < unavailable family < invariant_failed)."""
    cur = current or LEDGER_STATUS_OK
    if _STATUS_RANK.get(incoming, 0) >= _STATUS_RANK.get(cur, 0):
        return incoming
    return cur


def scrub_customer_ledger_fields(row: Optional[MutableMapping[str, Any]]) -> None:
    """Drop internal ledger keys from a customer-facing payload (N5)."""
    if not isinstance(row, dict):
        return
    for key in CUSTOMER_LEDGER_KEYS:
        row.pop(key, None)


def consume_fair_ledger_fail_closed(
    projection: Optional[MutableMapping[str, Any]] = None,
    *,
    kei_reprice: Optional[MutableMapping[str, Any]] = None,
) -> dict[str, Any]:
    """Per-row fail closed. Never raises. Does not abort a slate.

    Missing ledger: ``ledger_status=unavailable`` (never ``ok``).

    On failure: FLAG the stored audit record and keep ``by_market`` (N4).
    Customer-facing serialization scrubs ledger keys separately (N5).

    When the model is missing: ``ledger_status=model_unavailable`` — the
    chain is not started from KEI.
    """
    store = projection if isinstance(projection, dict) else {}
    ledger = store.get("fair_ledger")
    has_blob = isinstance(ledger, dict)
    if not has_blob:
        diag = store.get("diagnostics")
        ledger = diag.get("fair_ledger") if isinstance(diag, dict) else None
        has_blob = isinstance(ledger, dict)
    ledger = ledger if isinstance(ledger, dict) else {}

    if not has_blob:
        # N4: still record a failed kei_reprice on the stored audit.
        status = LEDGER_STATUS_UNAVAILABLE
        if kei_reprice and kei_reprice.get("fair_ledger_ok") is False:
            status = merge_ledger_status(status, LEDGER_STATUS_INVARIANT_FAILED)
            kei_reprice["fair_ledger_ok"] = False
            kei_reprice["ledger_status"] = status
        if isinstance(kei_reprice, dict):
            audit = store.get("audit")
            if not isinstance(audit, dict):
                audit = {}
                store["audit"] = audit
            audit["kei_reprice"] = dict(kei_reprice)
        store["ledger_status"] = status
        store["fair_ledger_ok"] = False
        return {
            "fair_ledger_ok": False,
            "ledger_status": status,
            "fair_ledger": None,
            "reason": status,
        }

    known_status = set(_STATUS_RANK)
    if ledger.get("ledger_status"):
        status = str(ledger.get("ledger_status"))
        if status not in known_status:
            # Unrecognized status ⇒ unknown, never ok (N3).
            status = LEDGER_STATUS_UNKNOWN
    elif ledger.get("fair_ledger_ok") is False:
        status = LEDGER_STATUS_INVARIANT_FAILED
    else:
        # Missing status is unknown — never coerce fair_ledger_ok True to ok.
        status = LEDGER_STATUS_UNKNOWN
    if kei_reprice and kei_reprice.get("fair_ledger_ok") is False:
        status = merge_ledger_status(status, LEDGER_STATUS_INVARIANT_FAILED)
    ok = (
        status not in _FAIL_CLOSED_STATUSES
        and ledger.get("fair_ledger_ok") is not False
    )
    if kei_reprice and kei_reprice.get("fair_ledger_ok") is False:
        ok = False
        status = merge_ledger_status(status, LEDGER_STATUS_INVARIANT_FAILED)

    if not ok:
        if status not in _FAIL_CLOSED_STATUSES:
            status = LEDGER_STATUS_INVARIANT_FAILED
        ledger["fair_ledger_ok"] = False
        ledger["ledger_status"] = status
        ledger["fair_ledger_error"] = ledger.get("fair_ledger_error") or status
        if isinstance(store.get("fair_ledger"), dict):
            store["fair_ledger"] = ledger
        diag = store.get("diagnostics")
        if isinstance(diag, dict) and isinstance(diag.get("fair_ledger"), dict):
            diag["fair_ledger"] = ledger
        if isinstance(kei_reprice, dict):
            kei_reprice["fair_ledger_ok"] = False
            kei_reprice["ledger_status"] = status
        store["ledger_status"] = status
        store["fair_ledger_ok"] = False
        return {
            "fair_ledger_ok": False,
            "ledger_status": status,
            "fair_ledger": dict(ledger),
            "reason": status,
        }

    if status == LEDGER_STATUS_MODEL_UNAVAILABLE:
        store["ledger_status"] = LEDGER_STATUS_MODEL_UNAVAILABLE
        store["fair_ledger_ok"] = True
        return {
            "fair_ledger_ok": True,
            "ledger_status": LEDGER_STATUS_MODEL_UNAVAILABLE,
            "fair_ledger": dict(ledger) if ledger else None,
            "reason": LEDGER_STATUS_MODEL_UNAVAILABLE,
        }

    store["ledger_status"] = LEDGER_STATUS_OK
    store["fair_ledger_ok"] = True
    return {
        "fair_ledger_ok": True,
        "ledger_status": LEDGER_STATUS_OK,
        "fair_ledger": dict(ledger) if ledger else None,
        "reason": None,
    }


def emit_chain_or_flag(
    store: MutableMapping[str, Any],
    *,
    key: str,
    entries: Sequence[Mapping[str, Any]],
    raw: float,
    adjusted: float,
    market: Optional[str] = None,
) -> bool:
    """Attach *entries* under *key* when the invariant holds; else flag and omit.

    Fail closed: a lying chain is never stored. Returns True iff attached.
    """
    try:
        assert_chain_invariant(entries, raw=raw, adjusted=adjusted, market=market)
    except LedgerInvariantError:
        store["fair_ledger_ok"] = False
        store["fair_ledger_error"] = (
            f"{market or key}: sum(magnitudes) != KEI - raw"
        )
        return False
    store[key] = [dict(e) for e in entries]
    store.setdefault("fair_ledger_ok", True)
    return True


def stamp_contribution_ledger(
    contributions: MutableMapping[str, Any],
    *,
    timestamp: Optional[str] = None,
    magnitude_key: str = "margin_points",
    reason_key: str = "notes",
    orientation: str = "spread",
) -> None:
    """Stamp running before/after onto framework factor_contributions.

    ``orientation="spread"`` converts margin-points to home-spread
    (``magnitude = -margin``). Raw start is 0 (model-construction
    decomposition, not the model→KEI chain).
    """
    running = 0.0
    ts = provenance_timestamp(timestamp)
    if not ts:
        for block in contributions.values():
            if isinstance(block, dict) and block.get("applied") is False:
                for field in LEDGER_FIELDS:
                    block.pop(field, None)
        return
    for name, block in contributions.items():
        if not isinstance(block, dict):
            continue
        if block.get("applied") is False:
            for field in LEDGER_FIELDS:
                block.pop(field, None)
            continue
        mag_raw = float(block.get(magnitude_key) or 0.0)
        mag = -mag_raw if orientation == "spread" else mag_raw
        before = running
        after = before + mag
        block["timestamp"] = ts
        block["source"] = str(name)
        block["reason"] = str(block.get(reason_key) or name)
        block["magnitude"] = mag
        block["before"] = before
        block["after"] = after
        block["market"] = "spread" if orientation == "spread" else orientation
        running = after


def stamp_running_logs(
    logs: Sequence[Any],
    *,
    raw: float = 0.0,
    timestamp: Optional[str] = None,
    magnitude_attr: str = "spread_pts",
    market: str = "spread",
) -> float:
    """Stamp timestamp/before/after/magnitude on applied FactorLog-like objects.

    Rows with ``applied is False`` (considered_not_applied) get no ledger
    fields. Returns the running total after the last applied log.
    """
    running = float(raw)
    ts = provenance_timestamp(timestamp)
    for log in logs:
        if getattr(log, "applied", True) is False:
            for field in ("timestamp", "before", "after", "magnitude"):
                if hasattr(log, field):
                    setattr(log, field, None)
            continue
        mag = float(getattr(log, magnitude_attr, 0.0) or 0.0)
        setattr(log, "timestamp", getattr(log, "timestamp", None) or ts)
        if not getattr(log, "source", None):
            setattr(log, "source", getattr(log, "factor", "") or "unknown")
        setattr(log, "magnitude", mag)
        setattr(log, "before", running)
        setattr(log, "after", running + mag)
        if hasattr(log, "market"):
            setattr(log, "market", market)
        running = running + mag
    return running


_LEDGER_ONLY_FIELDS = ("timestamp", "before", "after", "magnitude")


def strip_ledger_fields(blob: MutableMapping[str, Any]) -> None:
    """Remove T3 extras. Keep native factor fields (factor, reason, spread_pts)."""
    for field in _LEDGER_ONLY_FIELDS:
        blob.pop(field, None)


def _to_float(value: Any) -> Optional[float]:
    if value is None:
        return None
    try:
        out = float(value)
    except (TypeError, ValueError):
        return None
    return out if out == out else None


def build_model_to_kei_chain(
    *,
    market: str,
    raw: float,
    kei: float,
    projection: Mapping[str, Any],
    timestamp: Optional[str],
) -> list[dict[str, Any]]:
    """One market's chain from raw model to published KEI (research write).

    Steps, when applied: market blend → supervised overlay → totals
    calibration. Injury / Week-1 append later. Does not include framework
    construction rows (those decompose the raw model from 0).
    """
    diagnostics = projection.get("diagnostics")
    diagnostics = diagnostics if isinstance(diagnostics, dict) else {}
    markets = projection.get("markets")
    markets = markets if isinstance(markets, dict) else {}
    blend = diagnostics.get("market_blend")
    blend = blend if isinstance(blend, dict) else {}
    overlay = markets.get("supervised_overlay")
    if not isinstance(overlay, dict):
        overlay = diagnostics.get("supervised_overlay")
    overlay = overlay if isinstance(overlay, dict) else {}
    pre_overlay = diagnostics.get("research_pre_overlay_markets")
    pre_overlay = pre_overlay if isinstance(pre_overlay, dict) else {}
    post_overlay = diagnostics.get("research_post_overlay_markets")
    post_overlay = post_overlay if isinstance(post_overlay, dict) else {}
    cal = diagnostics.get("totals_calibration")
    cal = cal if isinstance(cal, dict) else {}
    final_cal = cal.get("final_applied") if isinstance(cal.get("final_applied"), dict) else cal

    entries: list[dict[str, Any]] = []
    running = float(raw)

    def _step(source: str, reason: str, after: Any) -> None:
        nonlocal running
        after_f = _to_float(after)
        if after_f is None:
            return
        mag = after_f - running
        entries.append(
            ledger_entry(
                source=source,
                reason=reason,
                magnitude=mag,
                before=running,
                after=after_f,
                timestamp=timestamp,
                market=market,
            )
        )
        running = after_f

    if market not in LEDGER_MARKETS:
        raise ValueError(f"unknown fair ledger market {market!r}")
    if market == "spread":
        if blend.get("spread_applied"):
            post = _to_float(blend.get("post_blend_margin_mean"))
            if post is not None:
                _step("market_blend", "market blend spread", -post)
        if overlay.get("applied"):
            after_ov = post_overlay.get("spread_home")
            if after_ov is None:
                after_ov = markets.get("spread_home")
            _step("supervised_overlay", "supervised overlay spread", after_ov)
    elif market == "total":
        if blend.get("total_applied"):
            _step(
                "market_blend",
                "market blend total",
                blend.get("post_blend_total_mean"),
            )
        if overlay.get("applied"):
            after_ov = post_overlay.get("total_mean")
            if after_ov is None:
                after_ov = overlay.get("base_total_mean")
                # Overlay output is the blend of base and supervised; if we
                # only have current markets and cal has not yet been applied
                # in this snapshot, current total is post-overlay.
                if _to_float(after_ov) is not None and overlay.get("total_weight") is not None:
                    w = float(overlay.get("total_weight") or 0.0)
                    sup = _to_float(overlay.get("supervised_total_mean"))
                    base = _to_float(overlay.get("base_total_mean"))
                    if sup is not None and base is not None:
                        after_ov = (1.0 - w) * base + w * sup
            if after_ov is None:
                after_ov = markets.get("total_mean")
            _step("supervised_overlay", "supervised overlay total", after_ov)
        cal_applied = bool(final_cal.get("applied"))
        if cal_applied:
            _step(
                "totals_calibration",
                "totals calibration",
                final_cal.get("calibrated_total") or markets.get("total_mean"),
            )
    elif market == "ml":
        if overlay.get("applied"):
            after_ov = post_overlay.get("home_win_prob")
            if after_ov is None:
                after_ov = markets.get("home_win_prob")
            _step("supervised_overlay", "supervised overlay win prob", after_ov)

    if not entries:
        if abs(float(kei) - float(raw)) <= _tol_for_market(market):
            return []
        # Unexplained gap with no attributed steps — fail closed.
        raise LedgerInvariantError(
            f"no attributed steps for market={market!r} but KEI {kei!r} != raw {raw!r}"
        )
    assert_chain_invariant(entries, raw=raw, adjusted=kei, market=market)
    return entries


def stamp_research_fair_ledger(
    projection: MutableMapping[str, Any],
    *,
    model_markets: Mapping[str, Any],
    handicap_markets: Mapping[str, Any],
    timestamp: Optional[str],
) -> None:
    """Replace the model→KEI chain on a research write (re-sim clears stale)."""
    diagnostics = projection.get("diagnostics")
    if not isinstance(diagnostics, dict):
        diagnostics = {}
        projection["diagnostics"] = diagnostics
    ts = provenance_timestamp(timestamp)
    ledger: dict[str, Any] = {
        "fair_ledger_ok": True,
        "ledger_status": LEDGER_STATUS_OK,
        "as_of": ts,
    }
    pairs = (
        ("spread", "spread_home", "spread_home"),
        ("total", "total_mean", "total_mean"),
        ("ml", "home_win_prob", "home_win_prob"),
    )
    chains: dict[str, list[dict[str, Any]]] = {}
    saw_model = False
    for market, model_key, kei_key in pairs:
        raw = _to_float(model_markets.get(model_key))
        kei = _to_float(handicap_markets.get(kei_key))
        if raw is None:
            continue
        saw_model = True
        if kei is None:
            continue
        try:
            if not ts:
                raise LedgerInvariantError("provenance_missing")
            chain = build_model_to_kei_chain(
                market=market,
                raw=raw,
                kei=kei,
                projection=projection,
                timestamp=ts,
            )
        except LedgerInvariantError as exc:
            ledger["fair_ledger_ok"] = False
            err = str(exc)
            ledger["ledger_status"] = (
                LEDGER_STATUS_PROVENANCE_MISSING
                if err == "provenance_missing" or not ts
                else LEDGER_STATUS_INVARIANT_FAILED
            )
            ledger["fair_ledger_error"] = err
            continue
        if chain:
            chains[market] = chain
    if not saw_model:
        ledger["ledger_status"] = merge_ledger_status(
            ledger.get("ledger_status"), LEDGER_STATUS_MODEL_UNAVAILABLE
        )
    ledger["by_market"] = chains
    diagnostics["fair_ledger"] = ledger
    projection["fair_ledger"] = ledger
    projection["ledger_status"] = ledger["ledger_status"]
    projection["fair_ledger_ok"] = ledger["fair_ledger_ok"]

"""Append-only T3 fair-adjustment ledger.

Each entry is ``(timestamp, source, reason, magnitude, before, after)``.
Invariant (enforced in tests): ``sum(magnitude) == adjusted - raw``.

This module is plumbing only — it does not change spread/total math.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Iterable, Mapping, MutableMapping, Optional, Sequence

LEDGER_FIELDS = ("timestamp", "source", "reason", "magnitude", "before", "after")

# Remat-pure paths (framework / rest-weather) use a stable ISO so the same
# card always emits the same ledger. Event paths (injury reprice) use utc_now.
REMAT_LEDGER_TS = "2024-01-01T00:00:00Z"


def utc_now_iso() -> str:
    return (
        datetime.now(timezone.utc)
        .replace(microsecond=0)
        .isoformat()
        .replace("+00:00", "Z")
    )


def ledger_entry(
    *,
    source: str,
    reason: str,
    magnitude: float,
    before: float,
    after: Optional[float] = None,
    timestamp: Optional[str] = None,
) -> dict[str, Any]:
    mag = float(magnitude)
    before_f = float(before)
    after_f = float(after) if after is not None else before_f + mag
    return {
        "timestamp": timestamp or utc_now_iso(),
        "source": str(source),
        "reason": str(reason),
        "magnitude": mag,
        "before": before_f,
        "after": after_f,
    }


def append_ledger(
    store: Optional[list[Mapping[str, Any]]],
    entry: Mapping[str, Any],
) -> list[dict[str, Any]]:
    """Return a new list: existing entries plus ``entry`` (never overwrite)."""
    out: list[dict[str, Any]] = [dict(e) for e in (store or [])]
    out.append(dict(entry))
    return out


def stamp_contribution_ledger(
    contributions: MutableMapping[str, Any],
    *,
    timestamp: str = REMAT_LEDGER_TS,
    magnitude_key: str = "margin_points",
    reason_key: str = "notes",
) -> None:
    """Stamp running before/after onto framework factor_contributions (raw=0)."""
    running = 0.0
    for name, block in contributions.items():
        if not isinstance(block, dict):
            continue
        mag = float(block.get(magnitude_key) or 0.0)
        before = running
        after = before + mag
        block["timestamp"] = timestamp
        block["source"] = str(name)
        block["reason"] = str(block.get(reason_key) or name)
        block["before"] = round(before, 4)
        block["after"] = round(after, 4)
        running = after


def stamp_running_logs(
    logs: Sequence[Any],
    *,
    raw: float = 0.0,
    timestamp: str = REMAT_LEDGER_TS,
    magnitude_attr: str = "spread_pts",
) -> float:
    """Stamp timestamp/before/after/magnitude on FactorLog-like objects.

    Returns the running total after the last log (raw + sum(magnitudes)).
    """
    running = float(raw)
    ts = timestamp
    for log in logs:
        mag = float(getattr(log, magnitude_attr, 0.0) or 0.0)
        setattr(log, "timestamp", getattr(log, "timestamp", None) or ts)
        if not getattr(log, "source", None):
            setattr(log, "source", getattr(log, "factor", "") or "unknown")
        setattr(log, "magnitude", mag)
        setattr(log, "before", running)
        setattr(log, "after", running + mag)
        running = running + mag
    return running

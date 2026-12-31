"""Week 1 REG KEI reprice — desk factors on top of frozen Model.

Doctrine
--------
- Model = research fair (stable). This module never mutates Model markets.
- KEI = Model + Gate B adjustments (injury / QB confirmation / rest-travel).
- Edge / Tag = KEI vs market only.
- Identity fallback when Model/spread is missing.
- Week 1 REG 2026 only. Other weeks/slates pass through unchanged.

V1 handicap-overlay cert (2026-09-16)
-------------------------------------
``apply_week1_kei_reprice`` is **library / ops-table only**. Publish assemblers
(fair-lines, survivor KEI win%) must use
``apply_week1_kei_reprice_for_published_fair``, which is a hard fail-closed
identity. Week 1 KEI cannot write handicap columns that drive published
fair/edge. Coming soon / env flags cannot unlock the mix.

SoT
---
QB1 / injury names come from the packaged depth chart (#220), not a second map.
OL injuries live in pack ``ol_roles``; defense in ``defense_roles``;
skill injuries on pack rows.

Honesty
-------
- Weather: indoor → not applied; outdoor uses a real forecast (Open-Meteo / desk
  obs) when in horizon. Never climatology. Never invent stadium weather.
- Refs: apply only from a Week 1 crew pack. Empty pack → "ref not applied".
- Open QB competition: wider uncertainty / lower confidence — not a fake spread lock.
- Do not restack a factor already inside the frozen model snapshot.
"""

from __future__ import annotations

import json
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, List, Mapping, Optional, Sequence, Tuple
from zoneinfo import ZoneInfo

from src.services.nfl_injury_kei_cadence import DEFAULT_IMPACT_POINTS
from src.services.nfl_rest_weather_game_card import (
    apply_rest_weather_game_card,
    parse_game_card,
)
from src.services.nfl_unit_shock_table import (
    collect_shock_table_v1,
    row_covered_by_shock_table,
)

# ---------------------------------------------------------------------------
# Caps / scope
# ---------------------------------------------------------------------------

SCOPE_SEASON = 2026
SCOPE_WEEK = 1
SPREAD_CAP = 4.0
TOTAL_CAP = 2.0
TEAM_INJURY_SPREAD_CAP = 1.5
WEATHER_TOTAL_CAP = 1.5
REF_TOTAL_CAP = 0.5
# Wind/cold/precip bands — totals first; weather does not move the spread.
WIND_BAND_MPH = 20.0
WIND_EXTREME_MPH = 25.0
COLD_BAND_F = 20.0
PRECIP_BAND_MM = 2.0

# Timezone hours west of ET. Cross-country = |delta| >= 3.
_PACIFIC = frozenset({"SEA", "SF", "LA", "LAR", "LAC", "ARI", "LV"})
_MOUNTAIN = frozenset({"DEN"})
_CENTRAL = frozenset({"CHI", "DAL", "HOU", "MIN", "GB", "TEN", "NO", "KC"})
# Remaining 32-team set is Eastern.

# Indoor / dome / typically-closed retractable. SoFi (LA/LAC) is outdoor.
INDOOR_TEAMS = frozenset(
    {"ATL", "DET", "NO", "MIN", "DAL", "HOU", "ARI", "LV", "IND"}
)

OUT_STATUSES = frozenset({"out", "ir", "pup", "suspended", "inactive"})
UNRESOLVED_STATUSES = frozenset({"limited", "questionable", "doubtful"})
SKILL_POSITIONS = frozenset({"RB", "WR", "TE", "HB", "FB"})
QB_POSITIONS = frozenset({"QB"})
DEFENSE_POSITIONS = frozenset({"EDGE", "DL", "LB", "CB", "S", "NB", "DE", "DT", "DB", "NT"})

TZ_EASTERN = ZoneInfo("America/New_York")


def _norm_team(abbr: Any) -> str:
    token = str(abbr or "").strip().upper()
    if token in {"LAR", "LA"}:
        return "LA"
    if token == "AZ":
        return "ARI"
    return token


def _tz_hours_west_of_et(team: str) -> int:
    code = _norm_team(team)
    if code in _PACIFIC:
        return 3
    if code in _MOUNTAIN:
        return 2
    if code in _CENTRAL:
        return 1
    return 0


def _to_float(value: Any) -> Optional[float]:
    if value is None:
        return None
    try:
        out = float(value)
    except (TypeError, ValueError):
        return None
    return out if out == out else None


def _clamp(value: float, cap: float) -> Tuple[float, bool]:
    if value > cap:
        return cap, True
    if value < -cap:
        return -cap, True
    return value, False


def _status(raw: Any) -> str:
    return str(raw or "").strip().lower()


# ---------------------------------------------------------------------------
# Pack (single SoT)
# ---------------------------------------------------------------------------


@dataclass
class Week1Pack:
    """Skill rows + OL + defense roles from the #220 depth pack."""

    skill_by_team: Dict[str, List[Dict[str, Any]]] = field(default_factory=dict)
    ol_by_team: Dict[str, List[Dict[str, Any]]] = field(default_factory=dict)
    defense_by_team: Dict[str, List[Dict[str, Any]]] = field(default_factory=dict)
    snapshot_id: str = ""
    as_of: str = ""
    loaded: bool = False

    @classmethod
    def empty(cls) -> "Week1Pack":
        return cls()

    def skill(self, team: str) -> List[Dict[str, Any]]:
        return list(self.skill_by_team.get(_norm_team(team), []))

    def ol(self, team: str) -> List[Dict[str, Any]]:
        return list(self.ol_by_team.get(_norm_team(team), []))

    def defense(self, team: str) -> List[Dict[str, Any]]:
        return list(self.defense_by_team.get(_norm_team(team), []))

    def qb_rows(self, team: str) -> List[Dict[str, Any]]:
        rows = [r for r in self.skill(team) if str(r.get("position") or "").upper() == "QB"]
        rows.sort(key=lambda r: int(r.get("depth_order") or 99))
        return rows

    @classmethod
    def from_payload(cls, payload: Mapping[str, Any]) -> "Week1Pack":
        """Index a raw depth-pack JSON (same SoT file, no second map)."""
        skill: Dict[str, List[Dict[str, Any]]] = {}
        for raw in payload.get("rows") or []:
            if not isinstance(raw, Mapping):
                continue
            team = _norm_team(raw.get("team"))
            if not team:
                continue
            skill.setdefault(team, []).append(dict(raw))
        ol: Dict[str, List[Dict[str, Any]]] = {}
        for raw in payload.get("ol_roles") or []:
            if not isinstance(raw, Mapping):
                continue
            team = _norm_team(raw.get("team"))
            if not team:
                continue
            ol.setdefault(team, []).append(dict(raw))
        defense: Dict[str, List[Dict[str, Any]]] = {}
        for raw in payload.get("defense_roles") or []:
            if not isinstance(raw, Mapping):
                continue
            team = _norm_team(raw.get("team"))
            if not team:
                continue
            defense.setdefault(team, []).append(dict(raw))
        return cls(
            skill_by_team=skill,
            ol_by_team=ol,
            defense_by_team=defense,
            snapshot_id=str(payload.get("snapshot_id") or ""),
            as_of=str(payload.get("as_of") or payload.get("as_of_timestamp") or ""),
            loaded=bool(skill),
        )


@lru_cache(maxsize=4)
def load_week1_pack(season: int = SCOPE_SEASON) -> Week1Pack:
    """Load packaged depth once per process. Missing pack → empty (honest skip)."""
    try:
        from src.services.nfl_season_engine.loaders import load_packaged_depth_chart

        rows, meta = load_packaged_depth_chart(int(season))
    except Exception:
        return Week1Pack.empty()

    skill: Dict[str, List[Dict[str, Any]]] = {}
    for raw in rows or []:
        if not isinstance(raw, Mapping):
            continue
        team = _norm_team(raw.get("team"))
        if not team:
            continue
        skill.setdefault(team, []).append(dict(raw))

    ol: Dict[str, List[Dict[str, Any]]] = {}
    for raw in meta.get("ol_roles") or []:
        if not isinstance(raw, Mapping):
            continue
        team = _norm_team(raw.get("team"))
        if not team:
            continue
        ol.setdefault(team, []).append(dict(raw))

    defense: Dict[str, List[Dict[str, Any]]] = {}
    for raw in meta.get("defense_roles") or []:
        if not isinstance(raw, Mapping):
            continue
        team = _norm_team(raw.get("team"))
        if not team:
            continue
        defense.setdefault(team, []).append(dict(raw))

    return Week1Pack(
        skill_by_team=skill,
        ol_by_team=ol,
        defense_by_team=defense,
        snapshot_id=str(meta.get("snapshot_id") or ""),
        as_of=str(meta.get("roster_as_of") or meta.get("as_of") or ""),
        loaded=True,
    )


# ---------------------------------------------------------------------------
# Factor log
# ---------------------------------------------------------------------------


@dataclass
class FactorEntry:
    factor: str
    applied: bool
    team: Optional[str]
    direction: str
    spread_pts: float
    total_pts: float
    confidence_delta: float
    reason: str
    confirmation: Optional[str] = None
    uncertainty: Optional[Dict[str, Any]] = None
    timestamp: Optional[str] = None
    source: Optional[str] = None
    before: Optional[float] = None
    after: Optional[float] = None
    magnitude: Optional[float] = None

    def as_dict(self) -> Dict[str, Any]:
        d = asdict(self)
        # Keep log compact when confirmation unused.
        if not d.get("confirmation"):
            d.pop("confirmation", None)
        if not d.get("uncertainty"):
            d.pop("uncertainty", None)
        if not self.applied:
            for field in ("timestamp", "source", "before", "after", "magnitude"):
                d.pop(field, None)
            return d
        mag = float(self.spread_pts) if self.magnitude is None else float(self.magnitude)
        d["magnitude"] = mag
        d["source"] = self.source or self.factor
        d["timestamp"] = self.timestamp
        d["before"] = None if self.before is None else float(self.before)
        d["after"] = (
            float(self.after)
            if self.after is not None
            else (
                None
                if self.before is None
                else float(self.before) + mag
            )
        )
        return d


def _entry(
    *,
    factor: str,
    applied: bool,
    reason: str,
    team: Optional[str] = None,
    direction: str = "none",
    spread_pts: float = 0.0,
    total_pts: float = 0.0,
    confidence_delta: float = 0.0,
    confirmation: Optional[str] = None,
    uncertainty: Optional[Mapping[str, Any]] = None,
) -> FactorEntry:
    return FactorEntry(
        factor=factor,
        applied=applied,
        team=team,
        direction=direction,
        spread_pts=round(float(spread_pts), 4),
        total_pts=round(float(total_pts), 4),
        confidence_delta=round(float(confidence_delta), 4),
        reason=reason,
        confirmation=confirmation,
        uncertainty=dict(uncertainty) if uncertainty else None,
    )


def _confirm_scale_points(
    row: Mapping[str, Any],
    spread_pts: float,
    total_pts: float,
    *,
    confidence_delta: float = 0.0,
) -> Tuple[float, float, float, str, Dict[str, Any]]:
    """Scale KEI mean points by pack-row confirmation; widen uncertainty for low."""
    from src.services.nfl_confirmation_variance import (
        row_confirmation,
        scale_mean_shock,
        variance_confidence_delta,
    )

    level = row_confirmation(row)
    scaled_s, scaled_t, unc = scale_mean_shock(spread_pts, total_pts, level)
    conf = float(confidence_delta) + float(variance_confidence_delta(level))
    return scaled_s, scaled_t, conf, level, unc


def _home_signed(team: str, home: str, away: str, team_spread: float) -> Tuple[float, str]:
    """Convert 'this team is weaker by team_spread' into home-spread convention.

    Home weaker → positive home spread. Away weaker → negative home spread.
    """
    code = _norm_team(team)
    if code == _norm_team(home):
        return float(team_spread), "home_weaker" if team_spread > 0 else (
            "home_stronger" if team_spread < 0 else "none"
        )
    if code == _norm_team(away):
        return -float(team_spread), "away_weaker" if team_spread > 0 else (
            "away_stronger" if team_spread < 0 else "none"
        )
    return 0.0, "none"


# ---------------------------------------------------------------------------
# Double-count guards (frozen model snapshot)
# ---------------------------------------------------------------------------


def _projection_dict(projection: Any) -> Dict[str, Any]:
    if isinstance(projection, str):
        try:
            import json

            projection = json.loads(projection)
        except Exception:
            return {}
    return projection if isinstance(projection, dict) else {}


def _factor_contrib(projection: Any, key: str) -> Dict[str, Any]:
    proj = _projection_dict(projection)
    decomp = proj.get("decomposition")
    if not isinstance(decomp, dict):
        decomp = proj.get("diagnostics") if isinstance(proj.get("diagnostics"), dict) else {}
    contribs = decomp.get("factor_contributions") if isinstance(decomp, dict) else None
    if not isinstance(contribs, dict):
        diag = proj.get("diagnostics")
        if isinstance(diag, dict):
            contribs = diag.get("factor_contributions")
    if not isinstance(contribs, dict):
        return {}
    row = contribs.get(key)
    return row if isinstance(row, dict) else {}


def model_already_has_injury(projection: Any) -> bool:
    """True when the frozen snapshot already stacked injury into the published line."""
    proj = _projection_dict(projection)
    diag = proj.get("diagnostics")
    if isinstance(diag, dict) and diag.get("injury_kei_reprice"):
        return True
    inj = _factor_contrib(proj, "injuries_depth")
    margin = abs(_to_float(inj.get("margin_points")) or 0.0)
    total = abs(_to_float(inj.get("total_points")) or 0.0)
    return margin > 0.05 or total > 0.05


def model_already_has_travel(projection: Any) -> bool:
    for key in ("travel_schedule", "rest_travel"):
        row = _factor_contrib(projection, key)
        if abs(_to_float(row.get("margin_points")) or 0.0) > 0.05:
            return True
        if abs(_to_float(row.get("total_points")) or 0.0) > 0.05:
            return True
    return False


def model_already_has_weather(projection: Any) -> bool:
    proj = _projection_dict(projection)
    diag = proj.get("diagnostics")
    if isinstance(diag, dict):
        weather = diag.get("weather")
        if isinstance(weather, dict) and weather.get("available"):
            return True
    row = _factor_contrib(proj, "weather_environment")
    if row.get("available") is True:
        return True
    return abs(_to_float(row.get("total_points")) or 0.0) > 0.05 or abs(
        _to_float(row.get("margin_points")) or 0.0
    ) > 0.05


# ---------------------------------------------------------------------------
# Factors
# ---------------------------------------------------------------------------


def _qb_factor(team: str, pack: Week1Pack) -> Tuple[List[FactorEntry], bool]:
    """QB confirmation. Open competition → confidence only, not a spread lock."""
    rows = pack.qb_rows(team)
    if not rows:
        return [
            _entry(
                factor="qb_confirmation",
                applied=False,
                team=team,
                reason="QB SoT missing for team — not applied",
            )
        ], True

    qb1 = rows[0]
    name = str(qb1.get("player_name") or "QB1")
    status = str(qb1.get("competition_status") or qb1.get("depth_slot") or "").strip().lower()
    names = ", ".join(
        str(r.get("player_name") or "") for r in rows[:2] if r.get("player_name")
    )
    inj = _status(qb1.get("injury_status"))

    if inj in OUT_STATUSES:
        pts = float(DEFAULT_IMPACT_POINTS["qb1_out_spread"])
        tot = float(DEFAULT_IMPACT_POINTS["qb1_out_total"])
        pts, tot, conf, level, unc = _confirm_scale_points(
            qb1, pts, tot, confidence_delta=-0.08
        )
        # Team-weaker magnitude; apply_week1_kei_reprice signs into home-spread.
        return [
            _entry(
                factor="qb_backup_dropoff",
                applied=True,
                team=team,
                direction="team_weaker",
                spread_pts=pts,
                total_pts=tot,
                confidence_delta=conf,
                confirmation=level,
                uncertainty=unc,
                reason=f"QB1 {name} {inj} — backup drop-off (confirmation={level})",
            )
        ], False

    if status == "open_competition":
        # Mixture — zero mean lock; widen uncertainty. Notes cannot close.
        from src.services.nfl_confirmation_variance import (
            open_competition_mixture_shares,
            variance_confidence_delta,
        )

        mixture = open_competition_mixture_shares(rows, team=team, position="QB")
        level = "low"  # unresolved mixture → variance path
        unc = {
            "confirmation": level,
            "mean_shock_scale": 0.0,
            "variance_widen": 1.35,
            "confidence_delta": variance_confidence_delta(level) - 0.12,
            "open_competition_mixture": mixture,
        }
        return [
            _entry(
                factor="qb_confirmation",
                applied=True,
                team=team,
                direction="none",
                spread_pts=0.0,
                total_pts=0.0,
                confidence_delta=-0.12 + variance_confidence_delta(level),
                confirmation=level,
                uncertainty=unc,
                reason=f"open_competition {names} — no crown; mixture; wider uncertainty",
            )
        ], False

    # Named starter / official depth → high confirmation, zero mean (logged).
    pts, tot, conf, level, unc = _confirm_scale_points(qb1, 0.0, 0.0)
    return [
        _entry(
            factor="qb_confirmation",
            applied=True,
            team=team,
            direction="none",
            spread_pts=0.0,
            total_pts=0.0,
            confidence_delta=conf,
            confirmation=level,
            uncertainty=unc,
            reason=f"QB1 confirmed {name} ({status or 'named_starter'}; confirmation={level})",
        )
    ], True


def _injury_factors(team: str, pack: Week1Pack) -> Tuple[List[FactorEntry], bool]:
    """Known key injuries from SoT. No invented IR. TE3/depth skips.

    Keystone outs (C / LT / EDGE1 / CB1 / S1) use ``shock_table_v1`` once —
    never stacked with a full unit wipe for the same event.
    """
    applied: List[FactorEntry] = []
    considered: List[FactorEntry] = []
    injury_clear = True
    team_spread = 0.0
    team_total = 0.0

    shocks = collect_shock_table_v1(
        team=team,
        ol_rows=pack.ol(team),
        defense_rows=pack.defense(team),
    )
    # Index pack rows for confirmation scaling (shock table itself untouched).
    pack_rows_by_name = {
        str(r.get("player_name") or ""): r
        for r in list(pack.ol(team)) + list(pack.defense(team))
        if isinstance(r, Mapping)
    }
    for shock in shocks.role_shocks:
        row = pack_rows_by_name.get(shock.player_name) or {
            "injury_status": "ir",
            "player_name": shock.player_name,
        }
        pts, tot, conf, level, unc = _confirm_scale_points(
            row, shock.spread_pts, shock.total_pts
        )
        team_spread += pts
        team_total += tot
        factor = "injury_ol" if shock.unit == "ol" else "injury_defense"
        applied.append(
            _entry(
                factor=factor,
                applied=True,
                team=team,
                direction="team_weaker",
                spread_pts=pts,
                total_pts=tot,
                confidence_delta=conf,
                confirmation=level,
                uncertainty=unc,
                reason=f"{shock.reason()} (confirmation={level})",
            )
        )
    for skip in shocks.unit_wipe_skips:
        considered.append(
            _entry(
                factor="unit_wipe",
                applied=False,
                team=team,
                direction="none",
                spread_pts=0.0,
                total_pts=0.0,
                reason=skip.reason(),
            )
        )

    for row in pack.ol(team):
        if row_covered_by_shock_table(row, shocks):
            continue  # shock_table_v1 already applied — no flat ol_out double-count
        inj = _status(row.get("injury_status"))
        slot = str(row.get("depth_slot") or "").strip().lower()
        order = int(row.get("depth_order") or 0)
        name = str(row.get("player_name") or "OL")
        pos = str(row.get("position") or "OL")
        is_out_slot = slot == "out" or order >= 90
        is_starter = order == 1 or slot in {"starter", "starter_competition"}
        if inj in OUT_STATUSES or is_out_slot:
            pts = float(DEFAULT_IMPACT_POINTS["ol_out_spread"])
            tot = float(DEFAULT_IMPACT_POINTS["ol_out_total"])
            if "unknown" in str(row.get("injury_window") or "").lower() or not is_out_slot:
                # Allegretti-class: listed out but W1 window not invented.
                if "unknown" in str(row.get("injury_window") or "").lower():
                    injury_clear = False
            base_conf = -0.04 if not injury_clear else 0.0
            pts, tot, conf, level, unc = _confirm_scale_points(
                row, pts, tot, confidence_delta=base_conf
            )
            team_spread += pts
            team_total += tot
            applied.append(
                _entry(
                    factor="injury_ol",
                    applied=True,
                    team=team,
                    direction="team_weaker",
                    spread_pts=pts,
                    total_pts=tot,
                    confidence_delta=conf,
                    confirmation=level,
                    uncertainty=unc,
                    reason=f"{name} {pos} {inj or slot} (SoT ol_roles; confirmation={level})",
                )
            )
        elif inj in UNRESOLVED_STATUSES and is_starter:
            injury_clear = False
            pts = 0.25
            tot = 0.10
            pts, tot, conf, level, unc = _confirm_scale_points(
                row, pts, tot, confidence_delta=-0.06
            )
            team_spread += pts
            team_total += tot
            applied.append(
                _entry(
                    factor="injury_ol",
                    applied=True,
                    team=team,
                    direction="team_weaker",
                    spread_pts=pts,
                    total_pts=tot,
                    confidence_delta=conf,
                    confirmation=level,
                    uncertainty=unc,
                    reason=f"{name} {pos} {inj} starter — unresolved (confirmation={level})",
                )
            )

    for row in pack.defense(team):
        if row_covered_by_shock_table(row, shocks):
            continue  # shock_table_v1 already applied — no flat defense_out double-count
        pos = str(row.get("position") or "").upper() or "DEF"
        if pos not in DEFENSE_POSITIONS and pos != "DEF":
            continue
        inj = _status(row.get("injury_status"))
        slot = str(row.get("depth_slot") or "").strip().lower()
        order = int(row.get("depth_order") or 0)
        name = str(row.get("player_name") or pos)
        is_out_slot = slot == "out" or order >= 90
        is_starter = order == 1 or slot in {"starter", "starter_competition"}
        if inj in OUT_STATUSES or is_out_slot:
            if not is_starter and not is_out_slot and order >= 3:
                considered.append(
                    _entry(
                        factor="injury_defense",
                        applied=False,
                        team=team,
                        reason=f"{name} {pos}{order} {inj} — not a key role, not applied",
                    )
                )
                continue
            pts = float(DEFAULT_IMPACT_POINTS["defense_out_spread"])
            tot = float(DEFAULT_IMPACT_POINTS["defense_out_total"])
            if is_starter or is_out_slot or order <= 1:
                pass  # full starter impact
            elif order == 2:
                pts = 0.35
                tot = 0.10
            else:
                considered.append(
                    _entry(
                        factor="injury_defense",
                        applied=False,
                        team=team,
                        reason=f"{name} {pos}{order} {inj} — not a key role, not applied",
                    )
                )
                continue
            pts, tot, conf, level, unc = _confirm_scale_points(row, pts, tot)
            team_spread += pts
            team_total += tot
            applied.append(
                _entry(
                    factor="injury_defense",
                    applied=True,
                    team=team,
                    direction="team_weaker",
                    spread_pts=pts,
                    total_pts=tot,
                    confidence_delta=conf,
                    confirmation=level,
                    uncertainty=unc,
                    reason=(
                        f"{name} {pos}{order or 1} {inj or slot} "
                        f"(SoT defense_roles; confirmation={level})"
                    ),
                )
            )
        elif inj in UNRESOLVED_STATUSES and is_starter:
            injury_clear = False
            pts = 0.25
            tot = 0.10
            pts, tot, conf, level, unc = _confirm_scale_points(
                row, pts, tot, confidence_delta=-0.05
            )
            team_spread += pts
            team_total += tot
            applied.append(
                _entry(
                    factor="injury_defense",
                    applied=True,
                    team=team,
                    direction="team_weaker",
                    spread_pts=pts,
                    total_pts=tot,
                    confidence_delta=conf,
                    confirmation=level,
                    uncertainty=unc,
                    reason=f"{name} {pos} {inj} starter — unresolved (confirmation={level})",
                )
            )

    for row in pack.skill(team):
        pos = str(row.get("position") or "").upper()
        if pos in QB_POSITIONS:
            continue  # QB handled in _qb_factor
        if pos not in SKILL_POSITIONS:
            continue
        inj = _status(row.get("injury_status"))
        order = int(row.get("depth_order") or 99)
        name = str(row.get("player_name") or pos)
        if inj not in OUT_STATUSES | UNRESOLVED_STATUSES:
            continue
        if order >= 3:
            considered.append(
                _entry(
                    factor="injury_skill",
                    applied=False,
                    team=team,
                    reason=f"{name} {pos}{order} {inj} — not a key role, not applied",
                )
            )
            continue
        if inj in OUT_STATUSES:
            if order == 1:
                pts = float(DEFAULT_IMPACT_POINTS["skill_out_spread"])
                tot = float(DEFAULT_IMPACT_POINTS["skill_out_total"])
            else:
                pts = 0.40
                tot = 0.20
            pts, tot, conf, level, unc = _confirm_scale_points(row, pts, tot)
            team_spread += pts
            team_total += tot
            applied.append(
                _entry(
                    factor="injury_skill",
                    applied=True,
                    team=team,
                    direction="team_weaker",
                    spread_pts=pts,
                    total_pts=tot,
                    confidence_delta=conf,
                    confirmation=level,
                    uncertainty=unc,
                    reason=f"{name} {pos}{order} {inj} (SoT; confirmation={level})",
                )
            )
        else:
            injury_clear = False
            if order == 1:
                pts, tot = 0.25, 0.10
                pts, tot, conf, level, unc = _confirm_scale_points(
                    row, pts, tot, confidence_delta=-0.05
                )
                team_spread += pts
                team_total += tot
                applied.append(
                    _entry(
                        factor="injury_skill",
                        applied=True,
                        team=team,
                        direction="team_weaker",
                        spread_pts=pts,
                        total_pts=tot,
                        confidence_delta=conf,
                        confirmation=level,
                        uncertainty=unc,
                        reason=f"{name} {pos}1 {inj} — unresolved (confirmation={level})",
                    )
                )
            else:
                considered.append(
                    _entry(
                        factor="injury_skill",
                        applied=False,
                        team=team,
                        reason=f"{name} {pos}{order} {inj} — not a starter, not applied",
                    )
                )

    if team_spread > TEAM_INJURY_SPREAD_CAP:
        scale = TEAM_INJURY_SPREAD_CAP / team_spread
        team_spread = TEAM_INJURY_SPREAD_CAP
        team_total *= scale
        applied.append(
            _entry(
                factor="injury_cap",
                applied=True,
                team=team,
                direction="team_weaker",
                spread_pts=0.0,
                total_pts=0.0,
                reason=f"team injury spread capped at {TEAM_INJURY_SPREAD_CAP}",
            )
        )

    # Attach net on a summary only when something applied; individual rows keep unit pts.
    if not applied and not considered:
        considered.append(
            _entry(
                factor="injury",
                applied=False,
                team=team,
                reason="no key SoT injury flags",
            )
        )

    # Stash net on first applied row via a synthetic net marker for the assembler.
    net_marker: List[FactorEntry] = []
    if applied:
        net_marker.append(
            _entry(
                factor="injury_net",
                applied=True,
                team=team,
                direction="team_weaker",
                spread_pts=round(team_spread, 4),
                total_pts=round(team_total, 4),
                reason=f"{team} injury net (key SoT only)",
            )
        )
    return applied + considered + net_marker, injury_clear


def _rest_travel_factors(
    *,
    home: str,
    away: str,
    start_time: Any,
    skip_travel_points: bool,
) -> List[FactorEntry]:
    out: List[FactorEntry] = []
    out.append(
        _entry(
            factor="short_week",
            applied=False,
            reason="short_week not applied (Week 1, no prior REG rest gap)",
        )
    )

    weekday = _kickoff_weekday_et(start_time)
    if weekday == 3:  # Thursday
        out.append(
            _entry(
                factor="thu_night",
                applied=False,
                reason="Thu on slate; W1 opener is not a short week from prior REG — not applied",
            )
        )
    elif weekday == 0:  # Monday
        out.append(
            _entry(
                factor="mon_night",
                applied=False,
                reason="Mon on slate; W1 MNF is not a short-week rest tax — not applied",
            )
        )

    home_tz = _tz_hours_west_of_et(home)
    away_tz = _tz_hours_west_of_et(away)
    delta = abs(home_tz - away_tz)
    if skip_travel_points:
        out.append(
            _entry(
                factor="travel",
                applied=False,
                team=away,
                reason="travel already in frozen model snapshot — not restacked",
            )
        )
        return out

    if delta >= 3:
        pts, tot = 1.00, -0.50
    elif delta >= 2:
        pts, tot = 0.75, -0.30
    elif delta >= 1:
        pts, tot = 0.35, -0.15
    else:
        out.append(
            _entry(
                factor="travel",
                applied=False,
                reason=f"same-coast ({_norm_team(away)} → {_norm_team(home)}) — travel not applied",
            )
        )
        return out

    signed, direction = _home_signed(away, home, away, pts)
    out.append(
        _entry(
            factor="travel",
            applied=True,
            team=away,
            direction=direction,
            spread_pts=signed,
            total_pts=tot,
            reason=(
                f"{_norm_team(away)} travels {delta} TZ band(s) to {_norm_team(home)} "
                f"— visitor weaker"
            ),
        )
    )
    return out


def _kickoff_weekday_et(start_time: Any) -> Optional[int]:
    if start_time is None:
        return None
    dt: Optional[datetime] = None
    if isinstance(start_time, datetime):
        dt = start_time
    elif isinstance(start_time, str):
        raw = start_time.strip()
        if not raw:
            return None
        try:
            dt = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        except ValueError:
            return None
    if dt is None:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(TZ_EASTERN).weekday()


def _geo_team(home: str) -> str:
    code = _norm_team(home)
    return "LAR" if code in {"LA", "LAR"} else code


def _weather_total_from_obs(obs: Mapping[str, Any]) -> Tuple[float, List[str]]:
    """Totals-first bands. Never invent values — missing readings are skipped."""
    notes: List[str] = []
    total = 0.0
    wind = _to_float(obs.get("wind_mph"))
    temp = _to_float(obs.get("temp_f"))
    precip = _to_float(obs.get("precip_mm"))
    if wind is not None:
        if wind >= WIND_EXTREME_MPH:
            total -= 1.5
            notes.append(f"wind {wind:.0f} mph")
        elif wind >= WIND_BAND_MPH:
            total -= 1.0
            notes.append(f"wind {wind:.0f} mph")
    if temp is not None and temp <= COLD_BAND_F:
        total -= 0.5
        notes.append(f"temp {temp:.0f}F")
    if precip is not None and precip >= PRECIP_BAND_MM:
        total -= 0.5
        notes.append(f"precip {precip:.1f} mm")
    clamped, _ = _clamp(total, WEATHER_TOTAL_CAP)
    return round(clamped, 4), notes


def _fetch_real_forecast(*, home: str, start_time: Any) -> Optional[Dict[str, Any]]:
    """Open-Meteo / VC only. Never climatology. Swallows network errors."""
    if start_time is None:
        return None
    if isinstance(start_time, datetime):
        kickoff = start_time
    elif isinstance(start_time, str) and start_time.strip():
        try:
            kickoff = datetime.fromisoformat(start_time.strip().replace("Z", "+00:00"))
        except ValueError:
            return None
    else:
        return None
    if kickoff.tzinfo is None:
        kickoff = kickoff.replace(tzinfo=timezone.utc)
    try:
        from src.services.nfl_environment import TEAM_HOME_GEO, fetch_game_weather_context
    except Exception:
        return None
    geo = TEAM_HOME_GEO.get(_geo_team(home))
    if not geo:
        return None
    try:
        payload = fetch_game_weather_context(
            game_time_iso=kickoff.isoformat(),
            lat=float(geo["lat"]),
            lon=float(geo["lon"]),
        )
    except Exception:
        return None
    if not isinstance(payload, dict):
        return None
    if "climatology" in str(payload.get("source") or ""):
        return None
    return payload


def _weather_factors(
    *,
    home: str,
    projection: Any,
    start_time: Any = None,
    weather_obs: Optional[Mapping[str, Any]] = None,
) -> Tuple[List[FactorEntry], bool]:
    """Indoor / restack / real forecast. Never fabricate stadium weather."""
    home_n = _norm_team(home)
    if home_n in INDOOR_TEAMS:
        return [
            _entry(
                factor="weather",
                applied=False,
                team=home_n,
                reason="weather not applied (indoor)",
            )
        ], True
    if model_already_has_weather(projection):
        return [
            _entry(
                factor="weather",
                applied=False,
                team=home_n,
                reason="weather already in frozen model snapshot — not restacked",
            )
        ], True

    obs: Optional[Mapping[str, Any]] = weather_obs
    if obs is None:
        obs = _fetch_real_forecast(home=home_n, start_time=start_time)

    if not obs:
        reason = (
            "weather not applied (no kickoff for forecast)"
            if start_time is None
            else "weather not applied (no forecast on this read path)"
        )
        return [
            _entry(factor="weather", applied=False, team=home_n, reason=reason)
        ], True

    if obs.get("available") is False:
        status = str(obs.get("status") or "")
        if status == "outside_forecast_window":
            reason = "weather not applied (beyond forecast horizon)"
        else:
            reason = f"weather not applied ({status or 'forecast unavailable'})"
        return [
            _entry(factor="weather", applied=False, team=home_n, reason=reason)
        ], True

    delta, notes = _weather_total_from_obs(obs)
    source = str(obs.get("source") or "forecast")
    if not notes:
        wind = _to_float(obs.get("wind_mph"))
        temp = _to_float(obs.get("temp_f"))
        detail = []
        if wind is not None:
            detail.append(f"wind {wind:.0f} mph")
        if temp is not None:
            detail.append(f"temp {temp:.0f}F")
        tail = ", ".join(detail) if detail else "bands quiet"
        return [
            _entry(
                factor="weather",
                applied=False,
                team=home_n,
                reason=f"weather not applied ({source}; {tail} — below KEI bands)",
            )
        ], True

    return [
        _entry(
            factor="weather",
            applied=True,
            team=home_n,
            direction="under",
            total_pts=delta,
            reason=f"weather {source}: {', '.join(notes)} (totals first, cap ±{WEATHER_TOTAL_CAP})",
        )
    ], True


@lru_cache(maxsize=4)
def load_week1_officials(season: int = SCOPE_SEASON) -> Dict[str, Any]:
    path = (
        Path(__file__).resolve().parent
        / "nfl_season_engine"
        / "data"
        / f"nfl_week1_officials_{season}.json"
    )
    if not path.is_file():
        return {"crews": [], "loaded": False, "snapshot_id": ""}
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {"crews": [], "loaded": False, "snapshot_id": ""}
    if not isinstance(payload, dict):
        return {"crews": [], "loaded": False, "snapshot_id": ""}
    payload = dict(payload)
    payload["loaded"] = True
    return payload


def _ref_factor(
    *,
    home: str,
    away: str,
    officials: Optional[Mapping[str, Any]] = None,
) -> FactorEntry:
    """Tiny total tendency only when a real Week 1 crew row exists. Never invent."""
    pack = officials if officials is not None else load_week1_officials(SCOPE_SEASON)
    crews = list(pack.get("crews") or []) if isinstance(pack, Mapping) else []
    home_n = _norm_team(home)
    away_n = _norm_team(away)
    match: Optional[Mapping[str, Any]] = None
    for raw in crews:
        if not isinstance(raw, Mapping):
            continue
        if _norm_team(raw.get("home")) == home_n and _norm_team(raw.get("away")) == away_n:
            match = raw
            break
    if match is None:
        return _entry(
            factor="ref",
            applied=False,
            reason="ref not applied (no Week 1 crew assignment)",
        )
    crew_name = str(match.get("crew") or match.get("referee") or "crew").strip() or "crew"
    raw_total = _to_float(match.get("total_tendency"))
    if raw_total is None or abs(raw_total) < 1e-9:
        return _entry(
            factor="ref",
            applied=False,
            reason=f"ref not applied ({crew_name} — no / neutral total tendency)",
        )
    clamped, _ = _clamp(raw_total, REF_TOTAL_CAP)
    direction = "over" if clamped > 0 else "under"
    return _entry(
        factor="ref",
        applied=True,
        direction=direction,
        total_pts=round(clamped, 4),
        reason=f"ref {crew_name} total tendency {clamped:+.2f} (cap ±{REF_TOTAL_CAP})",
    )


# ---------------------------------------------------------------------------
# Public apply
# ---------------------------------------------------------------------------

# V1 handicap-overlay cert (Ryan ACCEPT CONDITIONAL 2026-09-16).
# Hard lock — not env-gated, not Coming-soon gated. Tests assert False.
# Flipping this True must not remutate published fair/edge (dead path below).
WEEK1_KEI_PUBLISH_MUTATE_FAIR = False

PUBLISHED_FAIR_EDGE_HANDICAP_KEYS = (
    "spread_home",
    "total_mean",
    "home_win_prob",
    "away_win_prob",
    "fair_home_ml",
    "fair_away_ml",
)

WEEK1_KEI_PUBLISH_FAIL_CLOSED_REASON = "v1_handicap_overlay_fail_closed"


def apply_week1_kei_reprice_for_published_fair(
    *,
    handicap: Mapping[str, Any],
    **_ignored: Any,
) -> Tuple[Dict[str, Any], Dict[str, Any]]:
    """Identity-only binder for published fair/edge handicap columns.

    Dead path: never calls ``apply_week1_kei_reprice``, never writes deltas
    into ``PUBLISHED_FAIR_EDGE_HANDICAP_KEYS``. ``WEEK1_KEI_PUBLISH_MUTATE_FAIR``
    cannot unlock mix. Coming soon cannot unlock mix.

    Mutate-fair V1.0 limitation: injury/rest/weather bake into B0 at remat, so
    stamped ``model_*`` already carries overlay-class factors. Do not describe
    Week 1 KEI as an independent layer on frozen fair.
    """
    # Copy stamped handicap only. Extra kwargs (week/pack/game_card) are ignored
    # so a rewired publish caller cannot sneak a live mix through this name.
    identity = dict(handicap)
    log = {
        "scope": "week1_reg_2026",
        "applied": False,
        "skipped": True,
        "reason": WEEK1_KEI_PUBLISH_FAIL_CLOSED_REASON,
        "doctrine": "week1_kei_cannot_mutate_published_fair_edge",
        "spread_delta": 0.0,
        "total_delta": 0.0,
        "confidence_delta": 0.0,
        "qb_clear": True,
        "injury_clear": True,
        "weather_clear": True,
        "capped": False,
        "applied_factors": [],
        "considered_not_applied": [],
        "pack_snapshot_id": "",
        "pack_as_of": "",
        "fail_closed": True,
        "coming_soon_independent": True,
        "publish_mutate_fair": bool(WEEK1_KEI_PUBLISH_MUTATE_FAIR),
    }
    return identity, log


def in_week1_scope(
    *,
    week: Optional[int],
    season: int,
    season_type: str = "REG",
) -> bool:
    st = str(season_type or "REG").strip().upper()
    if st and st != "REG":
        return False
    return int(season or 0) == SCOPE_SEASON and week is not None and int(week) == SCOPE_WEEK


def apply_week1_kei_reprice(
    *,
    handicap: Mapping[str, Any],
    home_abbr: str,
    away_abbr: str,
    week: Optional[int],
    season: int,
    season_type: str = "REG",
    projection: Any = None,
    start_time: Any = None,
    pack: Optional[Week1Pack] = None,
    weather_obs: Optional[Mapping[str, Any]] = None,
    officials: Optional[Mapping[str, Any]] = None,
    game_card: Optional[Mapping[str, Any]] = None,
    market_line: Any = None,
    market_line_at_pack: Any = None,
    market_as_of: Any = None,
) -> Tuple[Dict[str, Any], Dict[str, Any]]:
    """Return (new_handicap, log). Model markets are not touched.

    Library / ops-table only. Publish assemblers must call
    ``apply_week1_kei_reprice_for_published_fair`` (identity). This function
    must not be reachable from fair-lines or survivor published columns.

    ``spread_pts`` on the log net is home-spread convention (positive = home weaker).

    When ``game_card`` is provided (remat path), rest + weather come from
    ``nfl_rest_weather_game_card`` only — missing weather ⇒ no KEI weather change.
    Notes cannot write those fields.

    Optional ``market_line`` / ``market_line_at_pack`` / ``market_as_of`` attach
    ``info_overlap`` on the log (MVP). ``market_ahead`` never adds KEI juice.
    """
    handicap_out = dict(handicap)
    skipped = {
        "scope": "week1_reg_2026",
        "applied": False,
        "skipped": True,
        "reason": "",
        "spread_delta": 0.0,
        "total_delta": 0.0,
        "confidence_delta": 0.0,
        "qb_clear": True,
        "injury_clear": True,
        "weather_clear": True,
        "capped": False,
        "applied_factors": [],
        "considered_not_applied": [],
        "pack_snapshot_id": "",
        "pack_as_of": "",
    }
    if not in_week1_scope(week=week, season=season, season_type=season_type):
        skipped["reason"] = "not Week 1 REG 2026 — reprice skipped"
        return handicap_out, skipped

    spread = _to_float(handicap_out.get("spread_home"))
    total = _to_float(handicap_out.get("total_mean"))
    if spread is None:
        skipped["reason"] = "model/handicap spread missing — identity fallback, reprice skipped"
        return handicap_out, skipped

    pack = pack if pack is not None else load_week1_pack(int(season))
    home = _norm_team(home_abbr)
    away = _norm_team(away_abbr)

    applied: List[FactorEntry] = []
    considered: List[FactorEntry] = []
    net_spread = 0.0
    net_total = 0.0
    net_conf = 0.0
    qb_clear = True
    injury_clear = True

    # --- QB (always log; 0-pt confirmation still listed as applied) ---
    for team in (home, away):
        qb_entries, team_qb_clear = _qb_factor(team, pack)
        qb_clear = qb_clear and team_qb_clear
        for e in qb_entries:
            if e.factor == "qb_backup_dropoff" and e.applied:
                signed, direction = _home_signed(team, home, away, e.spread_pts)
                e.spread_pts = round(signed, 4)
                e.direction = direction
                net_spread += signed
                net_total += e.total_pts
            net_conf += e.confidence_delta
            (applied if e.applied else considered).append(e)

    # --- Injury ---
    skip_injury = model_already_has_injury(projection)
    if skip_injury:
        considered.append(
            _entry(
                factor="injury",
                applied=False,
                reason="injury already in frozen model snapshot — not restacked",
            )
        )
    elif not pack.loaded:
        considered.append(
            _entry(
                factor="injury",
                applied=False,
                reason="depth SoT pack missing — injury not applied",
            )
        )
    else:
        for team in (home, away):
            entries, team_clear = _injury_factors(team, pack)
            injury_clear = injury_clear and team_clear
            for e in entries:
                if e.factor == "injury_net" and e.applied:
                    signed, direction = _home_signed(team, home, away, e.spread_pts)
                    e.spread_pts = round(signed, 4)
                    e.direction = direction
                    net_spread += signed
                    net_total += e.total_pts
                    applied.append(e)
                elif e.applied:
                    applied.append(e)
                else:
                    considered.append(e)

    # --- Rest / travel / weather ---
    # Remat game-card path: deterministic modifiers from explicit fields only.
    # Missing weather ⇒ no KEI weather change. Notes cannot write these fields.
    weather_clear = True
    # Fail-closed: known international matchups never take the legacy LA/SoFi path.
    if game_card is None:
        try:
            from src.services.nfl_week1_game_cards import (
                WEEK1_INTERNATIONAL_SITES,
                _empty_card,
                _norm_product_abbr,
                _with_venue,
            )

            home_p = _norm_product_abbr(home_abbr)
            away_p = _norm_product_abbr(away_abbr)
            for site in WEEK1_INTERNATIONAL_SITES:
                if (
                    _norm_product_abbr(site["home_abbr"]) == home_p
                    and _norm_product_abbr(site["away_abbr"]) == away_p
                ):
                    game_card = _with_venue(
                        _empty_card(roof="outdoor"),
                        venue=str(site["venue"]),
                        location=str(site["location"]),
                        international=True,
                    )
                    break
        except Exception:
            pass
    if game_card is not None:
        card = parse_game_card(game_card)
        rw = apply_rest_weather_game_card(card=card, as_of=pack.as_of or None)
        for e in rw.applied:
            # FactorLog → FactorEntry shape for the shared log.
            fe = _entry(
                factor=e.factor,
                applied=True,
                direction="game_card",
                spread_pts=e.spread_pts,
                total_pts=e.total_pts,
                reason=e.reason,
            )
            fe.timestamp = e.timestamp
            fe.source = e.source
            fe.before = e.before
            fe.after = e.after
            fe.magnitude = e.magnitude
            net_spread += e.spread_pts
            net_total += e.total_pts
            applied.append(fe)
        for e in rw.considered_not_applied:
            reason = e.reason
            factor_name = e.factor
            # Neutral / international sites are not home-stadium same-coast trips.
            # Emit factor="travel" so KEI Lines page chips (HONEST_FACTORS) show it.
            if (
                isinstance(game_card, Mapping)
                and game_card.get("_international")
                and e.factor in {"timezone_shift", "travel"}
                and "same-coast" in str(reason or "")
            ):
                loc = str(game_card.get("_location") or "neutral site")
                venue = str(game_card.get("_venue") or loc)
                reason = (
                    f"neutral · {loc} ({venue}) — travel not applied "
                    "(international; no home HFA)"
                )
                factor_name = "travel"
            considered.append(
                _entry(
                    factor=factor_name,
                    applied=False,
                    reason=reason,
                )
            )
        weather_clear = True
        # When international, rewrite ALL travel/weather chips to the neutral site
        # (never LA same-coast / SoFi / visual_crossing home-stadium strings).
        if isinstance(game_card, Mapping) and game_card.get("_international"):
            loc = str(game_card.get("_location") or "neutral site")
            venue = str(game_card.get("_venue") or loc)
            # Ensure a travel chip exists for the fair-lines page driver line.
            has_travel_chip = any(
                e.factor == "travel" for e in applied + considered
            )
            if not has_travel_chip:
                considered.append(
                    _entry(
                        factor="travel",
                        applied=False,
                        reason=(
                            f"neutral · {loc} ({venue}) — travel not applied "
                            "(international; no home HFA)"
                        ),
                    )
                )
            # Applied weather: keep magnitudes, rewrite reason to Melbourne/neutral.
            for e in applied:
                if e.factor == "weather":
                    e.reason = (
                        f"weather applied (neutral · {loc} / {venue}) — {e.reason}"
                        if e.reason
                        else f"weather applied (neutral · {loc} / {venue})"
                    )
            has_weather_chip = any(
                e.factor == "weather" for e in applied + considered
            )
            if not has_weather_chip:
                considered.append(
                    _entry(
                        factor="weather",
                        applied=False,
                        reason=(
                            f"weather not applied (neutral · {loc} — "
                            "no home-stadium forecast)"
                        ),
                    )
                )
            else:
                for e in considered:
                    if e.factor != "weather":
                        continue
                    reason_l = str(e.reason or "").lower()
                    # Rewrite any home-stadium / LA / Visual Crossing chip.
                    if (
                        "visual_crossing" in reason_l
                        or "sofi" in reason_l
                        or "same-coast" in reason_l
                        or "home-stadium" in reason_l
                        or "open-meteo" in reason_l
                        or "nws" in reason_l
                        or "below kei" in reason_l
                        or "wind" in reason_l
                        or "temp" in reason_l
                        or loc.lower() not in reason_l
                    ):
                        e.reason = (
                            f"weather not applied (neutral · {loc} / {venue})"
                        )
    else:
        # Legacy Week 1 path (TZ from teams + optional weather_obs / fetch).
        skip_travel = model_already_has_travel(projection)
        for e in _rest_travel_factors(
            home=home,
            away=away,
            start_time=start_time,
            skip_travel_points=skip_travel,
        ):
            if e.applied:
                net_spread += e.spread_pts
                net_total += e.total_pts
                applied.append(e)
            else:
                considered.append(e)

        weather_entries, weather_clear = _weather_factors(
            home=home,
            projection=projection,
            start_time=start_time,
            weather_obs=weather_obs,
        )
        for e in weather_entries:
            if e.applied:
                net_total += e.total_pts
                applied.append(e)
            else:
                considered.append(e)

    # --- Refs (crew pack only; empty pack → not applied) ---
    ref_entry = _ref_factor(home=home, away=away, officials=officials)
    if ref_entry.applied:
        net_total += ref_entry.total_pts
        applied.append(ref_entry)
    else:
        considered.append(ref_entry)

    capped = False
    clamped_spread, cap_s = _clamp(net_spread, SPREAD_CAP)
    clamped_total, cap_t = _clamp(net_total, TOTAL_CAP)
    if cap_s or cap_t:
        capped = True
        applied.append(
            _entry(
                factor="reprice_cap",
                applied=True,
                direction="capped",
                spread_pts=round(clamped_spread - net_spread, 4),
                total_pts=round(clamped_total - net_total, 4),
                reason=f"net reprice capped at spread ±{SPREAD_CAP} / total ±{TOTAL_CAP}",
            )
        )
        net_spread = clamped_spread
        net_total = clamped_total

    net_spread = round(net_spread, 2)
    net_total = round(net_total, 2)
    if total is not None:
        handicap_out["total_mean"] = round(total + net_total, 2)
    handicap_out["spread_home"] = round(spread + net_spread, 2)

    fires = abs(net_spread) > 1e-9 or abs(net_total) > 1e-9
    from src.services.nfl_confirmation_variance import (
        CONFIRMATION_VARIANCE_VERSION,
        expose_kei_mean_uncertainty,
    )

    # Aggregate confirmation from applied mean-moving factors (default high when none).
    conf_levels = [
        str(e.confirmation)
        for e in applied
        if e.confirmation and abs(e.spread_pts) + abs(e.total_pts) > 1e-12
    ]
    surface_level = "low" if "low" in conf_levels else (
        "med" if "med" in conf_levels else ("high" if conf_levels else "high")
    )
    kei_surface = expose_kei_mean_uncertainty(
        mean_spread=net_spread,
        mean_total=net_total,
        confirmation=surface_level,
        extra={"confidence_delta": round(net_conf, 4)},
    )
    from src.services.nfl_adjustment_ledger import (
        LEDGER_STATUS_INVARIANT_FAILED,
        LEDGER_STATUS_PROVENANCE_MISSING,
        LEDGER_TOL,
        LedgerInvariantError,
        assert_chain_invariant,
        provenance_timestamp,
        stamp_running_logs,
    )

    ts = provenance_timestamp(pack.as_of)
    running = stamp_running_logs(applied, raw=float(spread), timestamp=ts)
    published = float(handicap_out["spread_home"])
    log_fail_closed = bool(not ts)
    if applied and abs(running - published) > 1e-12:
        residual = published - running
        if abs(residual) > LEDGER_TOL:
            log_fail_closed = True
        elif ts:
            round_row = _entry(
                factor="ledger_round",
                applied=True,
                reason="stored-precision rounding",
                spread_pts=residual,
            )
            round_row.timestamp = ts
            round_row.source = "ledger_round"
            round_row.magnitude = residual
            round_row.before = running
            round_row.after = published
            applied.append(round_row)
        else:
            log_fail_closed = True
    for skipped_row in considered:
        skipped_row.timestamp = None
        skipped_row.before = None
        skipped_row.after = None
        skipped_row.magnitude = None
        skipped_row.source = None
    try:
        applied_dicts = [
            {
                "timestamp": e.timestamp,
                "magnitude": (
                    e.magnitude if e.magnitude is not None else e.spread_pts
                ),
                "before": e.before,
                "after": e.after,
            }
            for e in applied
            if e.applied
        ]
        if applied_dicts:
            assert_chain_invariant(
                applied_dicts,  # type: ignore[arg-type]
                raw=float(spread),
                adjusted=published,
                market="spread",
            )
    except LedgerInvariantError:
        log_fail_closed = True
    log = {
        "scope": "week1_reg_2026",
        "applied": fires,
        "skipped": False,
        "reason": "week1_desk_factors" if fires else "logged_only_no_point_delta",
        "spread_delta": net_spread,
        "total_delta": net_total,
        "confidence_delta": round(net_conf, 4),
        "mean": kei_surface["mean"],
        "uncertainty": kei_surface["uncertainty"],
        "confirmation_variance_version": CONFIRMATION_VARIANCE_VERSION,
        "qb_clear": qb_clear,
        "injury_clear": injury_clear,
        "weather_clear": weather_clear,
        "capped": capped,
        "applied_factors": [e.as_dict() for e in applied],
        "considered_not_applied": [e.as_dict() for e in considered],
        "pack_snapshot_id": pack.snapshot_id,
        "pack_as_of": pack.as_of,
        "caps": {
            "spread": SPREAD_CAP,
            "total": TOTAL_CAP,
            "team_injury_spread": TEAM_INJURY_SPREAD_CAP,
            "weather_total": WEATHER_TOTAL_CAP,
            "ref_total": REF_TOTAL_CAP,
        },
        "fair_ledger_ok": not log_fail_closed,
        "ledger_status": (
            LEDGER_STATUS_PROVENANCE_MISSING
            if not ts
            else LEDGER_STATUS_INVARIANT_FAILED
            if log_fail_closed
            else "ok"
        ),
    }
    # info_overlap MVP — attach only; never alter handicap when market_ahead.
    from src.services.nfl_market_info_overlap import attach_info_overlap_to_kei_log

    log = attach_info_overlap_to_kei_log(
        log,
        market_line=market_line,
        market_line_at_pack=market_line_at_pack,
        market_as_of=market_as_of,
        pack_as_of=pack.as_of,
    )
    return handicap_out, log


def week1_slate_reprice_table(
    games: Sequence[Mapping[str, Any]],
    *,
    model_spread: float = -3.0,
    model_total: float = 44.0,
    pack: Optional[Week1Pack] = None,
) -> List[Dict[str, Any]]:
    """Factor-only sample table (synthetic model) for ops / smoke."""
    pack = pack if pack is not None else load_week1_pack(SCOPE_SEASON)
    rows: List[Dict[str, Any]] = []
    for g in games:
        home = str(g.get("home_team") or g.get("home_abbr") or "")
        away = str(g.get("away_team") or g.get("away_abbr") or "")
        handicap = {"spread_home": model_spread, "total_mean": model_total}
        new_h, log = apply_week1_kei_reprice(
            handicap=handicap,
            home_abbr=home,
            away_abbr=away,
            week=int(g.get("week") or SCOPE_WEEK),
            season=int(g.get("season") or SCOPE_SEASON),
            season_type=str(g.get("game_type") or g.get("season_type") or "REG"),
            pack=pack,
            market_line=g.get("market_line"),
            market_line_at_pack=g.get("market_line_at_pack"),
            market_as_of=g.get("market_as_of"),
        )
        rows.append(
            {
                "game": f"{_norm_team(away)} @{_norm_team(home)}",
                "home": _norm_team(home),
                "away": _norm_team(away),
                "model_spread": model_spread,
                "kei_spread": new_h.get("spread_home"),
                "model_total": model_total,
                "kei_total": new_h.get("total_mean"),
                "spread_delta": log.get("spread_delta"),
                "total_delta": log.get("total_delta"),
                "mean": log.get("mean"),
                "uncertainty": log.get("uncertainty"),
                "qb_clear": log.get("qb_clear"),
                "kei_situation_flags": log.get("kei_situation_flags"),
                "market_line": log.get("market_line"),
                "market_as_of": log.get("market_as_of"),
                "info_overlap": log.get("info_overlap"),
                "factors": [
                    e.get("reason")
                    for e in (log.get("applied_factors") or [])
                    if e.get("factor") != "injury_net"
                ],
                "not_applied": [
                    e.get("reason") for e in (log.get("considered_not_applied") or [])
                ],
            }
        )
    return rows

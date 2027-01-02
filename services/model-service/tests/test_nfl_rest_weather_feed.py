"""Rest + weather feed — schedule rest, Open-Meteo/NWS weather, stadium roof."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, Optional

import pytest

from src.services.nfl_daily_intel import ALLOWED_FIELDS, normalize_override
from src.services.nfl_rest_weather_feed import (
    REST_WEATHER_FEED_VERSION,
    WEATHER_CACHE_SCHEMA,
    ScheduleGameRow,
    WeatherFetchResult,
    cards_with_rest_or_weather_modifier,
    compute_rest_fields,
    fetch_weather_cached,
    fetch_weather_nws,
    fetch_weather_open_meteo,
    format_modifier_table,
    load_schedule_games,
    source_game_card,
    source_week_game_cards,
    timezone_shift_hours,
)
from src.services.nfl_rest_weather_game_card import (
    GAME_CARD_FIELDS,
    apply_rest_weather_game_card,
    reject_note_game_card_write,
)
from src.services.nfl_stadium_roof_table import (
    NFL_STADIUM_ROOF,
    resolve_roof,
    stadium_row_for_team,
)


def _game(
    *,
    week: int,
    home: str,
    away: str,
    kickoff: Optional[str] = None,
    venue: Optional[str] = None,
    season: int = 2026,
) -> ScheduleGameRow:
    return ScheduleGameRow(
        season=season,
        week=week,
        game_id=f"{season}-W{week:02d}-{away}@{home}",
        home_team=home,
        away_team=away,
        kickoff_utc=kickoff,
        venue=venue,
    )


def test_rest_from_schedule_kickoffs() -> None:
    """Days rest / short week / TZ derived from schedule kickoffs."""
    g1 = _game(
        week=1,
        home="KC",
        away="DEN",
        kickoff="2026-09-15T00:15:00.000Z",
    )
    g2 = _game(
        week=2,
        home="DEN",
        away="SEA",
        kickoff="2026-09-18T00:15:00.000Z",  # Thu → short week for DEN (~3d)
    )
    g3 = _game(
        week=2,
        home="SEA",
        away="NE",
        kickoff="2026-09-20T20:25:00.000Z",
    )
    # Fix SEA week-2 kickoff after their W1 — use separate slate:
    slate = [
        g1,
        g2,
        _game(
            week=1,
            home="SEA",
            away="NE",
            kickoff="2026-09-10T00:20:00.000Z",
        ),
        _game(
            week=2,
            home="SEA",
            away="SF",
            kickoff="2026-09-20T20:25:00.000Z",
        ),
    ]

    # Week 1: no prior REG → rest None; TZ DEN→KC = 1
    w1 = compute_rest_fields(g1, slate)
    assert w1["days_rest_home"] is None
    assert w1["days_rest_away"] is None
    assert w1["short_week"] is None
    assert w1["timezone_shift"] == pytest.approx(1.0)

    # DEN short week after MNF → Thu
    rest2 = compute_rest_fields(g2, slate)
    assert rest2["days_rest_home"] == 3  # Sep 15 → Sep 18
    assert rest2["short_week"] is True

    # Cross-country TZ
    assert timezone_shift_hours("SEA", "NE") == pytest.approx(3.0)

    # Remat would apply short_week / days_rest when card is sourced
    sourced = source_game_card(g2, slate, fetch_weather=False)
    assert sourced.card["days_rest_home"] == 3
    assert sourced.card["short_week"] is True
    mod = apply_rest_weather_game_card(sourced.card)
    factors = {e.factor for e in mod.applied}
    assert "short_week" in factors or "days_rest" in factors


def test_missing_timeout_weather_no_modifier(tmp_path: Path) -> None:
    """Timeout / missing weather ⇒ no KEI weather modifier (fields stay None)."""

    def boom(**kwargs: Any) -> WeatherFetchResult:
        return WeatherFetchResult(
            available=False,
            source="open-meteo",
            status="timeout",
            as_of="2026-08-29T12:00:00Z",
            error="timed out",
        )

    game = _game(
        week=1,
        home="PHI",
        away="WAS",
        kickoff="2026-09-13T20:25:00.000Z",
        venue="Lincoln Financial Field",
    )
    sourced = source_game_card(
        game,
        [game],
        fetch_weather=True,
        cache_dir=tmp_path,
        fetch_fn=boom,
    )
    assert sourced.card["roof"] == "outdoor"
    assert sourced.card["wind_mph"] is None
    assert sourced.card["precip"] is None
    assert sourced.card["temp_f"] is None
    assert sourced.weather_meta.get("status") == "timeout"
    mod = apply_rest_weather_game_card(sourced.card)
    assert mod.weather_applied is False
    weather_logs = [e for e in mod.considered_not_applied if e.factor == "weather"]
    assert weather_logs
    assert "no KEI change" in weather_logs[0].reason

    # Direct cache helper also records timeout without inventing wind=0
    kickoff = datetime(2026, 9, 13, 20, 25, tzinfo=timezone.utc)
    result = fetch_weather_cached(
        game_id=game.game_id,
        lat=39.9,
        lon=-75.1,
        kickoff=kickoff,
        cache_dir=tmp_path / "wx2",
        fetch_fn=boom,
    )
    assert result.available is False
    assert result.wind_mph is None


def test_notes_cannot_write_feed_fields() -> None:
    assert not (GAME_CARD_FIELDS & set(ALLOWED_FIELDS))
    for name in sorted(GAME_CARD_FIELDS):
        with pytest.raises(ValueError, match="notes cannot write game-card"):
            reject_note_game_card_write(name)
        with pytest.raises(ValueError):
            normalize_override(
                {
                    "team": "PHI",
                    "field": name,
                    "before": None,
                    "after": 1,
                    "source": "camp_note",
                    "confidence": 0.9,
                }
            )


def test_stadium_roof_table_explicit() -> None:
    assert stadium_row_for_team("DET")["roof"] == "dome"
    assert stadium_row_for_team("LV")["roof"] == "dome"
    assert stadium_row_for_team("PHI")["roof"] == "outdoor"
    assert stadium_row_for_team("LAC")["roof"] == "outdoor"  # SoFi — not wind=0 invent
    assert resolve_roof(home="IND") == "retractable_closed"
    assert resolve_roof(home="LA", venue="Melbourne Cricket Ground") == "outdoor"
    # Every 32-team franchise has a row (LA + LAC + LAR aliases ok)
    franchises = {
        "ARI",
        "ATL",
        "BAL",
        "BUF",
        "CAR",
        "CHI",
        "CIN",
        "CLE",
        "DAL",
        "DEN",
        "DET",
        "GB",
        "HOU",
        "IND",
        "JAX",
        "KC",
        "LAC",
        "LA",
        "LV",
        "MIA",
        "MIN",
        "NE",
        "NO",
        "NYG",
        "NYJ",
        "PHI",
        "PIT",
        "SEA",
        "SF",
        "TB",
        "TEN",
        "WAS",
    }
    for team in franchises:
        assert resolve_roof(home=team) is not None, team
    assert "LAR" in NFL_STADIUM_ROOF


def test_cache_writes_as_of(tmp_path: Path) -> None:
    def ok(**kwargs: Any) -> WeatherFetchResult:
        return WeatherFetchResult(
            available=True,
            wind_mph=22.0,
            precip=0.1,
            temp_f=68.0,
            source="open-meteo",
            status="ok",
            provider_as_of="2026-08-29T15:00:00Z",
        )

    kickoff = datetime(2026, 9, 13, 17, 0, tzinfo=timezone.utc)
    first = fetch_weather_cached(
        game_id="2026-W01-TB@CIN",
        lat=39.1,
        lon=-84.5,
        kickoff=kickoff,
        cache_dir=tmp_path,
        fetch_fn=ok,
    )
    assert first.available is True
    assert first.cache_hit is False
    files = list(tmp_path.glob("*.json"))
    assert len(files) == 1
    payload = json.loads(files[0].read_text(encoding="utf-8"))
    assert payload.get("as_of")
    assert payload["wind_mph"] == 22.0
    # Cache clock as_of is write time. Stub provider_as_of is the issue stamp.
    assert payload.get("provider_as_of") == "2026-08-29T15:00:00Z"
    assert payload.get("fetched_at")
    assert payload.get("provider_as_of") != payload.get("as_of")

    second = fetch_weather_cached(
        game_id="2026-W01-TB@CIN",
        lat=39.1,
        lon=-84.5,
        kickoff=kickoff,
        cache_dir=tmp_path,
        fetch_fn=ok,
    )
    assert second.cache_hit is True
    assert second.as_of == payload["as_of"]


def test_packaged_schedule_loads_week1() -> None:
    games, meta = load_schedule_games(2026)
    assert meta["game_count"] >= 16
    w1 = [g for g in games if g.week == 1]
    assert len(w1) == 16
    # Canonical overlay should attach kickoffs when repo path is present
    with_kick = [g for g in w1 if g.kickoff_utc]
    assert len(with_kick) >= 14
    assert REST_WEATHER_FEED_VERSION.startswith("rest_weather_feed_")


def test_indoor_skips_weather_fetch(tmp_path: Path) -> None:
    called = {"n": 0}

    def should_not_run(**kwargs: Any) -> WeatherFetchResult:
        called["n"] += 1
        return WeatherFetchResult(available=True, wind_mph=40.0, source="x", status="ok")

    game = _game(
        week=1,
        home="DET",
        away="NO",
        kickoff="2026-09-13T17:00:00.000Z",
        venue="Ford Field",
    )
    sourced = source_game_card(
        game, [game], fetch_weather=True, cache_dir=tmp_path, fetch_fn=should_not_run
    )
    assert sourced.card["roof"] == "dome"
    assert called["n"] == 0
    assert sourced.card["wind_mph"] is None
    mod = apply_rest_weather_game_card(sourced.card)
    assert mod.weather_applied is False


def test_format_week1_modifier_table_smoke() -> None:
    """Offline smoke: TZ-only cards appear in the modifier print filter."""
    cards, _meta = source_week_game_cards(
        week=1, season=2026, fetch_weather=False
    )
    hits = cards_with_rest_or_weather_modifier(cards)
    # Several W1 games cross a TZ band (e.g. NE@SEA, MIA@LV).
    assert len(hits) >= 1
    table = format_modifier_table(hits)
    assert "timezone_shift" in table or "Applied" in table
    assert "@" in table


def test_source_game_card_stamps_schedule_as_of_not_kickoff() -> None:
    """Feed passes captured schedule/weather fetch time — never kickoff."""
    g1 = _game(
        week=1,
        home="DEN",
        away="SEA",
        kickoff="2024-09-08T20:20:00.000Z",
        venue="Empower Field",
        season=2024,
    )
    g2 = _game(
        week=2,
        home="DEN",
        away="NYJ",
        kickoff="2024-09-12T00:15:00.000Z",
        venue="Empower Field",
        season=2024,
    )
    sourced = source_game_card(
        g2,
        [g1, g2],
        fetch_weather=False,
        schedule_as_of="2024-09-11T18:00:00Z",
    )
    assert sourced.modifier is not None
    factors = sourced.modifier.get("applied_factors") or []
    assert factors
    for entry in factors:
        assert entry.get("timestamp") == "2024-09-11T18:00:00Z"
    # Kickoff on the card is rest math only — not ledger provenance.
    assert sourced.card.get("kickoff_utc")
    assert sourced.modifier.get("ledger_status") != "provenance_missing"


def test_fresh_open_meteo_valid_at_is_not_ledger_as_of() -> None:
    """Hourly valid_at (kickoff slot) is descriptive — never ledger as_of."""
    import src.services.nfl_rest_weather_feed as feed
    from src.services.nfl_adjustment_ledger import nfl_ledger_as_of_from_run_inputs

    sentinel_now = "2099-01-01T00:00:00Z"
    window_now = datetime(2024, 12, 15, 12, 0, tzinfo=timezone.utc)
    kickoff_hour = "2024-12-15T18:00:00Z"

    class _Resp:
        def raise_for_status(self) -> None:
            return None

        def json(self) -> Dict[str, Any]:
            return {
                "hourly": {
                    "time": ["2024-12-15T17:00", "2024-12-15T18:00"],
                    "temperature_2m": [40.0, 41.0],
                    "windspeed_10m": [12.0, 13.0],
                    "precipitation": [0.0, 0.0],
                }
            }

    class _Sess:
        def get(self, *args: Any, **kwargs: Any) -> _Resp:
            return _Resp()

    class _FrozenDateTime(datetime):
        @classmethod
        def now(cls, tz=None):
            if tz is None:
                return window_now.replace(tzinfo=None)
            return window_now.astimezone(tz)

    original_now = feed._utc_now_iso
    original_dt = feed.datetime
    feed._utc_now_iso = lambda: sentinel_now
    feed.datetime = _FrozenDateTime
    try:
        result = fetch_weather_open_meteo(
            lat=39.7,
            lon=-105.0,
            kickoff=datetime(2024, 12, 15, 18, 0, tzinfo=timezone.utc),
            session=_Sess(),
        )
    finally:
        feed._utc_now_iso = original_now
        feed.datetime = original_dt

    assert result.available is True
    assert result.fetched_at == sentinel_now
    assert (result.valid_at or "").startswith("2024-12-15T18")
    assert not result.provider_as_of
    assert result.as_of == ""
    ledger_as_of = nfl_ledger_as_of_from_run_inputs(
        weather_payload=result.as_dict()
    )
    assert ledger_as_of is None
    assert ledger_as_of != sentinel_now
    assert ledger_as_of != result.valid_at
    assert ledger_as_of != kickoff_hour


def test_nws_issue_time_not_kickoff_valid_at(tmp_path: Path) -> None:
    """Ledger/card as_of is NWS updateTime, never period startTime / kickoff hour."""
    import src.services.nfl_rest_weather_feed as feed
    from src.services.nfl_adjustment_ledger import nfl_ledger_as_of_from_run_inputs

    sentinel_now = "2099-01-01T00:00:00Z"
    issue = "2024-12-15T12:00:00Z"
    kickoff_hour = "2024-12-15T18:00:00Z"

    class _Points:
        def raise_for_status(self) -> None:
            return None

        def json(self) -> Dict[str, Any]:
            return {"properties": {"forecastHourly": "https://example.test/hourly"}}

    class _Forecast:
        def raise_for_status(self) -> None:
            return None

        def json(self) -> Dict[str, Any]:
            return {
                "properties": {
                    "updateTime": issue,
                    "generatedAt": "2024-12-15T11:55:00Z",
                    "periods": [
                        {
                            "startTime": kickoff_hour,
                            "windSpeed": "12 mph",
                            "temperature": 40,
                            "temperatureUnit": "F",
                        }
                    ],
                }
            }

    class _Sess:
        def get(self, url: str, *args: Any, **kwargs: Any) -> Any:
            if "points" in str(url):
                return _Points()
            return _Forecast()

    original = feed._utc_now_iso
    feed._utc_now_iso = lambda: sentinel_now
    try:
        result = fetch_weather_nws(
            lat=39.7,
            lon=-105.0,
            kickoff=datetime(2024, 12, 15, 18, 0, tzinfo=timezone.utc),
            session=_Sess(),
        )
        g1 = _game(
            week=1,
            home="DEN",
            away="SEA",
            kickoff="2024-09-08T20:20:00.000Z",
            venue="Empower Field",
            season=2024,
        )
        g2 = _game(
            week=2,
            home="DEN",
            away="NYJ",
            kickoff="2024-12-15T18:00:00.000Z",
            venue="Empower Field",
            season=2024,
        )
        sourced = source_game_card(
            g2,
            [g1, g2],
            fetch_weather=True,
            cache_dir=tmp_path,
            fetch_fn=lambda **kwargs: result,
        )
    finally:
        feed._utc_now_iso = original

    assert result.available is True
    assert result.fetched_at == sentinel_now
    assert result.provider_as_of == issue
    assert (result.valid_at or "").startswith("2024-12-15T18")
    assert result.provider_as_of != result.valid_at
    ledger_as_of = nfl_ledger_as_of_from_run_inputs(
        weather_payload=result.as_dict()
    )
    assert ledger_as_of == issue
    assert ledger_as_of != kickoff_hour
    assert ledger_as_of != result.valid_at
    assert ledger_as_of != sentinel_now
    factors = (sourced.modifier or {}).get("applied_factors") or []
    assert factors
    for entry in factors:
        assert entry.get("timestamp") == issue
        assert entry.get("timestamp") != kickoff_hour
        assert entry.get("timestamp") != result.valid_at
    assert sourced.modifier.get("ledger_status") != "provenance_missing"


def test_fresh_fetch_without_provider_time_is_not_now_ledger(tmp_path: Path) -> None:
    """No observation/issue time → fetched_at is fetch clock, ledger missing."""
    import src.services.nfl_rest_weather_feed as feed
    from src.services.nfl_adjustment_ledger import nfl_ledger_as_of_from_run_inputs

    sentinel_now = "2099-01-01T00:00:00Z"

    def no_provider(**kwargs: Any) -> WeatherFetchResult:
        return WeatherFetchResult(
            available=True,
            wind_mph=12.0,
            precip=0.0,
            temp_f=40.0,
            source="open-meteo",
            status="ok",
        )

    g1 = _game(
        week=1,
        home="DEN",
        away="SEA",
        kickoff="2024-09-08T20:20:00.000Z",
        venue="Empower Field",
        season=2024,
    )
    g2 = _game(
        week=2,
        home="DEN",
        away="NYJ",
        kickoff="2024-09-12T00:15:00.000Z",
        venue="Empower Field",
        season=2024,
    )
    original = feed._utc_now_iso
    feed._utc_now_iso = lambda: sentinel_now
    try:
        sourced = source_game_card(
            g2,
            [g1, g2],
            fetch_weather=True,
            cache_dir=tmp_path,
            fetch_fn=no_provider,
        )
    finally:
        feed._utc_now_iso = original

    assert sourced.weather_meta.get("fetched_at") == sentinel_now
    assert not sourced.weather_meta.get("provider_as_of")
    assert sourced.modifier is not None
    assert sourced.modifier.get("ledger_status") == "provenance_missing"
    ledger_as_of = nfl_ledger_as_of_from_run_inputs(
        weather_payload=sourced.weather_meta
    )
    assert ledger_as_of is None
    assert ledger_as_of != sentinel_now


def test_fresh_fetch_provider_stamp_not_now_on_card(tmp_path: Path) -> None:
    import src.services.nfl_rest_weather_feed as feed

    sentinel_now = "2099-01-01T00:00:00Z"
    provider = "2024-12-15T14:00:00Z"

    def with_provider(**kwargs: Any) -> WeatherFetchResult:
        return WeatherFetchResult(
            available=True,
            wind_mph=12.0,
            precip=0.0,
            temp_f=40.0,
            source="open-meteo",
            status="ok",
            provider_as_of=provider,
        )

    g1 = _game(
        week=1,
        home="DEN",
        away="SEA",
        kickoff="2024-09-08T20:20:00.000Z",
        venue="Empower Field",
        season=2024,
    )
    g2 = _game(
        week=2,
        home="DEN",
        away="NYJ",
        kickoff="2024-09-12T00:15:00.000Z",
        venue="Empower Field",
        season=2024,
    )
    original = feed._utc_now_iso
    feed._utc_now_iso = lambda: sentinel_now
    try:
        sourced = source_game_card(
            g2,
            [g1, g2],
            fetch_weather=True,
            cache_dir=tmp_path,
            fetch_fn=with_provider,
        )
    finally:
        feed._utc_now_iso = original

    assert sourced.weather_meta.get("fetched_at") == sentinel_now
    assert sourced.weather_meta.get("provider_as_of") == provider
    factors = (sourced.modifier or {}).get("applied_factors") or []
    assert factors
    for entry in factors:
        assert entry.get("timestamp") == provider
        assert entry.get("timestamp") != sentinel_now


def test_versioned_cache_hit_discards_provider_as_of_equal_to_valid_at(
    tmp_path: Path,
) -> None:
    """Versioned cache hit: provider_as_of == valid_at is discarded (not a 281e replay)."""
    from src.services.nfl_adjustment_ledger import nfl_ledger_as_of_from_run_inputs

    kickoff = datetime(2024, 12, 15, 18, 0, tzinfo=timezone.utc)
    kickoff_hour = "2024-12-15T18:00:00Z"
    game_id = "2024-W02-NYJ@DEN"
    day = kickoff.date().isoformat()
    as_of = datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace(
        "+00:00", "Z"
    )
    poisoned = {
        "available": True,
        "wind_mph": 13.0,
        "precip": 0.0,
        "temp_f": 41.0,
        "source": "open-meteo",
        "status": "ok",
        "as_of": as_of,
        "fetched_at": "2024-12-15T12:00:00Z",
        "provider_as_of": kickoff_hour,
        "valid_at": kickoff_hour,
        "error": "",
        "cache_hit": False,
    }
    versioned = (
        tmp_path / f"{game_id}_{day}_open-meteo_{WEATHER_CACHE_SCHEMA}.json"
    )
    versioned.write_text(json.dumps(poisoned) + "\n", encoding="utf-8")

    def boom(**kwargs: Any) -> WeatherFetchResult:
        raise AssertionError("versioned TTL-fresh cache must not refetch")

    result = fetch_weather_cached(
        game_id=game_id,
        lat=39.7,
        lon=-105.0,
        kickoff=kickoff,
        cache_dir=tmp_path,
        fetch_fn=boom,
    )
    assert result.cache_hit is True
    assert not result.provider_as_of
    assert (result.valid_at or "").startswith("2024-12-15T18")
    ledger_as_of = nfl_ledger_as_of_from_run_inputs(weather_payload=result.as_dict())
    assert ledger_as_of is None
    assert ledger_as_of != kickoff_hour

    g1 = _game(
        week=1,
        home="DEN",
        away="SEA",
        kickoff="2024-09-08T20:20:00.000Z",
        venue="Empower Field",
        season=2024,
    )
    g2 = _game(
        week=2,
        home="DEN",
        away="NYJ",
        kickoff="2024-12-15T18:00:00.000Z",
        venue="Empower Field",
        season=2024,
    )
    sourced = source_game_card(
        g2,
        [g1, g2],
        fetch_weather=True,
        cache_dir=tmp_path,
        fetch_fn=boom,
    )
    assert not sourced.weather_meta.get("provider_as_of")
    assert sourced.modifier.get("ledger_status") == "provenance_missing"


def test_unversioned_281e2016_cache_without_valid_at_is_not_replayed(
    tmp_path: Path,
) -> None:
    """Realistic 281e2016 file: unversioned name, no valid_at, provider_as_of=kickoff hour.

    The versioned cache key must miss this file (refetch) or yield empty
    provider_as_of. Equality discard cannot help — there is no valid_at.
    """
    from src.services.nfl_adjustment_ledger import nfl_ledger_as_of_from_run_inputs

    kickoff = datetime(2024, 12, 15, 18, 0, tzinfo=timezone.utc)
    kickoff_hour = "2024-12-15T18:00:00Z"
    game_id = "2024-W02-NYJ@DEN"
    day = kickoff.date().isoformat()
    as_of = datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace(
        "+00:00", "Z"
    )
    legacy = {
        "available": True,
        "wind_mph": 13.0,
        "precip": 0.0,
        "temp_f": 41.0,
        "source": "open-meteo",
        "status": "ok",
        "as_of": as_of,
        "fetched_at": "2024-12-15T12:00:00Z",
        "provider_as_of": kickoff_hour,
        "error": "",
        "cache_hit": False,
    }
    unversioned = tmp_path / f"{game_id}_{day}_open-meteo.json"
    unversioned.write_text(json.dumps(legacy) + "\n", encoding="utf-8")

    def refetch(**kwargs: Any) -> WeatherFetchResult:
        return WeatherFetchResult(
            available=True,
            wind_mph=10.0,
            precip=0.0,
            temp_f=35.0,
            source="open-meteo",
            status="ok",
        )

    result = fetch_weather_cached(
        game_id=game_id,
        lat=39.7,
        lon=-105.0,
        kickoff=kickoff,
        cache_dir=tmp_path,
        fetch_fn=refetch,
    )
    assert result.cache_hit is False or not result.provider_as_of
    assert result.provider_as_of != kickoff_hour
    assert "2024-12-15T18" not in (result.provider_as_of or "")
    ledger_as_of = nfl_ledger_as_of_from_run_inputs(weather_payload=result.as_dict())
    assert ledger_as_of != kickoff_hour
    assert ledger_as_of is None or "2024-12-15T18" not in ledger_as_of

    g1 = _game(
        week=1,
        home="DEN",
        away="SEA",
        kickoff="2024-09-08T20:20:00.000Z",
        venue="Empower Field",
        season=2024,
    )
    g2 = _game(
        week=2,
        home="DEN",
        away="NYJ",
        kickoff="2024-12-15T18:00:00.000Z",
        venue="Empower Field",
        season=2024,
    )
    sourced = source_game_card(
        g2,
        [g1, g2],
        fetch_weather=True,
        cache_dir=tmp_path,
        fetch_fn=refetch,
    )
    assert sourced.weather_meta.get("provider_as_of") != kickoff_hour
    card_ledger = nfl_ledger_as_of_from_run_inputs(
        weather_payload=sourced.weather_meta
    )
    assert card_ledger != kickoff_hour
    assert card_ledger is None or "2024-12-15T18" not in card_ledger


def test_nws_start_time_without_issue_is_not_provider_as_of() -> None:
    """NWS period startTime is valid_at only. No updateTime → provenance_missing."""
    import src.services.nfl_rest_weather_feed as feed
    from src.services.nfl_adjustment_ledger import nfl_ledger_as_of_from_run_inputs

    sentinel_now = "2099-01-01T00:00:00Z"
    kickoff_hour = "2024-12-15T18:00:00Z"

    class _Points:
        def raise_for_status(self) -> None:
            return None

        def json(self) -> Dict[str, Any]:
            return {"properties": {"forecastHourly": "https://example.test/hourly"}}

    class _Forecast:
        def raise_for_status(self) -> None:
            return None

        def json(self) -> Dict[str, Any]:
            return {
                "properties": {
                    "periods": [
                        {
                            "startTime": kickoff_hour,
                            "windSpeed": "12 mph",
                            "temperature": 40,
                            "temperatureUnit": "F",
                        }
                    ],
                }
            }

    class _Sess:
        def get(self, url: str, *args: Any, **kwargs: Any) -> Any:
            if "points" in str(url):
                return _Points()
            return _Forecast()

    original = feed._utc_now_iso
    feed._utc_now_iso = lambda: sentinel_now
    try:
        result = fetch_weather_nws(
            lat=39.7,
            lon=-105.0,
            kickoff=datetime(2024, 12, 15, 18, 0, tzinfo=timezone.utc),
            session=_Sess(),
        )
    finally:
        feed._utc_now_iso = original

    assert result.available is True
    assert (result.valid_at or "").startswith("2024-12-15T18")
    assert not result.provider_as_of
    ledger_as_of = nfl_ledger_as_of_from_run_inputs(weather_payload=result.as_dict())
    assert ledger_as_of is None
    assert ledger_as_of != kickoff_hour
    assert ledger_as_of != result.valid_at


def test_fetch_fn_as_of_is_not_copied_to_provider_as_of(tmp_path: Path) -> None:
    """TTL / stub as_of is not an issue time and must not populate provider_as_of."""
    from src.services.nfl_adjustment_ledger import nfl_ledger_as_of_from_run_inputs

    stub_as_of = "2024-12-15T18:00:00Z"

    def only_as_of(**kwargs: Any) -> WeatherFetchResult:
        return WeatherFetchResult(
            available=True,
            wind_mph=12.0,
            precip=0.0,
            temp_f=40.0,
            source="open-meteo",
            status="ok",
            as_of=stub_as_of,
        )

    result = fetch_weather_cached(
        game_id="2024-W02-NYJ@DEN",
        lat=39.7,
        lon=-105.0,
        kickoff=datetime(2024, 12, 15, 18, 0, tzinfo=timezone.utc),
        cache_dir=tmp_path,
        fetch_fn=only_as_of,
    )
    assert result.cache_hit is False
    assert result.as_of == stub_as_of or result.as_of == ""
    assert not result.provider_as_of
    ledger_as_of = nfl_ledger_as_of_from_run_inputs(weather_payload=result.as_dict())
    assert ledger_as_of is None
    assert ledger_as_of != stub_as_of


def test_open_meteo_generationtime_ms_is_not_issue_time() -> None:
    """generationtime_ms is a duration, never provider_as_of."""
    import src.services.nfl_rest_weather_feed as feed
    from src.services.nfl_adjustment_ledger import nfl_ledger_as_of_from_run_inputs

    sentinel_now = "2099-01-01T00:00:00Z"
    window_now = datetime(2024, 12, 15, 12, 0, tzinfo=timezone.utc)
    gen_ms = 4.21

    class _Resp:
        def raise_for_status(self) -> None:
            return None

        def json(self) -> Dict[str, Any]:
            return {
                "generationtime_ms": gen_ms,
                "hourly": {
                    "time": ["2024-12-15T17:00", "2024-12-15T18:00"],
                    "temperature_2m": [40.0, 41.0],
                    "windspeed_10m": [12.0, 13.0],
                    "precipitation": [0.0, 0.0],
                },
            }

    class _Sess:
        def get(self, *args: Any, **kwargs: Any) -> _Resp:
            return _Resp()

    class _FrozenDateTime(datetime):
        @classmethod
        def now(cls, tz=None):
            if tz is None:
                return window_now.replace(tzinfo=None)
            return window_now.astimezone(tz)

    original_now = feed._utc_now_iso
    original_dt = feed.datetime
    feed._utc_now_iso = lambda: sentinel_now
    feed.datetime = _FrozenDateTime
    try:
        result = fetch_weather_open_meteo(
            lat=39.7,
            lon=-105.0,
            kickoff=datetime(2024, 12, 15, 18, 0, tzinfo=timezone.utc),
            session=_Sess(),
        )
    finally:
        feed._utc_now_iso = original_now
        feed.datetime = original_dt

    assert result.available is True
    assert not result.provider_as_of
    assert result.provider_as_of != str(gen_ms)
    ledger_as_of = nfl_ledger_as_of_from_run_inputs(weather_payload=result.as_dict())
    assert ledger_as_of is None
    assert ledger_as_of != str(gen_ms)

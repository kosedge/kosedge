"""NC-02 regression: bare (home, away) odds fallback must fail closed on season/date mismatch.

Fabricated synthetic inputs only (seasons 2098/2099, fictional teams NRP/SBR).
"""

from __future__ import annotations

from src.services.nfl_t4_display_contract import match_unique_odds_event


def _nc02_wrong_year_event(**overrides: object) -> dict:
    event = {
        "event_id": "evt-wrong-year-2098",
        "season": 2098,
        "week": 5,
        "home_abbr": "SBR",
        "away_abbr": "NRP",
        "commence_time": "2098-10-05T17:00:00Z",
    }
    event.update(overrides)
    return event


def test_nc02_wrong_year_single_event_fails_closed() -> None:
    # Exact Stream D NC-02 input: season-2099 game, sole season-2098 odds event.
    matched = match_unique_odds_event(
        [_nc02_wrong_year_event()],
        game_id="2099_05_NRP_SBR",
        home_abbr="SBR",
        away_abbr="NRP",
        start_time="2099-10-05T17:00:00Z",
        week=5,
        season=2099,
    )
    assert matched is None


def test_nc02_wrong_year_season_only_no_times_fails_closed() -> None:
    event = _nc02_wrong_year_event()
    del event["commence_time"]
    matched = match_unique_odds_event(
        [event],
        home_abbr="SBR",
        away_abbr="NRP",
        season=2099,
    )
    assert matched is None


def test_nc02_wrong_date_same_season_fails_closed() -> None:
    # Same season and week label, kickoff 7 days off: outside the 18h window.
    event = _nc02_wrong_year_event(
        event_id="evt-wrong-date-2099",
        season=2099,
        commence_time="2099-10-12T17:00:00Z",
    )
    matched = match_unique_odds_event(
        [event],
        game_id="2099_05_NRP_SBR",
        home_abbr="SBR",
        away_abbr="NRP",
        start_time="2099-10-05T17:00:00Z",
        season=2099,
    )
    assert matched is None


def test_nc02_wrong_date_game_date_only_fails_closed() -> None:
    # No start_time: the date stage allows +/-1 day of game_date; 7 days off must fail.
    event = _nc02_wrong_year_event(
        event_id="evt-wrong-date-2099",
        season=2099,
        commence_time="2099-10-12T17:00:00Z",
    )
    del event["week"]
    matched = match_unique_odds_event(
        [event],
        home_abbr="SBR",
        away_abbr="NRP",
        game_date="2099-10-05",
        season=2099,
    )
    assert matched is None


def test_nc02_correct_match_same_season_same_kickoff() -> None:
    event = _nc02_wrong_year_event(
        event_id="evt-correct-2099",
        season=2099,
        commence_time="2099-10-05T17:00:00Z",
    )
    matched = match_unique_odds_event(
        [event],
        game_id="2099_05_NRP_SBR",
        home_abbr="SBR",
        away_abbr="NRP",
        start_time="2099-10-05T17:00:00Z",
        week=5,
        season=2099,
    )
    assert matched is not None
    assert matched["event_id"] == "evt-correct-2099"


def test_nc02_correct_bare_pair_fallback_still_matches() -> None:
    # Reaches the bare-pair fallback: event has no week and no commence_time,
    # season agrees. The unique-pair rule is preserved for compatible events.
    event = _nc02_wrong_year_event(event_id="evt-bare-2099", season=2099)
    del event["week"]
    del event["commence_time"]
    matched = match_unique_odds_event(
        [event],
        home_abbr="SBR",
        away_abbr="NRP",
        start_time="2099-10-05T17:00:00Z",
        week=5,
        season=2099,
    )
    assert matched is not None
    assert matched["event_id"] == "evt-bare-2099"


def test_nc02_january_playoff_same_nfl_season_matches() -> None:
    # NFL season 2099 playoffs kick off in January 2100: season field, not
    # calendar year, decides; identical kickoff is inside the window.
    event = _nc02_wrong_year_event(
        event_id="evt-playoff-2099",
        season=2099,
        week=20,
        commence_time="2100-01-17T20:00:00Z",
    )
    matched = match_unique_odds_event(
        [event],
        home_abbr="SBR",
        away_abbr="NRP",
        start_time="2100-01-17T20:00:00Z",
        season=2099,
    )
    assert matched is not None
    assert matched["event_id"] == "evt-playoff-2099"


def test_nc02_no_temporal_context_unique_pair_unchanged() -> None:
    # Existing contract (test_d3_ambiguous_team_pair_fails_closed): a unique
    # pair with no season/time/date on the game still matches.
    matched = match_unique_odds_event(
        [{"home_abbr": "SBR", "away_abbr": "NRP", "market_spread_home": -3.5}],
        game_id="2099_05_NRP_SBR",
        home_abbr="SBR",
        away_abbr="NRP",
    )
    assert matched is not None
    assert matched["market_spread_home"] == -3.5

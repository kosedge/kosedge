"""Protected evaluation data constants."""

from __future__ import annotations

from datetime import date
from pathlib import Path

REPO = Path(__file__).resolve().parents[5]
WEB = REPO / "apps" / "web"

HOLDOUT_ID = "ncaam_holdout_2024_25_v1_1"
HOLDOUT_ID_V1 = "ncaam_holdout_2024_25_v1"
SEASON_KEY = "2024-25"
SEASON_END_YEAR = 2025
WINDOW_START = date(2024, 11, 4)
WINDOW_END = date(2025, 4, 8)
PACKAGE_VERSION = "v1.1"
SUPERSEDED_PACKAGE_VERSION = "v1"

SCHEMA_VERSION_SCHEDULE = "ncaam-schedule-sot-v1"
SCHEMA_VERSION_VENUE = "ncaam-venue-contract-v1"
SCHEMA_VERSION_FEATURE = "ncaam-holdout-feature-v1"
SCHEMA_VERSION_LABEL = "ncaam-holdout-label-v1"
SCHEMA_VERSION_SEAL = "ncaam-holdout-seal-v1"
SCHEMA_VERSION_PACKAGE = "ncaam-holdout-package-v1"

FEATURE_SCHEMA_VERSION = SCHEMA_VERSION_FEATURE
LABEL_SCHEMA_VERSION = SCHEMA_VERSION_LABEL
PACKAGE_SCHEMA_VERSION = SCHEMA_VERSION_PACKAGE

OUT_ROOT = REPO / "data" / "ops" / "lab" / "ncaam" / "holdout_2024_25"
RAW_ESPN_DIR = OUT_ROOT / "raw" / "espn_scoreboard"
SCHEDULE_DIR = OUT_ROOT / "schedule_sot"
VENUE_DIR = OUT_ROOT / "venue"
KENPOM_DIR = OUT_ROOT / "kenpom_audit"
ODDS_DIR = OUT_ROOT / "odds_audit"
# Legacy flat layout under OUT_ROOT. Non-authoritative once CURRENT exists.
# Governed readers must use ncaam_lab.holdout_2425.active_release (CR7).
FEATURE_DIR = OUT_ROOT / "feature_package"
LABEL_DIR = OUT_ROOT / "label_package"
SEAL_DIR = OUT_ROOT / "seal"
QUARANTINE_DIR = OUT_ROOT / "quarantine"
REJECTED_DIR = OUT_ROOT / "rejected"
COVERAGE_DIR = OUT_ROOT / "coverage_26b"
SEAL_ARCHIVE_DIR = OUT_ROOT / "seal_archive"

# Declared pack basename / pre-CURRENT path only. After CURRENT promote the
# authoritative protected evaluation pack lives under the active release — not
# this flat model-service data path. Readers: active_release.load_canonical_pack().
CANONICAL_PACK_PATH = (
    REPO
    / "services"
    / "model-service"
    / "src"
    / "services"
    / "ncaam_schedule"
    / "data"
    / "ncaam_official_schedule_2024_25.json"
)
KENPOM_SNAPSHOT_DIR = WEB / "data" / "processed" / "kenpom_snapshots"
ODDS_PARQUET = WEB / "data" / "processed" / "ncaab_historical_odds_open_close.parquet"

ESPN_SCOREBOARD = (
    "https://site.web.api.espn.com/apis/site/v2/sports/basketball/"
    "mens-college-basketball/scoreboard"
)
HISTORICAL_STATIC_RECONSTRUCTION = "HISTORICAL_STATIC_RECONSTRUCTION"
VENUE_STATUS = ("confirmed_home", "confirmed_neutral", "unknown")

READINESS_STATUSES = (
    "SEALED_AND_REPRESENTATIVE",
    "SEALED_WITH_DOCUMENTED_COVERAGE_LIMITATION",
    "SEALED_COVERAGE_REVIEW_REQUIRED",
    "BLOCKED_IDENTITY",
    "BLOCKED_TIMESTAMP_INTEGRITY",
    "BLOCKED_STORAGE_ARCHITECTURE",
    "BLOCKED_MULTIPLE",
    # Legacy 2.6A labels retained for fixture compatibility only.
    "SEALED_AND_READY",
    "BLOCKED_PIT_KENPOM",
    "BLOCKED_B1_ODDS",
    "BLOCKED_OUTCOMES",
    "BLOCKED_VENUE_CONTRACT",
)

# Power-conference short codes as used in KenPom confshort (feature-only slices).
POWER_CONF_SHORT = frozenset(
    {"ACC", "B10", "B12", "BE", "P12", "SEC", "Amer", "MWC", "WCC", "A10"}
)

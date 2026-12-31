-- 057_nfl_model_kei_fair_columns.sql
-- FILE ONLY — do not apply this migration in this change.
-- Persist raw model fair separately from KEI-adjusted fair on
-- nfl_market_projections. Existing spread_home / fair_home_ml /
-- home_win_prob / total_mean stay as deprecated KEI aliases.

ALTER TABLE nfl_market_projections
  ADD COLUMN IF NOT EXISTS model_fair_spread_home numeric,
  ADD COLUMN IF NOT EXISTS model_fair_total numeric,
  ADD COLUMN IF NOT EXISTS model_fair_home_ml int,
  ADD COLUMN IF NOT EXISTS model_fair_away_ml int,
  ADD COLUMN IF NOT EXISTS model_fair_home_win_prob numeric,
  ADD COLUMN IF NOT EXISTS model_fair_away_win_prob numeric,
  ADD COLUMN IF NOT EXISTS kei_fair_spread_home numeric,
  ADD COLUMN IF NOT EXISTS kei_fair_total numeric,
  ADD COLUMN IF NOT EXISTS kei_fair_home_ml int,
  ADD COLUMN IF NOT EXISTS kei_fair_away_ml int,
  ADD COLUMN IF NOT EXISTS kei_fair_home_win_prob numeric,
  ADD COLUMN IF NOT EXISTS kei_fair_away_win_prob numeric;

COMMENT ON COLUMN nfl_market_projections.model_fair_spread_home IS
  'Raw research / pre-blend Monte Carlo home spread; never copy from KEI';
COMMENT ON COLUMN nfl_market_projections.kei_fair_spread_home IS
  'KEI-adjusted product home spread';
COMMENT ON COLUMN nfl_market_projections.spread_home IS
  'DEPRECATED alias of kei_fair_spread_home (KEI product line)';
COMMENT ON COLUMN nfl_market_projections.fair_home_ml IS
  'DEPRECATED alias of kei_fair_home_ml (KEI product line)';
COMMENT ON COLUMN nfl_market_projections.fair_away_ml IS
  'DEPRECATED alias of kei_fair_away_ml (KEI product line)';
COMMENT ON COLUMN nfl_market_projections.home_win_prob IS
  'DEPRECATED alias of kei_fair_home_win_prob (KEI product line)';
COMMENT ON COLUMN nfl_market_projections.away_win_prob IS
  'DEPRECATED alias of kei_fair_away_win_prob (KEI product line)';
COMMENT ON COLUMN nfl_market_projections.total_mean IS
  'DEPRECATED alias of kei_fair_total (KEI product line)';

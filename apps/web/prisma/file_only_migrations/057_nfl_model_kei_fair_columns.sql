-- FILE ONLY. Do not apply. Not a prisma migrate deploy revision.
-- Mirrors infra/db/057_nfl_model_kei_fair_columns.sql for the NFL
-- market-projections pair (model_fair_* vs kei_fair_*).
-- Existing spread_home / fair_* / *_win_prob / total_mean stay as
-- deprecated KEI aliases.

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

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

-- Append-only fair-adjustment ledger (model → KEI). FILE ONLY — not applied.
CREATE TABLE IF NOT EXISTS nfl_fair_adjustment_ledger (
  id bigserial PRIMARY KEY,
  game_id uuid NOT NULL,
  market text NOT NULL,
  ts timestamptz NOT NULL,
  source text NOT NULL,
  reason text NOT NULL,
  magnitude numeric NOT NULL,
  before_value numeric NOT NULL,
  after_value numeric NOT NULL
);

CREATE OR REPLACE FUNCTION nfl_fair_adjustment_ledger_append_only()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'UPDATE' OR TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'nfl_fair_adjustment_ledger is append-only';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_nfl_fair_adjustment_ledger_append_only
  ON nfl_fair_adjustment_ledger;
CREATE TRIGGER trg_nfl_fair_adjustment_ledger_append_only
  BEFORE UPDATE OR DELETE ON nfl_fair_adjustment_ledger
  FOR EACH ROW
  EXECUTE PROCEDURE nfl_fair_adjustment_ledger_append_only();

COMMENT ON TABLE nfl_fair_adjustment_ledger IS
  'Append-only T3 fair ledger (spread home-perspective points, total points, ml win prob). FILE ONLY.';

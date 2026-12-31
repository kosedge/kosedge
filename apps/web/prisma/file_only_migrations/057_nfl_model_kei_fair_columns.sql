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

-- Append-only fair-adjustment ledger. FILE ONLY — not applied.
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

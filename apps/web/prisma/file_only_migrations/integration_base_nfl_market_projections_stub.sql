-- Integration stub only. Not a prisma migrate deploy revision.
-- 057 ALTERs warehouse nfl_market_projections (infra/db/011). That table is
-- not in the web Prisma schema. This stub has no FK to warehouse games(id)
-- so a disposable billing DB can apply 057 without 001–056.

CREATE TABLE IF NOT EXISTS nfl_market_projections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id uuid NOT NULL,
  model_version text NOT NULL DEFAULT 'integration-stub',
  simulation_count int NOT NULL DEFAULT 0,
  home_win_prob numeric,
  away_win_prob numeric,
  total_mean numeric,
  spread_home numeric,
  fair_home_ml int,
  fair_away_ml int,
  projection jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT NOW()
);

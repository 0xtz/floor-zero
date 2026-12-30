-- hero stats for the Guild board.
-- the types are worked out from the queries in src/routes/api/stats.ts.
-- better-auth makes its own tables (user, session, ...) with its CLI.
CREATE TABLE IF NOT EXISTS hero_stats (
  user_id TEXT PRIMARY KEY,
  hero_name TEXT NOT NULL,
  avatar_id TEXT NOT NULL DEFAULT 'explorer',
  level INTEGER NOT NULL DEFAULT 0,
  -- deepest floor cleared, 0 to 10
  deepest_floor INTEGER NOT NULL DEFAULT 0,
  gold INTEGER NOT NULL DEFAULT 0,
  xp INTEGER NOT NULL DEFAULT 0,
  skills TEXT[] NOT NULL DEFAULT '{}',
  save_words INTEGER[],
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

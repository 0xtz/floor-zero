-- hero stats for the Guild board. db/migrate.ts runs this file: only CREATE ... IF NOT EXISTS and ADD COLUMN IF NOT EXISTS here.
-- the types are worked out from the queries in src/routes/api/stats.ts.
-- better-auth makes its own tables (user, session, rateLimit, ...). they come first: hero_stats points at "user".
CREATE TABLE IF NOT EXISTS hero_stats (
  user_id TEXT PRIMARY KEY REFERENCES "user" (id) ON DELETE CASCADE,
  hero_name TEXT NOT NULL,
  avatar_id TEXT NOT NULL DEFAULT 'explorer',
  level INTEGER NOT NULL DEFAULT 0 CHECK (level >= 0),
  -- deepest floor cleared, 0 to 10
  deepest_floor INTEGER NOT NULL DEFAULT 0 CHECK (deepest_floor >= 0),
  gold INTEGER NOT NULL DEFAULT 0 CHECK (gold >= 0),
  xp INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0),
  skills TEXT[] NOT NULL DEFAULT '{}',
  save_words INTEGER[],
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- the hero as he was before a save replaced him: the first change in each hour (UTC), the newest 20 hours.
-- to set a hero back, copy save_words from here into hero_stats
CREATE TABLE IF NOT EXISTS hero_save_history (
  user_id TEXT NOT NULL,
  -- the hour in which he was replaced
  replaced_hour TIMESTAMPTZ NOT NULL,
  -- when these words were saved
  saved_at TIMESTAMPTZ NOT NULL,
  save_words INTEGER[] NOT NULL,
  PRIMARY KEY (user_id, replaced_hour)
);

-- when a party server locked this hero; NULL means not in a party.
-- safe to run twice, and older servers keep working without it.
ALTER TABLE hero_stats ADD COLUMN IF NOT EXISTS in_party_since TIMESTAMPTZ;

-- when a party server last saved this hero. a browser that loaded him before that may not save over it.
ALTER TABLE hero_stats ADD COLUMN IF NOT EXISTS party_saved_at TIMESTAMPTZ;

-- chosen title (1..6, NULL = none) and best solo floor 10 time in tenths of a second (NULL = none).
-- safe to run twice, and the server works before these columns are added.
ALTER TABLE hero_stats ADD COLUMN IF NOT EXISTS chosen_title INTEGER;
ALTER TABLE hero_stats ADD COLUMN IF NOT EXISTS best_floor10_tenths INTEGER;

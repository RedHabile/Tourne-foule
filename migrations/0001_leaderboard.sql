CREATE TABLE IF NOT EXISTS leaderboard_players (
  device_key TEXT PRIMARY KEY,
  id TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  score INTEGER NOT NULL CHECK (score > 0),
  mode TEXT NOT NULL CHECK (mode IN ('express', 'classic', 'marathon')),
  achieved INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS leaderboard_score_order
  ON leaderboard_players (score DESC, achieved ASC, id ASC);

CREATE TABLE IF NOT EXISTS leaderboard_rate_limits (
  bucket TEXT PRIMARY KEY,
  hits INTEGER NOT NULL,
  minute_bucket INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS leaderboard_rate_limits_minute
  ON leaderboard_rate_limits (minute_bucket);

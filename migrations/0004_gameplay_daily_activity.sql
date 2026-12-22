-- Additive, independent of ranking and per-visit IDs. JST day is an integer.
-- No session ID, IP, user agent, ranking identity, or raw URL is stored here.
CREATE TABLE IF NOT EXISTS gameplay_daily_activity (
  visitor_hash TEXT NOT NULL CHECK(length(visitor_hash)=64),
  day_jst INTEGER NOT NULL,
  played INTEGER NOT NULL CHECK(played IN (0,1)),
  PRIMARY KEY(visitor_hash, day_jst)
);
CREATE INDEX IF NOT EXISTS gameplay_daily_activity_day ON gameplay_daily_activity(day_jst,played);

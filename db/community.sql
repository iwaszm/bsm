CREATE TABLE IF NOT EXISTS community_observation (
 station TEXT, day TEXT, trip TEXT, seq INTEGER, line TEXT, direction TEXT,
 minute INTEGER, planned INTEGER, measured INTEGER, seen INTEGER, delay INTEGER,
 status TEXT, PRIMARY KEY(station,day,trip,seq)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS community_reference ON community_observation(station,line,direction,minute,day);
CREATE INDEX IF NOT EXISTS community_retention ON community_observation(day);
CREATE TABLE IF NOT EXISTS community_health(
 day TEXT PRIMARY KEY, polls INTEGER DEFAULT 0, errors INTEGER DEFAULT 0,
 last_ok INTEGER, feed_at INTEGER, trips INTEGER, updates INTEGER,
 last_error TEXT
);

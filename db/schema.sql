CREATE TABLE IF NOT EXISTS observation (
 station TEXT, day TEXT, trip TEXT, seq INTEGER, line TEXT, direction TEXT,
 minute INTEGER, planned INTEGER, measured INTEGER, seen INTEGER, delay INTEGER,
 status TEXT, PRIMARY KEY(station,day,trip,seq)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS reference ON observation(station,line,direction,minute,day);
CREATE INDEX IF NOT EXISTS retention ON observation(day);
CREATE TABLE IF NOT EXISTS health(
 day TEXT PRIMARY KEY, polls INTEGER DEFAULT 0, errors INTEGER DEFAULT 0,
 last_ok INTEGER, feed_at INTEGER, trips INTEGER, updates INTEGER,
 last_error TEXT
);
CREATE TABLE IF NOT EXISTS quality(
 day TEXT, station TEXT, line TEXT, direction TEXT, scheduled INTEGER, 
 PRIMARY KEY(day, station,line,direction)
) WITHOUT ROWID;

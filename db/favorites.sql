-- Independent from the 30-day delay archive.
CREATE TABLE IF NOT EXISTS favorite_state (
  station_id TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK(revision>0),
  active INTEGER NOT NULL CHECK(active IN (0,1)),
  withdrawn_at INTEGER,
  PRIMARY KEY(station_id,token_hash)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS favorite_expiry ON favorite_state(withdrawn_at) WHERE active=0;
CREATE VIEW IF NOT EXISTS favorite_counts AS
 SELECT station_id,COUNT(*) AS favorites FROM favorite_state WHERE active=1 GROUP BY station_id;

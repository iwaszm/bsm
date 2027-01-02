CREATE TABLE IF NOT EXISTS display_cancel (
 station TEXT NOT NULL, call TEXT NOT NULL, measured INTEGER NOT NULL,
 expires INTEGER NOT NULL, PRIMARY KEY(station, call)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS display_expiry ON display_cancel(expires);

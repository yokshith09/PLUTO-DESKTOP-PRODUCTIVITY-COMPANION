-- "Used" beside "open": installs whose window somebody opened, or whose pet they picked up, that
-- day. Separate tables, not a new column, so pasting tables.sql a second time stays harmless.

-- Kept 35 days, then folded into daily_used_totals.
CREATE TABLE IF NOT EXISTS daily_used (
  day     TEXT NOT NULL,
  id_hash TEXT NOT NULL,
  PRIMARY KEY (day, id_hash)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS daily_used_totals (
  day  TEXT PRIMARY KEY,
  used INTEGER NOT NULL
);

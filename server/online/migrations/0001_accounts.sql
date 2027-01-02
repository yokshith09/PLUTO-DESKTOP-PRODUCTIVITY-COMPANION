-- Pluto accounts (ONLINE_PLAN ON-2): a database of its own, apart from the counts.
-- No email address is stored: `who` is the address scrambled with ACCOUNT_KEY, which is not in here.
CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  who TEXT NOT NULL UNIQUE,
  adult_day TEXT NOT NULL,   -- the day the person said they are 18 or over
  joined_day TEXT NOT NULL,
  last_day TEXT NOT NULL
);
-- One row for each signed-in computer. The key itself is only on that computer.
CREATE TABLE IF NOT EXISTS sessions (
  key_hash TEXT PRIMARY KEY,
  account TEXT NOT NULL,
  os TEXT NOT NULL,
  last_day TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_account ON sessions (account);
-- Codes sent by email. Each works once, for ten minutes; the row goes after a day, because it also
-- counts how many were asked for.
CREATE TABLE IF NOT EXISTS codes (
  ticket TEXT PRIMARY KEY,
  who TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  asked INTEGER NOT NULL,    -- milliseconds since 1970
  tries INTEGER NOT NULL DEFAULT 0,
  used INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS codes_who ON codes (who, asked);
CREATE INDEX IF NOT EXISTS codes_asked ON codes (asked);

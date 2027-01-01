-- The paid-plan waitlist and "invite a friend". Run once, after 0001_init.sql.

-- People who asked to hear about the paid plan, from the website form, with their consent.
-- This is the only table that holds personal data: the email address they typed.
CREATE TABLE IF NOT EXISTS waitlist (
  email     TEXT PRIMARY KEY,  -- lower case
  want      TEXT NOT NULL,     -- what they would most want: see WANTS in src/waitlist.ts, or 'unsaid'
  page      TEXT NOT NULL,     -- the website page the form was on
  day       TEXT NOT NULL,     -- YYYY-MM-DD (UTC)
  hour      TEXT NOT NULL,     -- YYYY-MM-DDTHH (UTC), to cap how many can join per hour
  CHECK (length(email) BETWEEN 6 AND 254)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS waitlist_hour ON waitlist (hour);

-- One invite code per install, made the first time it opens "Invite a friend".
CREATE TABLE IF NOT EXISTS referral_codes (
  id_hash TEXT PRIMARY KEY,
  code    TEXT NOT NULL UNIQUE,
  day     TEXT NOT NULL
) WITHOUT ROWID;

-- Who came through whose code. One row per invited install, ever: the primary key is what stops
-- a second reward for the same friend. activated_day is set by the server only (see activate()).
CREATE TABLE IF NOT EXISTS referrals (
  friend_hash   TEXT PRIMARY KEY,
  referrer_hash TEXT NOT NULL,
  redeemed_day  TEXT NOT NULL,
  activated_day TEXT,
  CHECK (friend_hash <> referrer_hash)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS referrals_referrer ON referrals (referrer_hash, activated_day);

-- Characters an install chose with a credit. The primary key makes choosing twice harmless.
CREATE TABLE IF NOT EXISTS unlocks (
  id_hash TEXT NOT NULL,
  item    TEXT NOT NULL,
  day     TEXT NOT NULL,
  PRIMARY KEY (id_hash, item)
) WITHOUT ROWID;

-- The early offers page: how often it was opened and each Buy button pressed, per day. Only
-- numbers: nothing about who. Payments are counted by the payment company, not here.
CREATE TABLE IF NOT EXISTS offer_counts (
  day   TEXT NOT NULL,
  what  TEXT NOT NULL,       -- visit | limits | worklog
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, what)
) WITHOUT ROWID;

-- Codes that didn't match, per install and day: slows down guessing. Deleted by the daily cron.
CREATE TABLE IF NOT EXISTS referral_tries (
  id_hash TEXT NOT NULL,
  day     TEXT NOT NULL,
  n       INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (id_hash, day)
) WITHOUT ROWID;

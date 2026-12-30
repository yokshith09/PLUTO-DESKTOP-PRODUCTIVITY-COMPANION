import type { D1Like } from "./api";
import { json, textFields } from "./http";

/**
 * Invite a friend (FR-04, FR-122): every FRIENDS_PER_REWARD friends who really use Pluto give the
 * inviter a credit for one new character. The friend gets one credit of their own, once, for
 * joining and really using it. Everything is decided here; the app only shows it.
 *
 *   POST /v1/referral/status  {install_id, token}         my code, my friends, my credits
 *   POST /v1/referral/redeem  {install_id, token, code}   "a friend invited me"
 *   POST /v1/referral/claim   {install_id, token, item}   spend a credit on a character
 *
 * Entering a code gives nothing. A friend counts once their install has been open on ACTIVE_DAYS
 * different days (the server's days, from its own daily count) since the code was entered.
 * Cosmetic only: no feature is ever behind this.
 */
export const UNLOCKABLE = ["linklings", "patch", "glitchbit", "scrib", "zip", "puddle", "mushi", "jelli", "astro"] as const;
export const ACTIVE_DAYS = 3;
/** Friends who really use Pluto, for one character (owner 2026-12-30). */
export const FRIENDS_PER_REWARD = 2;
/** Only a new install can be "invited": the code goes in within this many days of the first open. */
export const NEW_FOR_DAYS = 14;
/** Rewards from inviting stop here: one for each unlockable character. */
export const MAX_REWARDS = UNLOCKABLE.length;
/** At most this many friends can enter one code on one day. */
export const REDEEMS_PER_CODE_PER_DAY = 10;
/** Wrong codes one install may try in a day. */
export const WRONG_CODES_PER_DAY = 10;

// 32 characters without the look-alikes I, O, 0 and 1, so a random byte maps to them evenly.
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const newCode = () => [...crypto.getRandomValues(new Uint8Array(8))].map((b) => LETTERS[b % 32]).join("");
/** As typed: any case, with or without the dash and spaces. */
export function cleanCode(raw: string | undefined): string | null {
  const c = (raw ?? "").toUpperCase().replace(/[\s-]/g, "");
  return c.length === 8 && [...c].every((x) => LETTERS.includes(x)) ? c : null;
}

export interface ReferralStatus {
  code: string;
  friends: { waiting: number; active: number };
  /** How many active friends one character takes, so the app can say "1 of 2" without knowing the rule. */
  friends_per_reward: number;
  /** Whether this install came through a friend's code, and whether that has paid out. */
  invited: "no" | "waiting" | "active";
  credits: number;
  unlocked: string[];
}

const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 864e5);

/** Credits earned so far: one per FRIENDS_PER_REWARD activated friends (whole ones, capped) plus one for having been invited. */
const EARNED =
  `(SELECT MIN(?, COUNT(*) / ${FRIENDS_PER_REWARD}) FROM referrals WHERE referrer_hash = ? AND activated_day IS NOT NULL) + ` +
  "(SELECT COUNT(*) FROM referrals WHERE friend_hash = ? AND activated_day IS NOT NULL)";

async function codeOf(db: D1Like, me: string, today: string): Promise<string> {
  for (let i = 0; i < 5; i++) {
    const row = await db.prepare("SELECT code FROM referral_codes WHERE id_hash = ?").bind(me).first<{ code: string }>();
    if (row) return row.code;
    // IGNORE covers both a code that is taken (try another) and a second request at the same time.
    await db.prepare("INSERT OR IGNORE INTO referral_codes (id_hash, code, day) VALUES (?, ?, ?)").bind(me, newCode(), today).run();
  }
  const row = await db.prepare("SELECT code FROM referral_codes WHERE id_hash = ?").bind(me).first<{ code: string }>();
  if (!row) throw new Error("no free code");
  return row.code;
}

async function status(db: D1Like, me: string, today: string): Promise<ReferralStatus> {
  const code = await codeOf(db, me, today);
  const f = await db.prepare("SELECT COUNT(*) AS n, COUNT(activated_day) AS active FROM referrals WHERE referrer_hash = ?").bind(me).first<{ n: number; active: number }>();
  const mine = await db.prepare("SELECT activated_day FROM referrals WHERE friend_hash = ?").bind(me).first<{ activated_day: string | null }>();
  const earned = await db.prepare(`SELECT ${EARNED} AS n`).bind(MAX_REWARDS, me, me).first<{ n: number }>();
  const unlocked = (await db.prepare("SELECT item FROM unlocks WHERE id_hash = ? ORDER BY day, item").bind(me).all<{ item: string }>()).results.map((r) => String(r.item));
  const active = Number(f?.active ?? 0);
  return {
    code,
    friends: { waiting: Number(f?.n ?? 0) - active, active },
    friends_per_reward: FRIENDS_PER_REWARD,
    invited: mine ? (mine.activated_day ? "active" : "waiting") : "no",
    credits: Math.max(0, Number(earned?.n ?? 0) - unlocked.length),
    unlocked,
  };
}

const no = (reason: string, error: string, http = 409) => json({ reason, error }, http);

async function redeem(db: D1Like, me: string, raw: string | undefined, today: string): Promise<Response> {
  const tries = await db.prepare("SELECT n FROM referral_tries WHERE id_hash = ? AND day = ?").bind(me, today).first<{ n: number }>();
  if (Number(tries?.n ?? 0) >= WRONG_CODES_PER_DAY) return no("slow-down", "Too many tries today. Try again tomorrow.", 429);
  const code = cleanCode(raw);
  const owner = code && (await db.prepare("SELECT id_hash FROM referral_codes WHERE code = ?").bind(code).first<{ id_hash: string }>());
  if (!owner) {
    await db.prepare("INSERT INTO referral_tries (id_hash, day, n) VALUES (?, ?, 1) ON CONFLICT(id_hash, day) DO UPDATE SET n = n + 1").bind(me, today).run();
    return no("unknown-code", "That code doesn't exist. Check it with your friend.", 404);
  }
  const friend = owner.id_hash;
  if (friend === me) return no("own-code", "That is your own code.");
  const already = await db.prepare("SELECT referrer_hash FROM referrals WHERE friend_hash = ?").bind(me).first<{ referrer_hash: string }>();
  if (already) {
    // The same code again (a lost answer, a double click) is not an error and changes nothing.
    return already.referrer_hash === friend ? json(await status(db, me, today)) : no("already-invited", "You already used a friend's code.");
  }
  const install = await db.prepare("SELECT first_seen FROM installs WHERE id_hash = ?").bind(me).first<{ first_seen: string }>();
  if (!install || daysBetween(install.first_seen, today) > NEW_FOR_DAYS) return no("not-new", `A code works in the first ${NEW_FOR_DAYS} days after installing Pluto.`);
  const back = await db.prepare("SELECT 1 AS ok FROM referrals WHERE friend_hash = ? AND referrer_hash = ?").bind(friend, me).first();
  if (back) return no("each-other", "You invited this friend, so their code can't invite you.");
  const busy = await db.prepare("SELECT COUNT(*) AS n FROM referrals WHERE referrer_hash = ? AND redeemed_day = ?").bind(friend, today).first<{ n: number }>();
  if (Number(busy?.n ?? 0) >= REDEEMS_PER_CODE_PER_DAY) return no("code-busy", "This code was used a lot today. Try again tomorrow.", 429);
  await db.prepare("INSERT OR IGNORE INTO referrals (friend_hash, referrer_hash, redeemed_day) VALUES (?, ?, ?)").bind(me, friend, today).run();
  return json(await status(db, me, today));
}

async function claim(db: D1Like, me: string, item: string | undefined, today: string): Promise<Response> {
  if (!item || !(UNLOCKABLE as readonly string[]).includes(item)) return no("unknown-item", "That character can't be unlocked.", 404);
  // One statement: two requests at once can't spend the same credit, and choosing the same
  // character again costs nothing.
  await db.prepare(
    `INSERT OR IGNORE INTO unlocks (id_hash, item, day) SELECT ?, ?, ? WHERE (SELECT COUNT(*) FROM unlocks WHERE id_hash = ?) < ${EARNED}`,
  ).bind(me, item, today, me, MAX_REWARDS, me, me).run();
  const now = await status(db, me, today);
  return now.unlocked.includes(item) ? json(now) : no("no-credit", `You have no credit left. ${FRIENDS_PER_REWARD} friends who use Pluto get you one.`);
}

/** `me` is the install's scrambled number, already checked against its token by the caller. */
export async function referral(route: "status" | "redeem" | "claim", db: D1Like, me: string, body: Record<string, string>, today: string): Promise<Response> {
  if (route === "redeem") return redeem(db, me, body.code, today);
  if (route === "claim") return claim(db, me, body.item, today);
  return json(await status(db, me, today));
}

export const REFERRAL_FIELDS = { status: ["install_id", "token"], redeem: ["install_id", "token", "code"], claim: ["install_id", "token", "item"] } as const;
export const referralBody = (route: keyof typeof REFERRAL_FIELDS, raw: string) => textFields(raw, REFERRAL_FIELDS[route]);

/**
 * Called after an install was counted today: pays out when an invited friend has now been open on
 * enough different days. Setting activated_day only where it is still empty makes it happen once.
 */
export async function activate(db: D1Like, me: string, today: string): Promise<void> {
  await db.prepare(
    "UPDATE referrals SET activated_day = ? WHERE friend_hash = ? AND activated_day IS NULL AND " +
      "(SELECT COUNT(*) FROM daily_active WHERE id_hash = ? AND day >= redeemed_day) >= ?",
  ).bind(today, me, me, ACTIVE_DAYS).run();
}

/** Daily clean-up: yesterday's wrong tries. */
export const forgetTries = (db: D1Like, today: string) => db.prepare("DELETE FROM referral_tries WHERE day < ?").bind(today).run();

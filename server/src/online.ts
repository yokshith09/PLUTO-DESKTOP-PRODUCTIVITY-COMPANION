/**
 * Pluto accounts (ONLINE_PLAN ON-2; owner 2027-01-02: sign-in in the app, codes sent with Resend).
 * A Worker of its own, `pluto-online`, with its own database: the anonymous counts and the accounts
 * never share a table. There are no passwords, so none can leak and none has to be recovered: a
 * person types their email address, gets a code, and types the code.
 *
 *   GET  /v1/account/open      is sign-in open here?
 *   POST /v1/account/code      {email, adult: "yes"}  sends a code, answers with a ticket
 *   POST /v1/account/signin    {ticket, code, os}     answers with this computer's key
 *   GET  /v1/account/me        everything kept about the account
 *   POST /v1/account/signout   {everywhere?: "yes"}
 *   POST /v1/account/delete    {sure: "yes"}          nothing about the account is left
 * The last three need `authorization: Bearer <key>`.
 *
 * The address is used to send the code and is then forgotten: the database holds it scrambled with
 * ACCOUNT_KEY. Nothing is logged. Only the app calls this, never a web page.
 */
import type { D1Like } from "./api";
import { addDays, dayOf } from "./api";
import { hmac, json, nothing, same, textFields } from "./http";
import { cleanEmail } from "./waitlist";

export interface OnlineEnv {
  DB: D1Like;
  /** Secret: a Resend key that may only send, and only from our domain. */
  RESEND_KEY?: string;
  /** Secret, at least 32 characters: scrambles addresses and codes. Lose it and every account is lost. */
  ACCOUNT_KEY?: string;
  /** Who the email is from, on the domain verified at Resend: `Pluto <hello@example.com>`. */
  MAIL_FROM?: string;
  /** Where an answer to that email goes. */
  MAIL_REPLY?: string;
  /** The most codes a day for everybody together. Resend's free plan allows 100 emails a day. */
  CODES_PER_DAY?: string;
}
export interface OnlineOptions { now?: Date; fetch?: typeof fetch }

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
export const CODE_MINUTES = 10;
export const TRIES = 5;
/** Codes for one address: in a quarter of an hour, and in a day. */
export const SOON = 3;
export const IN_A_DAY = 10;
/** Computers signed in to one account; the one not used for longest goes first. */
export const COMPUTERS = 10;
/** A computer that hasn't asked for this long has to sign in again. */
export const IDLE_DAYS = 90;
const OS = ["windows", "macos", "linux"];

const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
const random = (n: number) => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha = async (text: string) => hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))));
const no = (status: number, reason: string, more: Record<string, unknown> = {}) => json({ reason, ...more }, status);

/** Six digits, each code as likely as any other. */
export function newCode(draw: () => number = () => crypto.getRandomValues(new Uint32Array(1))[0] ?? 0): string {
  const fair = Math.floor(2 ** 32 / 1e6) * 1e6;
  let n = draw();
  while (n >= fair) n = draw();
  return String(n % 1e6).padStart(6, "0");
}

interface Ready { mailKey: string; key: string; from: string; reply: string | undefined; perDay: number }
/** Sign-in is shut unless everything it needs is there. */
function ready(env: OnlineEnv): Ready | null {
  const key = env.ACCOUNT_KEY ?? "";
  if (!env.RESEND_KEY || !env.MAIL_FROM || key.length < 32) return null;
  const perDay = Number(env.CODES_PER_DAY ?? "90");
  return { mailKey: env.RESEND_KEY, key, from: env.MAIL_FROM, reply: env.MAIL_REPLY || undefined, perDay: Number.isInteger(perDay) && perDay > 0 ? perDay : 90 };
}

export const mailText = (code: string) => `Your Pluto code is ${code}

Type it in Pluto. It works once, for ${CODE_MINUTES} minutes.

Didn't ask for it? Then ignore this email: nobody can sign in without the code. Never tell it to anybody. We will never ask you for it.

Pluto, a small companion for your desktop
`;

async function send(r: Ready, to: string, code: string, ticket: string, go: typeof fetch): Promise<boolean> {
  try {
    const res = await go("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${r.mailKey}`, "content-type": "application/json", "idempotency-key": ticket, "user-agent": "pluto-online" },
      // The code is not in the subject: a locked phone shows subjects.
      body: JSON.stringify({ from: r.from, to: [to], subject: "Your Pluto sign-in code", text: mailText(code), ...(r.reply ? { reply_to: r.reply } : {}) }),
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function askCode(raw: string, db: D1Like, r: Ready, now: number, go: typeof fetch): Promise<Response> {
  const body = textFields(raw, ["email", "adult"]);
  if (!body) return no(400, "bad-request");
  const email = cleanEmail(body.email);
  if (!email) return no(400, "bad-email");
  if (body.adult !== "yes") return no(400, "adults-only");
  const who = await hmac(r.key, `mail:${email}`);
  const ticket = random(32);
  const code = newCode();
  await db.prepare("DELETE FROM codes WHERE asked < ?").bind(now - DAY).run();
  // One statement, so many requests at once can't slip past a limit.
  const row = await db.prepare(
    "INSERT INTO codes (ticket, who, code_hash, asked) SELECT ?, ?, ?, ? " +
      "WHERE (SELECT COUNT(*) FROM codes WHERE who = ? AND asked > ?) < ? AND (SELECT COUNT(*) FROM codes WHERE who = ? AND asked > ?) < ? " +
      "AND (SELECT COUNT(*) FROM codes WHERE asked > ?) < ? AND (SELECT COUNT(*) FROM codes WHERE asked > ?) < ? RETURNING ticket",
  ).bind(
    ticket, who, await hmac(r.key, `code:${ticket}:${code}`), now,
    who, now - 15 * MINUTE, SOON, who, now - DAY, IN_A_DAY,
    now - 60 * MINUTE, Math.ceil(r.perDay / 3), now - DAY, r.perDay,
  ).first();
  if (!row) return no(429, "wait");
  if (!(await send(r, email, code, ticket, go))) {
    await db.prepare("DELETE FROM codes WHERE ticket = ?").bind(ticket).run();
    return no(502, "mail");
  }
  // The same answer whether or not this address has an account.
  return json({ ticket, minutes: CODE_MINUTES });
}

async function signIn(raw: string, db: D1Like, r: Ready, now: Date): Promise<Response> {
  const body = textFields(raw, ["ticket", "code", "os"]);
  const { ticket = "", code = "", os = "" } = body ?? {};
  if (!/^[0-9a-f]{64}$/.test(ticket) || !/^\d{6}$/.test(code) || !OS.includes(os)) return no(400, "bad-request");
  // Counts the try before looking at the code, in one statement, so tries can't be raced.
  const row = await db.prepare("UPDATE codes SET tries = tries + 1 WHERE ticket = ? AND used = 0 AND tries < ? AND asked > ? RETURNING who, code_hash, tries")
    .bind(ticket, TRIES, now.getTime() - CODE_MINUTES * MINUTE).first<{ who: string; code_hash: string; tries: number }>();
  if (!row) return no(400, "expired");
  if (!same(row.code_hash, await hmac(r.key, `code:${ticket}:${code}`))) {
    return row.tries >= TRIES ? no(400, "expired") : no(400, "wrong-code", { left: TRIES - row.tries });
  }
  if (!(await db.prepare("UPDATE codes SET used = 1 WHERE ticket = ? AND used = 0 RETURNING ticket").bind(ticket).first())) return no(400, "expired");
  const today = dayOf(now);
  const account = await db.prepare(
    "INSERT INTO accounts (id, who, adult_day, joined_day, last_day) VALUES (?, ?, ?, ?, ?) ON CONFLICT(who) DO UPDATE SET last_day = excluded.last_day RETURNING id, joined_day",
  ).bind(random(16), row.who, today, today, today).first<{ id: string; joined_day: string }>();
  if (!account) return no(500, "trouble");
  const key = random(32);
  await db.batch([
    db.prepare("INSERT INTO sessions (key_hash, account, os, last_day) VALUES (?, ?, ?, ?)").bind(await sha(key), account.id, os, today),
    db.prepare("DELETE FROM sessions WHERE account = ? AND key_hash NOT IN (SELECT key_hash FROM sessions WHERE account = ? ORDER BY last_day DESC, rowid DESC LIMIT ?)").bind(account.id, account.id, COMPUTERS),
  ]);
  return json({ key, joined_day: account.joined_day });
}

/** Whose key this is, or null. Notes at most once a day that it was used. */
async function whose(req: Request, db: D1Like, today: string): Promise<{ account: string; hash: string } | null> {
  const key = /^Bearer ([0-9a-f]{64})$/.exec(req.headers.get("authorization") ?? "")?.[1];
  if (!key) return null;
  const hash = await sha(key);
  const s = await db.prepare("SELECT account, last_day FROM sessions WHERE key_hash = ? AND last_day >= ?").bind(hash, addDays(today, -IDLE_DAYS)).first<{ account: string; last_day: string }>();
  if (!s) return null;
  if (s.last_day !== today) {
    await db.batch([
      db.prepare("UPDATE sessions SET last_day = ? WHERE key_hash = ?").bind(today, hash),
      db.prepare("UPDATE accounts SET last_day = ? WHERE id = ?").bind(today, s.account),
    ]);
  }
  return { account: s.account, hash };
}

async function me(db: D1Like, it: { account: string; hash: string }): Promise<Response> {
  const a = await db.prepare("SELECT adult_day, joined_day, last_day FROM accounts WHERE id = ?").bind(it.account).first<Record<string, string>>();
  if (!a) return no(401, "signed-out");
  const list = (await db.prepare("SELECT key_hash, os, last_day FROM sessions WHERE account = ? ORDER BY last_day DESC, rowid DESC").bind(it.account).all<{ key_hash: string; os: string; last_day: string }>()).results;
  return json({ ...a, computers: list.map((s) => ({ os: s.os, last_day: s.last_day, this_one: s.key_hash === it.hash })) });
}

export async function online(req: Request, env: OnlineEnv, opts: OnlineOptions = {}): Promise<Response> {
  const now = opts.now ?? new Date();
  const path = new URL(req.url).pathname;
  const allowed: Record<string, string> = {
    "/v1/account/open": "GET", "/v1/account/me": "GET", "/v1/account/code": "POST",
    "/v1/account/signin": "POST", "/v1/account/signout": "POST", "/v1/account/delete": "POST",
  };
  const method = allowed[path];
  if (!method) return no(404, "not-found");
  // Browsers add this to what a web page sends. No page of ours or anybody's has business here.
  if (req.headers.has("origin")) return no(403, "app-only");
  if (req.method !== method) return nothing(405);
  const r = ready(env);
  try {
    if (path === "/v1/account/open") {
      if (r) await env.DB.prepare("SELECT 1 FROM accounts LIMIT 1").first();
      return json({ open: r !== null });
    }
    if (!r) return no(503, "closed");
    if (path === "/v1/account/code") return await askCode(await req.text(), env.DB, r, now.getTime(), opts.fetch ?? fetch);
    if (path === "/v1/account/signin") return await signIn(await req.text(), env.DB, r, now);

    const it = await whose(req, env.DB, dayOf(now));
    if (!it) return no(401, "signed-out");
    if (path === "/v1/account/me") return await me(env.DB, it);
    const body = textFields((await req.text()) || "{}", ["everywhere", "sure"]);
    if (!body) return no(400, "bad-request");
    if (path === "/v1/account/signout") {
      await (body.everywhere === "yes"
        ? env.DB.prepare("DELETE FROM sessions WHERE account = ?").bind(it.account)
        : env.DB.prepare("DELETE FROM sessions WHERE key_hash = ?").bind(it.hash)).run();
      return json({ ok: true });
    }
    if (body.sure !== "yes") return no(400, "bad-request");
    await env.DB.batch([
      // Emptied, not removed, until the night: an email that was sent still counts for everybody's limit.
      env.DB.prepare("UPDATE codes SET who = '', code_hash = '', used = 1 WHERE who = (SELECT who FROM accounts WHERE id = ?)").bind(it.account),
      env.DB.prepare("DELETE FROM sessions WHERE account = ?").bind(it.account),
      env.DB.prepare("DELETE FROM accounts WHERE id = ?").bind(it.account),
    ]);
    return json({ ok: true });
  } catch {
    // Never the database's own words: they could name what was asked.
    return no(500, "trouble");
  }
}

/** Every night: codes older than a day, and computers that were not used for 90 days. */
export async function tidy(db: D1Like, now: Date): Promise<void> {
  await db.batch([
    db.prepare("DELETE FROM codes WHERE asked < ?").bind(now.getTime() - DAY),
    db.prepare("DELETE FROM sessions WHERE last_day < ?").bind(addDays(dayOf(now), -IDLE_DAYS)),
  ]);
}

export default {
  fetch: (req: Request, env: OnlineEnv) => online(req, env),
  scheduled: async (_event: unknown, env: OnlineEnv) => tidy(env.DB, new Date()),
};

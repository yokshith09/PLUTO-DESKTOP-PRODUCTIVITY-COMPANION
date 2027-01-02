/**
 * Pluto's counting server (MASTER_PLAN PW "Revised plan"; owner 2026-11-24). A Cloudflare Worker
 * with one D1 (SQLite) database. It keeps only:
 *  - which installs were open on which day, and on which day somebody used them (a scrambled
 *    install number, never the IP address),
 *  - when each install first and last opened, with its OS and version,
 *  - how many website Download clicks there were per day and OS,
 *  - who invited whom (scrambled install numbers, referral.ts),
 *  - email addresses people typed into the website's waitlist form (waitlist.ts).
 * Nothing from inside the app (tasks, notes, diary, tracked time) ever comes here.
 *
 * Routes (the admin site reaches the same Worker under /api on its own host):
 *   POST /v1/hello        first open: registers the install, returns its token
 *   POST /v1/ping         once a day while open: "open today"; once more when used: "used today"
 *   POST /v1/removed      the Windows uninstaller, once: "removed"
 *   GET  /d/windows|mac   website Download button: +1, then redirect to the installer
 *   GET  /v1/admin/stats  the dashboard's numbers (the owner only)
 *   POST /v1/offer        the early offers page was opened, or a Buy button pressed: +1 (offers.ts)
 *   /v1/waitlist, /v1/admin/waitlist  see waitlist.ts
 *   /v1/referral/*        see referral.ts
 */

import { hmac, json, nothing, same } from "./http";
import { countOffer, offerReport } from "./offers";
import { activate, forgetTries, referral, referralBody } from "./referral";
import { waitlist, waitlistReport } from "./waitlist";

export { hmac };

/** The subset of Cloudflare D1 the Worker uses (so tests can run it on node:sqlite). */
export interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<unknown>;
}
export interface D1Like {
  prepare(sql: string): D1Statement;
  batch(statements: D1Statement[]): Promise<unknown[]>;
}

export interface Env {
  DB: D1Like;
  /** Secret: scrambles install numbers before they are stored. */
  ID_KEY?: string;
  /** Secret: signs the token an install gets at hello. */
  TOKEN_KEY?: string;
  /** Where the Download buttons send people (defaults: the latest GitHub release). */
  DL_WINDOWS?: string;
  DL_MAC?: string;
  /** Cloudflare Access team name and application audience tag, for the admin routes. */
  ACCESS_TEAM?: string;
  ACCESS_AUD?: string;
  /**
   * Secret, the same on pluto-admin: a password for the admin site when Cloudflare Access isn't
   * available (it asks for a card; owner 2026-12-03). At least 32 characters, or it is ignored.
   */
  ADMIN_KEY?: string;
}

export interface Options {
  now?: Date;
  /** Used to fetch Cloudflare Access's public keys (tests pass their own). */
  fetch?: typeof fetch;
}

export const OS_VALUES = ["windows", "macos", "linux"] as const;
export type Os = (typeof OS_VALUES)[number];
/** Daily records older than this are folded into per-day totals and deleted. */
export const KEEP_DAYS = 35;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const VERSION = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/;
const MAX_BODY = 512;
const RELEASES = "https://github.com/yokshith09/PLUTO-DESKTOP-PRODUCTIVITY-COMPANION/releases/latest";
/** Clicks that are not people: crawlers, link previews and command-line tools. */
const NOT_A_PERSON = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|curl|wget|python|httpclient|okhttp|go-http|headless|lighthouse/i;

// ---- dates (UTC) ---------------------------------------------------------------------------

export const dayOf = (d: Date) => d.toISOString().slice(0, 10);
export const hourOf = (d: Date) => d.toISOString().slice(0, 13);
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return dayOf(d);
}
/** The Monday of the week a day is in. */
export function weekOf(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  return addDays(day, -((d.getUTCDay() + 6) % 7));
}

// ---- small helpers -------------------------------------------------------------------------

const te = new TextEncoder();

/** The admin site's password, passed on by pluto-admin after it checked it (see admin-worker.ts). */
export function keyAllowed(req: Request, env: Env): boolean {
  const key = env.ADMIN_KEY ?? "";
  return key.length >= 32 && same(req.headers.get("x-pluto-admin-key") ?? "", key);
}

export interface CountBody { install_id: string; os: Os; version: string; token?: string; used?: true }

/** Exactly these fields and nothing else; anything more is refused, so nothing extra is ever stored. */
export function parseBody(raw: string, withToken: boolean): CountBody | null {
  if (raw.length > MAX_BODY) return null;
  let v: unknown;
  try { v = JSON.parse(raw); } catch { return null; }
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const allowed = withToken ? ["install_id", "os", "version", "token", "used"] : ["install_id", "os", "version"];
  if (Object.keys(o).some((k) => !allowed.includes(k))) return null;
  const { install_id, os, version, token, used } = o;
  if (typeof install_id !== "string" || !UUID.test(install_id)) return null;
  if (typeof os !== "string" || !(OS_VALUES as readonly string[]).includes(os)) return null;
  if (typeof version !== "string" || !VERSION.test(version)) return null;
  if (withToken && (typeof token !== "string" || !/^[0-9a-f]{64}$/.test(token))) return null;
  if (used !== undefined && used !== true) return null;
  return withToken ? { install_id, os: os as Os, version, token: token as string, ...(used ? { used } : {}) } : { install_id, os: os as Os, version };
}

// ---- routes --------------------------------------------------------------------------------

export async function handle(req: Request, env: Env, opts: Options = {}): Promise<Response> {
  const now = opts.now ?? new Date();
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api(?=\/)/, "");
  try {
    if (path === "/v1/hello" || path === "/v1/ping") {
      if (req.method !== "POST") return nothing(405);
      return await count(req, env, now, path === "/v1/ping");
    }
    if (path === "/v1/removed") {
      if (req.method !== "POST") return nothing(405);
      return await removed(req, env, now);
    }
    const dl = /^\/d\/(windows|mac)$/.exec(path);
    if (dl) {
      if (req.method !== "GET" && req.method !== "HEAD") return nothing(405);
      return await download(req, env, now, dl[1] === "mac" ? "macos" : "windows");
    }
    // The website's install counter (owner 2026-12-03): one number, cached for an hour, open to any site.
    if (path === "/v1/public/installs") {
      if (req.method !== "GET") return nothing(405);
      const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM installs").first<{ n: number }>();
      return new Response(JSON.stringify({ installs: row?.n ?? 0 }), {
        headers: { "content-type": "application/json", "cache-control": "public, max-age=3600", "access-control-allow-origin": "*" },
      });
    }
    if (path === "/v1/waitlist" || path === "/v1/waitlist/leave") return await waitlist(req, env.DB, now, path.endsWith("/leave"));
    if (path === "/v1/offer") {
      if (req.method !== "POST") return nothing(405);
      return await countOffer(req, env.DB, dayOf(now), NOT_A_PERSON);
    }
    const ref = /^\/v1\/referral\/(status|redeem)$/.exec(path);
    if (ref) {
      if (req.method !== "POST") return nothing(405);
      return await invites(req, env, now, ref[1] as "status" | "redeem");
    }
    if (path === "/v1/admin/stats" || path === "/v1/admin/waitlist") {
      if (req.method !== "GET") return nothing(405);
      if (!keyAllowed(req, env) && !(await accessAllowed(req, env, now, opts.fetch ?? fetch))) return json({ error: "Sign in first." }, 403);
      if (path === "/v1/admin/waitlist") return json({ ...(await waitlistReport(env.DB)), offers: await offerReport(env.DB) });
      const days = Math.min(365, Math.max(7, Number(url.searchParams.get("days")) || 90));
      return json(await stats(env.DB, now, days));
    }
    return json({ error: "Not found." }, 404);
  } catch {
    return json({ error: "Something went wrong." }, 500);
  }
}

/**
 * Hello (first open) and ping (once a day). Both mark the install open today. A ping with `used`
 * also says somebody opened Pluto's window or picked the pet up: open alone can just mean that
 * Pluto starts with the computer.
 */
async function count(req: Request, env: Env, now: Date, ping: boolean): Promise<Response> {
  if (!env.ID_KEY || !env.TOKEN_KEY) return json({ error: "Not set up." }, 503);
  const body = parseBody(await req.text(), ping);
  if (!body) return json({ error: "Bad request." }, 400);
  const id = await hmac(env.ID_KEY, body.install_id);
  const token = await hmac(env.TOKEN_KEY, id);
  const today = dayOf(now);
  if (ping) {
    if (!same(token, body.token ?? "")) return json({ error: "Bad token." }, 403);
    const known = await env.DB.prepare("SELECT 1 AS ok FROM installs WHERE id_hash = ?").bind(id).first();
    if (!known) return json({ error: "Say hello first." }, 409);
  }
  await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO installs (id_hash, first_seen, first_hour, last_seen, os, version) VALUES (?, ?, ?, ?, ?, ?) " +
        "ON CONFLICT(id_hash) DO UPDATE SET last_seen = excluded.last_seen, os = excluded.os, version = excluded.version",
    ).bind(id, today, hourOf(now), today, body.os, body.version),
    env.DB.prepare("INSERT OR IGNORE INTO daily_active (day, id_hash) VALUES (?, ?)").bind(today, id),
  ]);
  // Counting must work even if these fail (before migrations 0002 to 0004 have been run).
  // It runs again, so it isn't removed any more.
  await env.DB.prepare("DELETE FROM removed WHERE id_hash = ?").bind(id).run().catch(() => undefined);
  if (body.used) await env.DB.prepare("INSERT OR IGNORE INTO daily_used (day, id_hash) VALUES (?, ?)").bind(today, id).run().catch(() => undefined);
  await activate(env.DB, id, today).catch(() => undefined);
  return ping ? nothing() : json({ token });
}

/** The uninstaller's goodbye: the same proof as a ping. Nothing is deleted, it only stops counting as active. */
async function removed(req: Request, env: Env, now: Date): Promise<Response> {
  if (!env.ID_KEY || !env.TOKEN_KEY) return json({ error: "Not set up." }, 503);
  const body = parseBody(await req.text(), true);
  if (!body || body.used) return json({ error: "Bad request." }, 400);
  const id = await hmac(env.ID_KEY, body.install_id);
  if (!same(await hmac(env.TOKEN_KEY, id), body.token ?? "")) return json({ error: "Bad token." }, 403);
  const known = await env.DB.prepare("SELECT 1 AS ok FROM installs WHERE id_hash = ?").bind(id).first();
  if (!known) return json({ error: "Say hello first." }, 409);
  await env.DB.prepare("INSERT OR REPLACE INTO removed (id_hash, day) VALUES (?, ?)").bind(id, dayOf(now)).run();
  return nothing();
}

/** Invite a friend: the same proof as a ping (the install number and its token). */
async function invites(req: Request, env: Env, now: Date, route: "status" | "redeem"): Promise<Response> {
  if (!env.ID_KEY || !env.TOKEN_KEY) return json({ error: "Not set up." }, 503);
  const body = referralBody(route, await req.text());
  if (!body || !UUID.test(body.install_id ?? "") || !/^[0-9a-f]{64}$/.test(body.token ?? "")) return json({ error: "Bad request." }, 400);
  const id = await hmac(env.ID_KEY, body.install_id ?? "");
  if (!same(await hmac(env.TOKEN_KEY, id), body.token ?? "")) return json({ error: "Bad token." }, 403);
  const known = await env.DB.prepare("SELECT 1 AS ok FROM installs WHERE id_hash = ?").bind(id).first();
  if (!known) return json({ error: "Say hello first." }, 409);
  return referral(route, env.DB, id, body, dayOf(now));
}

/** A website Download click: counted unless it is clearly not a person, then sent on to the file. */
async function download(req: Request, env: Env, now: Date, os: "windows" | "macos"): Promise<Response> {
  const target = (os === "macos" ? env.DL_MAC : env.DL_WINDOWS) || RELEASES;
  const ua = req.headers.get("user-agent") ?? "";
  const prefetch = /prefetch|prerender/i.test(`${req.headers.get("sec-purpose") ?? ""} ${req.headers.get("purpose") ?? ""}`);
  if (req.method === "GET" && ua && !NOT_A_PERSON.test(ua) && !prefetch) {
    await env.DB.prepare("INSERT INTO downloads (day, os, count) VALUES (?, ?, 1) ON CONFLICT(day, os) DO UPDATE SET count = count + 1")
      .bind(dayOf(now), os).run();
  }
  return new Response(null, { status: 302, headers: { location: target, "cache-control": "no-store", "referrer-policy": "no-referrer" } });
}

// ---- Cloudflare Access (admin only) --------------------------------------------------------

const b64urlBytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=")), (c) => c.charCodeAt(0));
const b64urlJson = (s: string): unknown => JSON.parse(new TextDecoder().decode(b64urlBytes(s)));

/**
 * The admin routes answer only a request that Cloudflare Access let through: its signed token is
 * checked against Access's public keys, this application's audience, the team and the expiry.
 * Without ACCESS_TEAM and ACCESS_AUD set, they answer no one.
 */
export async function accessAllowed(req: Request, env: Env, now: Date, fetcher: typeof fetch): Promise<boolean> {
  if (!env.ACCESS_TEAM || !env.ACCESS_AUD) return false;
  const jwt = req.headers.get("cf-access-jwt-assertion");
  const parts = jwt?.split(".");
  if (!parts || parts.length !== 3) return false;
  const [h = "", p = "", s = ""] = parts;
  try {
    const header = b64urlJson(h) as { alg?: string; kid?: string };
    const payload = b64urlJson(p) as { aud?: string | string[]; exp?: number; iss?: string };
    if (header.alg !== "RS256" || !header.kid) return false;
    const issuer = `https://${env.ACCESS_TEAM}.cloudflareaccess.com`;
    if (payload.iss !== issuer) return false;
    if (typeof payload.exp !== "number" || payload.exp * 1000 <= now.getTime()) return false;
    const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    if (!aud.includes(env.ACCESS_AUD)) return false;
    const certs = (await (await fetcher(`${issuer}/cdn-cgi/access/certs`)).json()) as { keys?: (JsonWebKey & { kid?: string })[] };
    const jwk = certs.keys?.find((k) => k.kid === header.kid);
    if (!jwk) return false;
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    return await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64urlBytes(s), te.encode(`${h}.${p}`));
  } catch {
    return false;
  }
}

// ---- the dashboard's numbers ---------------------------------------------------------------

export interface Stats {
  from: string;
  to: string;
  days: string[];
  downloads: { windows: number[]; macos: number[] };
  installs: number[];
  active: number[];
  /** Installs somebody used that day, and the first day any version told us (null: none yet). */
  used: number[];
  usedSince: string | null;
  /** Installs the Windows uninstaller reported and that haven't come back, per day. */
  removed: number[];
  /** Whether anybody can have told us: a version that says goodbye is in use (0.8.0 on). */
  removedKnown: boolean;
  /** mau leaves out removed installs. wauPrev: installs open in the 7 days before this week (for the change on the dashboard). */
  totals: { downloads: number; installs: number; dau: number; wau: number; wauPrev: number; mau: number; usedToday: number; usedWeek: number; usedMonth: number; removed: number };
  /** The last 30 days: website downloads, new installs, and installs open at least once. */
  funnel: { downloads: number; installs: number; active: number };
  versions: { version: string; installs: number }[];
  os: { os: string; installs: number }[];
  /** Per install week: how many installs, and how many were still opened 7 and 30 days later. */
  retention: { week: string; installs: number; week1: number; month1: number }[];
  unusual: { newPerHour: { hour: string; installs: number }[]; openedOnce: number };
}

type Row = Record<string, unknown>;
const num = (v: unknown) => Number(v ?? 0);

export async function stats(db: D1Like, now: Date, days: number): Promise<Stats> {
  const to = dayOf(now);
  const from = addDays(to, -(days - 1));
  const list = Array.from({ length: days }, (_, i) => addDays(from, i));
  const index = new Map(list.map((d, i) => [d, i]));
  const zeros = () => list.map(() => 0);
  const all = async (sql: string, ...v: unknown[]) => (await db.prepare(sql).bind(...v).all<Row>()).results;
  const one = async (sql: string, ...v: unknown[]) => num((await db.prepare(sql).bind(...v).first<Row>())?.n);

  const downloads = { windows: zeros(), macos: zeros() };
  for (const r of await all("SELECT day, os, count FROM downloads WHERE day >= ?", from)) {
    const i = index.get(String(r.day));
    if (i !== undefined && (r.os === "windows" || r.os === "macos")) downloads[r.os][i] = num(r.count);
  }
  const installs = zeros();
  for (const r of await all("SELECT first_seen AS day, COUNT(*) AS n FROM installs WHERE first_seen >= ? GROUP BY first_seen", from)) {
    const i = index.get(String(r.day));
    if (i !== undefined) installs[i] = num(r.n);
  }
  const active = zeros();
  for (const r of await all("SELECT day, active AS n FROM daily_totals WHERE day >= ?", from)) {
    const i = index.get(String(r.day));
    if (i !== undefined) active[i] = num(r.n);
  }
  for (const r of await all("SELECT day, COUNT(*) AS n FROM daily_active WHERE day >= ? GROUP BY day", from)) {
    const i = index.get(String(r.day));
    if (i !== undefined) active[i] = num(r.n);
  }
  // Before migration 0003 there are no such tables: then nothing is known about use.
  const used = zeros();
  let usedSince: string | null = null;
  let usedWeek = 0;
  let usedMonth = 0;
  try {
    for (const r of await all("SELECT day, used AS n FROM daily_used_totals WHERE day >= ? UNION ALL SELECT day, COUNT(*) AS n FROM daily_used WHERE day >= ? GROUP BY day", from, from)) {
      const i = index.get(String(r.day));
      if (i !== undefined) used[i] = num(r.n);
    }
    const first = await db.prepare("SELECT MIN(day) AS day FROM (SELECT day FROM daily_used_totals UNION ALL SELECT day FROM daily_used)").first<Row>();
    usedSince = first?.day ? String(first.day) : null;
    usedWeek = await one("SELECT COUNT(DISTINCT id_hash) AS n FROM daily_used WHERE day >= ?", addDays(to, -6));
    usedMonth = await one("SELECT COUNT(DISTINCT id_hash) AS n FROM daily_used WHERE day >= ?", addDays(to, -29));
  } catch { /* not there yet */ }
  // Before migration 0004 there is no such table: then nobody is known to have removed it.
  const removedDays = zeros();
  let removedAll = 0;
  let removedKnown = false;
  let still = "";
  try {
    removedAll = await one("SELECT COUNT(*) AS n FROM removed");
    // Versions that tell us when they are used also tell us when they are removed.
    removedKnown = removedAll > 0 || usedSince !== null;
    for (const r of await all("SELECT day, COUNT(*) AS n FROM removed WHERE day >= ? GROUP BY day", from)) {
      const i = index.get(String(r.day));
      if (i !== undefined) removedDays[i] = num(r.n);
    }
    still = " AND id_hash NOT IN (SELECT id_hash FROM removed)";
  } catch { /* not there yet */ }
  const wau = await one("SELECT COUNT(DISTINCT id_hash) AS n FROM daily_active WHERE day >= ?", addDays(to, -6));
  const mau = await one(`SELECT COUNT(DISTINCT id_hash) AS n FROM daily_active WHERE day >= ?${still}`, addDays(to, -29));
  const wauPrev = await one("SELECT COUNT(DISTINCT id_hash) AS n FROM daily_active WHERE day >= ? AND day < ?", addDays(to, -13), addDays(to, -6));
  const month = addDays(to, -29);
  const sum = (a: number[], start = 0) => a.slice(start).reduce((t, n) => t + n, 0);
  const lastMonth = Math.max(0, list.length - 30);

  const retentionRows = await all(
    "SELECT first_seen AS day, COUNT(*) AS n, SUM(last_seen >= date(first_seen, '+7 days')) AS w1, SUM(last_seen >= date(first_seen, '+30 days')) AS m1 " +
      "FROM installs WHERE first_seen >= ? GROUP BY first_seen",
    addDays(to, -83),
  );
  const weeks = new Map<string, { week: string; installs: number; week1: number; month1: number }>();
  for (const r of retentionRows) {
    const week = weekOf(String(r.day));
    const w = weeks.get(week) ?? { week, installs: 0, week1: 0, month1: 0 };
    w.installs += num(r.n);
    w.week1 += num(r.w1);
    w.month1 += num(r.m1);
    weeks.set(week, w);
  }

  return {
    from, to, days: list, downloads, installs, active, used, usedSince, removed: removedDays, removedKnown,
    totals: {
      downloads: await one("SELECT COALESCE(SUM(count), 0) AS n FROM downloads"),
      installs: await one("SELECT COUNT(*) AS n FROM installs"),
      dau: active[active.length - 1] ?? 0, wau, wauPrev, mau,
      usedToday: used[used.length - 1] ?? 0, usedWeek, usedMonth, removed: removedAll,
    },
    funnel: { downloads: sum(downloads.windows, lastMonth) + sum(downloads.macos, lastMonth), installs: sum(installs, lastMonth), active: mau },
    versions: (await all(`SELECT version, COUNT(*) AS n FROM installs WHERE last_seen >= ?${still} GROUP BY version ORDER BY n DESC, version DESC`, month))
      .map((r) => ({ version: String(r.version), installs: num(r.n) })),
    os: (await all(`SELECT os, COUNT(*) AS n FROM installs WHERE last_seen >= ?${still} GROUP BY os ORDER BY n DESC`, month))
      .map((r) => ({ os: String(r.os), installs: num(r.n) })),
    retention: [...weeks.values()].sort((a, b) => a.week.localeCompare(b.week)),
    unusual: {
      newPerHour: (await all("SELECT first_hour AS hour, COUNT(*) AS n FROM installs WHERE first_hour >= ? GROUP BY first_hour ORDER BY first_hour", hourOf(new Date(now.getTime() - 48 * 3_600_000))))
        .map((r) => ({ hour: String(r.hour), installs: num(r.n) })),
      openedOnce: await one("SELECT COUNT(*) AS n FROM installs WHERE first_seen = last_seen AND first_seen < ?", addDays(to, -1)),
    },
  };
}

// ---- daily tidy-up (cron) ------------------------------------------------------------------

/** Folds daily records older than KEEP_DAYS into per-day totals, then deletes them. */
export async function rollUp(db: D1Like, now: Date): Promise<void> {
  const cutoff = addDays(dayOf(now), -KEEP_DAYS);
  await db.batch([
    db.prepare(
      "INSERT INTO daily_totals (day, active) SELECT day, COUNT(*) FROM daily_active WHERE day < ? GROUP BY day " +
        "ON CONFLICT(day) DO UPDATE SET active = excluded.active",
    ).bind(cutoff),
    db.prepare("DELETE FROM daily_active WHERE day < ?").bind(cutoff),
  ]);
  await db.batch([
    db.prepare(
      "INSERT INTO daily_used_totals (day, used) SELECT day, COUNT(*) FROM daily_used WHERE day < ? GROUP BY day " +
        "ON CONFLICT(day) DO UPDATE SET used = excluded.used",
    ).bind(cutoff),
    db.prepare("DELETE FROM daily_used WHERE day < ?").bind(cutoff),
  ]).catch(() => undefined);
  await forgetTries(db, dayOf(now)).catch(() => undefined);
}

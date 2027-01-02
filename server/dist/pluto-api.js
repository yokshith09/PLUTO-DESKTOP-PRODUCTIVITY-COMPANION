// Pluto counting server, bundled from server/src by `pnpm build:server`. Do not edit here.

// server/src/http.ts
var te = new TextEncoder();
var hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
async function hmac(key, message) {
  const k = await crypto.subtle.importKey("raw", te.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, te.encode(message)));
}
function same(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
var json = (body, status2 = 200, headers = {}) => new Response(JSON.stringify(body), { status: status2, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } });
var nothing = (status2 = 204, headers = {}) => new Response(null, { status: status2, headers: { "cache-control": "no-store", ...headers } });
function textFields(raw, allowed, max = 512) {
  if (raw.length > max) return null;
  let v;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v;
  if (Object.entries(o).some(([k, x]) => !allowed.includes(k) || typeof x !== "string")) return null;
  return o;
}

// server/src/offers.ts
var OFFER_EVENTS = ["visit", "limits", "worklog"];
var CORS = { "access-control-allow-origin": "*" };
async function countOffer(req, db, day, robots) {
  const what = (await req.text()).slice(0, 20);
  if (!OFFER_EVENTS.includes(what)) return nothing(400, CORS);
  const ua = req.headers.get("user-agent") ?? "";
  if (ua && !robots.test(ua)) {
    await db.prepare("INSERT INTO offer_counts (day, what, count) VALUES (?, ?, 1) ON CONFLICT(day, what) DO UPDATE SET count = count + 1").bind(day, what).run();
  }
  return nothing(204, CORS);
}
async function offerReport(db) {
  const out = { visit: 0, limits: 0, worklog: 0 };
  const rows = await db.prepare("SELECT what, SUM(count) AS n FROM offer_counts GROUP BY what").all().catch(() => ({ results: [] }));
  for (const r of rows.results) if (r.what in out) out[r.what] = Number(r.n);
  return out;
}

// server/src/referral.ts
var LADDER = [
  "linklings",
  "patch",
  "glitchbit",
  "scrib",
  "zip",
  "puddle",
  "mushi",
  "jelli",
  "astro",
  "gilly",
  "lumi",
  "waddles",
  "prickles",
  "ember",
  "sunny",
  "moony",
  "echo",
  "mallow",
  "nib",
  "wobble"
];
var ACTIVE_DAYS = 3;
var NEW_FOR_DAYS = 14;
var REDEEMS_PER_CODE_PER_DAY = 10;
var WRONG_CODES_PER_DAY = 10;
var LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
var newCode = () => [...crypto.getRandomValues(new Uint8Array(8))].map((b) => LETTERS[b % 32]).join("");
function cleanCode(raw) {
  const c = (raw ?? "").toUpperCase().replace(/[\s-]/g, "");
  return c.length === 8 && [...c].every((x) => LETTERS.includes(x)) ? c : null;
}
var daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 864e5);
async function codeOf(db, me, today) {
  for (let i = 0; i < 5; i++) {
    const row2 = await db.prepare("SELECT code FROM referral_codes WHERE id_hash = ?").bind(me).first();
    if (row2) return row2.code;
    await db.prepare("INSERT OR IGNORE INTO referral_codes (id_hash, code, day) VALUES (?, ?, ?)").bind(me, newCode(), today).run();
  }
  const row = await db.prepare("SELECT code FROM referral_codes WHERE id_hash = ?").bind(me).first();
  if (!row) throw new Error("no free code");
  return row.code;
}
async function status(db, me, today) {
  const code = await codeOf(db, me, today);
  const f = await db.prepare("SELECT COUNT(*) AS n, COUNT(activated_day) AS active FROM referrals WHERE referrer_hash = ?").bind(me).first();
  const mine = await db.prepare("SELECT activated_day FROM referrals WHERE friend_hash = ?").bind(me).first();
  const active = Number(f?.active ?? 0);
  return {
    code,
    friends: { waiting: Number(f?.n ?? 0) - active, active },
    invited: mine ? mine.activated_day ? "active" : "waiting" : "no",
    unlocked: LADDER.slice(0, active + (mine?.activated_day ? 1 : 0))
  };
}
var no = (reason, error, http = 409) => json({ reason, error }, http);
async function redeem(db, me, raw, today) {
  const tries = await db.prepare("SELECT n FROM referral_tries WHERE id_hash = ? AND day = ?").bind(me, today).first();
  if (Number(tries?.n ?? 0) >= WRONG_CODES_PER_DAY) return no("slow-down", "Too many tries today. Try again tomorrow.", 429);
  const code = cleanCode(raw);
  const owner = code && await db.prepare("SELECT id_hash FROM referral_codes WHERE code = ?").bind(code).first();
  if (!owner) {
    await db.prepare("INSERT INTO referral_tries (id_hash, day, n) VALUES (?, ?, 1) ON CONFLICT(id_hash, day) DO UPDATE SET n = n + 1").bind(me, today).run();
    return no("unknown-code", "That code doesn't exist. Check it with your friend.", 404);
  }
  const friend = owner.id_hash;
  if (friend === me) return no("own-code", "That is your own code.");
  const already = await db.prepare("SELECT referrer_hash FROM referrals WHERE friend_hash = ?").bind(me).first();
  if (already) {
    return already.referrer_hash === friend ? json(await status(db, me, today)) : no("already-invited", "You already used a friend's code.");
  }
  const install = await db.prepare("SELECT first_seen FROM installs WHERE id_hash = ?").bind(me).first();
  if (!install || daysBetween(install.first_seen, today) > NEW_FOR_DAYS) return no("not-new", `A code works in the first ${NEW_FOR_DAYS} days after installing Pluto.`);
  const back = await db.prepare("SELECT 1 AS ok FROM referrals WHERE friend_hash = ? AND referrer_hash = ?").bind(friend, me).first();
  if (back) return no("each-other", "You invited this friend, so their code can't invite you.");
  const busy = await db.prepare("SELECT COUNT(*) AS n FROM referrals WHERE referrer_hash = ? AND redeemed_day = ?").bind(friend, today).first();
  if (Number(busy?.n ?? 0) >= REDEEMS_PER_CODE_PER_DAY) return no("code-busy", "This code was used a lot today. Try again tomorrow.", 429);
  await db.prepare("INSERT OR IGNORE INTO referrals (friend_hash, referrer_hash, redeemed_day) VALUES (?, ?, ?)").bind(me, friend, today).run();
  return json(await status(db, me, today));
}
async function referral(route, db, me, body, today) {
  if (route === "redeem") return redeem(db, me, body.code, today);
  return json(await status(db, me, today));
}
var REFERRAL_FIELDS = { status: ["install_id", "token"], redeem: ["install_id", "token", "code"] };
var referralBody = (route, raw) => textFields(raw, REFERRAL_FIELDS[route]);
async function activate(db, me, today) {
  await db.prepare(
    "UPDATE referrals SET activated_day = ? WHERE friend_hash = ? AND activated_day IS NULL AND (SELECT COUNT(*) FROM daily_active WHERE id_hash = ? AND day >= redeemed_day) >= ?"
  ).bind(today, me, me, ACTIVE_DAYS).run();
}
var forgetTries = (db, today) => db.prepare("DELETE FROM referral_tries WHERE day < ?").bind(today).run();

// server/src/waitlist.ts
var WANTS = ["resume-work", "client-report", "ask-my-day", "memory-for-ai", "meetings-study", "do-tasks", "characters"];
var WAITLIST_PAGES = ["pricing", "assistants", "features", "download", "home"];
var JOINS_PER_HOUR = 200;
var EMAIL = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
function cleanEmail(raw) {
  const e = (raw ?? "").trim().toLowerCase();
  return e.length >= 6 && e.length <= 254 && EMAIL.test(e) && !e.includes("..") ? e : null;
}
var CORS2 = { "access-control-allow-origin": "*" };
var oneOf = (list, v, other) => v && list.includes(v) ? v : other;
async function waitlist(req, db, now, leave) {
  if (req.method === "OPTIONS") {
    return nothing(204, { ...CORS2, "access-control-allow-methods": "GET, POST", "access-control-allow-headers": "content-type", "access-control-max-age": "86400" });
  }
  if (req.method === "GET" && !leave) {
    await db.prepare("SELECT 1 FROM waitlist LIMIT 1").first();
    return json({ open: true }, 200, CORS2);
  }
  if (req.method !== "POST") return nothing(405, CORS2);
  const body = textFields(await req.text(), leave ? ["email"] : ["email", "want", "page", "agree", "website"], 1024);
  if (!body) return json({ error: "Bad request." }, 400, CORS2);
  const email = cleanEmail(body.email);
  if (!email) return json({ error: "That email address doesn't look right." }, 400, CORS2);
  if (leave) {
    await db.prepare("DELETE FROM waitlist WHERE email = ?").bind(email).run();
    return json({ ok: true }, 200, CORS2);
  }
  if (body.agree !== "yes") return json({ error: "Tick the box so we may email you." }, 400, CORS2);
  if (body.website) return json({ ok: true }, 200, CORS2);
  const iso = now.toISOString();
  const hour = iso.slice(0, 13);
  const busy = await db.prepare("SELECT COUNT(*) AS n FROM waitlist WHERE hour = ?").bind(hour).first();
  if ((busy?.n ?? 0) >= JOINS_PER_HOUR) return json({ error: "Too many people at once. Try again in an hour." }, 429, CORS2);
  await db.prepare(
    "INSERT INTO waitlist (email, want, page, day, hour) VALUES (?, ?, ?, ?, ?) ON CONFLICT(email) DO UPDATE SET want = CASE WHEN excluded.want = 'unsaid' THEN want ELSE excluded.want END"
  ).bind(email, oneOf(WANTS, body.want, "unsaid"), oneOf(WAITLIST_PAGES, body.page, "home"), iso.slice(0, 10), hour).run();
  return json({ ok: true }, 200, CORS2);
}
async function waitlistReport(db) {
  const people = (await db.prepare("SELECT email, want, page, day FROM waitlist ORDER BY day DESC, email LIMIT 5000").all()).results;
  const wants = (await db.prepare("SELECT want, COUNT(*) AS people FROM waitlist GROUP BY want ORDER BY people DESC, want").all()).results;
  return {
    total: wants.reduce((n, w) => n + Number(w.people), 0),
    wants: wants.map((w) => ({ want: String(w.want), people: Number(w.people) })),
    people: people.map((p) => ({ email: String(p.email), want: String(p.want), page: String(p.page), day: String(p.day) }))
  };
}

// server/src/api.ts
var OS_VALUES = ["windows", "macos", "linux"];
var KEEP_DAYS = 35;
var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
var VERSION = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/;
var MAX_BODY = 512;
var RELEASES = "https://github.com/yokshith09/PLUTO-DESKTOP-PRODUCTIVITY-COMPANION/releases/latest";
var NOT_A_PERSON = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|curl|wget|python|httpclient|okhttp|go-http|headless|lighthouse/i;
var dayOf = (d) => d.toISOString().slice(0, 10);
var hourOf = (d) => d.toISOString().slice(0, 13);
function addDays(day, n) {
  const d = /* @__PURE__ */ new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return dayOf(d);
}
function weekOf(day) {
  const d = /* @__PURE__ */ new Date(`${day}T00:00:00Z`);
  return addDays(day, -((d.getUTCDay() + 6) % 7));
}
var te2 = new TextEncoder();
function keyAllowed(req, env) {
  const key = env.ADMIN_KEY ?? "";
  return key.length >= 32 && same(req.headers.get("x-pluto-admin-key") ?? "", key);
}
function parseBody(raw, withToken) {
  if (raw.length > MAX_BODY) return null;
  let v;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v;
  const allowed = withToken ? ["install_id", "os", "version", "token", "used"] : ["install_id", "os", "version"];
  if (Object.keys(o).some((k) => !allowed.includes(k))) return null;
  const { install_id, os, version, token, used } = o;
  if (typeof install_id !== "string" || !UUID.test(install_id)) return null;
  if (typeof os !== "string" || !OS_VALUES.includes(os)) return null;
  if (typeof version !== "string" || !VERSION.test(version)) return null;
  if (withToken && (typeof token !== "string" || !/^[0-9a-f]{64}$/.test(token))) return null;
  if (used !== void 0 && used !== true) return null;
  return withToken ? { install_id, os, version, token, ...used ? { used } : {} } : { install_id, os, version };
}
async function handle(req, env, opts = {}) {
  const now = opts.now ?? /* @__PURE__ */ new Date();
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
    if (path === "/v1/public/installs") {
      if (req.method !== "GET") return nothing(405);
      const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM installs").first();
      return new Response(JSON.stringify({ installs: row?.n ?? 0 }), {
        headers: { "content-type": "application/json", "cache-control": "public, max-age=3600", "access-control-allow-origin": "*" }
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
      return await invites(req, env, now, ref[1]);
    }
    if (path === "/v1/admin/stats" || path === "/v1/admin/waitlist") {
      if (req.method !== "GET") return nothing(405);
      if (!keyAllowed(req, env) && !await accessAllowed(req, env, now, opts.fetch ?? fetch)) return json({ error: "Sign in first." }, 403);
      if (path === "/v1/admin/waitlist") return json({ ...await waitlistReport(env.DB), offers: await offerReport(env.DB) });
      const days = Math.min(365, Math.max(7, Number(url.searchParams.get("days")) || 90));
      return json(await stats(env.DB, now, days));
    }
    return json({ error: "Not found." }, 404);
  } catch {
    return json({ error: "Something went wrong." }, 500);
  }
}
async function count(req, env, now, ping) {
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
      "INSERT INTO installs (id_hash, first_seen, first_hour, last_seen, os, version) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id_hash) DO UPDATE SET last_seen = excluded.last_seen, os = excluded.os, version = excluded.version"
    ).bind(id, today, hourOf(now), today, body.os, body.version),
    env.DB.prepare("INSERT OR IGNORE INTO daily_active (day, id_hash) VALUES (?, ?)").bind(today, id)
  ]);
  await env.DB.prepare("DELETE FROM removed WHERE id_hash = ?").bind(id).run().catch(() => void 0);
  if (body.used) await env.DB.prepare("INSERT OR IGNORE INTO daily_used (day, id_hash) VALUES (?, ?)").bind(today, id).run().catch(() => void 0);
  await activate(env.DB, id, today).catch(() => void 0);
  return ping ? nothing() : json({ token });
}
async function removed(req, env, now) {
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
async function invites(req, env, now, route) {
  if (!env.ID_KEY || !env.TOKEN_KEY) return json({ error: "Not set up." }, 503);
  const body = referralBody(route, await req.text());
  if (!body || !UUID.test(body.install_id ?? "") || !/^[0-9a-f]{64}$/.test(body.token ?? "")) return json({ error: "Bad request." }, 400);
  const id = await hmac(env.ID_KEY, body.install_id ?? "");
  if (!same(await hmac(env.TOKEN_KEY, id), body.token ?? "")) return json({ error: "Bad token." }, 403);
  const known = await env.DB.prepare("SELECT 1 AS ok FROM installs WHERE id_hash = ?").bind(id).first();
  if (!known) return json({ error: "Say hello first." }, 409);
  return referral(route, env.DB, id, body, dayOf(now));
}
async function download(req, env, now, os) {
  const target = (os === "macos" ? env.DL_MAC : env.DL_WINDOWS) || RELEASES;
  const ua = req.headers.get("user-agent") ?? "";
  const prefetch = /prefetch|prerender/i.test(`${req.headers.get("sec-purpose") ?? ""} ${req.headers.get("purpose") ?? ""}`);
  if (req.method === "GET" && ua && !NOT_A_PERSON.test(ua) && !prefetch) {
    await env.DB.prepare("INSERT INTO downloads (day, os, count) VALUES (?, ?, 1) ON CONFLICT(day, os) DO UPDATE SET count = count + 1").bind(dayOf(now), os).run();
  }
  return new Response(null, { status: 302, headers: { location: target, "cache-control": "no-store", "referrer-policy": "no-referrer" } });
}
var b64urlBytes = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=")), (c) => c.charCodeAt(0));
var b64urlJson = (s) => JSON.parse(new TextDecoder().decode(b64urlBytes(s)));
async function accessAllowed(req, env, now, fetcher) {
  if (!env.ACCESS_TEAM || !env.ACCESS_AUD) return false;
  const jwt = req.headers.get("cf-access-jwt-assertion");
  const parts = jwt?.split(".");
  if (!parts || parts.length !== 3) return false;
  const [h = "", p = "", s = ""] = parts;
  try {
    const header = b64urlJson(h);
    const payload = b64urlJson(p);
    if (header.alg !== "RS256" || !header.kid) return false;
    const issuer = `https://${env.ACCESS_TEAM}.cloudflareaccess.com`;
    if (payload.iss !== issuer) return false;
    if (typeof payload.exp !== "number" || payload.exp * 1e3 <= now.getTime()) return false;
    const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    if (!aud.includes(env.ACCESS_AUD)) return false;
    const certs = await (await fetcher(`${issuer}/cdn-cgi/access/certs`)).json();
    const jwk = certs.keys?.find((k) => k.kid === header.kid);
    if (!jwk) return false;
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    return await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64urlBytes(s), te2.encode(`${h}.${p}`));
  } catch {
    return false;
  }
}
var num = (v) => Number(v ?? 0);
async function stats(db, now, days) {
  const to = dayOf(now);
  const from = addDays(to, -(days - 1));
  const list = Array.from({ length: days }, (_, i) => addDays(from, i));
  const index = new Map(list.map((d, i) => [d, i]));
  const zeros = () => list.map(() => 0);
  const all = async (sql, ...v) => (await db.prepare(sql).bind(...v).all()).results;
  const one = async (sql, ...v) => num((await db.prepare(sql).bind(...v).first())?.n);
  const downloads = { windows: zeros(), macos: zeros() };
  for (const r of await all("SELECT day, os, count FROM downloads WHERE day >= ?", from)) {
    const i = index.get(String(r.day));
    if (i !== void 0 && (r.os === "windows" || r.os === "macos")) downloads[r.os][i] = num(r.count);
  }
  const installs = zeros();
  for (const r of await all("SELECT first_seen AS day, COUNT(*) AS n FROM installs WHERE first_seen >= ? GROUP BY first_seen", from)) {
    const i = index.get(String(r.day));
    if (i !== void 0) installs[i] = num(r.n);
  }
  const active = zeros();
  for (const r of await all("SELECT day, active AS n FROM daily_totals WHERE day >= ?", from)) {
    const i = index.get(String(r.day));
    if (i !== void 0) active[i] = num(r.n);
  }
  for (const r of await all("SELECT day, COUNT(*) AS n FROM daily_active WHERE day >= ? GROUP BY day", from)) {
    const i = index.get(String(r.day));
    if (i !== void 0) active[i] = num(r.n);
  }
  const used = zeros();
  let usedSince = null;
  let usedWeek = 0;
  let usedMonth = 0;
  try {
    for (const r of await all("SELECT day, used AS n FROM daily_used_totals WHERE day >= ? UNION ALL SELECT day, COUNT(*) AS n FROM daily_used WHERE day >= ? GROUP BY day", from, from)) {
      const i = index.get(String(r.day));
      if (i !== void 0) used[i] = num(r.n);
    }
    const first = await db.prepare("SELECT MIN(day) AS day FROM (SELECT day FROM daily_used_totals UNION ALL SELECT day FROM daily_used)").first();
    usedSince = first?.day ? String(first.day) : null;
    usedWeek = await one("SELECT COUNT(DISTINCT id_hash) AS n FROM daily_used WHERE day >= ?", addDays(to, -6));
    usedMonth = await one("SELECT COUNT(DISTINCT id_hash) AS n FROM daily_used WHERE day >= ?", addDays(to, -29));
  } catch {
  }
  const removedDays = zeros();
  let removedAll = 0;
  let removedKnown = false;
  let still = "";
  try {
    removedAll = await one("SELECT COUNT(*) AS n FROM removed");
    removedKnown = removedAll > 0 || usedSince !== null;
    for (const r of await all("SELECT day, COUNT(*) AS n FROM removed WHERE day >= ? GROUP BY day", from)) {
      const i = index.get(String(r.day));
      if (i !== void 0) removedDays[i] = num(r.n);
    }
    still = " AND id_hash NOT IN (SELECT id_hash FROM removed)";
  } catch {
  }
  const wau = await one("SELECT COUNT(DISTINCT id_hash) AS n FROM daily_active WHERE day >= ?", addDays(to, -6));
  const mau = await one(`SELECT COUNT(DISTINCT id_hash) AS n FROM daily_active WHERE day >= ?${still}`, addDays(to, -29));
  const wauPrev = await one("SELECT COUNT(DISTINCT id_hash) AS n FROM daily_active WHERE day >= ? AND day < ?", addDays(to, -13), addDays(to, -6));
  const month = addDays(to, -29);
  const sum = (a, start = 0) => a.slice(start).reduce((t, n) => t + n, 0);
  const lastMonth = Math.max(0, list.length - 30);
  const retentionRows = await all(
    "SELECT first_seen AS day, COUNT(*) AS n, SUM(last_seen >= date(first_seen, '+7 days')) AS w1, SUM(last_seen >= date(first_seen, '+30 days')) AS m1 FROM installs WHERE first_seen >= ? GROUP BY first_seen",
    addDays(to, -83)
  );
  const weeks = /* @__PURE__ */ new Map();
  for (const r of retentionRows) {
    const week = weekOf(String(r.day));
    const w = weeks.get(week) ?? { week, installs: 0, week1: 0, month1: 0 };
    w.installs += num(r.n);
    w.week1 += num(r.w1);
    w.month1 += num(r.m1);
    weeks.set(week, w);
  }
  return {
    from,
    to,
    days: list,
    downloads,
    installs,
    active,
    used,
    usedSince,
    removed: removedDays,
    removedKnown,
    totals: {
      downloads: await one("SELECT COALESCE(SUM(count), 0) AS n FROM downloads"),
      installs: await one("SELECT COUNT(*) AS n FROM installs"),
      dau: active[active.length - 1] ?? 0,
      wau,
      wauPrev,
      mau,
      usedToday: used[used.length - 1] ?? 0,
      usedWeek,
      usedMonth,
      removed: removedAll
    },
    funnel: { downloads: sum(downloads.windows, lastMonth) + sum(downloads.macos, lastMonth), installs: sum(installs, lastMonth), active: mau },
    versions: (await all(`SELECT version, COUNT(*) AS n FROM installs WHERE last_seen >= ?${still} GROUP BY version ORDER BY n DESC, version DESC`, month)).map((r) => ({ version: String(r.version), installs: num(r.n) })),
    os: (await all(`SELECT os, COUNT(*) AS n FROM installs WHERE last_seen >= ?${still} GROUP BY os ORDER BY n DESC`, month)).map((r) => ({ os: String(r.os), installs: num(r.n) })),
    retention: [...weeks.values()].sort((a, b) => a.week.localeCompare(b.week)),
    unusual: {
      newPerHour: (await all("SELECT first_hour AS hour, COUNT(*) AS n FROM installs WHERE first_hour >= ? GROUP BY first_hour ORDER BY first_hour", hourOf(new Date(now.getTime() - 48 * 36e5)))).map((r) => ({ hour: String(r.hour), installs: num(r.n) })),
      openedOnce: await one("SELECT COUNT(*) AS n FROM installs WHERE first_seen = last_seen AND first_seen < ?", addDays(to, -1))
    }
  };
}
async function rollUp(db, now) {
  const cutoff = addDays(dayOf(now), -KEEP_DAYS);
  await db.batch([
    db.prepare(
      "INSERT INTO daily_totals (day, active) SELECT day, COUNT(*) FROM daily_active WHERE day < ? GROUP BY day ON CONFLICT(day) DO UPDATE SET active = excluded.active"
    ).bind(cutoff),
    db.prepare("DELETE FROM daily_active WHERE day < ?").bind(cutoff)
  ]);
  await db.batch([
    db.prepare(
      "INSERT INTO daily_used_totals (day, used) SELECT day, COUNT(*) FROM daily_used WHERE day < ? GROUP BY day ON CONFLICT(day) DO UPDATE SET used = excluded.used"
    ).bind(cutoff),
    db.prepare("DELETE FROM daily_used WHERE day < ?").bind(cutoff)
  ]).catch(() => void 0);
  await forgetTries(db, dayOf(now)).catch(() => void 0);
}

// server/src/index.ts
var index_default = {
  fetch: (req, env) => handle(req, env),
  scheduled: async (_event, env) => rollUp(env.DB, /* @__PURE__ */ new Date())
};
export {
  index_default as default
};

// Pluto account server, bundled from server/src by `pnpm build:server`. Do not edit here.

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
var json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } });
var nothing = (status = 204, headers = {}) => new Response(null, { status, headers: { "cache-control": "no-store", ...headers } });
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

// server/src/waitlist.ts
var EMAIL = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
function cleanEmail(raw) {
  const e = (raw ?? "").trim().toLowerCase();
  return e.length >= 6 && e.length <= 254 && EMAIL.test(e) && !e.includes("..") ? e : null;
}

// server/src/api.ts
var dayOf = (d) => d.toISOString().slice(0, 10);
function addDays(day, n) {
  const d = /* @__PURE__ */ new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return dayOf(d);
}
var te2 = new TextEncoder();

// server/src/online.ts
var MINUTE = 6e4;
var DAY = 24 * 60 * MINUTE;
var CODE_MINUTES = 10;
var TRIES = 5;
var SOON = 3;
var IN_A_DAY = 10;
var COMPUTERS = 10;
var IDLE_DAYS = 90;
var OS = ["windows", "macos", "linux"];
var hex2 = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
var random = (n) => hex2(crypto.getRandomValues(new Uint8Array(n)));
var sha = async (text) => hex2(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))));
var no = (status, reason, more = {}) => json({ reason, ...more }, status);
function newCode(draw = () => crypto.getRandomValues(new Uint32Array(1))[0] ?? 0) {
  const fair = Math.floor(2 ** 32 / 1e6) * 1e6;
  let n = draw();
  while (n >= fair) n = draw();
  return String(n % 1e6).padStart(6, "0");
}
function ready(env) {
  const key = env.ACCOUNT_KEY ?? "";
  if (!env.RESEND_KEY || !env.MAIL_FROM || key.length < 32) return null;
  const perDay = Number(env.CODES_PER_DAY ?? "90");
  return { mailKey: env.RESEND_KEY, key, from: env.MAIL_FROM, reply: env.MAIL_REPLY || void 0, perDay: Number.isInteger(perDay) && perDay > 0 ? perDay : 90 };
}
var mailText = (code) => `Your Pluto code is ${code}

Type it in Pluto. It works once, for ${CODE_MINUTES} minutes.

Didn't ask for it? Then ignore this email: nobody can sign in without the code. Never tell it to anybody. We will never ask you for it.

Pluto, a small companion for your desktop
`;
async function send(r, to, code, ticket, go) {
  try {
    const res = await go("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${r.mailKey}`, "content-type": "application/json", "idempotency-key": ticket, "user-agent": "pluto-online" },
      // The code is not in the subject: a locked phone shows subjects.
      body: JSON.stringify({ from: r.from, to: [to], subject: "Your Pluto sign-in code", text: mailText(code), ...r.reply ? { reply_to: r.reply } : {} }),
      signal: AbortSignal.timeout(1e4)
    });
    return res.ok;
  } catch {
    return false;
  }
}
async function askCode(raw, db, r, now, go) {
  const body = textFields(raw, ["email", "adult"]);
  if (!body) return no(400, "bad-request");
  const email = cleanEmail(body.email);
  if (!email) return no(400, "bad-email");
  if (body.adult !== "yes") return no(400, "adults-only");
  const who = await hmac(r.key, `mail:${email}`);
  const ticket = random(32);
  const code = newCode();
  await db.prepare("DELETE FROM codes WHERE asked < ?").bind(now - DAY).run();
  const row = await db.prepare(
    "INSERT INTO codes (ticket, who, code_hash, asked) SELECT ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM codes WHERE who = ? AND asked > ?) < ? AND (SELECT COUNT(*) FROM codes WHERE who = ? AND asked > ?) < ? AND (SELECT COUNT(*) FROM codes WHERE asked > ?) < ? AND (SELECT COUNT(*) FROM codes WHERE asked > ?) < ? RETURNING ticket"
  ).bind(
    ticket,
    who,
    await hmac(r.key, `code:${ticket}:${code}`),
    now,
    who,
    now - 15 * MINUTE,
    SOON,
    who,
    now - DAY,
    IN_A_DAY,
    now - 60 * MINUTE,
    Math.ceil(r.perDay / 3),
    now - DAY,
    r.perDay
  ).first();
  if (!row) return no(429, "wait");
  if (!await send(r, email, code, ticket, go)) {
    await db.prepare("DELETE FROM codes WHERE ticket = ?").bind(ticket).run();
    return no(502, "mail");
  }
  return json({ ticket, minutes: CODE_MINUTES });
}
async function signIn(raw, db, r, now) {
  const body = textFields(raw, ["ticket", "code", "os"]);
  const { ticket = "", code = "", os = "" } = body ?? {};
  if (!/^[0-9a-f]{64}$/.test(ticket) || !/^\d{6}$/.test(code) || !OS.includes(os)) return no(400, "bad-request");
  const row = await db.prepare("UPDATE codes SET tries = tries + 1 WHERE ticket = ? AND used = 0 AND tries < ? AND asked > ? RETURNING who, code_hash, tries").bind(ticket, TRIES, now.getTime() - CODE_MINUTES * MINUTE).first();
  if (!row) return no(400, "expired");
  if (!same(row.code_hash, await hmac(r.key, `code:${ticket}:${code}`))) {
    return row.tries >= TRIES ? no(400, "expired") : no(400, "wrong-code", { left: TRIES - row.tries });
  }
  if (!await db.prepare("UPDATE codes SET used = 1 WHERE ticket = ? AND used = 0 RETURNING ticket").bind(ticket).first()) return no(400, "expired");
  const today = dayOf(now);
  const account = await db.prepare(
    "INSERT INTO accounts (id, who, adult_day, joined_day, last_day) VALUES (?, ?, ?, ?, ?) ON CONFLICT(who) DO UPDATE SET last_day = excluded.last_day RETURNING id, joined_day"
  ).bind(random(16), row.who, today, today, today).first();
  if (!account) return no(500, "trouble");
  const key = random(32);
  await db.batch([
    db.prepare("INSERT INTO sessions (key_hash, account, os, last_day) VALUES (?, ?, ?, ?)").bind(await sha(key), account.id, os, today),
    db.prepare("DELETE FROM sessions WHERE account = ? AND key_hash NOT IN (SELECT key_hash FROM sessions WHERE account = ? ORDER BY last_day DESC, rowid DESC LIMIT ?)").bind(account.id, account.id, COMPUTERS)
  ]);
  return json({ key, joined_day: account.joined_day });
}
async function whose(req, db, today) {
  const key = /^Bearer ([0-9a-f]{64})$/.exec(req.headers.get("authorization") ?? "")?.[1];
  if (!key) return null;
  const hash = await sha(key);
  const s = await db.prepare("SELECT account, last_day FROM sessions WHERE key_hash = ? AND last_day >= ?").bind(hash, addDays(today, -IDLE_DAYS)).first();
  if (!s) return null;
  if (s.last_day !== today) {
    await db.batch([
      db.prepare("UPDATE sessions SET last_day = ? WHERE key_hash = ?").bind(today, hash),
      db.prepare("UPDATE accounts SET last_day = ? WHERE id = ?").bind(today, s.account)
    ]);
  }
  return { account: s.account, hash };
}
async function me(db, it) {
  const a = await db.prepare("SELECT adult_day, joined_day, last_day FROM accounts WHERE id = ?").bind(it.account).first();
  if (!a) return no(401, "signed-out");
  const list = (await db.prepare("SELECT key_hash, os, last_day FROM sessions WHERE account = ? ORDER BY last_day DESC, rowid DESC").bind(it.account).all()).results;
  return json({ ...a, computers: list.map((s) => ({ os: s.os, last_day: s.last_day, this_one: s.key_hash === it.hash })) });
}
async function online(req, env, opts = {}) {
  const now = opts.now ?? /* @__PURE__ */ new Date();
  const path = new URL(req.url).pathname;
  const allowed = {
    "/v1/account/open": "GET",
    "/v1/account/me": "GET",
    "/v1/account/code": "POST",
    "/v1/account/signin": "POST",
    "/v1/account/signout": "POST",
    "/v1/account/delete": "POST"
  };
  const method = allowed[path];
  if (!method) return no(404, "not-found");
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
    const body = textFields(await req.text() || "{}", ["everywhere", "sure"]);
    if (!body) return no(400, "bad-request");
    if (path === "/v1/account/signout") {
      await (body.everywhere === "yes" ? env.DB.prepare("DELETE FROM sessions WHERE account = ?").bind(it.account) : env.DB.prepare("DELETE FROM sessions WHERE key_hash = ?").bind(it.hash)).run();
      return json({ ok: true });
    }
    if (body.sure !== "yes") return no(400, "bad-request");
    await env.DB.batch([
      // Emptied, not removed, until the night: an email that was sent still counts for everybody's limit.
      env.DB.prepare("UPDATE codes SET who = '', code_hash = '', used = 1 WHERE who = (SELECT who FROM accounts WHERE id = ?)").bind(it.account),
      env.DB.prepare("DELETE FROM sessions WHERE account = ?").bind(it.account),
      env.DB.prepare("DELETE FROM accounts WHERE id = ?").bind(it.account)
    ]);
    return json({ ok: true });
  } catch {
    return no(500, "trouble");
  }
}
async function tidy(db, now) {
  await db.batch([
    db.prepare("DELETE FROM codes WHERE asked < ?").bind(now.getTime() - DAY),
    db.prepare("DELETE FROM sessions WHERE last_day < ?").bind(addDays(dayOf(now), -IDLE_DAYS))
  ]);
}
var online_default = {
  fetch: (req, env) => online(req, env),
  scheduled: async (_event, env) => tidy(env.DB, /* @__PURE__ */ new Date())
};
export {
  CODE_MINUTES,
  COMPUTERS,
  IDLE_DAYS,
  IN_A_DAY,
  SOON,
  TRIES,
  online_default as default,
  mailText,
  newCode,
  online,
  tidy
};

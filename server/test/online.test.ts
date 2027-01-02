// @vitest-environment node
import { describe, expect, it } from "vitest";
import { CODE_MINUTES, COMPUTERS, IDLE_DAYS, IN_A_DAY, SOON, TRIES, newCode, online, tidy, type OnlineEnv } from "../src/online";
import { d1 } from "./d1";

const NOW = new Date("2027-01-10T10:00:00Z");
const at = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);
const DAY = 24 * 60;
const EMAIL = "sam@example.com";

interface Mail { from: string; to: string[]; subject: string; text: string; reply_to?: string }
/** The server with its database, and Resend played by a function that keeps what it was given. */
function setup(over: Partial<OnlineEnv> = {}) {
  const db = d1(["online/migrations/0001_accounts.sql"]);
  const env: OnlineEnv = { DB: db, RESEND_KEY: "test-mail-key", ACCOUNT_KEY: "k".repeat(40), MAIL_FROM: "Pluto <hello@example.com>", MAIL_REPLY: "help@example.com", ...over };
  const mails: Mail[] = [];
  const headers: Headers[] = [];
  const state = { down: false };
  const resend = (async (url: string, init: RequestInit) => {
    expect(url).toBe("https://api.resend.com/emails");
    if (state.down) return new Response("{}", { status: 500 });
    headers.push(new Headers(init.headers));
    mails.push(JSON.parse(String(init.body)) as Mail);
    return Response.json({ id: "1" });
  }) as unknown as typeof fetch;
  const ask = async (path: string, body?: unknown, { key, now = NOW, method, origin }: { key?: string; now?: Date; method?: string; origin?: string } = {}) => {
    const res = await online(new Request(`https://x/v1/account/${path}`, {
      method: method ?? (body === undefined ? "GET" : "POST"),
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      headers: { ...(key ? { authorization: `Bearer ${key}` } : {}), ...(origin ? { origin } : {}) },
    }), env, { now, fetch: resend });
    const text = await res.text();
    return { status: res.status, body: (text ? JSON.parse(text) : {}) as Record<string, unknown>, headers: res.headers };
  };
  const codeIn = (m: Mail | undefined) => /\b\d{6}\b/.exec(m?.text ?? "")?.[0] ?? "no code in the email";
  const code = async (email = EMAIL, now = NOW) => {
    const r = await ask("code", { email, adult: "yes" }, { now });
    return { ...r, ticket: r.body.ticket as string, code: r.status === 200 ? codeIn(mails.at(-1)) : "" };
  };
  const signIn = async (email = EMAIL, now = NOW, os = "windows") => {
    const c = await code(email, now);
    return (await ask("signin", { ticket: c.ticket, code: c.code, os }, { now })).body.key as string;
  };
  const rows = async (table: string) => (await db.prepare(`SELECT * FROM ${table}`).all()).results;
  return { db, env, mails, headers, state, ask, code, signIn, rows };
}
const other = (code: string) => (code === "111111" ? "222222" : "111111");

describe("signing in with a code", () => {
  it("sends one email with the code, and the code makes a key for this computer", async () => {
    const s = setup();
    const c = await s.code(" Sam@Example.com ");
    expect(c.body).toEqual({ ticket: expect.stringMatching(/^[0-9a-f]{64}$/), minutes: CODE_MINUTES });
    expect(s.mails).toEqual([expect.objectContaining({ from: "Pluto <hello@example.com>", to: [EMAIL], reply_to: "help@example.com" })]);
    expect(s.mails[0]?.subject).not.toMatch(/\d/);
    expect(s.mails[0]?.text).not.toMatch(/https?:/);
    expect(s.headers[0]?.get("authorization")).toBe("Bearer test-mail-key");
    const r = await s.ask("signin", { ticket: c.ticket, code: c.code, os: "windows" });
    expect(r.body).toEqual({ key: expect.stringMatching(/^[0-9a-f]{64}$/), joined_day: "2027-01-10" });
    const me = await s.ask("me", undefined, { key: r.body.key as string });
    expect(me.body).toEqual({ adult_day: "2027-01-10", joined_day: "2027-01-10", last_day: "2027-01-10", computers: [{ os: "windows", last_day: "2027-01-10", this_one: true }] });
  });

  it("the same address on a second computer is the same account, and the answer never says it was known", async () => {
    const s = setup();
    await s.signIn();
    const again = await s.code();
    expect(Object.keys(again.body).sort()).toEqual(["minutes", "ticket"]);
    await s.ask("signin", { ticket: again.ticket, code: again.code, os: "macos" });
    expect(await s.rows("accounts")).toHaveLength(1);
    expect(await s.rows("sessions")).toHaveLength(2);
  });

  it("the database holds no address, no code and no key", async () => {
    const s = setup();
    const c = await s.code();
    const key = (await s.ask("signin", { ticket: c.ticket, code: c.code, os: "windows" })).body.key as string;
    const all = JSON.stringify([await s.rows("accounts"), await s.rows("sessions"), await s.rows("codes")]);
    for (const secret of [EMAIL, "sam", "example", key]) expect(all).not.toContain(secret);
    expect((await s.rows("codes"))[0]?.code_hash).not.toBe(c.code);
  });

  it("a code works once, and only for ten minutes", async () => {
    const s = setup();
    const c = await s.code();
    const body = { ticket: c.ticket, code: c.code, os: "windows" };
    expect((await s.ask("signin", body, { now: at(CODE_MINUTES) })).body).toEqual({ reason: "expired" });
    expect((await s.ask("signin", body, { now: at(CODE_MINUTES - 1) })).status).toBe(200);
    expect((await s.ask("signin", body, { now: at(CODE_MINUTES - 1) })).body).toEqual({ reason: "expired" });
  });

  it("five wrong tries end a code, even for the right one after them, also when sent at once", async () => {
    const s = setup();
    const c = await s.code();
    const wrong = { ticket: c.ticket, code: other(c.code), os: "windows" };
    expect((await s.ask("signin", wrong)).body).toEqual({ reason: "wrong-code", left: TRIES - 1 });
    await Promise.all(Array.from({ length: 20 }, () => s.ask("signin", wrong)));
    expect((await s.rows("codes"))[0]?.tries).toBe(TRIES);
    expect((await s.ask("signin", { ...wrong, code: c.code })).body).toEqual({ reason: "expired" });
  });

  it("a code belongs to its own request: somebody else's ticket doesn't take it", async () => {
    const s = setup();
    const [mine, theirs] = [await s.code(), await s.code("eve@example.com")];
    if (mine.code !== theirs.code) expect((await s.ask("signin", { ticket: theirs.ticket, code: mine.code, os: "windows" })).body.reason).toBe("wrong-code");
    expect(await s.rows("accounts")).toHaveLength(0);
  });

  it("codes are six digits with leading zeros, and unfair draws are thrown away", () => {
    expect(newCode(() => 42)).toBe("000042");
    const draws = [4_294_967_295, 4_294_000_000, 7];
    expect(newCode(() => draws.shift() ?? 0)).toBe("000007");
  });
});

describe("limits", () => {
  it("one address: three in a quarter of an hour, ten in a day, and others are not affected", async () => {
    const s = setup();
    for (let i = 0; i < SOON; i++) expect((await s.code()).status).toBe(200);
    expect((await s.code()).body).toEqual({ reason: "wait" });
    expect((await s.code("eve@example.com")).status).toBe(200);
    for (let i = SOON; i < IN_A_DAY; i++) expect((await s.code(EMAIL, at(i * 20))).status).toBe(200);
    expect((await s.code(EMAIL, at(IN_A_DAY * 20))).status).toBe(429);
    expect((await s.code(EMAIL, at(DAY + 600))).status).toBe(200);
  });

  it("everybody together: a third of the day's emails in an hour, then the day's own limit", async () => {
    const s = setup({ CODES_PER_DAY: "6" });
    const sent = async (n: number, now: Date) => (await s.code(`p${n}@example.com`, now)).status;
    expect([await sent(1, at(0)), await sent(2, at(0)), await sent(3, at(0))]).toEqual([200, 200, 429]);
    expect([await sent(4, at(61)), await sent(5, at(61)), await sent(6, at(122)), await sent(7, at(122)), await sent(8, at(183))]).toEqual([200, 200, 200, 200, 429]);
    expect(s.mails).toHaveLength(6);
  });

  it("an email that couldn't be sent doesn't count", async () => {
    const s = setup();
    s.state.down = true;
    for (let i = 0; i < SOON + 2; i++) expect((await s.code()).body).toEqual({ reason: "mail" });
    expect(await s.rows("codes")).toHaveLength(0);
    s.state.down = false;
    expect((await s.code()).status).toBe(200);
  });

  it("the eleventh computer signs out the one not used for longest", async () => {
    const s = setup();
    const keys: string[] = [];
    for (let i = 0; i <= COMPUTERS; i++) keys.push(await s.signIn(EMAIL, at(i * DAY)));
    const now = at((COMPUTERS + 1) * DAY);
    expect((await s.ask("me", undefined, { key: keys[0] ?? "", now })).status).toBe(401);
    expect((await s.ask("me", undefined, { key: keys[1] ?? "", now })).status).toBe(200);
  });
});

describe("strangers", () => {
  it("every account address refuses a missing, made-up, odd or unused key", async () => {
    const s = setup();
    const key = await s.signIn();
    for (const [path, body] of [["me", undefined], ["signout", {}], ["delete", { sure: "yes" }]] as const) {
      for (const k of [undefined, "0".repeat(64), key.toUpperCase().replace(/\d/g, "A"), `${key}0`, "' OR 1=1 --"]) {
        expect((await s.ask(path, body, k ? { key: k } : {})).status, `${path} ${k}`).toBe(401);
      }
      expect((await s.ask(path, body, { key, now: at((IDLE_DAYS + 1) * DAY) })).status).toBe(401);
    }
    expect(await s.rows("accounts")).toHaveLength(1);
  });

  it("refuses web pages, other methods, extra fields, bad addresses and minors", async () => {
    const s = setup();
    expect((await s.ask("code", { email: EMAIL, adult: "yes" }, { origin: "https://evil.example" })).body).toEqual({ reason: "app-only" });
    const plain = await s.ask("open");
    expect(plain.headers.get("access-control-allow-origin")).toBeNull();
    expect((await s.ask("code", undefined)).status).toBe(405);
    expect((await s.ask("nothing", {})).status).toBe(404);
    expect((await s.ask("code", { email: EMAIL, adult: "yes", more: "x" })).body).toEqual({ reason: "bad-request" });
    for (const email of ["", "sam", "a@b", "a@b.c\nbcc: eve@example.com", "a b@example.com", `${"a".repeat(300)}@example.com`]) expect((await s.ask("code", { email, adult: "yes" })).body).toEqual({ reason: "bad-email" });
    expect((await s.ask("code", { email: EMAIL })).body).toEqual({ reason: "adults-only" });
    expect(s.mails).toHaveLength(0);
  });

  it("is shut until every secret is there, and with a short one", async () => {
    for (const over of [{ RESEND_KEY: "" }, { ACCOUNT_KEY: "short" }, { MAIL_FROM: "" }]) {
      const s = setup(over);
      expect((await s.ask("open")).body).toEqual({ open: false });
      expect((await s.code()).body).toEqual({ reason: "closed" });
      expect(s.mails).toHaveLength(0);
    }
    expect((await setup().ask("open")).body).toEqual({ open: true });
  });

  it("trouble in the database is said without its words", async () => {
    const s = setup({ DB: d1([]) });
    expect((await s.ask("code", { email: EMAIL, adult: "yes" }))).toMatchObject({ status: 500, body: { reason: "trouble" } });
  });
});

describe("leaving", () => {
  it("signs out this computer, or all of them", async () => {
    const s = setup();
    const [a, b, c] = [await s.signIn(), await s.signIn(), await s.signIn()];
    await s.ask("signout", {}, { key: a });
    expect((await s.ask("me", undefined, { key: a })).status).toBe(401);
    expect((await s.ask("me", undefined, { key: b })).status).toBe(200);
    await s.ask("signout", { everywhere: "yes" }, { key: b });
    expect((await s.ask("me", undefined, { key: c })).status).toBe(401);
    expect(await s.rows("accounts")).toHaveLength(1);
  });

  it("deleting leaves no row about the person, and nobody else is touched", async () => {
    const s = setup();
    const key = await s.signIn();
    const eve = await s.signIn("eve@example.com");
    await s.code();
    expect((await s.ask("delete", {}, { key })).status).toBe(400);
    expect((await s.ask("delete", { sure: "yes" }, { key })).status).toBe(200);
    for (const table of ["accounts", "sessions"]) expect(await s.rows(table), table).toHaveLength(1);
    // Two emptied rows are left to count the emails; only Eve's still names somebody.
    const codes = await s.rows("codes");
    expect(codes).toHaveLength(3);
    expect(codes.filter((c) => c.who === "" && c.code_hash === "" && c.used === 1)).toHaveLength(2);
    expect((await s.ask("me", undefined, { key: eve })).status).toBe(200);
  });

  it("making and deleting accounts in a circle doesn't get round the limit for everybody", async () => {
    const s = setup({ CODES_PER_DAY: "6" });
    for (let i = 0; i < 2; i++) await s.ask("delete", { sure: "yes" }, { key: await s.signIn() });
    expect((await s.code()).status).toBe(429);
  });

  it("old codes and unused computers go every night", async () => {
    const s = setup();
    await s.signIn();
    await tidy(s.db, at(DAY + 1));
    expect([await s.rows("codes"), await s.rows("sessions")].map((r) => r.length)).toEqual([0, 1]);
    await tidy(s.db, at((IDLE_DAYS + 1) * DAY));
    expect(await s.rows("sessions")).toHaveLength(0);
    expect(await s.rows("accounts")).toHaveLength(1);
  });
});

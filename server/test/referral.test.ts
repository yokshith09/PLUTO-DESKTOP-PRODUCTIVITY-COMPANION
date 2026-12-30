// @vitest-environment node
import { describe, expect, it } from "vitest";
import { addDays, handle, rollUp, type Env } from "../src/api";
import { ACTIVE_DAYS, FRIENDS_PER_REWARD, MAX_REWARDS, NEW_FOR_DAYS, REDEEMS_PER_CODE_PER_DAY, UNLOCKABLE, WRONG_CODES_PER_DAY, cleanCode, newCode, type ReferralStatus } from "../src/referral";
import { d1 } from "./d1";

const D = "2026-12-01";
const env = (db = d1()): Env => ({ DB: db, ID_KEY: "id-key", TOKEN_KEY: "token-key" });
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const post = (e: Env, path: string, body: unknown, day: string) =>
  handle(new Request(`https://api.example${path}`, { method: "POST", body: JSON.stringify(body) }), e, { now: new Date(`${day}T10:00:00Z`) });

/** One computer with Pluto on it. */
class Install {
  token = "";
  constructor(readonly e: Env, readonly n: number) {}
  private who = () => ({ install_id: uuid(this.n), token: this.token });
  async hello(day = D) { this.token = ((await (await post(this.e, "/v1/hello", { install_id: uuid(this.n), os: "windows", version: "0.8.0" }, day)).json()) as { token: string }).token; return this; }
  ping = (day: string) => post(this.e, "/v1/ping", { ...this.who(), os: "windows", version: "0.8.0" }, day);
  status = async (day = D) => (await (await post(this.e, "/v1/referral/status", this.who(), day)).json()) as ReferralStatus;
  redeem = (code: string, day = D) => post(this.e, "/v1/referral/redeem", { ...this.who(), code }, day);
  claim = (item: string, day = D) => post(this.e, "/v1/referral/claim", { ...this.who(), item }, day);
  /** Open on `days` different days, starting the day after `from`. */
  async use(days: number, from = D) { for (let i = 1; i <= days; i++) await this.ping(addDays(from, i)); }
}
const install = (e: Env, n: number, day = D) => new Install(e, n).hello(day);
/** Friends numbered from `first` who enter the code and really use Pluto. */
async function friends(e: Env, code: string, count: number, first = 50) {
  for (let i = 0; i < count; i++) { const f = await install(e, first + i); await f.redeem(code); await f.use(ACTIVE_DAYS); }
}
const reason = async (r: Response) => ((await r.json()) as { reason?: string }).reason;

describe("invite a friend", () => {
  it("counts a friend, once, only after they used Pluto on enough different days", async () => {
    const e = env();
    const ada = await install(e, 1), bo = await install(e, 2);
    const { code } = await ada.status();
    expect((await bo.redeem(code)).status).toBe(200);
    // Entering the code alone gives nobody anything.
    expect(await ada.status()).toMatchObject({ friends: { waiting: 1, active: 0 }, credits: 0 });
    expect(await bo.status()).toMatchObject({ invited: "waiting", credits: 0 });
    // Opening it many times on one day counts as one day.
    for (let i = 0; i < 5; i++) await bo.ping(D);
    await bo.use(ACTIVE_DAYS - 2);
    expect((await bo.status()).credits).toBe(0);
    await bo.ping(addDays(D, ACTIVE_DAYS - 1));
    // One friend is half way for Ada; Bo gets the one credit for joining.
    expect(await ada.status()).toMatchObject({ friends: { waiting: 0, active: 1 }, friends_per_reward: FRIENDS_PER_REWARD, credits: 0 });
    expect(await bo.status()).toMatchObject({ invited: "active", credits: 1 });
    // More days never count again.
    await bo.use(10);
    expect(await ada.status()).toMatchObject({ friends: { active: 1 }, credits: 0 });
    expect((await bo.status()).credits).toBe(1);
  });

  it("gives one character for every two friends who really use Pluto", async () => {
    expect(FRIENDS_PER_REWARD).toBe(2);
    const e = env();
    const ada = await install(e, 1);
    const { code } = await ada.status();
    const credits = [];
    for (let i = 0; i < 5; i++) { await friends(e, code, 1, 50 + i); credits.push((await ada.status()).credits); }
    expect(credits).toEqual([0, 1, 1, 2, 2]);
    // Two who only entered the code change nothing.
    for (const n of [60, 61]) await (await install(e, n)).redeem(code);
    expect(await ada.status()).toMatchObject({ friends: { waiting: 2, active: 5 }, credits: 2 });
  });

  it("the same code again changes nothing; a second code is refused", async () => {
    const e = env();
    const ada = await install(e, 1), cy = await install(e, 3), bo = await install(e, 2);
    const code = (await ada.status()).code;
    expect((await ada.status()).code, "a code never changes").toBe(code);
    const typed = `${code.slice(0, 4).toLowerCase()}-${code.slice(4)} `;
    expect((await bo.redeem(typed)).status).toBe(200);
    expect((await bo.redeem(code)).status).toBe(200);
    expect(await reason(await bo.redeem((await cy.status()).code))).toBe("already-invited");
    expect((await ada.status()).friends).toEqual({ waiting: 1, active: 0 });
  });

  it("refuses your own code, inviting each other, old installs and codes that don't exist", async () => {
    const e = env();
    const ada = await install(e, 1), bo = await install(e, 2);
    const a = (await ada.status()).code, b = (await bo.status()).code;
    expect(await reason(await ada.redeem(a))).toBe("own-code");
    await bo.redeem(a);
    expect(await reason(await ada.redeem(b))).toBe("each-other");
    const old = await install(e, 4);
    expect(await reason(await old.redeem(a, addDays(D, NEW_FOR_DAYS + 1)))).toBe("not-new");
    expect((await old.redeem(a, addDays(D, NEW_FOR_DAYS))).status).toBe(200);
    const cy = await install(e, 5);
    for (let i = 0; i < WRONG_CODES_PER_DAY; i++) expect(await reason(await cy.redeem("AAAAAAAA"))).toBe("unknown-code");
    expect(await reason(await cy.redeem(a)), "even the right code waits after too many guesses").toBe("slow-down");
    expect((await cy.redeem(a, addDays(D, 1))).status).toBe(200);
  });

  it("limits how many friends enter one code a day", async () => {
    const e = env();
    const ada = await install(e, 1);
    const { code } = await ada.status();
    for (let i = 0; i < REDEEMS_PER_CODE_PER_DAY; i++) expect((await (await install(e, 10 + i)).redeem(code)).status).toBe(200);
    expect(await reason(await (await install(e, 99)).redeem(code))).toBe("code-busy");
  });

  it("spends a credit on one character, never twice, never without a credit, even at the same moment", async () => {
    const e = env();
    const ada = await install(e, 1), bo = await install(e, 2);
    expect(await reason(await ada.claim("patch"))).toBe("no-credit");
    const { code } = await ada.status();
    await bo.redeem(code);
    await bo.use(ACTIVE_DAYS);
    expect(await reason(await ada.claim("patch")), "one friend is not enough").toBe("no-credit");
    await friends(e, code, FRIENDS_PER_REWARD - 1);
    expect(await reason(await ada.claim("bear"))).toBe("unknown-item");
    const both = await Promise.all([ada.claim("patch"), ada.claim("zip")]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    const { unlocked } = await ada.status();
    expect(unlocked).toHaveLength(1);
    expect((await ada.claim(unlocked[0] ?? "")).status, "asking again for the one you have is fine").toBe(200);
    expect(await ada.status()).toMatchObject({ credits: 0, unlocked });
    expect(await bo.status(), "the friend's credit is their own").toMatchObject({ credits: 1, unlocked: [] });
  });

  it("stops rewarding after one credit per character", async () => {
    const e = env();
    const ada = await install(e, 1);
    const me = (await e.DB.prepare("SELECT id_hash FROM installs").first<{ id_hash: string }>())?.id_hash;
    for (let i = 0; i < MAX_REWARDS * FRIENDS_PER_REWARD + 5; i++) await e.DB.prepare("INSERT INTO referrals VALUES (?, ?, ?, ?)").bind(`f${i}`, me, D, D).run();
    expect((await ada.status()).credits).toBe(UNLOCKABLE.length);
  });

  it("needs the install's own token, and nothing extra in the request", async () => {
    const e = env();
    const ada = await install(e, 1);
    const body = { install_id: uuid(1), token: ada.token };
    expect((await post(e, "/v1/referral/status", { ...body, token: "0".repeat(64) }, D)).status).toBe(403);
    expect((await post(e, "/v1/referral/status", { ...body, install_id: uuid(2) }, D)).status).toBe(403);
    expect((await post(e, "/v1/referral/status", { ...body, credits: "9" }, D)).status).toBe(400);
  });

  it("counting keeps working before the new tables exist", async () => {
    const e = env(d1(["0001_init.sql"]));
    const ada = await install(e, 1);
    expect(ada.token).toMatch(/^[0-9a-f]{64}$/);
    expect((await ada.ping(addDays(D, 1))).status).toBe(204);
    await expect(rollUp(e.DB, new Date(`${addDays(D, 60)}T03:17:00Z`))).resolves.toBeUndefined();
  });

  it("makes codes without look-alike letters and reads them however they are typed", () => {
    for (let i = 0; i < 200; i++) expect(newCode()).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    expect(cleanCode("abcd-2345")).toBe("ABCD2345");
    for (const bad of ["", undefined, "ABCD234", "ABCD23456", "ABCD-2340", "ABCDI234"]) expect(cleanCode(bad)).toBeNull();
  });
});

// @vitest-environment node
import { describe, expect, it } from "vitest";
import { handle, type Env } from "../src/api";
import { offerReport } from "../src/offers";
import { d1 } from "./d1";

const env = (db = d1()): Env => ({ DB: db, ID_KEY: "a", TOKEN_KEY: "b" });
const say = (e: Env, what: string, ua = "Mozilla/5.0 Firefox/140", method = "POST") =>
  handle(new Request("https://api.example/v1/offer", { method, headers: { "user-agent": ua }, ...(method === "POST" ? { body: what } : {}) }), e);

describe("the early offers page (M-PROOF)", () => {
  it("adds up visits and Buy presses, and keeps nothing else", async () => {
    const e = env();
    for (const w of ["visit", "visit", "limits"]) {
      const res = await say(e, w);
      expect(res.status).toBe(204);
      expect(res.headers.get("access-control-allow-origin")).toBe("*");
    }
    expect(await offerReport(e.DB)).toEqual({ visit: 2, limits: 1, worklog: 0 });
    const row = await e.DB.prepare("SELECT * FROM offer_counts LIMIT 1").first();
    expect(Object.keys(row ?? {}).sort()).toEqual(["count", "day", "what"]);
  });

  it("does not count robots, other words or other methods", async () => {
    const e = env();
    await say(e, "visit", "Googlebot/2.1");
    expect((await say(e, "paid")).status).toBe(400);
    expect((await say(e, "visit", "Mozilla/5.0", "GET")).status).toBe(405);
    expect(await offerReport(e.DB)).toEqual({ visit: 0, limits: 0, worklog: 0 });
  });

  it("an older database without the table answers zeros, so the owner's list still opens", async () => {
    expect(await offerReport(d1(["0001_init.sql"]))).toEqual({ visit: 0, limits: 0, worklog: 0 });
  });
});

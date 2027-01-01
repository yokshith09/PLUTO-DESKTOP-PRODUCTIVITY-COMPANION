// @vitest-environment node
import { describe, expect, it } from "vitest";
import { handle, type Env } from "../src/api";
import { JOINS_PER_HOUR, cleanEmail } from "../src/waitlist";
import { d1 } from "./d1";

const now = new Date("2026-12-29T10:00:00Z");
const env = (over: Partial<Env> = {}): Env => ({ DB: d1(), ID_KEY: "a", TOKEN_KEY: "b", ...over });
const call = (e: Env, path: string, body?: unknown, method = body ? "POST" : "GET", at = now) =>
  handle(new Request(`https://api.example${path}`, { method, ...(body ? { body: JSON.stringify(body) } : {}) }), e, { now: at });
const join = (e: Env, email: string, more: Record<string, string> = {}) => call(e, "/v1/waitlist", { email, page: "pricing", agree: "yes", ...more });
const list = async (e: Env) => (await e.DB.prepare("SELECT email, want, page, day FROM waitlist ORDER BY email").all()).results;

describe("waitlist", () => {
  it("keeps an address once, in lower case, with the wish; the answer is the same the second time", async () => {
    const e = env();
    const first = await join(e, " Ada@Example.com ", { want: "memory-for-ai" });
    const again = await join(e, "ada@example.com");
    expect([first.status, again.status]).toEqual([200, 200]);
    expect(await first.text()).toBe(await again.text());
    expect(first.headers.get("access-control-allow-origin")).toBe("*");
    expect(await list(e)).toEqual([{ email: "ada@example.com", want: "memory-for-ai", page: "pricing", day: "2026-12-29" }]);
  });

  it("needs consent and a real-looking address, and refuses extra fields", async () => {
    const e = env();
    expect((await join(e, "ada@example.com", { agree: "" })).status).toBe(400);
    for (const bad of ["", "ada", "ada@", "@example.com", "ada@example", "a b@example.com", "ada@ex..com", "<b>@example.com", `${"a".repeat(65)}@example.com`]) {
      expect(cleanEmail(bad), bad).toBeNull();
      expect((await join(e, bad)).status, bad).toBe(400);
    }
    expect((await join(e, "ada@example.com", { name: "Ada" })).status).toBe(400);
    expect(await list(e)).toEqual([]);
  });

  it("a script that fills in the hidden field is told ok and stored nowhere; unknown wishes become 'unsaid'", async () => {
    const e = env();
    expect((await join(e, "bot@example.com", { website: "http://x" })).status).toBe(200);
    await join(e, "ada@example.com", { want: "world peace", page: "elsewhere" });
    expect(await list(e)).toEqual([{ email: "ada@example.com", want: "unsaid", page: "home", day: "2026-12-29" }]);
  });

  it("leaving deletes the address, and never says whether it was there", async () => {
    const e = env();
    await join(e, "ada@example.com");
    const a = await call(e, "/v1/waitlist/leave", { email: "ADA@example.com" });
    const b = await call(e, "/v1/waitlist/leave", { email: "nobody@example.com" });
    expect([a.status, await a.text()]).toEqual([b.status, await b.text()]);
    expect(await list(e)).toEqual([]);
  });

  it("stops at the hourly limit and opens again the next hour", async () => {
    const e = env();
    for (let i = 0; i < JOINS_PER_HOUR; i++) await e.DB.prepare("INSERT INTO waitlist VALUES (?, 'unsaid', 'home', '2026-12-29', '2026-12-29T10')").bind(`p${i}@example.com`).run();
    expect((await join(e, "ada@example.com")).status).toBe(429);
    expect((await call(e, "/v1/waitlist", { email: "ada@example.com", page: "home", agree: "yes" }, "POST", new Date("2026-12-29T11:00:00Z"))).status).toBe(200);
  });

  it("says it is open only once its table exists, and answers the browser's preflight", async () => {
    expect(await (await call(env(), "/v1/waitlist")).json()).toEqual({ open: true });
    expect((await call(env({ DB: d1(["0001_init.sql"]) }), "/v1/waitlist")).ok).toBe(false);
    const pre = await call(env(), "/v1/waitlist", undefined, "OPTIONS");
    expect(pre.headers.get("access-control-allow-headers")).toBe("content-type");
  });

  it("only the owner can read the list", async () => {
    const key = "k".repeat(40);
    const e = env({ ADMIN_KEY: key });
    await join(e, "ada@example.com", { want: "characters" });
    expect((await call(e, "/v1/admin/waitlist")).status).toBe(403);
    const res = await handle(new Request("https://api.example/v1/admin/waitlist", { headers: { "x-pluto-admin-key": key } }), e, { now });
    expect(await res.json()).toEqual({ offers: { visit: 0, limits: 0, worklog: 0 }, total: 1, wants: [{ want: "characters", people: 1 }], people: [{ email: "ada@example.com", want: "characters", page: "pricing", day: "2026-12-29" }] });
  });
});

// @vitest-environment node
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { describe, expect, it } from "vitest";
import { d1 } from "./d1";

/** server/dist/pluto-api.js is what the owner pastes into Cloudflare's editor: it must be current and work. */
const out = resolve(import.meta.dirname, "../dist/pluto-api.js");

describe("bundled server (for Cloudflare's online editor)", () => {
  it("matches the source (run `pnpm build:server` after changing server/src)", async () => {
    const fresh = await build({
      entryPoints: [resolve(import.meta.dirname, "../src/index.ts")], bundle: true, format: "esm", target: "es2022",
      platform: "neutral", legalComments: "none", write: false,
      banner: { js: "// Pluto counting server, bundled from server/src by `pnpm build:server`. Do not edit here." },
    });
    expect(readFileSync(out, "utf8")).toBe(fresh.outputFiles[0]?.text);
  });

  it("pluto-online.js matches its source, and stays shut without its secrets", async () => {
    const file = resolve(import.meta.dirname, "../dist/pluto-online.js");
    const fresh = await build({
      entryPoints: [resolve(import.meta.dirname, "../src/online.ts")], bundle: true, format: "esm", target: "es2022",
      platform: "neutral", legalComments: "none", write: false,
      banner: { js: "// Pluto account server, bundled from server/src by `pnpm build:server`. Do not edit here." },
    });
    expect(readFileSync(file, "utf8")).toBe(fresh.outputFiles[0]?.text);
    const worker = (await import(pathToFileURL(file).href)).default as { fetch: (r: Request, env: unknown) => Promise<Response> };
    const res = await worker.fetch(new Request("https://x/v1/account/open"), { DB: d1(["online/migrations/0001_accounts.sql"]) });
    expect(await res.json()).toEqual({ open: false });
  });

  it("counts a hello and a ping, and counts a download", async () => {
    const worker = (await import(pathToFileURL(out).href)).default as { fetch: (r: Request, env: unknown) => Promise<Response> };
    const env = { DB: d1(), ID_KEY: "a", TOKEN_KEY: "b", DL_WINDOWS: "https://example.com/pluto.exe", DL_MAC: "https://example.com/pluto.dmg" };
    const id = "3f2b8c1e-5a7d-4e2b-9c1a-7d8e9f0a1b2c";
    const hello = await worker.fetch(new Request("https://x/v1/hello", { method: "POST", body: JSON.stringify({ install_id: id, os: "windows", version: "0.6.1" }) }), env);
    expect(hello.status).toBe(200);
    const { token } = (await hello.json()) as { token: string };
    const ping = await worker.fetch(new Request("https://x/v1/ping", { method: "POST", body: JSON.stringify({ install_id: id, os: "windows", version: "0.6.1", token }) }), env);
    expect(ping.status).toBeLessThan(300);
    const dl = await worker.fetch(new Request("https://x/d/windows", { headers: { "user-agent": "Mozilla/5.0 Chrome" } }), env);
    expect(dl.status).toBe(302);
    expect(dl.headers.get("location")).toBe("https://example.com/pluto.exe");
  });
});

describe("online-tables.sql (for the D1 console)", () => {
  it("makes the account tables when read as one line, and can be run twice", () => {
    const db = new DatabaseSync(":memory:");
    const sql = readFileSync(resolve(import.meta.dirname, "../dist/online-tables.sql"), "utf8").replace(/\r?\n/g, " ");
    db.exec(sql);
    db.exec(sql);
    expect((db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as { name: string }[]).map((r) => r.name)).toEqual(["accounts", "codes", "sessions"]);
  });
});

describe("tables.sql (for the D1 console)", () => {
  const dir = resolve(import.meta.dirname, "../migrations");
  const migrations = readdirSync(dir).sort().map((f) => readFileSync(resolve(dir, f), "utf8"));
  const pasted = readFileSync(resolve(import.meta.dirname, "../dist/tables.sql"), "utf8").replace(/\r?\n/g, " ");
  const schema = (db: DatabaseSync) => (db.prepare("SELECT name, sql FROM sqlite_master ORDER BY name").all() as { name: string; sql: string | null }[])
    .map((r) => [r.name, (r.sql ?? "").replace(/--.*$/gm, "").replace(/\s+/g, "")]);

  it("makes exactly the migrations' tables when read as one line (run `pnpm build:server`)", () => {
    const [want, got] = [new DatabaseSync(":memory:"), new DatabaseSync(":memory:")];
    for (const m of migrations) want.exec(m);
    got.exec(pasted);
    expect(schema(got)).toEqual(schema(want));
    expect(schema(got).map(([name]) => name)).toContain("waitlist");
  });

  it("can be run again on a server that already counts, and keeps the counts", () => {
    const db = new DatabaseSync(":memory:");
    db.exec(migrations[0] ?? "");
    db.exec("INSERT INTO downloads VALUES ('2026-12-01', 'windows', 5)");
    db.exec(pasted);
    db.exec(pasted);
    expect(db.prepare("SELECT count FROM downloads").get()).toEqual({ count: 5 });
  });
});

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("website deploy on Cloudflare (owner 2026-12-03)", () => {
  it("publishes the website folder itself, with its 404 page, and keeps the config out of it", () => {
    const raw = readFileSync(resolve(__dirname, "../website/wrangler.jsonc"), "utf8").replace(/^\s*\/\/.*$/gm, "");
    const conf = JSON.parse(raw);
    expect(conf.name).toBe("pluto");
    expect(conf.assets).toEqual({ directory: ".", not_found_handling: "404-page" });
    expect(conf.workers_dev).toBe(true);
    expect(conf.main).toBeUndefined();
    const ignored = readFileSync(resolve(__dirname, "../website/.assetsignore"), "utf8").split("\n");
    expect(ignored).toEqual(expect.arrayContaining(["wrangler.jsonc", "README.md"]));
  });
});

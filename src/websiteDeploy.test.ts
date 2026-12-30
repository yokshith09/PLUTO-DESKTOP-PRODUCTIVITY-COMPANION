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

describe("Cloudflare previews of a branch (failed on every pull request until 2026-12-30)", () => {
  it("both projects have the previews block that `wrangler preview` insists on", () => {
    const site = JSON.parse(readFileSync(resolve(__dirname, "../website/wrangler.jsonc"), "utf8").replace(/^\s*\/\/.*$/gm, ""));
    expect(site.previews).toEqual({});
    // Empty for the admin site too: a preview is open to anyone with its link, so it gets no way to the real numbers.
    const admin = readFileSync(resolve(__dirname, "../admin/wrangler.toml"), "utf8");
    expect(admin.slice(0, admin.indexOf("["))).toMatch(/^previews = \{\}$/m);
    expect(admin).not.toContain("previews.services");
  });
});

describe("install count on the website (owner 2026-12-03)", () => {
  it("asks the counting server, and the page's security rules allow only that one extra site", () => {
    const page = readFileSync(resolve(__dirname, "../website/index.html"), "utf8");
    expect(page).toContain('data-installs="https://pluto-api.desktop-productivty.workers.dev/v1/public/installs" hidden');
    const headers = readFileSync(resolve(__dirname, "../website/_headers"), "utf8");
    expect(headers).toContain("connect-src 'self' https://pluto-api.desktop-productivty.workers.dev;");
    const js = readFileSync(resolve(__dirname, "../website/site.js"), "utf8");
    expect(js).toMatch(/SHOW_FROM = 10/);
  });
});

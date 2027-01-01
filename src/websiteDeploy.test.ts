import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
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

describe("Cloudflare previews of a branch (2026-12-30)", () => {
  it("both projects have the previews block that `wrangler preview` insists on", () => {
    const site = JSON.parse(readFileSync(resolve(__dirname, "../website/wrangler.jsonc"), "utf8").replace(/^\s*\/\/.*$/gm, ""));
    expect(site.previews).toEqual({});
    // Empty for the admin site too: a preview is open to anyone with its link, so it gets no way to the real numbers.
    const admin = readFileSync(resolve(__dirname, "../admin/wrangler.toml"), "utf8");
    expect(admin.slice(0, admin.indexOf("["))).toMatch(/^previews = \{\}$/m);
    expect(admin).not.toContain("previews.services");
  });
});

describe("branch previews of the website leave out _headers (2027-01-01)", () => {
  // `wrangler preview` uploads _headers as if it were code, and Cloudflare refuses the whole preview.
  const site = resolve(__dirname, "../website");
  const headersLeftAfter = (env: Record<string, string>) => {
    const dir = mkdtempSync(join(tmpdir(), "pluto-site-"));
    try {
      for (const f of ["_headers", "preview-build.mjs"]) copyFileSync(join(site, f), join(dir, f));
      const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("WORKERS_CI")));
      const run = spawnSync(process.execPath, ["preview-build.mjs"], { cwd: dir, env: { ...clean, ...env }, encoding: "utf8" });
      expect(run.status, run.stderr).toBe(0);
      return existsSync(join(dir, "_headers"));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };

  it("the live site always keeps its security rules", () => {
    expect(headersLeftAfter({ WORKERS_CI: "1", WORKERS_CI_BRANCH: "main" })).toBe(true);
    expect(headersLeftAfter({ WORKERS_CI: "1" })).toBe(true);
    expect(headersLeftAfter({ WORKERS_CI_BRANCH: "some-branch" })).toBe(true); // somebody's own computer
    expect(headersLeftAfter({})).toBe(true);
  });

  it("only Cloudflare's build of another branch drops the file", () => {
    expect(headersLeftAfter({ WORKERS_CI: "1", WORKERS_CI_BRANCH: "claude/some-branch" })).toBe(false);
  });

  it("runs before the upload, and neither the script nor wrangler's own working files are published", () => {
    const conf = JSON.parse(readFileSync(join(site, "wrangler.jsonc"), "utf8").replace(/^\s*\/\/.*$/gm, ""));
    expect(conf.build).toEqual({ command: "node preview-build.mjs" });
    const ignored = readFileSync(join(site, ".assetsignore"), "utf8").split("\n");
    expect(ignored).toEqual(expect.arrayContaining(["preview-build.mjs", ".wrangler"]));
    expect(readFileSync(resolve(__dirname, "../admin/.assetsignore"), "utf8").split("\n")).toContain(".wrangler");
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

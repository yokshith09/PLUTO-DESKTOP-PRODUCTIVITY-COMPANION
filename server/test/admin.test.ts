// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { handle, stats } from "../src/api";
import { d1 } from "./d1";

/** The admin site draws exactly what the server's stats route returns. */
const code = readFileSync(resolve(import.meta.dirname, "../../admin/admin.js"), "utf8");
type Admin = { renderWaitlist: (w: unknown, root: HTMLElement) => void; csv: (people: unknown[]) => string; render: (s: unknown, root: HTMLElement) => void; demo: (days: number) => unknown };
function load(): Admin {
  (window as unknown as { PLUTO_ADMIN_NO_AUTOLOAD: boolean }).PLUTO_ADMIN_NO_AUTOLOAD = true;
  new Function(code)();
  return (window as unknown as { PlutoAdmin: Admin }).PlutoAdmin;
}

describe("admin site", () => {
  it("shows the server's downloads, installs and active users, with the funnel", async () => {
    const env = { DB: d1(), ID_KEY: "a", TOKEN_KEY: "b" };
    const now = new Date("2026-12-20T10:00:00Z");
    const body = (id: string) => JSON.stringify({ install_id: id, os: "macos", version: "0.6.1" });
    await handle(new Request("https://x/v1/hello", { method: "POST", body: body("3f2b8c1e-5a7d-4e2b-9c1a-7d8e9f0a1b2c") }), env, { now });
    for (let i = 0; i < 4; i++) await handle(new Request("https://x/d/mac", { headers: { "user-agent": "Mozilla/5.0 Safari" } }), env, { now });
    const root = document.createElement("main");
    load().render(await stats(env.DB, now, 30), root);
    const text = root.textContent ?? "";
    expect(Array.from(root.querySelectorAll(".tile.kpi .value")).map((v) => v.textContent)).toEqual(["1", "1", "–", "4"]);
    expect(Array.from(root.querySelectorAll(".periods tbody tr")).map((r) => Array.from(r.querySelectorAll("td")).map((c) => c.firstChild?.textContent).join(" "))).toEqual(["4 4 4", "1 1 1", "1 1 1", "– – –", "– – –"]);
    // One install: say so instead of a share.
    expect(text).toContain("Too few installs to say much yet: 1.");
    expect(text).toContain("25% of downloads");
    expect(text).toContain("macOS");
    // Nobody has told us about use yet: say so instead of showing a zero.
    expect(text).toContain("Only versions from 0.8.0 tell us this");
    expect(text).toContain("0.6.1");
    // New installs, installs in all, open, downloads by system, installs per hour.
    expect(root.querySelectorAll("svg.chart")).toHaveLength(5);
    // Every per-day chart can be read as a table.
    expect(root.querySelectorAll("details.as-table").length).toBeGreaterThanOrEqual(4);
  });

  it("draws the demo layout, and puts names in as text, not HTML", () => {
    const admin = load();
    const root = document.createElement("main");
    admin.render(admin.demo(90), root);
    expect(root.querySelectorAll(".tile.kpi")).toHaveLength(4);
    // No number without its meaning, and the words the page uses are explained on it.
    for (const k of Array.from(root.querySelectorAll(".tile.kpi"))) expect(k.querySelector(".means")?.textContent?.length).toBeGreaterThan(20);
    expect(Array.from(root.querySelectorAll(".words dt")).map((w) => w.textContent)).toEqual(["Download", "Install", "Open", "Used", "Active install", "Removed"]);
    expect(Array.from(root.querySelectorAll(".periods tbody th")).map((r) => r.firstChild?.textContent)).toEqual(["Website downloads", "New installs", "Open", "Used", "Removed"]);
    expect(root.querySelector('[aria-label="What this says"]')?.textContent).toMatch(/still opened a week later.*opened on one day.*were removed.*the rest only ran.*not on the newest version seen \(0\.6\.2\).*Busiest day/);
    expect(root.textContent).not.toContain("NaN");
    expect(root.textContent).not.toContain("undefined");
    // Open and used are two lines and two tiles: open alone can just be Pluto starting with the computer.
    expect(root.querySelectorAll(".tile.kpi .value")[2]?.textContent).toBe("310");
    expect(root.querySelector("[aria-label=\"Open and used per day\"] .legend")?.textContent).toBe("OpenUsed");
    // Two series (Windows, macOS) get a legend; retention cells use the one-hue scale.
    expect(root.querySelector("[aria-label=\"Website downloads per day\"] .legend")?.textContent).toContain("Windows");
    expect(root.querySelectorAll(".heat td[class^=l]").length).toBeGreaterThan(0);
    expect(root.textContent).toContain("+11%"); // weekly active 420 vs 380
    expect(code).not.toMatch(/innerHTML/);
  });

  it("shows the waitlist with what people want, and saves it as a safe CSV", () => {
    const admin = load();
    const root = document.createElement("main");
    admin.render(admin.demo(30), root);
    const people = [{ email: "=cmd@example.com", want: "memory-for-ai", page: "pricing", day: "2026-12-29" }];
    admin.renderWaitlist({ total: 1, wants: [{ want: "memory-for-ai", people: 1 }], people }, root);
    const tile = root.querySelector('[aria-label="Paid-plan waitlist"]');
    expect(tile?.textContent).toContain("One memory for all my AI tools");
    expect(tile?.querySelector("button")?.textContent).toBe("Save as CSV");
    expect(admin.csv(people).split("\r\n")[1]).toBe('"\'=cmd@example.com","One memory for all my AI tools","pricing","2026-12-29"');
  });

  it("is light, dark or the same as the computer, and remembers it", () => {
    const html = readFileSync(resolve(import.meta.dirname, "../../admin/index.html"), "utf8");
    const theme = readFileSync(resolve(import.meta.dirname, "../../admin/theme.js"), "utf8");
    const css = readFileSync(resolve(import.meta.dirname, "../../admin/admin.css"), "utf8");
    // The switch decides, so the style sheet must not look at the computer's setting itself.
    expect(css).not.toContain("prefers-color-scheme");
    expect(html.indexOf("theme.js")).toBeLessThan(html.indexOf("admin.js"));
    document.body.innerHTML = /<select id="theme">[\s\S]*?<\/select>/.exec(html)?.[0] ?? "";
    const computer = { matches: true, change: () => {}, addEventListener(_: string, f: () => void) { this.change = f; } };
    const before = window.matchMedia;
    window.matchMedia = (() => computer) as unknown as typeof window.matchMedia;
    try {
      localStorage.removeItem("pluto-admin-theme");
      const now = () => document.documentElement.dataset.theme;
      new Function(theme)();
      document.dispatchEvent(new Event("DOMContentLoaded"));
      expect(now()).toBe("dark");
      computer.matches = false; computer.change();
      expect(now()).toBe("light");
      const select = document.getElementById("theme") as HTMLSelectElement;
      select.value = "dark"; select.dispatchEvent(new Event("change"));
      expect([now(), localStorage.getItem("pluto-admin-theme")]).toEqual(["dark", "dark"]);
      computer.change();
      expect(now()).toBe("dark");
    } finally { window.matchMedia = before; localStorage.removeItem("pluto-admin-theme"); document.body.innerHTML = ""; }
  });

  it("is kept out of search engines and only talks to its own server", () => {
    const html = readFileSync(resolve(import.meta.dirname, "../../admin/index.html"), "utf8");
    const headers = readFileSync(resolve(import.meta.dirname, "../../admin/_headers"), "utf8");
    expect(html).toContain('<meta name="robots" content="noindex, nofollow">');
    expect(headers).toContain("X-Robots-Tag: noindex");
    expect(headers).toContain("connect-src 'self'");
    expect(code).toContain("fetch(`/api/v1/admin/stats?days=${days}`");
  });
});

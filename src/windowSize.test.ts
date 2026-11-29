import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("dashboard window size (owner 2026-11-29)", () => {
  it("opens at its largest size, can be made smaller, never maximized", () => {
    const conf = JSON.parse(readFileSync(resolve(__dirname, "../src-tauri/tauri.conf.json"), "utf8"));
    const main = conf.app.windows.find((w: { label: string }) => w.label === "main");
    expect(main.maxWidth).toBe(main.width);
    expect(main.maxHeight).toBe(main.height);
    expect(main.maximizable).toBe(false);
    expect(main.minWidth).toBeLessThan(main.width);
  });
});

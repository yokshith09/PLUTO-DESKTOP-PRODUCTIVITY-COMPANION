import { describe, expect, it } from "vitest";
import type { UsageDay } from "@/ipc";
import { heatGrid, heatSentence } from "./heatmap";

const d = (date: string, hours: number, app = "VS Code"): [string, UsageDay] => [date, { date, total_seconds: hours * 3600, parts: [{ app, category: "Coding", seconds: hours * 3600 }], switches: 0, longest: null }];
const TODAY = new Date(2026, 11, 31, 12); // a Thursday

describe("heatmap", () => {
  it("lays out whole weeks from Monday and stops at today", () => {
    const g = heatGrid(new Map([d("2026-12-31", 2), d("2026-12-28", 8, "Figma"), d("2026-12-21", 4)]), 3, TODAY);
    expect(g.cells).toHaveLength(2 * 7 + 4);
    expect(g.cells[0]?.day).toBe("2026-12-14");
    expect(g.cells.at(-1)).toEqual({ day: "2026-12-31", seconds: 7200, level: 1, topApp: "VS Code", week: 2, weekday: 3 });
    expect(g.cells.find((c) => c.day === "2026-12-28")).toMatchObject({ level: 4, topApp: "Figma", weekday: 0 });
    expect(g.cells.find((c) => c.day === "2026-12-22")).toMatchObject({ level: 0, topApp: null });
    expect(heatSentence(g, "the last 3 weeks")).toBe("3 days with time in the last 3 weeks. The longest was Monday, December 28, at 8h.");
  });
  it("a year has 53 weeks with no day missing or twice, across both clock changes", () => {
    const g = heatGrid(new Map(), 53, TODAY);
    expect(new Set(g.cells.map((c) => c.day)).size).toBe(g.cells.length);
    expect(g.cells[0]?.day).toBe("2025-12-29");
    expect(g.months.map((m) => m.label)).toEqual(["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]);
    expect(heatSentence(g, "the last year")).toBe("Nothing recorded in the last year.");
  });
});

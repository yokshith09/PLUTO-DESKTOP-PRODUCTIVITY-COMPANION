import { describe, expect, it } from "vitest";
import { appsIn, byApp, byCategory } from "./parts";

const parts = [
  { app: "Chrome", category: "Coding", seconds: 300 }, { app: "Chrome", category: "Research", seconds: 500 },
  { app: "VS Code", category: "Coding", seconds: 700 }, { app: "Odd", category: "", seconds: 10 },
];
const apps = [
  { app: "Chrome", category: "Research", is_browser: true, total_seconds: 800, sessions: 2 },
  { app: "VS Code", category: "Coding", is_browser: false, total_seconds: 700, sessions: 1 },
];

describe("time by app and category", () => {
  it("adds up both ways to the same total", () => {
    expect(byCategory(parts)).toEqual([["Coding", 1000], ["Research", 500], ["Other", 10]]);
    expect(byApp(parts).map((a) => [a.app, a.seconds])).toEqual([["Chrome", 800], ["VS Code", 700], ["Odd", 10]]);
    expect(byApp(parts)[0]?.categories).toEqual([["Research", 500], ["Coding", 300]]);
  });
  it("a category filter shows only that category's part of a browser, so the list adds up to the category", () => {
    expect(appsIn({ apps, parts }, "Coding").map((a) => [a.app, a.total_seconds])).toEqual([["VS Code", 700], ["Chrome", 300]]);
    expect(appsIn({ apps, parts }, null)).toBe(apps);
    expect(appsIn(undefined, "Coding")).toEqual([]);
  });
});

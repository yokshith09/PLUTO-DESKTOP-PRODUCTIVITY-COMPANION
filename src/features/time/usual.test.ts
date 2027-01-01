import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UsageDay, UsagePart } from "@/ipc";
import { changeText, compareWeek, notEnough, sameClock, sameWeekdays, usualDay, weekSentence } from "./usual";

const H = 3600;
const parts = (coding: number, notes = 0): UsagePart[] => [{ app: "VS Code", category: "Coding", seconds: coding * H }, ...(notes ? [{ app: "Notion", category: "Notes", seconds: notes * H }] : [])];
const map = (days: Record<string, UsagePart[]>) => new Map<string, UsageDay>(Object.entries(days).map(([date, p]) => [date, { date, parts: p, total_seconds: p.reduce((n, x) => n + x.seconds, 0), switches: 0, longest: null }]));
/** Thursday 31 December 2026, 3 pm. */
const NOW = new Date(2026, 11, 31, 15);

describe("usualDay", () => {
  const days = map({ "2026-12-24": parts(6), "2026-12-17": parts(4), "2026-12-03": parts(5), "2026-12-30": parts(9) });
  it("averages the same weekday, leaving out weeks with nothing recorded", () => {
    expect(sameWeekdays(NOW)).toEqual(["2026-12-24", "2026-12-17", "2026-12-10", "2026-12-03"]);
    expect(usualDay(days, NOW, null)).toEqual({ seconds: 5 * H, days: 3 });
  });
  it("compares an unfinished day with the same time of day", () => {
    const until = new Map([["2026-12-24", parts(3)], ["2026-12-17", []], ["2026-12-10", []], ["2026-12-03", parts(3)]]);
    // The 17th had time, only later in the day: a real zero. The 10th had nothing at all: left out.
    expect(usualDay(days, NOW, until)).toEqual({ seconds: 2 * H, days: 3 });
  });
  it("has no usual with fewer than two such days", () => {
    expect(usualDay(map({ "2026-12-24": parts(6), "2026-12-30": parts(6) }), NOW, null)).toBeNull();
    expect(usualDay(new Map(), NOW, null)).toBeNull();
  });
});

describe("sameClock", () => {
  const tz = process.env.TZ;
  beforeAll(() => { process.env.TZ = "America/New_York"; });
  afterAll(() => { if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz; });
  it("keeps the clock time over a change of the clocks", () => {
    const at = new Date(sameClock("2026-10-29", new Date(2026, 10, 5, 15, 20))); // the clocks went back on 1 November
    expect([at.getDate(), at.getHours(), at.getMinutes()]).toEqual([29, 15, 20]);
  });
});

describe("compareWeek", () => {
  // Weeks from Monday 14 and 21 December, this one from the 28th.
  const days = map({
    "2026-12-14": parts(4), "2026-12-17": parts(9), "2026-12-19": parts(8),
    "2026-12-21": parts(6, 2), "2026-12-24": parts(9),
    "2026-12-28": parts(7), "2026-12-31": parts(1, 1),
  });
  const until = new Map([["2026-12-24", parts(2)], ["2026-12-17", parts(2)], ["2026-12-10", []], ["2026-12-03", []]]);
  it("sets this week so far against the same part of earlier weeks, by category", () => {
    const w = compareWeek(days, NOW, until);
    expect(w?.weeks).toBe(2);
    // Usual: Monday (4 + 6) and Thursday until 3 pm (2 + 2), halved; Saturday the 19th is later in the week.
    expect(w?.rows).toEqual([{ category: "Coding", seconds: 8 * H, usual: 7 * H }, { category: "Notes", seconds: 1 * H, usual: 1 * H }]);
    expect(w && weekSentence(w)).toBe("9h so far this week, 1h more than usual at this point. The biggest change is Coding, 1h more.");
  });
  it("needs two whole weeks: one that began before recording did does not count", () => {
    const late = new Map([...days].filter(([d]) => d >= "2026-12-15"));
    expect(compareWeek(late, NOW, until)).toBeNull();
    expect(compareWeek(new Map(), NOW, until)).toBeNull();
  });
});

describe("words for the change", () => {
  it("gives the size in time, and a percentage only of a usual worth measuring against", () => {
    expect(changeText(3 * H, 2 * H)).toBe("1h more (+50%)");
    expect(changeText(H, 2 * H)).toBe("1h less (−50%)");
    expect(changeText(2 * H + 100, 2 * H)).toBe("about the same");
    expect(changeText(H, 0)).toBe("new this week");
    expect(changeText(H, 300)).toBe("55m more");
  });
  it("says how much there is and when the usual starts", () => {
    expect(notEnough(map({ "2026-12-29": parts(1), "2026-12-30": parts(1), "2026-12-31": parts(1) }), NOW)).toBe("Pluto has 3 days so far. What is usual for you needs two full weeks, so this starts on Monday, January 18.");
    expect(notEnough(new Map(), NOW)).toContain("Pluto has nothing recorded yet.");
    expect(notEnough(map({ "2026-06-01": parts(1) }), NOW)).toContain("too little in the last four weeks");
  });
});

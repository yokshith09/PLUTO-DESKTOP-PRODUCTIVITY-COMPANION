import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UsageSpan } from "@/ipc";
import { rowsOf } from "./DayTimeline";
import { awaySeconds, clockAxis, dayAxis, marks, onClock } from "./timeline";

const MIN = 60_000;
const T = new Date(2026, 11, 30, 9).getTime();
const span = (app: string, from: number, to: number, category = "Coding", site: string | null = null): UsageSpan => ({ app, site, category, started_at: T + from * MIN, ended_at: T + to * MIN });

describe("timeline marks", () => {
  it("joins one app, keeps categories apart and shows breaks of ten minutes or more", () => {
    const m = marks([
      span("VS Code", 0, 20), span("VS Code", 20.5, 40), span("Chrome", 40, 50, "Research", "a.com"), span("Chrome", 50, 60, "Coding", "b.com"),
      span("VS Code", 75, 100), span("VS Code", 109, 120),
    ], MIN);
    expect(m.map((x) => (x.kind === "away" ? "away" : `${x.app} ${x.category} ${Math.round(x.seconds / 6) / 10}`))).toEqual([
      "VS Code Coding 39.5", "Chrome Research 10", "Chrome Coding 10", "away", "VS Code Coding 25", "VS Code Coding 11",
    ]);
    expect(awaySeconds(m)).toEqual({ seconds: 900, breaks: 1 });
  });

  it("gathers pieces too short to draw into one block that still lists them all", () => {
    const m = marks([span("VS Code", 0, 30), span("Slack", 30, 30.4, "Communication"), span("Notion", 30.4, 30.6, "Notes"), span("Slack", 30.6, 31, "Communication"), span("VS Code", 31, 60)], MIN);
    expect(m).toHaveLength(3);
    const mixed = m[1];
    expect(mixed?.kind === "time" && [mixed.app, mixed.category, mixed.items.map((i) => [i.name, Math.round(i.seconds)])]).toEqual([null, "Communication", [["Slack", 48], ["Notion", 12]]]);
    const drawn = m.reduce((n, x) => n + (x.kind === "time" ? x.seconds : 0), 0);
    expect(Math.round(drawn)).toBe(3600); // nothing lost, nothing twice
  });

  it("draws a very busy day with a bounded number of marks", () => {
    const busy = Array.from({ length: 5000 }, (_, i) => span(`App ${i % 7}`, i * 0.1, i * 0.1 + 0.1));
    const min = (500 * MIN) / 400;
    expect(marks(busy, min).length).toBeLessThan(801);
  });

  it("puts an overnight stretch on both days", () => {
    const night: UsageSpan = { app: "VS Code", site: null, category: "Coding", started_at: new Date(2026, 11, 29, 23, 30).getTime(), ended_at: new Date(2026, 11, 30, 0, 45).getTime() };
    const rows = rowsOf([night], ["2026-12-29", "2026-12-30"], () => MIN);
    expect(rows.map((r) => r.marks.map((m) => (m.end - m.start) / MIN))).toEqual([[30], [45]]);
    const [late] = rows[0]?.marks ?? [];
    expect(late && onClock(late, { from: 0, to: 1440 })).toEqual({ left: (1410 / 1440) * 100, width: (30 / 1440) * 100 });
  });
});

describe("timeline axes when the clocks change", () => {
  const tz = process.env.TZ;
  beforeAll(() => { process.env.TZ = "America/New_York"; });
  afterAll(() => { if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz; });

  it("one day keeps real lengths: midnight to 6 am is seven hours when they go back, five when they go forward", () => {
    const length = (m: number, d: number) => { const a = dayAxis(new Date(2026, m, d, 0, 10).getTime(), new Date(2026, m, d, 5, 40).getTime()); return (a.end - a.start) / 3_600_000; };
    expect(length(10, 1)).toBe(7);
    expect(length(2, 8)).toBe(5);
    const { ticks } = dayAxis(new Date(2026, 2, 8, 0, 10).getTime(), new Date(2026, 2, 8, 5, 40).getTime());
    expect(ticks.map((t) => new Date(t).getHours())).toEqual([0, 1, 3, 4, 5, 6]);
  });

  it("several days line up by the clock, and a stretch in the repeated hour never gets a negative width", () => {
    const nine = (m: number, d: number) => ({ start: new Date(2026, m, d, 9).getTime(), end: new Date(2026, m, d, 10).getTime() });
    const axis = clockAxis([nine(9, 31), nine(10, 1), nine(10, 2)]);
    expect(new Set([nine(9, 31), nine(10, 1), nine(10, 2)].map((m) => onClock(m, axis).left)).size).toBe(1);
    const start = new Date(2026, 10, 1, 1, 50).getTime();
    expect(onClock({ start, end: start + 20 * MIN }, { from: 0, to: 1440 }).width).toBeGreaterThan(0);
  });
});

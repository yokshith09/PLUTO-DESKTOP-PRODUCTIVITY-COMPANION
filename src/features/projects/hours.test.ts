import { describe, expect, it } from "vitest";
import type { FocusSpan } from "@/ipc";
import { alsoSeen, hoursCsv, hoursRange, hoursSentence, mondayOf, projectHours } from "./hours";

const MIN = 60_000;
/** Thursday 31 December 2026, 3 pm. */
const NOW = new Date(2026, 11, 31, 15, 0);
const at = (day: number, h: number, m = 0) => new Date(2026, 11, day, h, m).getTime();
const span = (id: string, start: number, minutes: number, task: string | null = "Essay", project: string | null = "Thesis"): FocusSpan => ({
  id, task_id: task, title: task ?? "", project, started_at: start, ended_at: start + minutes * MIN, worked_ms: minutes * MIN, running: false,
});

const spans = [
  span("a", at(29, 9), 50),
  span("b", at(30, 10), 25, "Slides"),
  span("c", at(30, 14), 25, "Essay", "Other project"),
  span("d", at(30, 16), 25, null, null),
  span("e", at(20, 9), 90), // Sunday of the week before last
  span("f", at(28, 23, 45), 30), // Monday night into Tuesday
];

describe("projectHours", () => {
  it("counts only this project's sessions, this week from Monday, by day and by task", () => {
    const h = projectHours(spans, "Thesis", 14, NOW);
    expect(h.weekSeconds / 60).toBe(50 + 25 + 30);
    expect(h.weekSessions).toBe(3);
    expect(h.totalSeconds / 60).toBe(50 + 25 + 30 + 90);
    expect(h.days).toHaveLength(14);
    expect(h.days.at(-1)).toEqual({ day: "2026-12-31", seconds: 0 });
    const by = Object.fromEntries(h.days.map((d) => [d.day, d.seconds / 60]));
    expect([by["2026-12-20"], by["2026-12-28"], by["2026-12-29"], by["2026-12-30"]]).toEqual([90, 15, 65, 25]);
    expect(h.tasks.map((t) => [t.title, t.seconds / 60, t.sessions])).toEqual([["Essay", 170, 3], ["Slides", 25, 1]]);
    // The days always add up to the total: nothing is lost or counted twice.
    expect(h.days.reduce((n, d) => n + d.seconds, 0)).toBe(h.totalSeconds);
  });

  it("asks the core for the shown days up to the end of today; weeks start on Monday", () => {
    const { from, to } = hoursRange(14, NOW);
    expect(new Date(from)).toEqual(new Date(2026, 11, 18));
    expect(new Date(to)).toEqual(new Date(2027, 0, 1));
    expect(mondayOf(new Date(2027, 0, 3, 23))).toEqual(new Date(2026, 11, 28)); // a Sunday
    expect(mondayOf(new Date(2026, 11, 28))).toEqual(new Date(2026, 11, 28));
  });

  it("says it in a sentence, also when this week is still empty", () => {
    expect(hoursSentence(projectHours(spans, "Thesis", 14, NOW), "Thesis")).toBe("1h 45m on Thesis this week, in 3 focus sessions. Over the last 14 days the most time went to “Essay” (2h 50m).");
    expect(hoursSentence(projectHours([spans[4] as FocusSpan], "Thesis", 14, NOW), "Thesis")).toBe("Nothing on Thesis yet this week, 1h 30m in the last 14 days.");
  });

  it("copies one row per session and day, safe to open in a spreadsheet", () => {
    const h = projectHours([span("a", at(29, 9), 50), span("x", at(30, 9), 10, '=SUM(A1), "now"')], "Thesis", 14, NOW);
    expect(hoursCsv(h, "Thesis")).toBe(
      "Project,Date,Start,End,Minutes,Task\n" +
      "Thesis,2026-12-29,09:00,09:50,50,Essay\n" +
      'Thesis,2026-12-30,09:00,09:10,10,"\'=SUM(A1), ""now"""\n',
    );
  });
});

describe("alsoSeen", () => {
  const events = [
    { repo: "E:\\Projects\\Thesis", kind: "git_commit", atMs: at(30, 9) },
    { repo: "e:/projects/thesis", kind: "git_push", atMs: at(30, 9) },
    { repo: "E:\\Projects\\Thesis", kind: "git_commit", atMs: at(1, 9) },
    { repo: "E:\\Projects\\Other", kind: "git_commit", atMs: at(30, 9) },
  ];
  const chats = [{ folder: "thesis", kind: "done", atMs: at(30, 9) }, { folder: "thesis", kind: "needs", atMs: at(30, 9) }];
  it("gives counts for the linked folder and period, and nothing without a folder", () => {
    expect(alsoSeen("E:\\Projects\\Thesis\\", at(18, 0), events, chats)).toEqual({ commits: 1, pushes: 1, chats: 1 });
    expect(alsoSeen(null, 0, events, chats)).toEqual({ commits: 0, pushes: 0, chats: 0 });
  });
});

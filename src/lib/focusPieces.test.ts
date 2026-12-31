import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FocusSpan } from "@/ipc";
import { focusPieces, msByDay } from "./focusPieces";

const MIN = 60_000;
const span = (id: string, start: number, minutes: number, more: Partial<FocusSpan> = {}): FocusSpan => ({
  id, task_id: "t1", title: "Essay", project: "Thesis", started_at: start, ended_at: start + minutes * MIN, worked_ms: minutes * MIN, running: false, ...more,
});
const minutes = (m: Map<string, number>) => Object.fromEntries([...m].map(([d, ms]) => [d, Math.round(ms / MIN)]));

describe("focusPieces", () => {
  const tz = process.env.TZ;
  beforeAll(() => { process.env.TZ = "America/New_York"; });
  afterAll(() => { if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz; });

  it("puts a session over midnight on both days", () => {
    const start = new Date(2026, 11, 30, 23, 40).getTime();
    expect(minutes(msByDay(focusPieces([span("a", start, 50)])))).toEqual({ "2026-12-30": 20, "2026-12-31": 30 });
  });

  it("never counts the same minute twice when sessions overlap", () => {
    const nine = new Date(2026, 11, 30, 9).getTime();
    const pieces = focusPieces([span("b", nine + 30 * MIN, 60), span("a", nine, 60), span("c", nine + 40 * MIN, 10)]);
    expect(pieces.map((p) => p.id)).toEqual(["a", "b"]);
    expect(minutes(msByDay(pieces))).toEqual({ "2026-12-30": 90 }); // 9:00 to 10:30, not 130 minutes
  });

  it("leaves pauses out, spread evenly when the session runs over midnight", () => {
    const start = new Date(2026, 11, 30, 23, 0).getTime();
    const paused = span("a", start, 120, { worked_ms: 60 * MIN });
    expect(minutes(msByDay(focusPieces([paused])))).toEqual({ "2026-12-30": 30, "2026-12-31": 30 });
  });

  it("keeps its days right when the clocks change", () => {
    // 1 November 2026: 2 am happens twice, the day has 25 hours. 11 pm to 1 am is two hours on two days.
    const night = new Date(2026, 9, 31, 23, 0).getTime();
    expect(minutes(msByDay(focusPieces([span("a", night, 180)])))).toEqual({ "2026-10-31": 60, "2026-11-01": 120 });
    const lateSunday = new Date(2026, 10, 1, 23, 30).getTime();
    expect(minutes(msByDay(focusPieces([span("b", lateSunday, 60)])))).toEqual({ "2026-11-01": 30, "2026-11-02": 30 });
    // 8 March 2026: 23 hours. Half past eleven at night is still that Sunday.
    const spring = new Date(2026, 2, 8, 23, 30).getTime();
    expect(minutes(msByDay(focusPieces([span("c", spring, 60)])))).toEqual({ "2026-03-08": 30, "2026-03-09": 30 });
  });

  it("ignores sessions with no length", () => {
    expect(focusPieces([span("a", 1_000_000, 0)])).toEqual([]);
  });
});

import { describe, expect, it } from "vitest";
import { todaysEvents } from "./TodayEvents";

const ev = (id: string, start: number, end: number, all_day = false) => ({ id, title: id, start, end, all_day, location: null, join_url: null, calendar: "Work" });

describe("calendar on the Today tile", () => {
  it("keeps the rest of today, all-day first, and drops what has ended or is tomorrow", () => {
    const now = new Date(2026, 11, 3, 12, 0).getTime();
    const h = (n: number) => new Date(2026, 11, 3, n, 0).getTime();
    const list = todaysEvents([
      ev("later", h(15), h(16)), ev("past", h(9), h(10)), ev("now", h(11), h(13)),
      ev("tomorrow", h(24 + 9), h(24 + 10)), ev("holiday", h(0), h(24), true),
    ], now);
    expect(list.map((e) => e.id)).toEqual(["holiday", "now", "later"]);
  });
});

import { describe, expect, it } from "vitest";
import { spanDays } from "./WeekCalendar";

const today = new Date(2026, 11, 4); // Fri 4 Dec 2026

describe("spanDays", () => {
  it("shows 7 days from today, moved a week at a time", () => {
    expect(spanDays("week", 0, today).map((c) => c.day.getDate())).toEqual([4, 5, 6, 7, 8, 9, 10]);
    expect(spanDays("week", 1, today)[0]?.day.getDate()).toBe(11);
    expect(spanDays("week", -1, today)[0]?.day.getDate()).toBe(27);
  });
  it("lays a month out in whole weeks from Sunday", () => {
    const dec = spanDays("month", 0, today);
    expect(dec.length % 7).toBe(0);
    expect(dec[0]?.day.getDay()).toBe(0);
    expect(dec.filter((c) => c.inMonth)).toHaveLength(31);
    expect(dec.find((c) => c.inMonth)?.day.getDate()).toBe(1);
  });
  it("reaches any month, across years", () => {
    const feb = spanDays("month", 2, today).filter((c) => c.inMonth);
    expect(feb).toHaveLength(28);
    expect(feb[0]?.day.getFullYear()).toBe(2027);
    expect(spanDays("month", -12, today).filter((c) => c.inMonth)[0]?.day.getFullYear()).toBe(2025);
  });
});

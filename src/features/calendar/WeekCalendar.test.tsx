import { describe, expect, it } from "vitest";
import { daysBetween, spanDays } from "./WeekCalendar";

const today = new Date(2026, 11, 4); // Fri 4 Dec 2026

describe("spanDays", () => {
  it("shows 7 days from today, moved a week at a time", () => {
    expect(spanDays("week", 0, today).map((c) => c.day.getDate())).toEqual([4, 5, 6, 7, 8, 9, 10]);
    expect(spanDays("week", 7, today)[0]?.day.getDate()).toBe(11);
    expect(spanDays("week", -7, today)[0]?.day.getDate()).toBe(27);
    expect(spanDays("week", 3, today)[0]?.day.getDate()).toBe(7);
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

describe("daysBetween", () => {
  it("counts whole days, ignoring the time of day, across months", () => {
    expect(daysBetween(new Date(2026, 11, 4, 23, 0), new Date(2026, 11, 5, 1, 0))).toBe(1);
    expect(daysBetween(today, new Date(2027, 0, 1))).toBe(28);
    expect(daysBetween(today, new Date(2026, 10, 29))).toBe(-5);
  });
});

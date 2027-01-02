import { describe, expect, it } from "vitest";
import {
  REASON_CHOICES, dayStat, encouragement, habitDayLabel, habitDays, habitRates, lettersLine, longestRun,
  monthDays, monthTitle, nameOf, rangeTotals, reasonTip, reasonTotals, roomLine, roomToGrow,
  shiftDay, shiftMonth, shortDayLabel, skippedOn, weekLine, weekVsWeek, yearWeeks,
} from "./progress";
import { addItem, emptyRoutine, parseRoutine, rollOver, setReason, toggle, toggleOn } from "./routine";

/** Ten days of three routines: Stretch every day, Read on even days, Water only on the first two. */
function story() {
  let s = emptyRoutine("2026-11-01");
  s = addItem(addItem(addItem(s, "Stretch", "s"), "Read 20 pages", "r"), "Water", "w");
  for (let d = 1; d <= 10; d++) {
    const day = `2026-11-${String(d).padStart(2, "0")}`;
    if (s.day !== day) s = rollOver(s, day);
    s = toggle(s, "s");
    if (d % 2 === 0) s = toggle(s, "r");
    if (d <= 2) s = toggle(s, "w");
  }
  return s; // today is 2026-11-10
}
const TODAY = "2026-11-10";

describe("routine progress (FR-114, U-8)", () => {
  it("keeps each day's plan and what was done, a year back, and today from the live list", () => {
    const s = story();
    expect(dayStat(s, "2026-11-03", TODAY)).toEqual({ day: "2026-11-03", planned: ["s", "r", "w"], done: ["s"] });
    expect(dayStat(s, TODAY, TODAY).done).toEqual(["s", "r"]);
    expect(dayStat(s, "2026-11-20", TODAY).planned).toBeNull();
    expect(dayStat(s, "2026-10-01", TODAY).planned).toBeNull();
  });

  it("a day that was before the tracker shows what was done and no plan, and removed routines keep their name", () => {
    let s = story();
    s = { ...s, history: { ...s.history, "2026-09-01": ["s"] } };
    expect(dayStat(s, "2026-09-01", TODAY)).toEqual({ day: "2026-09-01", planned: null, done: ["s"] });
    const gone = { ...s, items: s.items.filter((i) => i.id !== "w") };
    expect(nameOf(gone, "w")).toBe("Water");
    expect(nameOf(gone, "nope")).toBe("A routine");
  });

  it("adds up the week against the week before, counting only recorded days", () => {
    const s = story();
    const w = weekVsWeek(s, TODAY);
    expect(w.thisWeek).toEqual({ done: 7 + 4, planned: 21, days: 7 });
    expect(w.lastWeek.days).toBe(3);
    expect(rangeTotals(s, TODAY, TODAY, 1)).toEqual({ done: 2, planned: 3, days: 1 });
  });

  it("rates each routine over 30 days and finds the one with the most room to grow", () => {
    const s = story();
    const rates = habitRates(s, TODAY);
    expect(rates.map((r) => [r.title, r.done, r.planned])).toEqual([["Stretch", 10, 10], ["Read 20 pages", 5, 10], ["Water", 2, 9]]);
    expect(rates[0]?.last7).toBe(7);
    // Today is still open: Water, not ticked yet today, is not counted against it.
    expect(rates.find((r) => r.id === "w")?.planned).toBe(9);
    const room = roomToGrow(rates);
    expect(room?.title).toBe("Water");
    expect(roomLine(room as NonNullable<typeof room>)).toBe("Water is your next win: 2 of 9 days so far. One tick today moves it up.");
    // Too few days to tell, or all strong: nothing is singled out.
    expect(roomToGrow(habitRates(emptyRoutine(TODAY), TODAY))).toBeNull();
    expect(roomToGrow([{ id: "a", title: "A", done: 9, planned: 10, rate: 0.9, last7: 7 }])).toBeNull();
  });

  it("every line of words lifts you: no fault, no failure", () => {
    const s = story();
    const lines = [
      encouragement(s, TODAY), encouragement(emptyRoutine(TODAY), TODAY), encouragement(toggle(s, "w"), TODAY),
      weekLine(weekVsWeek(s, TODAY)), weekLine({ thisWeek: { done: 0, planned: 0, days: 0 }, lastWeek: { done: 5, planned: 9, days: 3 } }),
      weekLine({ thisWeek: { done: 2, planned: 7, days: 2 }, lastWeek: { done: 9, planned: 14, days: 7 } }),
      weekLine({ thisWeek: { done: 0, planned: 7, days: 2 }, lastWeek: { done: 9, planned: 14, days: 7 } }),
    ];
    for (const l of lines) expect(l).not.toMatch(/miss|fail|behind|lazy|worse|streak|lost|only|but |bad|should/i);
    expect(lines[2]).toBe("All 3 done today. What a day.");
    expect(encouragement(s, TODAY)).toBe("2 of 3 done today. Every tick counts.");
    expect(weekLine({ thisWeek: { done: 12, planned: 21, days: 7 }, lastWeek: { done: 9, planned: 21, days: 7 } })).toBe("3 more done than last week. That is real progress.");
  });

  it("with nothing ticked yet today it names what is going well", () => {
    let s = rollOver(story(), "2026-11-11");
    // Ahead of last week, or (when it is not) the strongest routine: either way it is good news.
    expect(encouragement(s, "2026-11-11")).toMatch(/ahead of last week by \d+\. Keep going\.|real consistency/);
    const keep = (r: Record<string, string[]>) => Object.fromEntries(Object.entries(r).filter(([d]) => d >= "2026-11-05"));
    const flat = { ...s, history: keep(s.history), planned: keep(s.planned) };
    expect(encouragement(flat, "2026-11-11")).toBe("Stretch: 6 of the last 6 days. That is real consistency.");
    s = emptyRoutine("2026-11-11");
    expect(encouragement(addItem(s, "Walk", "k"), "2026-11-11")).toBe("A fresh day. Pick one routine and tick it; that is a good start.");
  });
});

describe("why a routine was skipped (owner 2026-11-09)", () => {
  it("only past, planned, unticked routines count as skipped; today is still open", () => {
    const s = story();
    expect(skippedOn(s, "2026-11-03", TODAY)).toEqual(["r", "w"]);
    expect(skippedOn(s, "2026-11-01", TODAY)).toEqual(["r"]);
    expect(skippedOn(s, "2026-11-02", TODAY)).toEqual([]);
    expect(skippedOn(s, TODAY, TODAY)).toEqual([]);
    expect(skippedOn(s, "2026-11-20", TODAY)).toEqual([]);
  });

  it("a reason is saved per day and routine, trimmed and capped, and can be cleared", () => {
    let s = story();
    s = setReason(s, "2026-11-03", "w", "  Too tired  ");
    expect(s.reasons["2026-11-03"]).toEqual({ w: "Too tired" });
    expect(setReason(s, "2026-11-03", "w", "x".repeat(200)).reasons["2026-11-03"]?.w).toHaveLength(60);
    expect(setReason(s, "2026-11-03", "w", "   ").reasons).toEqual({});
    expect(setReason(s, "2026-11-03", "w", null).reasons).toEqual({});
  });

  it("reasons survive a reload and a new day, and junk is dropped", () => {
    const s = setReason(story(), "2026-11-03", "w", "Busy day");
    const again = parseRoutine(JSON.parse(JSON.stringify(s)), TODAY);
    expect(again.reasons).toEqual({ "2026-11-03": { w: "Busy day" } });
    expect(parseRoutine({ ...s, reasons: { "not a day": { a: "x" }, "2026-11-02": { a: 5, b: "ok" }, "2026-11-04": "junk" } }, TODAY).reasons).toEqual({ "2026-11-02": { b: "ok" } });
    expect(rollOver(s, "2026-11-11").reasons).toEqual({ "2026-11-03": { w: "Busy day" } });
  });

  it("counts the reasons you gave, most often first, same words in any case together", () => {
    let s = story();
    s = setReason(s, "2026-11-03", "w", "Too tired");
    s = setReason(s, "2026-11-05", "w", "too tired");
    s = setReason(s, "2026-11-07", "w", "Busy day");
    // A reason on a day the routine was actually done is ignored: it was not skipped.
    s = setReason(s, "2026-11-04", "r", "Forgot");
    expect(reasonTotals(s, TODAY)).toEqual([{ reason: "too tired", count: 2 }, { reason: "Busy day", count: 1 }]);
    expect(reasonTotals(setReason(s, "2026-11-03", "w", null), TODAY)).toEqual([{ reason: "Busy day", count: 1 }, { reason: "too tired", count: 1 }]);
  });

  it("the suggestions are kind and only for what you noted; nothing noted gives an invitation, not a fault", () => {
    const words = [reasonTip(undefined), reasonTip({ reason: "something unusual" }), ...REASON_CHOICES.map((r) => reasonTip({ reason: r }))];
    for (const w of words) expect(w).not.toMatch(/miss|fail|behind|lazy|worse|streak|lost|only|but |bad|should/i);
    expect(reasonTip({ reason: "TOO TIRED" })).toMatch(/Tired days happen/);
  });
});

describe("Letters look", () => {
  it("the week sentence stays kind with nothing recorded", () => {
    const days = ["2026-11-09", "2026-11-10", "2026-11-11", "2026-11-12", "2026-11-13", "2026-11-14", "2026-11-15"];
    expect(lettersLine(emptyRoutine("2026-11-10"), days, "2026-11-10")).toBe("A fresh start. Tick a routine today and it shows here.");
    expect(lettersLine(emptyRoutine("2026-11-20"), days, "2026-11-20")).toBe("Nothing was recorded in those days.");
  });
});

describe("habit tracker helpers (R-2)", () => {
  it("formats short dates and month titles from fixed English names", () => {
    expect(shortDayLabel("2026-12-29")).toBe("Tue 29 Dec");
    expect(shortDayLabel("2026-11-09")).toBe("Mon 9 Nov");
    expect(monthTitle("2026-11")).toBe("November 2026");
    expect(shiftDay("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
  });

  it("builds exact accessible labels for past, today and future days", () => {
    expect(habitDayLabel("Water", "2026-12-29", "2026-12-31", true, undefined, true)).toBe("Water, Tue 29 Dec: done. Press to undo.");
    expect(habitDayLabel("Water", "2026-12-29", "2026-12-31", false, undefined, true)).toBe("Water, Tue 29 Dec: not done. Press to tick.");
    expect(habitDayLabel("Water", "2026-12-29", "2026-12-31", false, "Busy day", true)).toBe("Water, Tue 29 Dec: not done, Busy day. Press to tick.");
    expect(habitDayLabel("Water", "2026-12-31", "2026-12-31", false, undefined, false)).toBe("Water, Thu 31 Dec: still open today");
    expect(habitDayLabel("Water", "2027-01-01", "2026-12-31", false, undefined, false)).toBe("Water, Fri 1 Jan: still to come");
  });

  it("lists every day in a month, including leap Februaries", () => {
    const nov = monthDays("2026-11");
    expect(nov).toHaveLength(30);
    expect(nov[0]).toBe("2026-11-01");
    expect(nov.at(-1)).toBe("2026-11-30");
    expect(monthDays("2024-02")).toHaveLength(29);
    expect(monthDays("2026-02")).toHaveLength(28);
  });

  it("lays out the last 365 days ending on today in Monday-first week columns with no future days", () => {
    const g = yearWeeks("2027-01-03"); // Sunday
    expect(g.days).toHaveLength(366);
    expect(new Set(g.days).size).toBe(366);
    // Days before 2026-01-03 (Saturday) in the first week are left out.
    expect(g.cells[0]).toEqual({ day: "2026-01-03", week: 0, row: 5 });
    expect(g.cells.at(-1)?.day).toBe("2027-01-03");
    expect(g.months.map((m) => m.label)).toEqual(["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]);

    // Drops the first month label when it would touch the second.
    const nov = yearWeeks("2026-11-12");
    expect(nov.days).toHaveLength(366);
    expect(nov.cells[0]).toEqual({ day: "2025-11-12", week: 0, row: 2 });
    expect(nov.cells.at(-1)?.day).toBe("2026-11-12");
    expect(nov.months.map((m) => m.label)).toEqual(["Dec", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov"]);
  });

  it("computes longest run and matches history plus today for month and year totals", () => {
    let s = story(); // s done Nov 1..10, r done even days, w done Nov 1..2
    s = toggleOn(s, "2026-10-30", "w");
    s = toggleOn(s, "2026-10-31", "w");
    const nov = monthDays("2026-11");
    const rolling = yearWeeks(TODAY);
    expect(habitDays(s, "s", nov, TODAY).done).toBe(10);
    expect(habitDays(s, "r", nov, TODAY).done).toBe(5);
    expect(habitDays(s, "w", nov, TODAY).done).toBe(2);
    expect(habitDays(s, "w", rolling.days, TODAY).done).toBe(4);
    expect(longestRun(s, "s", rolling.days, TODAY)).toBe(10);
    expect(longestRun(s, "r", rolling.days, TODAY)).toBe(1);
    expect(longestRun(s, "w", rolling.days, TODAY)).toBe(4);
    // Future days never add to longest run.
    const withFuture = { ...s, history: { ...s.history, "2026-11-11": ["s"] } };
    expect(longestRun(withFuture, "s", rolling.days, TODAY)).toBe(10);
  });

  it("counts all history plus today across New Year in the rolling year", () => {
    const newYearToday = "2027-01-03";
    let s = emptyRoutine(newYearToday);
    s = addItem(s, "Read", "r");
    s = toggleOn(s, "2026-01-03", "r"); // the oldest day Pluto keeps
    s = toggleOn(s, "2026-12-29", "r");
    s = toggleOn(s, "2026-12-31", "r");
    s = toggleOn(s, "2027-01-01", "r");
    s = toggleOn(s, "2027-01-02", "r");
    s = toggleOn(s, newYearToday, "r");
    const rolling = yearWeeks(newYearToday);
    const expected = Object.values(s.history).filter((ids) => ids.includes("r")).length + (s.done.includes("r") ? 1 : 0);
    expect(habitDays(s, "r", rolling.days, newYearToday).done).toBe(expected);
    expect(expected).toBe(6);
    expect(longestRun(s, "r", rolling.days, newYearToday)).toBe(4);
  });
});

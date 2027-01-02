import { describe, expect, it } from "vitest";
import {
  HISTORY_DAYS, MAX_ITEMS, addItem, emptyRoutine, moveItem, msUntil, parseRoutine, pending, pendingMessage, removeItem, renameItem, rollOver, shouldRemind, toggle, toggleOn, weekCount,
} from "./routine";

const DAY = "2026-10-23";
const base = () => {
  let s = emptyRoutine(DAY);
  s = addItem(s, "Drink water", "w");
  s = addItem(s, "Revise 30 min", "r");
  s = addItem(s, "Gym", "g");
  return s;
};

describe("daily routine model (FR-85)", () => {
  it("adds, renames, ticks and removes items", () => {
    let s = base();
    expect(s.items.map((i) => i.title)).toEqual(["Drink water", "Revise 30 min", "Gym"]);
    s = renameItem(s, "g", "  Gym 45 min ");
    expect(s.items[2]?.title).toBe("Gym 45 min");
    s = toggle(s, "w");
    expect(pending(s).map((i) => i.id)).toEqual(["r", "g"]);
    s = toggle(s, "w");
    expect(pending(s)).toHaveLength(3);
    s = toggle(removeItem(toggle(s, "r"), "r"), "g");
    expect(s.done).toEqual(["g"]);
  });

  it("ignores empty titles and caps the list", () => {
    let s = addItem(emptyRoutine(DAY), "   ", "x");
    expect(s.items).toHaveLength(0);
    for (let i = 0; i < MAX_ITEMS + 5; i++) s = addItem(s, `item ${i}`, `id${i}`);
    expect(s.items).toHaveLength(MAX_ITEMS);
  });

  it("starts fresh on a new day and keeps yesterday in history", () => {
    const s = rollOver(toggle(base(), "w"), "2026-10-24");
    expect(s.day).toBe("2026-10-24");
    expect(s.done).toEqual([]);
    expect(s.history[DAY]).toEqual(["w"]);
    expect(rollOver(s, "2026-10-24")).toBe(s);
  });

  it("counts days done in the last week, and a missed day never wipes it (FR-90)", () => {
    let s = toggle(base(), "w"); // 23rd done
    s = toggle(rollOver(s, "2026-10-24"), "w"); // 24th done
    s = rollOver(s, "2026-10-25"); // 25th missed
    s = rollOver(s, "2026-10-26"); // 26th
    expect(weekCount(s, "w", "2026-10-26")).toBe(2);
    expect(weekCount(toggle(s, "w"), "w", "2026-10-26")).toBe(3);
    expect(weekCount(s, "g", "2026-10-26")).toBe(0);
    // A week later the old days fall out of the window, gently.
    expect(weekCount(rollOver(s, "2026-11-05"), "w", "2026-11-05")).toBe(0);
  });

  it("says how many are pending in plain words", () => {
    expect(pendingMessage(base())).toBe("You have 3 daily routine tasks pending");
    expect(pendingMessage(toggle(toggle(base(), "w"), "r"))).toBe("You have 1 daily routine task pending");
    expect(pendingMessage(toggle(toggle(toggle(base(), "w"), "r"), "g"))).toBeNull();
  });

  it("reminds once a day, after the chosen time, only when something is pending", () => {
    const s = base();
    expect(shouldRemind(s, new Date(`${DAY}T17:59:00`), DAY)).toBe(false);
    expect(shouldRemind(s, new Date(`${DAY}T18:00:00`), DAY)).toBe(true);
    expect(shouldRemind({ ...s, remindedOn: DAY }, new Date(`${DAY}T19:00:00`), DAY)).toBe(false);
    expect(shouldRemind({ ...s, remind: { on: false, at: "18:00" } }, new Date(`${DAY}T19:00:00`), DAY)).toBe(false);
    const allDone = toggle(toggle(toggle(s, "w"), "r"), "g");
    expect(shouldRemind(allDone, new Date(`${DAY}T19:00:00`), DAY)).toBe(false);
    expect(msUntil("18:00", new Date(`${DAY}T17:00:00`))).toBe(3_600_000);
    expect(msUntil("18:00", new Date(`${DAY}T19:00:00`))).toBe(0);
  });

  it("reads broken stored data safely and rolls it to today", () => {
    expect(parseRoutine(null, DAY).items).toEqual([]);
    const s = parseRoutine({ items: [{ id: "a", title: "A" }, { nope: 1 }], day: "2026-10-22", done: ["a"], remind: { at: "bad" } }, DAY);
    expect(s.items).toHaveLength(1);
    expect(s.done).toEqual([]);
    expect(s.history["2026-10-22"]).toEqual(["a"]);
    expect(s.remind).toEqual({ on: true, at: "18:00" });
  });
});

describe("moving a routine", () => {
  it("moves one place up or down and stops at the ends", () => {
    let s = emptyRoutine("2026-11-19");
    for (const id of ["a", "b", "c"]) s = addItem(s, id, id);
    expect(moveItem(s, "b", -1).items.map((i) => i.id)).toEqual(["b", "a", "c"]);
    expect(moveItem(s, "b", 1).items.map((i) => i.id)).toEqual(["a", "c", "b"]);
    expect(moveItem(s, "a", -1)).toBe(s);
    expect(moveItem(s, "c", 1)).toBe(s);
    expect(moveItem(s, "zzz", 1)).toBe(s);
  });
});

describe("ticking a past day (R-2)", () => {
  it("matches toggle when day is today", () => {
    const s = base();
    const ticked = toggleOn(s, DAY, "w");
    expect(ticked.done).toEqual(["w"]);
    expect(toggleOn(ticked, DAY, "w").done).toEqual([]);
  });

  it("ticks and unticks yesterday, clears the reason on tick, and keeps planned on untick", () => {
    let s = rollOver(base(), "2026-10-24");
    s = { ...s, reasons: { [DAY]: { w: "Too tired", r: "Busy day" } } };
    const ticked = toggleOn(s, DAY, "w");
    expect(ticked.history[DAY]).toEqual(["w"]);
    expect(ticked.planned[DAY]).toEqual(["w", "r", "g"]);
    expect(ticked.reasons[DAY]).toEqual({ r: "Busy day" });
    const unticked = toggleOn(ticked, DAY, "w");
    expect(unticked.history[DAY]).toEqual([]);
    expect(unticked.planned[DAY]).toEqual(["w", "r", "g"]);
    expect(unticked.done).toEqual([]);
  });

  it("adds the id to planned when planned[day] exists and lacks it, keeping ratios at most 100%", () => {
    let s = rollOver(base(), "2026-10-24");
    // Pretend "g" was added later and is missing from planned[DAY].
    s = { ...s, planned: { [DAY]: ["w", "r"] } };
    const ticked = toggleOn(s, DAY, "g");
    expect(ticked.history[DAY]).toEqual(["g"]);
    expect(ticked.planned[DAY]).toEqual(["w", "r", "g"]);
    const unticked = toggleOn(ticked, DAY, "g");
    expect(unticked.planned[DAY]).toEqual(["w", "r", "g"]);
  });

  it("creates a history entry on an untracked past day without inventing planned", () => {
    const s = base();
    const past = "2026-10-10";
    const ticked = toggleOn(s, past, "w");
    expect(ticked.history[past]).toEqual(["w"]);
    expect(ticked.planned[past]).toBeUndefined();
    const unticked = toggleOn(ticked, past, "w");
    expect(unticked.history[past]).toEqual([]);
    expect(unticked.planned[past]).toBeUndefined();
  });

  it("allows ticking a day exactly HISTORY_DAYS ago, and ignores older, future, invalid or unknown habits", () => {
    const s = base();
    const atLimit = new Date(`${DAY}T12:00:00`);
    atLimit.setDate(atLimit.getDate() - HISTORY_DAYS);
    const limitDay = `${atLimit.getFullYear()}-${String(atLimit.getMonth() + 1).padStart(2, "0")}-${String(atLimit.getDate()).padStart(2, "0")}`;
    expect(toggleOn(s, limitDay, "w").history[limitDay]).toEqual(["w"]);

    const tooOld = new Date(`${DAY}T12:00:00`);
    tooOld.setDate(tooOld.getDate() - (HISTORY_DAYS + 1));
    const oldDay = `${tooOld.getFullYear()}-${String(tooOld.getMonth() + 1).padStart(2, "0")}-${String(tooOld.getDate()).padStart(2, "0")}`;
    expect(toggleOn(s, oldDay, "w")).toBe(s);
    expect(toggleOn(s, "2026-10-24", "w")).toBe(s);
    expect(toggleOn(s, DAY, "unknown")).toBe(s);
    expect(toggleOn(s, "2026-10-22", "unknown")).toBe(s);
    expect(toggleOn(s, "2026-10-22", "toString")).toBe(s);
    expect(toggleOn(s, "not-a-day", "w")).toBe(s);
  });

  it("allows ticking a removed habit that is still recorded in names", () => {
    let s = rollOver(base(), "2026-10-24");
    s = removeItem(s, "w");
    expect(s.names["w"]).toBe("Drink water");
    const ticked = toggleOn(s, DAY, "w");
    expect(ticked.history[DAY]).toEqual(["w"]);
  });

  it("handles Monday-after-Sunday rollOver then ticking yesterday", () => {
    let s = emptyRoutine("2026-11-08"); // Sunday
    s = addItem(s, "Water", "w");
    s = rollOver(s, "2026-11-09"); // Monday
    const ticked = toggleOn(s, "2026-11-08", "w");
    expect(ticked.day).toBe("2026-11-09");
    expect(ticked.done).toEqual([]);
    expect(ticked.history["2026-11-08"]).toEqual(["w"]);
    expect(ticked.planned["2026-11-08"]).toEqual(["w"]);
  });

  it("counts days across clock changes without shifting", () => {
    // March spring-forward and November fall-back dates in DST zones.
    const spring = rollOver(base(), "2026-03-09");
    const springBase = { ...spring, day: "2026-03-09" };
    expect(toggleOn(springBase, "2026-03-08", "w").history["2026-03-08"]).toEqual(["w"]);
    const fallBase = { ...spring, day: "2026-11-02" };
    expect(toggleOn(fallBase, "2026-11-01", "w").history["2026-11-01"]).toEqual(["w"]);
  });
});

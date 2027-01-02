import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RoutineProgress } from "./RoutineProgress";
import { HISTORY_DAYS, addItem, emptyRoutine, rollOver, setReason, toggle, type RoutineState } from "./routine";

afterEach(cleanup);
const TODAY = "2026-11-10";
function story() {
  let s = emptyRoutine("2026-11-01");
  s = addItem(addItem(s, "Stretch", "s"), "Water", "w");
  for (let d = 1; d <= 10; d++) {
    const day = `2026-11-${String(d).padStart(2, "0")}`;
    if (s.day !== day) s = rollOver(s, day);
    s = toggle(s, "s");
    if (d <= 3) s = toggle(s, "w");
  }
  return s;
}
const view = (state: RoutineState, onChange = vi.fn()) =>
  render(<RoutineProgress open onClose={vi.fn()} state={state} today={TODAY} onChange={onChange} />);
const water = () => screen.getByRole("group", { name: /^Water, week of/ });
const earlier = () => fireEvent.click(screen.getByRole("button", { name: "Earlier" }));

describe("Habit tracker (owner reference 2026-11-19)", () => {
  it("shows today as a ring and one sentence, each habit with its week Monday to Sunday, the week chart and a kind word", () => {
    view(story());
    expect(screen.getByRole("dialog")).toBeTruthy();
    // Today (Tue Nov 10): Stretch done, Water not yet.
    expect(screen.getByRole("img", { name: "Today: 1 of 2 habits done" })).toBeTruthy();
    expect(screen.getByText("1 of 2 habits done today")).toBeTruthy();
    const stretch = screen.getByRole("group", { name: /^Stretch, week of Monday, November 9/ });
    // Mon (past) is a button to undo; Tue (today) is an img; Wed to Sun still to come.
    expect(within(stretch).getByRole("button", { name: "Stretch, Mon 9 Nov: done. Press to undo." })).toBeTruthy();
    expect(within(stretch).getAllByRole("img", { name: /: done$/ })).toHaveLength(1);
    expect(within(stretch).getAllByRole("img", { name: /still to come/ })).toHaveLength(5);
    expect(screen.getByRole("region", { name: "This week" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "A kind word" })).toBeTruthy();
    // Nothing is red or struck through.
    expect(document.querySelector(".line-through, .text-destructive")).toBeNull();
  });

  it("days to come never count against you: the count is days done of the days so far", () => {
    view(story());
    const rows = screen.getAllByRole("listitem");
    const waterRow = rows.find((r) => within(r).queryByText("Water"));
    // Water: Monday not done, today still open: 0 of 1.
    expect(waterRow && within(waterRow).getByText("0 of 1")).toBeTruthy();
  });

  it("ticks today from the tracker and renames from Edit", () => {
    const onChange = vi.fn();
    const s = story();
    view(s, onChange);
    fireEvent.click(screen.getByRole("checkbox", { name: "Water today" }));
    expect((onChange.mock.calls[0]?.[0] as (x: RoutineState) => RoutineState)(s).done).toContain("w");
    fireEvent.click(screen.getByRole("button", { name: "Edit Water" }));
    const box = screen.getByLabelText("New name for Water");
    fireEvent.change(box, { target: { value: "2 litres of water" } });
    fireEvent.submit(box.closest("form") as HTMLFormElement);
    expect((onChange.mock.calls[1]?.[0] as (x: RoutineState) => RoutineState)(s).items.map((i) => i.title)).toContain("2 litres of water");
  });

  it("one press on a past dot ticks or unticks it immediately", () => {
    let s = story();
    const onChange = vi.fn((fn: (x: RoutineState) => RoutineState) => { s = fn(s); });
    const { rerender } = view(s, onChange);
    const undone = within(water()).getByRole("button", { name: "Water, Mon 9 Nov: not done. Press to tick." });
    fireEvent.click(undone);
    expect(s.history["2026-11-09"]).toContain("w");
    rerender(<RoutineProgress open onClose={vi.fn()} state={s} today={TODAY} onChange={onChange} />);

    const stretch = screen.getByRole("group", { name: /^Stretch, week of/ });
    const done = within(stretch).getByRole("button", { name: "Stretch, Mon 9 Nov: done. Press to undo." });
    fireEvent.click(done);
    expect(s.history["2026-11-09"]).not.toContain("s");
    rerender(<RoutineProgress open onClose={vi.fn()} state={s} today={TODAY} onChange={onChange} />);

    // After unticking, the optional "Add a note" button appears and opens the panel.
    fireEvent.click(screen.getByRole("button", { name: "Add a note" }));
    expect(screen.getByRole("group", { name: "What got in the way?" })).toBeTruthy();
  });

  it("a day not done still lets you add an optional note via right-click or Shift+F10, and saves it", () => {
    const onChange = vi.fn();
    const s = story();
    view(s, onChange);
    const missed = within(water()).getAllByRole("button");
    // Monday the 9th only: today is still open and later days are to come.
    expect(missed).toHaveLength(1);
    expect(missed[0]?.getAttribute("aria-label")).toBe("Water, Mon 9 Nov: not done. Press to tick.");
    const prevented = !fireEvent.contextMenu(missed[0] as HTMLElement);
    expect(prevented).toBe(true);
    const sheet = screen.getByRole("group", { name: "What got in the way?" });
    expect(within(sheet).getByText(/Totally optional/)).toBeTruthy();
    fireEvent.click(within(sheet).getByRole("button", { name: "Too tired" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    expect(((onChange.mock.calls[0]?.[0]) as (x: RoutineState) => RoutineState)(s).reasons["2026-11-09"]).toEqual({ w: "Too tired" });

    // Shift+F10 also opens the note panel.
    fireEvent.keyDown(missed[0] as HTMLElement, { key: "F10", shiftKey: true });
    expect(screen.getByRole("group", { name: "What got in the way?" })).toBeTruthy();
  });

  it("keeps the Add a note button visible when focus moves from an undone dot to it", () => {
    view(story());
    const undone = within(water()).getByRole("button", { name: "Water, Mon 9 Nov: not done. Press to tick." });
    fireEvent.focus(undone);
    const addNote = screen.getByRole("button", { name: "Add a note" });
    fireEvent.blur(undone, { relatedTarget: addNote });
    fireEvent.focus(addNote);
    expect(screen.getByRole("button", { name: "Add a note" })).toBeTruthy();
  });

  it("your own words are used, and No reason clears one", () => {
    const onChange = vi.fn();
    const s = setReason(story(), "2026-11-09", "w", "Busy day");
    view(s, onChange);
    const dot = within(water()).getByRole("button", { name: "Water, Mon 9 Nov: not done, Busy day. Press to tick." });
    fireEvent.focus(dot);
    expect(screen.getByRole("button", { name: "Change the note" })).toBeTruthy();
    fireEvent.contextMenu(dot);
    const sheet = screen.getByRole("group", { name: "What got in the way?" });
    expect((within(sheet).getByLabelText("Reason in your own words") as HTMLInputElement).value).toBe("Busy day");
    fireEvent.click(within(sheet).getByRole("button", { name: "No reason" }));
    expect(((onChange.mock.calls[0]?.[0]) as (x: RoutineState) => RoutineState)(s).reasons).toEqual({});
  });

  it("with no reasons yet it invites rather than scolds, and counts the reasons you gave", () => {
    view(story());
    expect(screen.getByText(/Nothing noted yet/)).toBeTruthy();
    expect(screen.getByText(/Right-click an empty dot/)).toBeTruthy();
    cleanup();
    let s = setReason(story(), "2026-11-04", "w", "Too tired");
    s = setReason(s, "2026-11-05", "w", "Too tired");
    view(s);
    const box = screen.getByRole("region", { name: "What got in the way" });
    expect(within(box).getByText("Too tired")).toBeTruthy();
    expect(within(box).getByText(/Tired days happen/)).toBeTruthy();
  });

  it("goes back a week at a time past the first recorded week up to HISTORY_DAYS, and returns", () => {
    const onChange = vi.fn();
    const s = story();
    view(s, onChange);
    expect((screen.getByRole("button", { name: "Later" }) as HTMLButtonElement).disabled).toBe(true);
    earlier();
    expect(screen.getByRole("group", { name: /^Water, week of Monday, November 2/ })).toBeTruthy();
    // No tick for today on a past week.
    expect(screen.queryByRole("checkbox", { name: "Water today" })).toBeNull();
    // Earlier keeps going past the first recorded week so untracked days can be ticked.
    earlier();
    expect((screen.getByRole("button", { name: "Earlier" }) as HTMLButtonElement).disabled).toBe(false);
    const untracked = within(water()).getByRole("button", { name: "Water, Mon 26 Oct: not done. Press to tick." });
    fireEvent.click(untracked);
    expect(((onChange.mock.calls[0]?.[0]) as (x: RoutineState) => RoutineState)(s).history["2026-10-26"]).toContain("w");
    fireEvent.click(screen.getByRole("button", { name: "Later" }));
    fireEvent.click(screen.getByRole("button", { name: "Later" }));
    expect(screen.getAllByText("This week").length).toBe(2);

    // Eventually stops at HISTORY_DAYS.
    const maxPages = Math.ceil(HISTORY_DAYS / 7) + 2;
    for (let i = 0; i < maxPages; i++) {
      const btn = screen.getByRole("button", { name: "Earlier" }) as HTMLButtonElement;
      if (btn.disabled) break;
      fireEvent.click(btn);
    }
    expect((screen.getByRole("button", { name: "Earlier" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("switches between Week, Month and Year tabs with arrow keys", () => {
    view(story());
    const tablist = screen.getByRole("tablist", { name: "Habit tracker view" });
    const weekTab = within(tablist).getByRole("tab", { name: "Week" });
    const monthTab = within(tablist).getByRole("tab", { name: "Month" });
    const yearTab = within(tablist).getByRole("tab", { name: "Year" });
    expect(weekTab.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tabpanel")).toBeTruthy();

    fireEvent.keyDown(weekTab, { key: "ArrowRight" });
    expect(monthTab.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText("November 2026")).toBeTruthy();

    fireEvent.keyDown(monthTab, { key: "ArrowRight" });
    expect(yearTab.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText("Last 365 days")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Earlier" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Later" })).toBeNull();

    fireEvent.keyDown(yearTab, { key: "ArrowLeft" });
    expect(monthTab.getAttribute("aria-selected")).toBe("true");
  });

  it("Month view shows one row per habit, toggles past days and today, and matches history plus today", () => {
    const onChange = vi.fn();
    const s = story();
    view(s, onChange);
    fireEvent.click(screen.getByRole("tab", { name: "Month" }));
    expect(screen.getByText("November 2026")).toBeTruthy();
    // Stretch: 10 days done in November (9 history + today); Water: 3 days done.
    expect(screen.getByLabelText("Stretch: 10 days done in November 2026")).toBeTruthy();
    expect(screen.getByLabelText("Water: 3 days done in November 2026")).toBeTruthy();

    // Past day toggles history.
    fireEvent.click(screen.getByRole("button", { name: "Water, Mon 9 Nov: not done. Press to tick." }));
    expect(((onChange.mock.calls[0]?.[0]) as (x: RoutineState) => RoutineState)(s).history["2026-11-09"]).toContain("w");
    // Today toggles done.
    fireEvent.click(screen.getByRole("button", { name: "Water, Tue 10 Nov: still open today. Press to tick." }));
    expect(((onChange.mock.calls[1]?.[0]) as (x: RoutineState) => RoutineState)(s).done).toContain("w");
  });

  it("Year view draws one SVG calendar per habit for the last 365 days with titles, single tab stop, arrow keys and plain numbers", () => {
    view(story());
    fireEvent.click(screen.getByRole("tab", { name: "Year" }));
    const dialog = screen.getByRole("dialog");
    expect(dialog.textContent).not.toMatch(/streak/i);
    expect(document.querySelector(".line-through, .text-destructive")).toBeNull();
    expect(screen.getByText("Last 365 days")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Earlier" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Later" })).toBeNull();

    const stretchGrid = screen.getByRole("group", { name: /^Stretch, last 365 days\./ });
    expect(stretchGrid.getAttribute("tabindex")).toBe("0");
    // One SVG per habit, with <title> tooltips on day squares (not 365 buttons per habit).
    expect(within(stretchGrid).queryAllByRole("button")).toHaveLength(0);
    const svg = stretchGrid.querySelector("svg");
    expect(svg?.querySelectorAll("title").length).toBe(366);
    const stretchCard = stretchGrid.parentElement;
    expect(stretchCard?.textContent).toContain("10 days done");
    expect(stretchCard?.textContent).toContain("longest run 10 days");

    // Focus selects today (Tue 10 Nov); ArrowLeft moves 7 days earlier (Tue 3 Nov).
    fireEvent.focus(stretchGrid);
    expect(stretchCard?.textContent).toContain("Tue 10 Nov");
    fireEvent.keyDown(stretchGrid, { key: "ArrowLeft" });
    expect(stretchCard?.textContent).toContain("Tue 3 Nov");
  });

  it("Year view total matches all history plus today across New Year", () => {
    const newYear = "2027-01-03";
    let s = emptyRoutine(newYear);
    s = addItem(s, "Read", "r");
    s = {
      ...s,
      done: ["r"],
      history: { "2026-12-29": ["r"], "2026-12-31": ["r"], "2027-01-01": ["r"] },
    };
    render(<RoutineProgress open onClose={vi.fn()} state={s} today={newYear} onChange={vi.fn()} />);
    fireEvent.click(screen.getByRole("tab", { name: "Year" }));
    const grid = screen.getByRole("group", { name: /^Read, last 365 days\./ });
    const card = grid.parentElement;
    expect(card?.textContent).toContain("4 days done");
    expect(card?.textContent).toContain("longest run 2 days");
    const rects = grid.querySelectorAll("rect");
    expect(rects).toHaveLength(366);
    expect(rects[rects.length - 1]?.getAttribute("data-day")).toBe(newYear);
  });
});

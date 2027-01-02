import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ipc } from "@/ipc";
import { ymd } from "@/lib/dates";
import { RoutineCard } from "./RoutineCard";
import { ROUTINE_KEY, useRoutineReminder } from "./useRoutine";
import { shiftDay } from "./progress";

const notify = vi.hoisted(() => ({ info: vi.fn(), success: vi.fn(), warning: vi.fn(), error: vi.fn() }));
vi.mock("@/lib/notify", () => ({ notify }));

afterEach(() => { cleanup(); vi.restoreAllMocks(); notify.info.mockReset(); });

/** Record what the pet is asked to say until `stop()`. */
function petSaid() {
  const list: unknown[] = [];
  const listen = (e: Event) => list.push((e as CustomEvent).detail);
  window.addEventListener("pluto-pet-say", listen);
  return { list, stop: () => window.removeEventListener("pluto-pet-say", listen) };
}

/** Preferences kept in memory, like the real store. */
function store(initial: unknown) {
  // Quiet hours off so the test doesn't depend on the time it runs.
  const prefs = new Map<string, unknown>([["ui.routine", initial], ["ui.nudges", { days: {}, last: null, quiet: { on: false, from: "22:00", to: "08:00" } }]]);
  vi.spyOn(ipc, "prefsGet").mockImplementation(async (k: string) => (prefs.get(k) ?? null) as never);
  const set = vi.spyOn(ipc, "prefsSet").mockImplementation(async (k, v) => { prefs.set(k, v); return null; });
  return { set, get: () => prefs.get("ui.routine") as { done: string[]; items: { title: string }[]; remindedOn: string | null }, prefs };
}

const wrap = (node: React.ReactNode) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{node}</QueryClientProvider>,
);

describe("Daily routine tile (FR-85)", () => {
  it("adds habits, ticks them off and shows progress", async () => {
    const s = store(null);
    const user = userEvent.setup();
    wrap(<RoutineCard />);
    expect(await screen.findByText("No routine yet")).toBeTruthy();
    for (const t of ["Drink water", "Revise 30 min", "Walk"]) {
      await user.type(screen.getByLabelText("New routine item"), `${t}{Enter}`);
    }
    expect(await screen.findByText("0 of 3 done")).toBeTruthy();
    await user.click(screen.getByRole("checkbox", { name: "Drink water" }));
    expect(await screen.findByText("1 of 3 done")).toBeTruthy();
    expect(screen.getByRole("checkbox", { name: "Drink water" }).getAttribute("aria-checked")).toBe("true");
    await user.click(screen.getByRole("button", { name: "Remove Walk" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Remove" }));
    expect(await screen.findByText("1 of 2 done")).toBeTruthy();
    expect(s.get().items.map((i) => i.title)).toEqual(["Drink water", "Revise 30 min"]);
  });

  it("starts fresh on a new day", async () => {
    store({ items: [{ id: "a", title: "Read" }], day: "2000-01-01", done: ["a"], history: {}, remind: { on: true, at: "18:00" }, remindedOn: null });
    wrap(<RoutineCard />);
    expect(await screen.findByText("0 of 1 done")).toBeTruthy();
  });

  it("the bell turns the reminder off and on", async () => {
    store({ items: [{ id: "a", title: "Read" }], day: ymd(new Date()), done: [], history: {}, remind: { on: true, at: "18:00" }, remindedOn: null });
    const user = userEvent.setup();
    wrap(<RoutineCard />);
    await user.click(await screen.findByRole("button", { name: "Reminder at 18:00, turn off" }));
    expect(await screen.findByRole("button", { name: "Reminder off, turn on" })).toBeTruthy();
  });
});

function Reminder() { useRoutineReminder(); return null; }

describe("routine reminder (FR-85)", () => {
  const today = ymd(new Date());
  const items = [{ id: "a", title: "A" }, { id: "b", title: "B" }, { id: "c", title: "C" }];

  it("says how many are pending once the time has passed, once a day", async () => {
    const s = store({ items, day: today, done: [], history: {}, remind: { on: true, at: "00:00" }, remindedOn: null });
    wrap(<Reminder />);
    const said = petSaid();
    // Above the pet only (FR-43; nothing in the dashboard, owner 2026-10-23), and only once.
    await waitFor(() => expect(said.list).toContainEqual(expect.objectContaining({ text: "You have 3 daily routine tasks pending" })));
    await waitFor(() => expect(s.get().remindedOn).toBe(today));
    said.stop();
    expect(said.list).toHaveLength(1);
    expect(notify.info).not.toHaveBeenCalled();
  });

  it("stays quiet when everything is done or it already reminded today", async () => {
    const said = petSaid();
    store({ items, day: today, done: ["a", "b", "c"], history: {}, remind: { on: true, at: "00:00" }, remindedOn: null });
    wrap(<Reminder />);
    await new Promise((r) => setTimeout(r, 50));
    cleanup();
    store({ items, day: today, done: [], history: {}, remind: { on: true, at: "00:00" }, remindedOn: today });
    wrap(<Reminder />);
    await new Promise((r) => setTimeout(r, 50));
    said.stop();
    expect(said.list).toEqual([]);
  });

  it("respects the notification budget: no reminder if another nudge was shown in the last hour (FR-96)", async () => {
    const s = store({ items, day: today, done: [], history: {}, remind: { on: true, at: "00:00" }, remindedOn: null });
    s.prefs.set("ui.nudges", { days: {}, last: Date.now() - 5 * 60_000, quiet: { on: false, from: "22:00", to: "08:00" } });
    const said = petSaid();
    wrap(<Reminder />);
    await waitFor(() => expect(s.get().remindedOn).toBe(today));
    said.stop();
    expect(said.list).toEqual([]);
  });

  it("renames and reorders a habit from visible buttons, no double-click needed (owner 2026-11-19)", async () => {
    const s = store({ items: [{ id: "a", title: "Water" }, { id: "b", title: "Walk" }], day: ymd(new Date()), done: [], history: {}, planned: {}, names: {}, reasons: {}, remind: { on: true, at: "18:00" }, remindedOn: null });
    const user = userEvent.setup();
    wrap(<RoutineCard />);
    await user.click(await screen.findByRole("button", { name: "Rename Walk" }));
    const box = await screen.findByLabelText("Rename routine item");
    await user.clear(box);
    await user.type(box, "Evening walk{Enter}");
    await waitFor(() => expect(s.get().items.map((i) => i.title)).toEqual(["Water", "Evening walk"]));
    await user.click(await screen.findByRole("button", { name: "Move Evening walk up" }));
    await waitFor(() => expect(s.get().items.map((i) => i.title)).toEqual(["Evening walk", "Water"]));
  });
});

describe("Yesterday open habits (R-2)", () => {
  const today = ymd(new Date());
  const yesterday = shiftDay(today, -1);

  it("shows nothing when yesterday has no record or nothing open", async () => {
    store({ items: [{ id: "a", title: "Water" }], day: today, done: [], history: {}, planned: {}, names: { a: "Water" }, reasons: {}, remind: { on: true, at: "18:00" }, remindedOn: null });
    wrap(<RoutineCard />);
    expect(await screen.findByText("0 of 1 done")).toBeTruthy();
    expect(screen.queryByText(/Yesterday:/)).toBeNull();

    cleanup();
    store({ items: [{ id: "a", title: "Water" }], day: today, done: [], history: { [yesterday]: ["a"] }, planned: { [yesterday]: ["a"] }, names: { a: "Water" }, reasons: {}, remind: { on: true, at: "18:00" }, remindedOn: null });
    wrap(<RoutineCard />);
    expect(await screen.findByText("0 of 1 done")).toBeTruthy();
    expect(screen.queryByText(/Yesterday:/)).toBeNull();
  });

  it("expands yesterday's open list, keeps showing items while ticking, and hides once all are done", async () => {
    const s = store({
      items: [{ id: "a", title: "Water" }, { id: "b", title: "Walk" }, { id: "c", title: "Read" }],
      day: today, done: [],
      history: { [yesterday]: ["c"] },
      planned: { [yesterday]: ["a", "b", "c"] },
      names: { a: "Water", b: "Walk", c: "Read" },
      reasons: {}, remind: { on: true, at: "18:00" }, remindedOn: null,
    });
    const user = userEvent.setup();
    wrap(<RoutineCard />);

    await user.click(await screen.findByRole("button", { name: "Yesterday: 2 open" }));
    const region = await screen.findByRole("region", { name: "Open from yesterday" });
    // Read was already done yesterday so it is not listed.
    expect(within(region).queryByRole("checkbox", { name: "Read" })).toBeNull();

    await user.click(within(region).getByRole("checkbox", { name: "Water" }));
    // Keeps showing Water (checked) while Walk is still open.
    expect(await screen.findByRole("button", { name: "Yesterday: 1 open" })).toBeTruthy();
    expect(within(region).getByRole("checkbox", { name: "Water" }).getAttribute("aria-checked")).toBe("true");
    expect((s.prefs.get("ui.routine") as { history: Record<string, string[]> }).history[yesterday]).toContain("a");

    await user.click(within(region).getByRole("checkbox", { name: "Walk" }));
    await waitFor(() => expect(screen.queryByText(/Yesterday:/)).toBeNull());
  });

  it("hides after Close for the day and comes back on a new day", async () => {
    const tomorrow = shiftDay(today, 1);
    store({
      items: [{ id: "a", title: "Water" }],
      day: today, done: [],
      history: { [yesterday]: [] },
      planned: { [yesterday]: ["a"] },
      names: { a: "Water" },
      reasons: {}, remind: { on: true, at: "18:00" }, remindedOn: null,
    });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const user = userEvent.setup();
    const { rerender } = render(<QueryClientProvider client={qc}><RoutineCard /></QueryClientProvider>);

    await user.click(await screen.findByRole("button", { name: "Yesterday: 1 open" }));
    await screen.findByRole("region", { name: "Open from yesterday" });
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByText(/Yesterday:/)).toBeNull();

    // A new day arrives with a habit left open from the previous day.
    qc.setQueryData(ROUTINE_KEY, {
      items: [{ id: "a", title: "Water" }],
      day: tomorrow, done: [],
      history: { [yesterday]: [], [today]: [] },
      planned: { [yesterday]: ["a"], [today]: ["a"] },
      names: { a: "Water" },
      reasons: {}, remind: { on: true, at: "18:00" }, remindedOn: null,
    });
    rerender(<QueryClientProvider client={qc}><RoutineCard /></QueryClientProvider>);
    expect(await screen.findByRole("button", { name: "Yesterday: 1 open" })).toBeTruthy();
  });
});

import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NEWS } from "@/features/whatsnew/whatsNew";
import { ipc, onPetSay, type PetSay, type UpdateStatus } from "@/ipc";
import { AGAIN_MS, FIRST_MS, usePetNews } from "./usePetNews";

const { version: CURRENT = "", title: TITLE = "" } = NEWS[0] ?? {};
let prefs: Map<string, unknown>;
let said: PetSay[];
let off: () => void;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2027, 0, 5, 12, 0)); // noon: not quiet hours
  prefs = new Map();
  said = [];
  off = onPetSay((s) => said.push(s));
  vi.spyOn(ipc, "prefsGet").mockImplementation(async (k) => (prefs.get(k) ?? null) as never);
  vi.spyOn(ipc, "prefsSet").mockImplementation(async (k, v) => { prefs.set(k, v); return null; });
  vi.spyOn(ipc, "notesList").mockResolvedValue([]);
  vi.spyOn(ipc, "tasksQuery").mockResolvedValue([]);
});
afterEach(() => { cleanup(); off(); vi.useRealTimers(); vi.restoreAllMocks(); });

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const pet = (shown = true) => renderHook(({ s }) => usePetNews(s, CURRENT), { initialProps: { s: shown } });
const update = (s: Partial<UpdateStatus>) => act(() => {
  window.dispatchEvent(new CustomEvent("pluto-update", { detail: { phase: "ready", current: CURRENT, version: "9.0.0", notes: null, percent: null, checked_at: null, error: null, ...s } }));
});

describe("what is new after an update (FR-35)", () => {
  it("says nothing on a first install", async () => {
    pet();
    await pass(FIRST_MS + 1);
    expect(said).toEqual([]);
    expect(prefs.get("ui.seen_version")).toBe(CURRENT);
  });

  it("says it once after an update and opens the page", async () => {
    prefs.set("ui.seen_version", "0.1.0");
    pet();
    await pass(FIRST_MS + 1);
    expect(said).toHaveLength(1);
    expect(said[0]).toMatchObject({ go: "page:whatsnew", text: expect.stringContaining(TITLE) });
    cleanup(); // Pluto starts again
    pet();
    await pass(FIRST_MS + AGAIN_MS);
    expect(said).toHaveLength(1);
  });

  it("also speaks to someone who had Pluto before this existed", async () => {
    prefs.set("ui.onboarded", true);
    pet();
    await pass(FIRST_MS + 1);
    expect(said).toHaveLength(1);
  });

  it("waits for the end of quiet hours", async () => {
    vi.setSystemTime(new Date(2027, 0, 5, 7, 30));
    prefs.set("ui.seen_version", "0.1.0");
    pet();
    await pass(FIRST_MS + 1);
    expect(said).toEqual([]);
    await pass(45 * 60_000);
    expect(said).toHaveLength(1);
  });

  it("keeps to the notification limit", async () => {
    prefs.set("ui.seen_version", "0.1.0");
    prefs.set("ui.nudges", { days: {}, last: Date.now() - 60_000, quiet: { on: false } });
    pet();
    await pass(FIRST_MS + 1);
    expect(said).toEqual([]); // something was said a minute ago
    await pass(75 * 60_000);
    expect(said).toHaveLength(1);
  });

  it("waits while the pet is hidden", async () => {
    prefs.set("ui.seen_version", "0.1.0");
    const { rerender } = pet(false);
    await pass(FIRST_MS + 1);
    expect(said).toEqual([]);
    rerender({ s: true });
    await pass(AGAIN_MS + 1);
    expect(said).toHaveLength(1);
  });
});

describe("a newer version (FR-36)", () => {
  it("is mentioned once per version, and not if Settings showed it already", async () => {
    prefs.set("ui.seen_version", CURRENT);
    prefs.set("ui.nudges", { quiet: { on: false } });
    pet();
    update({});
    await pass(FIRST_MS + 1);
    expect(said).toHaveLength(1);
    expect(said[0]).toMatchObject({ go: "page:settings", text: expect.stringMatching(/^Pluto 9\.0\.0 is ready/) });
    update({});
    await pass(2 * 60 * 60_000);
    expect(said).toHaveLength(1);
    prefs.set("ui.update_told", "9.0.1");
    update({ version: "9.0.1" });
    await pass(FIRST_MS + 1);
    expect(said).toHaveLength(1);
  });

  it("says nothing about looking, downloading or failing", async () => {
    prefs.set("ui.seen_version", CURRENT);
    pet();
    for (const phase of ["checking", "downloading", "idle", "installing"] as const) update({ phase, error: "Couldn't reach GitHub." });
    await pass(FIRST_MS + AGAIN_MS);
    expect(said).toEqual([]);
  });
});

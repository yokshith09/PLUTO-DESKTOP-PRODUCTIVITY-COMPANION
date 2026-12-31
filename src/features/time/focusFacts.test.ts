import { describe, expect, it } from "vitest";
import type { FocusSpan, UsageDay } from "@/ipc";
import { betweenSwitches, focusFacts, focusSentence } from "./focusFacts";

const at = (day: number, h: number, m = 0) => new Date(2026, 11, day, h, m).getTime();
const day = (date: string, switches: number, app: string, from: number, to: number): UsageDay => ({ date, total_seconds: 4 * 3600, parts: [], switches, longest: { app, started_at: from, ended_at: to } });
const session: FocusSpan = { id: "a", task_id: null, title: "", project: null, started_at: at(29, 23, 30), ended_at: at(30, 0, 30), worked_ms: 3_600_000, running: false };

describe("focus facts", () => {
  const days = [day("2026-12-29", 10, "Figma", at(29, 9), at(29, 10)), day("2026-12-30", 14, "VS Code", at(30, 9), at(30, 10, 52))];
  it("adds switches up, takes the longest stretch and only the focus time of the days shown", () => {
    const both = focusFacts(days, [session], "2026-12-29", "2026-12-30");
    expect([both.focused, both.sessions, both.switches, both.longest?.app]).toEqual([3600, 1, 24, "VS Code"]);
    expect(focusFacts(days.slice(1), [session], "2026-12-30", "2026-12-30").focused).toBe(1800);
    expect(betweenSwitches(both)).toBe(1200);
    expect(focusSentence(both)).toBe("Your longest stretch without leaving an app was 1h 52m, in VS Code. You changed apps about every 20m.");
  });
  it("doesn't say how often with too few switches, and has nothing to say with nothing recorded", () => {
    expect(betweenSwitches({ total: 7200, switches: 1 })).toBeNull();
    expect(focusSentence(focusFacts([], [], "2026-12-29", "2026-12-30"))).toBe("Nothing recorded yet.");
  });
});

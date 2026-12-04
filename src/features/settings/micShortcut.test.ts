import { describe, expect, it } from "vitest";
import { GLOBAL_SHORTCUTS } from "./shortcuts";

describe("mute key (P5b item 7)", () => {
  it("is listed in Settings and off until chosen, so it never takes a meeting app's Ctrl+Shift+M", () => {
    const mic = GLOBAL_SHORTCUTS.find((g) => g.key === "shortcuts.global_mic");
    expect(mic?.fallback).toBe("");
    expect(mic?.label).toMatch(/microphone/);
  });
});

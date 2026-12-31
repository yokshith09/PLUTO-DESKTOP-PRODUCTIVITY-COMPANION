import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ipc } from "@/ipc";
import { WhatsNewPage } from "./WhatsNewPage";
import { NEWS, SEEN_PREF, compareVersions, newsFor, newsLine, newsSince, newsStep } from "./whatsNew";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("the notes that ship with the app (FR-35)", () => {
  it("has an entry for the version being built: write one before bumping the version", () => {
    expect(newsFor(__APP_VERSION__), `add Pluto ${__APP_VERSION__} to src/features/whatsnew/notes.json`).toBeTruthy();
  });
  it("keeps every entry short, plain and in order", () => {
    for (const [i, n] of NEWS.entries()) {
      expect(n.version).toMatch(/^\d+\.\d+\.\d+$/);
      expect(n.lines.length, n.version).toBeGreaterThanOrEqual(2);
      expect(n.lines.length, n.version).toBeLessThanOrEqual(5);
      // The pet's bubble holds six short lines.
      expect(newsLine(n).length, n.version).toBeLessThanOrEqual(100);
      for (const text of [n.title, ...n.lines]) {
        expect(text, n.version).not.toMatch(/[–—`]|\bFR-|\bUnverified\b|\bowner\b/);
        expect(text.length, text).toBeLessThanOrEqual(160);
      }
      const older = NEWS[i + 1];
      if (older) expect(compareVersions(n.version, older.version), n.version).toBeGreaterThan(0);
    }
  });
});

describe("when the pet speaks up", () => {
  it("stays quiet on a first install and after telling once", () => {
    expect(newsStep(null, "0.8.0", false)).toBe("remember");
    expect(newsStep("0.8.0", "0.8.0", true)).toBe("nothing");
  });
  it("tells after an update, also from a version that had no What's new", () => {
    expect(newsStep("0.7.4", "0.8.0", true)).toBe("tell");
    expect(newsStep(null, "0.8.0", true)).toBe("tell");
  });
  it("says nothing when an older version is put back", () => {
    expect(newsStep("0.8.0", "0.7.4", true)).toBe("remember");
  });
  it("shortens 0.8.0 to 0.8 and knows 0.7.10 is newer than 0.7.9", () => {
    const newest = { version: "0.8.0", title: "Calmer", lines: [] };
    const news = [newest, { version: "0.7.10", title: "b", lines: [] }, { version: "0.7.9", title: "a", lines: [] }];
    expect(newsLine(newest)).toBe("New in 0.8: Calmer");
    expect(newsSince("0.7.9", "0.8.0", news).map((n) => n.version)).toEqual(["0.8.0", "0.7.10"]);
    expect(newsSince("0.7.9", "0.7.10", news).map((n) => n.version)).toEqual(["0.7.10"]);
  });
});

describe("the page", () => {
  it("marks what arrived since last time and remembers that it was read", async () => {
    vi.spyOn(ipc, "prefsGet").mockResolvedValue("0.7.2");
    const set = vi.spyOn(ipc, "prefsSet").mockResolvedValue(null);
    render(<WhatsNewPage current="0.7.4" />);
    expect(screen.getByRole("heading", { name: "Pluto 0.7.4" })).toBeTruthy();
    await waitFor(() => expect(screen.getAllByText("New")).toHaveLength(2));
    expect(set).toHaveBeenCalledWith(SEEN_PREF, "0.7.4");
  });
});

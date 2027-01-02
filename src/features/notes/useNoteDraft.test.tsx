import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Note, NotePatch } from "@/ipc";
import { useNoteDraft } from "./useNoteDraft";

const note = (over: Partial<Note> = {}): Note => ({ id: "n", title: "T", body: "old", color: "default", pinned: false, archived: false, created_at: 0, edited_at: 10, labels: [], project: null, ...over });

describe("saving an open note", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  let at = 100;
  const saver = () => vi.fn((p: NotePatch) => Promise.resolve(note({ ...(p as Partial<Note>), edited_at: ++at })));
  const setup = (save: (p: NotePatch) => Promise<Note>) => renderHook(({ n }) => useNoteDraft(n, save), { initialProps: { n: note() } });
  const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

  it("saves half a second after the last key", async () => {
    const save = saver();
    const h = setup(save);
    act(() => h.result.current.edit({ body: "a" }));
    await wait(300);
    act(() => h.result.current.edit({ body: "ab" }));
    await wait(499);
    expect(save).not.toHaveBeenCalled();
    await wait(1);
    expect(save.mock.calls).toEqual([[{ title: "T", body: "ab" }]]);
    expect(h.result.current.status).toBe("saved");
  });

  it.each([
    ["the page goes away", (h: { unmount: () => void }) => h.unmount()],
    ["the window loses focus", () => window.dispatchEvent(new Event("blur"))],
    ["the pointer leaves for the X", () => document.documentElement.dispatchEvent(new Event("mouseleave"))],
  ])("saves at once when %s", async (_name, leave) => {
    const save = saver();
    const h = setup(save);
    act(() => h.result.current.edit({ body: "last words" }));
    await act(async () => { leave(h); await Promise.resolve(); });
    expect(save).toHaveBeenCalledWith({ title: "T", body: "last words" });
  });

  it("keeps the text when a save fails, says so, and tries again", async () => {
    const save = vi.fn<(p: NotePatch) => Promise<Note>>().mockRejectedValueOnce(new Error("disk")).mockImplementation((p) => Promise.resolve(note({ ...(p as Partial<Note>), edited_at: ++at })));
    const h = setup(save);
    act(() => h.result.current.edit({ body: "mine" }));
    await wait(500);
    expect([h.result.current.status, h.result.current.body]).toEqual(["failed", "mine"]);
    await wait(4000);
    expect(save).toHaveBeenLastCalledWith({ title: "T", body: "mine" });
    expect(h.result.current.status).toBe("saved");
  });

  it("what is typed while a save runs is saved next, not lost", async () => {
    const done: ((n: Note) => void)[] = [];
    const save = vi.fn(() => new Promise<Note>((res) => { done.push(res); }));
    const h = setup(save);
    act(() => h.result.current.edit({ body: "one" }));
    await wait(500);
    act(() => h.result.current.edit({ body: "one two" }));
    await wait(500);
    expect(save).toHaveBeenCalledTimes(1);
    await act(async () => { done[0]?.(note({ body: "one", edited_at: ++at })); await vi.advanceTimersByTimeAsync(0); });
    expect(save).toHaveBeenLastCalledWith({ title: "T", body: "one two" });
  });

  it("takes a newer text from another window, but never over unsaved typing or with an older one", async () => {
    const save = saver();
    const h = setup(save);
    h.rerender({ n: note({ body: "from the other window", edited_at: 50 }) });
    expect(h.result.current.body).toBe("from the other window");
    act(() => h.result.current.edit({ body: "typing" }));
    h.rerender({ n: note({ body: "other again", edited_at: 60 }) });
    expect(h.result.current.body).toBe("typing");
    await wait(500);
    h.rerender({ n: note({ body: "a late, older answer", edited_at: 55 }) });
    expect(h.result.current.body).toBe("typing");
  });
});

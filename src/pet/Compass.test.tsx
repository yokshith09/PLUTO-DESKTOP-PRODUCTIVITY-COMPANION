import { afterEach, describe, expect, it, vi } from "vitest";
import { ipc } from "@/ipc";
import { quickAdd } from "./Compass";

afterEach(() => vi.restoreAllMocks());

describe("pet compass quick add (owner 2026-12-03: east = quick add)", () => {
  it("adds a task, a reminder in N minutes, or a note", async () => {
    const task = vi.spyOn(ipc, "taskQuickAdd").mockResolvedValue({} as never);
    const rem = vi.spyOn(ipc, "reminderCreate").mockResolvedValue({} as never);
    const note = vi.spyOn(ipc, "noteCreate").mockResolvedValue({} as never);
    expect(await quickAdd("task", " Buy milk ", 10)).toBe("Task added: Buy milk");
    expect(task).toHaveBeenCalledWith("Buy milk");
    expect(await quickAdd("reminder", "Stretch", 30, 1_000)).toBe("Reminder in 30 min: Stretch");
    expect(rem).toHaveBeenCalledWith({ title: "Stretch", remind_at: 1_000 + 30 * 60_000 });
    expect(await quickAdd("note", "Idea", 10)).toBe("Note saved: Idea");
    expect(note).toHaveBeenCalledWith({ title: "Idea", body: "", color: "default", label_ids: [] });
  });
});

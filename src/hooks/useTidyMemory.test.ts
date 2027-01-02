import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ipc } from "@/ipc";
import { MANY, PAUSE_MS, useTidyMemory } from "./useTidyMemory";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

it("cleans up once after you settle on a page, not at the start and not while you switch", () => {
  const tidy = vi.spyOn(ipc, "memoryTidy").mockResolvedValue(null);
  const { rerender } = renderHook(({ page }) => useTidyMemory(page), { initialProps: { page: "today" } });
  vi.advanceTimersByTime(PAUSE_MS * 2);
  expect(tidy).not.toHaveBeenCalled();
  for (const page of ["tasks", "notes", "time"]) { rerender({ page }); vi.advanceTimersByTime(1_000); }
  expect(tidy).not.toHaveBeenCalled();
  vi.advanceTimersByTime(PAUSE_MS);
  expect(tidy).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(60_000);
  expect(tidy).toHaveBeenCalledTimes(1);
});

it("doesn't wait for a pause that never comes", () => {
  const tidy = vi.spyOn(ipc, "memoryTidy").mockResolvedValue(null);
  const { rerender } = renderHook(({ page }) => useTidyMemory(page), { initialProps: { page: "p0" } });
  for (let i = 1; i <= MANY * 2; i++) { rerender({ page: `p${i}` }); vi.advanceTimersByTime(500); }
  expect(tidy).toHaveBeenCalledTimes(2);
});

it("stays quiet when the clean-up isn't possible", async () => {
  vi.spyOn(ipc, "memoryTidy").mockRejectedValue(new Error("no"));
  const { rerender } = renderHook(({ page }) => useTidyMemory(page), { initialProps: { page: "today" } });
  rerender({ page: "tasks" });
  await vi.advanceTimersByTimeAsync(PAUSE_MS);
});

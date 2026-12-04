import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ipc } from "@/ipc";
import { periodStarts, short, SpendPanel } from "./SpendPanel";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const t = (i: number, o: number) => ({ input: i, output: o, cacheRead: 0, cacheWrite: 0 });

describe("Assistant use panel (P5b)", () => {
  it("shows today's tokens per project and switches to the week", async () => {
    vi.spyOn(ipc, "assistantSpend").mockResolvedValue([{ assistant: "Claude Code", today: t(1000, 2000), week: t(10_000, 40_000), projects: [
      { folder: "pluto", today: t(1000, 2000), week: t(8000, 30_000) },
      { folder: "site", today: t(0, 0), week: t(2000, 10_000) },
    ] }]);
    render(<QueryClientProvider client={new QueryClient()}><SpendPanel /></QueryClientProvider>);
    const box = await screen.findByRole("region", { name: "Claude Code" });
    expect(box.textContent).toContain("3.0K");
    expect(within(box).queryByText("site")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "This week" }));
    expect(box.textContent).toContain("50.0K");
    expect(within(box).getByText("site")).toBeTruthy();
  });

  it("says when there are no logs", async () => {
    vi.spyOn(ipc, "assistantSpend").mockResolvedValue([]);
    render(<QueryClientProvider client={new QueryClient()}><SpendPanel /></QueryClientProvider>);
    expect(await screen.findByText("No Claude Code or Codex logs found on this computer.")).toBeTruthy();
  });

  it("counts from local midnight and Monday", () => {
    const s = periodStarts(new Date(2026, 11, 4, 15, 30)); // Friday
    expect(new Date(s.day).getHours()).toBe(0);
    expect(new Date(s.week).getDay()).toBe(1);
    expect(new Date(s.week).getDate()).toBe(30);
    expect(short(999)).toBe("999");
    expect(short(2_500_000)).toBe("2.5M");
  });
});

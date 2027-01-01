import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ipc, type FocusSpan } from "@/ipc";
import { daysAgo } from "@/lib/dates";
import { HoursPanel } from "./HoursPanel";

beforeAll(() => { window.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const wrap = (ui: React.ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
const nine = daysAgo(0).getTime() + 60_000;
const worked: FocusSpan = { id: "a", task_id: "t1", title: "Essay", project: "Thesis", started_at: nine, ended_at: nine + 50 * 60_000, worked_ms: 50 * 60_000, running: false };

describe("HoursPanel", () => {
  it("shows the hours, what counts, the exact times as a table, and copies them", async () => {
    const user = userEvent.setup();
    const write = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    vi.spyOn(ipc, "focusBetween").mockResolvedValue([worked]);
    const { container } = wrap(<HoursPanel project="Thesis" space={{ name: "Thesis", folder: null, links: [] }} next={null} />);
    expect(await screen.findByText("50m on Thesis this week, in 1 focus session.")).toBeTruthy();
    expect(screen.getAllByText(/Counts the focus timer on this project’s tasks, and nothing else/).length).toBeGreaterThan(0);
    expect(within(screen.getByRole("region", { name: "By task" })).getByText("Essay")).toBeTruthy();
    const found = await axe.run(container, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
    expect(found.violations.map((v) => v.id)).toEqual([]);
    await user.click(screen.getByRole("button", { name: "Hours as a table" }));
    const table = screen.getByRole("table");
    expect(within(table).getByText("50m")).toBeTruthy();
    expect(within(table).getByText("Essay")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Copy as CSV" }));
    expect(write.mock.calls[0]?.[0]).toContain("Thesis,");
  });

  it("is honest when there is nothing: says why and offers the timer, with no made-up numbers", async () => {
    vi.spyOn(ipc, "focusBetween").mockResolvedValue([{ ...worked, project: "Another" }]);
    wrap(<HoursPanel project="Thesis" space={{ name: "Thesis", folder: null, links: [] }} next={null} />);
    expect(await screen.findByText("No hours in the last 14 days")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Copy as CSV" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole("group", { name: /per day/ })).toBeNull();
    expect(screen.getByText(/Link the project’s folder/)).toBeTruthy();
  });
});

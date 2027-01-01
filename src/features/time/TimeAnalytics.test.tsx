import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ipc } from "@/ipc";
import { daysAgo, ymd } from "@/lib/dates";
import { Definitions } from "./Definitions";
import { TimePage } from "./TimePage";

beforeAll(() => {
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as never;
  window.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

async function analytics() {
  const user = userEvent.setup();
  const view = render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><TimePage /></QueryClientProvider>,
  );
  await user.click(await screen.findByRole("radio", { name: "Analytics" }));
  await screen.findByTestId("time-analytics");
  return { user, ...view };
}

describe("Time analytics", () => {
  it("switches between General and Analytics, keeping General as it was", async () => {
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <TimePage />
      </QueryClientProvider>,
    );
    expect(await screen.findByRole("group", { name: "Filters" })).toBeTruthy();
    expect(screen.queryByTestId("time-analytics")).toBeNull();
    const view = screen.getByRole("radiogroup", { name: "Time view" });
    await user.click(within(view).getByText("Analytics"));
    expect(await screen.findByTestId("time-analytics")).toBeTruthy();
    expect(screen.getByText("Top apps")).toBeTruthy();
    expect(screen.getByText("Screen time by hour")).toBeTruthy();
    expect(screen.queryByText("Busiest hours")).toBeNull();
    expect(screen.queryByText("Total time")).toBeNull();
    await user.click(within(view).getByText("General"));
    expect(screen.queryByTestId("time-analytics")).toBeNull();
    expect(screen.getByText("Total time")).toBeTruthy();
  });

  it("opens every chart with a sentence, explains it and has a table for each", async () => {
    const { user, container } = await analytics();
    await waitFor(() => expect(screen.getByRole("region", { name: "In short" }).textContent).toMatch(/on the computer.*Most in/), { timeout: 5000 });
    const charts = ["Top apps", "Day timeline", "Focus, explained", "Screen time by hour", "Categories per day", "Compared with usual", "Days at a glance"];
    for (const name of charts) {
      const card = within(await screen.findByRole("region", { name }));
      expect(card.getByRole("button", { name: "How to read this" }).getAttribute("aria-expanded"), name).toBe("false");
      await user.click(await card.findByRole("button", { name: `${name} as a table` }));
      expect(card.getByRole("table"), name).toBeTruthy();
    }
    const found = await axe.run(container, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
    expect(found.violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
  }, 30_000);

  it("walks the timeline and the heatmap with the arrow keys", async () => {
    await analytics();
    const line = await screen.findByRole("group", { name: /^Day timeline/ });
    fireEvent.focus(line);
    const last = within(line).getByTestId("chart-tip").textContent;
    fireEvent.keyDown(line, { key: "ArrowLeft" });
    expect(within(line).getByTestId("chart-tip").textContent).not.toBe(last);
    fireEvent.blur(line);
    const map = screen.getByRole("group", { name: /^Time per day\. / });
    fireEvent.focus(map);
    const today = daysAgo(0);
    expect(within(map).getByTestId("chart-tip").textContent).toContain(today.toLocaleDateString([], { month: "long", day: "numeric" }));
    fireEvent.keyDown(map, { key: "ArrowLeft" }); // a week back
    expect(within(map).getByTestId("chart-tip").textContent).toContain(daysAgo(7).toLocaleDateString([], { month: "long", day: "numeric" }));
  });

  it("does not compare with a usual it doesn't have, and says how much there is", async () => {
    const date = ymd(new Date());
    vi.spyOn(ipc, "usageDays").mockResolvedValue([{ date, total_seconds: 3600, parts: [{ app: "VS Code", category: "Coding", seconds: 3600 }], switches: 0, longest: null }]);
    await analytics();
    expect(await screen.findByText(/^Pluto has 1 day so far\. What is usual for you needs two full weeks/)).toBeTruthy();
    expect(await screen.findByText(/^Not compared with a usual/)).toBeTruthy();
    expect(screen.getByRole("region", { name: "In short" }).textContent).not.toMatch(/than your usual|same as your usual/);
  });

  it("moves an app to another category, for the past too", async () => {
    const { user } = await analytics();
    await user.click(await screen.findByRole("button", { name: "Edit categories" }));
    const pick = await screen.findByRole("combobox", { name: "Category of Figma" });
    expect((pick as HTMLSelectElement).value).toBe("Design");
    await user.selectOptions(pick, "Notes");
    await waitFor(async () => expect((await ipc.usageSummary(daysAgo(20).getTime(), daysAgo(1).getTime())).parts.find((p) => p.app === "Figma")?.category).toBe("Notes"));
    await user.click(screen.getByRole("radio", { name: "Sites" }));
    expect(await screen.findByRole("combobox", { name: "Category of github.com" })).toBeTruthy();
    await ipc.appSetCategory("Figma", "Design");
  });

  it("the definitions give the limits the core really uses", async () => {
    const core = readFileSync(resolve(import.meta.dirname, "../../../crates/pluto-core/src/usage.rs"), "utf8");
    for (const line of ["MIN_SESSION_MS: i64 = 2_000;", "MAX_SESSION_MS: i64 = 12 * 60 * 60 * 1000;", "IDLE_THRESHOLD_MS: u64 = 10 * 60 * 1000;", "MEDIA_HOLD_MAX_MS: u64 = 2 * 60 * 60 * 1000;", "RETENTION_DAYS: i64 = 400;"]) expect(core).toContain(line);
    render(<Definitions />);
    await userEvent.setup().click(screen.getByRole("button", { name: /What the numbers mean/ }));
    const text = screen.getByRole("region", { name: "What the numbers mean" }).textContent;
    for (const said of ["last 10 minutes", "up to 2 hours", "under 2 seconds", "past 12 hours", "for 400 days"]) expect(text).toContain(said);
  });
});

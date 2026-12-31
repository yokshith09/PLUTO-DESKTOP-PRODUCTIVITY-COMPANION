import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { timeTicks } from "./scale";
import { StackedBars } from "./StackedBars";
import { nextMark } from "./useMarks";

afterEach(cleanup);

const bars = [
  { key: "a", label: "M", title: "Mon", parts: [{ name: "Coding", seconds: 5400, cls: "bg-cat-coding" }, { name: "Notes", seconds: 1800, cls: "bg-cat-notes" }] },
  { key: "b", label: "T", title: "Tue", parts: [{ name: "Coding", seconds: 3600, cls: "bg-cat-coding" }] },
  { key: "c", label: "W", title: "Wed", parts: [] },
];

describe("StackedBars", () => {
  it("splits a day by category on one shared scale", () => {
    const { container } = render(<StackedBars ariaLabel="per day" bars={bars} />);
    const shares = (key: string) => [...container.querySelectorAll(`[data-column="${key}"] [data-part]`)].map((e) => (e as HTMLElement).style.flexGrow);
    expect(shares("a")).toEqual(["5400", "1800"]); // shares of that day's total
    expect(shares("b")).toEqual(["3600"]);
    const col = (key: string) => (container.querySelector(`[data-column="${key}"] > div > div`) as HTMLElement).style.height;
    expect(col("a")).toBe("100%"); // two hours, the top of the axis
    expect(col("b")).toBe("50%"); // half of it
    expect(col("c")).toBe("0%"); // nothing recorded draws nothing: no made-up sliver
    expect(shares("c")).toEqual([]);
  });

  it("shows the same details with the pointer and with the arrow keys", () => {
    const { container } = render(<StackedBars ariaLabel="per day" bars={bars} />);
    expect(screen.queryByTestId("chart-tip")).toBeNull();
    fireEvent.pointerEnter(container.querySelector('[data-column="a"]') as Element);
    const tip = within(screen.getByTestId("chart-tip"));
    expect(tip.getByText("Mon")).toBeTruthy();
    expect(tip.getByText("2h")).toBeTruthy();
    expect(tip.getByText("1h 30m")).toBeTruthy();
    const plot = screen.getByRole("group", { name: /per day/ });
    fireEvent.pointerLeave(plot);
    expect(screen.queryByTestId("chart-tip")).toBeNull();
    fireEvent.focus(plot); // the newest day first
    expect(screen.getByTestId("chart-tip").textContent).toContain("Wed");
    fireEvent.keyDown(plot, { key: "ArrowLeft" });
    expect(screen.getByTestId("chart-tip").textContent).toContain("Tue");
    fireEvent.keyDown(plot, { key: "Escape" });
    expect(screen.queryByTestId("chart-tip")).toBeNull();
  });
});

describe("chart helpers", () => {
  it("puts round ticks on a time axis and always reaches past the longest value", () => {
    expect(timeTicks(0)).toEqual([0]);
    expect(timeTicks(7200)).toEqual([0, 1800, 3600, 5400, 7200]);
    expect(timeTicks(6.2 * 3600).map((s) => s / 3600)).toEqual([0, 2, 4, 6, 8]);
    for (const max of [30, 700, 5000, 20_000, 80_000, 400_000]) expect(timeTicks(max).at(-1)).toBeGreaterThanOrEqual(max);
  });

  it("moves by the keys it knows, stops at the ends, and leaves other keys alone", () => {
    expect(nextMark("ArrowRight", 1, 3)).toBe(2);
    expect(nextMark("ArrowRight", 2, 3)).toBe(2);
    expect(nextMark("Home", 2, 3)).toBe(0);
    expect(nextMark("ArrowDown", 1, 3)).toBeNull();
    expect(nextMark("ArrowRight", 0, 0)).toBeNull();
    expect(nextMark("ArrowRight", 3, 21, { ArrowRight: 7 })).toBe(10);
  });
});

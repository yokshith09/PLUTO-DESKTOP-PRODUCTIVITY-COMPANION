import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ipc } from "@/ipc";
import { SystemTile } from "./SystemTile";

vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const wrap = () => render(<QueryClientProvider client={new QueryClient()}><SystemTile /></QueryClientProvider>);

describe("System tile on Today (owner 2026-12-03)", () => {
  it("is off until switched on here, then shows each reading in its own card", async () => {
    let on: unknown = null;
    vi.spyOn(ipc, "prefsGet").mockImplementation(async () => on as never);
    vi.spyOn(ipc, "prefsSet").mockImplementation(async (_k, v) => { on = v; return null as never; });
    const read = vi.spyOn(ipc, "systemResources").mockResolvedValue({ cpu: 12, ram: 75, disk: 95, battery: 40, charging: true });
    wrap();
    fireEvent.click(await screen.findByRole("button", { name: "Show system resources" }));
    expect(await screen.findByRole("group", { name: "CPU 12%" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Memory 75%" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Disk used 95%" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Battery 40%" }).textContent).toContain("Charging");
    await waitFor(() => expect(read).toHaveBeenCalled());
  });
});

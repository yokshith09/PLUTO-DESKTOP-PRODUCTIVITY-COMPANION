import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ipc } from "@/ipc";
import { batteryLevel, loadLevel, ResourcesBadge } from "./ResourcesBadge";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const wrap = (n: React.ReactNode) => render(<QueryClientProvider client={new QueryClient()}>{n}</QueryClientProvider>);

describe("system resources badge (P5 item 4)", () => {
  it("rates numbers like the core does", () => {
    expect(loadLevel(69)).toBe("ok");
    expect(loadLevel(70)).toBe("busy");
    expect(loadLevel(90)).toBe("high");
    expect(batteryLevel(5, false)).toBe("high");
    expect(batteryLevel(15, false)).toBe("busy");
    expect(batteryLevel(5, true)).toBe("ok");
  });

  it("is off by default and never reads the OS then", async () => {
    vi.spyOn(ipc, "prefsGet").mockResolvedValue(null as never);
    const read = vi.spyOn(ipc, "systemResources");
    wrap(<ResourcesBadge />);
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole("status", { name: "System resources" })).toBeNull();
    expect(read).not.toHaveBeenCalled();
  });

  it("shows the four numbers when on, without a battery on a desktop", async () => {
    vi.spyOn(ipc, "prefsGet").mockResolvedValue(true as never);
    vi.spyOn(ipc, "systemResources").mockResolvedValue({ cpu: 12, ram: 75, disk: 95, battery: null, charging: null });
    wrap(<ResourcesBadge />);
    expect(await screen.findByLabelText("CPU 12%")).toBeTruthy();
    expect(screen.getByLabelText("Memory 75%")).toBeTruthy();
    expect(screen.getByLabelText("Disk used 95%")).toBeTruthy();
    expect(screen.queryByLabelText(/Battery/)).toBeNull();
  });

  it("stops reading while Pluto is hidden", async () => {
    vi.spyOn(ipc, "prefsGet").mockResolvedValue(true as never);
    const read = vi.spyOn(ipc, "systemResources").mockResolvedValue({ cpu: 1, ram: 1, disk: 1, battery: 50, charging: true });
    const vis = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    wrap(<ResourcesBadge />);
    await new Promise((r) => setTimeout(r, 50));
    expect(read).not.toHaveBeenCalled();
    vis.mockReturnValue("visible");
    document.dispatchEvent(new Event("visibilitychange"));
    await waitFor(() => expect(read).toHaveBeenCalled());
    expect(await screen.findByLabelText("Battery, charging, 50%")).toBeTruthy();
  });
});

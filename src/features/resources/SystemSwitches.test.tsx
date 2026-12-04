import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ipc } from "@/ipc";
import { SystemSwitches } from "./SystemSwitches";

vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const wrap = () => render(<QueryClientProvider client={new QueryClient()}><SystemSwitches /></QueryClientProvider>);

describe("Quick controls part 2 (P5b)", () => {
  it("shows the real state and switches Wi-Fi, Bluetooth and the power plan", async () => {
    vi.spyOn(ipc, "controlsGet").mockResolvedValue({ wifi: true, bluetooth: false, brightness: 60, plan: "balanced" });
    const wifi = vi.spyOn(ipc, "controlsSetWifi").mockResolvedValue({ wifi: false, bluetooth: false, brightness: 60, plan: "balanced" });
    const bt = vi.spyOn(ipc, "controlsSetBluetooth").mockResolvedValue({ wifi: false, bluetooth: true, brightness: 60, plan: "balanced" });
    const plan = vi.spyOn(ipc, "controlsSetPlan").mockResolvedValue({ wifi: false, bluetooth: true, brightness: 60, plan: "saver" });
    wrap();
    expect(await screen.findByText("60%")).toBeTruthy();
    await waitFor(() => expect(screen.getByRole("switch", { name: "Wi-Fi" }).getAttribute("aria-checked")).toBe("true"));
    fireEvent.click(screen.getByRole("switch", { name: "Wi-Fi" }));
    await waitFor(() => expect(wifi).toHaveBeenCalledWith(false));
    fireEvent.click(screen.getByRole("switch", { name: "Bluetooth" }));
    await waitFor(() => expect(bt).toHaveBeenCalledWith(true));
    fireEvent.click(screen.getByRole("radio", { name: "Saver" }));
    await waitFor(() => expect(plan).toHaveBeenCalledWith("saver"));
  });

  it("disables what this computer can't do and shows why a switch failed", async () => {
    vi.spyOn(ipc, "controlsGet").mockResolvedValue({ wifi: true, bluetooth: null, brightness: null, plan: null });
    vi.spyOn(ipc, "controlsSetWifi").mockRejectedValue({ kind: "IO", message: "Windows didn't let Pluto switch Wi-Fi." });
    wrap();
    await waitFor(() => expect(screen.getByRole("switch", { name: "Wi-Fi" }).getAttribute("aria-checked")).toBe("true"));
    expect((screen.getByRole("switch", { name: "Bluetooth" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText("—")).toBeTruthy();
    fireEvent.click(screen.getByRole("switch", { name: "Wi-Fi" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Wi-Fi");
  });
});

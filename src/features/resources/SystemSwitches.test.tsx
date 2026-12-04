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
    const wifi = vi.spyOn(ipc, "controlsSetWifi").mockResolvedValue(null);
    const bt = vi.spyOn(ipc, "controlsSetBluetooth").mockResolvedValue(null);
    const plan = vi.spyOn(ipc, "controlsSetPlan").mockResolvedValue(null);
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

  it("moves the switch at once, before the computer answers, and flips back with the reason if refused", async () => {
    vi.spyOn(ipc, "controlsGet").mockResolvedValue({ wifi: true, bluetooth: false, brightness: 60, plan: "balanced" });
    let refuse: (e: unknown) => void = () => undefined;
    vi.spyOn(ipc, "controlsSetBluetooth").mockReturnValue(new Promise((_, no) => { refuse = no; }));
    wrap();
    const bt = await screen.findByRole("switch", { name: "Bluetooth" });
    await waitFor(() => expect((bt as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(bt);
    await waitFor(() => expect(bt.getAttribute("aria-checked")).toBe("true"));
    refuse({ kind: "IO", message: "Windows didn't let Pluto switch Bluetooth." });
    expect((await screen.findByRole("alert")).textContent).toContain("Bluetooth");
    await waitFor(() => expect(bt.getAttribute("aria-checked")).toBe("false"));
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

  it("says it is still reading instead of showing switches off (owner 2026-12-04)", async () => {
    vi.spyOn(ipc, "controlsGet").mockReturnValue(new Promise(() => undefined));
    wrap();
    expect(screen.getByRole("status").textContent).toContain("Reading Wi-Fi");
    expect(screen.queryByRole("switch", { name: "Wi-Fi" })).toBeNull();
  });
});

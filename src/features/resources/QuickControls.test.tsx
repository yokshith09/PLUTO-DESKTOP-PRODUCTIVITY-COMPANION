import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ipc } from "@/ipc";
import { QuickControls } from "./QuickControls";

vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const wrap = () => render(<QueryClientProvider client={new QueryClient()}><QuickControls /></QueryClientProvider>);

describe("Quick controls (P5b)", () => {
  it("shows the real volume, mutes the speakers and the microphone", async () => {
    vi.spyOn(ipc, "volumeGet").mockResolvedValue({ level: 40, muted: false });
    const mute = vi.spyOn(ipc, "volumeMute").mockResolvedValue({ level: 40, muted: true });
    const mic = vi.spyOn(ipc, "micToggle").mockResolvedValue(null);
    wrap();
    expect(await screen.findByText("40%")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Mute speakers" }));
    await waitFor(() => expect(mute).toHaveBeenCalledWith(true));
    expect(await screen.findByRole("button", { name: "Unmute speakers" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Mic" }));
    expect(mic).toHaveBeenCalled();
  });

  it("says so when volume can't be read", async () => {
    vi.spyOn(ipc, "volumeGet").mockRejectedValue(new Error("no"));
    wrap();
    expect(await screen.findByText("Volume can't be read on this computer.")).toBeTruthy();
  });
});

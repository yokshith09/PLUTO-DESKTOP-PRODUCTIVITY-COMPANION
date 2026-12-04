import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ipc } from "@/ipc";
import { ago, ClipboardTile } from "./ClipboardTile";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const wrap = () => render(<QueryClientProvider client={new QueryClient()}><ClipboardTile /></QueryClientProvider>);

describe("Clipboard history tile (P5b)", () => {
  it("is off until turned on, then lists copies to copy back or make a task", async () => {
    let on: unknown = null;
    vi.spyOn(ipc, "prefsGet").mockImplementation(async () => on as never);
    vi.spyOn(ipc, "prefsSet").mockImplementation(async (_k, v) => { on = v; return null as never; });
    const list = vi.spyOn(ipc, "clipboardList").mockResolvedValue({ supported: true, items: [{ id: 7, text: "Book the dentist", at: Date.now() }] });
    const copy = vi.spyOn(ipc, "clipboardCopy").mockResolvedValue(null);
    const task = vi.spyOn(ipc, "taskQuickAdd").mockResolvedValue({} as never);
    wrap();
    expect(list).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: "Turn on clipboard history" }));
    expect(await screen.findByText("Book the dentist")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: 'Copy "Book the dentist"' }));
    await waitFor(() => expect(copy).toHaveBeenCalledWith(7));
    fireEvent.click(screen.getByRole("button", { name: 'Make a task of "Book the dentist"' }));
    await waitFor(() => expect(task).toHaveBeenCalledWith("Book the dentist"));
  });

  it("says when the computer isn't supported", async () => {
    vi.spyOn(ipc, "prefsGet").mockResolvedValue(true as never);
    vi.spyOn(ipc, "clipboardList").mockResolvedValue({ supported: false, items: [] });
    wrap();
    expect(await screen.findByText("Clipboard history works on Windows for now.")).toBeTruthy();
  });

  it("says how long ago", () => {
    expect(ago(1000, 1000)).toBe("just now");
    expect(ago(0, 5 * 60_000)).toBe("5 min ago");
    expect(ago(0, 125 * 60_000)).toBe("2 h ago");
  });
});

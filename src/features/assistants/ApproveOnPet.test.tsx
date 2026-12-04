import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ipc } from "@/ipc";
import { ApproveOnPet } from "./AssistantsPage";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const wrap = () => render(<QueryClientProvider client={new QueryClient()}><ApproveOnPet /></QueryClientProvider>);

describe("Approve Claude Code from the pet switch", () => {
  it("is off by default and turns on", async () => {
    vi.spyOn(ipc, "mcpApprovalsGet").mockResolvedValue({ on: false, available: true });
    const set = vi.spyOn(ipc, "mcpApprovalsSet").mockResolvedValue({ on: true, available: true });
    wrap();
    const sw = screen.getByRole("switch", { name: "Approve Claude Code from the pet" });
    await waitFor(() => expect((sw as HTMLButtonElement).disabled).toBe(false));
    expect(sw.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(sw);
    await waitFor(() => expect(set).toHaveBeenCalledWith(true));
    await waitFor(() => expect(sw.getAttribute("aria-checked")).toBe("true"));
  });

  it("can't be switched on without Claude Code", async () => {
    vi.spyOn(ipc, "mcpApprovalsGet").mockResolvedValue({ on: false, available: false });
    wrap();
    expect(await screen.findByText("Claude Code isn't installed on this computer.")).toBeTruthy();
    expect((screen.getByRole("switch", { name: "Approve Claude Code from the pet" }) as HTMLButtonElement).disabled).toBe(true);
  });
});

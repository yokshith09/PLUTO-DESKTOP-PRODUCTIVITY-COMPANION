import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ipc } from "@/ipc";
import { CalendarGuide, READY } from "./CalendarGuide";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("calendar guide on Tasks (owner 2026-12-03)", () => {
  it("walks through Google, Outlook or Apple, and adds a ready-made calendar in one click", async () => {
    const stored: Record<string, unknown> = {};
    vi.spyOn(ipc, "prefsGet").mockImplementation(async (k: string) => (stored[k] ?? null) as never);
    const set = vi.spyOn(ipc, "prefsSet").mockImplementation(async (k: string, v: unknown) => { stored[k] = v; return null as never; });
    vi.spyOn(ipc, "calendarCheck").mockResolvedValue(12);
    const open = vi.spyOn(ipc, "openUrl").mockResolvedValue(null);
    render(<QueryClientProvider client={new QueryClient()}><CalendarGuide /></QueryClientProvider>);
    expect(await screen.findByRole("tabpanel", { name: "Google Calendar steps" })).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Outlook" }));
    expect(screen.getByRole("tabpanel", { name: "Outlook steps" }).textContent).toContain("Publish a calendar");
    fireEvent.click(screen.getByRole("button", { name: "Open Outlook settings" }));
    expect(open).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: `Add ${READY[0].name}` }));
    await waitFor(() => expect(set).toHaveBeenCalledWith("calendar.feeds", { feeds: [expect.objectContaining({ name: READY[0].name, url: READY[0].url })] }));
  });
});

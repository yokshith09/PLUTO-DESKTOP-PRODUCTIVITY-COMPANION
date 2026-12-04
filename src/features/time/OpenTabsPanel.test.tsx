import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ipc } from "@/ipc";
import { notify } from "@/lib/notify";
import { OpenTabsPanel } from "./OpenTabsPanel";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const renderPanel = (enabled: boolean) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <OpenTabsPanel enabled={enabled} />
    </QueryClientProvider>,
  );

describe("OpenTabsPanel", () => {
  it("asks for permission first when website tracking is off, and never calls the shell", async () => {
    const spy = vi.spyOn(ipc, "petOpenTabs");
    renderPanel(false);
    expect(await screen.findByRole("button", { name: "Turn on app and website time" })).toBeTruthy();
    expect(spy).not.toHaveBeenCalled();
  });

  it("lists live tabs and marks the active one", async () => {
    vi.spyOn(ipc, "petOpenTabs").mockResolvedValue([
      { browser: "Google Chrome", window_index: 0, tab_index: 0, title: "Today", domain: "localhost", active: true },
      { browser: "Google Chrome", window_index: 0, tab_index: 1, title: "GitHub", domain: "github.com", active: false },
    ]);
    renderPanel(true);
    expect(await screen.findByText("Today")).toBeTruthy();
    expect(screen.getByText("GitHub")).toBeTruthy();
    expect(screen.getByText("github.com")).toBeTruthy();
  });

  it("closing a tab calls the shell with its browser and indices, then refreshes the list", async () => {
    const closeSpy = vi.spyOn(ipc, "petCloseTab").mockResolvedValue(true);
    vi.spyOn(ipc, "petOpenTabs")
      .mockResolvedValueOnce([{ browser: "Google Chrome", window_index: 0, tab_index: 2, title: "Stack Overflow", domain: "stackoverflow.com", active: false }])
      .mockResolvedValueOnce([]);
    renderPanel(true);
    const closeButton = await screen.findByRole("button", { name: /Close Stack Overflow/ });
    await act(async () => { closeButton.click(); });
    expect(closeSpy).not.toHaveBeenCalled(); // asks first
    await act(async () => { within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Close" }).click(); });
    expect(closeSpy).toHaveBeenCalledWith("Google Chrome", 0, 2);
    await waitFor(() => expect(screen.queryByText("Stack Overflow")).toBeNull());
  });

  it("an empty live list explains only the front window can be read", async () => {
    vi.spyOn(ipc, "petOpenTabs").mockResolvedValue([]);
    renderPanel(true);
    expect(await screen.findByText(/No browser tabs found/)).toBeTruthy();
  });

  it("copies a report of what Pluto sees, for a bug report", async () => {
    vi.spyOn(ipc, "petOpenTabs").mockResolvedValue([{ browser: "Edge", window_index: 0, tab_index: 0, title: "A", domain: null, active: true }]);
    vi.spyOn(ipc, "petTabsReport").mockResolvedValue("Edge (in front): 8 tab-like controls, 4 counted");
    const write = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText: write }, configurable: true });
    renderPanel(true);
    await act(async () => { (await screen.findByRole("button", { name: "Copy tab report" })).click(); });
    await waitFor(() => expect(write).toHaveBeenCalledWith("Edge (in front): 8 tab-like controls, 4 counted"));
  });

  it("each tab has a visible Close button, not one that only shows on hover", async () => {
    vi.spyOn(ipc, "petOpenTabs").mockResolvedValue([{ browser: "Edge", window_index: 0, tab_index: 0, title: "A", domain: null, active: false }]);
    renderPanel(true);
    const close = await screen.findByRole("button", { name: /Close A/ });
    expect(close.className).not.toContain("opacity-0");
  });

  it("after closing, waits for the browser and reads the list again; says so when the close failed", async () => {
    const list = vi.spyOn(ipc, "petOpenTabs").mockResolvedValue([{ browser: "Edge", window_index: 0, tab_index: 0, title: "A", domain: null, active: false }]);
    const close = vi.spyOn(ipc, "petCloseTab").mockResolvedValue(false);
    const said = vi.spyOn(notify, "error");
    renderPanel(true);
    fireEvent.click(await screen.findByRole("button", { name: /Close A/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Close" }));
    await waitFor(() => expect(close).toHaveBeenCalledWith("Edge", 0, 0));
    const before = list.mock.calls.length;
    await waitFor(() => expect(list.mock.calls.length).toBeGreaterThan(before), { timeout: 2000 });
    expect(said).toHaveBeenCalledWith(expect.stringContaining("Couldn't close that tab"));
  });
});

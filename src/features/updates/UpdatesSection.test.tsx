import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ipc, type UpdateStatus } from "@/ipc";
import { Sidebar } from "@/features/shell/Sidebar";
import { UpdatesSection } from "./UpdatesSection";
import { TOLD_PREF, lastChecked, updateLine, wantsYou } from "./updates";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const status = (s: Partial<UpdateStatus>): UpdateStatus => ({ phase: "idle", current: "0.8.0", version: null, notes: null, percent: null, checked_at: null, error: null, ...s });
const wrap = (s: UpdateStatus, onWhatsNew = () => {}) => {
  vi.spyOn(ipc, "updateStatus").mockResolvedValue(s);
  return render(<QueryClientProvider client={new QueryClient()}><UpdatesSection onWhatsNew={onWhatsNew} /></QueryClientProvider>);
};
const send = (s: UpdateStatus) => act(() => { window.dispatchEvent(new CustomEvent("pluto-update", { detail: s })); });

describe("Settings, Updates (FR-36)", () => {
  it("says updates start later while this build has no key, and offers nothing to press", async () => {
    const news = vi.fn();
    wrap(status({ phase: "off" }), news);
    expect(await screen.findByText("This version does not update itself. New versions are on the website.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Check now" })).toBeNull();
    expect(screen.queryByRole("switch")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show" }));
    expect(news).toHaveBeenCalled();
  });

  it("leaves updating to the Microsoft Store in a Store build", async () => {
    wrap(status({ phase: "store" }));
    expect(await screen.findByText("The Microsoft Store keeps Pluto up to date.")).toBeTruthy();
    expect(screen.queryByRole("switch")).toBeNull();
  });

  it("checks when asked, and says what GitHub sees and how to turn it off", async () => {
    const check = vi.spyOn(ipc, "updateCheck").mockResolvedValue(status({}));
    const set = vi.spyOn(ipc, "settingSet").mockResolvedValue(null);
    wrap(status({}));
    fireEvent.click(await screen.findByRole("button", { name: "Check now" }));
    expect(check).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/GitHub sees your internet address \(IP\)/)).toBeTruthy();
    fireEvent.click(screen.getByRole("switch", { name: "Look for new versions" }));
    await waitFor(() => expect(set).toHaveBeenCalledWith("updates.check", false));
    send(status({ phase: "checking" }));
    expect((await screen.findByRole("button", { name: "Checking" }) as HTMLButtonElement).disabled).toBe(true);
    send(status({ checked_at: Date.now() }));
    expect(await screen.findByText("Pluto 0.8.0 is the newest version")).toBeTruthy();
    send(status({ error: "Couldn't reach GitHub. Pluto will try again later." }));
    expect(await screen.findByText(/Couldn't reach GitHub/)).toBeTruthy();
  });

  it("downloads only after a press, then offers Restart now or Later", async () => {
    const download = vi.spyOn(ipc, "updateDownload").mockResolvedValue(status({}));
    const install = vi.spyOn(ipc, "updateInstall").mockResolvedValue(status({}));
    const pref = vi.spyOn(ipc, "prefsSet").mockResolvedValue(null);
    wrap(status({ phase: "available", version: "0.8.1", notes: "Calmer." }));
    expect(await screen.findByText("Pluto 0.8.1 is out")).toBeTruthy();
    expect(download).not.toHaveBeenCalled();
    // Seen here: the pet won't say it too.
    await waitFor(() => expect(pref).toHaveBeenCalledWith(TOLD_PREF, "0.8.1"));
    fireEvent.click(screen.getByRole("button", { name: "Download" }));
    expect(download).toHaveBeenCalledTimes(1);
    send(status({ phase: "downloading", version: "0.8.1", percent: 42 }));
    expect((await screen.findByRole("progressbar")).getAttribute("aria-valuenow")).toBe("42");
    send(status({ phase: "ready", version: "0.8.1" }));
    expect(await screen.findByText("Pluto 0.8.1 is ready")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Later" }));
    expect(await screen.findByText(/It waits here/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Later" })).toBeNull();
    expect(install).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Restart now" }));
    expect(install).toHaveBeenCalledTimes(1);
  });

  it("shows why a download was thrown away and offers to try again", async () => {
    wrap(status({ phase: "available", version: "0.8.1", error: "The download isn't signed by Pluto's maker, so it was thrown away. Nothing was changed." }));
    expect(await screen.findByText(/thrown away/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });

  it("puts one quiet line in the sidebar that opens Settings", () => {
    const go = vi.fn();
    render(<QueryClientProvider client={new QueryClient()}><Sidebar page="today" counts={{ today: 0, notes: 0, bin: 0 }} onPage={go} isDark={false} onToggleTheme={() => {}} update="Update ready" /></QueryClientProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Update ready" }));
    expect(go).toHaveBeenCalledWith("settings");
  });
});

describe("words", () => {
  it("speaks only when there is something to do", () => {
    expect(updateLine(status({ phase: "ready", version: "0.8.1" }))).toMatch(/^Pluto 0\.8\.1 is ready/);
    expect(updateLine(status({ phase: "available", version: "0.8.1" }))).toMatch(/^Pluto 0\.8\.1 is out/);
    for (const phase of ["off", "store", "idle", "checking", "downloading", "installing"] as const) expect(wantsYou(status({ phase, version: "0.8.1" })), phase).toBe(false);
  });
  it("says when it last looked", () => {
    const now = new Date(2027, 0, 5, 12, 0);
    expect(lastChecked(new Date(2027, 0, 5, 9, 5).getTime(), now)).toMatch(/^today at /);
    expect(lastChecked(new Date(2027, 0, 4, 23, 50).getTime(), now)).toMatch(/^yesterday at /);
    expect(lastChecked(new Date(2027, 0, 1, 9, 0).getTime(), now)).toMatch(/^on /);
  });
});

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CREDIT, GUIDE, HELP_MAIL } from "@/features/guide/content";
import { HelpSection } from "@/features/guide/YourProfile";
import { ipc } from "@/ipc";
import { ANSWERS } from "./answers";
import { HelpPage } from "./HelpPage";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const wrap = (ui: React.ReactNode) => <QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>;
const as = (role: string) => vi.spyOn(ipc, "prefsGet").mockImplementation(async (k: string) => (k === "ui.role" ? role : null) as never);
const search = (words: string) => fireEvent.change(screen.getByRole("searchbox", { name: "Search help" }), { target: { value: words } });

describe("Help page", () => {
  it("has every answer and every how-to, each once, with the student ones only for the student pack", async () => {
    const ids = [...ANSWERS.flatMap((g) => g.items), ...GUIDE].map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(GUIDE.map((g) => g.id)).toEqual(expect.arrayContaining(["tracking", "privacy", "data"]));
    expect(CREDIT).toBe("Built by Swayam Krushi Labs");
    as("general");
    render(wrap(<HelpPage onPage={vi.fn()} onProfile={vi.fn()} />));
    expect(await screen.findByText("The pet has disappeared")).toBeTruthy();
    expect(screen.getByText("Add a task")).toBeTruthy();
    expect(screen.queryByText("Courses and exams")).toBeNull();
    cleanup();
    as("student");
    render(wrap(<HelpPage onPage={vi.fn()} onProfile={vi.fn()} />));
    expect(await screen.findByText("Courses and exams")).toBeTruthy();
  });

  it("searches questions and answers, opens the only match, and says when there is none", () => {
    render(wrap(<HelpPage onPage={vi.fn()} onProfile={vi.fn()} />));
    search("password");
    expect(screen.getByText("I forgot my diary password").closest("details")?.open).toBe(false); // one of several
    expect(screen.queryByText("The pet has disappeared")).toBeNull();
    search("spam");
    expect(screen.getByText("The sign-in code didn't arrive").closest("details")?.open).toBe(true);
    search("zebra");
    expect(screen.getByText(/Nothing here about “zebra”/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Email us" })).toBeTruthy();
  });

  it("an answer opens the page it talks about, or the Profile tab", () => {
    const [onPage, onProfile] = [vi.fn(), vi.fn()];
    render(wrap(<HelpPage onPage={onPage} onProfile={onProfile} />));
    const inside = (q: string) => within(screen.getByText(q).closest("details") as HTMLElement);
    fireEvent.click(inside("My time isn't being counted").getByRole("button", { name: "Open Time" }));
    expect(onPage).toHaveBeenLastCalledWith("time");
    fireEvent.click(inside("Do I need an account?").getByRole("button", { name: "Open Profile" }));
    expect(onProfile).toHaveBeenCalledOnce();
    expect(onPage).toHaveBeenCalledOnce();
  });

  it("an email carries only the version, and the page says what not to send", () => {
    const open = vi.spyOn(ipc, "openUrl").mockResolvedValue(undefined as never);
    render(wrap(<HelpPage onPage={vi.fn()} onProfile={vi.fn()} />));
    fireEvent.click(screen.getByRole("button", { name: "Email us" }));
    expect(open).toHaveBeenCalledExactlyOnceWith(`mailto:${HELP_MAIL}?subject=${encodeURIComponent(`Pluto ${__APP_VERSION__}`)}`);
    expect(screen.getByText(HELP_MAIL)).toBeTruthy();
    expect(screen.getByText("Please don't send")).toBeTruthy();
  });

  it("every name in quotes is a name the app really uses", () => {
    const src = (f: string) => readFileSync(resolve(import.meta.dirname, "../../..", f), "utf8");
    const all = ["src-tauri/src/tray.rs", "src/features/character/CharacterPage.tsx", "src/features/settings/DataSection.tsx", "src/features/settings/protection.tsx", "src/features/time/TrackingSettings.tsx", "src/features/time/TimePage.tsx", "src/features/diary/DiaryPage.tsx"].map(src).join("\n");
    const names = ANSWERS.flatMap((g) => g.items).flatMap((i) => [...i.a.matchAll(/“([^”]+)”/g)].map((m) => m[1] ?? ""));
    expect(names.length).toBeGreaterThan(5);
    for (const n of names) expect(all, n).toContain(n);
  });

  it("Settings, Profile leads here, inside the app", () => {
    const [onHelp, open] = [vi.fn(), vi.spyOn(ipc, "openUrl")];
    render(wrap(<HelpSection onHelp={onHelp} />));
    fireEvent.click(screen.getByRole("button", { name: "Open Help" }));
    expect(onHelp).toHaveBeenCalledOnce();
    expect(open).not.toHaveBeenCalled();
  });
});

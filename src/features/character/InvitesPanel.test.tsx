import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ipc, type Invites } from "@/ipc";
import { INVITES_PREF, InvitesPanel, inviteText, showCode, toNext } from "./InvitesPanel";

beforeEach(async () => { await ipc.prefsSet(INVITES_PREF, false); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const renderPanel = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><InvitesPanel /></QueryClientProvider>,
);
const panel = () => screen.findByRole("region", { name: "Invite a friend" });
const characters = [{ pack: { id: "patch", display_name: "Patch", description: "a raccoon", rows: 9, format: "webp", source: "builtin" as const, reactions: {} }, unlocked: false }];
const open = (over: Partial<NonNullable<Invites["status"]>> = {}): Invites => ({
  phase: "open", characters,
  status: { code: "WXYZ6789", friends: { waiting: 0, active: 1 }, friends_per_reward: 2, invited: "no", credits: 0, unlocked: [], ...over },
});

describe("Invite a friend (ON-0)", () => {
  it("sends nothing until you ask for your code, and then shows it", async () => {
    const look = vi.spyOn(ipc, "invitesLook");
    const status = vi.spyOn(ipc, "invitesStatus").mockResolvedValue(open());
    renderPanel();
    const button = await screen.findByRole("button", { name: "Get my code" });
    expect(look).toHaveBeenCalled();
    expect(status).not.toHaveBeenCalled();
    expect((await panel()).textContent).toContain("nothing about you or your work");
    fireEvent.click(button);
    expect((await screen.findByLabelText("My invite code")).textContent).toBe("WXYZ-6789");
    expect(screen.getByRole("img", { name: "1 of 2 friends for the next character" })).toBeTruthy();
    // Next time the page is shown, the code is simply there.
    cleanup();
    renderPanel();
    expect(await screen.findByLabelText("My invite code")).toBeTruthy();
  });

  it("copies an invitation with the code and where to enter it", async () => {
    await ipc.prefsSet(INVITES_PREF, true);
    vi.spyOn(ipc, "invitesStatus").mockResolvedValue(open());
    const write = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { clipboard: { writeText: write } }));
    renderPanel();
    fireEvent.click(await screen.findByRole("button", { name: "Copy invitation" }));
    expect(write).toHaveBeenCalledWith(inviteText("WXYZ6789"));
    expect(inviteText("WXYZ6789")).toMatch(/WXYZ-6789[\s\S]*Invite a friend[\s\S]*14 days/);
    vi.unstubAllGlobals();
  });

  it("a wrong code says why and stays in the box; a good one is taken", async () => {
    await ipc.prefsSet(INVITES_PREF, true);
    renderPanel();
    const box = await screen.findByLabelText<HTMLInputElement>("A friend invited me");
    fireEvent.change(box, { target: { value: "zzzz-9999" } });
    fireEvent.click(screen.getByRole("button", { name: "Use code" }));
    expect((await screen.findByRole("alert")).textContent).toContain("doesn't exist");
    expect(box.value).toBe("ZZZZ-9999");
    fireEvent.change(box, { target: { value: "abcd-2345" } });
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Use code" }));
    expect(await screen.findByText("A friend invited you")).toBeTruthy();
  });

  it("asks before spending a credit, then the character is yours and can be used", async () => {
    await ipc.prefsSet(INVITES_PREF, true);
    const claim = vi.spyOn(ipc, "invitesClaim");
    renderPanel();
    const names = await screen.findByRole("group", { name: "Characters to unlock" });
    expect(within(names).getAllByRole("button")).toHaveLength(9);
    fireEvent.click(within(names).getByRole("button", { name: /^Patch/ }));
    fireEvent.click(screen.getByRole("button", { name: "Choose" }));
    expect(claim).not.toHaveBeenCalled();
    const sure = await screen.findByRole("alertdialog", { name: /Choose Patch\?/ });
    fireEvent.click(within(sure).getByRole("button", { name: "Choose" }));
    await waitFor(() => expect(claim).toHaveBeenCalledWith("patch"));
    expect(await within(names).findByRole("button", { name: /^Patch.*yours/ })).toBeTruthy();
    expect((await ipc.petsList()).some((p) => p.id === "patch")).toBe(true);
    const set = vi.spyOn(ipc, "settingSet").mockResolvedValue(null as never);
    fireEvent.click(screen.getByRole("button", { name: "Use" }));
    await waitFor(() => expect(set).toHaveBeenCalledWith("pet.pack", "patch"));
  });

  it("says plainly when invites aren't open, offers to try again, and never shows a code it doesn't have", async () => {
    await ipc.prefsSet(INVITES_PREF, true);
    const status = vi.spyOn(ipc, "invitesStatus").mockResolvedValue({ phase: "not_open", status: null, characters });
    renderPanel();
    expect((await screen.findByRole("status")).textContent).toContain("aren't open yet");
    expect(screen.queryByLabelText("My invite code")).toBeNull();
    expect(screen.queryByRole("button", { name: "Choose" })).toBeNull();
    status.mockResolvedValue(open());
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByLabelText("My invite code")).toBeTruthy();
  });

  it("a copy of Pluto without the server's address offers nothing to press", async () => {
    vi.spyOn(ipc, "invitesLook").mockResolvedValue({ phase: "off", status: null, characters });
    renderPanel();
    expect((await screen.findByRole("status")).textContent).toContain("don't work in it");
    expect(screen.queryByRole("button", { name: /Get my code|Try again/ })).toBeNull();
  });

  it("counts towards the next character", () => {
    expect(toNext(0, 2)).toEqual({ have: 0, need: 2 });
    expect(toNext(3, 2)).toEqual({ have: 1, need: 1 });
    expect(toNext(4, 2)).toEqual({ have: 0, need: 2 });
    expect(toNext(1, 0)).toEqual({ have: 0, need: 1 });
    expect(showCode("ABCD2345")).toBe("ABCD-2345");
  });
});

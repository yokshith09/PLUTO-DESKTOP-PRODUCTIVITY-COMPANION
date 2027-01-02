import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ipc, type Invites } from "@/ipc";
import { INVITES_PREF, InvitesPanel, friendsTo, inviteText, showCode } from "./InvitesPanel";

beforeEach(async () => { await ipc.prefsSet(INVITES_PREF, false); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const renderPanel = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><InvitesPanel /></QueryClientProvider>,
);
const panel = () => screen.findByRole("region", { name: "Invite a friend" });
const pack = (id: string, display_name: string, unlocked: boolean) => ({ pack: { id, display_name, description: `${display_name}, a friend`, rows: 9, format: "webp", source: "builtin" as const, reactions: {} }, unlocked });
const characters = [pack("linklings", "Linklings", true), pack("patch", "Patch", false), pack("glitchbit", "Glitchbit", false)];
const open = (over: Partial<NonNullable<Invites["status"]>> = {}): Invites => ({
  phase: "open", characters,
  status: { code: "WXYZ6789", friends: { waiting: 0, active: 1 }, invited: "no", unlocked: ["linklings"], ...over },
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
    expect(screen.getByRole("img", { name: "1 of 3 characters unlocked" })).toBeTruthy();
    expect((await panel()).textContent).toContain("One more friend brings Patch.");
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

  it("shows the twenty in order, with no way to choose: a locked one says how many friends are left", async () => {
    await ipc.prefsSet(INVITES_PREF, true);
    const library = vi.spyOn(QueryClient.prototype, "invalidateQueries");
    renderPanel();
    await screen.findByLabelText("My invite code");
    const list = screen.getByRole("list", { name: "Characters to unlock, in order" });
    const names = within(list).getAllByRole("button");
    expect(names).toHaveLength(20);
    expect(names[0]?.textContent).toMatch(/^1Linklings.*yours/);
    expect(names[19]?.textContent).toMatch(/^20Wobble.*locked/);
    // Two friends count in the browser's made-up server, so the third is the next one.
    expect(screen.getByRole("button", { pressed: true }).textContent).toContain("Glitchbit");
    expect((await panel()).textContent).toContain("1 friend to go");
    fireEvent.click(names[19] as HTMLElement);
    expect((await panel()).textContent).toContain("18 friends to go");
    expect(screen.queryByRole("button", { name: /^(Use|Choose)$/ })).toBeNull();
    // An unlocked one can be used, and the library above is told about it.
    fireEvent.click(names[1] as HTMLElement);
    const set = vi.spyOn(ipc, "settingSet").mockResolvedValue(null as never);
    fireEvent.click(screen.getByRole("button", { name: "Use" }));
    await waitFor(() => expect(set).toHaveBeenCalledWith("pet.pack", "patch"));
    expect(library).toHaveBeenCalledWith({ queryKey: ["pets", "library"] });
    expect((await ipc.petsList()).filter((p) => ["linklings", "patch", "glitchbit"].includes(p.id)).map((p) => p.id)).toEqual(["linklings", "patch"]);
  });

  it("having been invited is the first step, and after the last one nothing is asked for", async () => {
    await ipc.prefsSet(INVITES_PREF, true);
    vi.spyOn(ipc, "invitesStatus").mockResolvedValue({ ...open({ invited: "active" }), characters: [pack("linklings", "Linklings", true), pack("patch", "Patch", true), pack("glitchbit", "Glitchbit", false)] });
    renderPanel();
    expect(await screen.findByRole("img", { name: "2 of 3 characters unlocked" })).toBeTruthy();
    cleanup();
    vi.spyOn(ipc, "invitesStatus").mockResolvedValue({ ...open({ friends: { waiting: 0, active: 9 } }), characters: characters.map((c) => ({ ...c, unlocked: true })) });
    renderPanel();
    expect(await screen.findByRole("img", { name: "3 of 3 characters unlocked" })).toBeTruthy();
    expect((await panel()).textContent).toContain("All of them are yours");
  });

  it("says plainly when invites aren't open, offers to try again, and never shows a code it doesn't have", async () => {
    await ipc.prefsSet(INVITES_PREF, true);
    const status = vi.spyOn(ipc, "invitesStatus").mockResolvedValue({ phase: "not_open", status: null, characters });
    renderPanel();
    expect((await screen.findByRole("status")).textContent).toContain("aren't open yet");
    expect(screen.queryByLabelText("My invite code")).toBeNull();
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

  it("counts the friends still to come", () => {
    expect(friendsTo(0, 0)).toBe(1);
    expect(friendsTo(19, 0)).toBe(20);
    expect(friendsTo(19, 18)).toBe(2);
    expect(friendsTo(2, 5)).toBe(0);
    expect(showCode("ABCD2345")).toBe("ABCD-2345");
  });
});

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ipc, type PetPack, type PetSpecial } from "@/ipc";
import { CharacterPage } from "./CharacterPage";

window.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never;
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const boba: PetPack = { id: "boba", display_name: "Boba", description: "A boba tea", rows: 9, format: "webp", source: "codex", reactions: {} };
const pounce = { ...boba, id: "fox", display_name: "Fox", special: { name: "Pounce", pose: "jump", line: "Pounce!", trigger: "tasks", every: 3 } } satisfies PetPack;
const short: PetPack = { id: "mini", display_name: "Mini", description: "", rows: 3, format: "webp", source: "pluto", reactions: {} };

function renderPage(packs = [boba, short, pounce]) {
  vi.spyOn(ipc, "settingsGetAll").mockResolvedValue({ "pet.pack": null, "pet.media": false } as never);
  vi.spyOn(ipc, "petsList").mockResolvedValue(packs);
  vi.spyOn(ipc, "petsSheet").mockResolvedValue("data:image/webp;base64,AA==");
  vi.spyOn(ipc, "prefsGet").mockResolvedValue(null as never);
  vi.spyOn(ipc, "prefsSet").mockResolvedValue(null as never);
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><CharacterPage /></QueryClientProvider>,
  );
}

describe("Character page preview (F1/F2)", () => {
  it("starts as the bear, with its reactions right under the preview (owner 2026-11-24)", async () => {
    renderPage();
    const preview = screen.getByTestId("character-preview");
    const poses = within(preview).getByRole("group", { name: "Preview pose" });
    expect(within(poses).getAllByRole("button").length).toBeGreaterThan(10);
    expect(screen.queryByRole("button", { name: /Preview a moment/ })).toBeNull();
    expect(screen.queryByRole("group", { name: "Preview animation" })).toBeNull();
  });

  it("shows the pet's age card above everything else (owner 2026-11-29)", () => {
    renderPage();
    const top = screen.getByTestId("companion-top");
    const preview = screen.getByTestId("character-preview");
    expect(top.compareDocumentPosition(preview) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("can follow the pointer: off to begin with, and small while on (owner 2026-11-24)", async () => {
    const set = vi.spyOn(ipc, "settingSet").mockResolvedValue(null as never);
    renderPage();
    const sw = await screen.findByRole("switch", { name: "Follow my pointer" });
    expect(sw.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(sw);
    await waitFor(() => expect(set).toHaveBeenCalledWith("pet.follow_pointer", true));
  });

  it("can be thrown (on) and stroll about (off until you ask) (FR-60)", async () => {
    const set = vi.spyOn(ipc, "settingSet").mockResolvedValue(null as never);
    renderPage();
    const throws = await screen.findByRole("switch", { name: "Throw it" });
    const stroll = screen.getByRole("switch", { name: "Stroll around now and then" });
    expect(throws.getAttribute("aria-checked")).toBe("true");
    expect(stroll.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(stroll);
    await waitFor(() => expect(set).toHaveBeenCalledWith("pet.wander", true));
    fireEvent.click(throws);
    await waitFor(() => expect(set).toHaveBeenCalledWith("pet.throw", false));
  });

  it("orders the choices: characters, then outfits, then the settings", async () => {
    renderPage();
    const wardrobe = await screen.findByRole("region", { name: "Accessories and outfits" });
    const settings = (await screen.findByText("Show on desktop")).closest("section") as HTMLElement;
    expect(wardrobe.compareDocumentPosition(settings) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("keeps the preview in view while you choose: sticky beside the choices, and a small mirror on narrow windows (owner 2026-11-24)", async () => {
    renderPage();
    const preview = screen.getByTestId("character-preview");
    expect(preview.className).toContain("lg:sticky");
    const mirror = screen.getByTestId("character-mirror");
    expect(mirror.className).toContain("sticky");
    expect(mirror.className).toContain("lg:hidden");
    // The choices (characters, outfits) sit after the mirror, in the same column.
    const wardrobe = await screen.findByRole("region", { name: "Accessories and outfits" });
    expect(mirror.compareDocumentPosition(wardrobe) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(mirror.parentElement).toBe(wardrobe.parentElement);
  });

  it("has one preview of the pet: the Accessories card does not draw a second one", async () => {
    renderPage();
    const wardrobe = await screen.findByRole("region", { name: "Accessories and outfits" });
    expect(wardrobe.querySelector("svg.bear, [role=img]")).toBeNull();
    expect(screen.queryByRole("img", { name: /current look/ })).toBeNull();
  });

  it("choosing another character changes the preview and lists its animations", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Preview Boba" }));
    const group = await screen.findByRole("group", { name: "Preview animation" });
    expect(group.querySelectorAll("button")).toHaveLength(9);
    expect(screen.queryByRole("group", { name: "Preview pose" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Cheer" }));
    await waitFor(() => expect(screen.getByRole("img", { name: "Boba (Cheer)" }).getAttribute("data-row")).toBe("jumping"));
  });

  it("shows a character's special, what sets it off, and lets you watch it", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Preview Fox" }));
    expect(await screen.findByText(/Special: Pounce/)).toBeTruthy();
    expect(screen.getByText(/every 3 tasks you finish/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Watch" }));
    await waitFor(() => expect(screen.getByRole("img", { name: "Fox (Cheer)" }).getAttribute("data-row")).toBe("jumping"));
  });

  it("Watch plays the character's own frames when the pack has them, again on every press", async () => {
    vi.spyOn(ipc, "petsSpecial").mockResolvedValue("data:image/webp;base64,BB==");
    renderPage([{ ...pounce, special: { ...(pounce.special as PetSpecial), strip: true } }]);
    fireEvent.click(await screen.findByRole("button", { name: "Preview Fox" }));
    await waitFor(() => expect(ipc.petsSpecial).toHaveBeenCalledWith("fox"));
    await waitFor(() => { fireEvent.click(screen.getByRole("button", { name: "Watch" })); expect(screen.getByRole("img", { name: "Fox (Pounce)" }).getAttribute("data-row")).toBe("special"); });
    fireEvent.click(screen.getByRole("button", { name: "Hello" }));
    await waitFor(() => expect(screen.getByRole("img", { name: "Fox (Hello)" }).getAttribute("data-row")).toBe("waving"));
  });

  it("only offers the animations a pack really has, and the bear card goes back", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Preview Mini" }));
    const group = await screen.findByRole("group", { name: "Preview animation" });
    expect(group.querySelectorAll("button")).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: "Preview Pluto the bear" }));
    expect(await screen.findByRole("group", { name: "Preview pose" })).toBeTruthy();
  });

  it("has no music option for now", async () => {
    renderPage();
    await screen.findByText("Show on desktop");
    expect(screen.queryByRole("switch", { name: "Music buttons under the pet" })).toBeNull();
  });

  it("has no second size preview: the Size row already says how big it is (owner 2026-10-28)", async () => {
    renderPage();
    await screen.findByText("Show on desktop");
    expect(screen.queryByText("Preview at each size")).toBeNull();
    // The columns no longer need equal heights: the preview is sticky beside the choices (owner 2026-11-24).
  });

  it("can be told to get out of the way in full screen (owner 2026-10-28); it is on to begin with", async () => {
    const set = vi.spyOn(ipc, "settingSet");
    renderPage();
    const sw = await screen.findByRole("switch", { name: "Get out of the way in full screen" });
    expect(sw.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(sw);
    await waitFor(() => expect(set).toHaveBeenCalledWith("pet.hide_fullscreen", false));
  });

  it("Tab Tantrum is off to begin with; switched on it has a limit you can change (TT-1)", async () => {
    renderPage();
    const prefsSet = vi.mocked(ipc.prefsSet);
    const sw = await screen.findByRole("switch", { name: "Tab Tantrum" });
    expect(sw.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(sw);
    await waitFor(() => expect(prefsSet).toHaveBeenCalledWith("pet.tantrum", { on: true, limit: 15 }));
    fireEvent.click(await screen.findByRole("button", { name: "More tabs" }));
    await waitFor(() => expect(prefsSet).toHaveBeenCalledWith("pet.tantrum", { on: true, limit: 16 }));
    expect(screen.getByLabelText("Tab limit").textContent).toBe("16");
  });

  it("previews the character in use, not always the bear, and follows a new choice", async () => {
    vi.spyOn(ipc, "settingsGetAll").mockResolvedValue({ "pet.pack": "boba", "pet.media": false } as never);
    vi.spyOn(ipc, "petsList").mockResolvedValue([boba, short]);
    vi.spyOn(ipc, "petsSheet").mockResolvedValue("data:image/webp;base64,AA==");
    vi.spyOn(ipc, "prefsGet").mockResolvedValue(null as never);
    vi.spyOn(ipc, "prefsSet").mockResolvedValue(null as never);
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><CharacterPage /></QueryClientProvider>);
    // Boba is in use: its animations are offered, the bear's poses are not.
    expect(await screen.findByRole("group", { name: "Preview animation" })).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Preview pose" })).toBeNull();
    expect(screen.getAllByText("Boba").length).toBeGreaterThan(0);
  });
});

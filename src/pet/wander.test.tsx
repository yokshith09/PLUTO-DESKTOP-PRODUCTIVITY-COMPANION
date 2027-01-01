import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ipc } from "@/ipc";
import { PetApp } from "./PetApp";
import { REST_MAX_MS, REST_MIN_MS, restFor } from "./wander";

vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
beforeAll(() => { window.PointerEvent ??= class extends MouseEvent {} as never; });
let less = false;
beforeEach(() => {
  less = false;
  window.matchMedia = ((q: string) => ({ matches: less && q.includes("reduced-motion"), media: q, addEventListener() {}, removeEventListener() {} })) as never;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

const renderPet = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><PetApp /></QueryClientProvider>,
);
const bear = () => screen.getByRole("button", { name: /^Pluto\./ });
const motion = (m: string) => act(() => { window.dispatchEvent(new CustomEvent("pluto-pet-motion", { detail: m })); });
const drag = () => {
  fireEvent.pointerDown(bear(), { button: 0, buttons: 1, screenX: 10, screenY: 10 });
  fireEvent.pointerMove(bear(), { buttons: 1, screenX: 40, screenY: 40 });
};
const withSettings = async (change: Record<string, unknown>) => {
  const all = await ipc.settingsGetAll();
  vi.spyOn(ipc, "settingsGetAll").mockResolvedValue({ ...all, ...change });
};

describe("throwing the pet (FR-60)", () => {
  it("tells the shell it may throw, unless that is off or less motion is asked for", async () => {
    const grab = vi.spyOn(ipc, "petGrab").mockResolvedValue(null);
    renderPet();
    await act(async () => { await Promise.resolve(); });
    drag();
    expect(grab).toHaveBeenLastCalledWith(true);
    cleanup();
    less = true;
    renderPet();
    drag();
    expect(grab).toHaveBeenLastCalledWith(false);
    cleanup();
    less = false;
    await withSettings({ "pet.throw": false });
    renderPet();
    await waitFor(() => { drag(); fireEvent.pointerMove(bear(), { buttons: 0 }); expect(grab).toHaveBeenLastCalledWith(false); });
  });

  it("jumps through the air, and the window is laid out again only when it has landed", async () => {
    vi.spyOn(ipc, "petDrop").mockResolvedValue(true);
    const hover = vi.spyOn(ipc, "petHover");
    renderPet();
    await waitFor(() => expect(hover).toHaveBeenCalled());
    drag();
    motion("fly");
    hover.mockClear();
    fireEvent.pointerMove(bear(), { buttons: 0, screenX: 60, screenY: 60 });
    expect(screen.getByRole("img", { name: "Pluto the bear (jump)" })).toBeTruthy();
    await new Promise((r) => setTimeout(r, 50));
    expect(hover).not.toHaveBeenCalled();
    motion("land");
    await waitFor(() => expect(hover).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("img", { name: "Pluto the bear (jump)" })).toBeNull();
  });

  it("waits for the shell when it watched the button, but not forever", async () => {
    vi.spyOn(ipc, "petDrop").mockResolvedValue(true);
    const hover = vi.spyOn(ipc, "petHover");
    renderPet();
    await waitFor(() => expect(hover).toHaveBeenCalled());
    drag();
    hover.mockClear();
    fireEvent.pointerMove(bear(), { buttons: 0, screenX: 40, screenY: 40 });
    await new Promise((r) => setTimeout(r, 100));
    expect(hover).not.toHaveBeenCalled();
    await waitFor(() => expect(hover).toHaveBeenCalled(), { timeout: 1500 });
  });

  it("is caught by pressing on it", async () => {
    const still = vi.spyOn(ipc, "petStill").mockResolvedValue(null);
    renderPet();
    motion("fly");
    fireEvent.mouseEnter(bear());
    expect(still).not.toHaveBeenCalled();
    fireEvent.pointerDown(bear(), { button: 0, buttons: 1 });
    expect(still).toHaveBeenCalled();
  });
});

describe("strolling (FR-60)", () => {
  it("rests between 25 and 75 seconds", () => {
    expect(restFor(0)).toBe(REST_MIN_MS);
    expect(restFor(1)).toBe(REST_MAX_MS);
    expect(restFor(7)).toBe(REST_MAX_MS);
  });

  const start = async (change: Record<string, unknown>) => {
    await withSettings(change);
    const stroll = vi.spyOn(ipc, "petStroll").mockResolvedValue(false);
    vi.useFakeTimers();
    renderPet();
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    return stroll;
  };
  const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

  it("does not stroll unless you switch it on", async () => {
    const stroll = await start({});
    await pass(5 * 60_000);
    expect(stroll).not.toHaveBeenCalled();
  });

  it("strolls when it is on, and rests before the next one", async () => {
    const stroll = await start({ "pet.wander": true });
    await pass(20_000);
    expect(stroll).not.toHaveBeenCalled();
    await pass(REST_MAX_MS);
    expect(stroll).toHaveBeenCalled();
    const roll = stroll.mock.calls[0]?.[0] ?? -1;
    expect(roll).toBeGreaterThanOrEqual(0);
    expect(roll).toBeLessThanOrEqual(1);
  });

  it("stays put while you point at it, while it follows the pointer, and with less motion", async () => {
    const stroll = await start({ "pet.wander": true });
    fireEvent.mouseEnter(bear());
    await pass(5 * 60_000);
    expect(stroll).not.toHaveBeenCalled();
    cleanup();
    await start({ "pet.wander": true, "pet.follow_pointer": true });
    await pass(5 * 60_000);
    cleanup();
    less = true;
    await start({ "pet.wander": true });
    await pass(5 * 60_000);
    expect(ipc.petStroll).not.toHaveBeenCalled();
  });

  it("walks the way it goes, and stops when you reach for it", async () => {
    const still = vi.spyOn(ipc, "petStill").mockResolvedValue(null);
    renderPet();
    motion("walk-left");
    expect(screen.getByRole("img", { name: /^Pluto the bear/ }).closest(".-scale-x-100") ?? document.querySelector(".-scale-x-100")).toBeTruthy();
    motion("walk-right");
    expect(document.querySelector(".-scale-x-100")).toBeNull();
    fireEvent.mouseEnter(bear());
    expect(still).toHaveBeenCalledTimes(1);
    motion("rest");
    fireEvent.mouseLeave(bear());
    fireEvent.mouseEnter(bear());
    expect(still).toHaveBeenCalledTimes(1);
  });
});

// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const say = vi.hoisted(() => vi.fn());
vi.mock("@/ipc", async (orig) => ({ ...(await orig<typeof import("@/ipc")>()), petSay: say }));
import { ipc } from "@/ipc";
import { ProtectionRow, SAVED_PREF, TOLD_PREF, useRecoveryKeyHint } from "./protection";

const on = { encrypted: true, reason: "", plain_copies: 0, id: "aabbccdd" };
let prefs: Record<string, unknown>;
const wrap = (ui: React.ReactNode) => <QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>;

beforeEach(() => {
  prefs = {};
  say.mockReset();
  vi.spyOn(ipc, "prefsGet").mockImplementation((k: string) => Promise.resolve((prefs[k] ?? null) as never));
  vi.spyOn(ipc, "prefsSet").mockImplementation((k: string, v: unknown) => { prefs[k] = v; return Promise.resolve(undefined as never); });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe("encrypted data", () => {
  it("asks for the recovery key until it is saved, for this database", async () => {
    prefs[SAVED_PREF] = "another1"; // came with an import from another computer
    vi.spyOn(ipc, "dataProtection").mockResolvedValue(on);
    const save = vi.spyOn(ipc, "dataRecoverySave").mockResolvedValue(false);
    render(wrap(<ProtectionRow />));
    fireEvent.click(await screen.findByRole("button", { name: "Save recovery key…" }));
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    expect(prefs[SAVED_PREF], "a cancelled dialog saves nothing").toBe("another1");
    save.mockResolvedValue(true);
    fireEvent.click(screen.getByRole("button", { name: "Save recovery key…" }));
    expect(await screen.findByRole("button", { name: "Save again…" })).toBeTruthy();
    expect(prefs[SAVED_PREF]).toBe("aabbccdd");
  });

  it("says plainly when it isn't encrypted, and why", async () => {
    vi.spyOn(ipc, "dataProtection").mockResolvedValue({ encrypted: false, reason: "Because of this.", plain_copies: 0, id: "" });
    render(wrap(<ProtectionRow />));
    expect(await screen.findByText("Not encrypted")).toBeTruthy();
    expect(screen.getByText("Because of this.")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("the pet mentions it once, not during the welcome, and not when the key is saved", async () => {
    vi.useFakeTimers();
    vi.spyOn(ipc, "dataProtection").mockResolvedValue(on);
    const Hint = ({ ready }: { ready: boolean }) => { useRecoveryKeyHint(ready); return null; };
    // Twice: the first lets the answers arrive, the second is the wait itself.
    const pass = async () => { for (const ms of [1000, 20_000]) await act(() => vi.advanceTimersByTimeAsync(ms)); };
    const first = render(wrap(<Hint ready={false} />));
    await pass();
    expect(say).not.toHaveBeenCalled();
    first.unmount();
    const second = render(wrap(<Hint ready />));
    await pass();
    expect(say).toHaveBeenCalledOnce();
    expect(prefs[TOLD_PREF]).toBe("aabbccdd");
    second.unmount();
    render(wrap(<Hint ready />));
    await pass();
    expect(say).toHaveBeenCalledOnce();
  });
});

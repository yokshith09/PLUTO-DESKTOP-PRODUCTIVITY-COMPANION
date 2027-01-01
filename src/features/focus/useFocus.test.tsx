import { afterEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { useFocus, useFocusLength } from "@/hooks/useFocus";
import { ipc, type FocusSession } from "@/ipc";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("focus length", () => {
  it("keeps the length picked while the saved one is still being read", async () => {
    let answer: (v: unknown) => void = () => undefined;
    vi.spyOn(ipc, "prefsGet").mockImplementation(() => new Promise((r) => { answer = r as typeof answer; }));
    const saved = vi.spyOn(ipc, "prefsSet").mockResolvedValue(undefined as never);
    const client = new QueryClient();
    const { result } = renderHook(() => useFocusLength(), { wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> });
    await act(() => result.current.set(20));
    await act(async () => { answer(25); await Promise.resolve(); });
    await waitFor(() => expect(client.isFetching()).toBe(0));
    expect(result.current.minutes).toBe(20);
    expect(saved).toHaveBeenCalledWith("ui.focus_minutes", 20);
  });

  it("shows the session started while the first read was still on its way", async () => {
    const now = Date.now();
    const session = { id: "s", kind: "FOCUS", label: null, task_id: null, started_at: now, planned_ms: 1_500_000, paused_at: null, paused_ms: 0 } as unknown as FocusSession;
    let first: (v: FocusSession | null) => void = () => undefined;
    vi.spyOn(ipc, "focusCurrent").mockImplementationOnce(() => new Promise((r) => { first = r; })).mockResolvedValue(session);
    vi.spyOn(ipc, "focusStart").mockResolvedValue(session as never);
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: false } } });
    const { result } = renderHook(() => useFocus(), { wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> });
    await act(async () => { const started = result.current.start("FOCUS", 25); await Promise.resolve(); setTimeout(() => first(null), 20); await started; });
    await waitFor(() => expect(result.current.session?.id).toBe("s"));
  });
});

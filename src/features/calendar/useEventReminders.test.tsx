import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const info = vi.fn();
const openUrl = vi.fn();
vi.mock("@/lib/notify", () => ({ notify: { info: (...a: unknown[]) => info(...a) } }));
vi.mock("@/ipc", () => ({ ipc: { openUrl: (u: string) => openUrl(u) } }));
const now = Date.now();
vi.mock("./useCalendar", async (orig) => ({
  ...(await orig<typeof import("./useCalendar")>()),
  useCalendarEvents: () => ({
    events: [
      { id: "s", title: "Stand-up", start: now + 4 * 60_000, end: now + 19 * 60_000, all_day: false, location: null, join_url: "https://meet.google.com/abc", calendar: "Work" },
      { id: "l", title: "Lunch", start: now + 3 * 60 * 60_000, end: now + 4 * 60 * 60_000, all_day: false, location: "Cafe", join_url: null, calendar: "Work" },
    ],
    problems: [],
  }),
}));

afterEach(() => vi.clearAllMocks());

describe("event reminders", () => {
  it("say the meeting starting soon once, with a Join button that opens its link", async () => {
    const { useEventReminders } = await import("./useEventReminders");
    const { rerender } = renderHook(() => useEventReminders());
    rerender();
    expect(info).toHaveBeenCalledTimes(1);
    const [text, opts] = info.mock.calls[0] as [string, { action: { label: string; onClick: () => void } }];
    expect(text).toBe("Stand-up in 4 min");
    expect(opts.action.label).toBe("Join");
    opts.action.onClick();
    expect(openUrl).toHaveBeenCalledWith("https://meet.google.com/abc");
  });
});

import { describe, expect, it } from "vitest";
import { cleanFeeds, dueSoon, feedName, feedUrl } from "./useCalendar";
import type { CalEvent } from "@/ipc";

const ev = (id: string, startInMin: number, allDay = false): CalEvent => ({ id, title: id, start: 1_000_000 + startInMin * 60_000, end: 1_000_000 + (startInMin + 15) * 60_000, all_day: allDay, location: null, join_url: null, calendar: "Work" });

describe("calendar links", () => {
  it("accepts https and webcal links only", () => {
    expect(feedUrl(" webcal://p01-calendars.icloud.com/published/2/abc ")).toBe("https://p01-calendars.icloud.com/published/2/abc");
    expect(feedUrl("https://calendar.google.com/calendar/ical/x/basic.ics")).toBe("https://calendar.google.com/calendar/ical/x/basic.ics");
    for (const bad of ["http://x.y/c.ics", "calendar.google.com", "", "https://", "javascript:alert(1)"]) expect(feedUrl(bad)).toBeNull();
  });

  it("names a calendar after where it comes from", () => {
    expect(feedName("https://calendar.google.com/x")).toBe("Google Calendar");
    expect(feedName("https://outlook.office365.com/owa/calendar/x")).toBe("Outlook");
    expect(feedName("https://p01-calendars.icloud.com/x")).toBe("Apple Calendar");
    expect(feedName("https://example.com/x.ics")).toBe("Calendar");
  });

  it("keeps only well-formed feeds", () => {
    expect(cleanFeeds({ feeds: [{ id: "a", name: " ", url: "https://x" }, { id: "", url: "https://y" }, "junk"] })).toEqual({ feeds: [{ id: "a", name: "Calendar", url: "https://x" }] });
    expect(cleanFeeds(null)).toEqual({ feeds: [] });
  });
});

describe("5-minute reminders", () => {
  it("announce timed events starting within 5 minutes, once, and never all-day ones", () => {
    const now = 1_000_000;
    const events = [ev("in3", 3), ev("in5", 5), ev("in6", 6), ev("past", -1), ev("allday", 2, true)];
    expect(dueSoon(events, now, new Set()).map((e) => e.id)).toEqual(["in3", "in5"]);
    expect(dueSoon(events, now, new Set(["in3"])).map((e) => e.id)).toEqual(["in5"]);
  });
});

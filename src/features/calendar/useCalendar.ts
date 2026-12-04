import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ipc } from "@/ipc";
import type { CalEvent, CalendarView } from "@/ipc";

/** Calendar feeds (P5 item 3), as stored in `calendar.feeds`; the shell reads the same setting. */
export interface Feed { id: string; name: string; url: string }
export interface Feeds { feeds: Feed[] }
export const FEEDS_PREF = "calendar.feeds";
const FEEDS_KEY = ["prefs", FEEDS_PREF] as const;

export function cleanFeeds(raw: unknown): Feeds {
  const list = raw && typeof raw === "object" && Array.isArray((raw as Feeds).feeds) ? (raw as Feeds).feeds : [];
  return { feeds: list.filter((f) => f && typeof f.id === "string" && typeof f.url === "string" && f.id && f.url).map((f) => ({ id: f.id, name: typeof f.name === "string" && f.name.trim() ? f.name.trim() : "Calendar", url: f.url })) };
}

/** `webcal://` → `https://`; anything that isn't https is refused (same rule as the shell). */
export function feedUrl(typed: string): string | null {
  const t = typed.trim();
  const fixed = /^webcal:\/\//i.test(t) ? `https://${t.slice(9)}` : t;
  return /^https:\/\/\S{5,}$/i.test(fixed) ? fixed : null;
}

/** A guess at a name from the link: "Google", "Outlook", "Apple" or "Calendar". */
export function feedName(url: string): string {
  if (/google\.com/i.test(url)) return "Google Calendar";
  if (/outlook|office365|live\.com/i.test(url)) return "Outlook";
  if (/icloud\.com/i.test(url)) return "Apple Calendar";
  return "Calendar";
}

export function useFeeds() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: FEEDS_KEY, queryFn: async () => cleanFeeds(await ipc.prefsGet(FEEDS_PREF)) });
  const save = async (next: Feeds) => {
    qc.setQueryData(FEEDS_KEY, next);
    await ipc.prefsSet(FEEDS_PREF, next);
    await qc.invalidateQueries({ queryKey: ["calendar"] });
  };
  return { feeds: data ?? { feeds: [] }, save };
}

const DAY = 86_400_000;
const EMPTY: CalendarView = { events: [], problems: [] };

/** Events from `fromDay`'s midnight (today if not given) for `days` days, refreshed every 10 minutes. */
export function useCalendarEvents(days = 7, fromDay?: Date) {
  const { feeds } = useFeeds();
  const start = fromDay ? new Date(fromDay) : new Date();
  start.setHours(0, 0, 0, 0);
  const from = start.getTime();
  const q = useQuery({
    queryKey: ["calendar", from, days, feeds.feeds.map((f) => f.url).join("|")],
    queryFn: () => ipc.calendarEvents(from, from + days * DAY),
    enabled: feeds.feeds.length > 0,
    refetchInterval: 10 * 60_000,
    staleTime: 5 * 60_000,
  });
  return feeds.feeds.length ? (q.data ?? EMPTY) : EMPTY;
}

/** Events starting within `minutes` from `now` that haven't been announced yet. */
export function dueSoon(events: CalEvent[], now: number, announced: Set<string>, minutes = 5): CalEvent[] {
  return events.filter((e) => !e.all_day && !announced.has(e.id) && e.start > now && e.start - now <= minutes * 60_000);
}

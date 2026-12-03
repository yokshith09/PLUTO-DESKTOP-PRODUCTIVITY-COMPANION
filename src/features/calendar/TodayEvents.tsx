import { Video } from "lucide-react";
import { ipc, type CalEvent } from "@/ipc";
import { useCalendarEvents } from "./useCalendar";

/** Today's calendar events still to come (and all-day ones), earliest first: pure, tested on its own. */
export function todaysEvents(events: CalEvent[], now: number): CalEvent[] {
  const end = new Date(now);
  end.setHours(24, 0, 0, 0);
  return events
    .filter((e) => e.start < end.getTime() && (e.all_day ? e.end > now : e.end > now))
    .sort((a, b) => Number(b.all_day) - Number(a.all_day) || a.start - b.start);
}

const time = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

/** On the Today tile: what's on your calendar for the rest of today, with Join (P5 item 3 follow-up). */
export function TodayEvents() {
  const { events } = useCalendarEvents(1);
  const list = todaysEvents(events, Date.now());
  if (!list.length) return null;
  return (
    <section aria-label="Calendar today" className="mb-3 space-y-1 px-2">
      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Calendar</p>
      <ul className="space-y-1">
        {list.map((e) => (
          <li key={e.id} className="flex items-center gap-2 rounded-md bg-sky-500/10 px-2.5 py-1.5 text-[13px]">
            <span className="w-16 shrink-0 text-xs tabular-nums text-sky-700 dark:text-sky-300">{e.all_day ? "All day" : time(e.start)}</span>
            <span className="min-w-0 flex-1 truncate" title={e.calendar}>{e.title}</span>
            {e.join_url && (
              <button type="button" onClick={() => void ipc.openUrl(e.join_url ?? "")} aria-label={`Join ${e.title}`}
                className="flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium text-sky-700 outline-none hover:bg-sky-500/15 focus-visible:ring-2 focus-visible:ring-ring dark:text-sky-300">
                <Video className="size-3.5" />Join
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

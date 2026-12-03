import { useState } from "react";
import { AlertTriangle, CalendarPlus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmAction } from "@/components/ConfirmAction";
import { errorMessage, ipc } from "@/ipc";
import { notify } from "@/lib/notify";
import { feedName, feedUrl, useCalendarEvents, useFeeds } from "./useCalendar";

/**
 * Settings → Calendar (P5 item 3, FR-74): paste a calendar's secret iCal link. Pluto reads it
 * every 10 minutes, shows the events in the week view and says "Stand-up in 5 min" with Join.
 * Read-only; the link stays on this computer.
 */
export function CalendarFeedsPanel({ intro = true }: { intro?: boolean } = {}) {
  const { feeds, save } = useFeeds();
  const { problems } = useCalendarEvents(7);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);

  const add = async () => {
    const link = feedUrl(url);
    if (!link) return notify.error("That isn't a calendar link.", { description: "It starts with https:// or webcal:// and usually ends in .ics." });
    if (feeds.feeds.some((f) => f.url === link)) return notify.info("That calendar is already added.");
    setBusy(true);
    try {
      const n = await ipc.calendarCheck(link);
      const name = feedName(link);
      await save({ feeds: [...feeds.feeds, { id: `cal-${Date.now().toString(36)}`, name, url: link }] });
      setUrl("");
      notify.success(`Added ${name}`, { description: n ? `${n} events in the next 30 days.` : "No events in the next 30 days yet." });
    } catch (error) {
      notify.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3 py-3.5">
      {intro && <p className="text-[13px] text-muted-foreground">
        See your meetings and classes in Pluto, and get a reminder 5 minutes before, with a Join button for Meet, Zoom or Teams. Paste your calendar's <b className="font-medium text-foreground">secret address in iCal format</b>: in Google Calendar it is under Settings → your calendar → Integrate calendar; in Outlook, Settings → Shared calendars → Publish a calendar. Pluto only reads it, and the link stays on this computer. Keep it private: anyone with the link can see your calendar.
      </p>}
      {feeds.feeds.length > 0 && (
        <ul className="divide-y rounded-md border" aria-label="Calendars">
          {feeds.feeds.map((f) => {
            const problem = problems.find((p) => p.calendar === f.name);
            return (
              <li key={f.id} className="flex items-center gap-2 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium">{f.name}</p>
                  {problem ? (
                    <p className="flex items-center gap-1 text-xs text-destructive"><AlertTriangle className="size-3 shrink-0" />{problem.message}</p>
                  ) : (
                    <p className="truncate text-xs text-muted-foreground">{f.url.replace(/^https:\/\//, "").slice(0, 48)}…</p>
                  )}
                </div>
                <ConfirmAction message={`Remove ${f.name} from Pluto? Your calendar itself isn't changed.`} verb="Remove" onConfirm={() => void save({ feeds: feeds.feeds.filter((x) => x.id !== f.id) })}>
                  <Button size="sm" variant="ghost" aria-label={`Remove ${f.name}`}><Trash2 className="size-3.5" /></Button>
                </ConfirmAction>
              </li>
            );
          })}
        </ul>
      )}
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void add(); }}>
        <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://calendar.google.com/calendar/ical/…/basic.ics" aria-label="Calendar link" type="password" autoComplete="off" />
        <Button type="submit" size="sm" disabled={busy || !url.trim()}><CalendarPlus className="size-3.5" />{busy ? "Checking…" : "Add"}</Button>
      </form>
    </div>
  );
}

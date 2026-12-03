import { useState } from "react";
import { CalendarPlus, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Panel } from "@/features/shell/PageHeader";
import { errorMessage, ipc } from "@/ipc";
import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";
import { CalendarFeedsPanel } from "./CalendarFeedsPanel";
import { useFeeds } from "./useCalendar";

/** Step-by-step for each calendar app (owner 2026-12-03: "guide users to bring in the calendar link"). */
export const GUIDES = {
  google: {
    name: "Google Calendar",
    open: "https://calendar.google.com/calendar/r/settings",
    steps: [
      "Open Google Calendar's settings (button below) on a computer.",
      "On the left, under \"Settings for my calendars\", click your calendar.",
      "Scroll to \"Integrate calendar\" and copy \"Secret address in iCal format\".",
      "Paste it below and press Add.",
    ],
  },
  outlook: {
    name: "Outlook",
    open: "https://outlook.live.com/calendar/0/options/calendar/SharedCalendars",
    steps: [
      "Open Outlook's shared calendars settings (button below).",
      "Under \"Publish a calendar\", choose your calendar and \"Can view all details\", then Publish.",
      "Copy the ICS link.",
      "Paste it below and press Add.",
    ],
  },
  apple: {
    name: "Apple iCloud",
    open: "https://www.icloud.com/calendar/",
    steps: [
      "Open iCloud Calendar (button below) and sign in.",
      "Click the share icon next to your calendar and turn on \"Public Calendar\".",
      "Copy the webcal:// link.",
      "Paste it below and press Add.",
    ],
  },
} as const;
type Provider = keyof typeof GUIDES;

/** Ready-made calendars anyone can add in one click (public, no sign-in). */
export const READY = [
  { name: "Holidays in India", url: "https://calendar.google.com/calendar/ical/en.indian%23holiday%40group.v.calendar.google.com/public/basic.ics" },
] as const;

/** Tasks page: connect a calendar, guided; the events show in the week above. */
export function CalendarGuide() {
  const { feeds, save } = useFeeds();
  const [provider, setProvider] = useState<Provider>("google");
  const [open, setOpen] = useState(false);
  const guide = GUIDES[provider];
  const has = feeds.feeds.length > 0;
  const addReady = async (r: (typeof READY)[number]) => {
    if (feeds.feeds.some((f) => f.url === r.url)) return notify.info(`${r.name} is already added.`);
    try {
      await ipc.calendarCheck(r.url);
      await save({ feeds: [...feeds.feeds, { id: `cal-${Date.now().toString(36)}`, name: r.name, url: r.url }] });
      notify.success(`Added ${r.name}`);
    } catch (e) {
      notify.error(errorMessage(e));
    }
  };
  return (
    <Panel className="p-5">
      <div className="flex flex-wrap items-center gap-2">
        <CalendarPlus className="size-4 text-primary" />
        <h2 className="text-[15px] font-semibold">{has ? "Your calendars" : "Connect your calendar"}</h2>
        {has && <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setOpen((o) => !o)} aria-expanded={open}>{open ? "Hide" : "Add another"}</Button>}
      </div>
      <p className="mt-1 text-[13px] text-muted-foreground">Meetings and classes from your calendar show in the week above, on Today, and the pet reminds you 5 minutes before with Join. Read-only; the link stays on this computer.</p>
      {(!has || open) && (
        <div className="mt-4 space-y-3">
          <div role="tablist" aria-label="Calendar app" className="flex flex-wrap gap-1.5">
            {(Object.keys(GUIDES) as Provider[]).map((p) => (
              <button key={p} type="button" role="tab" aria-selected={provider === p} onClick={() => setProvider(p)}
                className={cn("h-8 rounded-md border px-3 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-ring", provider === p ? "border-primary bg-primary/10 font-medium" : "hover:bg-accent")}>
                {GUIDES[p].name}
              </button>
            ))}
          </div>
          <ol role="tabpanel" aria-label={`${guide.name} steps`} className="list-decimal space-y-1 pl-5 text-[13px]">
            {guide.steps.map((s) => <li key={s}>{s}</li>)}
          </ol>
          <Button size="sm" variant="outline" onClick={() => void ipc.openUrl(guide.open)}><ExternalLink className="size-3.5" />Open {guide.name} settings</Button>
          <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-muted/40 p-3 text-[13px]">
            <span className="text-muted-foreground">Or start with a ready-made calendar:</span>
            {READY.map((r) => <Button key={r.url} size="sm" variant="secondary" onClick={() => void addReady(r)}>Add {r.name}</Button>)}
          </div>
        </div>
      )}
      <CalendarFeedsPanel intro={false} />
      <p className="text-xs text-muted-foreground">Keep the link private: anyone with it can see your calendar.</p>
    </Panel>
  );
}

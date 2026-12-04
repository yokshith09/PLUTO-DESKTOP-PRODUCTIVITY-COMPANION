import { useMemo, useState } from "react";
import { Bell, CalendarDays, ChevronLeft, ChevronRight, Video } from "lucide-react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useCalendarEvents } from "./useCalendar";
import { Tile } from "@/features/shell/PageHeader";
import { useAllTasks, useReminders } from "@/hooks/usePluto";
import { parseYmd, ymd } from "@/lib/dates";
import { cn } from "@/lib/utils";

type Kind = "task" | "reminder" | "deadline" | "event";
interface Item { id: string; title: string; kind: Kind; at: number; done: boolean; taskId?: string; allDay?: boolean; join?: string | null }

const DOT: Record<Kind, string> = { task: "bg-foreground/40", reminder: "bg-primary", deadline: "bg-destructive", event: "bg-sky-500" };
const MAX_PER_DAY = 3;
const EDGE: Record<Kind, string> = { task: "border-foreground/30", reminder: "border-primary", deadline: "border-destructive", event: "border-sky-500" };

export type Span = "week" | "month";
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

/**
 * The days shown: 7 days from today moved by `offset` days (a week per arrow press), or the calendar month `offset` months
 * from this one laid out from Sunday (owner 2026-12-04: 7-day and month views for every month).
 * `inMonth` is false for the days of the next or last month that fill the first and last week.
 */
export function spanDays(span: Span, offset: number, today = new Date()): { day: Date; inMonth: boolean }[] {
  const y = today.getFullYear(), m = today.getMonth(), d = today.getDate();
  if (span === "week") return Array.from({ length: 7 }, (_, i) => ({ day: new Date(y, m, d + offset + i), inMonth: true }));
  const first = new Date(y, m + offset, 1);
  const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells = Math.ceil((first.getDay() + count) / 7) * 7;
  return Array.from({ length: cells }, (_, i) => {
    const day = new Date(first.getFullYear(), first.getMonth(), 1 - first.getDay() + i);
    return { day, inMonth: day.getMonth() === first.getMonth() };
  });
}

/** Whole days from `from` to `to` (both taken at midnight). */
export function daysBetween(from: Date, to: Date): number {
  const a = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const b = new Date(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

/**
 * The next 7 days, starting today: tasks by planned date, deadlines by due date, reminders by time.
 * `large` is the Tasks page tile (owner 2026-10-25): every item, bigger, and tasks open on click.
 */
export function WeekCalendar({ className, large = false, onOpenTask }: { className?: string; large?: boolean; onOpenTask?: (id: string) => void }) {
  const { data: tasks = [] } = useAllTasks();
  const { data: reminders = [] } = useReminders(false);
  // Calendar events from saved iCal links (P5 item 3); none until one is added in Settings.
  // Only the Tasks page tile can switch span and move between weeks or months.
  const [span, setSpan] = useState<Span>("week");
  const [offset, setOffset] = useState(0);
  const cells = spanDays(large ? span : "week", large ? offset : 0);
  const days = cells.map((c) => c.day);
  const first = days[0] ?? new Date();
  const { events } = useCalendarEvents(days.length, first);
  const todayKey = ymd(new Date());
  const isMonth = large && span === "month";

  const byDay = useMemo(() => {
    const map = new Map<string, Item[]>();
    const add = (key: string, item: Item) => map.set(key, [...(map.get(key) ?? []), item]);
    for (const { task } of tasks) {
      if (task.status === "CANCELLED") continue;
      const done = task.status === "COMPLETED";
      if (task.due_date) add(task.due_date, { id: `${task.id}-due`, title: task.title, kind: "deadline", at: parseYmd(task.due_date).getTime(), done, taskId: task.id });
      else if (task.planned_date) add(task.planned_date, { id: task.id, title: task.title, kind: "task", at: parseYmd(task.planned_date).getTime(), done, taskId: task.id });
    }
    for (const r of reminders) add(ymd(new Date(r.remind_at)), { id: r.id, title: r.title, kind: "reminder", at: r.remind_at, done: false });
    for (const e of events) {
      // An all-day event shows on each day it covers; a timed one on its start day.
      if (e.all_day) {
        for (let t = e.start; t < e.end; t += 86_400_000) add(ymd(new Date(t)), { id: `${e.id}-${t}`, title: e.title, kind: "event", at: t, done: false, allDay: true });
      } else add(ymd(new Date(e.start)), { id: e.id, title: e.title, kind: "event", at: e.start, done: false, join: e.join_url });
    }
    for (const list of map.values()) list.sort((a, b) => a.at - b.at);
    return map;
  }, [tasks, reminders, events]);

  const last = days[days.length - 1] ?? first;
  const shown = cells.find((c) => c.inMonth && c.day.getDate() === 1)?.day ?? first;
  const range = isMonth ? shown.toLocaleDateString([], { month: "long", year: "numeric" }) : `${first.toLocaleDateString([], { month: "short", day: "numeric" })} – ${last.toLocaleDateString([], { month: "short", day: "numeric" })}`;
  const title = !large || (span === "week" && offset === 0) ? "Next 7 days" : span === "week" ? "7 days" : "Month";
  const shownKeys = new Set(cells.filter((c) => c.inMonth).map((c) => ymd(c.day)));
  const navBtn = "grid size-7 place-items-center rounded-md text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <Tile
      className={className} title={title} count={[...byDay.entries()].filter(([k]) => shownKeys.has(k)).reduce((n, [, v]) => n + v.length, 0)}
      action={large ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <ToggleGroup type="single" value={span} onValueChange={(v) => { if (v) { setSpan(v as Span); setOffset(0); } }} aria-label="Calendar span">
            <ToggleGroupItem value="week">7 days</ToggleGroupItem>
            <ToggleGroupItem value="month">Month</ToggleGroupItem>
          </ToggleGroup>
          <button type="button" aria-label={span === "week" ? "Previous 7 days" : "Previous month"} onClick={() => setOffset(offset - (span === "week" ? 7 : 1))} className={navBtn}><ChevronLeft className="size-4" /></button>
          <span className="min-w-28 text-center text-[12px] font-medium tabular-nums" aria-live="polite">{range}</span>
          <button type="button" aria-label={span === "week" ? "Next 7 days" : "Next month"} onClick={() => setOffset(offset + (span === "week" ? 7 : 1))} className={navBtn}><ChevronRight className="size-4" /></button>
          {offset !== 0 && <button type="button" onClick={() => setOffset(0)} className="rounded-md px-2 py-1 text-[11px] text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">Today</button>}
        </div>
      ) : <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground"><CalendarDays className="size-3.5" />{range}</span>}
      bodyClassName="p-0" footer={
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground" aria-label="Legend">
          {([["task", "Task"], ["deadline", "Deadline"], ["reminder", "Reminder"], ...(events.length ? [["event", "Calendar"]] as const : [])] as const).map(([k, l]) => (
            <li key={k} className="flex items-center gap-1.5"><span className={cn("size-1.5 rounded-full", DOT[k])} />{l}</li>
          ))}
        </ul>
      }
    >
      {/* The seven days sit in a row when the tile is wide, and wrap to four and three when the window is small (owner 2026-11-19: it was cut off and scrolled sideways). */}
      <div className="@container h-full">
      {isMonth && (
        <div className="grid grid-cols-7 gap-px border-b bg-border" aria-hidden>
          {WEEKDAYS.map((w) => <span key={w} className="bg-card py-1.5 text-center text-[11px] font-medium text-muted-foreground">{w}</span>)}
        </div>
      )}
      <div className={cn("grid h-full gap-px bg-border", isMonth ? "grid-cols-7" : "grid-cols-2 @lg:grid-cols-4 @4xl:grid-cols-7")} role="list" aria-label={isMonth ? range : title}>
        {cells.map(({ day: d, inMonth }) => {
          const key = ymd(d);
          const all = byDay.get(key) ?? [];
          // A month cell is small: three items and "+N more", like the dashboard tile.
          const items = isMonth ? all.slice(0, MAX_PER_DAY) : all;
          const isToday = key === todayKey;
          return (
            <div key={key} role="listitem" aria-label={d.toDateString()} className={cn("relative flex min-w-0 flex-col bg-card p-2", large && !isMonth && "min-h-48 p-3 @4xl:min-h-80", isMonth && "min-h-24 p-1.5 @4xl:min-h-28", !inMonth && "bg-muted/40 opacity-60")}>
              {isToday && <span aria-hidden className="pointer-events-none absolute inset-0 bg-primary/[0.06]" />}
              {isToday && <span aria-hidden className="absolute inset-x-0 top-0 h-0.5 bg-primary" />}
              <div className="mb-2 flex items-baseline justify-between px-0.5">
                <span className={cn(large ? "text-xs" : "text-[11px]", isToday ? "font-semibold text-primary" : "text-muted-foreground")}>{isMonth ? "" : isToday && large ? "Today" : d.toLocaleDateString([], { weekday: "short" })}</span>
                <span className={cn("font-semibold tabular-nums", large ? "text-xl" : "text-sm", isToday ? "text-primary" : "text-foreground")}>{d.getDate()}</span>
              </div>
              <ul className={cn(large ? "space-y-1.5" : "space-y-1")}>
                {(large ? items : items.slice(0, MAX_PER_DAY)).map((it) => {
                  const body = (
                    <>
                      {it.kind === "reminder" && !large && <Bell className="mt-px size-2.5 shrink-0 text-primary" />}
                      <span className="min-w-0">
                        {it.kind === "event" && !it.allDay && (
                          <span className="mb-0.5 flex items-center gap-1 text-[11px] tabular-nums text-sky-600 dark:text-sky-400">{new Date(it.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}{it.join && <Video className="size-3" aria-label="Has a meeting link" />}</span>
                        )}
                        {large && it.kind === "reminder" && (
                          <span className="mb-0.5 flex items-center gap-1 text-[11px] tabular-nums text-primary"><Bell className="size-3" />{new Date(it.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>
                        )}
                        <span className="line-clamp-2">{it.title}</span>
                      </span>
                    </>
                  );
                  const cls = cn("flex w-full items-start gap-1.5 rounded-md border-l-2 bg-muted/60 text-left", large ? "px-2 py-1.5 text-[12.5px] leading-[17px]" : "px-1.5 py-1 text-[11px] leading-[14px]", EDGE[it.kind], it.done && "opacity-50 line-through");
                  return (
                    <li key={it.id} title={it.kind === "deadline" ? `Deadline: ${it.title}` : it.title}>
                      {large && it.taskId && onOpenTask ? (
                        <button type="button" onClick={() => onOpenTask(it.taskId ?? "")} className={cn(cls, "outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring")}>{body}</button>
                      ) : <div className={cls}>{body}</div>}
                    </li>
                  );
                })}
                {!large && items.length > MAX_PER_DAY && <li className="px-1 text-[11px] text-muted-foreground">+{items.length - MAX_PER_DAY} more</li>}
                {isMonth && all.length > MAX_PER_DAY && (
                  <li>
                    {/* Opens the 7-day view from this day, where every item shows (owner 2026-12-04). */}
                    <button type="button" onClick={() => { setSpan("week"); setOffset(daysBetween(new Date(), d)); }}
                      aria-label={`Show all ${all.length} items on ${d.toDateString()}`}
                      className="rounded px-1 text-[11px] font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">+{all.length - MAX_PER_DAY} more</button>
                  </li>
                )}
                {large && !isMonth && items.length === 0 && <li className="px-1 text-xs text-muted-foreground/70">Free</li>}
              </ul>
            </div>
          );
        })}
      </div>
      </div>
    </Tile>
  );
}

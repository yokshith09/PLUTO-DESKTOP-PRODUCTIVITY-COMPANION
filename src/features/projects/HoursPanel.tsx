import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Copy, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { ChartCard } from "@/features/charts/ChartCard";
import { StackedBars } from "@/features/charts/StackedBars";
import { useFocus, useFocusLength } from "@/hooks/useFocus";
import { useFocusSpans } from "@/hooks/usePluto";
import { ipc, type TaskRow } from "@/ipc";
import { daysAgo, parseYmd, weekdayNarrow } from "@/lib/dates";
import { notify } from "@/lib/notify";
import { clockTime, formatDuration } from "@/lib/time";
import { alsoSeen, hoursCsv, hoursRange, hoursSentence, projectHours } from "./hours";
import type { Space } from "./spaces";

const PERIODS = [{ days: 14, label: "14 days" }, { days: 28, label: "4 weeks" }] as const;
const longDay = (ymd: string) => parseYmd(ymd).toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" });
const shortDay = (ymd: string) => parseYmd(ymd).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });

const WHAT_COUNTS = "Counts the focus timer on this project’s tasks, and nothing else: not breaks, not pauses, not time in apps or on sites, because Pluto never stores what an app was open for.";

/** Hours (owner 2026-12-31): time on this project, only from what Pluto really knows. */
export function HoursPanel({ project, space, next }: { project: string; space: Space; /** The task to offer when there is nothing yet. */ next: TaskRow | null }) {
  const [days, setDays] = useState<number>(14);
  const { from, to } = hoursRange(days);
  const { data: spans, isPending } = useFocusSpans(from, to);
  const { data: events = [] } = useQuery({ queryKey: ["dev", "events"], queryFn: ipc.devGitEvents });
  const { data: chats = [] } = useQuery({ queryKey: ["dev", "chat"], queryFn: ipc.devChatEvents });
  const focus = useFocus();
  const { minutes } = useFocusLength();
  if (isPending) return <div aria-hidden className="h-72 animate-pulse rounded-xl border bg-card" />;

  const h = projectHours(spans ?? [], project, days);
  const seen = alsoSeen(space.folder, daysAgo(days - 1).getTime(), events, chats);
  const counts = [
    seen.commits && `${seen.commits} ${seen.commits === 1 ? "commit" : "commits"}`,
    seen.pushes && `${seen.pushes} ${seen.pushes === 1 ? "push" : "pushes"}`,
    seen.chats && `${seen.chats} ${seen.chats === 1 ? "time" : "times"} an assistant finished`,
  ].filter(Boolean).join(", ");
  const copy = async () => {
    try { await navigator.clipboard.writeText(hoursCsv(h, project)); notify.success("Hours copied as CSV", { description: "Paste them into a spreadsheet." }); } catch { notify.error("Could not copy"); }
  };
  const max = Math.max(1, ...h.tasks.map((t) => t.seconds));
  const empty = h.totalSeconds === 0 && h.weekSeconds === 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <ToggleGroup type="single" value={String(days)} onValueChange={(v) => v && setDays(Number(v))} aria-label="Period">
          {PERIODS.map((p) => <ToggleGroupItem key={p.days} value={String(p.days)}>{p.label}</ToggleGroupItem>)}
        </ToggleGroup>
        <Button size="sm" variant="outline" className="ml-auto" disabled={h.pieces.length === 0} onClick={() => void copy()}><Copy className="size-3.5" />Copy as CSV</Button>
      </div>

      {empty ? (
        <section aria-label="Hours" className="rounded-xl border bg-card px-6 py-12 text-center">
          <p className="text-sm font-medium">No hours in the last {days} days</p>
          <p className="mx-auto mt-1 max-w-md text-[13px] leading-relaxed text-muted-foreground">Start the focus timer on one of this project’s tasks and the time shows here. {WHAT_COUNTS}</p>
          {next && !focus.session && <Button className="mt-4" onClick={() => void focus.start("FOCUS", minutes, next.task.id)}><Timer />Focus {minutes} min on “{next.task.title.length > 40 ? `${next.task.title.slice(0, 39)}…` : next.task.title}”</Button>}
        </section>
      ) : (
        <>
          <ChartCard
            title="Hours" sentence={hoursSentence(h, project)}
            how={<>
              <p>Each column is one day; taller means more time. Hover one, or use the arrow keys, for the exact time. The week starts on Monday.</p>
              <p className="mt-1.5">{WHAT_COUNTS} Pluto keeps how long a session was paused but not when, so a paused session that runs over midnight is shared out evenly. Time on a task you delete for good leaves the project; a task in the Bin still counts.</p>
            </>}
            table={{
              columns: ["Day", "Start", "End", "Time", "Task"],
              rows: h.pieces.map((p) => [shortDay(p.day), clockTime(p.start), p.running ? "now" : clockTime(p.end), formatDuration(p.ms / 1000), p.title || "Untitled task"]),
            }}
          >
            <StackedBars className="h-48" ariaLabel={`Time on ${project} per day`} bars={h.days.map((d, i) => {
              const date = parseYmd(d.day);
              return { key: d.day, label: days > 14 ? String(date.getDate()) : weekdayNarrow(date), title: longDay(d.day), active: i === h.days.length - 1, parts: [{ name: "Focus timer", seconds: d.seconds, cls: "bg-primary" }] };
            })} />
          </ChartCard>

          <section aria-label="By task" className="rounded-xl border bg-card px-5 pb-5 pt-3.5">
            <h2 className="flex items-baseline gap-2 text-[13px] font-semibold">By task<span className="font-normal text-muted-foreground">last {days} days, {formatDuration(h.totalSeconds)} in all</span></h2>
            <ul className="mt-3 space-y-3">
              {h.tasks.map((t) => (
                <li key={t.key}>
                  <div className="flex items-baseline gap-3 text-[13px]">
                    <span className="min-w-0 flex-1 truncate" title={t.title}>{t.title}</span>
                    <span className="shrink-0 text-[12px] text-muted-foreground">{t.sessions} {t.sessions === 1 ? "session" : "sessions"}</span>
                    <span className="w-16 shrink-0 text-right font-medium tabular-nums">{formatDuration(t.seconds)}</span>
                  </div>
                  <div className="mt-1.5 h-1.5 rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${(t.seconds / max) * 100}%` }} /></div>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
      <p className="max-w-[80ch] text-[12.5px] leading-relaxed text-muted-foreground">
        {!empty && <>{WHAT_COUNTS} </>}
        {counts ? <>Also seen in this project’s folder in the last {days} days, but not counted as time: {counts}.</> : !space.folder && <>Link the project’s folder to also see how many commits, pushes and assistant chats there were.</>}
      </p>
    </div>
  );
}

import { useMemo } from "react";
import { ChartCard, type ChartTable } from "@/features/charts/ChartCard";
import { ChartTip } from "@/features/charts/ChartTip";
import { useMarks } from "@/features/charts/useMarks";
import { useUsageSpans } from "@/hooks/usePluto";
import type { UsageSpan } from "@/ipc";
import { daysAgo, parseYmd, weekdayShort, ymd } from "@/lib/dates";
import { clockTime, formatDuration } from "@/lib/time";
import { cn } from "@/lib/utils";
import { categoryStyle, inOrder } from "./categories";
import { CategoryLegend } from "./CategoryLegend";
import { awaySeconds, clockAxis, dayAxis, marks, onClock, type Mark } from "./timeline";

/** Most days drawn at once; more would be too thin to read. */
export const TIMELINE_DAYS = 7;

interface Row { day: string; marks: Mark[] }
const clockLabel = (minutes: number) => clockTime(new Date(2026, 0, 5, Math.floor(minutes / 60) % 24, minutes % 60).getTime()).replace(/:00(?=\s|$)/, "");
/** The site alone when the app is already named above it. */
const short = (name: string, app: string | null) => (app && name.endsWith(` in ${app}`) ? name.slice(0, -` in ${app}`.length) : name);
const what = (m: Mark) => m.kind === "away" ? "Away" : (m.app ?? (m.items.length === 1 ? (m.items[0]?.name ?? "") : `${m.items.length} apps, a moment each`));

/** Split spans over the days they fall on; the core cuts them at the range, not at midnights inside it. */
export function rowsOf(spans: readonly UsageSpan[], days: string[], minOf: (dayMs: number) => number): Row[] {
  return days.map((day) => {
    const start = parseYmd(day).getTime();
    const end = daysAgo(-1, parseYmd(day)).getTime();
    const mine = spans.filter((s) => s.started_at < end && s.ended_at > start)
      .map((s) => ({ ...s, started_at: Math.max(s.started_at, start), ended_at: Math.min(s.ended_at, end) }));
    const length = mine.length ? (mine[mine.length - 1]?.ended_at ?? 0) - (mine[0]?.started_at ?? 0) : 0;
    return { day, marks: marks(mine, minOf(length)) };
  });
}

function sentence(rows: Row[]): string {
  const row = rows[0];
  if (rows.length > 1 || !row) {
    const starts = rows.filter((r) => r.marks.length > 0);
    return starts.length === 0 ? "Nothing recorded in these days." : `Each row is a day, the newest at the bottom. ${starts.length === rows.length ? `All ${rows.length}` : `${starts.length} of these ${rows.length}`} days have time.`;
  }
  const first = row.marks[0];
  const last = row.marks[row.marks.length - 1];
  if (!first || !last) return "Nothing recorded on this day.";
  const away = awaySeconds(row.marks);
  return `From ${clockTime(first.start)} to ${clockTime(last.end)}${away.breaks > 0 ? `, with ${away.breaks} ${away.breaks === 1 ? "break" : "breaks"} away, ${formatDuration(away.seconds)} in all` : ", with no break of 10 minutes or more"}.`;
}

/** The day (or the last seven) as a ribbon of what was in front, in order. */
export function DayTimeline({ from, to, tracking }: { from: number; to: number; tracking: boolean }) {
  const lastDay = daysAgo(1, new Date(to));
  const total = Math.max(1, Math.round((to - from) / 86_400_000));
  const count = Math.min(TIMELINE_DAYS, total);
  const days = Array.from({ length: count }, (_, i) => ymd(daysAgo(count - 1 - i, lastDay)));
  const start = parseYmd(days[0] ?? "").getTime();
  const { data: spans, isPending } = useUsageSpans(start, to, tracking);
  // A block narrower than about 2 px can't be seen or pointed at: a 400th of one day, or of a row.
  const rows = useMemo(() => rowsOf(spans ?? [], days, (ms) => Math.max(20_000, Math.min(300_000, ms / 400))), [spans, days.join()]);
  const single = rows.length === 1;
  const flat = rows.flatMap((r, row) => r.marks.map((m) => ({ m, row })));
  const { active, setActive, plot } = useMarks(flat.length);
  const all = flat.map((f) => f.m);
  const [first, last] = [all[0], all[all.length - 1]];
  const one = single && first && last ? dayAxis(first.start, last.end) : null;
  const shared = clockAxis(all);
  const place = (m: Mark) => one
    ? { left: ((m.start - one.start) / (one.end - one.start)) * 100, width: ((m.end - m.start) / (one.end - one.start)) * 100 }
    : onClock(m, shared);
  const ticks = one
    ? one.ticks.map((t) => ({ at: ((t - one.start) / (one.end - one.start)) * 100, label: clockTime(t).replace(/:00(?=\s|$)/, "") }))
    : shared.ticks.map((t) => ({ at: ((t - shared.from) / (shared.to - shared.from)) * 100, label: clockLabel(t) }));
  const on = active === null ? null : flat[active];
  const pos = on ? place(on.m) : null;
  const table: ChartTable = {
    columns: [...(single ? [] : ["Day"]), "From", "To", "Time", "What was in front"],
    rows: flat.map(({ m, row }) => {
      const cells = [clockTime(m.start), clockTime(m.end), formatDuration(m.kind === "away" ? (m.end - m.start) / 1000 : m.seconds), m.kind === "away" ? "Away" : m.items.map((i) => i.name).join(", ")];
      return single ? cells : [parseYmd(rows[row]?.day ?? "").toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" }), ...cells];
    }),
  };
  const categories = inOrder(all.flatMap((m) => (m.kind === "time" ? m.items.map((i) => i.category) : [])));

  return (
    <ChartCard title="Day timeline" table={flat.length > 0 ? table : undefined}
      sentence={!tracking ? "Turn on app tracking to see your day here." : isPending ? "Reading the day." : `${sentence(rows)}${total > TIMELINE_DAYS ? ` The last ${TIMELINE_DAYS} days of the period are shown.` : ""}`}
      how={<>
        <p>Read it from left to right. Each block is an app or site that was in front, in the colour of its category. Hover one, or use the arrow keys, for its name and minutes.</p>
        <p className="mt-1.5">Empty space of 10 minutes or more is time away: no keyboard or mouse, the screen locked, or the computer off. Visits too short to draw are gathered into one block that lists them.</p>
      </>}>
      {flat.length > 0 && (
        <>
          <div {...plot} role="group" aria-roledescription="chart" aria-label="Day timeline. Use the arrow keys to move through the day." className="relative rounded outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {rows.map((r, row) => {
              const before = rows.slice(0, row).reduce((n, x) => n + x.marks.length, 0);
              return (
                <div key={r.day} className="flex items-center gap-2">
                  {!single && <span aria-hidden className="w-8 shrink-0 text-[11px] text-muted-foreground">{weekdayShort(parseYmd(r.day))}</span>}
                  <div className={cn("relative min-w-0 flex-1", single ? "h-11" : "my-[3px] h-5")}>
                    <span aria-hidden className="absolute inset-0 rounded bg-foreground/[0.045]" />
                    {r.marks.map((m, i) => {
                      const p = place(m);
                      const here = active === before + i;
                      return (
                        <span key={m.start} data-mark={m.kind} onPointerEnter={() => setActive(before + i)}
                          className={cn("absolute inset-y-0", here && "z-10")} style={{ left: `${p.left}%`, width: `${p.width}%` }}>
                          <span className={cn("absolute inset-y-0 left-0 right-px rounded-[2px]", m.kind === "time" ? categoryStyle(m.category).bar : here && "bg-foreground/10", here && "outline-2 outline-foreground")} />
                        </span>
                      );
                    })}
                    {on && pos && on.row === row && (
                      <ChartTip left={pos.left + pos.width / 2} title={`${single ? "" : `${weekdayShort(parseYmd(r.day))}, `}${clockTime(on.m.start)} to ${clockTime(on.m.end)}`}
                        value={`${what(on.m)}, ${formatDuration(on.m.kind === "away" ? (on.m.end - on.m.start) / 1000 : on.m.seconds)}`}
                        rows={on.m.kind === "time" && on.m.items[0] && (on.m.items.length > 1 || on.m.items[0].name !== on.m.app) ? on.m.items.slice(0, 6).map((i) => ({ name: short(i.name, on.m.kind === "time" ? on.m.app : null), value: formatDuration(i.seconds), cls: categoryStyle(i.category).bar })) : []}
                        note={on.m.kind === "time" ? (on.m.items.length === 1 ? on.m.category : on.m.items.length > 6 ? `and ${on.m.items.length - 6} more` : undefined) : undefined} />
                    )}
                  </div>
                </div>
              );
            })}
            {single && (
              // Names under the blocks wide enough to hold one, so colour is never the only clue.
              <div aria-hidden className="relative mt-1 h-4 text-[11px] text-muted-foreground">
                {rows[0]?.marks.map((m) => {
                  const p = place(m);
                  return m.kind === "time" && m.app && p.width >= 7 ? <span key={m.start} className="absolute truncate" style={{ left: `${p.left}%`, width: `${p.width}%` }}>{m.app}</span> : null;
                })}
              </div>
            )}
          </div>
          <div aria-hidden className={cn("relative mt-1 h-5 border-t text-[10.5px] tabular-nums text-muted-foreground", !single && "ml-10")}>
            {ticks.map((t) => (
              <span key={t.at} className={cn("absolute whitespace-nowrap pt-1.5", t.at > 97 ? "-translate-x-full" : t.at >= 3 && "-translate-x-1/2")} style={{ left: `${t.at}%` }}>
                <span className={cn("absolute top-0 h-1 border-l", t.at > 97 ? "right-0" : t.at >= 3 ? "left-1/2" : "left-0")} />{t.label}
              </span>
            ))}
          </div>
          <CategoryLegend categories={categories} className="mt-3" />
        </>
      )}
    </ChartCard>
  );
}

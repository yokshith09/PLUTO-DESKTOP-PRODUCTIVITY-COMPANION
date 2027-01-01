import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ChartCard } from "@/features/charts/ChartCard";
import { StackedBars } from "@/features/charts/StackedBars";
import type { UsageDay } from "@/ipc";
import { dayLabel, parseYmd, weekdayNarrow } from "@/lib/dates";
import { formatDuration } from "@/lib/time";
import { categoryStyle, inOrder } from "./categories";
import { CategoryEditor } from "./CategoryEditor";
import { CategoryLegend } from "./CategoryLegend";
import { byCategory } from "./parts";

/** Categories per day as one stacked column, with a way to change what belongs where. */
export function CategoryDays({ byDate, days, className }: { byDate: ReadonlyMap<string, UsageDay>; /** YYYY-MM-DD, oldest first. */ days: string[]; className?: string }) {
  const [edit, setEdit] = useState(false);
  const all = byCategory(days.flatMap((d) => byDate.get(d)?.parts ?? []));
  const total = all.reduce((n, [, s]) => n + s, 0);
  const names = inOrder(all.map(([c]) => c));
  const by = new Map(days.map((d) => [d, new Map(byCategory(byDate.get(d)?.parts ?? []))]));
  const [top] = all;
  const tracked = days.filter((d) => byDate.has(d)).length;
  return (
    <ChartCard title="Categories per day" className={className}
      sentence={top ? `${top[0]} took the most in the last ${days.length} days${tracked < 7 && tracked < days.length ? ` (${tracked} with time)` : ""}: ${formatDuration(top[1])}, ${Math.round((top[1] / total) * 100)}% of the time.` : `Nothing recorded in the last ${days.length} days.`}
      how={<p>Each column is a day; its height is the time that day and its colours are the categories, always in the same order from the bottom. A gap means nothing was recorded. You decide which app or site belongs where with Edit categories.</p>}
      action={<Button size="sm" variant="outline" className="h-7 text-[12px]" onClick={() => setEdit(true)}><SlidersHorizontal className="size-3.5" />Edit categories</Button>}
      table={total > 0 ? { columns: ["Day", "Total", ...names], rows: days.map((d) => [parseYmd(d).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" }), formatDuration(byDate.get(d)?.total_seconds ?? 0), ...names.map((c) => formatDuration(by.get(d)?.get(c) ?? 0))]) } : undefined}>
      {total > 0 && <>
        <StackedBars className="min-h-52 flex-1" ariaLabel="Time per day by category" bars={days.map((d, i) => {
          const date = parseYmd(d);
          return { key: d, label: days.length > 14 ? String(date.getDate()) : weekdayNarrow(date), title: dayLabel(date), active: i === days.length - 1, parts: names.map((c) => ({ name: c, seconds: by.get(d)?.get(c) ?? 0, cls: categoryStyle(c).bar })) };
        })} />
        <CategoryLegend className="mt-3" categories={names} />
      </>}
      <CategoryEditor open={edit} onOpenChange={setEdit} />
    </ChartCard>
  );
}

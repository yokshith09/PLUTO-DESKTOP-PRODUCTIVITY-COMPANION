import { ChartCard } from "@/features/charts/ChartCard";
import { formatDuration } from "@/lib/time";
import { cn } from "@/lib/utils";
import { categoryStyle } from "./categories";
import { changeText, weekSentence, type WeekCompare } from "./usual";

/** This week so far against the person's own usual, per category. */
export function UsualCompare({ week, why, className }: { week: WeekCompare | null; /** Shown instead when there is no usual yet. */ why: string; className?: string }) {
  const max = Math.max(1, ...(week?.rows ?? []).flatMap((r) => [r.seconds, r.usual]));
  return (
    <ChartCard title="Compared with usual" className={className} sentence={week ? weekSentence(week) : why}
      how={<p>The bar is this week since Monday. The dark line is your usual: the average of the same part of {week ? `your last ${week.weeks} recorded weeks` : "your last four weeks"}, from Monday to this weekday at this time. Only your own weeks are compared, and more is not better or worse.</p>}
      table={week ? { columns: ["Category", "This week", "Usual", "Change"], rows: [...week.rows.map((r) => [r.category, formatDuration(r.seconds), formatDuration(r.usual), changeText(r.seconds, r.usual)]), ["All", formatDuration(week.total), formatDuration(week.usualTotal), changeText(week.total, week.usualTotal)]] } : undefined}>
      {week && (
        <>
          <ul className="space-y-3.5">
            {week.rows.map((r) => (
              <li key={r.category}>
                <div className="flex items-baseline gap-3 text-[13px]">
                  <span className="min-w-0 flex-1 truncate">{r.category}</span>
                  <span className="text-[12px] text-muted-foreground">{changeText(r.seconds, r.usual)}</span>
                  <span className="w-16 whitespace-nowrap text-right font-medium tabular-nums">{formatDuration(r.seconds)}</span>
                </div>
                <div className="relative mt-1.5 h-2.5 rounded-[3px] bg-foreground/[0.06]">
                  {r.seconds > 0 && <div className={cn("h-full rounded-r-[3px]", categoryStyle(r.category).bar)} style={{ width: `${(r.seconds / max) * 100}%` }} />}
                  {r.usual > 0 && <span title={`Usual: ${formatDuration(r.usual)}`} className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-foreground ring-2 ring-card" style={{ left: `${(r.usual / max) * 100}%` }} />}
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-4 flex items-center gap-4 text-[12px] text-muted-foreground"><span className="flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-4 rounded-[3px] bg-foreground/35" />This week</span><span className="flex items-center gap-1.5"><span aria-hidden className="h-3.5 w-0.5 rounded-full bg-foreground" />Usual at this point</span></p>
        </>
      )}
    </ChartCard>
  );
}

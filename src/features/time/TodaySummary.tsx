import { useState } from "react";
import { ChartCard } from "@/features/charts/ChartCard";
import type { UsageSummary } from "@/ipc";
import { formatDuration } from "@/lib/time";
import { cn } from "@/lib/utils";
import { categoryStyle, inOrder } from "./categories";
import { CategoryLegend } from "./CategoryLegend";
import { byApp } from "./parts";
import { SessionsDialog, type Detail } from "./SessionsDialog";

const SHOWN = 8;

/** The period in a sentence, then the apps from most to least time with their exact time. */
export function TodaySummary({ usage, sentence, facts, note, tracking, from, to }: {
  usage: UsageSummary | undefined; sentence: string; facts: string[]; /** Why something isn't compared yet. */ note: string | null; tracking: boolean; from: number; to: number;
}) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [more, setMore] = useState(false);
  const apps = byApp(usage?.parts ?? []);
  const total = usage?.total_seconds ?? 0;
  const max = Math.max(1, ...apps.map((a) => a.seconds));
  const list = more ? apps : apps.slice(0, SHOWN);
  const share = (s: number) => `${total > 0 ? Math.round((s / total) * 100) : 0}%`;

  return (
    <div className="space-y-4">
      <section aria-label="In short" className="pt-1">
        <p className="max-w-[60ch] text-pretty text-[19px] font-medium leading-snug tracking-tight">{tracking ? sentence : "App tracking is off, so there is nothing to show yet."}</p>
        {facts.length > 0 && <p className="mt-2 max-w-[80ch] text-[13px] leading-relaxed text-muted-foreground">{facts.join(" ")}</p>}
        {note && <p className="mt-2 max-w-[80ch] text-[13px] leading-relaxed text-muted-foreground">{note}</p>}
      </section>
      <ChartCard title="Top apps"
          how={<p>Longest first. The bar is the time in that app, in the colour of its category; a browser’s bar is split by the categories of the sites you were on. Click an app to see when you were in it.</p>}
          table={apps.length === 0 ? undefined : { columns: ["App", "Time", "Share", "Categories"], rows: apps.map((a) => [a.app, formatDuration(a.seconds), share(a.seconds), a.categories.map(([c, s]) => a.categories.length > 1 ? `${c} ${formatDuration(s)}` : c).join(", ")]) }}>
          {apps.length === 0 ? <p className="py-6 text-center text-[13px] text-muted-foreground">{!tracking ? "Turn on app tracking to see this." : usage ? "Nothing recorded in this period." : "Reading your time."}</p> : <>
          <ul className="space-y-1">
            {list.map((a) => (
              <li key={a.app}>
                <button type="button" onClick={() => setDetail({ kind: "app", name: a.app, category: a.categories[0]?.[0] ?? "Other" })} aria-label={`${a.app}, ${formatDuration(a.seconds)}. Show when you were active`}
                  className="-mx-2 grid w-[calc(100%+1rem)] grid-cols-[minmax(6rem,11rem)_minmax(0,1fr)_3.75rem_2.5rem] items-center gap-3 rounded-md px-2 py-1.5 text-left text-[13px] outline-none hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring">
                  <span className="truncate" title={a.app}>{a.app}</span>
                  <span className="flex h-3 gap-[2px]" style={{ width: `${Math.max(0.5, (a.seconds / max) * 100)}%` }}>
                    {a.categories.map(([c, s]) => <span key={c} className={cn("h-full min-w-px last:rounded-r-[3px]", categoryStyle(c).bar)} style={{ flex: `${s} 0 0px` }} />)}
                  </span>
                  <span className="text-right font-medium tabular-nums">{formatDuration(a.seconds)}</span>
                  <span className="text-right tabular-nums text-muted-foreground">{share(a.seconds)}</span>
                </button>
              </li>
            ))}
          </ul>
          {apps.length > SHOWN && <button type="button" aria-expanded={more} onClick={() => setMore((v) => !v)} className="mt-2 self-start rounded text-[12.5px] font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">{more ? "Show fewer" : `Show all ${apps.length} apps`}</button>}
          <CategoryLegend className="mt-4" categories={inOrder(apps.flatMap((a) => a.categories.map(([c]) => c)))} />
          </>}
      </ChartCard>
      <SessionsDialog detail={detail} from={from} to={to} onClose={() => setDetail(null)} />
    </div>
  );
}

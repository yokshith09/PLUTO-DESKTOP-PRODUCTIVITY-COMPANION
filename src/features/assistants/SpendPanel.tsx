import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Panel } from "@/features/shell/PageHeader";
import { ipc, type SpendTokens } from "@/ipc";

/** Start of today and of this week (Monday), in this computer's time. */
export function periodStarts(now = new Date()): { day: number; week: number } {
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const back = (day.getDay() + 6) % 7;
  const week = new Date(day.getFullYear(), day.getMonth(), day.getDate() - back);
  return { day: day.getTime(), week: week.getTime() };
}

/** 1234 → "1.2K", 2_500_000 → "2.5M". */
export function short(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

/** What the assistant wrote and was newly sent; cache reads (cheap re-reads) shown apart. */
export const fresh = (t: SpendTokens) => t.input + t.output + t.cacheWrite;

/**
 * Assistant spend (P5b item 8): tokens per assistant and project, today and this week, read from
 * the assistants' own logs when you open this page. No money amounts (prices change by plan).
 */
export function SpendPanel() {
  const [range, setRange] = useState<"today" | "week">("today");
  const starts = periodStarts();
  const { data = [], isFetching, refetch } = useQuery({ queryKey: ["assistant-spend", starts.day], queryFn: () => ipc.assistantSpend(starts.day, starts.week), staleTime: 60_000 });
  return (
    <Panel className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold">Assistant use</h2>
          <p className="mt-0.5 text-[13px] text-muted-foreground">Tokens from Claude Code and Codex, read from their own logs on this computer. Nothing is sent or kept.</p>
        </div>
        <div className="flex items-center gap-1">
          {(["today", "week"] as const).map((r) => (
            <Button key={r} size="sm" variant={range === r ? "secondary" : "ghost"} aria-pressed={range === r} onClick={() => setRange(r)}>{r === "today" ? "Today" : "This week"}</Button>
          ))}
          <Button size="icon" variant="ghost" className="size-8" aria-label="Read the logs again" disabled={isFetching} onClick={() => void refetch()}><RefreshCw /></Button>
        </div>
      </div>
      {data.length === 0 ? (
        <p className="mt-4 text-[13px] text-muted-foreground">{isFetching ? "Reading…" : "No Claude Code or Codex logs found on this computer."}</p>
      ) : (
        <div className="mt-4 space-y-4">
          {data.map((a) => {
            const t = a[range];
            const projects = a.projects.filter((p) => fresh(p[range]) > 0);
            return (
              <section key={a.assistant} aria-label={a.assistant} className="rounded-lg border">
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b px-4 py-3">
                  <span className="font-medium">{a.assistant}</span>
                  <span className="text-[13px] tabular-nums"><span className="text-lg font-semibold">{short(fresh(t))}</span> tokens <span className="text-muted-foreground">· {short(t.output)} written · {short(t.cacheRead)} re-read from cache</span></span>
                </div>
                {projects.length === 0 ? (
                  <p className="px-4 py-3 text-[13px] text-muted-foreground">Nothing {range === "today" ? "today" : "this week"}.</p>
                ) : (
                  <ul className="divide-y">
                    {projects.slice(0, 6).map((p) => {
                      const share = fresh(t) ? Math.round((fresh(p[range]) / fresh(t)) * 100) : 0;
                      return (
                        <li key={p.folder} className="flex items-center gap-3 px-4 py-2 text-[13px]">
                          <span className="w-32 truncate">{p.folder || "Unknown folder"}</span>
                          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-primary" style={{ width: `${Math.max(2, share)}%` }} /></span>
                          <span className="w-14 text-right tabular-nums text-muted-foreground">{short(fresh(p[range]))}</span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}
    </Panel>
  );
}

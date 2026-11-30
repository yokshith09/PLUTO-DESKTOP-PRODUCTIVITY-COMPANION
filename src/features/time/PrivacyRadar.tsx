import { useState } from "react";
import { Copy, Download, FileText, Radar } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { notify } from "@/lib/notify";
import { NOTE, radarCsv, radarRows, radarText, type RadarRow } from "./radarReport";
import { Tile } from "@/features/shell/PageHeader";
import { useUsage } from "@/hooks/usePluto";
import { formatDuration } from "@/lib/time";
import { categoryStyle } from "./categories";
import { cn } from "@/lib/utils";

/**
 * Which of the sites you visited are themselves well-known advertising or tracking companies.
 * Pluto reads only the site name in the address bar, so it cannot see what a page loads in the
 * background. A site that is not on the list is "not flagged", never "clean" (DECISIONS U16).
 */
export function PrivacyRadar({ from, to, enabled, className }: { from: number; to: number; enabled: boolean; className?: string }) {
  const [report, setReport] = useState(false);
  const { data: usage } = useUsage(from, to);
  const sites = usage?.domains ?? [];
  const flagged = sites.filter((d) => d.is_tracker);
  const flaggedSeconds = flagged.reduce((n, d) => n + d.total_seconds, 0);
  const byCategory = new Map<string, number>();
  for (const d of sites) byCategory.set(d.category, (byCategory.get(d.category) ?? 0) + d.total_seconds);
  const categories = [...byCategory.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const top = categories[0]?.[1] ?? 1;

  return (
    <Tile className={className} title="Privacy radar" count={enabled && sites.length ? `${sites.length} sites` : undefined} bodyClassName="p-4">
      {!enabled ? (
        <p className="py-6 text-center text-[13px] text-muted-foreground">Turn on website tracking to see which sites you visit.</p>
      ) : sites.length === 0 ? (
        <p className="py-6 text-center text-[13px] text-muted-foreground">No sites recorded for this period yet.</p>
      ) : (
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", flagged.length ? "bg-amber-500/15 text-amber-700 dark:text-amber-400" : "bg-muted text-muted-foreground")}>
              <Radar className="size-4" />
            </span>
            <div>
              <p className="text-sm font-medium">
                {flagged.length === 0
                  ? "No visited site is on the known-tracker list"
                  : `Known ad or tracking companies: ${flagged.length} of ${sites.length} visited sites`}
              </p>
              {flagged.length > 0 && <p className="text-xs text-muted-foreground">{formatDuration(flaggedSeconds)} spent on them in this period.</p>}
            </div>
          </div>
          {flagged.length > 0 && (
            <ul className="divide-y rounded-lg border" aria-label="Known trackers you visited">
              {flagged.map((d) => (
                <li key={d.domain} className="flex items-center gap-2 px-3 py-2 text-[13px]">
                  <span className="min-w-0 flex-1 truncate font-medium">{d.domain}</span>
                  <span className="text-[11px] text-muted-foreground">{d.category}</span>
                  <span className="w-14 text-right tabular-nums">{formatDuration(d.total_seconds)}</span>
                </li>
              ))}
            </ul>
          )}
          <div>
            <p className="mb-2 text-xs font-medium text-muted-foreground">Sites by category</p>
            <ul className="space-y-1.5">
              {categories.map(([c, v]) => (
                <li key={c} className="flex items-center gap-2 text-[13px]">
                  <span className="w-24 truncate">{c}</span>
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                    <span className={cn("block h-full rounded-full", categoryStyle(c).bar)} style={{ width: `${Math.max(2, (v / top) * 100)}%` }} />
                  </span>
                  <span className="w-14 text-right tabular-nums text-muted-foreground">{formatDuration(v)}</span>
                </li>
              ))}
            </ul>
          </div>
          <Button size="sm" variant="outline" onClick={() => setReport(true)}><FileText className="size-3.5" />Full report</Button>
          <RadarReport open={report} onOpenChange={setReport} rows={radarRows(sites)} from={from} to={to} />
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            This only flags sites you opened that are themselves ad or tracking companies. Pluto does not see what a page loads in the background, so a site that isn’t flagged is not proven clean.
          </p>
        </div>
      )}
    </Tile>
  );
}

const day = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

/** Every visited site in the period, with Copy as text and Save as a spreadsheet (P5 item 5). */
function RadarReport({ open, onOpenChange, rows, from, to }: { open: boolean; onOpenChange: (o: boolean) => void; rows: RadarRow[]; from: number; to: number }) {
  const period = `${day(from)} to ${day(to - 1)}`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(radarText(rows, period)); notify.success("Report copied"); } catch { notify.error("Could not copy"); }
  };
  const save = () => {
    const url = URL.createObjectURL(new Blob([radarCsv(rows)], { type: "text/csv" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `pluto-privacy-radar-${new Date(from).toISOString().slice(0, 10)}.csv` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify.success("Saved to your Downloads folder");
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogTitle>Privacy radar report</DialogTitle>
        <DialogDescription>{period} · {rows.length} sites · {rows.filter((r) => r.tracker).length} known ad or tracking companies</DialogDescription>
        <div className="max-h-[55vh] overflow-y-auto rounded-lg border">
          <table className="w-full text-[13px]" aria-label="Sites in this period">
            <thead className="sticky top-0 bg-card text-left text-xs text-muted-foreground">
              <tr className="border-b"><th className="px-3 py-2 font-medium">Site</th><th className="px-3 py-2 font-medium">Category</th><th className="px-3 py-2 text-right font-medium">Time</th><th className="px-3 py-2 text-right font-medium">Visits</th><th className="px-3 py-2 font-medium">Known tracker</th></tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((r) => (
                <tr key={r.domain}>
                  <td className="max-w-56 truncate px-3 py-1.5 font-medium">{r.domain}</td>
                  <td className="px-3 py-1.5 text-muted-foreground">{r.category}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{formatDuration(r.seconds)}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{r.visits}</td>
                  <td className={cn("px-3 py-1.5", r.tracker ? "font-medium text-amber-700 dark:text-amber-400" : "text-muted-foreground")}>{r.tracker ? "Yes" : "Not on the list"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-[11px] leading-relaxed text-muted-foreground">{NOTE}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button size="sm" variant="outline" onClick={() => void copy()}><Copy className="size-3.5" />Copy as text</Button>
          <Button size="sm" onClick={save}><Download className="size-3.5" />Save as spreadsheet (CSV)</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

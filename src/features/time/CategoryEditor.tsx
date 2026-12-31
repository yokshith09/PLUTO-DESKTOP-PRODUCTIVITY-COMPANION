import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useUsage } from "@/hooks/usePluto";
import { errorMessage, ipc } from "@/ipc";
import { daysAgo } from "@/lib/dates";
import { notify } from "@/lib/notify";
import { formatDuration } from "@/lib/time";
import { cn } from "@/lib/utils";
import { CATEGORIES, categoryStyle } from "./categories";

const DAYS = 30;

function List({ kind }: { kind: "apps" | "sites" }) {
  const qc = useQueryClient();
  const { data: usage, isPending } = useUsage(daysAgo(DAYS - 1).getTime(), daysAgo(-1).getTime());
  const items = kind === "apps"
    ? (usage?.apps ?? []).map((a) => ({ name: a.app, category: a.category, seconds: a.total_seconds, browser: a.is_browser }))
    : [...new Map((usage?.domains ?? []).map((d) => [d.domain, d])).values()].map((d) => ({
      name: d.domain, category: d.category, browser: false,
      seconds: (usage?.domains ?? []).filter((x) => x.domain === d.domain).reduce((n, x) => n + x.total_seconds, 0),
    })).sort((a, b) => b.seconds - a.seconds);
  const choose = async (name: string, category: string) => {
    try {
      await (kind === "apps" ? ipc.appSetCategory(name, category) : ipc.domainSetCategory(name, category));
      await qc.invalidateQueries({ queryKey: ["usage"] });
      notify.success(`${name} is now ${category}`);
    } catch (e) { notify.error(errorMessage(e)); }
  };
  if (isPending) return <div aria-hidden className="h-40 animate-pulse rounded-lg bg-muted" />;
  if (items.length === 0) return <p className="py-10 text-center text-[13px] text-muted-foreground">{kind === "apps" ? `No apps recorded in the last ${DAYS} days.` : `No sites recorded in the last ${DAYS} days. Turn on Track websites in tracking settings to give them categories.`}</p>;
  return (
    <ul className="divide-y">
      {items.map((it) => (
        <li key={it.name} className="flex items-center gap-3 py-2">
          <span aria-hidden className={cn("size-2.5 shrink-0 rounded-[3px]", categoryStyle(it.category).bar)} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-medium">{it.name}</span>
            {it.browser && <span className="block text-[11.5px] text-muted-foreground">Only for time on sites Pluto doesn’t know</span>}
          </span>
          <span className="shrink-0 text-[12px] tabular-nums text-muted-foreground">{formatDuration(it.seconds)}</span>
          <select aria-label={`Category of ${it.name}`} value={it.category} onChange={(e) => void choose(it.name, e.target.value)}
            className="h-8 w-36 rounded-md border border-input bg-card px-2 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </li>
      ))}
    </ul>
  );
}

/** Which category each app and site belongs to. A change covers what is already recorded too. */
export function CategoryEditor({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [kind, setKind] = useState<"apps" | "sites">("apps");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl gap-0">
        <div className="space-y-3 border-b p-5 pr-12">
          <div>
            <DialogTitle className="text-base font-semibold">Edit categories</DialogTitle>
            <DialogDescription className="mt-1 text-[13px] leading-relaxed text-muted-foreground">What you used in the last {DAYS} days. A change also applies to the time already recorded, everywhere in the Time tab.</DialogDescription>
          </div>
          <ToggleGroup type="single" value={kind} onValueChange={(v) => v && setKind(v as "apps" | "sites")} aria-label="Apps or sites">
            <ToggleGroupItem value="apps">Apps</ToggleGroupItem>
            <ToggleGroupItem value="sites">Sites</ToggleGroupItem>
          </ToggleGroup>
        </div>
        <div className="max-h-[55vh] overflow-y-auto px-5 py-2">{open && <List kind={kind} />}</div>
      </DialogContent>
    </Dialog>
  );
}

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CircleCheck, CircleHelp, CircleX, Plus, RefreshCw, TriangleAlert, X } from "lucide-react";
import { ConfirmAction } from "@/components/ConfirmAction";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tile } from "@/features/shell/PageHeader";
import { errorMessage, ipc, type ToolCheck, type ToolState } from "@/ipc";
import { cn } from "@/lib/utils";
import { checkKey, useSetup } from "./useSetup";

const LOOK: Record<ToolState, [typeof CircleCheck, string]> = {
  ok: [CircleCheck, "text-success"],
  other: [TriangleAlert, "text-primary"],
  unsure: [CircleHelp, "text-muted-foreground"],
  missing: [CircleX, "text-destructive"],
};

/** What was found, in words (never by colour alone). */
export function says(c: ToolCheck): string {
  if (c.state === "missing") return c.want ? `Not found. This project asks for ${c.want}.` : "Not found on this computer.";
  if (!c.found) return "Found, but it did not say which version.";
  if (c.state === "other") return `${c.found} is here. This project asks for ${c.want}.`;
  if (c.state === "unsure") return `${c.found} is here. Pluto can't compare it with ${c.want}.`;
  return c.want ? `${c.found}, fits ${c.want}` : c.found;
}

export function Software({ project }: { project: string }) {
  const { setup, run } = useSetup(project);
  const wanted = setup?.tools ?? [];
  const { data: choices = [] } = useQuery({ queryKey: ["workspace", "tools"], queryFn: ipc.setupToolChoices, staleTime: Infinity });
  const check = useQuery({ queryKey: checkKey(project), queryFn: () => ipc.setupCheck(project), enabled: wanted.length > 0, staleTime: 5 * 60_000 });
  const [tool, setTool] = useState("");
  const [want, setWant] = useState("");
  const left = choices.filter((c) => !wanted.some((w) => w.tool === c.tool));
  const label = (id: string) => choices.find((c) => c.tool === id)?.label ?? id;
  const add = async () => {
    if (tool && await run(ipc.setupAdd(project, [], [{ tool, want }]), true)) { setTool(""); setWant(""); }
  };
  return (
    <Tile title="Software it needs" count={wanted.length || undefined}
      action={wanted.length > 0 && <Button size="sm" variant="ghost" className="h-7 text-[12px] text-muted-foreground" disabled={check.isFetching} onClick={() => void check.refetch()}><RefreshCw className={cn("size-3.5", check.isFetching && "motion-safe:animate-spin")} />Check again</Button>}
      footer={
        <form aria-label="Add software" className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); void add(); }}>
          <select aria-label="Program" value={tool} onChange={(e) => setTool(e.target.value)} className="h-9 min-w-32 flex-1 rounded-md border border-input bg-card px-2 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <option value="">Pick a program</option>
            {left.map((c) => <option key={c.tool} value={c.tool}>{c.label}</option>)}
          </select>
          <Input value={want} onChange={(e) => setWant(e.target.value)} placeholder="Any version" aria-label="Version it needs, like 22 or >=22" maxLength={40} spellCheck={false} className="w-28 font-mono text-[12px]" />
          <Button type="submit" size="icon" variant="secondary" aria-label="Add program" disabled={!tool}><Plus /></Button>
        </form>
      }>
      {wanted.length === 0 ? (
        <div className="px-2 py-6 text-center">
          <p className="text-[13px] font-medium">Nothing listed yet</p>
          <p className="mx-auto mt-1 max-w-xs text-[12px] text-muted-foreground">Add the programs this project needs and Pluto shows which version is on this computer.</p>
        </div>
      ) : (
        <ul aria-label="Software it needs" className="divide-y">
          {wanted.map((w) => {
            const found = check.data?.find((c) => c.tool === w.tool && c.want === w.want);
            const [Icon, tone] = LOOK[found?.state ?? "unsure"];
            return (
              <li key={w.tool} className="group flex items-start gap-3 px-2 py-2.5">
                <Icon aria-hidden className={cn("mt-0.5 size-4 shrink-0", tone)} />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium">{label(w.tool)}</p>
                  <p className="text-[12px] text-muted-foreground">{found ? says(found) : check.isError ? errorMessage(check.error) : "Looking for it…"}</p>
                </div>
                <ConfirmAction message={`Remove ${label(w.tool)} from this list?`} verb="Remove" onConfirm={() => void run(ipc.setupToolRemove(project, w.tool), true)}>
                  <Button size="icon-sm" variant="ghost" aria-label={`Remove ${label(w.tool)}`} className="opacity-0 focus-visible:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100"><X className="size-3.5" /></Button>
                </ConfirmAction>
              </li>
            );
          })}
        </ul>
      )}
    </Tile>
  );
}

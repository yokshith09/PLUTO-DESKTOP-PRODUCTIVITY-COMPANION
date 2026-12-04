import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bluetooth, Sun, Wifi } from "lucide-react";
import { useState } from "react";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { errorMessage, ipc, type Controls, type PowerPlan } from "@/ipc";

const KEY = ["controls"] as const;
const PLANS: { value: PowerPlan; label: string }[] = [
  { value: "saver", label: "Saver" },
  { value: "balanced", label: "Balanced" },
  { value: "performance", label: "Best" },
];

/**
 * Quick controls part 2 (P5b item 6): Wi-Fi, Bluetooth, screen brightness and power plan, each
 * showing the computer's real state. Ones this computer can't do from Pluto are shown off and
 * disabled with the reason, never hidden.
 */
export function SystemSwitches() {
  const qc = useQueryClient();
  const { data: c, isError } = useQuery({ queryKey: KEY, queryFn: ipc.controlsGet, retry: false, refetchInterval: 30_000, staleTime: 10_000 });
  const [note, setNote] = useState<string | null>(null);
  // Shown at once (owner 2026-12-04: "I can feel the delay"); applied in the background; on a
  // refusal it flips back to what the computer really says, with the reason.
  const put = (change: Partial<Controls>, p: () => Promise<unknown>) => {
    const before = qc.getQueryData<Controls>(KEY);
    if (before) qc.setQueryData(KEY, { ...before, ...change });
    setNote(null);
    void p().catch((e) => {
      setNote(errorMessage(e));
      if (before) qc.setQueryData(KEY, before);
      void qc.invalidateQueries({ queryKey: KEY });
    });
  };
  const na = "Not available on this computer";
  // Until the first reading arrives, say so: an empty switch looked like "off" (owner 2026-12-04).
  if (!c) return <p role="status" className="mt-2 rounded-lg border bg-muted/30 px-3 py-2.5 text-xs text-muted-foreground">{isError ? "Wi-Fi, Bluetooth, brightness and power can't be read on this computer." : "Reading Wi-Fi, Bluetooth, brightness and power…"}</p>;
  return (
    <div className="mt-2 space-y-2 rounded-lg border bg-muted/30 px-3 py-2.5 text-[13px]">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <label className="flex items-center gap-2" title={c?.wifi == null ? na : undefined}>
          <Wifi className="size-4 text-muted-foreground" />Wi-Fi
          <Switch checked={c?.wifi ?? false} disabled={c?.wifi == null} aria-label="Wi-Fi" onCheckedChange={(v) => put({ wifi: v }, () => ipc.controlsSetWifi(v))} />
        </label>
        <label className="flex items-center gap-2" title={c?.bluetooth == null ? na : undefined}>
          <Bluetooth className="size-4 text-muted-foreground" />Bluetooth
          <Switch checked={c?.bluetooth ?? false} disabled={c?.bluetooth == null} aria-label="Bluetooth" onCheckedChange={(v) => put({ bluetooth: v }, () => ipc.controlsSetBluetooth(v))} />
        </label>
      </div>
      <div className="flex items-center gap-3" title={c?.brightness == null ? "Only a laptop's own screen for now" : undefined}>
        <Sun className="size-4 text-muted-foreground" />
        <Slider className="flex-1" min={0} max={100} step={5} value={[c?.brightness ?? 0]} disabled={c?.brightness == null} aria-label="Brightness"
          onValueChange={([n]) => n !== undefined && c && qc.setQueryData(KEY, { ...c, brightness: n })}
          onValueCommit={([n]) => n !== undefined && put({ brightness: n }, () => ipc.controlsSetBrightness(n))} />
        <span className="w-9 text-right text-xs tabular-nums text-muted-foreground">{c?.brightness != null ? `${c.brightness}%` : "—"}</span>
      </div>
      <div className="flex items-center justify-between gap-2" title={c?.plan == null ? "Power plans are a Windows setting" : undefined}>
        <span className="text-muted-foreground">Power</span>
        <ToggleGroup type="single" value={c?.plan ?? ""} disabled={c?.plan == null} aria-label="Power plan"
          onValueChange={(v) => v && put({ plan: v as PowerPlan }, () => ipc.controlsSetPlan(v as PowerPlan))}>
          {PLANS.map((p) => <ToggleGroupItem key={p.value} value={p.value} className="px-2.5 text-xs">{p.label}</ToggleGroupItem>)}
        </ToggleGroup>
      </div>
      {note && <p role="alert" className="text-xs text-destructive">{note}</p>}
    </div>
  );
}

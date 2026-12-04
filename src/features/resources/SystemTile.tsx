import { BatteryCharging, BatteryMedium, Cpu, HardDrive, MemoryStick } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tile } from "@/features/shell/PageHeader";
import { cn } from "@/lib/utils";
import { QuickControls } from "./QuickControls";
import { SystemSwitches } from "./SystemSwitches";
import { batteryLevel, loadLevel, useBadgeOn, useResources, type Level } from "./ResourcesBadge";

const BAR: Record<Level, string> = { ok: "bg-primary", busy: "bg-amber-500", high: "bg-destructive" };
const INK: Record<Level, string> = { ok: "text-foreground", busy: "text-amber-600 dark:text-amber-400", high: "text-destructive" };

function Stat({ icon, label, value, level, note }: { icon: React.ReactNode; label: string; value: number; level: Level; note?: string | undefined }) {
  return (
    <div role="group" aria-label={`${label} ${value}%`} className="flex flex-col gap-2 rounded-lg border bg-muted/30 p-3">
      <span className="flex items-center gap-1.5 text-xs text-muted-foreground [&_svg]:size-3.5">{icon}{label}</span>
      <span className={cn("text-2xl font-semibold tabular-nums leading-none", INK[level])}>{value}%</span>
      <span className="h-1.5 overflow-hidden rounded-full bg-muted"><span className={cn("block h-full rounded-full", BAR[level])} style={{ width: `${Math.max(2, value)}%` }} /></span>
      {note && <span className="text-[11px] text-muted-foreground">{note}</span>}
    </div>
  );
}

/**
 * System resources as their own Today tile (owner 2026-12-03: "separate space … each shown in a
 * clean tile"). Off by default: reads the OS every few seconds only while switched on and Pluto
 * is on screen.
 */
export function SystemTile({ className }: { className?: string }) {
  const { on, set } = useBadgeOn();
  const r = useResources(on);
  return (
    <Tile className={className} title="System">
      {!on ? (
        <div className="grid h-full place-items-center py-6 text-center">
          <div className="space-y-2">
            <p className="text-[13px] text-muted-foreground">CPU, memory, disk and battery. Read only while Pluto is on screen; nothing is kept or sent.</p>
            <Button size="sm" variant="outline" onClick={() => void set(true)}>Show system resources</Button>
          </div>
        </div>
      ) : !r ? (
        <p className="py-6 text-center text-[13px] text-muted-foreground">Reading…</p>
      ) : (
        <div className="grid grid-cols-2 gap-2.5">
          <Stat icon={<Cpu />} label="CPU" value={r.cpu} level={loadLevel(r.cpu)} />
          <Stat icon={<MemoryStick />} label="Memory" value={r.ram} level={loadLevel(r.ram)} />
          <Stat icon={<HardDrive />} label="Disk used" value={r.disk} level={loadLevel(r.disk)} />
          {r.battery != null ? (
            <Stat icon={r.charging ? <BatteryCharging /> : <BatteryMedium />} label="Battery" value={r.battery} level={batteryLevel(r.battery, r.charging ?? false)} note={r.charging ? "Charging" : undefined} />
          ) : (
            <div className="grid place-items-center rounded-lg border border-dashed p-3 text-xs text-muted-foreground">No battery</div>
          )}
        </div>
      )}
      <QuickControls />
      <SystemSwitches />
    </Tile>
  );
}

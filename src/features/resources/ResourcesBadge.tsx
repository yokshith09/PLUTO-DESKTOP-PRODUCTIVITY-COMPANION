import { useEffect, useState } from "react";
import { BatteryCharging, BatteryLow, BatteryMedium, Cpu, HardDrive, MemoryStick } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ipc, type Resources } from "@/ipc";
import { cn } from "@/lib/utils";

/**
 * System resources badge (P5 item 4, FR-73): CPU, RAM, disk and battery under the sidebar.
 * Off by default (Settings → General). Reads the OS every few seconds, and only while the
 * dashboard is on screen; nothing is kept or sent.
 */
export const BADGE_PREF = "ui.resources_badge";
const EVERY_MS = 3000;
const KEY = ["prefs", BADGE_PREF] as const;

export function useBadgeOn() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: KEY, queryFn: async () => (await ipc.prefsGet(BADGE_PREF)) === true });
  const set = async (on: boolean) => {
    qc.setQueryData(KEY, on);
    await ipc.prefsSet(BADGE_PREF, on);
  };
  return { on: data ?? false, set };
}

export type Level = "ok" | "busy" | "high";
/** Same rule as `pluto_core::resources`: busy from 70 %, high from 90 %. */
export const loadLevel = (p: number): Level => (p >= 90 ? "high" : p >= 70 ? "busy" : "ok");
/** Battery: busy under 20 %, high under 10 %, fine while charging. */
export const batteryLevel = (p: number, charging: boolean): Level => (charging ? "ok" : p < 10 ? "high" : p < 20 ? "busy" : "ok");

const TONE: Record<Level, string> = { ok: "text-muted-foreground", busy: "text-amber-600 dark:text-amber-400", high: "text-destructive" };

/** Reads while `on` and the page is visible; stops the moment either changes. */
export function useResources(on: boolean) {
  const [r, setR] = useState<Resources | null>(null);
  useEffect(() => {
    if (!on) { setR(null); return; }
    let timer: number | undefined;
    let live = true;
    const read = async () => {
      if (document.visibilityState !== "visible") return;
      try { const next = await ipc.systemResources(); if (live) setR(next); } catch { /* keep the last reading */ }
    };
    const start = () => { if (timer === undefined) { void read(); timer = window.setInterval(() => void read(), EVERY_MS); } };
    const stop = () => { if (timer !== undefined) { clearInterval(timer); timer = undefined; } };
    const onVis = () => (document.visibilityState === "visible" ? start() : stop());
    onVis();
    document.addEventListener("visibilitychange", onVis);
    return () => { live = false; stop(); document.removeEventListener("visibilitychange", onVis); };
  }, [on]);
  return r;
}

function Stat({ icon, label, value, level }: { icon: React.ReactNode; label: string; value: number; level: Level }) {
  return (
    <span className={cn("flex items-center gap-1 tabular-nums [&_svg]:size-3 [&_svg]:shrink-0", TONE[level])} title={`${label} ${value}%`} aria-label={`${label} ${value}%`}>
      {icon}<span className="hidden lg:inline">{value}%</span>
    </span>
  );
}

export function ResourcesBadge() {
  const { on } = useBadgeOn();
  const r = useResources(on);
  if (!on || !r) return null;
  const battery = r.battery ?? null;
  const charging = r.charging ?? false;
  return (
    <div role="status" aria-label="System resources" className="flex flex-col items-center gap-1 px-1 py-1.5 text-[11px] lg:flex-row lg:flex-wrap lg:justify-between lg:px-2.5">
      <Stat icon={<Cpu />} label="CPU" value={r.cpu} level={loadLevel(r.cpu)} />
      <Stat icon={<MemoryStick />} label="Memory" value={r.ram} level={loadLevel(r.ram)} />
      <Stat icon={<HardDrive />} label="Disk used" value={r.disk} level={loadLevel(r.disk)} />
      {battery !== null && (
        <Stat icon={charging ? <BatteryCharging /> : battery < 20 ? <BatteryLow /> : <BatteryMedium />} label={charging ? "Battery, charging," : "Battery"} value={battery} level={batteryLevel(battery, charging)} />
      )}
    </div>
  );
}

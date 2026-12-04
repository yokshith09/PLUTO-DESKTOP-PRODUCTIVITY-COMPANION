import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Mic, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { ipc, type Volume } from "@/ipc";

const KEY = ["volume"] as const;

/**
 * Quick controls (P5b item 6, first part): the computer's speaker volume and mute, and the
 * microphone mute. Reads the real state; Wi-Fi, Bluetooth and brightness come later.
 */
export function QuickControls() {
  const qc = useQueryClient();
  const { data: v, isError } = useQuery({ queryKey: KEY, queryFn: ipc.volumeGet, retry: false, refetchInterval: 5000, staleTime: 2000 });
  // Shown at once, then confirmed by what the computer reports.
  const put = (change: Partial<Volume>, p: Promise<Volume>) => {
    const before = qc.getQueryData<Volume>(KEY);
    if (before) qc.setQueryData(KEY, { ...before, ...change });
    void p.then((next) => qc.setQueryData(KEY, next), () => { if (before) qc.setQueryData(KEY, before); });
  };
  if (isError) return <p className="mt-3 text-xs text-muted-foreground">Volume can't be read on this computer.</p>;
  if (!v) return <p role="status" className="mt-3 rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">Reading volume…</p>;
  return (
    <div className="mt-3 flex items-center gap-3 rounded-lg border bg-muted/30 px-3 py-2">
      <Button size="icon" variant="ghost" className="size-8" aria-label={v?.muted ? "Unmute speakers" : "Mute speakers"} aria-pressed={v?.muted ?? false} disabled={!v} onClick={() => v && put({ muted: !v.muted }, ipc.volumeMute(!v.muted))}>
        {v?.muted ? <VolumeX /> : <Volume2 />}
      </Button>
      <Slider className="flex-1" min={0} max={100} step={2} value={[v?.level ?? 0]} disabled={!v} aria-label="Volume" onValueChange={([n]) => n !== undefined && qc.setQueryData(KEY, { level: n, muted: v?.muted ?? false })} onValueCommit={([n]) => n !== undefined && put({ level: n }, ipc.volumeSet(n))} />
      <span className="w-9 text-right text-xs tabular-nums text-muted-foreground">{v ? `${v.level}%` : ""}</span>
      <Button size="sm" variant="outline" className="h-8" onClick={() => void ipc.micToggle().catch(() => undefined)}><Mic />Mic</Button>
    </div>
  );
}

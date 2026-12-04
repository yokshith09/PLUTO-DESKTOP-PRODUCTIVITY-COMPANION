import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ClipboardCopy, ListPlus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { usePref } from "@/features/guide/usePref";
import { Tile } from "@/features/shell/PageHeader";
import { errorMessage, ipc } from "@/ipc";

export const CLIPBOARD_PREF = "ui.clipboard_history";
export const parseClipboardOn = (raw: unknown): boolean => raw === true;

/** "2 min ago", "1 h ago": how long since a copy. */
export function ago(at: number, now = Date.now()): string {
  const min = Math.max(0, Math.round((now - at) / 60_000));
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  return `${Math.round(min / 60)} h ago`;
}

/**
 * Clipboard history (P5b item 10; owner ok 2026-12-04). Off by default; the last 25 text copies,
 * in memory only, gone when Pluto quits. Copy one back, or turn it into a task.
 */
export function ClipboardTile({ className }: { className?: string }) {
  const qc = useQueryClient();
  const pref = usePref(CLIPBOARD_PREF, parseClipboardOn);
  const on = pref.value ?? false;
  const { data } = useQuery({ queryKey: ["clipboard"], queryFn: ipc.clipboardList, enabled: on, refetchInterval: on ? 2000 : false });
  const [note, setNote] = useState<string | null>(null);
  const say = (text: string) => { setNote(text); window.setTimeout(() => setNote(null), 2500); };
  const run = (p: Promise<unknown>, done: string) => void p.then(() => say(done), (e) => say(errorMessage(e)));

  if (!on) {
    return (
      <Tile className={className} title="Clipboard">
        <div className="grid h-full place-items-center py-6 text-center">
          <div className="space-y-2">
            <p className="text-[13px] text-muted-foreground">The last 25 things you copied, kept in memory only and gone when Pluto quits. Copies a password manager marks as secret are skipped.</p>
            <Button size="sm" variant="outline" onClick={() => void pref.set(true)}>Turn on clipboard history</Button>
          </div>
        </div>
      </Tile>
    );
  }
  const items = data?.items ?? [];
  return (
    <Tile className={className} title="Clipboard">
      {data && !data.supported ? (
        <p className="py-6 text-center text-[13px] text-muted-foreground">Clipboard history works on Windows for now.</p>
      ) : items.length === 0 ? (
        <p className="py-6 text-center text-[13px] text-muted-foreground">Copy something and it shows here.</p>
      ) : (
        <ul className="divide-y rounded-lg border" aria-label="Clipboard history">
          {items.slice(0, 8).map((c) => (
            <li key={c.id} className="flex items-center gap-2 px-3 py-2">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px]">{c.text}</span>
                <span className="text-[11px] text-muted-foreground">{ago(c.at)}</span>
              </span>
              <Button size="icon" variant="ghost" className="size-7" aria-label={`Copy "${c.text.slice(0, 40)}"`} onClick={() => run(ipc.clipboardCopy(c.id), "Copied")}><ClipboardCopy /></Button>
              <Button size="icon" variant="ghost" className="size-7" aria-label={`Make a task of "${c.text.slice(0, 40)}"`} onClick={() => run(ipc.taskQuickAdd(c.text.slice(0, 200)).then(() => qc.invalidateQueries()), "Added to tasks")}><ListPlus /></Button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2 flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span role="status">{note ?? (items.length > 8 ? `${items.length - 8} more kept` : "")}</span>
        <span className="flex gap-1">
          {items.length > 0 && <Button size="sm" variant="ghost" onClick={() => run(ipc.clipboardClear().then(() => qc.invalidateQueries({ queryKey: ["clipboard"] })), "Cleared")}><Trash2 />Clear</Button>}
          <Button size="sm" variant="ghost" onClick={() => void pref.set(false)}>Turn off</Button>
        </span>
      </div>
    </Tile>
  );
}

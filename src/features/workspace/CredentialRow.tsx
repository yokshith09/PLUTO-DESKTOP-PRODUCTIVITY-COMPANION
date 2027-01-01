import { useCallback, useEffect, useRef, useState } from "react";
import { Copy, Eye, EyeOff, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/ConfirmAction";
import { errorMessage, ipc, type Credential, type VaultState } from "@/ipc";
import { onCommand } from "@/ipc/transport";
import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";
import { LOCKED, useVault } from "./useVault";

/** How long a value stays on the page. */
export const SHOW_MS = 30_000;

/**
 * A value on the page, held here and nowhere else. It is dropped after 30 seconds, when the vault
 * locks, when the page is hidden and when the row goes away; an answer that arrives after that is
 * not used.
 */
function useShown(id: string) {
  const [value, setValue] = useState<string | null>(null);
  const asked = useRef(0);
  const hide = useCallback(() => { asked.current += 1; setValue(null); }, []);
  useEffect(() => {
    const offCommand = onCommand((c) => { if (c === LOCKED) hide(); });
    const onHidden = () => { if (document.hidden) hide(); };
    document.addEventListener("visibilitychange", onHidden);
    return () => { asked.current += 1; offCommand(); document.removeEventListener("visibilitychange", onHidden); };
  }, [hide]);
  useEffect(() => {
    if (value === null) return;
    const t = setTimeout(hide, SHOW_MS);
    return () => clearTimeout(t);
  }, [value, hide]);
  const show = async () => {
    const mine = ++asked.current;
    const got = await ipc.vaultReveal(id);
    if (asked.current === mine) setValue(got);
  };
  return { value, show, hide };
}

const day = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString([], { year: "numeric", month: "short", day: "numeric" });

export function dateLine(c: Credential, now = new Date()): string | null {
  if (!c.rotate_by) return null;
  return new Date(`${c.rotate_by}T23:59:59`) < now ? `Time to change it (was ${day(c.rotate_by)})` : `Change by ${day(c.rotate_by)}`;
}

export function CredentialRow({ credential: c, state, onChange, showProject = false }: { credential: Credential; state: VaultState; onChange: () => void; showProject?: boolean }) {
  const { run, refresh } = useVault();
  const { value, show, hide } = useShown(c.id);
  const open = state === "open";
  const unreadable = state === "missing" || state === "damaged" || state === "key_lost";
  const attempt = async (work: Promise<unknown>, done?: string) => {
    try { await work; if (done) notify.success(done, { description: "It leaves the clipboard in 30 seconds." }); } catch (e) { notify.error(errorMessage(e)); await refresh(); }
  };
  const when = dateLine(c);
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-2 py-2.5">
      <div className="min-w-40 flex-1">
        <p className="break-all font-mono text-[13px] font-medium">{c.name}</p>
        <p className="text-[12px] text-muted-foreground">
          {showProject && <>{c.project || "No project"} · </>}
          <span className={cn(!c.stored && "font-medium text-foreground")}>{c.stored ? "Value stored" : unreadable ? "Can't be read" : "No value yet"}</span>
          {when && <> · <span className={cn(c.due && "font-medium text-foreground")}>{when}</span></>}
        </p>
      </div>
      <div className="flex items-center gap-1">
        {c.stored && open && (
          <>
            <Button size="sm" variant="ghost" aria-label={value === null ? `Show ${c.name}` : `Hide ${c.name}`} onClick={() => (value === null ? void attempt(show()) : hide())}>{value === null ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}{value === null ? "Show" : "Hide"}</Button>
            <Button size="sm" variant="ghost" aria-label={`Copy ${c.name}`} onClick={() => void attempt(ipc.vaultCopy(c.id), "Copied")}><Copy className="size-3.5" />Copy</Button>
          </>
        )}
        <Button size={c.stored || unreadable ? "icon-sm" : "sm"} variant={c.stored || unreadable ? "ghost" : "outline"} aria-label={c.stored || unreadable ? `Change ${c.name}` : `Add a value for ${c.name}`} onClick={onChange}>{c.stored || unreadable ? <Pencil className="size-3.5" /> : "Add value"}</Button>
        <ConfirmAction message={c.stored ? `Delete ${c.name} and its value? It can't be brought back.` : `Delete ${c.name}?`} onConfirm={() => void run(ipc.credentialDelete(c.id))}>
          <Button size="icon-sm" variant="ghost" aria-label={`Delete ${c.name}`}><Trash2 className="size-3.5" /></Button>
        </ConfirmAction>
      </div>
      {value !== null && (
        <div className="w-full">
          {/* Not selectable: copying by hand would skip the marks that keep it out of clipboard history. */}
          <pre aria-label={`Value of ${c.name}`} tabIndex={0} className="max-h-40 select-none overflow-auto whitespace-pre-wrap break-all rounded-md bg-muted px-3 py-2 font-mono text-[12.5px] outline-none focus-visible:ring-2 focus-visible:ring-ring">{value}</pre>
          <p className="mt-1 text-[11.5px] text-muted-foreground">Hidden again after 30 seconds. Use Copy to take it with you.</p>
        </div>
      )}
    </li>
  );
}

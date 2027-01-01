import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Presets } from "@/components/Presets";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { errorMessage, ipc, type Credential } from "@/ipc";
import { ymd } from "@/lib/dates";
import { VaultDoor } from "./VaultDoor";
import { useVault } from "./useVault";

const inMonths = (n: number) => { const d = new Date(); d.setMonth(d.getMonth() + n); return ymd(d); };
const LABEL = "mb-1 block text-[12.5px] font-medium";

/**
 * A new credential, or changing one. The value is typed into a field that shows dots; a text area
 * because keys can have several lines, which a password field would quietly drop.
 */
export function CredentialForm({ start, project, projects, onClose }: { start?: Credential | undefined; project: string; projects?: string[]; onClose: () => void }) {
  const { status, refresh } = useVault();
  const [name, setName] = useState(start?.name ?? "");
  const [place, setPlace] = useState(start?.project ?? project);
  const [value, setValue] = useState("");
  const [date, setDate] = useState(start?.rotate_by ?? "");
  const [error, setError] = useState<string | null>(null);
  const [door, setDoor] = useState(false);
  const [busy, setBusy] = useState(false);
  const open = status?.state === "open";
  // Locked while typing: what was typed doesn't stay behind.
  useEffect(() => { if (!open) setValue(""); }, [open]);
  const save = async () => {
    setError(null);
    setBusy(true);
    try {
      await ipc.credentialSave({ id: start?.id ?? null, project: place, name, rotate_by: date || null }, value || null);
      setValue("");
      await refresh();
      onClose();
    } catch (e) { setError(errorMessage(e)); await refresh(); }
    setBusy(false);
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-md gap-4 overflow-y-auto p-5">
        <div>
          <DialogTitle className="text-base font-semibold">{start ? `Change ${start.name}` : "Add a credential"}</DialogTitle>
          <DialogDescription className="mt-0.5 text-[12.5px] text-muted-foreground">Only the value is secret. The name, project and date are not encrypted.</DialogDescription>
        </div>
        {door && status && !open ? <VaultDoor status={status} /> : (
          <form aria-label="Credential" className="space-y-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
            <div>
              <label htmlFor="credential-name" className={LABEL}>Name</label>
              <Input id="credential-name" autoFocus={!start} value={name} onChange={(e) => setName(e.target.value)} placeholder="STRIPE_KEY" maxLength={100} spellCheck={false} autoComplete="off" className="font-mono text-[13px]" />
            </div>
            {projects && (
              <div>
                <label htmlFor="credential-project" className={LABEL}>Project</label>
                <select id="credential-project" value={place} onChange={(e) => setPlace(e.target.value)} className="h-9 w-full rounded-md border border-input bg-card px-2 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <option value="">No project</option>
                  {[...new Set([...projects, ...(place ? [place] : [])])].map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
            )}
            <div>
              <label htmlFor="credential-value" className={LABEL}>{start?.stored ? "New value" : "Value"}</label>
              {open ? (
                <>
                  <textarea id="credential-value" rows={2} value={value} onChange={(e) => setValue(e.target.value)} aria-describedby="credential-value-hint" spellCheck={false} autoComplete="off" autoCorrect="off" autoCapitalize="off" data-gramm="false"
                    className="w-full resize-y rounded-md border border-input bg-transparent px-3 py-2 font-mono text-[13px] outline-none [-webkit-text-security:disc] focus-visible:ring-2 focus-visible:ring-ring" />
                  <p id="credential-value-hint" className="mt-1 text-[12px] text-muted-foreground">{start?.stored ? "Leave it empty to keep the value you have." : "You can leave it empty and add it later."}</p>
                </>
              ) : (
                <p className="flex flex-wrap items-center gap-2 rounded-md bg-muted px-3 py-2 text-[12.5px] text-muted-foreground"><span className="flex-1">{status?.state === "none" ? "Make the vault to store a value." : status?.state === "locked" ? "Unlock the vault to store a value." : "The vault can't be opened right now."}</span><Button type="button" size="sm" variant="outline" onClick={() => setDoor(true)}>{status?.state === "none" ? "Make the vault" : status?.state === "locked" ? "Unlock" : "See why"}</Button></p>
              )}
            </div>
            <div>
              <label htmlFor="credential-date" className={LABEL}>Change it by <span className="font-normal text-muted-foreground">(optional)</span></label>
              <Input id="credential-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              <Presets label="Quick dates" value={date} onPick={setDate} options={[{ label: "3 months", value: inMonths(3) }, { label: "6 months", value: inMonths(6) }, { label: "1 year", value: inMonths(12) }, { label: "No date", value: "" }]} />
              <p className="mt-1.5 text-[12px] text-muted-foreground">Your pet reminds you a week before. The reminder shows the name only.</p>
            </div>
            {error && <p role="alert" className="text-[12.5px] text-destructive">{error}</p>}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
              <Button type="submit" disabled={busy || !name.trim()}>Save</Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

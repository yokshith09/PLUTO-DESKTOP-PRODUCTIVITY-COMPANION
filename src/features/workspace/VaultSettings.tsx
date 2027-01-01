import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Row, Section } from "@/features/settings/parts";
import { errorMessage, ipc, type VaultStatus } from "@/ipc";
import { notify } from "@/lib/notify";
import { EraseVault } from "./VaultDoor";
import { useVault } from "./useVault";

type Ask = "set" | "change" | "remove";
const SAY: Record<Ask, [string, string, string]> = {
  set: ["Set a vault password", "You will type it each time the vault is opened. If you forget it, nobody can open the vault: there is no recovery key.", "Set password"],
  change: ["Change the vault password", "Everything in the vault is encrypted again with a new key.", "Change password"],
  remove: ["Remove the vault password?", "The vault then opens with one click for anyone using your account. This computer keeps the key.", "Remove password"],
};

function PasswordDialog({ ask, onClose }: { ask: Ask; onClose: () => void }) {
  const { refresh } = useVault();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [title, about, verb] = SAY[ask];
  const submit = async () => {
    setError(null);
    if (ask !== "remove" && next !== again) return setError("The two passwords are not the same.");
    setBusy(true);
    try {
      await ipc.vaultPassword(ask === "set" ? null : current, ask === "remove" ? null : next);
      notify.success({ set: "Vault password set", change: "Vault password changed", remove: "Vault password removed" }[ask]);
      await refresh();
      onClose();
    } catch (e) { setError(errorMessage(e)); await refresh(); }
    setBusy(false);
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm gap-3 p-5">
        <DialogTitle className="text-base font-semibold">{title}</DialogTitle>
        <DialogDescription className="text-[13px] text-muted-foreground">{about}</DialogDescription>
        <form aria-label={title} className="space-y-3" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          {ask !== "set" && <Input autoFocus type="password" value={current} onChange={(e) => setCurrent(e.target.value)} aria-label="Current password" placeholder="Current password" autoComplete="current-password" />}
          {ask !== "remove" && <Input autoFocus={ask === "set"} type="password" value={next} onChange={(e) => setNext(e.target.value)} aria-label="New password" placeholder="New password, at least 8 characters" autoComplete="new-password" />}
          {ask !== "remove" && <Input type="password" value={again} onChange={(e) => setAgain(e.target.value)} aria-label="Repeat the password" placeholder="Repeat the password" autoComplete="new-password" />}
          {error && <p role="alert" className="text-[12px] text-destructive">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={onClose}>Cancel</Button>
            <Button type="submit" size="sm" disabled={busy || (ask !== "set" && !current) || (ask !== "remove" && !next)}>{verb}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Shown while the vault is open. */
export function VaultSettings({ status }: { status: VaultStatus }) {
  const { run } = useVault();
  const [ask, setAsk] = useState<Ask | null>(null);
  return (
    <>
      <Section title="Vault settings">
        <Row label="Lock after" hint="Without use. It also locks when the computer sleeps, the screen is locked or Pluto quits.">
          <select aria-label="Lock after" value={status.lock_minutes} onChange={(e) => void run(ipc.vaultLockMinutes(Number(e.target.value)))} className="h-9 rounded-md border border-input bg-card px-2 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {[5, 15, 30, 60].map((m) => <option key={m} value={m}>{m} minutes</option>)}
          </select>
        </Row>
        <Row label="Vault password" hint={status.has_password ? "On. The password is the only way in." : "Off. This computer keeps the key, and the vault opens with one click."}>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setAsk(status.has_password ? "change" : "set")}>{status.has_password ? "Change…" : "Set a password…"}</Button>
            {status.has_password && status.key_store && <Button variant="ghost" size="sm" onClick={() => setAsk("remove")}>Remove…</Button>}
          </div>
        </Row>
        <Row label="Erase the vault" hint="Deletes every value from this computer. The names stay.">
          <EraseVault><Button variant="destructive" size="sm">Erase…</Button></EraseVault>
        </Row>
      </Section>
      {ask && <PasswordDialog ask={ask} onClose={() => setAsk(null)} />}
    </>
  );
}

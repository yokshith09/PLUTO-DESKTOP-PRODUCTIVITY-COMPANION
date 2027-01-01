import { useState, type ReactNode } from "react";
import { KeyRound, Lock, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { errorMessage, ipc, type VaultStatus } from "@/ipc";
import { useVault } from "./useVault";

const LINK = "rounded text-primary underline outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** What to do when the vault isn't open, whatever the reason. Nothing when it is. */
export function VaultDoor({ status }: { status: VaultStatus }) {
  if (status.state === "none") return <Create needsPassword={!status.key_store} />;
  if (status.state === "locked") return <Unlock hasPassword={status.has_password} />;
  if (status.state === "open") return null;
  return <CantOpen status={status} />;
}

function Card({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-md space-y-3 rounded-xl border bg-card p-6">
      <h2 className="flex items-center gap-2 text-sm font-semibold">{icon}{title}</h2>
      {children}
    </div>
  );
}

/** Passwords are cleared from the fields as soon as they were used. */
function Create({ needsPassword }: { needsPassword: boolean }) {
  const { refresh } = useVault();
  const [wanted, setWanted] = useState(false);
  const [pw, setPw] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const withPassword = wanted || needsPassword;
  const submit = async () => {
    setError(null);
    if (withPassword && pw !== again) return setError("The two passwords are not the same.");
    setBusy(true);
    try {
      await ipc.vaultCreate(withPassword ? pw : null);
      setPw(""); setAgain("");
      await refresh();
    } catch (e) { setError(errorMessage(e)); }
    setBusy(false);
  };
  return (
    <Card icon={<KeyRound aria-hidden className="size-4 text-primary" />} title="Make your vault">
      <form aria-label="Make your vault" className="space-y-3" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <p className="text-[12.5px] text-muted-foreground">One encrypted file on this computer for the passwords and keys your projects use. Nothing is sent anywhere. {withPassword ? "Only your password opens it" : "This computer keeps the key to it"}, and it locks itself after 15 minutes without use.</p>
        {needsPassword
          ? <p className="text-[12.5px] text-muted-foreground">This computer has no place to keep the key, so the vault needs a password.</p>
          : <label className="flex items-start gap-2.5 text-[13px]"><input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={wanted} onChange={(e) => setWanted(e.target.checked)} /><span>Also ask for a vault password<span className="block text-[12px] text-muted-foreground">Safer when others can use your computer, and the vault can be opened again after Windows is reinstalled.</span></span></label>}
        {withPassword && (
          <>
            <Input autoFocus type="password" value={pw} onChange={(e) => setPw(e.target.value)} aria-label="Vault password" placeholder="Vault password" autoComplete="new-password" />
            <Input type="password" value={again} onChange={(e) => setAgain(e.target.value)} aria-label="Repeat the password" placeholder="Repeat the password" autoComplete="new-password" />
            <p className="text-[12px] font-medium">If you forget this password, nobody can open the vault. There is no recovery key.</p>
          </>
        )}
        {error && <p role="alert" className="text-[12px] text-destructive">{error}</p>}
        <Button type="submit" className="w-full" disabled={busy || (withPassword && !pw)}>Make the vault</Button>
      </form>
    </Card>
  );
}

function Unlock({ hasPassword }: { hasPassword: boolean }) {
  const { refresh } = useVault();
  const [pw, setPw] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setError(null);
    setBusy(true);
    try {
      await ipc.vaultUnlock(hasPassword ? pw : null);
      setPw("");
    } catch (e) { setError(errorMessage(e)); }
    await refresh();
    setBusy(false);
  };
  return (
    <Card icon={<Lock aria-hidden className="size-4 text-primary" />} title="The vault is locked">
      <form aria-label="Unlock the vault" className="space-y-3" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        {hasPassword && <Input autoFocus type="password" value={pw} onChange={(e) => setPw(e.target.value)} aria-label="Vault password" placeholder="Vault password" autoComplete="current-password" />}
        {error && <p role="alert" className="text-[12px] text-destructive">{error}</p>}
        <Button type="submit" className="w-full" disabled={busy || (hasPassword && !pw)}>{busy ? "Opening…" : "Unlock"}</Button>
        {hasPassword && <p className="text-center text-[12px] text-muted-foreground">Forgot the password? The values can&apos;t be recovered. <EraseVault><button type="button" className={LINK}>Start again</button></EraseVault></p>}
      </form>
    </Card>
  );
}

const WHY: Record<"missing" | "damaged" | "key_lost", [string, string]> = {
  missing: ["The vault file is gone", "Pluto made a vault before, but vault.bin is no longer in its data folder. Pluto has not made a new one."],
  damaged: ["The vault can't be opened", "vault.bin was changed or damaged outside Pluto, so Pluto won't use it. Nothing was written over it."],
  key_lost: ["The vault can't be opened", "This computer no longer has the key to it. That happens when Windows or macOS was reinstalled, or the file came from another computer. The vault had no password, so the values can't be recovered."],
};

function CantOpen({ status }: { status: VaultStatus }) {
  const { run } = useVault();
  const [title, why] = WHY[status.state as keyof typeof WHY];
  return (
    <Card icon={<TriangleAlert aria-hidden className="size-4 text-destructive" />} title={title}>
      <p className="text-[12.5px] text-muted-foreground">{why}</p>
      {status.backup && status.state !== "key_lost" && (
        <div className="space-y-2">
          <p className="text-[12.5px] text-muted-foreground">There is an earlier copy from before the last change. The newest value may be missing in it.</p>
          <Button className="w-full" onClick={() => void run(ipc.vaultRestore())}>Use the earlier copy</Button>
        </div>
      )}
      <EraseVault><Button variant="outline" className="w-full">Start again with an empty vault…</Button></EraseVault>
    </Card>
  );
}

/** Asks for a word: every value is lost. The names stay. */
export function EraseVault({ children }: { children: ReactNode }) {
  const { run } = useVault();
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState("");
  const close = () => { setOpen(false); setWord(""); };
  return (
    <>
      <span className="contents" onClick={() => setOpen(true)}>{children}</span>
      <Dialog open={open} onOpenChange={(o) => !o && close()}>
        <DialogContent className="max-w-sm gap-3 p-5">
          <DialogTitle className="text-base font-semibold">Erase every value in the vault?</DialogTitle>
          <DialogDescription className="text-[13px] text-muted-foreground">
            All stored passwords and keys are deleted from this computer, with the earlier copy. This can&apos;t be undone. The names and dates stay, without values. Type <span className="font-mono font-semibold text-foreground">ERASE</span> to confirm.
          </DialogDescription>
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); if (word === "ERASE") void run(ipc.vaultErase(word)).then((ok) => ok && close()); }}>
            <Input value={word} onChange={(e) => setWord(e.target.value)} aria-label="Type ERASE to confirm" autoComplete="off" spellCheck={false} />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={close}>Cancel</Button>
              <Button type="submit" variant="destructive" size="sm" disabled={word !== "ERASE"}>Erase the vault</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

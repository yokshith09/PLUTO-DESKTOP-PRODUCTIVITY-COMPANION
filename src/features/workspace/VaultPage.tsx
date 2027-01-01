import { useState } from "react";
import { ArrowLeft, CalendarClock, KeyRound, Lock, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeader, Tile } from "@/features/shell/PageHeader";
import { errorMessage, ipc, type Credential } from "@/ipc";
import { CredentialForm } from "./CredentialForm";
import { CredentialRow } from "./CredentialRow";
import { VaultDoor } from "./VaultDoor";
import { VaultSettings } from "./VaultSettings";
import { useVault } from "./useVault";

/** Every credential of every project, what is due to be changed, and the vault's own settings. */
export function VaultPage({ projects, onBack }: { projects: string[]; onBack: () => void }) {
  const { status, error, credentials, loaded, run } = useVault();
  const [form, setForm] = useState<Credential | "new" | null>(null);
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const list = credentials.filter((c) => !q || `${c.name} ${c.project}`.toLowerCase().includes(q));
  const due = credentials.filter((c) => c.due).sort((a, b) => (a.rotate_by ?? "").localeCompare(b.rotate_by ?? ""));
  const groups = [...new Set(list.map((c) => c.project))];
  const state = status?.state;
  const row = (c: Credential, showProject = false) => state && <CredentialRow key={c.id} credential={c} state={state} showProject={showProject} onChange={() => setForm(c)} />;
  return (
    <div className="space-y-5">
      <button type="button" onClick={onBack} className="flex items-center gap-1 rounded text-[12.5px] text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"><ArrowLeft className="size-3.5" />All projects</button>
      <PageHeader title="Vault" description="Passwords and keys for your projects, encrypted on this computer."
        actions={
          <>
            {credentials.length > 5 && (
              <label className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search names" aria-label="Search names" className="h-9 w-48 pl-8" />
              </label>
            )}
            {state === "open" && <Button variant="outline" onClick={() => void run(ipc.vaultLock())}><Lock />Lock now</Button>}
            {state !== "none" && <Button onClick={() => setForm("new")}><Plus />Add</Button>}
          </>
        } />
      {error && <p role="alert" className="text-[13px] text-destructive">{errorMessage(error)}</p>}
      {status && <VaultDoor status={status} />}
      {due.length > 0 && (
        <Tile title="Time to change" count={due.length}>
          <ul aria-label="Time to change" className="divide-y">{due.map((c) => row(c, true))}</ul>
        </Tile>
      )}
      {status && loaded && (credentials.length > 0 || state === "open") && (
        <Tile title="All credentials" count={credentials.length || undefined}>
          {credentials.length === 0 ? (
            <div className="px-2 py-8 text-center">
              <span className="mx-auto mb-3 grid size-10 place-items-center rounded-lg bg-muted text-muted-foreground"><KeyRound className="size-5" aria-hidden /></span>
              <p className="text-[13px] font-medium">Nothing in the vault yet</p>
              <p className="mx-auto mt-1 max-w-sm text-[12px] text-muted-foreground">Add a password or key here, or open a project&apos;s Setup tab and take the names from its .env file.</p>
              <Button size="sm" className="mt-3" onClick={() => setForm("new")}><Plus />Add the first one</Button>
            </div>
          ) : list.length === 0 ? (
            <p className="px-2 py-6 text-center text-[13px] text-muted-foreground">No names match “{query}”.</p>
          ) : groups.map((g) => (
            <section key={g} aria-label={g || "No project"} className="mb-3 last:mb-0">
              <h3 className="px-2 pb-1 text-[12px] font-semibold text-muted-foreground">{g || "No project"}</h3>
              <ul aria-label={g || "No project"} className="divide-y">{list.filter((c) => c.project === g).map((c) => row(c))}</ul>
            </section>
          ))}
        </Tile>
      )}
      {loaded && credentials.length > 0 && due.length === 0 && (
        <p className="flex items-center gap-2 px-1 text-[12.5px] text-muted-foreground"><CalendarClock className="size-4 shrink-0" aria-hidden />Nothing needs changing this week. Give a credential a date and your pet reminds you a week before.</p>
      )}
      {status && state === "open" && <VaultSettings status={status} />}
      <p className="px-1 text-[12px] text-muted-foreground">Values are never in an export or a backup, and no assistant can read them. Keep another copy of anything you can&apos;t replace. Programs running under your account, or someone who sees your screen while a value is shown, are outside what a vault can stop.</p>
      {form && <CredentialForm start={form === "new" ? undefined : form} project="" projects={projects} onClose={() => setForm(null)} />}
    </div>
  );
}

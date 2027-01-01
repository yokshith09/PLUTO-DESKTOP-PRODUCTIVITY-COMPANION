import { useState } from "react";
import { FileDown, FileInput, FileOutput, Lock, Plus, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tile } from "@/features/shell/PageHeader";
import { ipc, type Credential } from "@/ipc";
import { CredentialForm } from "./CredentialForm";
import { CredentialRow } from "./CredentialRow";
import { DoorDialog, ExampleDialog, ImportDialog, WriteDialog } from "./EnvDialogs";
import { useVault } from "./useVault";

/** A project's environment: the names it needs, and whether each has a value in the vault (FR-118). */
export function EnvPanel({ project, folder }: { project: string; folder: string | null }) {
  const { status, credentials, loaded, run } = useVault();
  const [name, setName] = useState("");
  const [form, setForm] = useState<Credential | null>(null);
  const [dialog, setDialog] = useState<"import" | "example" | "write" | "door" | null>(null);
  const mine = credentials.filter((c) => c.project === project);
  const vars = mine.filter((c) => c.in_env);
  const missing = vars.filter((c) => !c.stored).length;
  const add = async () => {
    if (name.trim() && await run(ipc.credentialSave({ id: null, project, name, rotate_by: null }, null))) setName("");
  };
  const close = () => setDialog(null);
  return (
    <Tile title="Environment" count={mine.length || undefined}
      action={folder && mine.length > 0 && (
        <div className="flex gap-1">
          <Button size="sm" variant="ghost" className="h-7 text-[12px]" onClick={() => setDialog("import")}><FileInput className="size-3.5" />Import names</Button>
          {vars.length > 0 && <Button size="sm" variant="ghost" className="h-7 text-[12px]" onClick={() => setDialog("example")}><FileDown className="size-3.5" />Write .env.example</Button>}
          {vars.some((c) => c.stored) && <Button size="sm" variant="ghost" className="h-7 text-[12px]" onClick={() => setDialog("write")}><FileOutput className="size-3.5" />Write .env</Button>}
        </div>
      )}
      footer={
        <form aria-label="Add a name" className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void add(); }}>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Add a name, like DATABASE_URL" aria-label="Name" maxLength={100} spellCheck={false} autoComplete="off" className="font-mono text-[12.5px]" />
          <Button type="submit" variant="secondary" size="icon" aria-label="Add name" disabled={!name.trim()}><Plus /></Button>
        </form>
      }>
      {!loaded || !status ? null : mine.length === 0 ? (
        <div className="px-2 py-6 text-center">
          <p className="text-[13px] font-medium">No names yet</p>
          <p className="mx-auto mt-1 max-w-md text-[12px] text-muted-foreground">List the variables this project needs, like DATABASE_URL. {folder ? "Pluto can take the names from its .env or .env.example." : "Link its folder and Pluto can take the names from its .env or .env.example."} Values are kept in the vault, encrypted, only if you put them there.</p>
          {folder && <Button size="sm" variant="outline" className="mt-3" onClick={() => setDialog("import")}><FileInput />Import names</Button>}
        </div>
      ) : (
        <>
          {missing > 0 && <p role="status" className="mb-2 flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-[12.5px]"><TriangleAlert aria-hidden className="size-4 shrink-0 text-primary" />{missing === 1 ? "1 name has" : `${missing} names have`} no value in the vault.</p>}
          {status.state !== "open" && mine.some((c) => c.stored) && <p className="mb-2 flex flex-wrap items-center gap-2 px-2 text-[12.5px] text-muted-foreground"><Lock aria-hidden className="size-4 shrink-0" /><span className="flex-1">{status.state === "locked" ? "The vault is locked, so values can't be shown or copied." : "The vault can't be opened right now."}</span><Button size="sm" variant="outline" onClick={() => setDialog("door")}>{status.state === "locked" ? "Unlock" : "See why"}</Button></p>}
          <ul aria-label="Environment names" className="divide-y">
            {mine.map((c) => <CredentialRow key={c.id} credential={c} state={status.state} onChange={() => setForm(c)} />)}
          </ul>
        </>
      )}
      {form && <CredentialForm start={form} project={project} onClose={() => setForm(null)} />}
      {dialog === "import" && <ImportDialog project={project} have={mine.map((c) => c.name)} onClose={close} />}
      {dialog === "example" && <ExampleDialog project={project} onClose={close} />}
      {dialog === "door" && <DoorDialog onClose={close} />}
      {dialog === "write" && <WriteDialog project={project} onClose={close} />}
    </Tile>
  );
}

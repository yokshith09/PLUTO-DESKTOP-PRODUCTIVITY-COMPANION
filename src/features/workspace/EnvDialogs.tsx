import { useEffect, useState, type ReactNode } from "react";
import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { errorMessage, ipc, type EnvFile, type EnvPlan, type ExamplePlan, type GitState } from "@/ipc";
import { notify } from "@/lib/notify";
import { VaultDoor } from "./VaultDoor";
import { useVault } from "./useVault";

function Shell({ title, about, onClose, children }: { title: string; about: string; onClose: () => void; children: ReactNode }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-lg gap-4 overflow-y-auto p-5">
        <div>
          <DialogTitle className="text-base font-semibold">{title}</DialogTitle>
          <DialogDescription className="mt-0.5 text-[12.5px] text-muted-foreground">{about}</DialogDescription>
        </div>
        {children}
      </DialogContent>
    </Dialog>
  );
}

/** What was asked for once, when the dialog opened (and again when `again` changes). */
function useOnce<T>(ask: () => Promise<T>, again: unknown) {
  const [got, setGot] = useState<{ data?: T; error?: string }>({});
  useEffect(() => {
    let here = true;
    setGot({});
    ask().then((data) => here && setGot({ data }), (e: unknown) => here && setGot({ error: errorMessage(e) }));
    return () => { here = false; };
  }, [again]);
  return got;
}

const Problem = ({ children }: { children: ReactNode }) => <p role="alert" className="text-[12.5px] text-destructive">{children}</p>;

function Names({ title, names, note }: { title: string; names: string[]; note?: string }) {
  if (!names.length) return null;
  return (
    <div>
      <p className="text-[12.5px] font-medium">{title} <span className="font-normal text-muted-foreground">{names.length}</span></p>
      {note && <p className="text-[12px] text-muted-foreground">{note}</p>}
      <ul aria-label={title} className="mt-1 flex flex-wrap gap-1">{names.map((n) => <li key={n} className="break-all rounded bg-muted px-1.5 py-0.5 font-mono text-[11.5px]">{n}</li>)}</ul>
    </div>
  );
}
const Path = ({ path }: { path: string }) => <p className="break-all rounded-md bg-muted px-3 py-2 font-mono text-[12px]" aria-label="File">{path}</p>;

/** Names from `.env` and `.env.example`; values only when asked, and then into the vault. */
export function ImportDialog({ project, have, onClose }: { project: string; have: string[]; onClose: () => void }) {
  const { status, run } = useVault();
  const { data, error } = useOnce<EnvFile[] | null>(() => ipc.envScan(project), project);
  const [off, setOff] = useState<ReadonlySet<string>>(new Set());
  const [values, setValues] = useState(false);
  const files = data ?? [];
  const inEnv = files.find((f) => f.file === ".env")?.names.filter((n) => n.has_value).map((n) => n.name) ?? [];
  const names = [...new Set(files.flatMap((f) => f.names.map((n) => n.name)))];
  const picked = names.filter((n) => !off.has(n));
  const flip = (n: string) => setOff((was) => { const next = new Set(was); if (!next.delete(n)) next.add(n); return next; });
  const open = status?.state === "open";
  const save = async () => {
    const ok = await run(ipc.envImport(project, picked, values).then((done) => {
      const kept = done.kept.length ? ` Kept what the vault already had for ${done.kept.join(", ")}.` : "";
      if (values) notify.success(done.stored.length === 1 ? "1 value stored in the vault" : `${done.stored.length} values stored in the vault`, { description: `${kept} The .env file was not changed.`.trim() });
      else notify.success("Names added", { description: "No value was stored." });
    }));
    if (ok) onClose();
  };
  return (
    <Shell title="Import names" about="Pluto reads the names in this project's .env files. Values stay where they are unless you choose otherwise." onClose={onClose}>
      {error ? <Problem>{error}</Problem> : data === undefined ? <p className="text-[13px] text-muted-foreground">Reading…</p>
        : data === null ? <Problem>Pluto can&apos;t find this project&apos;s folder. Link it again from the menu at the top.</Problem>
        : names.length === 0 ? <p className="py-4 text-center text-[13px] text-muted-foreground">There is no .env or .env.example with names in this project&apos;s folder.</p> : (
          <form aria-label="Import names" className="space-y-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
            <p className="text-[12px] text-muted-foreground">From {files.map((f) => f.file).join(", ")}</p>
            <ul aria-label="Names found" className="grid max-h-56 gap-x-6 gap-y-2 overflow-y-auto sm:grid-cols-2">
              {names.map((n) => (
                <li key={n}><label className="flex items-start gap-2.5 text-[13px]"><Checkbox className="mt-0.5" checked={!off.has(n)} onCheckedChange={() => flip(n)} /><span className="min-w-0"><span className="block break-all font-mono text-[12.5px]">{n}</span><span className="block text-[11.5px] text-muted-foreground">{[inEnv.includes(n) ? "has a value in .env" : "no value in .env", have.includes(n) && "already in your list"].filter(Boolean).join(" · ")}</span></span></label></li>
              ))}
            </ul>
            {inEnv.length > 0 && (
              <fieldset className="space-y-2 border-t pt-3">
                <legend className="sr-only">What to import</legend>
                <label className="flex items-start gap-2.5 text-[13px]"><input type="radio" name="env-values" className="mt-0.5 size-4 accent-primary" checked={!values} onChange={() => setValues(false)} /><span>Names only</span></label>
                <label className="flex items-start gap-2.5 text-[13px]"><input type="radio" name="env-values" className="mt-0.5 size-4 accent-primary" checked={values} onChange={() => setValues(true)} /><span>Names, and put their values from .env in the vault<span className="block text-[12px] text-muted-foreground">The .env file stays as it is. A value already in the vault is kept.</span></span></label>
              </fieldset>
            )}
            {values && status && !open
              ? <p className="text-[12.5px] text-muted-foreground">{status.state === "none" ? "Make the vault first." : "Open the vault first."}</p>
              : <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" disabled={!picked.length}>{picked.length === 1 ? "Import 1 name" : `Import ${picked.length} names`}</Button></div>}
          </form>
        )}
      {values && status && !open && <VaultDoor status={status} />}
    </Shell>
  );
}

/** Opens the vault without leaving the project. */
export function DoorDialog({ onClose }: { onClose: () => void }) {
  const { status } = useVault();
  const open = status?.state === "open";
  useEffect(() => { if (open) onClose(); }, [open, onClose]);
  return <Shell title="Open the vault" about="Values can be shown and copied while it is open." onClose={onClose}>{status && <VaultDoor status={status} />}</Shell>;
}

export function ExampleDialog({ project, onClose }: { project: string; onClose: () => void }) {
  const { run } = useVault();
  const { data, error } = useOnce<ExamplePlan>(() => ipc.envExample(project, false), project);
  return (
    <Shell title="Write .env.example" about="A list of the names, without values, for others who work on this project. Safe to commit." onClose={onClose}>
      {error ? <Problem>{error}</Problem> : !data ? <p className="text-[13px] text-muted-foreground">Looking…</p> : (
        <>
          <Path path={data.path} />
          {data.adds.length === 0 ? <p className="text-[13px]">Every name is already in it. There is nothing to write.</p> : <Names title={data.exists ? "Adds" : "Makes the file with"} names={data.adds} note={data.exists ? "What is already in the file stays." : "Without values."} />}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>{data.adds.length ? "Cancel" : "Close"}</Button>
            {data.adds.length > 0 && <Button onClick={() => void run(ipc.envExample(project, true).then(() => notify.success(".env.example written", { description: data.path }))).then((ok) => ok && onClose())}>Write the file</Button>}
          </div>
        </>
      )}
    </Shell>
  );
}

const GIT: Record<GitState, string | null> = {
  ignored: null,
  no_repo: null,
  tracked: "Git already keeps this file. Your values would be in the next commit, and anyone with the repository could read them. Take .env out of Git first if you can.",
  not_ignored: "Git does not ignore this file, so it could end up in a commit. Add .env to this project's .gitignore first if you can.",
  unknown: "Pluto could not ask Git whether it ignores this file. Check that .env is in this project's .gitignore.",
};

/** Shows the path and every name that changes before anything is written. */
export function WriteDialog({ project, onClose }: { project: string; onClose: () => void }) {
  const { status, run } = useVault();
  const open = status?.state === "open";
  const [tries, setTries] = useState(0);
  const { data, error } = useOnce<EnvPlan | null>(() => (open ? ipc.envPlan(project) : Promise.resolve(null)), `${open} ${tries}`);
  const [sure, setSure] = useState(false);
  const warning = data ? GIT[data.git] : null;
  const nothing = data ? data.adds.length + data.changes.length === 0 : false;
  const write = async (shown: EnvPlan) => {
    const ok = await run(ipc.envWrite(project, shown, sure).then(() => notify.success(".env written", { description: shown.path })));
    if (ok) onClose();
    // Something changed meanwhile: show the new list, and ask again.
    else { setSure(false); setTries((n) => n + 1); }
  };
  return (
    <Shell title="Write .env" about="Pluto puts the values from the vault into this project's .env. The file is plain text: that is what your tools need." onClose={onClose}>
      {status && !open ? <VaultDoor status={status} /> : error ? <Problem>{error}</Problem> : !data ? <p className="text-[13px] text-muted-foreground">Looking…</p> : (
        <>
          <Path path={data.path} />
          <Names title="Adds" names={data.adds} />
          <Names title="Replaces" names={data.changes} note="These have another value in the file now. It will be gone." />
          <Names title="Already the same" names={data.same} />
          <Names title="No value in the vault" names={data.missing} note="Not written. If they are in the file, they stay as they are." />
          <Names title="Only in the file" names={data.others} note="They stay as they are." />
          <Names title="Check these in your tool" names={data.unusual} note="They hold characters that some tools read in another way." />
          {nothing ? <p className="text-[13px]">The file already has every value. There is nothing to write.</p> : warning ? (
            <div className="space-y-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-[12.5px]">
              <p className="flex gap-2"><TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-destructive" />{warning}</p>
              <label className="flex items-start gap-2.5"><Checkbox className="mt-0.5" checked={sure} onCheckedChange={(v) => setSure(v === true)} /><span>Write it anyway</span></label>
            </div>
          ) : <p className="text-[12px] text-muted-foreground">{data.git === "ignored" ? "Git ignores this file." : "This folder is not in a Git repository."} Only your account will be able to read it.</p>}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>{nothing ? "Close" : "Cancel"}</Button>
            {!nothing && <Button disabled={Boolean(warning) && !sure} onClick={() => void write(data)}>{data.exists ? "Update the file" : "Write the file"}</Button>}
          </div>
        </>
      )}
    </Shell>
  );
}

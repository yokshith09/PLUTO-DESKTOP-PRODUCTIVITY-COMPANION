import { useState } from "react";
import { FileSearch } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { errorMessage, ipc, type Suggestions } from "@/ipc";
import { notify } from "@/lib/notify";
import { useSetup } from "./useSetup";

/** Suggested steps and software from the project's own files. Nothing is added until asked. */
export function SuggestBar({ project, folder }: { project: string; folder: string | null }) {
  const { setup, run } = useSetup(project);
  const [found, setFound] = useState<Suggestions | null>(null);
  const [off, setOff] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  if (!setup) return null;
  const isNew = {
    steps: (found?.steps ?? []).filter((s) => !setup.steps.some((h) => h.text === s.text && h.command === s.command)),
    tools: (found?.tools ?? []).filter((t) => !setup.tools.some((h) => h.tool === t.tool)),
  };
  const look = async () => {
    setBusy(true);
    try {
      const s = await ipc.setupSuggest(project);
      if (!s) notify.error("Pluto can't find this project's folder", { description: "Link it again from the menu at the top." });
      else if (!s.steps.length && !s.tools.length) notify.success("Nothing to suggest", { description: "Pluto looks for files like package.json, Cargo.toml, requirements.txt and docker-compose.yml." });
      else { setFound(s); setOff(new Set()); }
    } catch (e) { notify.error(errorMessage(e)); }
    setBusy(false);
  };
  const flip = (key: string) => setOff((had) => { const next = new Set(had); if (!next.delete(key)) next.add(key); return next; });
  const picked = { steps: isNew.steps.filter((s) => !off.has(s.text + s.command)), tools: isNew.tools.filter((t) => !off.has(t.tool)) };
  const count = picked.steps.length + picked.tools.length;

  if (!found) {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed px-4 py-3">
        <FileSearch aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <p className="min-w-48 flex-1 text-[12.5px] text-muted-foreground">{folder ? "Pluto can suggest steps and software from this project's files. It only reads them." : "Link this project's folder and Pluto can suggest steps and software from its files."}</p>
        {folder && <Button size="sm" variant="outline" disabled={busy} onClick={() => void look()}>Look in the files</Button>}
      </div>
    );
  }
  return (
    <section aria-label="Suggestions" className="rounded-xl border border-primary/40 bg-primary/[0.06] p-4">
      <h2 className="text-[13.5px] font-semibold">Suggested for this project</h2>
      <p className="text-[12px] text-muted-foreground">From {found.files.join(", ") || "this project's folder"}</p>
      {isNew.steps.length + isNew.tools.length === 0 ? <p className="py-3 text-[13px]">Everything it suggests is already in your lists.</p> : (
        <ul className="my-3 grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {isNew.steps.map((s) => (
            <li key={s.text + s.command}><label className="flex items-start gap-2.5 text-[13px]"><Checkbox className="mt-0.5" checked={!off.has(s.text + s.command)} onCheckedChange={() => flip(s.text + s.command)} /><span className="min-w-0">{s.text}{s.command && <code className="block truncate font-mono text-[11.5px] text-muted-foreground">{s.command}</code>}</span></label></li>
          ))}
          {isNew.tools.map((t) => (
            <li key={t.tool}><label className="flex items-start gap-2.5 text-[13px]"><Checkbox className="mt-0.5" checked={!off.has(t.tool)} onCheckedChange={() => flip(t.tool)} /><span>Needs {t.tool}{t.want && <span className="font-mono text-[11.5px] text-muted-foreground"> {t.want}</span>}</span></label></li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        {count > 0 && <Button size="sm" onClick={() => void run(ipc.setupAdd(project, picked.steps, picked.tools), true).then((ok) => ok && setFound(null))}>Add {count === 1 ? "1 item" : `${count} items`}</Button>}
        <Button size="sm" variant="ghost" onClick={() => setFound(null)}>{count > 0 ? "Not now" : "Close"}</Button>
      </div>
    </section>
  );
}

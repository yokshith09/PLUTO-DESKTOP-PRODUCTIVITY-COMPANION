import { useState } from "react";
import { ArrowDown, ArrowUp, Copy, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Tile } from "@/features/shell/PageHeader";
import { ipc, type SetupStep } from "@/ipc";
import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";
import { useSetup } from "./useSetup";

async function copyCommand(command: string) {
  try {
    await navigator.clipboard.writeText(command);
    notify.success("Copied. Paste it into your terminal.");
  } catch {
    notify.error("Could not copy");
  }
}

/** Text and optional command of one step: used for a new step and for changing one. */
function StepForm({ start, save, cancel }: { start?: SetupStep; save: (text: string, command: string | null) => Promise<boolean>; cancel?: () => void }) {
  const [text, setText] = useState(start?.text ?? "");
  const [command, setCommand] = useState(start?.command ?? "");
  const submit = async () => {
    if (await save(text, command.trim() || null) && !start) { setText(""); setCommand(""); }
  };
  return (
    <form aria-label={start ? "Change step" : "New step"} className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); void submit(); }} onKeyDown={(e) => { if (e.key === "Escape") cancel?.(); }}>
      <Input autoFocus={Boolean(start)} value={text} onChange={(e) => setText(e.target.value)} placeholder={start ? "Step" : "Add a step"} aria-label="Step" maxLength={200} className="min-w-40 flex-1" />
      <Input value={command} onChange={(e) => setCommand(e.target.value)} placeholder="Command (optional)" aria-label="Command to copy (optional)" maxLength={500} spellCheck={false} className="min-w-40 flex-1 font-mono text-[12px]" />
      <Button type="submit" variant="secondary" disabled={!text.trim()}>{start ? "Save" : <><Plus />Add step</>}</Button>
      {start && <Button type="button" variant="ghost" onClick={cancel}>Cancel</Button>}
    </form>
  );
}

export function Steps({ project }: { project: string }) {
  const { setup, run } = useSetup(project);
  const [editing, setEditing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const steps = setup?.steps ?? [];
  const done = steps.filter((s) => s.done).length;
  return (
    <Tile title="Setup steps" count={steps.length ? `${done} of ${steps.length} done` : undefined}
      footer={<StepForm save={(text, command) => run(ipc.setupAdd(project, [{ text, command }], []))} />}>
      {steps.length === 0 ? (
        <div className="px-2 py-6 text-center">
          <p className="text-[13px] font-medium">No steps yet</p>
          <p className="mx-auto mt-1 max-w-sm text-[12px] text-muted-foreground">Write down what it takes to get this project running on a new computer. Pluto never runs a command; it only copies it for you.</p>
        </div>
      ) : (
        <ol aria-label="Setup steps" className="divide-y">
          {steps.map((s, i) => editing === s.id ? (
            <li key={s.id} className="py-2">
              <StepForm start={s} cancel={() => setEditing(null)} save={async (text, command) => {
                const ok = await run(ipc.setupStepUpdate(s.id, { text, command }));
                if (ok) setEditing(null);
                return ok;
              }} />
            </li>
          ) : (
            <li key={s.id} className="flex flex-wrap items-start gap-3 px-2 py-2.5">
              <Checkbox className="mt-0.5" checked={s.done} aria-label={`Done: ${s.text}`} onCheckedChange={(v) => void run(ipc.setupStepDone(s.id, v === true))} />
              <div className="min-w-0 flex-1">
                <p className={cn("text-[13px]", s.done && "text-muted-foreground line-through")}>{s.text}</p>
                {s.command && (
                  <div className="mt-1.5 flex items-center gap-1 rounded-md bg-muted pl-2.5">
                    <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap py-1.5 font-mono text-[12px]" tabIndex={0} aria-label={`Command: ${s.command}`}>{s.command}</code>
                    <Button size="icon-sm" variant="ghost" aria-label={`Copy command: ${s.command}`} title="Copy" onClick={() => void copyCommand(s.command as string)}><Copy className="size-3.5" /></Button>
                  </div>
                )}
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger asChild><Button size="icon-sm" variant="ghost" aria-label={`More for step ${s.text}`}><MoreHorizontal className="size-4" /></Button></DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="[&_svg]:size-3.5">
                  <DropdownMenuItem onSelect={() => setEditing(s.id)}><Pencil />Change</DropdownMenuItem>
                  <DropdownMenuItem disabled={i === 0} onSelect={() => void run(ipc.setupStepMove(s.id, true))}><ArrowUp />Move up</DropdownMenuItem>
                  <DropdownMenuItem disabled={i === steps.length - 1} onSelect={() => void run(ipc.setupStepMove(s.id, false))}><ArrowDown />Move down</DropdownMenuItem>
                  <DropdownMenuItem className="text-destructive" onSelect={() => setDeleting(s.id)}><Trash2 />Delete</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              {deleting === s.id && (
                <div role="alertdialog" aria-label={`Delete the step “${s.text}”?`} className="flex w-full items-center justify-end gap-2" onKeyDown={(e) => { if (e.key === "Escape") setDeleting(null); }}>
                  <p className="flex-1 text-[13px] font-medium">Delete this step?</p>
                  <Button autoFocus size="sm" variant="outline" onClick={() => setDeleting(null)}>Cancel</Button>
                  <Button size="sm" variant="destructive" onClick={() => { setDeleting(null); void run(ipc.setupStepDelete(s.id)); }}>Delete</Button>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
    </Tile>
  );
}

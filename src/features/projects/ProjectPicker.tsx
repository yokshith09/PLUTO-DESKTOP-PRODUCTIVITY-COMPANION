import { useState } from "react";
import { FolderKanban } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useProjectNames } from "./useProjectNames";

const NEW = "__new__";

/**
 * The project a note or a task belongs to. Always lists every project: the field it replaces only
 * listed the names that matched what was already in it, so a note could not be moved from one
 * project to another (owner 2027-01-02).
 */
export function ProjectPicker({ value, onChange, wide = false, label = "Project" }: { value: string; onChange: (project: string) => void; wide?: boolean; label?: string }) {
  const names = useProjectNames();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const all = value && !names.includes(value) ? [value, ...names] : names;
  const done = (save: boolean) => {
    const n = name.trim();
    if (save && n) onChange(n);
    setAdding(false);
    setName("");
  };
  return (
    <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
      {!wide && <FolderKanban aria-hidden className="size-3.5 shrink-0" />}
      {adding ? (
        <Input
          autoFocus value={name} maxLength={100} placeholder="Project name" aria-label="New project name"
          className={cn("text-[13px]", wide ? "h-9" : "h-7 w-36")}
          onChange={(e) => setName(e.target.value)} onBlur={() => done(true)}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); done(true); }
            if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); done(false); }
          }}
        />
      ) : (
        <select
          aria-label={label} value={value}
          onChange={(e) => (e.target.value === NEW ? setAdding(true) : onChange(e.target.value))}
          className={cn("min-w-0 rounded-md border border-foreground/15 bg-transparent px-2 text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring", wide ? "h-9 w-full text-[13px]" : "h-7 max-w-40 text-xs")}
        >
          <option value="" className="bg-popover">No project</option>
          {all.map((p) => <option key={p} value={p} className="bg-popover">{p}</option>)}
          <option value={NEW} className="bg-popover">New project…</option>
        </select>
      )}
    </div>
  );
}

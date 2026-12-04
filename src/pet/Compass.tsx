import { useState } from "react";
import { CalendarDays, Rocket, SlidersHorizontal } from "lucide-react";
import { QuickControls } from "@/features/resources/QuickControls";
import { SystemSwitches } from "@/features/resources/SystemSwitches";
import { useQueryClient } from "@tanstack/react-query";
import { errorMessage, ipc } from "@/ipc";
import { runSet, useLaunchSets } from "@/features/launch/useLaunchSets";
import { cn } from "@/lib/utils";

/**
 * The pet's compass (owner 2026-12-03): hover the pet and three buttons appear around it.
 * North opens the card (today at a glance), west Launch Buddy, east Quick controls (owner 2026-12-04; Quick add before). Hovering a
 * direction shows its panel; a click keeps it open until the pointer leaves the pet.
 */
export type Direction = "north" | "west" | "east";
export const DIRECTIONS: { dir: Direction; label: string }[] = [
  { dir: "north", label: "Today" },
  { dir: "west", label: "Launch Buddy" },
  { dir: "east", label: "Quick controls" },
];
const ICON: Record<Direction, React.ReactNode> = { north: <CalendarDays />, west: <Rocket />, east: <SlidersHorizontal /> };
const PLACE: Record<Direction, string> = {
  north: "left-1/2 top-0 -translate-x-1/2",
  west: "left-0 top-1/2 -translate-y-1/2",
  east: "right-0 top-1/2 -translate-y-1/2",
};

export function CompassButtons({ active, pinned, onHover, onPick }: {
  active: Direction | null; pinned: Direction | null; onHover: (d: Direction) => void; onPick: (d: Direction) => void;
}) {
  return (
    <div role="toolbar" aria-label="Pet compass" className="pointer-events-none absolute inset-0 z-10">
      {DIRECTIONS.map(({ dir, label }) => (
        <button
          key={dir} type="button" aria-label={label} aria-pressed={pinned === dir} title={label}
          // data-pet-bear: pressing a compass button and moving still drags the pet, like the pet
          // itself (owner 2026-12-03: "when this compass is on, I'm not able to move my pet").
          data-pet-bear=""
          onMouseEnter={() => onHover(dir)} onClick={(e) => { e.stopPropagation(); onPick(dir); }}
          className={cn("pet-bubble-in pointer-events-auto absolute grid size-7 place-items-center rounded-full border bg-popover text-popover-foreground shadow-md outline-none [&_svg]:size-3.5 focus-visible:ring-2 focus-visible:ring-ring",
            PLACE[dir], active === dir && "border-primary text-primary", pinned === dir && "bg-primary text-primary-foreground")}
        >
          {ICON[dir]}
        </button>
      ))}
    </div>
  );
}

const panel = "pet-bubble-in flex shrink-0 flex-col gap-2 rounded-2xl border bg-popover p-3 text-popover-foreground shadow-lg";

/** West: every launch set, one click to open. */
export function LaunchPanel({ width, onDone }: { width: number; onDone: () => void }) {
  const { sets } = useLaunchSets();
  const usable = sets.sets.filter((s) => s.items.length);
  return (
    <section aria-label="Launch Buddy" className={panel} style={{ width }}>
      <p className="text-[13px] font-semibold">Launch Buddy</p>
      {usable.length === 0 ? (
        <p className="text-xs text-muted-foreground">No launch sets yet. Make one on the Today page in Pluto.</p>
      ) : (
        <ul className="max-h-64 space-y-1 overflow-y-auto">
          {usable.map((s) => (
            <li key={s.id}>
              <button type="button" onClick={() => { void runSet(s); onDone(); }}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring">
                <Rocket className="size-3.5 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate">{s.name}</span>
                <span className="text-[11px] text-muted-foreground">{s.items.length}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export type QuickKind = "task" | "reminder" | "note";
const KINDS: { kind: QuickKind; label: string }[] = [{ kind: "task", label: "Task" }, { kind: "reminder", label: "Reminder" }, { kind: "note", label: "Note" }];
const IN_MIN = [10, 30, 60] as const;

/** What a quick add does, apart from the screen: tested on its own. */
export async function quickAdd(kind: QuickKind, text: string, minutes: number, now = Date.now()): Promise<string> {
  const title = text.trim();
  if (kind === "task") { await ipc.taskQuickAdd(title); return `Task added: ${title}`; }
  if (kind === "reminder") {
    await ipc.reminderCreate({ title, remind_at: now + minutes * 60_000 });
    return `Reminder in ${minutes} min: ${title}`;
  }
  await ipc.noteCreate({ title, body: "", color: "default", label_ids: [] });
  return `Note saved: ${title}`;
}

/** East: type, Enter. A task, a reminder (in 10, 30 or 60 min) or a note, without opening Pluto. */
export function QuickAddPanel({ width, onAdded }: { width: number; onAdded: (message: string) => void }) {
  const qc = useQueryClient();
  const [kind, setKind] = useState<QuickKind>("task");
  const [text, setText] = useState("");
  const [minutes, setMinutes] = useState<number>(10);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    if (!text.trim()) return;
    try {
      const msg = await quickAdd(kind, text, minutes);
      setText("");
      setError(null);
      void qc.invalidateQueries();
      onAdded(msg);
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  return (
    <form aria-label="Quick add" className={panel} style={{ width }} onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <div role="radiogroup" aria-label="Add a" className="flex gap-1">
        {KINDS.map((k) => (
          <button key={k.kind} type="button" role="radio" aria-checked={kind === k.kind} onClick={() => setKind(k.kind)}
            className={cn("h-7 flex-1 rounded-md border text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring", kind === k.kind ? "border-primary bg-primary/10 font-medium" : "hover:bg-accent")}>
            {k.label}
          </button>
        ))}
      </div>
      <input
        autoFocus value={text} onChange={(e) => setText(e.target.value)} aria-label={`New ${kind}`}
        placeholder={kind === "task" ? "What needs doing?" : kind === "reminder" ? "Remind me to…" : "A quick note"}
        className="h-9 rounded-md border border-input bg-card px-2.5 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      {/* Always laid out, hidden unless Reminder, so the card keeps one height and the pointer
          doesn't fall off it when switching (owner 2026-12-03). */}
      {(
        <div role="radiogroup" aria-label="Remind me in" aria-hidden={kind !== "reminder"} className={cn("flex gap-1", kind !== "reminder" && "invisible")}>
          {IN_MIN.map((m) => (
            <button key={m} type="button" role="radio" aria-checked={minutes === m} onClick={() => setMinutes(m)} tabIndex={kind === "reminder" ? 0 : -1}
              className={cn("h-7 flex-1 rounded-md border text-xs outline-none", minutes === m ? "border-primary bg-primary/10 font-medium" : "hover:bg-accent")}>
              {m === 60 ? "1 hour" : `${m} min`}
            </button>
          ))}
        </div>
      )}
      {error && <p className="text-xs text-destructive">{error}</p>}
      <p className="text-[11px] text-muted-foreground">Enter to add.</p>
    </form>
  );
}

/** East of the pet (owner 2026-12-04): volume, mic, Wi-Fi, Bluetooth, brightness and power plan. */
export function QuickControlsPanel({ width }: { width: number }) {
  return (
    <section aria-label="Quick controls" className={panel} style={{ width }}>
      <QuickControls />
      <SystemSwitches />
    </section>
  );
}

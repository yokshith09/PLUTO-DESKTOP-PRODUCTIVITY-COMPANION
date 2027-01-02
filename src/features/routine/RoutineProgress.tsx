import { Check, ChevronLeft, ChevronRight, Pencil, Sparkles } from "lucide-react";
import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useMarks } from "@/features/charts/useMarks";
import { dayLabel, parseYmd } from "@/lib/dates";
import { cn } from "@/lib/utils";
import {
  REASON_CHOICES, activeDays, doneByDay, encouragement, habitDayLabel, habitDays, habitRates,
  longestRun, monthDays, monthTitle, nameOf, reasonTip, reasonTotals, roomLine, roomToGrow, shiftDay,
  shiftMonth, shortDayLabel, weekDays, yearWeeks, type YearGrid,
} from "./progress";
import { HISTORY_DAYS, REASON_MAX, TITLE_MAX, isWithinHistory, renameItem, setReason, toggle, toggleOn, type RoutineItem, type RoutineState } from "./routine";

const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const TABS = [
  ["week", "Week"],
  ["month", "Month"],
  ["year", "Year"],
] as const;
type TabId = (typeof TABS)[number][0];
const YEAR_MOVES = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 };
const short = (day: string) => parseYmd(day).toLocaleDateString([], { month: "short", day: "numeric" });

/** Today as a ring: done of all, never red (owner 2026-11-19: it must not discourage). */
function TodayRing({ done, total }: { done: number; total: number }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const part = total ? done / total : 0;
  return (
    <div className="relative size-24 shrink-0" role="img" aria-label={`Today: ${done} of ${total} habits done`}>
      <svg viewBox="0 0 80 80" className="size-full -rotate-90">
        <circle cx="40" cy="40" r={r} fill="none" stroke="var(--muted)" strokeWidth="7" />
        <circle cx="40" cy="40" r={r} fill="none" stroke="var(--primary)" strokeWidth="7" strokeLinecap="round" strokeDasharray={`${c * part} ${c}`} className="transition-[stroke-dasharray] duration-500" />
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center">
        <span className="text-xl font-semibold tabular-nums leading-none">{done} / {total}</span>
        <span className="mt-1 text-[11px] text-muted-foreground">Today</span>
      </div>
    </div>
  );
}

/** Habits done on each day of the week, as a soft area line; days to come are left open. */
function WeekChart({ values, days, today }: { values: (number | null)[]; days: string[]; today: string }) {
  const W = 220, H = 96, P = 10;
  const max = Math.max(1, ...values.map((v) => v ?? 0));
  const x = (i: number) => P + (i * (W - 2 * P)) / 6;
  const y = (v: number) => H - P - (v / max) * (H - 2 * P - 8);
  const pts = values.map((v, i) => (v === null ? null : [x(i), y(v)] as const)).filter((p): p is readonly [number, number] => p !== null);
  const line = pts.map(([px, py], i) => `${i ? "L" : "M"}${px} ${py}`).join(" ");
  const area = pts.length > 1 ? `${line} L${pts[pts.length - 1]?.[0]} ${H - P} L${pts[0]?.[0]} ${H - P} Z` : "";
  return (
    <figure aria-label="Habits done each day this week" className="m-0">
      <svg viewBox={`0 0 ${W} ${H + 14}`} className="w-full" role="img" aria-label={days.map((d, i) => `${DAY_NAMES[i]}: ${values[i] ?? "to come"}`).join(", ")}>
        <defs>
          <linearGradient id="week-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--primary)" stopOpacity=".35" />
            <stop offset="1" stopColor="var(--primary)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {area && <path d={area} fill="url(#week-fill)" />}
        {line && <path d={line} fill="none" stroke="var(--primary)" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />}
        {values.map((v, i) => (v === null
          ? <circle key={days[i]} cx={x(i)} cy={H - P} r="2.5" fill="none" stroke="var(--muted-foreground)" strokeOpacity=".4" strokeDasharray="2 2" />
          : <circle key={days[i]} cx={x(i)} cy={y(v)} r={days[i] === today ? 4.5 : 3.5} fill={days[i] === today ? "var(--primary)" : "var(--card)"} stroke="var(--primary)" strokeWidth="2" />))}
        {DAY_NAMES.map((n, i) => <text key={n} x={x(i)} y={H + 11} textAnchor="middle" fontSize="9" fill="var(--muted-foreground)">{n}</text>)}
      </svg>
    </figure>
  );
}

/** One GitHub-like SVG calendar per habit: weeks as columns, Monday first, one tab stop per grid. */
function YearHabitGrid({ item, grid, state, today }: { item: RoutineItem; grid: YearGrid; state: RoutineState; today: string }) {
  const CELL = 11, STEP = 13, LEFT = 24, TOP = 16;
  const W = LEFT + grid.weekCount * STEP;
  const H = TOP + 7 * STEP;
  const doneSet = useMemo(() => {
    const set = new Set<string>();
    for (const d of grid.days) {
      const list = d === today ? state.done : state.history[d];
      if (list?.includes(item.id)) set.add(d);
    }
    return set;
  }, [grid.days, item.id, state.done, state.history, today]);
  const done = doneSet.size;
  const run = useMemo(() => longestRun(state, item.id, grid.days, today), [grid.days, item.id, state, today]);
  const { active, setActive, plot } = useMarks(grid.cells.length, YEAR_MOVES);
  const activeCell = active === null ? null : (grid.cells[active] ?? null);
  const activeLabel = activeCell
    ? habitDayLabel(item.title, activeCell.day, today, doneSet.has(activeCell.day), state.reasons[activeCell.day]?.[item.id], false)
    : "";

  return (
    <section className="rounded-xl border bg-card p-4" aria-label={`${item.title}, last ${HISTORY_DAYS} days`}>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="truncate text-[13.5px] font-semibold">{item.title}</h4>
        <p className="flex flex-wrap gap-3 text-[12px] tabular-nums text-muted-foreground">
          <span><b className="font-semibold text-foreground">{done}</b> {done === 1 ? "day" : "days"} done</span>
          <span>longest run <b className="font-semibold text-foreground">{run}</b> {run === 1 ? "day" : "days"}</span>
        </p>
      </div>
      <div
        {...plot}
        role="group"
        aria-roledescription="calendar"
        aria-label={`${item.title}, last ${HISTORY_DAYS} days. ${done} ${done === 1 ? "day" : "days"} done, longest run ${run} ${run === 1 ? "day" : "days"}. Use the arrow keys to move between days.`}
        className="rounded outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
      >
        <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full">
          {grid.months.map((m) => (
            <text key={m.week} x={LEFT + m.week * STEP} y={11} fontSize="9" fill="var(--muted-foreground)">{m.label}</text>
          ))}
          {([[0, "Mon"], [2, "Wed"], [4, "Fri"]] as const).map(([r, label]) => (
            <text key={label} x={0} y={TOP + r * STEP + 9} fontSize="8.5" fill="var(--muted-foreground)">{label}</text>
          ))}
          {grid.cells.map((c, i) => {
            const ok = doneSet.has(c.day);
            const label = habitDayLabel(item.title, c.day, today, ok, state.reasons[c.day]?.[item.id], false);
            return (
              <rect
                key={c.day}
                data-day={c.day}
                data-done={ok ? "true" : "false"}
                x={LEFT + c.week * STEP}
                y={TOP + c.row * STEP}
                width={CELL}
                height={CELL}
                rx={2}
                fill={ok ? "var(--primary)" : "var(--muted)"}
                stroke={active === i ? "var(--foreground)" : undefined}
                strokeWidth={active === i ? 1.5 : undefined}
                onPointerEnter={() => setActive(i)}
              >
                <title>{label}</title>
              </rect>
            );
          })}
        </svg>
      </div>
      <p className="mt-1 min-h-4 text-[11.5px] text-muted-foreground" aria-live="polite">{activeLabel}</p>
    </section>
  );
}

/**
 * Habit tracker (owner reference 2026-11-19, expanded in R-2 with past-day ticks and
 * Week · Month · Year views). Missed days are quiet, never red or struck through, and days to come
 * never count against you.
 */
export function RoutineProgress({ open, onClose, state, today, onChange }: {
  open: boolean; onClose: () => void; state: RoutineState; today: string; onChange: (fn: (s: RoutineState) => RoutineState) => void;
}) {
  const [tab, setTab] = useState<TabId>("week");
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  // Offsets back from the current period (0 = this week / this month).
  const [page, setPage] = useState(0);
  const [monthOffset, setMonthOffset] = useState(0);
  const [pick, setPick] = useState<{ day: string; id: string } | null>(null);
  const [noteOffer, setNoteOffer] = useState<{ day: string; id: string } | null>(null);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [editText, setEditText] = useState("");

  const earliest = shiftDay(today, -HISTORY_DAYS);
  const days = weekDays(shiftDay(today, -7 * page));
  const first = days[0] ?? today;
  const last = days[6] ?? today;
  const current = days.includes(today);

  const month = shiftMonth(today.slice(0, 7), -monthOffset);
  const mDays = useMemo(() => monthDays(month), [month]);
  const yearGrid = useMemo(() => yearWeeks(today), [today]);

  const total = state.items.length;
  const doneToday = state.done.filter((id) => state.items.some((i) => i.id === id)).length;
  const values = doneByDay(state, days, today);
  const week = activeDays(state, days, today);
  const weekDone = values.reduce<number>((n, v) => n + (v ?? 0), 0);
  const rates = habitRates(state, today);
  const room = roomToGrow(rates);
  const reasons = reasonTotals(state, today);
  const topReason = reasons[0];
  const monthTotal = state.items.reduce((n, item) => n + habitDays(state, item.id, mDays, today).done, 0);

  const clearNoteUi = () => { setPick(null); setNoteOffer(null); };
  const choose = (day: string, id: string) => { setPick({ day, id }); setNoteOffer({ day, id }); setDraft(state.reasons[day]?.[id] ?? ""); };
  const save = (text: string | null) => { if (pick) onChange((s) => setReason(s, pick.day, pick.id, text)); setPick(null); };
  const rename = (id: string) => { onChange((s) => renameItem(s, id, editText)); setEditing(null); };

  const offerOpen = noteOffer && !pick && !(state.history[noteOffer.day] ?? []).includes(noteOffer.id) ? noteOffer : null;

  const periodLabel = tab === "week"
    ? (current ? "This week" : `${short(first)} – ${short(last)}`)
    : monthTitle(month);
  const earlierDisabled = tab === "week" ? first <= earliest : month <= earliest.slice(0, 7);
  const laterDisabled = tab === "week" ? page === 0 : monthOffset === 0;
  const stepPeriod = (by: -1 | 1) => {
    clearNoteUi();
    if (tab === "week") setPage((p) => Math.max(0, p - by));
    else setMonthOffset((m) => Math.max(0, m - by));
  };

  const onTabKey = (idx: number, e: KeyboardEvent) => {
    let next = -1;
    if (e.key === "ArrowRight") next = (idx + 1) % TABS.length;
    else if (e.key === "ArrowLeft") next = (idx - 1 + TABS.length) % TABS.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = TABS.length - 1;
    if (next < 0) return;
    e.preventDefault();
    const target = TABS[next];
    if (!target) return;
    clearNoteUi();
    setTab(target[0]);
    tabRefs.current[next]?.focus();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { clearNoteUi(); setEditing(null); onClose(); } }}>
      <DialogContent className="max-h-[calc(100vh-2rem)] w-[min(62rem,calc(100vw-2rem))] max-w-none gap-0 overflow-x-hidden overflow-y-auto p-0 sm:max-w-none">
        <div className="flex flex-wrap items-center gap-3 border-b px-5 py-4 pr-12">
          <DialogTitle className="text-[17px] font-semibold tracking-tight">Habit tracker</DialogTitle>
          <DialogDescription className="sr-only">Your daily habits by week, month or year</DialogDescription>
          {tab === "year" ? (
            <span className="ml-auto text-[13px] tabular-nums text-muted-foreground" aria-live="polite">Last {HISTORY_DAYS} days</span>
          ) : (
            <div className="ml-auto flex items-center gap-1">
              <Button variant="ghost" size="icon-sm" aria-label="Earlier" disabled={earlierDisabled} onClick={() => stepPeriod(-1)}><ChevronLeft /></Button>
              <span className="min-w-32 text-center text-[13px] tabular-nums" aria-live="polite">{periodLabel}</span>
              <Button variant="ghost" size="icon-sm" aria-label="Later" disabled={laterDisabled} onClick={() => stepPeriod(1)}><ChevronRight /></Button>
            </div>
          )}
        </div>

        <div className="space-y-4 p-5">
          <section aria-label="Today" className="flex flex-wrap items-center gap-5 rounded-xl border bg-card p-4">
            <TodayRing done={doneToday} total={total} />
            <div className="min-w-48 flex-1">
              <p className="text-[16px] font-semibold">{total === 0 ? "Add a habit to begin" : `${doneToday} of ${total} habits done today`}</p>
              <div className="mt-2.5 h-2.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Habits done today" aria-valuemin={0} aria-valuemax={total} aria-valuenow={doneToday}>
                <div className="h-full rounded-full bg-primary transition-all duration-500" style={{ width: `${total ? (doneToday / total) * 100 : 0}%` }} />
              </div>
              <p className="mt-2 text-[12.5px] text-muted-foreground">{doneToday >= total && total > 0 ? "All done. Enjoy the rest of the day." : "Fresh again tomorrow, whatever happens today."}</p>
            </div>
          </section>

          <div role="tablist" aria-label="Habit tracker view" className="flex gap-1 border-b">
            {TABS.map(([id, label], idx) => (
              <button
                key={id}
                ref={(el) => { tabRefs.current[idx] = el; }}
                id={`routine-tab-${id}`}
                type="button"
                role="tab"
                aria-selected={tab === id}
                aria-controls={`routine-panel-${id}`}
                tabIndex={tab === id ? 0 : -1}
                onClick={() => { clearNoteUi(); setTab(id); }}
                onKeyDown={(e) => onTabKey(idx, e)}
                className={cn(
                  "-mb-px border-b-2 px-3.5 py-2 text-[13.5px] outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  tab === id ? "border-primary font-semibold text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === "week" && (
            <div role="tabpanel" id="routine-panel-week" aria-labelledby="routine-tab-week" className="space-y-4">
              <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_17rem]">
                <section aria-label="Your habits" className="rounded-xl border bg-card">
                  <div className="flex items-center border-b px-4 py-3">
                    <h3 className="text-[14px] font-semibold">Your habits</h3>
                    <div className="ml-auto hidden gap-1 pr-[7.5rem] sm:flex" aria-hidden>
                      {DAY_NAMES.map((n) => <span key={n} className="w-6 text-center text-[10.5px] text-muted-foreground">{n.slice(0, 2)}</span>)}
                    </div>
                  </div>
                  {total === 0 && <p className="px-4 py-6 text-[13px] text-muted-foreground">Add a habit on the Daily routine tile and it shows here.</p>}
                  <ul className="divide-y">
                    {state.items.map((item) => {
                      const doneNow = state.done.includes(item.id);
                      const h = habitDays(state, item.id, days, today);
                      return (
                        <li key={item.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                          <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/12 text-[14px] font-semibold text-primary">{item.title.trim().charAt(0).toUpperCase() || "•"}</span>
                          <div className="min-w-32 flex-1">
                            {editing === item.id ? (
                              <form onSubmit={(e) => { e.preventDefault(); rename(item.id); }}>
                                <input autoFocus value={editText} maxLength={TITLE_MAX} aria-label={`New name for ${item.title}`} onChange={(e) => setEditText(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setEditing(null)} onBlur={() => rename(item.id)}
                                  className="h-8 w-full rounded-md border bg-background px-2 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-ring" />
                              </form>
                            ) : <p className="truncate text-[13.5px] font-semibold">{item.title}</p>}
                            <p className="text-[11.5px] text-muted-foreground">Daily</p>
                          </div>
                          {current && (
                            <button type="button" role="checkbox" aria-checked={doneNow} aria-label={`${item.title} today`} onClick={() => onChange((s) => toggle(s, item.id))}
                              className={cn("grid size-8 shrink-0 place-items-center rounded-full border-2 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring", doneNow ? "border-primary bg-primary text-primary-foreground" : "border-primary/50 hover:bg-primary/10")}>
                              {doneNow && <Check className="size-4" strokeWidth={3} />}
                            </button>
                          )}
                          <div role="group" aria-label={`${item.title}, week of ${dayLabel(parseYmd(first))}`} className="flex gap-1">
                            {days.map((d, i) => {
                              const ok = (d === today ? state.done : (state.history[d] ?? [])).includes(item.id);
                              const reason = state.reasons[d]?.[item.id];
                              const future = d > today;
                              const pastEditable = d < today && isWithinHistory(d, today);
                              const label = habitDayLabel(item.title, d, today, ok, reason, pastEditable);
                              const dot = cn("grid size-6 place-items-center rounded-full",
                                ok ? "bg-primary" : future ? "border border-dashed border-muted-foreground/40" : d === today ? "border-2 border-primary/60" : "border-2 border-muted-foreground/25",
                                (pick?.day === d && pick.id === item.id) && "ring-2 ring-primary ring-offset-1 ring-offset-card");
                              return pastEditable ? (
                                <button
                                  key={d}
                                  type="button"
                                  aria-label={label}
                                  title={label}
                                  onClick={() => {
                                    if (ok) {
                                      // Keep the optional note button visible right after unticking.
                                      setNoteOffer({ day: d, id: item.id });
                                    } else {
                                      if (noteOffer?.day === d && noteOffer.id === item.id) setNoteOffer(null);
                                      if (pick?.day === d && pick.id === item.id) setPick(null);
                                    }
                                    onChange((s) => toggleOn(s, d, item.id));
                                  }}
                                  onContextMenu={(e) => {
                                    if (!ok) {
                                      e.preventDefault();
                                      choose(d, item.id);
                                    }
                                  }}
                                  onKeyDown={(e) => {
                                    if (!ok && e.shiftKey && e.key === "F10") {
                                      e.preventDefault();
                                      choose(d, item.id);
                                    }
                                  }}
                                  onFocus={() => {
                                    if (!ok) setNoteOffer({ day: d, id: item.id });
                                    else if (noteOffer) setNoteOffer(null);
                                  }}
                                  className={cn(dot, "relative outline-none hover:border-muted-foreground/60 focus-visible:ring-2 focus-visible:ring-ring")}
                                >
                                  <span className="sr-only">{DAY_NAMES[i]}</span>
                                  {!ok && reason && <i aria-hidden className="size-1.5 rounded-full bg-muted-foreground/60" />}
                                </button>
                              ) : <span key={d} role="img" aria-label={label} title={label} className={dot} />;
                            })}
                          </div>
                          <span className="w-14 shrink-0 text-right text-[12.5px] tabular-nums text-muted-foreground" title="Days done of the days so far this week">{h.done} of {Math.max(h.counted, h.done)}</span>
                          <Button variant="outline" size="sm" className="h-7 shrink-0 px-2 text-[12px]" aria-label={`Edit ${item.title}`} onClick={() => { setEditing(item.id); setEditText(item.title); }}><Pencil className="size-3" />Edit</Button>
                        </li>
                      );
                    })}
                  </ul>
                  {offerOpen && (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2 text-[12.5px]">
                      <span className="text-muted-foreground">
                        {nameOf(state, offerOpen.id)} · {shortDayLabel(offerOpen.day)}
                        {state.reasons[offerOpen.day]?.[offerOpen.id] ? ` · ${state.reasons[offerOpen.day]?.[offerOpen.id]}` : ""}
                      </span>
                      <Button variant="outline" size="sm" className="h-7 text-[12px]" onClick={() => choose(offerOpen.day, offerOpen.id)}>
                        {state.reasons[offerOpen.day]?.[offerOpen.id] ? "Change the note" : "Add a note"}
                      </Button>
                    </div>
                  )}
                  {pick && (
                    <div role="group" aria-label="What got in the way?" className="m-4 mt-0 space-y-2.5 rounded-xl border bg-muted/40 p-3.5">
                      <p className="text-[13.5px] font-semibold">{nameOf(state, pick.id)} · {dayLabel(parseYmd(pick.day))}</p>
                      <p className="text-[12.5px] text-muted-foreground">Want to note what got in the way? Totally optional.</p>
                      <div className="flex flex-wrap gap-1.5">
                        {REASON_CHOICES.map((r) => (
                          <button key={r} type="button" aria-pressed={draft === r} onClick={() => setDraft(draft === r ? "" : r)}
                            className={cn("rounded-full border px-3 py-1 text-[12.5px] outline-none focus-visible:ring-2 focus-visible:ring-ring", draft === r ? "border-primary bg-primary/15" : "hover:bg-accent")}>{r}</button>
                        ))}
                      </div>
                      <input value={draft} maxLength={REASON_MAX} onChange={(e) => setDraft(e.target.value)} placeholder="Or in your own words" aria-label="Reason in your own words"
                        className="h-8 w-full rounded-md border bg-background px-2.5 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-ring" />
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button variant="ghost" size="sm" onClick={() => save(null)}>No reason</Button>
                        <Button variant="outline" size="sm" onClick={() => setPick(null)}>Close</Button>
                        <Button size="sm" onClick={() => save(draft)}>Save</Button>
                      </div>
                    </div>
                  )}
                  <p className="flex flex-wrap gap-x-4 gap-y-1 border-t px-4 py-2.5 text-[11.5px] text-muted-foreground">
                    <span className="flex items-center gap-1.5"><i aria-hidden className="size-2.5 rounded-full bg-primary" />Done</span>
                    <span className="flex items-center gap-1.5"><i aria-hidden className="size-2.5 rounded-full border-2 border-muted-foreground/25" />Not done (tap to tick; right-click to add a note)</span>
                    <span className="flex items-center gap-1.5"><i aria-hidden className="size-2.5 rounded-full border border-dashed border-muted-foreground/40" />To come</span>
                  </p>
                </section>

                <div className="space-y-4">
                  <section aria-label="This week" className="rounded-xl border bg-card p-4">
                    <h3 className="mb-2 text-[14px] font-semibold">{current ? "This week" : "That week"}</h3>
                    <WeekChart values={values} days={days} today={today} />
                    <p className="mt-2 text-center text-[20px] font-semibold tabular-nums">{weekDone}</p>
                    <p className="text-center text-[12px] text-muted-foreground">{weekDone === 1 ? "habit" : "habits"} done{week.sofar ? `, on ${week.active} of ${week.sofar} ${week.sofar === 1 ? "day" : "days"} so far` : ""}</p>
                  </section>
                  <section aria-label="A kind word" className="flex items-start gap-3 rounded-xl border border-primary/30 bg-primary/[0.07] p-4">
                    <Sparkles aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
                    <p className="text-[13px]">{encouragement(state, today)}</p>
                  </section>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <section aria-label="Each routine" className="rounded-xl border bg-card p-4">
                  <h3 className="mb-3 text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">Each habit, last 30 days</h3>
                  {rates.length === 0 ? <p className="text-[13px] text-muted-foreground">Add a habit and it shows up here.</p> : (
                    <ul className="space-y-2.5">
                      {rates.map((r) => (
                        <li key={r.id}>
                          <div className="flex items-baseline gap-2 text-[13px]">
                            <span className="min-w-0 flex-1 truncate">{r.title}</span>
                            <span className="w-12 shrink-0 text-right tabular-nums">{r.done}/{r.planned}</span>
                          </div>
                          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted"><i className="block h-full rounded-full bg-primary" style={{ width: `${Math.round(r.rate * 100)}%` }} /></div>
                        </li>
                      ))}
                    </ul>
                  )}
                  {room && <p className="mt-3 flex items-start gap-2 text-[13px]"><Sparkles aria-hidden className="mt-0.5 size-3.5 shrink-0 text-primary" />{roomLine(room)}</p>}
                </section>

                <section aria-label="What got in the way" className="rounded-xl border bg-card p-4">
                  <h3 className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">What got in the way, last 30 days</h3>
                  {reasons.length === 0 ? (
                    <p className="text-[13px] text-muted-foreground">Nothing noted yet. Right-click an empty dot or press Shift+F10 to add a note, only if you want to.</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {reasons.map((r) => (
                        <li key={r.reason} className="grid grid-cols-[8rem_1fr_1.5rem] items-center gap-2.5 text-[13px]">
                          <span className="truncate">{r.reason}</span>
                          <span className="h-2 overflow-hidden rounded-full bg-muted"><i className="block h-full rounded-full bg-muted-foreground/50" style={{ width: `${(r.count / (topReason?.count ?? 1)) * 100}%` }} /></span>
                          <b className="tabular-nums">{r.count}</b>
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="mt-3 rounded-lg bg-primary/[0.08] px-3 py-2 text-[13px]">{reasonTip(topReason)}</p>
                </section>
              </div>
            </div>
          )}

          {tab === "month" && (
            <div role="tabpanel" id="routine-panel-month" aria-labelledby="routine-tab-month">
              <section aria-label={`Habits in ${monthTitle(month)}`} className="rounded-xl border bg-card">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
                  <h3 className="text-[14px] font-semibold">By day</h3>
                  <span className="text-[12.5px] tabular-nums text-muted-foreground">{monthTotal} {monthTotal === 1 ? "tick" : "ticks"} in {monthTitle(month)}</span>
                </div>
                {total === 0 ? (
                  <p className="px-4 py-6 text-[13px] text-muted-foreground">Add a habit on the Daily routine tile and it shows here.</p>
                ) : (
                  <div className="space-y-2 p-4">
                    <div className="flex items-center gap-3" aria-hidden>
                      <span className="w-28 shrink-0 sm:w-32" />
                      <div className="grid min-w-0 flex-1 gap-[2px]" style={{ gridTemplateColumns: `repeat(${mDays.length}, minmax(0, 1fr))` }}>
                        {mDays.map((d) => (
                          <span key={d} className="text-center text-[9.5px] tabular-nums text-muted-foreground">{Number(d.slice(8))}</span>
                        ))}
                      </div>
                      <span className="w-10 shrink-0 text-right text-[10.5px] text-muted-foreground">Done</span>
                    </div>
                    {state.items.map((item) => {
                      const doneCount = habitDays(state, item.id, mDays, today).done;
                      return (
                        <div key={item.id} className="flex items-center gap-3">
                          <span className="w-28 shrink-0 truncate text-[13px] font-medium sm:w-32">{item.title}</span>
                          <div className="grid min-w-0 flex-1 gap-[2px]" style={{ gridTemplateColumns: `repeat(${mDays.length}, minmax(0, 1fr))` }}>
                            {mDays.map((d) => {
                              const ok = (d === today ? state.done : (state.history[d] ?? [])).includes(item.id);
                              const future = d > today;
                              const clickable = d === state.day || (d < state.day && isWithinHistory(d, state.day));
                              const label = habitDayLabel(item.title, d, today, ok, state.reasons[d]?.[item.id], clickable);
                              const sq = cn(
                                "aspect-square w-full rounded-[3px]",
                                ok ? "bg-primary" : future ? "border border-dashed border-muted-foreground/30" : d === today ? "border border-primary/70" : "bg-muted-foreground/20",
                              );
                              return clickable ? (
                                <button
                                  key={d}
                                  type="button"
                                  aria-label={label}
                                  title={label}
                                  aria-pressed={ok}
                                  onClick={() => onChange((s) => toggleOn(s, d, item.id))}
                                  className={cn(sq, "outline-none transition-colors hover:opacity-80 focus-visible:ring-2 focus-visible:ring-ring")}
                                />
                              ) : (
                                <span key={d} role="img" aria-label={label} title={label} className={sq} />
                              );
                            })}
                          </div>
                          <span
                            className="w-10 shrink-0 text-right text-[12.5px] font-medium tabular-nums text-muted-foreground"
                            aria-label={`${item.title}: ${doneCount} ${doneCount === 1 ? "day" : "days"} done in ${monthTitle(month)}`}
                          >
                            {doneCount}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
                <p className="flex flex-wrap gap-x-4 gap-y-1 border-t px-4 py-2.5 text-[11.5px] text-muted-foreground">
                  <span className="flex items-center gap-1.5"><i aria-hidden className="size-2.5 rounded-[2px] bg-primary" />Done</span>
                  <span className="flex items-center gap-1.5"><i aria-hidden className="size-2.5 rounded-[2px] bg-muted-foreground/20" />Not done (tap to tick)</span>
                  <span className="flex items-center gap-1.5"><i aria-hidden className="size-2.5 rounded-[2px] border border-dashed border-muted-foreground/30" />To come</span>
                </p>
              </section>
            </div>
          )}

          {tab === "year" && (
            <div role="tabpanel" id="routine-panel-year" aria-labelledby="routine-tab-year" className="space-y-3">
              {total === 0 ? (
                <section className="rounded-xl border bg-card p-6 text-[13px] text-muted-foreground">Add a habit on the Daily routine tile and it shows here.</section>
              ) : (
                state.items.map((item) => (
                  <YearHabitGrid key={item.id} item={item} grid={yearGrid} state={state} today={today} />
                ))
              )}
              <p className="flex flex-wrap gap-x-4 gap-y-1 px-1 text-[11.5px] text-muted-foreground">
                <span className="flex items-center gap-1.5"><i aria-hidden className="size-2.5 rounded-[2px] bg-primary" />Done</span>
                <span className="flex items-center gap-1.5"><i aria-hidden className="size-2.5 rounded-[2px] bg-muted" />Not done</span>
              </p>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

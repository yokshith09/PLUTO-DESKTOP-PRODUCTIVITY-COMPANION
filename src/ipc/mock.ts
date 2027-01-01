// In-memory stand-in for the Rust shell, used only by `vite dev` outside Tauri.
import { makeInvites } from "./mockInvites";
import { daysAgo, ymd } from "../lib/dates";
import { repeatDays, taskOccurs } from "../lib/repeat";
import { remainingMs, workedMs } from "../lib/focus";
import { makeSyllabus } from "./mockSyllabus";
import { makeClasses } from "./mockClasses";
import { makeWorkspace } from "./mockWorkspace";
import type { UpdateStatus } from "./types";
import type {
  AppUsage, DomainUsage, TimeRange, UsageDay, UsagePart, UsageSpan, UsageSummary, PetPack,
  AppError, BinNote, DailyLog, LogEntry, Meeting, MeetingInput, MeetingSummary, Reminder, Label, PlutoEvent, Note, NoteColor, NoteSummary, Task, TaskEvent, TaskRow, TaskStatus, WorkUpdate, FocusSession, FocusSpan,
} from "./types";

type Args = Record<string, unknown> | undefined;

const HOUR = 3_600_000;

/** A character of collection 2: it brings its own frames for its special (`special.webp`). */
const made = (id: string, name: string, kind: string, special: NonNullable<PetPack["special"]>): PetPack =>
  ({ id, display_name: name, description: `${name}, ${kind}`, rows: 9, format: "webp", source: "builtin", reactions: {}, special: { ...special, strip: true } });

/** The characters in packs/ that ship inside the app (besides the drawn bear). */
const BUILTIN_PACKS: PetPack[] = [
  { id: "mochi", display_name: "Mochi", description: "Mochi, the cat", rows: 9, format: "webp", source: "builtin", reactions: {} },
  { id: "pip", display_name: "Pip", description: "Pip, the penguin", rows: 9, format: "webp", source: "builtin", reactions: {} },
  { id: "bolt", display_name: "Bolt", description: "Bolt, the robot", rows: 9, format: "webp", source: "builtin", reactions: {} },
  { id: "ghosty", display_name: "Ghosty", description: "Ghosty, the ghost", rows: 9, format: "webp", source: "builtin", reactions: {} },
  made("axie", "Axie", "a tiny pastel axolotl", { name: "Bubble Bloom", line: "Blub! Make a wish, quick.", pose: "cheer", trigger: "click", every: 6 }),
  made("echo", "Echo", "a retro cassette tape", { name: "Rewind", line: "Hold on, best part again!", pose: "party", trigger: "click", every: 5 }),
  made("ember", "Ember", "a small pastel dragon", { name: "Spark Breath", line: "Stand back. Tiny dragon.", pose: "cheer", trigger: "tasks", every: 5 }),
  made("lumi", "Lumi", "a small golden firefly", { name: "Light Trail", line: "Follow the light!", pose: "party", trigger: "tasks", every: 5 }),
  made("mallow", "Mallow", "a soft marshmallow", { name: "Toast Mode", line: "Golden. Just like that.", pose: "cheer", trigger: "daily", every: 4 }),
  made("moony", "Moony", "a sleepy crescent moon", { name: "Full Moon", line: "Mmm... just a moment longer.", pose: "cheer", trigger: "daily", every: 3 }),
  made("nib", "Nib", "a small walking pencil", { name: "Doodle Dash", line: "Hang on, I have an idea.", pose: "work", trigger: "tasks", every: 6 }),
  made("prickles", "Prickles", "a small round cactus", { name: "Desert Bloom", line: "Don't tell anyone I'm fun.", pose: "cheer", trigger: "daily", every: 3 }),
  made("sunny", "Sunny", "a little sunflower", { name: "Sunshine Bloom", line: "There you are, sun!", pose: "party", trigger: "daily", every: 2 }),
  made("waddles", "Waddles", "a round baby penguin", { name: "Penguin Slide", line: "Meant to do that.", pose: "party", trigger: "tasks", every: 4 }),
  made("wobble", "Wobble", "a lopsided, squishy oddball", { name: "Wobble Flip", line: "Which way is up again?", pose: "party", trigger: "click", every: 4 }),
];

export function createMock() {
  let seq = 100;
  let gitRoots: string[] = [];
  const now = () => Date.now();
  const listeners = new Set<(e: PlutoEvent) => void>();
  // Events carry the same fields as the real ones where the UI reads them (the pet does).
  const emit = (type: string, fields: Record<string, unknown> = {}) => listeners.forEach((l) => l({ ...fields, type, at: now() }));
  const fail = (code: AppError["code"], message: string): never => {
    throw { code, message } satisfies AppError;
  };

  const labels: Label[] = [
    { id: "l1", name: "product" }, { id: "l2", name: "ideas" }, { id: "l3", name: "work" },
    { id: "l4", name: "home" }, { id: "l5", name: "pet" },
  ];
  const flatten = (e: { text: string }[]) => (e.length === 1 ? (e[0]?.text ?? "") : e.map((x) => x.text.trimEnd()).join("\n\n"));
  const diary = { password: null as string | null, recovery: "ABCD-EFGH-JKLM-NPQR-STUV-WXYZ-2345-6789", open: false, entries: new Map<string, { id: string; at: number; text: string }[]>() };
  const courses: { id: string; name: string }[] = [];
  const exams: { id: string; course_id: string | null; title: string; on_date: string; at_time?: string; place?: string }[] = [];
  const syllabus = makeSyllabus(courses, exams, fail, () => `s${++seq}`);
  const timetable = makeClasses(courses, fail, () => `k${++seq}`, (name) => { const c = { id: `c${++seq}`, name }; courses.push(c); return c; });
  const workspace = makeWorkspace(fail, () => `w${++seq}`);
  const invites = makeInvites(fail);
  const taskCourse = new Map<string, string>();
  const noteCourse = new Map<string, string>();
  const L = (...ids: string[]) => labels.filter((l) => ids.includes(l.id));
  const n = (
    id: string, title: string, body: string, color: NoteColor, hoursAgo: number,
    ls: Label[], pinned = false,
  ): Note => ({
    id, title, body, color, pinned, archived: false, labels: ls, project: null,
    created_at: now() - hoursAgo * HOUR, edited_at: now() - hoursAgo * HOUR,
  });
  const notes: Note[] = [
    n("n1", "Pluto v1 scope", "Notes, tasks, meetings and daily logs.\nEverything stays on this computer — no account, no cloud.", "orange", 2, L("l1"), true),
    n("n2", "Shortcuts I want", "Ctrl+N  new note\nCtrl+1…5  jump between views\nEsc  close the editor", "blue", 5, L("l2"), true),
    n("n3", "Bear animations", "Idle bob, a wave when a note is saved, sleepy after ten idle minutes. Keep every sprite under 64 KB.", "teal", 9, L("l5"), true),
    n("n4", "Groceries", "Oats\nPeanut butter\nBananas\nCoffee beans\nHoney", "yellow", 26, L("l4")),
    n("n5", "Friday prep", "Questions for the review:\n- budget for Q4\n- who owns the roadmap\n- launch timeline", "purple", 30, L("l3")),
    n("n6", "Reading list", "Designing Data-Intensive Applications\nThe Pragmatic Programmer\nA Philosophy of Software Design", "default", 50, []),
    n("n7", "Idea: weekly review", "A note that builds itself from the week's daily logs: what shipped, what slipped, what to carry over.", "green", 70, L("l2")),
    n("n8", "Release checklist", "☐ changelog\n☐ sign installer\n☐ smoke test on Windows\n☐ smoke test on macOS", "red", 96, L("l1", "l3")),
    n("n9", "Poem for the bear", "Round as a pluto and warm as toast,\nthe quiet one who guards your most\nimportant thoughts.", "default", 120, [], false),
  ];
  const bin: BinNote[] = [
    { ...summary(n("b1", "Old grocery list", "Milk, eggs, bread", "default", 30, [])), deleted_at: now() - 26 * HOUR },
    { ...summary(n("b2", "Draft: release notes", "v0.1 — first public build", "blue", 80, L("l1"))), deleted_at: now() - 3 * 24 * HOUR },
  ];
  const reminders: Reminder[] = [
    { id: "r0", title: "Review the sync PR", remind_at: now() - 40 * 60_000, note_id: null, fired_at: now() - 40 * 60_000, done_at: null, created_at: now(), starred: false, task_id: null, lead_min: 0, sound: true },
    { id: "r1", title: "Stand-up", remind_at: now() + 1.5 * HOUR, note_id: null, fired_at: null, done_at: null, created_at: now(), starred: false, task_id: null, lead_min: 0, sound: true },
    { id: "r2", title: "Call the dentist", remind_at: now() + 20 * HOUR, note_id: null, fired_at: null, done_at: null, created_at: now(), starred: false, task_id: null, lead_min: 0, sound: true },
    { id: "r3", title: "Send invoice", remind_at: now() + 3 * 24 * HOUR, note_id: null, fired_at: null, done_at: null, created_at: now(), starred: false, task_id: null, lead_min: 0, sound: true },
  ];
  const today = ymd(new Date());
  const inDays = (n: number) => ymd(daysAgo(-n));
  const tasks: Task[] = [
    t("t1", "Design the notes screen", "HIGH", today, null, "IN_PROGRESS"),
    t("t2", "Finish the sync spec", "MEDIUM", null, "2000-01-01", "PLANNED"),
    t("t3", "Refactor the tray menu", "LOW", today, null, "PLANNED"),
    t("t4", "Reply to Sam", null, today, null, "COMPLETED"),
    t("t9", "Plan the sprint", "MEDIUM", inDays(-2), null, "COMPLETED"),
    t("t10", "Review pull requests", "LOW", inDays(-1), null, "COMPLETED"),
    t("t5", "Send research notes to Mara", "HIGH", inDays(1), inDays(1), "PLANNED"),
    t("t6", "Prepare weekly planning", "MEDIUM", inDays(2), null, "PLANNED"),
    t("t7", "Write release notes", "LOW", inDays(3), inDays(4), "PLANNED"),
    t("t8", "Clear design feedback", "LOW", inDays(4), null, "PLANNED"),
  ];
  // A sample project (owner 2026-10-25: tasks and notes per project).
  for (const id of ["t1", "t3", "t7"]) { const x = tasks.find((k) => k.id === id); if (x) x.project = "Pluto v1"; }
  for (const id of ["n1", "n8"]) { const x = notes.find((k) => k.id === id); if (x) x.project = "Pluto v1"; }
  // Meetings: stored without task status; `withStatus` reads it from the tasks, like the core.
  type StoredMeeting = Omit<Meeting, "action_items"> & { action_items: { id: string; body: string; assignee: string | null; task_id: string | null }[] };
  const meetings: StoredMeeting[] = [
    {
      id: "m1", title: "Sprint planning", starts_at: now() - 26 * HOUR, notes: "Scope for the next two weeks.\n\n- Notes polish\n- Meetings", follow_up_date: inDays(3),
      participants: ["Mara", "Sam", "Ben"],
      decisions: [{ id: "d1", body: "Ship meetings before the pet polish" }, { id: "d2", body: "Freeze scope on Wednesday" }],
      action_items: [{ id: "a1", body: "Write the meetings spec", assignee: "Mara", task_id: null }, { id: "a2", body: "Book the demo slot", assignee: "Sam", task_id: null }],
      created_at: now() - 26 * HOUR, updated_at: now() - 26 * HOUR,
    },
    {
      id: "m2", title: "Design review", starts_at: now() - 4 * 24 * HOUR, notes: "", follow_up_date: null,
      participants: ["Ben", "Ava"], decisions: [{ id: "d3", body: "Keep one accent colour" }], action_items: [],
      created_at: now() - 4 * 24 * HOUR, updated_at: now() - 4 * 24 * HOUR,
    },
  ];
  const withStatus = (m: StoredMeeting): Meeting => ({
    ...m,
    action_items: m.action_items.map((a) => {
      const task = tasks.find((x) => x.id === a.task_id);
      return { ...a, task_id: task ? task.id : null, task_status: task ? task.status : null };
    }),
  });
  const findMeeting = (id: unknown) => meetings.find((m) => m.id === id) ?? fail("NOT_FOUND", "That meeting no longer exists.");
  const meetingParts = (input: MeetingInput, keep?: StoredMeeting) => {
    const title = input.title.trim();
    if (!title) fail("VALIDATION", "Give the meeting a title.");
    const people: string[] = [];
    for (const p of input.participants.map((x) => x.trim()).filter(Boolean)) if (!people.some((q) => q.toLowerCase() === p.toLowerCase())) people.push(p);
    return {
      title, notes: input.notes, follow_up_date: input.follow_up_date, participants: people,
      decisions: input.decisions.filter((d) => d.body.trim()).map((d) => ({ id: d.id ?? `d${++seq}`, body: d.body.trim() })),
      action_items: input.action_items.filter((a) => a.body.trim()).map((a) => ({
        id: a.id ?? `a${++seq}`, body: a.body.trim(), assignee: a.assignee?.trim() || null,
        task_id: keep?.action_items.find((o) => o.id === a.id)?.task_id ?? null,
      })),
    };
  };
  const summarizeMeeting = (m: StoredMeeting): MeetingSummary => ({
    id: m.id, title: m.title, starts_at: m.starts_at, participants: m.participants, follow_up_date: m.follow_up_date,
    decisions: m.decisions.length, action_items: m.action_items.length,
    open_action_items: withStatus(m).action_items.filter((a) => a.task_status !== "COMPLETED" && a.task_status !== "CANCELLED").length,
  });
  function t(id: string, title: string, priority: Task["priority"], planned: string | null, due: string | null, status: TaskStatus): Task {
    return { id, title, description: "", status, priority, project: null, planned_date: planned, due_date: due, note_id: null, source_action_item_id: null, created_at: now(), updated_at: now(), started_at: null, completed_at: status === "COMPLETED" ? now() : null, cancelled_at: null, starred: false, repeat: null, repeat_until: null, days: [], links: [] };
  }

  const taskEvents = new Map<string, TaskEvent[]>();
  // Focus sessions (FR-05): like the core, one runs at a time.
  const focus: FocusSession[] = [];
  // Sample history for the Hours tab and the Time tab: three weeks of sessions, none today, so the
  // Focus tile starts empty as before.
  for (let back = 1; back <= 24; back++) {
    if (back % 7 === 3 || back % 5 === 0) continue;
    (back % 3 === 0 ? [["t1", 9.25, 50], ["t7", 14, 25], ["t3", 16.5, 25]] as const : [["t1", 10, 50], [null, 15.25, 25]] as const).forEach(([task, hour, minutes], i) => {
      const at = daysAgo(back).getTime() + hour * HOUR;
      const paused = i === 0 && back % 4 === 0 ? 6 * 60_000 : 0;
      focus.push({ id: `h${back}-${i}`, kind: "FOCUS", task_id: task, label: "", planned_ms: minutes * 60_000, started_at: at, paused_at: null, paused_ms: paused, ended_at: at + minutes * 60_000 + paused, outcome: "DONE", local_date: ymd(daysAgo(back)) });
    });
  }
  const running = () => focus.find((f) => f.ended_at === null) ?? null;
  const endFocus = (f: FocusSession, at: number, outcome: "DONE" | "STOPPED") => {
    if (f.paused_at !== null) { f.paused_ms += at - f.paused_at; f.paused_at = null; }
    f.ended_at = at; f.outcome = outcome; emit("FocusEnded", { session: { ...f } }); return f;
  };
  const ranOut = (f: FocusSession) => f.paused_at === null && remainingMs(f, now()) === 0;
  // Auto-delete (FR-46): binned task ids; the mock's time history has no stored sessions to age.
  const binned = new Set<string>();
  const retention = (r: { time_days: number; tasks_days: number }, apply: boolean) => {
    if (![r.time_days, r.tasks_days].every((d) => [0, 30, 90, 180, 365].includes(d))) fail("VALIDATION", "Pick Never, 30 days, 90 days, 6 months or 1 year.");
    const old = r.tasks_days ? tasks.filter((x) => x.status === "COMPLETED" && !binned.has(x.id) && (x.completed_at ?? 0) < now() - r.tasks_days * 86_400_000) : [];
    const counts = { time_sessions: 0, tasks_binned: old.length, tasks_purged: 0 };
    if (apply && old.length) { old.forEach((x) => binned.add(x.id)); emit("RetentionApplied", { counts }); }
    return counts;
  };
  // Repeating-task ticks (FR-109): "taskId day".
  const ticks = new Set<string>();
  const findTask = (id: unknown) => tasks.find((y) => y.id === id) ?? fail("NOT_FOUND", "That task no longer exists.");
  const workUpdates: WorkUpdate[] = [
    { id: "w1", task_id: "t1", body: "Sketched the layout; waiting on the colour tokens.", created_at: now() - 3 * HOUR },
  ];
  function log(id: string, kind: string, extra: Partial<TaskEvent> = {}) {
    const list = taskEvents.get(id) ?? [];
    list.push({ kind, from_status: null, to_status: null, from_date: null, to_date: null, at: now(), local_date: today, ...extra });
    taskEvents.set(id, list);
  }
  for (const x of tasks) log(x.id, "CREATED");

  function summary(x: Note): NoteSummary {
    const { body, ...rest } = x;
    const done = (body.match(/^\s*[-*+] \[[xX]\]/gm) ?? []).length;
    return { ...rest, excerpt: body.slice(0, 200), checks_done: done, checks_total: done + (body.match(/^\s*[-*+] \[ \]/gm) ?? []).length };
  }
  const find = (id: unknown) => notes.find((x) => x.id === id) ?? fail("NOT_FOUND", "That note no longer exists.");

  const defaultSettings = (): Record<string, unknown> => ({
    "general.autostart": false, "general.theme": "dark", "general.colour": "periwinkle", "general.font_size": "M",
    "pet.visible": true, "pet.size": "M", "pet.opacity": 100, "pet.always_on_top": true, "pet.typing": false, "pet.hover_card": true, "pet.hide_fullscreen": true, "pet.media": false, "pet.follow_pointer": false, "pet.throw": true, "pet.wander": false, "pet.pack": null, "mcp.enabled": false, "mcp.focus_guard": false,
    "shortcuts.global_open": null, "shortcuts.global_new_note": null, "shortcuts.global_new_task": null, "shortcuts.global_pet": null, "shortcuts.global_quick": null, "shortcuts.global_mic": null,
    "tracking.apps": true, "tracking.exclude_apps": [], "tracking.sites": false, "tracking.safari": false,
    "updates.check": true, "updates.auto_download": false,
    "advanced.log_level": "info",
  });
  const settings = defaultSettings();
  const update: UpdateStatus = { phase: "off", current: __APP_VERSION__, version: null, notes: null, percent: null, checked_at: null, error: null };

  // Open tabs: a small fixed demo set, so the panel has something to show and close in the
  // mock shell. Real tabs are never stored; this is the design-preview stand-in only.
  let openTabs: { browser: string; window_index: number; tab_index: number; title: string | null; domain: string | null; active: boolean }[] = [
    { browser: "Google Chrome", window_index: 0, tab_index: 0, title: "Pluto — Today", domain: "localhost", active: true },
    { browser: "Google Chrome", window_index: 0, tab_index: 1, title: "GitHub", domain: "github.com", active: false },
    { browser: "Google Chrome", window_index: 0, tab_index: 2, title: "Stack Overflow", domain: "stackoverflow.com", active: false },
  ];
  /** Deterministic sample history so the Time screen has something to show. */
  function sampleLog(date: string, back: number): DailyLog | null {
    if (back === 0) return liveLog(date);
    const seed = (back * 7 + 3) % 9;
    const planned = 4 + (seed % 5);
    const completed = Math.max(1, planned - (seed % 4));
    const hours = [9, 10, 11, 13, 14, 15, 16, 17, 20];
    const entry = (i: number, done: boolean): LogEntry => {
      const d = new Date(date + "T00:00:00");
      d.setHours(hours[(i + seed) % hours.length] ?? 10, (i * 17) % 60);
      return {
        id: `${date}-${i}`, title: ["Write the spec", "Review pull request", "Plan the week", "Inbox zero", "Fix the tray bug", "Draft release notes", "Prep the demo", "Refactor the store"][(i + seed) % 8] ?? "Task",
        priority: (["HIGH", "MEDIUM", "LOW"] as const)[(i + seed) % 3] ?? null,
        status_at_eod: done ? "COMPLETED" : "PLANNED", ...(done ? { completed_at: d.getTime() } : {}),
      };
    };
    const done = Array.from({ length: completed }, (_, i) => entry(i, true));
    // Yesterday's leftovers are real open tasks, so "Yesterday: … still open" has somewhere to go.
    const real = (id: string): LogEntry | null => {
      const x = tasks.find((y) => y.id === id);
      return x ? { id: x.id, title: x.title, priority: x.priority, status_at_eod: "PLANNED" } : null;
    };
    const left = back === 1
      ? ["t2", "t3"].map(real).filter((e): e is LogEntry => e !== null)
      : Array.from({ length: planned - completed }, (_, i) => entry(i + 20, false));
    return {
      date, live: false, reconstructed: back === 4,
      snapshot: {
        date, planned: left, in_progress: [], completed: done, pending: [], cancelled: [], overdue: [],
        stats: { planned_count: back === 1 ? completed + left.length : planned, completed_count: completed, completion_ratio: Math.round((completed / planned) * 100) / 100, tasks_created: planned, notes_created: seed % 3, notes_edited: (seed + 1) % 4, meetings: seed % 2 },
        activity: null,
      },
    };
  }
  function liveLog(date: string): DailyLog {
    const open = tasks.filter((x) => x.status !== "COMPLETED" && x.status !== "CANCELLED");
    const done = tasks.filter((x) => x.status === "COMPLETED");
    const asEntry = (x: Task): LogEntry => ({ id: x.id, title: x.title, priority: x.priority, status_at_eod: x.status, ...(x.completed_at ? { completed_at: x.completed_at } : {}) });
    const total = open.length + done.length;
    return {
      date, live: true, reconstructed: false,
      snapshot: {
        date, planned: open.filter((x) => x.status === "PLANNED").map(asEntry), in_progress: open.filter((x) => x.status === "IN_PROGRESS").map(asEntry),
        completed: done.map(asEntry), pending: [], cancelled: [], overdue: open.filter((x) => x.due_date && x.due_date < date).map(asEntry),
        stats: { planned_count: total, completed_count: done.length, completion_ratio: total ? Math.round((done.length / total) * 100) / 100 : null, tasks_created: total, notes_created: notes.filter((x) => x.created_at > now() - 12 * HOUR).length, notes_edited: 2, meetings: 0 },
        activity: null,
      },
    };
  }


  // ---- sample time tracking ------------------------------------------------------------------
  interface Sess { app: string; category: string; is_browser: boolean; domain?: string; start: number; end: number }
  // Like the real recording, only one app is in front at a time, so no two of these overlap.
  const APPS: { app: string; category: string; is_browser: boolean; spans: [number, number][] }[] = [
    { app: "VS Code", category: "Coding", is_browser: false, spans: [[9, 9.9], [10.1, 11], [13.5, 14.2], [14.6, 15.1], [15.3, 16.25]] },
    { app: "Figma", category: "Design", is_browser: false, spans: [[11.4, 12.4], [16.25, 16.4], [16.9, 17]] },
    { app: "Google Chrome", category: "Research", is_browser: true, spans: [[8.5, 9], [12.9, 13.2], [17, 18.25]] },
    { app: "Slack", category: "Communication", is_browser: false, spans: [[9.9, 10.1], [13.2, 13.5], [15.1, 15.3]] },
    { app: "Notion", category: "Notes", is_browser: false, spans: [[16.4, 16.9]] },
    { app: "Windows Terminal", category: "Coding", is_browser: false, spans: [[11, 11.4], [14.2, 14.6]] },
  ];
  const DOMAINS: { domain: string; category: string; share: number }[] = [
    { domain: "github.com", category: "Coding", share: 0.4 },
    { domain: "stackoverflow.com", category: "Research", share: 0.25 },
    { domain: "youtube.com", category: "Entertainment", share: 0.2 },
    { domain: "docs.google.com", category: "Notes", share: 0.15 },
  ];
  // How far back the sample history goes. Browser preview only: `?demo=newtime` shows a Pluto that
  // started recording two days ago.
  const historyDays = typeof location !== "undefined" && location.search.includes("demo=newtime") ? 2 : 400;
  const appCategory = new Map<string, string>();
  function sessionsFor(from: number, to: number): Sess[] {
    const out: Sess[] = [];
    const first = new Date(Math.max(from, daysAgo(historyDays, new Date(now())).getTime())); first.setHours(0, 0, 0, 0);
    for (let d = first; d.getTime() < to; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
      const day = d.getTime();
      const k = (d.getDate() * 7 + d.getMonth() * 3) % 5;
      // Today's sample day is squeezed into the hours that have passed, so the demo data (and the
      // tests that read it) look the same at any time of day. Earlier days use the real hours.
      const squeeze = Math.min(1, ((now() - day) / 3_600_000) / 18.5);
      for (const a of APPS) {
        a.spans.forEach(([s, e], i) => {
          // Older days have some variety: short Saturdays, free Sundays, a day off now and then.
          const age = Math.round((now() - day) / 86_400_000);
          if (age > 8 && (d.getDay() === 0 || (d.getDay() === 6 && s > 12) || (d.getDate() * 31 + d.getMonth() * 17) % 13 === 0 || (k === 2 && s > 14))) return;
          const trim = Math.min(((k + i) % 3) * 0.12, (e - s) / 4);
          const start = day + s * squeeze * 3_600_000, end = Math.min(day + (e - trim) * squeeze * 3_600_000, now());
          if (end <= start) return;
          out.push({ app: a.app, category: a.category, is_browser: a.is_browser, start, end });
          if (a.is_browser) {
            let cursor = start;
            for (const dm of DOMAINS) {
              const len = (end - start) * dm.share;
              out.push({ app: a.app, category: dm.category, is_browser: true, domain: dm.domain, start: cursor, end: cursor + len });
              cursor += len;
            }
          }
        });
      }
    }
    return out.filter((x) => x.end > from && x.start < to).map((x) => ({ ...x, category: appCategory.get(x.domain ?? x.app) ?? x.category }));
  }
  const clip = (x: Sess, from: number, to: number) => Math.max(0, Math.min(x.end, to) - Math.max(x.start, from));
  function summarize(from: number, to: number): UsageSummary {
    const list = sessionsFor(from, to);
    const apps = new Map<string, AppUsage>();
    const domains = new Map<string, DomainUsage>();
    const hourly = new Array<number>(24).fill(0);
    for (const x of list) {
      const sec = clip(x, from, to) / 1000;
      if (x.domain) {
        const cur = domains.get(x.domain) ?? { domain: x.domain, browser: x.app, category: x.category, total_seconds: 0, sessions: 0, is_tracker: /(^|\.)(doubleclick\.net|google-analytics\.com|facebook\.net)$/.test(x.domain) };
        cur.total_seconds += sec; cur.sessions += 1; domains.set(x.domain, cur);
      } else {
        const cur = apps.get(x.app) ?? { app: x.app, category: x.category, is_browser: x.is_browser, total_seconds: 0, sessions: 0 };
        cur.total_seconds += sec; cur.sessions += 1; apps.set(x.app, cur);
        for (let at = Math.max(x.start, from); at < Math.min(x.end, to);) {
          const h = new Date(at), next = Math.min(x.end, to, new Date(at).setMinutes(60, 0, 0));
          hourly[h.getHours()] = (hourly[h.getHours()] ?? 0) + (next - at) / 1000;
          at = next;
        }
      }
    }
    const round = <T extends { total_seconds: number }>(v: T): T => ({ ...v, total_seconds: Math.round(v.total_seconds) });
    const a = [...apps.values()].map(round).sort((p, q) => q.total_seconds - p.total_seconds);
    return { parts: partsOf(spansFor(from, to)), total_seconds: a.reduce((n, v) => n + v.total_seconds, 0), apps: a, domains: [...domains.values()].map(round).sort((p, q) => q.total_seconds - p.total_seconds), hourly_seconds: hourly.map(Math.round) };
  }
  /** Like the core: app sessions in order, a browser's split by the sites seen in it. */
  function spansFor(from: number, to: number): UsageSpan[] {
    const list = sessionsFor(from, to).map((x) => ({ ...x, start: Math.max(x.start, from), end: Math.min(x.end, to) })).filter((x) => x.end - x.start >= 1000).sort((p, q) => p.start - q.start);
    return list.flatMap((x): UsageSpan[] => {
      if (x.domain) return [{ app: x.app, site: x.domain, category: x.category, started_at: x.start, ended_at: x.end }];
      if (x.is_browser) return []; // the sample sites fill the browser's whole session
      return [{ app: x.app, site: null, category: x.category, started_at: x.start, ended_at: x.end }];
    });
  }
  function partsOf(spans: UsageSpan[]): UsagePart[] {
    const by = new Map<string, UsagePart>();
    for (const s of spans) {
      const p = by.get(`${s.app}|${s.category}`) ?? { app: s.app, category: s.category, seconds: 0 };
      p.seconds += (s.ended_at - s.started_at) / 1000; by.set(`${s.app}|${s.category}`, p);
    }
    return [...by.values()].map((p) => ({ ...p, seconds: Math.round(p.seconds) })).sort((p, q) => q.seconds - p.seconds);
  }
  function daysFor(from: number, to: number): UsageDay[] {
    const out: UsageDay[] = [];
    const f = new Date(Math.max(from, daysAgo(historyDays, new Date(now())).getTime()));
    for (let d = new Date(f.getFullYear(), f.getMonth(), f.getDate()); d.getTime() < Math.min(to, now()); d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
      const spans = spansFor(Math.max(from, d.getTime()), Math.min(to, new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime()));
      if (spans.length === 0) continue;
      const longest = spans.reduce((m, s) => (s.ended_at - s.started_at > m.ended_at - m.started_at ? s : m));
      out.push({
        date: ymd(d), total_seconds: Math.round(spans.reduce((n, s) => n + s.ended_at - s.started_at, 0) / 1000), parts: partsOf(spans),
        switches: spans.filter((s, i) => i > 0 && s.app !== spans[i - 1]?.app).length,
        longest: { app: longest.app, started_at: longest.started_at, ended_at: longest.ended_at },
      });
    }
    return out;
  }
  function ranges(pred: (x: Sess) => boolean, from: number, to: number): TimeRange[] {
    return sessionsFor(from, to).filter(pred).map((x) => ({ started_at: Math.max(x.start, from), ended_at: Math.min(x.end, to) })).sort((p, q) => p.started_at - q.started_at);
  }
  const prefs = new Map<string, unknown>([[
    "ui.shortcuts",
    [
      { id: "s1", url: "https://github.com/yokshith09/desktop-pet", label: "Pluto repo" },
      { id: "s2", url: "https://notion.so/pluto", label: "Notion" },
      { id: "s3", url: "https://mail.google.com", label: "Gmail" },
    ],
  ]]);

  const exe = "C:\\Program Files\\Pluto\\pluto.exe";
  const manual = (key: string, id: string, vs = false) => JSON.stringify({ [key]: { pluto: { ...(vs ? { type: "stdio" } : {}), command: exe, args: ["--mcp-bridge", "--assistant", id] } } }, null, 2);
  // Browser preview only: `?demo=diary` opens the diary with a year of entries to look at.
  if (typeof location !== "undefined" && location.search.includes("demo=diary")) {
    diary.password = "demo pass"; diary.open = true;
    const lines = ["Long day at the lab, the results finally made sense.", "Walked by the river after dinner; rain on the way home.", "Called Mom. Planning the trip for December.", "Finished the sync spec and sent it to Mara.", "Slow morning, good coffee, read for an hour."];
    let seed = 7;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
    for (let back = 0; back < 330; back++) {
      if (rnd() > 0.55 && back > 3) continue;
      const d = new Date(); d.setDate(d.getDate() - back);
      const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const n = rnd() > 0.82 ? 2 : 1;
      diary.entries.set(day, Array.from({ length: n }, (_, i) => ({ id: `e${i}`, at: d.getTime() - i * 3_600_000, text: Array.from({ length: 1 + Math.floor(rnd() * 12) }, () => lines[Math.floor(rnd() * lines.length)]).join(" ") })));
    }
  }
  // Browser preview only: `?demo=course` seeds the course from the owner's design.
  if (typeof location !== "undefined" && location.search.includes("demo=course")) {
    prefs.set("ui.role", "student");
    syllabus.seedDemo((name) => { const c = { id: `c${++seq}`, name }; courses.push(c); return c; });
    timetable.seedDemo();
  }
  // Browser preview only: `?demo=routine` seeds three weeks of routine days (some skipped, a few with a reason).
  if (typeof location !== "undefined" && location.search.includes("demo=routine")) {
    const ids = ["a", "b", "c", "d"];
    const names: Record<string, string> = { a: "Stretch", b: "Read 20 pages", c: "Water", d: "Plan tomorrow" };
    const history: Record<string, string[]> = {};
    const planned: Record<string, string[]> = {};
    const reasons: Record<string, Record<string, string>> = {};
    const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    for (let back = 24; back >= 1; back--) {
      const d = new Date(); d.setDate(d.getDate() - back);
      const day = fmt(d);
      const done = ids.filter((id, h) => Math.sin((back + 1) * (h + 2.3) * 1.7) + Math.cos(back * 0.9 + h) > -0.15 + h * 0.12 || (id === "a" && back % 9 !== 4));
      history[day] = done;
      planned[day] = ids;
      const skipped = ids.filter((id) => !done.includes(id));
      if (skipped[0] && back % 3 === 0) reasons[day] = { [skipped[0]]: ["Too tired", "Busy day", "Forgot"][back % 3 === 0 ? (back / 3) % 3 : 0] ?? "Busy day" };
    }
    prefs.set("ui.routine", { items: ids.map((id) => ({ id, title: names[id] })), day: fmt(new Date()), done: ["a"], history, planned, names, reasons, remind: { on: true, at: "18:00" }, remindedOn: null });
  }
  const clips = [
    { id: 3, text: "https://pluto.desktop-productivty.workers.dev", at: now() - 2 * 60_000 },
    { id: 2, text: "Book the dentist for Friday", at: now() - 20 * 60_000 },
    { id: 1, text: "git push origin main", at: now() - 65 * 60_000 },
  ];
  const volume = { level: 45, muted: false };
  const approvals = { on: false };
  const controls: { wifi: boolean | null; bluetooth: boolean | null; brightness: number | null; plan: string | null } = { wifi: true, bluetooth: false, brightness: 70, plan: "balanced" };
  const mcpCalls = [
    { atMs: now() - 120_000, assistant: "Claude Code", tool: "task_add", ok: true, detail: "Added the task \"Call the bank\".", changed: true, undoId: 1 as number | null, undone: false },
    { atMs: now() - 60_000, assistant: "Claude Code", tool: "react", ok: true, detail: "The pet showed agent_done.", changed: false, undoId: null as number | null, undone: false },
  ];
  const mockAssistants = [
    { id: "claude", name: "Claude", installed: true, connected: false, places: [
      { label: "Claude Code", path: "C:\\Users\\you\\.claude.json", installed: true, connected: false, manual: manual("mcpServers", "claude-code") },
      { label: "Claude app", path: "C:\\Users\\you\\AppData\\Roaming\\Claude\\claude_desktop_config.json", installed: true, connected: false, manual: manual("mcpServers", "claude-desktop") },
    ] },
    { id: "codex", name: "Codex", installed: true, connected: false, places: [
      { label: "Codex", path: "C:\\Users\\you\\.codex\\config.toml", installed: true, connected: false, manual: `[mcp_servers.pluto]\ncommand = '${exe}'\nargs = ['--mcp-bridge', '--assistant', 'codex']\n` },
    ] },
    { id: "cursor", name: "Cursor", installed: false, connected: false, places: [
      { label: "Cursor", path: "C:\\Users\\you\\.cursor\\mcp.json", installed: false, connected: false, manual: manual("mcpServers", "cursor") },
    ] },
    { id: "vscode", name: "VS Code", installed: true, connected: false, places: [
      { label: "VS Code", path: "C:\\Users\\you\\AppData\\Roaming\\Code\\User\\mcp.json", installed: true, connected: false, manual: manual("servers", "vscode", true) },
    ] },
    { id: "opencode", name: "OpenCode", installed: false, connected: false, places: [
      { label: "OpenCode", path: "C:\\Users\\you\\.config\\opencode\\opencode.json", installed: false, connected: false, manual: JSON.stringify({ mcp: { pluto: { type: "local", command: [exe, "--mcp-bridge", "--assistant", "opencode"], enabled: true } } }, null, 2) },
    ] },
    { id: "windsurf", name: "Windsurf", installed: false, connected: false, places: [
      { label: "Windsurf", path: "C:\\Users\\you\\.codeium\\windsurf\\mcp_config.json", installed: false, connected: false, manual: manual("mcpServers", "windsurf") },
    ] },
    { id: "antigravity", name: "Antigravity", installed: false, connected: false, places: [
      { label: "Antigravity", path: "C:\\Users\\you\\.gemini\\config\\mcp_config.json", installed: false, connected: false, manual: manual("mcpServers", "antigravity") },
    ] },
  ];

  const handlers: Record<string, (a: Record<string, unknown>) => unknown> = {
    settings_get_all: () => settings,
    pet_solid: () => null,
    pet_grab: () => null, pet_drop: () => false, pet_still: () => null, pet_stroll: () => false,
    reminders_binned: () => [],
    reminder_restore: () => null,
    reminder_purge: () => null,
    meetings_binned: () => [],
    meeting_restore: () => null,
    meeting_purge: () => null,
    pet_answer: () => true,
    pet_waiting: () => [],
    pet_focus_chat: () => false,
    mcp_assistants: () => mockAssistants.map((x) => ({ ...x, places: x.places.map((p) => ({ ...p })) })),
    mcp_connect: (a) => {
      const x = mockAssistants.find((m) => m.id === a.id);
      if (!x?.installed) return fail("VALIDATION", "Pluto could not find this assistant on this computer. Open its settings here for the manual setup.");
      x.places.forEach((p) => { if (p.installed) p.connected = true; });
      x.connected = true;
      settings["mcp.enabled"] = true; emit("SettingChanged");
      return x.places.filter((p) => p.installed).map((p) => p.label);
    },
    mcp_disconnect: (a) => {
      const x = mockAssistants.find((m) => m.id === a.id);
      x?.places.forEach((p) => { p.connected = false; });
      if (x) x.connected = false;
      return null;
    },
    mcp_listening: () => settings["mcp.enabled"] === true,
    mcp_undo: (a) => { const c = mcpCalls.find((x) => x.undoId === a.id); if (c) { c.undone = true; c.undoId = null; } return "Removed the task \"Call the bank\"."; },
    dev_git_events: () => [{ repo: "E:/Projects/pluto", kind: "git_push", atMs: now() - 12 * 60_000 }, { repo: "E:/Projects/pluto", kind: "git_commit", atMs: now() - 14 * 60_000 }],
    dev_chat_events: () => [{ assistant: "Claude Code", folder: "pluto", kind: "done", atMs: now() - 10 * 60_000 }, { assistant: "Claude Code", folder: "pluto", kind: "needs", atMs: now() - 16 * 60_000 }, { assistant: "Cursor", folder: "other", kind: "permission", atMs: now() - 8 * 60_000 }],
    project_path_pick: (a) => (a.kind === "folder" ? "E:/Projects/pluto" : "E:/Projects/pluto/README.md"),
    project_path_open: () => null,
    // Calendar: a made-up calendar for any saved https link. "broken" in a link stands for one that
    // isn't a calendar; "expired" for one that worked when added and stopped working later.
    clipboard_list: () => ({ supported: true, items: clips }),
    clipboard_copy: () => null,
    clipboard_clear: () => { clips.length = 0; return null; },
    volume_get: () => ({ ...volume }),
    volume_set: (a) => { volume.level = Math.max(0, Math.min(100, Number(a.level))); return { ...volume }; },
    volume_mute: (a) => { volume.muted = Boolean(a.muted); return { ...volume }; },
    mic_toggle: () => null,
    assistant_spend: () => {
      const t = (i: number, o: number) => ({ input: i, output: o, cacheRead: i * 40, cacheWrite: i * 3 });
      return [{ assistant: "Claude Code", today: t(18_400, 92_300), week: t(121_000, 640_500), projects: [
        { folder: "pluto", today: t(15_000, 80_000), week: t(98_000, 520_000) },
        { folder: "website", today: t(3_400, 12_300), week: t(23_000, 120_500) },
      ] }];
    },
    mcp_approvals_get: () => ({ on: approvals.on, available: true }),
    mcp_approvals_set: (a) => { approvals.on = Boolean(a.on); return { on: approvals.on, available: true }; },
    controls_get: () => ({ ...controls }),
    controls_set_wifi: (a) => { controls.wifi = Boolean(a.on); return null; },
    controls_set_bluetooth: (a) => { controls.bluetooth = Boolean(a.on); return null; },
    controls_set_brightness: (a) => { controls.brightness = Math.max(0, Math.min(100, Number(a.brightness ?? a.level))); return null; },
    controls_set_plan: (a) => { controls.plan = String(a.plan); return null; },
    system_top_apps: () => ({
      cpu: [{ name: "chrome", cpu: 18.4, memoryMb: 2140 }, { name: "Code", cpu: 6.1, memoryMb: 980 }, { name: "Teams", cpu: 3.2, memoryMb: 760 }],
      memory: [{ name: "chrome", cpu: 18.4, memoryMb: 2140 }, { name: "Code", cpu: 6.1, memoryMb: 980 }, { name: "Teams", cpu: 3.2, memoryMb: 760 }],
    }),
    system_resources: () => ({ cpu: 23, ram: 71, disk: 92, battery: 64, charging: false }),
    calendar_check: (a) => (/^(https|webcal):\/\//i.test(String(a.url)) && !/broken/.test(String(a.url)) ? 4 : fail("VALIDATION", "That link doesn't give a calendar. Use the secret address in iCal format (it ends in .ics).")),
    calendar_events: (a) => {
      const stored = prefs.get("calendar.feeds") as { feeds?: { name?: string; url: string }[] } | undefined;
      const events: unknown[] = [];
      const problems: unknown[] = [];
      const day0 = new Date(Number(a.from));
      const at = (d: number, h: number, m = 0) => new Date(day0.getFullYear(), day0.getMonth(), day0.getDate() + d, h, m).getTime();
      for (const f of stored?.feeds ?? []) {
        const calendar = f.name || "Calendar";
        if (/broken|expired/.test(f.url)) { problems.push({ calendar, message: "The calendar link doesn't work any more. Copy a fresh secret iCal link from your calendar's settings." }); continue; }
        for (let d = 0; d < 5; d++) events.push({ id: `standup-${d}`, title: "Stand-up", start: at(d, 9, 30), end: at(d, 9, 45), all_day: false, location: null, join_url: "https://meet.google.com/abc-defg-hij", calendar });
        events.push({ id: "lecture", title: "Physics lecture", start: at(1, 11), end: at(1, 12, 30), all_day: false, location: "Room 101", join_url: null, calendar });
        events.push({ id: "exam", title: "Exam week", start: at(3, 0), end: at(5, 0), all_day: true, location: null, join_url: null, calendar });
      }
      return { events, problems };
    },
    // Launch Buddy: like the shell, run only what is saved under that id. No file system here:
    // a path with "missing" in it stands for a file that was moved.
    launch_set_run: (a) => {
      const stored = prefs.get("launch.sets") as { sets?: { id: string; name: string; items?: { label?: string; target: string }[]; focus_minutes?: number | null }[] } | undefined;
      const set = stored?.sets?.find((x) => x.id === a.id);
      if (!set) return fail("VALIDATION", "That launch set no longer exists.");
      const r = { opened: [] as string[], shown: [] as string[], missing: [] as string[], failed: [] as string[], focus_minutes: set.focus_minutes ?? null };
      for (const i of set.items ?? []) {
        const label = i.label?.trim() || i.target;
        if (/missing/i.test(i.target)) r.missing.push(label);
        else if (/\.(bat|cmd|ps1|sh)$/i.test(i.target)) r.shown.push(label);
        else r.opened.push(label);
      }
      return r;
    },
    dev_git_watch: () => ({ roots: [...gitRoots], repos: gitRoots.length ? gitRoots.map((r) => `${r}/pluto`) : ["E:/Projects/staysync"] }),
    dev_git_add_folder: () => { gitRoots.push("E:/Projects"); return { roots: [...gitRoots], repos: gitRoots.map((r) => `${r}/pluto`) }; },
    dev_git_remove_folder: (a) => { gitRoots = gitRoots.filter((r) => r !== a.path); return { roots: [...gitRoots], repos: gitRoots.map((r) => `${r}/pluto`) }; },
    mcp_perms_get: () => prefs.get("mcp.perms") ?? {},
    mcp_perms_set: (a) => { prefs.set("mcp.perms", a.value); return null; },
    mcp_developer: () => ({ gitCommit: `#!/bin/sh\n"${exe}" --react git_commit --assistant git\n`, gitPush: `#!/bin/sh\n"${exe}" --react git_push --assistant git\n`, build: `<your build> && "${exe}" --react build_ok --assistant build || "${exe}" --react build_failed --assistant build`, agentDone: `"${exe}" --react agent_done --assistant my-app`, agentNeedsYou: `"${exe}" --react agent_needs_you --assistant my-app`, agentPermission: `"${exe}" --react agent_permission --assistant my-app` }),
    mcp_activity: () => (settings["mcp.enabled"] === true ? mcpCalls.map((c) => ({ ...c })) : []),
    setting_set: (a) => { settings[String(a.key)] = a.value; emit("SettingChanged"); return null; },
    prefs_get: (a) => prefs.get(String(a.key)) ?? null,
    prefs_set: (a) => { prefs.set(String(a.key), a.value); return null; },
    usage_summary: (a) => summarize(Number(a.from), Number(a.to)),
    usage_spans: (a) => spansFor(Number(a.from), Number(a.to)),
    usage_days: (a) => daysFor(Number(a.from), Number(a.to)),
    app_set_category: (a) => { appCategory.set(String(a.app), String(a.category)); emit("UsageUpdated"); return null; },
    domain_set_category: (a) => { appCategory.set(String(a.domain), String(a.category)); emit("UsageUpdated"); return null; },
    usage_app_sessions: (a) => ranges((x) => x.app === a.app && !x.domain, Number(a.from), Number(a.to)),
    usage_domain_sessions: (a) => ranges((x) => x.domain === a.domain, Number(a.from), Number(a.to)),
    tracking_status: () => ({ supported: true, running: settings["tracking.apps"] === true, enabled: settings["tracking.apps"] === true }),
    // The characters that ship with the app (packs/), so the preview's Character page shows them
    // as the installed app does (owner 2026-11-24: "where are the characters?").
    pets_list: () => [...BUILTIN_PACKS, ...invites.unlocked()],
    ...invites.commands,
    pets_import: () => null,
    pets_import_zip: () => null,
    pets_remove: () => null,
    pets_sheet: (a) => {
      const id = String((a as { id?: unknown } | undefined)?.id ?? "");
      return BUILTIN_PACKS.some((p) => p.id === id) || invites.has(id) ? `/packs/${id}/spritesheet.webp` : fail("NOT_FOUND", "No such pet in the browser preview.");
    },
    pets_special: (a) => {
      const id = String((a as { id?: unknown } | undefined)?.id ?? "");
      return BUILTIN_PACKS.some((p) => p.id === id && p.special?.strip) ? `/packs/${id}/special.webp` : fail("NOT_FOUND", "No such pet in the browser preview.");
    },
    pet_open_tabs: () => (settings["tracking.apps"] === true && settings["tracking.sites"] === true ? openTabs : []),
    pet_tabs_report: () => `Chrome (in front): ${openTabs.length} tab-like controls, ${openTabs.length} counted`,
    pet_close_tab: (a) => {
      const before = openTabs.length;
      openTabs = openTabs.filter((t) => !(t.browser === a.browser && t.window_index === a.windowIndex && t.tab_index === a.tabIndex));
      return openTabs.length < before;
    },
    usage_delete: () => null,
    open_url: (a) => { window.open(String(a.url), "_blank", "noopener"); return null; },

    notes_list: (a) => {
      const sorted = notes
        .filter((x) => x.archived === a.archived && (!a.labelId || x.labels.some((l) => l.id === a.labelId)))
        .sort((p, q) => Number(!a.archived && q.pinned) - Number(!a.archived && p.pinned) || q.edited_at - p.edited_at);
      return sorted.map(summary);
    },
    note_get: (a) => find(a.id),
    note_window_open: (a) => { window.open(`/main.html?note=${encodeURIComponent(String(a.id))}`, `note-${String(a.id)}`, "width=720,height=640"); return null; },
    note_create: (a) => {
      const i = (a.input ?? {}) as Partial<Note> & { label_ids?: string[] };
      const x = n(`n${++seq}`, i.title ?? "", i.body ?? "", i.color ?? "default", 0, L(...(i.label_ids ?? [])));
      x.project = i.project?.trim() || null;
      notes.unshift(x);
      emit("NoteCreated");
      return x;
    },
    note_update: (a) => {
      const x = find(a.id);
      const p = a.patch as Partial<Note> & { label_ids?: string[] };
      if (p.title !== undefined) x.title = p.title;
      if (p.body !== undefined) x.body = p.body;
      if (p.color !== undefined) x.color = p.color;
      if (p.label_ids) x.labels = L(...p.label_ids);
      if (p.project !== undefined && p.project !== null) x.project = p.project.trim() || null;
      x.edited_at = now();
      emit("NoteUpdated");
      return x;
    },
    note_set_pinned: (a) => { const x = find(a.id); x.pinned = a.pinned as boolean; emit("NotePinnedChanged"); return x; },
    note_set_archived: (a) => { const x = find(a.id); x.archived = a.archived as boolean; emit("NoteArchivedChanged"); return x; },
    note_delete: (a) => {
      const x = find(a.id); notes.splice(notes.indexOf(x), 1);
      bin.unshift({ ...summary(x), deleted_at: now() }); emit("NoteDeleted"); return x;
    },
    note_restore: (a) => {
      const i = bin.findIndex((b) => b.id === a.id);
      if (i < 0) fail("NOT_FOUND", "That note is no longer in the Bin.");
      const [b] = bin.splice(i, 1);
      const x: Note = { ...(b as BinNote), body: (b as BinNote).excerpt, archived: false, project: null };
      notes.unshift(x); emit("NoteRestored"); return x;
    },
    note_discard_if_empty: (a) => {
      const x = find(a.id);
      if (x.title || x.body) return false;
      notes.splice(notes.indexOf(x), 1); emit("NoteDeleted"); return true;
    },
    notes_search: (a) => {
      const q = String(a.query).trim().toLowerCase();
      if (!q) return [];
      return notes
        .filter((x) => x.archived === a.archived && (x.title + " " + x.body).toLowerCase().includes(q))
        .sort((p, r) => r.edited_at - p.edited_at).map(summary);
    },
    bin_list: () => bin,
    note_purge: (a) => { const i = bin.findIndex((b) => b.id === a.id); if (i >= 0) bin.splice(i, 1); emit("NotePurged"); return null; },
    bin_empty: () => { const c = bin.length; bin.length = 0; emit("NotePurged"); return c; },

    reminders_list: (a) =>
      reminders.filter((r) => a.includeDone || !r.done_at).sort((p, q) => Number(!!p.done_at) - Number(!!q.done_at) || Number(q.starred) - Number(p.starred) || p.remind_at - q.remind_at),
    reminder_create: (a) => {
      const i = a.input as { title: string; remind_at: number; task_id?: string | null; lead_min?: number | null; sound?: boolean | null };
      if (!i.title.trim()) fail("VALIDATION", "A reminder needs a title.");
      const r: Reminder = { id: `r${++seq}`, title: i.title.trim(), remind_at: i.remind_at, note_id: null, fired_at: null, done_at: null, created_at: now(), starred: false, task_id: i.task_id ?? null, lead_min: i.lead_min ?? 0, sound: i.sound ?? true };
      reminders.push(r); emit("ReminderCreated", { reminder: r }); return r;
    },
    reminder_update: (a) => {
      const r = reminders.find((x) => x.id === a.id) ?? fail("NOT_FOUND", "That reminder no longer exists.");
      const patch = a.patch as { title?: string | null; remind_at?: number; lead_min?: number | null; sound?: boolean | null };
      // Like the core: a new time is a new reminder as far as firing goes.
      if (patch.remind_at !== undefined && patch.remind_at !== r.remind_at) r.fired_at = null;
      if (patch.title) r.title = patch.title;
      if (patch.remind_at !== undefined) r.remind_at = patch.remind_at;
      if (patch.lead_min != null) r.lead_min = patch.lead_min;
      if (patch.sound != null) r.sound = patch.sound;
      emit("ReminderUpdated", { reminder: r }); return r;
    },
    reminder_set_done: (a) => {
      const r = reminders.find((x) => x.id === a.id) ?? fail("NOT_FOUND", "That reminder no longer exists.");
      r.done_at = a.done ? now() : null; emit("ReminderUpdated"); return r;
    },
    reminder_star: (a) => {
      const r = reminders.find((x) => x.id === a.id) ?? fail("NOT_FOUND", "That reminder no longer exists.");
      r.starred = !!a.starred; emit("ReminderUpdated", { reminder: r }); return r;
    },
    reminder_delete: (a) => { const i = reminders.findIndex((x) => x.id === a.id); if (i >= 0) reminders.splice(i, 1); emit("ReminderDeleted"); return null; },

    diary_status: () => ({ configured: diary.password !== null, unlocked: diary.password !== null && diary.open }),
    diary_setup: (a) => {
      const p = String(a.password);
      if (p.length < 6) fail("VALIDATION", "Use at least 6 characters.");
      if (diary.password !== null) fail("CONFLICT", "The diary already has a password.");
      diary.password = p; diary.open = true; return diary.recovery;
    },
    diary_unlock: (a) => {
      if (diary.password === null) fail("NOT_FOUND", "The diary has no password yet.");
      if (diary.password !== a.password) fail("VALIDATION", "That is not the right password.");
      diary.open = true; return null;
    },
    diary_recover: (a) => {
      if (diary.password === null) fail("NOT_FOUND", "The diary has no password yet.");
      if (String(a.recoveryKey).replace(/[^A-Za-z0-9]/g, "").toUpperCase() !== diary.recovery.replace(/-/g, "")) fail("VALIDATION", "That is not the right recovery key.");
      if (String(a.password).length < 6) fail("VALIDATION", "Use at least 6 characters.");
      diary.password = String(a.password); diary.open = true; return null;
    },
    diary_lock: () => { diary.open = false; return null; },
    diary_days: () => { if (!diary.open) fail("INVALID_TRANSITION", "The diary is locked."); return [...diary.entries.keys()].sort().reverse(); },
    diary_get: (a) => { if (!diary.open) fail("INVALID_TRANSITION", "The diary is locked."); return flatten(diary.entries.get(String(a.day)) ?? []); },
    diary_search: (a) => {
      if (!diary.open) fail("INVALID_TRANSITION", "The diary is locked.");
      const q = String(a.query).trim().toLowerCase();
      if (!q) return [];
      return [...diary.entries].map(([day, e]) => [day, flatten(e)] as const).filter(([, t]) => t.toLowerCase().includes(q)).sort((x, y) => y[0].localeCompare(x[0])).map(([day, t]) => ({ day, snippet: t.replace(/\n/g, " ").slice(0, 60) }));
    },
    diary_save: (a) => {
      if (!diary.open) fail("INVALID_TRANSITION", "The diary is locked.");
      const t = String(a.text);
      if (t.trim()) diary.entries.set(String(a.day), [{ id: "e1", at: 0, text: t }]); else diary.entries.delete(String(a.day));
      return null;
    },
    diary_entries: (a) => { if (!diary.open) fail("INVALID_TRANSITION", "The diary is locked."); return (diary.entries.get(String(a.day)) ?? []).map((e) => ({ ...e })); },
    diary_entries_save: (a) => {
      if (!diary.open) fail("INVALID_TRANSITION", "The diary is locked.");
      const list = (a.entries as { id: string; at: number; text: string }[]).filter((e) => e.text.trim());
      if (list.length > 30) fail("VALIDATION", "A day can hold 30 entries.");
      if (list.length) diary.entries.set(String(a.day), list.map((e) => ({ ...e }))); else diary.entries.delete(String(a.day));
      return null;
    },
    diary_overview: () => {
      if (!diary.open) fail("INVALID_TRANSITION", "The diary is locked.");
      return [...diary.entries].sort((x, y) => y[0].localeCompare(x[0])).map(([day, e]) => ({
        day, entries: e.length, words: e.reduce((n, x) => n + x.text.trim().split(/\s+/).filter(Boolean).length, 0),
        snippet: (e[0]?.text ?? "").replace(/\s+/g, " ").slice(0, 90),
      }));
    },
    diary_erase: () => { diary.password = null; diary.open = false; diary.entries.clear(); return null; },
    courses_list: () => [...courses].sort((x, y) => x.name.localeCompare(y.name)),
    course_create: (a) => {
      const name = String(a.name).trim();
      if (!name) fail("VALIDATION", "Give the course a name.");
      return courses.find((c) => c.name.toLowerCase() === name.toLowerCase()) ?? (() => { const c = { id: `c${++seq}`, name }; courses.push(c); return c; })();
    },
    course_rename: (a) => {
      const c = courses.find((x) => x.id === a.id) ?? fail("NOT_FOUND", "That course no longer exists.");
      const name = String(a.name).trim();
      if (!name) fail("VALIDATION", "Give the course a name.");
      if (courses.some((x) => x.id !== c.id && x.name.toLowerCase() === name.toLowerCase())) fail("CONFLICT", "A course with that name already exists.");
      c.name = name; return c;
    },
    course_delete: (a) => {
      const i = courses.findIndex((x) => x.id === a.id);
      if (i < 0) fail("NOT_FOUND", "That course no longer exists.");
      courses.splice(i, 1); syllabus.forget(String(a.id));
      for (const m of [taskCourse, noteCourse]) for (const [k, v] of m) if (v === a.id) m.delete(k);
      for (let j = exams.length - 1; j >= 0; j--) if (exams[j]?.course_id === a.id) exams.splice(j, 1);
      return null;
    },
    ...workspace.handlers,
    classes_list: () => timetable.classes_list(),
    class_add: (a) => timetable.class_add(a),
    class_update: (a) => timetable.class_update(a),
    class_delete: (a) => timetable.class_delete(a),
    classes_preview: (a) => timetable.classes_preview(a),
    classes_import: (a) => timetable.classes_import(a),
    classes_export: () => timetable.classes_export(),
    classes_xlsx_to_csv: () => timetable.classes_xlsx_to_csv(),
    course_cards: () => syllabus.course_cards(),
    course_detail: (a) => syllabus.course_detail(a),
    course_edit: (a) => syllabus.course_edit(a),
    exams_from: (a) => exams.filter((e) => e.on_date >= String(a.from)).sort((x, y) => x.on_date.localeCompare(y.on_date) || x.title.localeCompare(y.title)),
    exam_add: (a) => {
      const title = String(a.title).trim();
      if (!title) fail("VALIDATION", "Give the exam a name.");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(a.onDate))) fail("VALIDATION", "Pick a date.");
      const e = { id: `e${++seq}`, course_id: (a.courseId as string | null) ?? null, title, on_date: String(a.onDate) };
      exams.push(e); return e;
    },
    exam_delete: (a) => { const i = exams.findIndex((x) => x.id === a.id); if (i >= 0) exams.splice(i, 1); return null; },
    task_set_course: (a) => { if (a.courseId) taskCourse.set(String(a.taskId), String(a.courseId)); else taskCourse.delete(String(a.taskId)); return null; },
    note_set_course: (a) => { if (a.courseId) noteCourse.set(String(a.noteId), String(a.courseId)); else noteCourse.delete(String(a.noteId)); return null; },
    course_links: () => ({
      tasks: [...taskCourse].map(([item_id, course_id]) => ({ item_id, course_id })),
      notes: [...noteCourse].map(([item_id, course_id]) => ({ item_id, course_id })),
    }),
    weekly_report: (a) => {
      const from = String(a.from);
      const to = new Date(Date.parse(`${from}T00:00:00Z`) + 6 * 86_400_000).toISOString().slice(0, 10);
      const rows = courses.map((course) => ({ course, focus_ms: 0, tasks_done: 0 }));
      return { from, to, courses: rows, total_focus_ms: 0, total_tasks_done: 0 };
    },
    labels_list: () => labels.map((label) => ({ label, count: notes.filter((x) => !x.archived && x.labels.some((l) => l.id === label.id)).length })),
    label_create: (a) => {
      const name = String(a.name).trim();
      if (!name) fail("VALIDATION", "A label needs a name.");
      const l = { id: `l${++seq}`, name }; labels.push(l); emit("LabelsChanged"); return l;
    },
    label_rename: (a) => {
      const l = labels.find((x) => x.id === a.id) ?? fail("NOT_FOUND", "That label no longer exists.");
      const name = String(a.name).trim();
      if (!name) fail("VALIDATION", "A label needs a name.");
      if (labels.some((x) => x.id !== l.id && x.name.toLowerCase() === name.toLowerCase())) fail("CONFLICT", "You already have a label with that name.");
      l.name = name; for (const n of notes) for (const nl of n.labels) if (nl.id === l.id) nl.name = name;
      emit("LabelsChanged"); return l;
    },
    label_delete: (a) => {
      const i = labels.findIndex((x) => x.id === a.id);
      if (i < 0) fail("NOT_FOUND", "That label no longer exists.");
      labels.splice(i, 1); for (const n of notes) n.labels = n.labels.filter((l) => l.id !== a.id);
      emit("LabelsChanged"); return null;
    },

    tasks_query: (a) => {
      const open = (x: Task) => x.status !== "CANCELLED" && x.status !== "COMPLETED";
      const f = (a.filters ?? {}) as { status?: TaskStatus | null; priority?: Task["priority"]; project?: string | null; from?: string | null; to?: string | null; note_id?: string | null };
      let rows: Task[];
      switch (a.view) {
        case "all": rows = [...tasks].sort((p, q) => Number(!open(p)) - Number(!open(q))); break;
        case "upcoming": rows = tasks.filter((x) => open(x) && !!x.planned_date && x.planned_date > today && x.planned_date <= inDays(7)); break;
        case "pending": rows = tasks.filter((x) => x.status === "PENDING"); break;
        case "completed": rows = tasks.filter((x) => x.status === "COMPLETED").sort((p, q) => (q.completed_at ?? 0) - (p.completed_at ?? 0)); break;
        default: rows = tasks.filter((x) => open(x) && (x.repeat
          ? taskOccurs(x, today) && !ticks.has(`${x.id} ${today}`)
          : x.status === "IN_PROGRESS" || x.planned_date === today || x.days.includes(today) || (!!x.due_date && x.due_date < today)));
      }
      if (a.view === "upcoming") rows = [...rows, ...tasks.filter((x) => open(x) && !rows.includes(x) && x.days.some((d) => d > today && d <= inDays(7)))];
      // Starred first (FR-107), keeping the view's own order otherwise; finished ones stay last in All.
      rows = rows.map((x, i) => [x, i] as const).sort(([p, i], [q, j]) => (a.view === "all" ? Number(!open(p)) - Number(!open(q)) : 0) || Number(q.starred) - Number(p.starred) || i - j).map(([x]) => x);
      rows = rows.filter((x) => !binned.has(x.id));
      if (f.priority) rows = rows.filter((x) => x.priority === f.priority);
      if (f.project) rows = rows.filter((x) => x.project === f.project);
      if (f.note_id) rows = rows.filter((x) => x.note_id === f.note_id);
      if (f.status && a.view === "all") rows = rows.filter((x) => x.status === f.status);
      const day = (x: Task) => a.view === "completed" ? new Date(x.completed_at ?? 0).toISOString().slice(0, 10) : (x.planned_date ?? "");
      if (f.from) rows = rows.filter((x) => day(x) >= (f.from ?? ""));
      if (f.to) rows = rows.filter((x) => day(x) <= (f.to ?? ""));
      return rows.map<TaskRow>((task) => ({ task, overdue: !task.repeat && !!task.due_date && task.due_date < today && open(task), done_today: !!task.repeat && ticks.has(`${task.id} ${today}`) }));
    },
    task_quick_add: (a) => { const x = t(`t${++seq}`, String(a.title), null, today, null, "PLANNED"); tasks.push(x); log(x.id, "CREATED"); emit("TaskCreated", { task: x }); return x; },
    task_get: (a) => tasks.find((y) => y.id === a.id) ?? fail("NOT_FOUND", "That task no longer exists."),
    task_history: (a) => { if (!tasks.some((y) => y.id === a.id)) fail("NOT_FOUND", "That task no longer exists."); return taskEvents.get(String(a.id)) ?? []; },
    task_defer: (a) => {
      const x = tasks.find((y) => y.id === a.id) ?? fail("NOT_FOUND", "That task no longer exists.");
      if (x.status === "COMPLETED" || x.status === "CANCELLED") fail("INVALID_TRANSITION", "A finished task can't be deferred.");
      const to = String(a.to);
      if (to <= (x.planned_date ?? today)) fail("VALIDATION", "Pick a day after the current one.");
      log(x.id, "DEFERRED", { from_date: x.planned_date, to_date: to });
      x.planned_date = to; x.updated_at = now(); emit("TaskUpdated"); return x;
    },
    task_set_links: (a) => {
      const x = findTask(a.id);
      const links = (a.links as { url: string; title: string }[]).map((l) => {
        const url = l.url.trim();
        const full = /^[a-z][a-z0-9+.-]*:/i.test(url) && !/^[^:]*\./.test(url.split(":")[0] ?? "") ? url : `https://${url}`;
        if (!/^(https?:\/\/[^\s/?#@]+|mailto:[^\s/])/i.test(full)) fail("VALIDATION", "Pluto can open web links (http or https) and email links (mailto) only.");
        return { url: full, title: l.title.trim() };
      }).filter((l, i, all) => all.findIndex((o) => o.url === l.url) === i);
      if (links.length > 20) fail("VALIDATION", "A task can have up to 20 links.");
      x.links = links.map((l) => ({ id: `k${++seq}`, ...l })); x.updated_at = now(); emit("TaskUpdated", { task: x }); return x;
    },
    task_star: (a) => { const x = findTask(a.id); x.starred = !!a.starred; emit("TaskUpdated", { task: x }); return x; },
    task_set_plan: (a) => {
      const x = findTask(a.id);
      const p = a.plan as { days?: string[]; repeat?: Task["repeat"]; repeat_until?: string | null };
      const days = [...new Set(p.days ?? [])].sort();
      const repeat = p.repeat ?? null;
      if (repeat && days.length) fail("VALIDATION", "A repeating task can't also have chosen days. Pick one or the other.");
      if (repeat?.kind === "weekly" && repeat.days.length === 0) fail("VALIDATION", "Pick at least one day of the week.");
      const start = x.planned_date ?? today;
      if (p.repeat_until && p.repeat_until < start) fail("VALIDATION", "The last day can't be before the first.");
      const planned = days[0] ?? (repeat ? start : x.planned_date);
      if (planned !== x.planned_date) log(x.id, "EDITED", { from_date: x.planned_date, to_date: planned });
      Object.assign(x, { days, repeat, repeat_until: repeat ? p.repeat_until ?? null : null, planned_date: planned, updated_at: now() });
      emit("TaskUpdated", { task: x }); return x;
    },
    task_tick: (a) => {
      const x = findTask(a.id);
      const day = String(a.day);
      if (!x.repeat) fail("VALIDATION", "Only a repeating task is ticked day by day.");
      if (day > today) fail("VALIDATION", "A day that hasn't come yet can't be ticked.");
      if (!taskOccurs(x, day)) fail("VALIDATION", "This task doesn't repeat on that day.");
      if (a.done) ticks.add(`${x.id} ${day}`); else ticks.delete(`${x.id} ${day}`);
      emit("TaskTicked", { id: x.id, day, done: !!a.done }); emit("TaskUpdated", { task: x }); return x;
    },
    task_repeat_days: (a) => {
      const x = findTask(a.id);
      if (!x.repeat || !x.planned_date) return [];
      const from = [inDays(-60), x.planned_date].sort()[1] ?? x.planned_date;
      return repeatDays(x.repeat, x.planned_date, x.repeat_until, from, today).reverse().slice(0, 14).map((day) => ({ day, ticked: ticks.has(`${x.id} ${day}`) }));
    },
    focus_start: (a) => {
      const i = a.input as { kind: "FOCUS" | "BREAK"; minutes: number; task_id?: string | null };
      if (!(i.minutes >= 1 && i.minutes <= 240)) fail("VALIDATION", "Pick 1 to 240 minutes.");
      const r = running();
      if (r) { if (ranOut(r)) endFocus(r, r.started_at + r.paused_ms + r.planned_ms, "DONE"); else fail("CONFLICT", "A focus session is already running. Stop it first."); }
      const label = i.task_id ? findTask(i.task_id).title : "";
      const f: FocusSession = { id: `f${++seq}`, kind: i.kind, task_id: i.task_id ?? null, label, planned_ms: i.minutes * 60_000, started_at: now(), paused_at: null, paused_ms: 0, ended_at: null, outcome: null, local_date: today };
      focus.push(f); emit("FocusChanged", { session: { ...f } }); return { ...f };
    },
    focus_task_total: (a) => focus.filter((f) => f.task_id === a.taskId && f.kind === "FOCUS" && f.ended_at !== null).reduce((sum, f) => sum + Math.max(0, (f.ended_at ?? 0) - f.started_at - f.paused_ms), 0),
    focus_between: (a): FocusSpan[] => focus
      .filter((f) => f.kind === "FOCUS" && f.started_at < Number(a.to) && (f.ended_at ?? now()) > Number(a.from))
      .sort((p, q) => p.started_at - q.started_at)
      .map((f) => {
        const task = tasks.find((x) => x.id === f.task_id);
        return { id: f.id, task_id: f.task_id, title: task?.title ?? f.label, project: task?.project ?? null, started_at: f.started_at, ended_at: f.ended_at ?? f.paused_at ?? now(), worked_ms: workedMs(f, now()), running: f.ended_at === null };
      }),
    focus_current: () => {
      const r = running();
      if (r && ranOut(r)) { endFocus(r, r.started_at + r.paused_ms + r.planned_ms, "DONE"); return null; }
      return r ? { ...r } : null;
    },
    focus_pause: (a) => {
      const r = running() ?? fail("INVALID_TRANSITION", "No focus session is running.");
      if (a.paused && r.paused_at === null) r.paused_at = now();
      else if (!a.paused && r.paused_at !== null) { r.paused_ms += now() - r.paused_at; r.paused_at = null; }
      emit("FocusChanged", { session: { ...r } }); return { ...r };
    },
    focus_extend: (a) => {
      const r = running() ?? fail("INVALID_TRANSITION", "No focus session is running.");
      r.planned_ms = Math.min(r.planned_ms + Number(a.minutes) * 60_000, 240 * 60_000);
      emit("FocusChanged", { session: { ...r } }); return { ...r };
    },
    focus_stop: () => ({ ...endFocus(running() ?? fail("INVALID_TRANSITION", "No focus session is running."), now(), "STOPPED") }),
    focus_finish: (a) => {
      const f = focus.find((x) => x.id === a.id) ?? fail("NOT_FOUND", "That focus session no longer exists.");
      if (f.ended_at !== null) return { ...f };
      if (f.paused_at !== null || remainingMs(f, now()) > 2000) fail("INVALID_TRANSITION", "This session still has time left.");
      return { ...endFocus(f, Math.min(f.started_at + f.paused_ms + f.planned_ms, now()), "DONE") };
    },
    retention_preview: (a) => retention(a.rules as { time_days: number; tasks_days: number }, false),
    retention_apply: (a) => retention(a.rules as { time_days: number; tasks_days: number }, true),
    tasks_binned: () => tasks.filter((x) => binned.has(x.id)),
    task_restore: (a) => { if (!binned.delete(String(a.id))) fail("NOT_FOUND", "That task isn't in the Bin."); const x = findTask(a.id); emit("TaskUpdated", { task: x }); return x; },
    task_delete: (a) => {
      const i = tasks.findIndex((y) => y.id === a.id);
      if (i < 0) fail("NOT_FOUND", "That task no longer exists.");
      const x = tasks[i]; if (x && x.status !== "COMPLETED" && x.status !== "CANCELLED") fail("INVALID_TRANSITION", "Complete or cancel this task before deleting it.");
      tasks.splice(i, 1); taskEvents.delete(String(a.id)); emit("TaskDeleted", { id: a.id }); return null;
    },
    work_updates_list: (a) => { if (!tasks.some((y) => y.id === a.taskId)) fail("NOT_FOUND", "That task no longer exists."); return workUpdates.filter((u) => u.task_id === a.taskId).sort((p, q) => q.created_at - p.created_at); },
    work_update_add: (a) => {
      const body = String(a.body).trim();
      if (!body) fail("VALIDATION", "Write a short update first.");
      const u: WorkUpdate = { id: `w${++seq}`, task_id: String(a.taskId), body, created_at: now() };
      workUpdates.push(u); emit("TaskUpdated"); return u;
    },
    work_update_delete: (a) => {
      const i = workUpdates.findIndex((u) => u.id === a.id);
      const u = workUpdates[i];
      if (!u) return fail("NOT_FOUND", "That update no longer exists.");
      if (now() - u.created_at > 5 * 60_000) fail("CONFLICT", "Updates can only be deleted in the first 5 minutes.");
      workUpdates.splice(i, 1); emit("TaskUpdated"); return null;
    },
    daily_log_get: (a) => {
      const d = new Date(String(a.date) + "T00:00:00");
      const back = Math.round((new Date(today + "T00:00:00").getTime() - d.getTime()) / 86_400_000);
      return back < 0 || back > 20 ? null : sampleLog(String(a.date), back);
    },
    pet_hover: (a) => (a.expanded ? { pet: "right", card: "above" } : null),
    pet_click: () => null,
    pet_command: () => null,
    pet_double_click: () => null,
    pet_menu: () => null,
    notification_test: () => null,
    app_paths: () => ({ data_dir: "C:\\Users\\you\\AppData\\Roaming\\app.pluto.desktop", database: "C:\\Users\\you\\AppData\\Roaming\\app.pluto.desktop\\pluto.db", logs: "C:\\Users\\you\\AppData\\Local\\app.pluto.desktop\\logs" }),
    // No update key in this build yet; tests and design previews send a `pluto-update` event.
    update_status: () => update,
    update_check: () => update,
    update_download: () => update,
    update_install: () => update,
    folder_open: () => null,
    settings_reset: () => {
      const defaults = defaultSettings();
      for (const [key, value] of Object.entries(defaults)) {
        if (JSON.stringify(settings[key]) !== JSON.stringify(value)) { settings[key] = value; emit("SettingChanged", { key, value }); }
      }
      return null;
    },
    meetings_list: (a) => {
      const f = (a.filters ?? {}) as { participant?: string | null; from?: number | null; to?: number | null };
      const who = f.participant?.trim().toLowerCase();
      return meetings
        .filter((m) => (f.from == null || m.starts_at >= f.from) && (f.to == null || m.starts_at < f.to) && (!who || m.participants.some((p) => p.toLowerCase() === who)))
        .sort((x, y) => y.starts_at - x.starts_at).map(summarizeMeeting);
    },
    meeting_get: (a) => withStatus(findMeeting(a.id)),
    meeting_create: (a) => {
      const input = a.input as MeetingInput;
      const m: StoredMeeting = { id: `m${++seq}`, starts_at: input.starts_at ?? now(), created_at: now(), updated_at: now(), ...meetingParts(input) };
      meetings.push(m); emit("MeetingCreated", { meeting: withStatus(m) }); return withStatus(m);
    },
    meeting_update: (a) => {
      const m = findMeeting(a.id); const input = a.input as MeetingInput;
      Object.assign(m, meetingParts(input, m), { starts_at: input.starts_at ?? m.starts_at, updated_at: now() });
      emit("MeetingUpdated", { meeting: withStatus(m) }); return withStatus(m);
    },
    meeting_delete: (a) => { meetings.splice(meetings.indexOf(findMeeting(a.id)), 1); emit("MeetingDeleted", { id: a.id }); return null; },
    action_item_convert: (a) => {
      const m = meetings.find((x) => x.action_items.some((i) => i.id === a.actionItemId)) ?? fail("NOT_FOUND", "That action item no longer exists.");
      const item = m.action_items.find((i) => i.id === a.actionItemId) ?? fail("NOT_FOUND", "That action item no longer exists.");
      if (item.task_id && tasks.some((x) => x.id === item.task_id)) fail("CONFLICT", "This action item is already a task.");
      const x = t(`t${++seq}`, item.body, null, today, m.follow_up_date, "PLANNED");
      x.project = m.title; x.source_action_item_id = item.id;
      x.description = `${item.assignee ? `Assignee: ${item.assignee}\n` : ""}From the meeting “${m.title}”.`;
      tasks.push(x); item.task_id = x.id; log(x.id, "CREATED");
      emit("TaskCreated", { task: x }); emit("MeetingUpdated", { meeting: withStatus(m) }); return x;
    },
    participants_suggest: (a) => {
      const pre = String(a.prefix).trim().toLowerCase();
      if (!pre) return [];
      const count = new Map<string, { name: string; n: number }>();
      for (const p of meetings.flatMap((m) => m.participants)) {
        const k = p.toLowerCase(); if (!k.startsWith(pre)) continue;
        count.set(k, { name: count.get(k)?.name ?? p, n: (count.get(k)?.n ?? 0) + 1 });
      }
      return [...count.values()].sort((x, y) => y.n - x.n || x.name.localeCompare(y.name)).slice(0, 8).map((v) => v.name);
    },
    notification_settings_open: () => null,
    data_export: () => ({ path: "C:\\Users\\you\\Documents\\pluto-export.json", bytes: 48_213 }),
    data_import: () => {
      if (notes.length || tasks.length || reminders.length) fail("CONFLICT", "Import only works into an empty Pluto. Delete all data first, then import.");
      emit("DataImported"); return { notes: 0 };
    },
    data_delete_all: (a) => {
      if (a.confirm !== "DELETE") fail("VALIDATION", "Type DELETE to confirm.");
      notes.length = 0; bin.length = 0; tasks.length = 0; reminders.length = 0; labels.length = 0; workUpdates.length = 0; taskEvents.clear(); meetings.length = 0;
      workspace.clear();
      // Like the core: preferences and settings go too (so the welcome screen shows again). The
      // core's defaults have app tracking off; the demo turns it on.
      prefs.clear();
      Object.assign(settings, defaultSettings(), { "tracking.apps": false });
      emit("AllDataDeleted"); return null;
    },
    task_update: (a) => {
      const x = tasks.find((y) => y.id === a.id) ?? fail("NOT_FOUND", "That task no longer exists.");
      const e = a.edit as { title: string; description?: string; project?: string | null; priority?: Task["priority"]; planned_date?: string | null; due_date?: string | null; note_id?: string | null };
      if (!e.title.trim()) fail("VALIDATION", "Give the task a title.");
      x.title = e.title.trim(); x.description = e.description ?? ""; x.project = e.project?.trim() || null; x.priority = e.priority ?? null;
      x.planned_date = e.planned_date ?? null; x.due_date = e.due_date ?? null; x.note_id = e.note_id ?? null; x.updated_at = now();
      log(x.id, "EDITED"); emit("TaskUpdated"); return x;
    },
    task_transition: (a) => {
      const x = tasks.find((y) => y.id === a.id) ?? fail("NOT_FOUND", "That task no longer exists.");
      const to = a.to as TaskStatus;
      const moves: Record<TaskStatus, TaskStatus[]> = { PLANNED: ["IN_PROGRESS", "COMPLETED", "CANCELLED"], IN_PROGRESS: ["PENDING", "COMPLETED", "CANCELLED"], PENDING: ["IN_PROGRESS", "COMPLETED", "CANCELLED"], COMPLETED: ["PLANNED"], CANCELLED: ["PLANNED"] };
      if (!moves[x.status].includes(to)) fail("INVALID_TRANSITION", "That change isn't allowed for this task.");
      log(x.id, "STATUS", { from_status: x.status, to_status: to });
      const from = x.status;
      x.status = to; x.completed_at = to === "COMPLETED" ? now() : null; if (to === "IN_PROGRESS" && !x.started_at) x.started_at = now();
      emit("TaskStatusChanged", { id: x.id, from, to }); return x;
    },
  };

  return {
    call: async (cmd: string, args: Args) => {
      const h = handlers[cmd] ?? (() => fail("INTERNAL", `Unknown command ${cmd}`));
      return structuredClone(h(args ?? {}));
    },
    subscribe: (cb: (e: PlutoEvent) => void) => { listeners.add(cb); return () => void listeners.delete(cb); },
  };
}

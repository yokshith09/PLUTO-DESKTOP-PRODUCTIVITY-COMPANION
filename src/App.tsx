import { useEffect, useRef, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useRecoveryKeyHint } from "@/features/settings/protection";
import { useRoutineReminder } from "@/features/routine/useRoutine";
import { useDailyGreeting } from "@/features/companion/useCompanion";
import { useWellbeingNudges } from "@/features/wellbeing/useWellbeing";
import { useRepeatReminder } from "@/features/tasks/useRepeatReminder";
import { useDayWithAssistants } from "@/features/assistants/useDayWithAssistants";
import { Notices } from "@/components/Notices";
import { useAutoDelete } from "@/features/settings/autoDelete";
import { setPetShown } from "@/lib/notify";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useBin, useBusSync, useLabels, useNoteActions, useNotes, useSettings } from "@/hooks/usePluto";
import { useAgenda } from "@/features/overview/TodayAgenda";
import { useTheme } from "@/hooks/useTheme";
import { useTidyMemory } from "@/hooks/useTidyMemory";
import { errorMessage, ipc, onCommand, takePendingCommand, type NoteSort } from "@/ipc";
import { AssistantsPage } from "@/features/assistants/AssistantsPage";
import { BinPage } from "@/features/bin/BinPage";
import { CharacterPage } from "@/features/character/CharacterPage";
import { NoteEditor } from "@/features/notes/NoteEditor";
import { NotesPage } from "@/features/notes/NotesPage";
import type { NotesLayout } from "@/features/notes/NotesBoard";
import { SettingsPage } from "@/features/settings/SettingsPage";
import { Sidebar, type Page } from "@/features/shell/Sidebar";
import { TasksPage } from "@/features/tasks/TasksPage";
import { TimePage } from "@/features/time/TimePage";
import { TodayOverviewPage } from "@/features/overview/TodayOverviewPage";
import { MeetingsPage } from "@/features/meetings/MeetingsPage";
import { ProjectsPage } from "@/features/projects/ProjectsPage";
import { DiaryPage } from "@/features/diary/DiaryPage";
import { StudyPage } from "@/features/student/StudyPage";
import type { TaskFocus } from "@/features/overview/YesterdayLine";
import { Welcome, useFirstRun, type WelcomeNext } from "@/features/welcome/Welcome";
import { Tour } from "@/features/guide/Tour";
import { ROLE_PREF, parseRole } from "@/features/guide/roles";
import { TOUR_PREF, parseTour, stepsFor } from "@/features/guide/tourSteps";
import { usePref } from "@/features/guide/usePref";
import { QuickActions, type QuickAction } from "@/features/quick/QuickActions";
import { notify } from "@/lib/notify";
import { runSet } from "@/features/launch/useLaunchSets";
import { useEventReminders } from "@/features/calendar/useEventReminders";
import { useUpdate } from "@/features/updates/useUpdate";
import { wantsYou } from "@/features/updates/updates";
import { HelpPage } from "@/features/help/HelpPage";
import { WhatsNewPage } from "@/features/whatsnew/WhatsNewPage";

const PAGES: readonly Page[] = ["today", "tasks", "time", "notes", "projects", "study", "diary", "meetings", "archive", "bin", "character", "mcp", "settings", "whatsnew", "help"];

function Screen() {
  const [page, setPageState] = useState<Page>("today");
  /** Settings opens on Main settings; the Character page's link opens Profile (U-2). */
  const [settingsTab, setSettingsTab] = useState<"main" | "profile">("main");
  const [labelId, setLabelId] = useState<string | null>(null);
  const [sort, setSort] = useState<NoteSort>("last_edited");
  const [layout, setLayoutState] = useState<NotesLayout>("grid");
  const [editing, setEditing] = useState<string | null>(null);
  const [newMeeting, setNewMeeting] = useState(0);
  const [taskFocus, setTaskFocus] = useState<TaskFocus | null>(null);
  const [quickOpen, setQuickOpen] = useState(false);

  useBusSync();
  useTidyMemory(page);
  const theme = useTheme();
  const firstRun = useFirstRun();
  const tour = usePref(TOUR_PREF, parseTour);
  const role = usePref(ROLE_PREF, parseRole);
  useRecoveryKeyHint(!firstRun.loading && !firstRun.show);
  // FR-85: "You have N daily routine tasks pending", once a day at the chosen time.
  useRoutineReminder();
  // FR-93/94: hello once a day, and birthdays.
  useDailyGreeting();
  // FR-109: in the evening, repeating tasks still open today.
  useRepeatReminder();
  useDayWithAssistants();
  // P5 item 3: "Stand-up in 5 min" with Join, from saved calendar links.
  useEventReminders();
  useWellbeingNudges();
  // FR-46: auto-delete by the user's rules (never by default).
  useAutoDelete();
  // Messages go above the pet; while the pet is hidden they show here instead.
  const { data: settings } = useSettings();
  const petShown = settings?.["pet.visible"] ?? true;
  useEffect(() => setPetShown(petShown), [petShown]);
  const actions = useNoteActions();
  const { data: allNotes = [] } = useNotes(false, null, "last_edited");
  const { data: labels = [] } = useLabels();
  const update = useUpdate();
  const agenda = useAgenda();
  const { data: bin = [] } = useBin();

  // Restore where the person left off (ui.last_view, ui.notes_layout).
  useEffect(() => {
    void ipc.prefsGet<Page>("ui.last_view").then((p) => p && PAGES.includes(p) && setPageState(p));
    void ipc.prefsGet<NotesLayout>("ui.notes_layout").then((l) => (l === "grid" || l === "list") && setLayoutState(l));
  }, []);
  const setPage = (p: Page) => {
    setPageState(p);
    setTaskFocus(null);
    setSettingsTab("main");
    // What's new is a page to read once, not a place to come back to.
    if (p !== "whatsnew") void ipc.prefsSet("ui.last_view", p);
  };
  const setLayout = (l: NotesLayout) => {
    setLayoutState(l);
    void ipc.prefsSet("ui.notes_layout", l);
  };

  // App-wide shortcuts (UI brief §8): Mod+1…5 jump between pages, Mod+, opens Settings,
  // Mod+T starts a new task, Mod+M a new meeting, Mod+K opens Quick Actions.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return;
      // On Notes and Archive, Mod+K keeps searching notes (that page's own shortcut); Quick
      // Actions is still Mod+Shift+Space there.
      if (e.key.toLowerCase() === "k" && page !== "notes" && page !== "archive") {
        e.preventDefault();
        setQuickOpen((o) => !o);
        return;
      }
      const pages: Record<string, Page> = { "1": "today", "2": "tasks", "3": "notes", "4": "time", "5": "meetings", ",": "settings", t: "tasks", m: "meetings" };
      const target = pages[e.key.toLowerCase()];
      if (!target) return;
      e.preventDefault();
      setPage(target);
      if (e.key.toLowerCase() === "t") setTimeout(() => document.getElementById("new-task")?.focus(), 50);
      if (e.key.toLowerCase() === "m") setNewMeeting((n) => n + 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // A due reminder shows above the pet (with Done) and as a system notification; nothing pops up
  // inside the dashboard (owner 2026-10-23).

  // From the shell: global shortcuts and the pet's menu.
  const handleCommand = (command: string) => {
    if (command === "quick") setQuickOpen(true);
    else if (command === "new-note") void newNote();
    else if (command === "new-task") {
      setPage("tasks");
      setTimeout(() => document.getElementById("new-task")?.focus(), 80);
    } else if (command === "focus") {
      setPage("today");
      setTimeout(() => document.getElementById("focus-tile")?.scrollIntoView?.({ block: "center" }), 120);
    } else if (command === "tasks") setPage("tasks");
    else if (command === "settings") setPage("settings");
    // The pet's right-click menu: "page:<name>" opens that page (only real pages).
    else if (command.startsWith("page:")) {
      const target = command.slice("page:".length) as Page;
      if (PAGES.includes(target)) setPage(target);
    }
  };
  const commandRef = useRef(handleCommand);
  commandRef.current = handleCommand;
  useEffect(() => onCommand((c) => commandRef.current(c)), []);
  // A command sent while the dashboard was being opened again waits in the shell (it is closed
  // for real when put away, to free its memory).
  useEffect(() => { void takePendingCommand().then((c) => { if (c) commandRef.current(c); }); }, []);

  const newNote = async () => {
    const note = await actions.create({ label_ids: labelId ? [labelId] : [] });
    if (page !== "notes") setPage("notes");
    setEditing(note.id);
  };
  const runQuick = async (a: QuickAction) => {
    const focusNewTask = () => { setPage("tasks"); setTimeout(() => document.getElementById("new-task")?.focus(), 80); };
    switch (a.kind) {
      case "new-task":
        if (!a.title) return focusNewTask();
        try {
          await ipc.taskQuickAdd(a.title);
          notify.success(`Task added: ${a.title}`);
        } catch (error) {
          notify.error(errorMessage(error));
        }
        return;
      case "new-note": return void newNote();
      case "focus":
        setPage("today");
        setTimeout(() => document.getElementById("focus-tile")?.scrollIntoView?.({ block: "center" }), 120);
        return;
      case "page": return setPage(a.page);
      case "task":
        setPage("tasks");
        setTaskFocus({ title: a.title, ids: [a.id] });
        return;
      case "note": return setEditing(a.id);
      case "course": return setPage("study");
      case "launch": return void runSet(a);
    }
  };
  const labelName = labelId ? labels.find((l) => l.label.id === labelId)?.label.name : undefined;

  if (firstRun.show) {
    const start = async (next: WelcomeNext) => {
      await firstRun.finish();
      if (next === "note") return void newNote();
      if (next === "meeting") {
        setPage("meetings");
        setNewMeeting((n) => n + 1);
        return;
      }
      if (next === "task") {
        setPage("tasks");
        setTimeout(() => document.getElementById("new-task")?.focus(), 80);
        return;
      }
      setPage("today");
    };
    return (
      <>
        <Welcome onDone={(next) => void start(next)} />
      </>
    );
  }

  return (
    <div className="flex h-screen min-h-[600px] bg-background text-foreground">
      <Sidebar
        page={page}
        counts={{ today: agenda.open, notes: allNotes.length, bin: bin.length }}
        onPage={setPage} isDark={theme.isDark} onToggleTheme={() => void theme.toggle()}
        update={!update.later && wantsYou(update.status) ? (update.status.phase === "ready" ? "Update ready" : "Update available") : null}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <main className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-[1280px] px-4 py-6 sm:px-6">
            {(page === "notes" || page === "archive") && (
              <NotesPage
                archived={page === "archive"} labelId={page === "notes" ? labelId : null} {...(labelName ? { labelName } : {})}
                labels={labels} onLabel={setLabelId}
                sort={sort} layout={layout} onSort={setSort} onLayout={setLayout}
                onOpen={setEditing} onNew={() => void newNote()} onNavigate={setPage}
              />
            )}
            {page === "today" && (
              <TodayOverviewPage onShowTasks={(focus) => { setPage("tasks"); setTaskFocus(focus); }} onNavigate={setPage} />
            )}
            {page === "bin" && <BinPage />}
            {page === "character" && <CharacterPage />}
            {page === "settings" && <SettingsPage key={settingsTab} initialTab={settingsTab} onWhatsNew={() => setPage("whatsnew")} onHelp={() => setPage("help")} />}
            {page === "help" && <HelpPage onPage={setPage} onProfile={() => { setPage("settings"); setSettingsTab("profile"); }} />}
            {page === "whatsnew" && <WhatsNewPage />}
            {page === "tasks" && <TasksPage focus={taskFocus} onClearFocus={() => setTaskFocus(null)} />}
            {page === "meetings" && <MeetingsPage newTick={newMeeting} />}
            {page === "projects" && <ProjectsPage />}
            {page === "study" && <StudyPage />}
            {page === "diary" && <DiaryPage />}
            {page === "time" && <TimePage />}
            {page === "mcp" && <AssistantsPage />}
          </div>
        </main>
      </div>
      <NoteEditor noteId={editing} onClose={() => setEditing(null)} />
      <QuickActions open={quickOpen} onOpenChange={setQuickOpen} pages={PAGES} onRun={(a) => void runQuick(a)} />
      {tour.value === "pending" && role.value && (
        <Tour steps={stepsFor(role.value)} onNavigate={setPage} onClose={() => void tour.set("done")} />
      )}
      <Notices />
    </div>
  );
}

export function App() {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: false } } }));
  return (
    <QueryClientProvider client={client}>
      <TooltipProvider delayDuration={300}>
        <Screen />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

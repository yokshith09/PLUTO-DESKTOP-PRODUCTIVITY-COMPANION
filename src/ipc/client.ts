// Typed IPC client (F0-07): the only place that knows command names and argument shapes.
import { call, type WaitingChat } from "./transport";

export interface Clip { id: number; text: string; at: number }
export interface ClipList { supported: boolean; items: Clip[] }
export interface Volume { level: number; muted: boolean }
export interface AppLoad { name: string; cpu: number; memoryMb: number }
export interface TopApps { cpu: AppLoad[]; memory: AppLoad[] }
export interface SpendTokens { input: number; output: number; cacheRead: number; cacheWrite: number }
export interface AssistantSpend { assistant: string; today: SpendTokens; week: SpendTokens; projects: { folder: string; today: SpendTokens; week: SpendTokens }[] }
export type PowerPlan = "saver" | "balanced" | "performance" | "other";
/** `null`: not available on this computer. */
export interface Controls { wifi: boolean | null; bluetooth: boolean | null; brightness: number | null; plan: PowerPlan | null }
import type {
  DataProtection,
  Account,
  CalendarView,
  Resources,
  LaunchReport,
  Invites, UpdateStatus, UsageSummary, UsageDay, UsageSpan, TimeRange, TrackingStatus, OpenTab, PetPack, BinNote, DailyLog, Reminder, ReminderInput, ReminderPatch, Label, LabelCount, Note, NoteInput, NotePatch, NoteSort, NoteSummary, Task, TaskEdit, TaskEvent, TaskFilters, TaskRow,
  TaskStatus, TaskView, WorkUpdate, LinkInput, TaskPlan, RepeatDay, FocusSession, FocusSpan, FocusStart, RetentionRules, RetentionCounts, Meeting, MeetingFilters, MeetingInput, MeetingSummary,
  TimetableClass, ClassInput, ClassPreview, Course, CourseCard, CourseDetail, CourseLinks, SyllabusEdit, DayInfo, DiaryEntry, DiaryHit, DiaryStatus, Exam, WeeklyReport, AssistantCall, BinMeeting,
} from "./types";
import type { Settings, SettingsKey } from "./settings";
import { workspaceIpc } from "./workspace";

/** One settings file an assistant reads (Claude Code and the Claude app are two places of one assistant). */
export type AssistantPlace = { label: string; path: string; installed: boolean; connected: boolean; manual: string };
/** An assistant tile: found on this computer, and whether Pluto is in its settings. */
export type AssistantInfo = { id: string; name: string; installed: boolean; connected: boolean; places: AssistantPlace[] };

export type DeveloperLines = { gitCommit: string; gitPush: string; build: string; agentDone: string; agentNeedsYou: string; agentPermission: string };
/** Folders watched for commits and pushes, and the repositories found in them. */
export type GitWatchInfo = { roots: string[]; repos: string[] };
/** A commit or push the folder watcher saw. */
export type GitEvent = { repo: string; kind: "git_commit" | "git_push"; atMs: number };
/** An assistant chat event saved for a project's Activity. */
export type ChatEvent = { assistant: string; folder: string; kind: "done" | "needs" | "permission"; atMs: number };

export const ipc = {
  settingsGetAll: () => call<Settings>("settings_get_all"),
  settingSet: <K extends SettingsKey>(key: K, value: Settings[K]) =>
    call<unknown>("setting_set", { key, value }),
  prefsGet: <T = unknown>(key: string) => call<T | null>("prefs_get", { key }),
  prefsSet: <T>(key: string, value: T) => call<unknown>("prefs_set", { key, value }),

  /** Assistants (MCP): the ones Pluto can set up, found or not, connected or not. */
  mcpAssistants: () => call<AssistantInfo[]>("mcp_assistants"),
  /** Adds Pluto to the assistant's own settings and switches assistants on; the places done. */
  mcpConnect: (id: string) => call<string[]>("mcp_connect", { id }),
  mcpDisconnect: (id: string) => call<null>("mcp_disconnect", { id }),
  mcpListening: () => call<boolean>("mcp_listening"),
  /** Puts one assistant change back; what was done, in words. */
  mcpUndo: (id: number) => call<string>("mcp_undo", { id }),
  /** Lines to copy for git and build reactions. */
  mcpDeveloper: () => call<DeveloperLines>("mcp_developer"),
  /** What is switched off per assistant (tools and pet reactions), as saved; applied at once. */
  mcpPermsGet: () => call<unknown>("mcp_perms_get"),
  mcpPermsSet: (value: unknown) => call<null>("mcp_perms_set", { value }),
  devGitWatch: () => call<GitWatchInfo>("dev_git_watch"),
  devGitAddFolder: () => call<GitWatchInfo | null>("dev_git_add_folder"),
  devGitEvents: () => call<GitEvent[]>("dev_git_events"),
  devChatEvents: () => call<ChatEvent[]>("dev_chat_events"),
  /** Folder or file picker for a project; `null` if cancelled. */
  projectPathPick: (kind: "folder" | "file") => call<string | null>("project_path_pick", { kind }),
  /** Opens a project's folder or file link (only saved ones; programs are shown, not run). */
  projectPathOpen: (path: string) => call<null>("project_path_open", { path }),
  /** Launch Buddy: the shell opens the saved set with this id (it reads the set itself). */
  launchSetRun: (id: string) => call<LaunchReport>("launch_set_run", { id }),
  /** Events from the saved calendar links (the shell downloads them; read-only). */
  calendarEvents: (from: number, to: number, refresh = false) => call<CalendarView>("calendar_events", { from, to, refresh }),
  /** Checks a calendar link before it is saved: how many events in the next 30 days. */
  calendarCheck: (url: string) => call<number>("calendar_check", { url }),
  /** CPU, RAM, disk and battery for the resources badge, read only when asked. */
  systemResources: () => call<Resources>("system_resources"),
  /** The apps using the most CPU and memory right now (all their processes together). */
  systemTopApps: () => call<TopApps>("system_top_apps"),
  /** Clipboard history (P5b): newest first, in memory only; `supported` is false off Windows. */
  clipboardList: () => call<ClipList>("clipboard_list"),
  clipboardCopy: (id: number) => call<null>("clipboard_copy", { id }),
  clipboardClear: () => call<null>("clipboard_clear"),
  /** Quick controls (P5b): the computer's speaker volume, 0 to 100, and mute. */
  volumeGet: () => call<Volume>("volume_get"),
  volumeSet: (level: number) => call<Volume>("volume_set", { level }),
  volumeMute: (muted: boolean) => call<Volume>("volume_mute", { muted }),
  /** Tokens per assistant and project from the assistants' own logs (P5b); times are local day/week starts. */
  assistantSpend: (dayStart: number, weekStart: number) => call<AssistantSpend[]>("assistant_spend", { dayStart, weekStart }),
  /** Approve from the pet (P5b item 9): the switch, and whether Claude Code is installed. */
  mcpApprovalsGet: () => call<{ on: boolean; available: boolean }>("mcp_approvals_get"),
  mcpApprovalsSet: (on: boolean) => call<{ on: boolean; available: boolean }>("mcp_approvals_set", { on }),
  /** Quick controls part 2: Wi-Fi, Bluetooth, screen brightness, power plan. */
  controlsGet: () => call<Controls>("controls_get"),
  controlsSetWifi: (on: boolean) => call<null>("controls_set_wifi", { on }),
  controlsSetBluetooth: (on: boolean) => call<null>("controls_set_bluetooth", { on }),
  controlsSetBrightness: (level: number) => call<null>("controls_set_brightness", { level }),
  controlsSetPlan: (plan: PowerPlan) => call<null>("controls_set_plan", { plan }),
  /** Mutes or unmutes the microphone for every app; the pet says which. */
  micToggle: () => call<null>("mic_toggle"),
  devGitRemoveFolder: (path: string) => call<GitWatchInfo>("dev_git_remove_folder", { path }),
  /** The last calls assistants made, newest first (in memory only). */
  mcpActivity: () => call<AssistantCall[]>("mcp_activity"),

  notesList: (archived: boolean, labelId: string | null, sort: NoteSort = "last_edited") =>
    call<NoteSummary[]>("notes_list", { archived, labelId, sort }),
  noteGet: (id: string) => call<Note>("note_get", { id }),
  /** Open a note in a window of its own (owner 2026-10-25). */
  noteWindowOpen: (id: string) => call<null>("note_window_open", { id }),
  noteCreate: (input: NoteInput = {}) => call<Note>("note_create", { input }),
  noteUpdate: (id: string, patch: NotePatch) => call<Note>("note_update", { id, patch }),
  noteSetPinned: (id: string, pinned: boolean) => call<Note>("note_set_pinned", { id, pinned }),
  noteSetArchived: (id: string, archived: boolean) =>
    call<Note>("note_set_archived", { id, archived }),
  noteDelete: (id: string) => call<Note>("note_delete", { id }),
  noteRestore: (id: string) => call<Note>("note_restore", { id }),
  notesSearch: (query: string, archived: boolean) => call<NoteSummary[]>("notes_search", { query, archived }),
  binList: () => call<BinNote[]>("bin_list"),
  notePurge: (id: string) => call<unknown>("note_purge", { id }),
  binEmpty: () => call<number>("bin_empty"),

  remindersList: (includeDone: boolean) => call<Reminder[]>("reminders_list", { includeDone }),
  reminderCreate: (input: ReminderInput) => call<Reminder>("reminder_create", { input }),
  reminderUpdate: (id: string, patch: ReminderPatch) => call<Reminder>("reminder_update", { id, patch }),
  reminderSetDone: (id: string, done: boolean) => call<Reminder>("reminder_set_done", { id, done }),
  reminderStar: (id: string, starred: boolean) => call<Reminder>("reminder_star", { id, starred }),
  reminderDelete: (id: string) => call<unknown>("reminder_delete", { id }),
  noteDiscardIfEmpty: (id: string) => call<boolean>("note_discard_if_empty", { id }),

  diaryStatus: () => call<DiaryStatus>("diary_status"),
  diarySetup: (password: string) => call<string>("diary_setup", { password }),
  diaryRecover: (recoveryKey: string, password: string) => call<unknown>("diary_recover", { recoveryKey, password }),
  diaryUnlock: (password: string) => call<unknown>("diary_unlock", { password }),
  diaryLock: () => call<unknown>("diary_lock"),
  diaryDays: () => call<string[]>("diary_days"),
  diaryGet: (day: string) => call<string>("diary_get", { day }),
  diarySearch: (query: string) => call<DiaryHit[]>("diary_search", { query }),
  diarySave: (day: string, text: string) => call<unknown>("diary_save", { day, text }),
  /** A day's entries, oldest first (a day from before entries existed is one entry). */
  diaryEntries: (day: string) => call<DiaryEntry[]>("diary_entries", { day }),
  diaryEntriesSave: (day: string, entries: DiaryEntry[]) => call<unknown>("diary_entries_save", { day, entries }),
  /** Every day with an entry, newest first, for the calendar. */
  diaryOverview: () => call<DayInfo[]>("diary_overview"),
  diaryErase: () => call<unknown>("diary_erase"),
  coursesList: () => call<Course[]>("courses_list"),
  courseCreate: (name: string) => call<Course>("course_create", { name }),
  courseRename: (id: string, name: string) => call<Course>("course_rename", { id, name }),
  courseDelete: (id: string) => call<unknown>("course_delete", { id }),
  examsFrom: (from: string) => call<Exam[]>("exams_from", { from }),
  examAdd: (courseId: string | null, title: string, onDate: string) => call<Exam>("exam_add", { courseId, title, onDate }),
  examDelete: (id: string) => call<unknown>("exam_delete", { id }),
  taskSetCourse: (taskId: string, courseId: string | null) => call<unknown>("task_set_course", { taskId, courseId }),
  noteSetCourse: (noteId: string, courseId: string | null) => call<unknown>("note_set_course", { noteId, courseId }),
  courseLinks: () => call<CourseLinks>("course_links"),
  /** The sidebar of the Course page: every course with its subtitle, colour and archived flag. */
  courseCards: () => call<CourseCard[]>("course_cards"),
  /** Everything the Course page shows for one course; `today` is `YYYY-MM-DD`. */
  courseDetail: (id: string, today: string) => call<CourseDetail>("course_detail", { id, today }),
  /** Topics, subtopics, short notes, exams and dates of a course: one change at a time. */
  courseEdit: (edit: SyllabusEdit) => call<unknown>("course_edit", { edit }),
  classesList: () => call<TimetableClass[]>("classes_list"),
  classAdd: (input: ClassInput) => call<TimetableClass>("class_add", { input }),
  classUpdate: (id: string, input: ClassInput) => call<TimetableClass>("class_update", { id, input }),
  classDelete: (id: string) => call<unknown>("class_delete", { id }),
  /** What a CSV would import (rows and bad lines), before anything changes. */
  classesPreview: (csv: string) => call<ClassPreview>("classes_preview", { csv }),
  /** Import the good rows; `replace` clears the old timetable first. Returns how many were added. */
  classesImport: (csv: string, replace: boolean) => call<number>("classes_import", { csv, replace }),
  classesExport: () => call<string>("classes_export"),
  /** The first sheet of an Excel file as CSV text. */
  classesXlsxToCsv: (bytes: number[]) => call<string>("classes_xlsx_to_csv", { bytes }),
  weeklyReport: (from: string) => call<WeeklyReport>("weekly_report", { from }),
  labelsList: () => call<LabelCount[]>("labels_list"),
  labelCreate: (name: string) => call<Label>("label_create", { name }),
  labelRename: (id: string, name: string) => call<Label>("label_rename", { id, name }),
  labelDelete: (id: string) => call<unknown>("label_delete", { id }),

  tasksQuery: (view: TaskView, filters?: TaskFilters) => call<TaskRow[]>("tasks_query", { view, filters: filters ?? null }),
  taskQuickAdd: (title: string) => call<Task>("task_quick_add", { title }),
  dailyLogGet: (date: string) => call<DailyLog | null>("daily_log_get", { date }),
  usageSummary: (from: number, to: number) => call<UsageSummary>("usage_summary", { from, to }),
  /** Every stretch in the range in order: app, site if known, category. */
  usageSpans: (from: number, to: number) => call<UsageSpan[]>("usage_spans", { from, to }),
  /** Each local day in the range with something recorded; days without are left out. */
  usageDays: (from: number, to: number) => call<UsageDay[]>("usage_days", { from, to }),
  appSetCategory: (app: string, category: string) => call<null>("app_set_category", { app, category }),
  domainSetCategory: (domain: string, category: string) => call<null>("domain_set_category", { domain, category }),
  usageAppSessions: (app: string, from: number, to: number) => call<TimeRange[]>("usage_app_sessions", { app, from, to }),
  usageDomainSessions: (domain: string, from: number, to: number) => call<TimeRange[]>("usage_domain_sessions", { domain, from, to }),
  trackingStatus: () => call<TrackingStatus>("tracking_status"),
  petOpenTabs: () => call<OpenTab[]>("pet_open_tabs"),
  /** Who is signed in (optional). Asks the server only when somebody is. */
  accountLook: () => call<Account>("account_look"),
  accountSendCode: (email: string, adult: boolean) => call<null>("account_send_code", { email, adult }),
  accountSignIn: (code: string) => call<Account>("account_sign_in", { code }),
  accountSignOut: (everywhere: boolean) => call<Account>("account_sign_out", { everywhere }),
  accountDelete: () => call<Account>("account_delete"),
  /** The twenty characters invites unlock, without asking the server anything. */
  invitesLook: () => call<Invites>("invites_look"),
  /** My code, my friends, my characters: asks Pluto's server. */
  invitesStatus: () => call<Invites>("invites_status"),
  invitesRedeem: (code: string) => call<Invites>("invites_redeem", { code }),
  petsList: () => call<PetPack[]>("pets_list"),
  petsImport: () => call<PetPack | null>("pets_import"),
  petsImportZip: () => call<PetPack | null>("pets_import_zip"),
  petsRemove: (id: string) => call<unknown>("pets_remove", { id }),
  petsSheet: (id: string) => call<string>("pets_sheet", { id }),
  petsSpecial: (id: string) => call<string>("pets_special", { id }),
  petCloseTab: (browser: string, windowIndex: number, tabIndex: number) =>
    call<boolean>("pet_close_tab", { browser, windowIndex, tabIndex }),
  /** What Pluto sees in the browser, as text for a bug report (no addresses). */
  petTabsReport: () => call<string>("pet_tabs_report"),
  usageDelete: (from: number | null, to: number | null) => call<unknown>("usage_delete", { from, to }),
  openUrl: (url: string) => call<unknown>("open_url", { url }),
  taskUpdate: (id: string, edit: TaskEdit) => call<Task>("task_update", { id, edit }),
  taskGet: (id: string) => call<Task>("task_get", { id }),
  taskHistory: (id: string) => call<TaskEvent[]>("task_history", { id }),
  taskDefer: (id: string, to: string) => call<Task>("task_defer", { id, to }),
  taskDelete: (id: string) => call<unknown>("task_delete", { id }),
  /** Replace the links shown next to a task (FR-106). */
  taskSetLinks: (id: string, links: LinkInput[]) => call<Task>("task_set_links", { id, links }),
  taskStar: (id: string, starred: boolean) => call<Task>("task_star", { id, starred }),
  /** Chosen days (FR-108) or a repeat rule (FR-109). */
  taskSetPlan: (id: string, plan: TaskPlan) => call<Task>("task_set_plan", { id, plan }),
  /** Tick or untick one day (`YYYY-MM-DD`) of a repeating task. */
  taskTick: (id: string, day: string, done: boolean) => call<Task>("task_tick", { id, day, done }),
  taskRepeatDays: (id: string) => call<RepeatDay[]>("task_repeat_days", { id }),
  /** Focus sessions (FR-05). One runs at a time. */
  focusStart: (input: FocusStart) => call<FocusSession>("focus_start", { input }),
  focusTaskTotal: (taskId: string) => call<number>("focus_task_total", { taskId }),
  /** Focus sessions that touch the range, each with its task and project. */
  focusBetween: (from: number, to: number) => call<FocusSpan[]>("focus_between", { from, to }),
  focusCurrent: () => call<FocusSession | null>("focus_current"),
  focusPause: (paused: boolean) => call<FocusSession>("focus_pause", { paused }),
  focusExtend: (minutes: number) => call<FocusSession>("focus_extend", { minutes }),
  focusStop: () => call<FocusSession>("focus_stop"),
  focusFinish: (id: string) => call<FocusSession>("focus_finish", { id }),
  /** Auto-delete (FR-46): what would go, and doing it. */
  retentionPreview: (rules: RetentionRules) => call<RetentionCounts>("retention_preview", { rules }),
  retentionApply: (rules: RetentionRules) => call<RetentionCounts>("retention_apply", { rules }),
  tasksBinned: () => call<Task[]>("tasks_binned"),
  remindersBinned: () => call<Reminder[]>("reminders_binned"),
  reminderRestore: (id: string) => call<Reminder>("reminder_restore", { id }),
  reminderPurge: (id: string) => call<null>("reminder_purge", { id }),
  meetingsBinned: () => call<BinMeeting[]>("meetings_binned"),
  meetingRestore: (id: string) => call<null>("meeting_restore", { id }),
  meetingPurge: (id: string) => call<null>("meeting_purge", { id }),
  taskRestore: (id: string) => call<Task>("task_restore", { id }),
  workUpdatesList: (taskId: string) => call<WorkUpdate[]>("work_updates_list", { taskId }),
  workUpdateAdd: (taskId: string, body: string) => call<WorkUpdate>("work_update_add", { taskId, body }),
  workUpdateDelete: (id: string) => call<unknown>("work_update_delete", { id }),
  /** Opens the system "save" dialog and writes the export there. `null` if cancelled. */
  /** Ask the web engine to let go of what closed pages still hold (Windows; nothing on a Mac). */
  memoryTidy: () => call<null>("memory_tidy"),
  dataProtection: () => call<DataProtection>("data_protection"),
  /** `false`: the save dialog was cancelled. The key never comes to the page. */
  dataRecoverySave: () => call<boolean>("data_recovery_save"),
  dataExport: () => call<{ path: string; bytes: number } | null>("data_export"),
  /** Opens the system "open" dialog and restores that export into an empty Pluto. `null` if cancelled. */
  dataImport: () => call<Record<string, number> | null>("data_import"),
  dataDeleteAll: (confirm: string) => call<unknown>("data_delete_all", { confirm }),
  /** `below`: the panel prefers the side under the pet (the focus timer), if it fits there. */
  /** Show the hover card in its own window beside the pet (`open: false` hides it). Size in logical pixels. */
  petHover: (expanded: boolean, cardWidth: number, cardHeight: number, below?: boolean) =>
    call<{ pet: "left" | "right"; card: "above" | "below" } | null>("pet_hover", { expanded, cardWidth, cardHeight, below: below ?? null }),
  /** The person pressed a button on a question the pet showed. */
  petAnswer: (id: number, answer: string) => call<boolean>("pet_answer", { id, answer }),
  /** Chats waiting for you right now (the pet asks when it opens; changes arrive as events). */
  petWaiting: () => call<WaitingChat[]>("pet_waiting"),
  /** Bring the window of a waiting chat forward (A-4); false when its window is not known or is gone. */
  petFocusChat: (assistant: string, folder?: string) => call<boolean>("pet_focus_chat", { assistant, folder: folder ?? null }),
  /** The drawn parts of the pet window (left, top, width, height); clicks go through the rest. */
  petSolid: (rects: number[][], holding: boolean) => call<null>("pet_solid", { rects, holding }),
  /** A drag began. `throws`: letting go while it moves fast throws the pet (FR-60). */
  petGrab: (throws: boolean) => call<null>("pet_grab", { throws }),
  /** The page saw the drag end. True: the shell says how it ended (`onPetMotion`), so wait for that. */
  petDrop: () => call<boolean>("pet_drop"),
  /** Stop a throw or a stroll where it is. */
  petStill: () => call<null>("pet_still"),
  /** A short walk near the pet's own spot; `roll` (0 to 1) decides where to. False if it can't go now. */
  petStroll: (roll: number) => call<boolean>("pet_stroll", { roll }),
  petClick: () => call<unknown>("pet_click"),
  /** Hover-card buttons: open the dashboard and start a new note or task (FR-111). */
  petCommand: (what: "new-note" | "new-task" | "focus" | "tasks" | "quick" | `page:${string}`) => call<unknown>("pet_command", { what }),
  /** Media keys under the pet (Windows only, Unverified). */
  petMedia: (action: "play-pause" | "next" | "previous") => call<unknown>("pet_media", { action }),
  petDoubleClick: () => call<unknown>("pet_double_click"),
  petMenu: () => call<unknown>("pet_menu"),
  meetingsList: (filters: MeetingFilters = { participant: null, from: null, to: null }) => call<MeetingSummary[]>("meetings_list", { filters }),
  meetingGet: (id: string) => call<Meeting>("meeting_get", { id }),
  meetingCreate: (input: MeetingInput) => call<Meeting>("meeting_create", { input }),
  meetingUpdate: (id: string, input: MeetingInput) => call<Meeting>("meeting_update", { id, input }),
  meetingDelete: (id: string) => call<null>("meeting_delete", { id }),
  actionItemConvert: (actionItemId: string) => call<Task>("action_item_convert", { actionItemId }),
  participantsSuggest: (prefix: string) => call<string[]>("participants_suggest", { prefix }),
  appPaths: () => call<{ data_dir: string; database: string; logs: string }>("app_paths"),
  folderOpen: (which: "data" | "logs") => call<null>("folder_open", { which }),
  /** Updates (FR-36): what is known, look now, download, restart into the new version. */
  updateStatus: () => call<UpdateStatus>("update_status"),
  updateCheck: () => call<UpdateStatus>("update_check"),
  updateDownload: () => call<UpdateStatus>("update_download"),
  updateInstall: () => call<UpdateStatus>("update_install"),
  settingsReset: () => call<null>("settings_reset"),
  notificationTest: () => call<null>("notification_test"),
  notificationSettingsOpen: () => call<null>("notification_settings_open"),
  taskTransition: (id: string, to: TaskStatus) => call<Task>("task_transition", { id, to }),
  ...workspaceIpc,
};

// Wire types come from Rust (ts-rs): run `pnpm gen:types` after changing a type in pluto-core.
import type { NoteColor, NoteInput as GeneratedNoteInput, NotePatch as GeneratedNotePatch, ReminderInput as GeneratedReminderInput, ReminderPatch as GeneratedReminderPatch } from "./generated";

export type {
  DataProtection,
  AppError, BinNote, DailyLog, ErrorCode, Label, LogEntry, LabelCount, Note, NoteColor, NoteSort, NoteSummary, Priority,
  ActionItem, ActionItemInput, Decision, DecisionInput, Meeting, MeetingFilters, MeetingInput, MeetingSummary,
  Reminder, Snapshot, Stats, Task, TaskEdit, TaskLink, LinkInput, Repeat, RepeatDay, TaskPlan, FocusSession, FocusSpan, FocusStart, FocusKind, FocusOutcome, LaunchReport, CalEvent, CalendarView, CalendarProblem, Resources, RetentionRules, RetentionCounts, TaskEvent, TaskFilters, TaskRow, TaskStatus, TaskView, WorkUpdate, AppUsage, DomainUsage, DomainSetting, TimeRange, TrackingStatus, UpdatePhase, UpdateStatus, UsageSummary, UsageDay, UsagePart, UsageSpan, UsageStretch, OpenTab, PetPack, PetSource, PetSpecial,
  DayInfo, DiaryEntry, DiaryHit, DiaryStatus, AssistantCall, BinMeeting, Class as TimetableClass, ClassInput, ClassDraft, ClassPreview, LineError, Course, CourseCard, CourseDate, CourseDetail, CourseExam, CourseLinks, CourseSummary, CourseWeek, Exam, ItemCourse, WeeklyReport, Topic, Subtopic, Point as CoursePoint, SyllabusEdit,
  SetupStep, SetupTool, ProjectSetup, StepInput, Suggestions, ToolCheck, ToolChoice, ToolState,
  Account, AccountComputer, AccountPhase,
  InviteCharacter, InvitePhase, InviteStatus, Invites,
  Credential, CredentialInput, EnvFile, EnvName, EnvPlan, ExamplePlan, GitState, VaultState, VaultStatus,
} from "./generated";

export const NOTE_COLORS: readonly NoteColor[] = [
  "default", "red", "orange", "yellow", "green", "teal", "blue", "purple", "gray",
];

// The core fills missing fields with defaults, so callers may send only what they set.
export type NoteInput = Partial<GeneratedNoteInput>;
export type NotePatch = Partial<GeneratedNotePatch>;
export type ReminderInput = GeneratedReminderInput;
export type ReminderPatch = Partial<GeneratedReminderPatch>;

/** One bus event as forwarded by the shell; only the tag matters to the UI. */
export interface PlutoEvent { type: string; at: number; [field: string]: unknown }

export interface Shortcut { id: string; url: string; label: string }

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import userEvent from "@testing-library/user-event";
import { ipc } from "@/ipc";
import { plainToNote } from "@/features/notes/format";
import { ymd } from "@/lib/dates";
import { notify } from "@/lib/notify";
import { COURSE_EXAM_PREF, parseCourseExamPrefs } from "./courseLogic";
import { CoursesTab } from "./CoursesTab";

beforeAll(() => {
  window.matchMedia ??= ((q: string) => ({ matches: q.includes("min-width"), media: q, addEventListener() {}, removeEventListener() {} })) as never;
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.scrollIntoView ??= () => {};
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const wrap = (ui: React.ReactElement) => <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>;
const inDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };
const type = (el: HTMLElement, v: string) => fireEvent.change(el, { target: { value: v } });

/** A course with two topics, made through the same commands the page uses. */
async function seed(name: string) {
  const c = await ipc.courseCreate(name);
  await ipc.courseEdit({ op: "topic_add", course_id: c.id, title: "B-Trees" });
  await ipc.courseEdit({ op: "topic_add", course_id: c.id, title: "Proofs" });
  return c;
}
/** The mock keeps its data between tests, so each test opens its own course from the list. */
async function openCourse(name: string) {
  fireEvent.click(await screen.findByRole("button", { name }));
  await screen.findByRole("heading", { name: new RegExp(name) });
}
/** Open Course Settings if closed and turn "This course has an exam" on. */
async function turnExamsOn() {
  const settingsBtn = await screen.findByRole("button", { name: "Course Settings" });
  if (settingsBtn.getAttribute("aria-expanded") !== "true") fireEvent.click(settingsBtn);
  const sw = await screen.findByRole("switch", { name: "This course has an exam" });
  if (sw.getAttribute("aria-checked") !== "true") fireEvent.click(sw);
  await waitFor(() => expect(sw.getAttribute("aria-checked")).toBe("true"));
}
/** Open Course Settings if closed and turn "This course has an exam" off. */
async function turnExamsOff() {
  const settingsBtn = await screen.findByRole("button", { name: "Course Settings" });
  if (settingsBtn.getAttribute("aria-expanded") !== "true") fireEvent.click(settingsBtn);
  const sw = await screen.findByRole("switch", { name: "This course has an exam" });
  if (sw.getAttribute("aria-checked") === "true") fireEvent.click(sw);
  await waitFor(() => expect(sw.getAttribute("aria-checked")).toBe("false"));
}

describe("the Course page", () => {
  it("starts empty, adds a course, and shows its name, badge and summary", async () => {
    render(wrap(<CoursesTab />));
    expect(await screen.findByText(/Add your first course/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Add Course" }));
    type(screen.getByRole("textbox", { name: "New course name" }), "Advanced Algorithms & Analysis");
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(await screen.findByRole("heading", { name: /Advanced Algorithms/ })).toBeTruthy();
    expect(screen.getByText("AAA")).toBeTruthy();
    await turnExamsOn();
    const sum = screen.getByRole("region", { name: "Course summary" });
    expect(within(sum).getByText("No exam yet")).toBeTruthy();
    const week = within(sum).getByRole("region", { name: "This week" });
    expect(within(week).getByText("Open tasks")).toBeTruthy();
    expect(within(sum).getByRole("img", { name: "0 of 0 topics exam-ready" })).toBeTruthy();
    expect(screen.getByText(/No topics yet/)).toBeTruthy();
  });

  it("adds topics, subtopics and short notes, and marks a note as written", async () => {
    await seed("Algorithms");
    render(wrap(<CoursesTab />));
    await openCourse("Algorithms");
    expect(await screen.findByRole("button", { name: "Expand B-Trees" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Expand B-Trees" }));
    expect(screen.getByText(/No subtopics yet/)).toBeTruthy();
    const sub = screen.getByRole("textbox", { name: "New subtopic for B-Trees" });
    type(sub, "Insert");
    fireEvent.submit(sub.closest("form") as HTMLFormElement);
    fireEvent.click(await screen.findByRole("button", { name: "Open short notes of Insert" }));
    const note = screen.getByRole("textbox", { name: "New short note for Insert" });
    type(note, "Split the node when full");
    fireEvent.submit(note.closest("form") as HTMLFormElement);
    expect(await screen.findByText("Split the node when full")).toBeTruthy();
    expect(screen.getByText("0/1 written")).toBeTruthy();
    fireEvent.click(screen.getByRole("checkbox", { name: /Written in notebook/ }));
    expect(await screen.findByText("In Notebook")).toBeTruthy();
    expect(screen.getByText("1 / 0 subtopics".replace("1 / 0", "0 / 1"), { exact: false })).toBeTruthy();
  });

  it("the student sets the status and star, and the chips filter", async () => {
    await seed("Networks");
    render(wrap(<CoursesTab />));
    await openCourse("Networks");
    fireEvent.click(await screen.findByRole("button", { name: /Star B-Trees/ }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Unstar B-Trees" }).getAttribute("aria-pressed")).toBe("true"));
    fireEvent.change(screen.getByRole("combobox", { name: "Status of Proofs" }), { target: { value: "3" } });
    await waitFor(() => expect((screen.getByRole("combobox", { name: "Status of Proofs" }) as HTMLSelectElement).value).toBe("3"));
    fireEvent.click(screen.getByRole("button", { name: /^Starred/ }));
    expect(screen.queryByText("Proofs")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^Not Ready/ }));
    expect(screen.queryByText("Proofs")).toBeNull();
    expect(screen.getByText("B-Trees")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^All/ }));
    type(screen.getByRole("textbox", { name: "Search topics" }), "proof");
    expect(screen.queryByText("B-Trees")).toBeNull();
    expect(screen.getByText("Proofs")).toBeTruthy();
  });

  it("moves a topic with the arrow keys", async () => {
    await seed("Order");
    render(wrap(<CoursesTab />));
    await openCourse("Order");
    const handle = await screen.findByRole("button", { name: /Move Proofs/ });
    fireEvent.keyDown(handle, { key: "ArrowUp" });
    await waitFor(() => {
      const names = within(screen.getByRole("list", { name: "Topics" })).getAllByRole("combobox").map((s) => s.getAttribute("aria-label"));
      expect(names).toEqual(["Status of Proofs", "Status of B-Trees"]);
    });
  });

  it("adds an exam with time, place and topics, and shows the countdown", async () => {
    await seed("Exams course");
    render(wrap(<CoursesTab />));
    await openCourse("Exams course");
    await screen.findByRole("button", { name: "Expand B-Trees" });
    await turnExamsOn();
    const panel = screen.getByRole("region", { name: "Exams" });
    fireEvent.click(within(panel).getByRole("button", { name: "Add Exam" }));
    type(within(panel).getByRole("textbox", { name: /Exam name/ }), "Midterm");
    type(within(panel).getByLabelText("Date"), inDays(6));
    type(within(panel).getByLabelText("Time"), "10:00");
    type(within(panel).getByRole("textbox", { name: /Place or seat/ }), "C-201");
    fireEvent.click(within(panel).getByRole("button", { name: "B-Trees" }));
    fireEvent.click(within(panel).getByRole("button", { name: "Add exam" }));
    expect(await within(panel).findByText(/10:00 AM \| C-201/)).toBeTruthy();
    expect(within(panel).getByText("B-Trees")).toBeTruthy();
    const sum = screen.getByRole("region", { name: "Course summary" });
    expect(within(sum).getByText("6 days")).toBeTruthy();
    expect(within(sum).getByText(/Midterm/)).toBeTruthy();
  });

  it("adds an important date with a type and asks before deleting it", async () => {
    await seed("Dates course");
    render(wrap(<CoursesTab />));
    await openCourse("Dates course");
    await screen.findByRole("button", { name: "Expand B-Trees" });
    const panel = screen.getByRole("region", { name: "Important Dates" });
    fireEvent.click(within(panel).getByRole("button", { name: "Add Date" }));
    type(within(panel).getByRole("textbox", { name: /Title/ }), "Lab 2 report");
    type(within(panel).getByLabelText("Date"), inDays(3));
    type(within(panel).getByRole("combobox", { name: /Type/ }), "lab");
    fireEvent.click(within(panel).getByRole("button", { name: "Add date" }));
    expect(await within(panel).findByText("Lab 2 report")).toBeTruthy();
    expect(within(panel).getByText("Lab")).toBeTruthy();
    expect(within(panel).getByText(/in 3 days/)).toBeTruthy();
    fireEvent.click(within(panel).getByRole("button", { name: "Delete Lab 2 report" }));
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(within(panel).queryByText("Lab 2 report")).toBeNull());
  });

  it("archives a course into the Archived row and restores it", async () => {
    const a = await ipc.courseCreate("Keep");
    await ipc.courseCreate("Old one");
    render(wrap(<CoursesTab />));
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Course options for Old one" }));
    await user.click(await screen.findByRole("menuitem", { name: "Archive course" }));
    const toggle = await screen.findByRole("button", { name: /Archived \(1\)/ });
    expect(screen.queryByRole("button", { name: "Old one" })).toBeNull();
    fireEvent.click(toggle);
    expect(screen.getByRole("button", { name: "Old one" })).toBeTruthy();
    expect(a.id).toBeTruthy();
  });

  it("saves the line under the name and the colour in Course Settings", async () => {
    await ipc.courseCreate("Settings course");
    render(wrap(<CoursesTab />));
    await openCourse("Settings course");
    fireEvent.click(await screen.findByRole("button", { name: "Course Settings" }));
    const line = screen.getByRole("textbox", { name: /Line under the name/ });
    type(line, "CSE • 5th Semester");
    fireEvent.blur(line);
    fireEvent.click(screen.getByRole("button", { name: "Colour 4" }));
    expect(await screen.findByText("CSE • 5th Semester", { selector: "p" })).toBeTruthy();
    await waitFor(() => expect(screen.getByRole("button", { name: "Colour 4" }).getAttribute("aria-pressed")).toBe("true"));
  });

  it("hides exam UI and uses Ready wording when a course has no exams and no choice", async () => {
    await seed("Exam-free course");
    render(wrap(<CoursesTab />));
    await openCourse("Exam-free course");
    await screen.findByRole("button", { name: "Expand B-Trees" });

    expect(screen.queryByRole("tab", { name: /^Exams/ })).toBeNull();
    expect(screen.queryByRole("region", { name: "Exams" })).toBeNull();
    const sum = screen.getByRole("region", { name: "Course summary" });
    expect(within(sum).queryByText("Next exam")).toBeNull();
    expect(within(sum).getByText("Next date")).toBeTruthy();
    expect(within(sum).getByRole("heading", { name: "Topics" })).toBeTruthy();
    expect(within(sum).getByRole("img", { name: "0 of 2 topics ready" })).toBeTruthy();
    expect(within(sum).getByText("0 of 2 topics ready")).toBeTruthy();
    expect(within(sum).getByText(/^Ready 0$/)).toBeTruthy();
    expect(within(sum).queryByText(/Exam-ready/i)).toBeNull();

    const select = screen.getByRole("combobox", { name: "Status of B-Trees" });
    const options = within(select).getAllByRole("option").map((o) => o.textContent);
    expect(options).toEqual(["To learn", "Learning", "Revise", "Ready"]);

    expect(screen.getByText(/Has an exam\?/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Turn it on in Course settings" }));
    expect(await screen.findByRole("region", { name: "Course settings" })).toBeTruthy();
    expect(screen.getByText("Turning this off hides exams. Nothing is deleted.")).toBeTruthy();
  });

  it("hiding exams keeps them, brings them back when turned on, and keeps Exam-ready in other courses", async () => {
    const withExam = await seed("Has exam course");
    await ipc.courseEdit({ op: "exam_save", id: null, course_id: withExam.id, title: "Final", on_date: inDays(10), at_time: "09:00", place: "Hall A", topic_ids: [] });
    await seed("No exam course");

    render(wrap(<CoursesTab />));
    await openCourse("Has exam course");
    const initialPanel = await screen.findByRole("region", { name: "Exams" });
    expect(within(initialPanel).getByText(/Final/)).toBeTruthy();

    // Other course with exams keeps Exam-ready wording.
    const sumOn = screen.getByRole("region", { name: "Course summary" });
    expect(within(sumOn).getByRole("img", { name: "0 of 2 topics exam-ready" })).toBeTruthy();
    const selOn = screen.getByRole("combobox", { name: "Status of B-Trees" });
    expect(within(selOn).getAllByRole("option").map((o) => o.textContent)).toContain("Exam-ready");

    // Turning off hides tab, panel and countdown, and keeps the exam data.
    await turnExamsOff();
    expect(screen.queryByRole("tab", { name: /^Exams/ })).toBeNull();
    expect(screen.queryByRole("region", { name: "Exams" })).toBeNull();
    expect(within(sumOn).queryByText("10 days")).toBeNull();
    expect(within(sumOn).getByText("Next date")).toBeTruthy();

    // Turning back on brings the saved exam back.
    await turnExamsOn();
    const panel = await screen.findByRole("region", { name: "Exams" });
    expect(within(panel).getByText(/Final/)).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "Course summary" })).getByText("10 days")).toBeTruthy();
  });

  it("falls back to Topics when exams are turned off while on the Exams tab", async () => {
    const c = await seed("Tab fallback course");
    await ipc.courseEdit({ op: "exam_save", id: null, course_id: c.id, title: "Quiz final", on_date: inDays(5), at_time: "", place: "", topic_ids: [] });
    render(wrap(<CoursesTab />));
    await openCourse("Tab fallback course");
    const examsTab = await screen.findByRole("tab", { name: /^Exams/ });
    fireEvent.click(examsTab);
    expect(examsTab.getAttribute("aria-selected")).toBe("true");

    await turnExamsOff();
    expect(screen.queryByRole("tab", { name: /^Exams/ })).toBeNull();
    expect(screen.getByRole("tab", { name: "Topics" }).getAttribute("aria-selected")).toBe("true");
  });

  it("opens the exam form when toggled on (wide and narrow), not when reopening with exams on", async () => {
    const c = await seed("Form open course");
    render(wrap(<CoursesTab />));
    await openCourse("Form open course");
    await screen.findByRole("button", { name: "Expand B-Trees" });

    await turnExamsOn();
    // Wide side column shows Exams panel with the form open.
    const widePanel = await screen.findByRole("region", { name: "Exams" });
    expect(within(widePanel).getByRole("textbox", { name: /Exam name/ })).toBeTruthy();
    // Narrow tab also has the form open when opened.
    fireEvent.click(screen.getByRole("tab", { name: /^Exams/ }));
    const panels = screen.getAllByRole("region", { name: "Exams" });
    expect(panels.length).toBeGreaterThanOrEqual(2);
    for (const p of panels) {
      expect(within(p).getByRole("textbox", { name: /Exam name/ })).toBeTruthy();
    }

    // Reopening the page later with exams already on must not open the form.
    cleanup();
    await ipc.courseEdit({ op: "exam_save", id: null, course_id: c.id, title: "Midterm", on_date: inDays(8), at_time: "", place: "", topic_ids: [] });
    render(wrap(<CoursesTab />));
    await openCourse("Form open course");
    const reopened = await screen.findByRole("region", { name: "Exams" });
    expect(within(reopened).queryByRole("textbox", { name: /Exam name/ })).toBeNull();
  });

  it("selects the Exams tab and opens the form when turned on in a narrow window", async () => {
    const origMatchMedia = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as never;
    try {
      await seed("Narrow exam course");
      render(wrap(<CoursesTab />));
      await openCourse("Narrow exam course");
      await screen.findByRole("button", { name: "Expand B-Trees" });

      await turnExamsOn();
      const examsTab = await screen.findByRole("tab", { name: /^Exams/ });
      expect(examsTab.getAttribute("aria-selected")).toBe("true");
      const panels = screen.getAllByRole("region", { name: "Exams" });
      for (const p of panels) {
        expect(within(p).getByRole("textbox", { name: /Exam name/ })).toBeTruthy();
      }
    } finally {
      window.matchMedia = origMatchMedia;
    }
  });

  it("does not flash the wrong layout while the exam preference is loading", async () => {
    const c = await seed("Slow pref course");
    await ipc.courseEdit({ op: "exam_save", id: null, course_id: c.id, title: "Saved exam", on_date: inDays(4), at_time: "", place: "", topic_ids: [] });
    let resolvePref: ((value: unknown) => void) | undefined;
    const origGet = ipc.prefsGet.bind(ipc);
    vi.spyOn(ipc, "prefsGet").mockImplementation((key) =>
      key === COURSE_EXAM_PREF ? new Promise((r) => { resolvePref = r; }) : origGet(key),
    );
    render(wrap(<CoursesTab />));
    fireEvent.click(await screen.findByRole("button", { name: "Slow pref course" }));
    expect(screen.getByText("Loading…")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Course summary" })).toBeNull();

    await waitFor(() => expect(resolvePref).toBeDefined());
    resolvePref?.({ [c.id]: false });
    await screen.findByRole("region", { name: "Course summary" });
    expect(screen.queryByRole("tab", { name: /^Exams/ })).toBeNull();
    expect(screen.getByText("Next date")).toBeTruthy();
  });

  it("keeps an earlier course's choice even when the page's first prefs read fails", async () => {
    const a = await seed("Pref saved A");
    const b = await seed("Pref saved B");
    const origGet = ipc.prefsGet.bind(ipc);
    const existing = parseCourseExamPrefs(await origGet(COURSE_EXAM_PREF));
    await ipc.prefsSet(COURSE_EXAM_PREF, { ...existing, [a.id]: true });
    let failedOnce = false;
    vi.spyOn(ipc, "prefsGet").mockImplementation((key) => {
      if (key === COURSE_EXAM_PREF && !failedOnce) {
        failedOnce = true;
        return Promise.reject(new Error("Read failed"));
      }
      return origGet(key);
    });

    render(wrap(<CoursesTab />));
    await openCourse("Pref saved B");
    await turnExamsOn();

    const finalPrefs = parseCourseExamPrefs(await origGet(COURSE_EXAM_PREF));
    expect(finalPrefs[a.id]).toBe(true);
    expect(finalPrefs[b.id]).toBe(true);
  });

  it("keeps one preference object across courses even when toggled quickly", async () => {
    const a = await seed("Quick A");
    const b = await seed("Quick B");
    const saved: Record<string, boolean>[] = [];
    const origSet = ipc.prefsSet.bind(ipc);
    let releaseFirst: (() => void) | undefined;
    let calls = 0;
    vi.spyOn(ipc, "prefsSet").mockImplementation(async (key, value) => {
      if (key === COURSE_EXAM_PREF) {
        calls += 1;
        saved.push({ ...(value as Record<string, boolean>) });
        if (calls === 1) await new Promise<void>((r) => { releaseFirst = r; });
      }
      return origSet(key, value);
    });

    render(wrap(<CoursesTab />));
    await openCourse("Quick A");
    fireEvent.click(await screen.findByRole("button", { name: "Course Settings" }));
    fireEvent.click(await screen.findByRole("switch", { name: "This course has an exam" }));
    await waitFor(() => expect(saved.length).toBe(1));

    // Switch quickly to course B and turn its switch on while course A's save is still pending.
    await openCourse("Quick B");
    fireEvent.click(await screen.findByRole("button", { name: "Course Settings" }));
    fireEvent.click(await screen.findByRole("switch", { name: "This course has an exam" }));

    releaseFirst?.();
    await waitFor(() => expect(saved.length).toBe(2));
    expect(saved[1]?.[a.id]).toBe(true);
    expect(saved[1]?.[b.id]).toBe(true);
  });

  it("reverts the switch and shows notify.error when saving the exam choice fails", async () => {
    await seed("Fail pref course");
    const errSpy = vi.spyOn(notify, "error").mockImplementation(() => {});
    vi.spyOn(ipc, "prefsSet").mockRejectedValueOnce(new Error("Disk full"));

    render(wrap(<CoursesTab />));
    await openCourse("Fail pref course");
    fireEvent.click(await screen.findByRole("button", { name: "Course Settings" }));
    const sw = await screen.findByRole("switch", { name: "This course has an exam" });
    fireEvent.click(sw);

    await waitFor(() => expect(errSpy).toHaveBeenCalledWith("Disk full"));
    await waitFor(() => expect(sw.getAttribute("aria-checked")).toBe("false"));
    expect(screen.queryByRole("region", { name: "Exams" })).toBeNull();
  });

  it("adds a task from the overview, ignores empty and double Enter, refreshes counts, and closes on Escape", async () => {
    const c = await seed("Task overview course");
    let openTasks = 0;
    const origDetail = ipc.courseDetail.bind(ipc);
    vi.spyOn(ipc, "courseDetail").mockImplementation(async (id, today) => {
      const d = await origDetail(id, today);
      return id === c.id ? { ...d, summary: { ...d.summary, open_tasks: openTasks } } : d;
    });
    const addSpy = vi.spyOn(ipc, "taskQuickAdd");
    const linkSpy = vi.spyOn(ipc, "taskSetCourse").mockImplementation(async (taskId, courseId) => {
      if (courseId === c.id) openTasks += 1;
      return taskId ? null : null;
    });

    render(wrap(<CoursesTab />));
    await openCourse("Task overview course");
    const week = await screen.findByRole("region", { name: "This week" });
    fireEvent.click(within(week).getByRole("button", { name: "New task in Task overview course" }));
    const input = within(week).getByRole("textbox", { name: /Task title for Task overview course/ });

    // Empty submit is ignored.
    type(input, "   ");
    fireEvent.submit(input.closest("form") as HTMLFormElement);
    expect(addSpy).not.toHaveBeenCalled();

    // Double Enter adds only once.
    type(input, "Read chapter 2");
    const form = input.closest("form") as HTMLFormElement;
    fireEvent.submit(form);
    fireEvent.submit(form);

    await waitFor(() => expect(linkSpy).toHaveBeenCalledTimes(1));
    expect(addSpy).toHaveBeenCalledTimes(1);
    expect(addSpy).toHaveBeenCalledWith("Read chapter 2");
    const createdTask = await addSpy.mock.results[0]?.value;
    expect(createdTask?.id).toBeTruthy();
    expect(linkSpy).toHaveBeenCalledWith(createdTask?.id, c.id);

    // Field stays open, empty, and focused; count updates without reload.
    await waitFor(() => expect(within(week).getByText("1")).toBeTruthy());
    expect((input as HTMLInputElement).value).toBe("");
    expect(document.activeElement).toBe(input);
    expect(within(week).getByRole("textbox", { name: /Task title for Task overview course/ })).toBeTruthy();

    // Escape closes.
    fireEvent.keyDown(input, { key: "Escape" });
    expect(within(week).queryByRole("textbox", { name: /Task title for Task overview course/ })).toBeNull();
  });

  it("adds a note from the overview using plainToNote, links it, refreshes counts, and closes on Escape", async () => {
    const c = await seed("Note overview course");
    let noteCount = 0;
    const origDetail = ipc.courseDetail.bind(ipc);
    vi.spyOn(ipc, "courseDetail").mockImplementation(async (id, today) => {
      const d = await origDetail(id, today);
      return id === c.id ? { ...d, summary: { ...d.summary, notes: noteCount } } : d;
    });
    const createSpy = vi.spyOn(ipc, "noteCreate");
    const linkSpy = vi.spyOn(ipc, "noteSetCourse").mockImplementation(async (noteId, courseId) => {
      if (courseId === c.id) noteCount += 1;
      return noteId ? null : null;
    });

    render(wrap(<CoursesTab />));
    await openCourse("Note overview course");
    const week = await screen.findByRole("region", { name: "This week" });
    fireEvent.click(within(week).getByRole("button", { name: "New note in Note overview course" }));
    const input = within(week).getByRole("textbox", { name: /Note text for Note overview course/ });

    type(input, "Key definitions");
    const form = input.closest("form") as HTMLFormElement;
    fireEvent.submit(form);
    fireEvent.submit(form);

    await waitFor(() => expect(linkSpy).toHaveBeenCalledTimes(1));
    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(createSpy).toHaveBeenCalledWith({
      title: "Key definitions",
      body: plainToNote("Key definitions"),
      color: "default",
      label_ids: [],
    });
    const createdNote = await createSpy.mock.results[0]?.value;
    expect(createdNote?.id).toBeTruthy();
    expect(linkSpy).toHaveBeenCalledWith(createdNote?.id, c.id);
    await waitFor(() => expect(within(week).getByText("1")).toBeTruthy());
    expect((input as HTMLInputElement).value).toBe("");
    expect(document.activeElement).toBe(input);

    fireEvent.keyDown(input, { key: "Escape" });
    expect(within(week).queryByRole("textbox", { name: /Note text for Note overview course/ })).toBeNull();
  });

  it("shows an error and still refreshes numbers when only linking a task or note fails", async () => {
    const c = await seed("Link fail course");
    const detailSpy = vi.spyOn(ipc, "courseDetail");
    const errSpy = vi.spyOn(notify, "error").mockImplementation(() => {});
    vi.spyOn(ipc, "taskSetCourse").mockRejectedValueOnce(new Error("Link failed"));
    vi.spyOn(ipc, "noteSetCourse").mockRejectedValueOnce(new Error("Note link failed"));

    render(wrap(<CoursesTab />));
    await openCourse("Link fail course");
    const week = await screen.findByRole("region", { name: "This week" });
    const callsBeforeTask = detailSpy.mock.calls.filter((args) => args[0] === c.id).length;

    fireEvent.click(within(week).getByRole("button", { name: "New task in Link fail course" }));
    const taskInput = within(week).getByRole("textbox", { name: /Task title for Link fail course/ });
    type(taskInput, "Unlinked task");
    fireEvent.submit(taskInput.closest("form") as HTMLFormElement);

    await waitFor(() => expect(errSpy).toHaveBeenCalledWith(expect.stringMatching(/kept.*Link failed/i)));
    await waitFor(() => expect(detailSpy.mock.calls.filter((args) => args[0] === c.id).length).toBeGreaterThan(callsBeforeTask));

    const callsBeforeNote = detailSpy.mock.calls.filter((args) => args[0] === c.id).length;
    fireEvent.click(within(week).getByRole("button", { name: "New note in Link fail course" }));
    const noteInput = within(week).getByRole("textbox", { name: /Note text for Link fail course/ });
    type(noteInput, "Unlinked note");
    fireEvent.submit(noteInput.closest("form") as HTMLFormElement);

    await waitFor(() => expect(errSpy).toHaveBeenCalledWith(expect.stringMatching(/kept.*Note link failed/i)));
    await waitFor(() => expect(detailSpy.mock.calls.filter((args) => args[0] === c.id).length).toBeGreaterThan(callsBeforeNote));
  });
});

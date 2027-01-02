import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ipc } from "@/ipc";
import type { SyllabusEdit } from "@/ipc/types";
import { notify } from "@/lib/notify";
import { ymd } from "@/lib/dates";
import { COURSE_EXAM_PREF, parseCourseExamPrefs, type CourseExamPrefs } from "./courseLogic";

export const cardsKey = ["courses", "cards"] as const;
const examPrefKey = ["prefs", COURSE_EXAM_PREF] as const;

let examSaveQueue: Promise<void> = Promise.resolve();
let examSavePending = 0;

/** The sidebar: every course with its colour and subtitle. */
export function useCourseCards() {
  return useQuery({ queryKey: cardsKey, queryFn: () => ipc.courseCards() });
}

/** Saved per-course exam switch (`ui.course_exam`), kept as one object across all courses. */
export function useCourseExamPrefs() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: examPrefKey,
    queryFn: async () => parseCourseExamPrefs(await ipc.prefsGet<unknown>(COURSE_EXAM_PREF)),
  });

  const setCourseExam = async (courseId: string, value: boolean): Promise<boolean> => {
    examSavePending += 1;
    // Optimistic update so the switch moves immediately and never drops another course in cache.
    qc.setQueryData<CourseExamPrefs>(examPrefKey, (cur) => ({
      ...parseCourseExamPrefs(cur ?? query.data),
      [courseId]: value,
    }));

    let ok = false;
    const run = async () => {
      try {
        const fresh = parseCourseExamPrefs(await ipc.prefsGet<unknown>(COURSE_EXAM_PREF));
        await ipc.prefsSet(COURSE_EXAM_PREF, { ...fresh, [courseId]: value });
        ok = true;
      } catch (e) {
        notify.error((e as { message?: string })?.message ?? "That did not work.");
      } finally {
        examSavePending -= 1;
        if (examSavePending === 0) {
          await qc.invalidateQueries({ queryKey: examPrefKey });
        }
      }
    };

    const job = examSaveQueue.then(run, run);
    examSaveQueue = job;
    await job;
    return ok;
  };

  return {
    choices: query.data ?? {},
    loading: query.isPending,
    setCourseExam,
  };
}

/** One course with everything on it, and the single way to change it. */
export function useCoursePage(id: string | null) {
  const qc = useQueryClient();
  const today = ymd(new Date());
  const detail = useQuery({ queryKey: ["courses", "detail", id, today], queryFn: () => ipc.courseDetail(id as string, today), enabled: !!id });
  const examPrefs = useCourseExamPrefs();
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ["courses"] }), qc.invalidateQueries({ queryKey: ["exams"] }), qc.invalidateQueries({ queryKey: ["weekly-report"] })]);
  const mutation = useMutation({
    mutationFn: (e: SyllabusEdit) => ipc.courseEdit(e),
    onSuccess: refresh,
    onError: (e) => notify.error((e as { message?: string })?.message ?? "That did not work."),
  });
  /** Make a change; `then` runs only when it worked (to close a form, say). */
  const edit = (e: SyllabusEdit, then?: () => void) => mutation.mutate(e, { onSuccess: () => then?.() });
  return {
    today,
    detail: detail.data,
    loading: (detail.isPending || examPrefs.loading) && !!id,
    edit,
    refresh,
    examChoice: id ? examPrefs.choices[id] : undefined,
    setExamChoice: (v: boolean) => (id ? examPrefs.setCourseExam(id, v) : Promise.resolve(false)),
  };
}

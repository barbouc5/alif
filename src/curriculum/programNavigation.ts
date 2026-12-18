import { annualLessons, annualPracticeTasks, ANNUAL_ASSESSMENT_PATH, resolveAnnualLessonLocation,
  type AnnualLesson, type AnnualLocation, type AnnualPlan } from './annualPlan';
import type { LevelProgress } from '../context/progressStorage';

export type Bookmark = AnnualLocation & { lessonId: string; taskId?: string; frame?: number };

export function lessonStatus(lesson: AnnualLesson, progress: LevelProgress) {
  const evidence = progress.pedagogical;
  const passed = !!evidence?.byPath[ANNUAL_ASSESSMENT_PATH]?.completedStepIds.includes(lesson.assessment.id);
  const position = progress.annualLearning?.[lesson.id];
  const tasks = annualPracticeTasks(lesson);
  const attempted = tasks.filter(t => evidence?.byAnnualTask?.[t.id]?.attempts || progress.annualWriting?.[t.id]);
  const successful = tasks.filter(t => evidence?.byAnnualTask?.[t.id]?.correct);
  return { passed, finished: !!position?.finished, started: !!position || !!attempted.length,
    exercises: successful.length, total: tasks.length };
}

export function unitProgress(lessons: readonly AnnualLesson[], progress: LevelProgress, recent: readonly Bookmark[] = []) {
  const states = lessons.map(l => lessonStatus(l, progress));
  const passed = states.filter(s => s.passed).length;
  return { started: states.filter((s,i) => s.started || s.passed || recent.some(r => r.lessonId === lessons[i].id)).length, passed,
    ratio: states.length ? Math.round(passed * 100 / states.length) : undefined };
}

// Navigation only. No answer, grade, media or learner identity belongs here.
export function readBookmarks(key: string): Bookmark[] {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(data) ? data.filter(x => x && typeof x.lessonId === 'string') : [];
  } catch { return []; }
}

export function rememberBookmark(key: string, current: Bookmark) {
  try {
    const rest = readBookmarks(key).filter(item => item.lessonId !== current.lessonId);
    localStorage.setItem(key, JSON.stringify([current, ...rest].slice(0, 64)));
  } catch { /* V2 remains available if navigation storage is full. */ }
}

export function resumeProgram(plan: AnnualPlan, progress: LevelProgress, bookmarks: readonly Bookmark[]): Bookmark | undefined {
  const lessons = annualLessons(plan);
  function valid(item: Bookmark): Bookmark | undefined {
    const lesson = lessons.find(l => l.id === item.lessonId);
    const parent = resolveAnnualLessonLocation(plan, item.lessonId);
    if (!lesson || !parent) return;
    const status = lessonStatus(lesson, progress);
    if (status.passed || status.finished) return;
    if (item.taskId) {
      if (lesson.learningSteps?.length && !lesson.learningSteps.some(step => 'taskId' in step && step.taskId === item.taskId)) return;
      const tasks = annualPracticeTasks(lesson);
      if (!tasks.some(t => t.id === item.taskId)) return;
      return { ...parent, taskId: item.taskId };
    }
    if (!lesson.learningSteps?.length) return item.stepId ? undefined : parent;
    const step = lesson.learningSteps.find(s => s.id === item.stepId);
    if (!step) return;
    const frame = step.kind === 'demonstrate' && Number.isInteger(item.frame) &&
      item.frame! >= 0 && item.frame! < step.frames.length ? item.frame : 0;
    return { ...parent, stepId: step.id, frame };
  }
  for (const item of bookmarks) {
    const target = valid(item);
    if (target) return target;
  }
  // FIX-02 stored the step but no timestamp. Preserve its plan-order fallback.
  for (const lesson of lessons) {
    const previous = progress.annualLearning?.[lesson.id];
    if (!previous) continue;
    const target = valid({ lessonId: lesson.id, stepId: previous.stepId });
    if (target) return target;
  }
  for (const lesson of lessons) {
    if (lesson.learningSteps?.length || !lessonStatus(lesson, progress).started) continue;
    const task = annualPracticeTasks(lesson).find(t => {
      const result = progress.pedagogical?.byAnnualTask?.[t.id];
      return !result?.correct && !result?.participations;
    });
    const target = task && valid({ lessonId: lesson.id, taskId: task.id });
    if (target) return target;
  }
  const first = lessons[0];
  if (first) return { ...resolveAnnualLessonLocation(plan, first.id), lessonId: first.id, stepId: first.learningSteps?.[0]?.id };
}

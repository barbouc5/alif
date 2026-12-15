import { useMemo } from 'react';
import { useProgress } from '../context/ProgressContext';
import { useCurriculum } from '../curriculum/CurriculumContext';
import { ANNUAL_ASSESSMENT_PATH, annualPracticeTasks, type AnnualContext, type AnnualLesson } from '../curriculum/annualPlan';
import type { ResolvedNavThemeEntry } from '../curriculum/navigationConfig';
import { computeCompetencyProgressReport } from '../curriculum/progressionService';
import { annualButton as button } from './AnnualTaskPanel';

export function annualPracticeResume(lesson: AnnualLesson, progress: ReturnType<typeof useProgress>) {
  const tasks = annualPracticeTasks(lesson);
  const evidence = progress.pedagogicalProgress.byAnnualTask;
  const writing = progress.levelProgress.annualWriting;
  const remaining = tasks.filter(({ id }) => !evidence?.[id]?.correct && !evidence?.[id]?.participations);
  const started = tasks.some(({ id }) => Boolean(evidence?.[id] || writing?.[id]));
  return { remaining, canResume: started && remaining.length > 0 };
}

export function AnnualCollectionContents({ collection, contexts, contextId, onContext, onOpen, activeLessonId, activeStepId }: {
  collection: ResolvedNavThemeEntry;
  contexts: readonly AnnualContext[];
  contextId?: string;
  activeLessonId?: string;
  activeStepId?: string;
  onContext: (id?: string) => void;
  onOpen: (lesson: AnnualLesson, unitId: string, resume?: boolean, stepId?: string) => void;
}) {
  const progress = useProgress();
  const { activeCurriculum } = useCurriculum();
  const { pedagogicalProgress } = progress;
  const completed = pedagogicalProgress.byPath[ANNUAL_ASSESSMENT_PATH]?.completedStepIds ?? [];
  const mastered = useMemo(() => new Set(computeCompetencyProgressReport(activeCurriculum, pedagogicalProgress)
    .filter((item) => item.status === 'mastered').map((item) => item.competencyId)), [activeCurriculum, pedagogicalProgress]);
  const entries = collection.annualCollection ?? [];
  const visible = entries.filter((entry) => !contextId || entry.contextIds?.includes(contextId));
  const filters = contexts.filter(({ id }) => entries.some((entry) => entry.contextIds?.includes(id)));
  const hasDirectSteps = entries.some((entry) => entry.stepId);

  return (
    <div className="space-y-3">
      {collection.sublabel && <p className="text-sm font-medium text-slate-700">{collection.sublabel}</p>}
      {collection.showContextFilter && filters.length > 1 && (
        <div role="group" aria-label="Thématiques" className="flex flex-wrap gap-1.5">
          {[{ id: undefined, labelFr: 'Tous' }, ...filters].map((filter) => (
            <button key={filter.id ?? ''} type="button" className={`${button} aria-pressed:border-sky-600 aria-pressed:bg-sky-100`}
              aria-pressed={contextId === filter.id} onClick={() => onContext(filter.id)}>{filter.labelFr}</button>
          ))}
        </div>
      )}
      <ul aria-label={hasDirectSteps ? 'Choisis une idée à essayer' : 'Notions'} className="grid gap-2 sm:grid-cols-2">
        {visible.map(({ lesson, unit, titleFr, objectiveFr, contextIds, stepId }) => {
          const competencies = new Set(annualPracticeTasks(lesson).map((task) => task.competencyId));
          const allMastered = competencies.size > 0 && [...competencies].every((id) => mastered.has(id));
          const passed = completed.includes(lesson.assessment.id);
          const transferred = lesson.transfer && completed.includes(lesson.transfer.id);
          const { canResume } = annualPracticeResume(lesson, progress);
          const labels = contexts.filter(({ id }) => contextIds?.includes(id)).map(({ labelFr }) => labelFr);
          const step = lesson.learningSteps?.find((item) => item.id === stepId);
          const tried = step && 'taskId' in step && Boolean(pedagogicalProgress.byAnnualTask?.[step.taskId]?.correct);
          return (
            <li key={`${lesson.id}:${stepId ?? ''}`} className="min-w-0 rounded-2xl border border-slate-200 bg-white p-2">
              <button type="button" className="block min-h-[44px] w-full rounded-xl p-2 text-left hover:bg-sky-50 focus-visible:outline-2 focus-visible:outline-sky-700"
                data-lesson-id={lesson.id} data-step-id={stepId}
                aria-current={activeLessonId === lesson.id && activeStepId === stepId ? 'page' : undefined}
                onClick={() => onOpen(lesson, unit.id, undefined, stepId)}>
                <span className="block font-bold text-slate-900">{titleFr ?? lesson.titleFr}</span>
                {objectiveFr && <span className="mt-0.5 block text-sm text-slate-700">{objectiveFr}</span>}
                {labels.length > 0 && <span className="mt-1 block text-xs font-semibold text-sky-800">{labels.join(' · ')}</span>}
                {!step && <span className="mt-1 block text-xs text-slate-600">Mon programme · {unit.titleFr}</span>}
                {tried && <span className="mt-1 block text-xs font-bold text-emerald-800">Essai réussi</span>}
                {allMastered && <span className="mt-1 block text-xs font-bold text-emerald-800">Compétence maîtrisée</span>}
                {transferred && <span className="mt-1 block text-xs font-bold text-emerald-800">Nouvel exemple réussi</span>}
                {passed && <span className="mt-1 block text-xs font-bold text-emerald-800">Bilan réussi</span>}
              </button>
              {!step && canResume && <button type="button" className={button} aria-label={`Reprendre · ${titleFr ?? lesson.titleFr}`}
                onClick={() => onOpen(lesson, unit.id, true)}>Reprendre</button>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

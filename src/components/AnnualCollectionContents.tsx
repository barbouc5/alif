import { useMemo } from 'react';
import { useProgress } from '../context/ProgressContext';
import { useCurriculum } from '../curriculum/CurriculumContext';
import { ANNUAL_ASSESSMENT_PATH, annualPracticeTasks, type AnnualContext, type AnnualLesson } from '../curriculum/annualPlan';
import type { ResolvedNavThemeEntry } from '../curriculum/navigationConfig';
import { computeCompetencyProgressReport } from '../curriculum/progressionService';
import { Card } from './learning/NavigationCards';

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

      {collection.showContextFilter && filters.length > 1 && (
        <div role="group" aria-label="Thématiques" className="filters">
          {[{ id: undefined, labelFr: 'Tous' }, ...filters].map((filter) => (
            <button key={filter.id ?? ''} type="button"
              aria-pressed={contextId === filter.id} onClick={() => onContext(filter.id)}>{filter.labelFr}</button>
          ))}
        </div>
      )}
      <div aria-label={hasDirectSteps ? 'Choisis une idée à essayer' : 'Notions'} className="cards">
        {visible.map(({ lesson, unit, titleFr, objectiveFr, contextIds, stepId }) => {
          const competencies = new Set(annualPracticeTasks(lesson).map((task) => task.competencyId));
          const allMastered = competencies.size > 0 && [...competencies].every((id) => mastered.has(id));
          const passed = completed.includes(lesson.assessment.id);
          const transferred = lesson.transfer && completed.includes(lesson.transfer.id);
          const { canResume } = annualPracticeResume(lesson, progress);
          const labels = contexts.filter(({ id }) => contextIds?.includes(id)).map(({ labelFr }) => labelFr);
          const step = lesson.learningSteps?.find((item) => item.id === stepId);
          const tried = step && 'taskId' in step && Boolean(pedagogicalProgress.byAnnualTask?.[step.taskId]?.correct);
          const key = lesson.id + '/' + (stepId ?? '');
          const status = allMastered ? 'Compétence maîtrisée' : transferred ? 'Nouvel exemple réussi' :
            passed ? 'Bilan réussi' : tried ? 'Essai réussi' : canResume ? 'En cours' : '';
          return <Card key={key} id={key} data-lesson-id={lesson.id} data-step-id={stepId}
            label={titleFr ?? lesson.titleFr} title={[objectiveFr, ...labels].filter(Boolean).join(' · ')}
            hint={[unit.titleFr,status].filter(Boolean).join(' · ')}
            onClick={() => onOpen(lesson, unit.id, undefined, stepId)} />;
        })}
      </div>
    </div>
  );
}

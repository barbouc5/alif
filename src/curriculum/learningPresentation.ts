import type { AnnualLearningStep, AnnualLesson, AnnualSupport, AnnualTask } from './annualPlan';

export const learningPhaseLabels = {
  discover: 'Découvrir',
  understand: 'Comprendre',
  practice: 'S’entraîner',
  review: 'Bilan',
} as const;

export type LearningPhase = keyof typeof learningPhaseLabels;
export type LearningModel = 'discovery' | 'cards' | 'demonstration' | 'reading' | 'workshop' | 'listening' | 'review';

export function phaseForStep(step: AnnualLearningStep): LearningPhase {
  switch (step.kind) {
    case 'discover': return 'discover';
    case 'explain':
    case 'demonstrate': return 'understand';
    case 'guided':
    case 'practice': return 'practice';
  }
}

export function lessonPhases(lesson: AnnualLesson) {
  const first = new Map<LearningPhase, number>();
  lesson.learningSteps?.forEach((step, index) => {
    const phase = phaseForStep(step);
    if (!first.has(phase)) first.set(phase, index);
  });
  if (!first.size) {
    first.set('understand', -1);
    first.set('practice', -1);
  }
  first.set('review', -1);
  return Object.keys(learningPhaseLabels).flatMap((key) => {
    const phase = key as LearningPhase;
    const index = first.get(phase);
    return index === undefined ? [] : [{ phase, index }];
  });
}

export function learningModel({
  review, task, step, support,
}: { review?: boolean; task?: AnnualTask; step?: AnnualLearningStep; support?: AnnualSupport }): LearningModel {
  if (review) return 'review';
  if (task?.listening || task?.listenToSupport) return 'listening';
  if (task) return support?.textAr ? 'reading' : 'workshop';
  if (step?.kind === 'discover') return 'discovery';
  if (support?.cards || support?.wordsAr) return 'cards';
  if (support?.textAr && support.textAr.length > 100 && step?.kind !== 'demonstrate') return 'reading';
  return 'demonstration';
}

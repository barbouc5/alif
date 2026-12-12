/**
 * Thematic Learning Paths Resolver (ALIF-TOOLS-04).
 *
 * Purely data-driven from `curriculum.learningPaths` + `LevelPedagogicalProgress`.
 * Leaves 1P and 2P completely unchanged when `learningPaths` is omitted.
 */

import {
  resolveActivityLaunchTarget,
  type ActivityLaunchResolution,
} from './navigationConfig';
import type { LevelPedagogicalProgress } from './progressionService';
import type { LearningPathConfig, LearningPathStepConfig, ValidatedCurriculum } from './types';

export type SuccessfulActivityLaunch = Extract<ActivityLaunchResolution, { ok: true }>;

export interface ResolvedLearningPathStep {
  readonly step: LearningPathStepConfig;
  readonly index: number;
  readonly labelFr: string;
  readonly launchTarget: SuccessfulActivityLaunch | null;
  readonly available: boolean;
  readonly completed: boolean;
}

export interface ResolvedLearningPath {
  readonly config: LearningPathConfig;
  readonly steps: readonly ResolvedLearningPathStep[];
  readonly completedStepIds: readonly string[];
  readonly completedRequiredCount: number;
  readonly totalRequiredCount: number;
  readonly completionRatio: number;
  readonly isStarted: boolean;
  readonly isCompleted: boolean;
  readonly nextStep: ResolvedLearningPathStep | null;
  readonly firstAvailableStep: ResolvedLearningPathStep | null;
}

export function resolveCurriculumLearningPaths(
  curriculum: ValidatedCurriculum,
  pedagogicalProgress?: LevelPedagogicalProgress | null
): readonly ResolvedLearningPath[] {
  const rawPaths = curriculum.learningPaths ?? [];
  if (rawPaths.length === 0) return [];

  const enabledPaths = rawPaths
    .filter((lp) => lp.enabled)
    .slice()
    .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));

  return enabledPaths.map((lp) => {
    const pathState = pedagogicalProgress?.byPath[lp.id];
    const completedSet = new Set(pathState?.completedStepIds ?? []);

    const steps: ResolvedLearningPathStep[] = lp.steps.map((step, index) => {
      const act = curriculum.activities.find((a) => a.id === step.activityId);
      const launchRes = resolveActivityLaunchTarget(
        curriculum,
        step.activityId,
        step.difficultyId ? { difficultyId: step.difficultyId } : undefined
      );
      const available = Boolean(act?.enabled && launchRes.ok);
      const labelFr =
        step.labelFr ??
        (act ? act.labelFr : step.activityId);
      return {
        step,
        index,
        labelFr,
        launchTarget: available && launchRes.ok ? launchRes : null,
        available,
        completed: completedSet.has(step.id),
      };
    });

    const requiredSteps = steps.filter((s) => !s.step.optional);
    const countBase = requiredSteps.length > 0 ? requiredSteps : steps;
    const completedRequiredCount = countBase.filter((s) => s.completed).length;
    const totalRequiredCount = countBase.length;
    const completionRatio =
      totalRequiredCount > 0 ? completedRequiredCount / totalRequiredCount : 0;

    const firstAvailableStep = steps.find((s) => s.available) ?? null;
    const nextStep =
      steps.find((s) => s.available && !s.completed) ?? firstAvailableStep;

    const isStarted = Boolean(pathState) || completedRequiredCount > 0;
    const isCompleted =
      totalRequiredCount > 0 && completedRequiredCount >= totalRequiredCount;

    return {
      config: lp,
      steps,
      completedStepIds: pathState?.completedStepIds ?? [],
      completedRequiredCount,
      totalRequiredCount,
      completionRatio,
      isStarted,
      isCompleted,
      nextStep,
      firstAvailableStep,
    };
  });
}

export function resolveLearningPathStepById(
  curriculum: ValidatedCurriculum,
  pathId: string,
  stepId: string,
  pedagogicalProgress?: LevelPedagogicalProgress | null
): {
  readonly path: ResolvedLearningPath;
  readonly step: ResolvedLearningPathStep;
} | null {
  const paths = resolveCurriculumLearningPaths(curriculum, pedagogicalProgress);
  const path = paths.find((p) => p.config.id === pathId);
  if (!path) return null;
  const step = path.steps.find((s) => s.step.id === stepId);
  if (!step) return null;
  return { path, step };
}

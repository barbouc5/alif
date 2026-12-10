import React, { createContext, useContext, useMemo } from 'react';
import {
  CurriculumManager,
  DEFAULT_SCHOOL_LEVEL_ID,
  curriculumManager,
} from './curriculumRegistry';
import {
  ActivityConfig,
  ActivityDifficultyConfig,
  ActivityId,
  CurriculumMetadata,
  CurriculumRegistryEntry,
  CurriculumResolutionResult,
  SchoolLevelId,
  ValidatedCurriculum,
} from './types';

export interface CurriculumContextValue {
  readonly activeLevelId: SchoolLevelId;
  readonly activeCurriculum: ValidatedCurriculum;
  readonly metadata: CurriculumMetadata;
  readonly availableCurricula: readonly CurriculumRegistryEntry[];
  readonly resolution: CurriculumResolutionResult;
  readonly getActivityConfig: (activityId: ActivityId) => ActivityConfig | null;
  readonly getEnabledActivities: () => readonly ActivityConfig[];
  readonly getActivityDifficulty: (
    activityId: ActivityId,
    difficultyId?: string
  ) => ActivityDifficultyConfig | null;
}

function buildContextValue(
  manager: CurriculumManager,
  levelId: string
): CurriculumContextValue {
  const resolution = manager.resolveCurriculum(levelId);
  const activeCurriculum = resolution.curriculum;
  const activeLevelId = resolution.resolvedLevelId;

  return {
    activeLevelId,
    activeCurriculum,
    metadata: activeCurriculum.metadata,
    availableCurricula: manager.listCurricula(),
    resolution,
    getActivityConfig: (activityId) => manager.getActivityConfig(activityId, activeLevelId),
    getEnabledActivities: () => manager.getEnabledActivities(activeLevelId),
    getActivityDifficulty: (activityId, difficultyId) =>
      manager.getActivityDifficulty(activityId, difficultyId, activeLevelId),
  };
}

const DEFAULT_CONTEXT_VALUE: CurriculumContextValue = buildContextValue(
  curriculumManager,
  DEFAULT_SCHOOL_LEVEL_ID
);

const CurriculumContext = createContext<CurriculumContextValue>(DEFAULT_CONTEXT_VALUE);

export interface CurriculumProviderProps {
  readonly children: React.ReactNode;
  readonly manager?: CurriculumManager;
  /** Active school level driven by ProgressProvider (single source of truth). */
  readonly levelId?: SchoolLevelId;
  /** Backwards-compatible fallback prop when `levelId` is omitted. */
  readonly initialLevelId?: SchoolLevelId;
}

/**
 * Curriculum provider deriving the active curriculum locally from the global `levelId`
 * owned by ProgressProvider (zero network I/O, zero storage mutation, zero duplicated state).
 */
export const CurriculumProvider: React.FC<CurriculumProviderProps> = ({
  children,
  manager = curriculumManager,
  levelId,
  initialLevelId = DEFAULT_SCHOOL_LEVEL_ID,
}) => {
  const effectiveLevelId = levelId ?? initialLevelId;
  const value = useMemo(
    () => buildContextValue(manager, effectiveLevelId),
    [manager, effectiveLevelId]
  );

  return <CurriculumContext.Provider value={value}>{children}</CurriculumContext.Provider>;
};

export function useCurriculum(): CurriculumContextValue {
  return useContext(CurriculumContext);
}

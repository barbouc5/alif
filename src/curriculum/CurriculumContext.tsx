import React, { createContext, useContext, useMemo } from 'react';
import {
  DEFAULT_APPLICATION_CONFIG_SOURCE,
  DEFAULT_ARABIC_LANGUAGE_CONFIG_SOURCE,
  validateApplicationConfig,
  validateLanguageConfig,
} from './configValidator';
import {
  CurriculumManager,
  DEFAULT_SCHOOL_LEVEL_ID,
  curriculumManager,
} from './curriculumRegistry';
import {
  type LinguisticAdapter,
  type LinguisticAdapterResolution,
  resolveLinguisticAdapter,
} from './languages/linguisticAdapter';
import {
  ActivityConfig,
  ActivityDifficultyConfig,
  ActivityId,
  CurriculumMetadata,
  CurriculumRegistryEntry,
  CurriculumResolutionResult,
  SchoolLevelId,
  ValidatedApplicationConfig,
  ValidatedCurriculum,
  ValidatedLanguageConfig,
} from './types';

function loadBundledApplicationConfig(): ValidatedApplicationConfig {
  const result = validateApplicationConfig(DEFAULT_APPLICATION_CONFIG_SOURCE);
  if (!result.valid) {
    const details = result.issues.map((i) => `${i.code}@${i.path}: ${i.message}`).join(' | ');
    const message = `[AlifConfig] Bundled application.json failed validation: ${details}`;
    console.error(message);
    throw new Error(message);
  }
  return result.data;
}

function loadBundledLanguageConfig(): ValidatedLanguageConfig {
  const result = validateLanguageConfig(DEFAULT_ARABIC_LANGUAGE_CONFIG_SOURCE);
  if (!result.valid) {
    const details = result.issues.map((i) => `${i.code}@${i.path}: ${i.message}`).join(' | ');
    const message = `[AlifConfig] Bundled language.json failed validation: ${details}`;
    console.error(message);
    throw new Error(message);
  }
  return result.data;
}

/**
 * Validated singleton runtime configurations (computed once at module load, zero network I/O,
 * zero per-render JSON parsing or re-validation).
 */
export const DEFAULT_APPLICATION_CONFIG: ValidatedApplicationConfig = loadBundledApplicationConfig();
export const DEFAULT_ACTIVE_LANGUAGE: ValidatedLanguageConfig = loadBundledLanguageConfig();
const DEFAULT_LANGUAGE_RESOLUTION: LinguisticAdapterResolution =
  resolveLinguisticAdapter(DEFAULT_ACTIVE_LANGUAGE);

export interface CurriculumContextValue {
  readonly activeLevelId: SchoolLevelId;
  readonly activeCurriculum: ValidatedCurriculum;
  readonly metadata: CurriculumMetadata;
  readonly availableCurricula: readonly CurriculumRegistryEntry[];
  readonly resolution: CurriculumResolutionResult;
  readonly applicationConfig: ValidatedApplicationConfig;
  readonly activeLanguage: ValidatedLanguageConfig;
  readonly linguisticAdapter: LinguisticAdapter | null;
  readonly languageResolution: LinguisticAdapterResolution;
  readonly getActivityConfig: (activityId: ActivityId) => ActivityConfig | null;
  readonly getEnabledActivities: () => readonly ActivityConfig[];
  readonly getActivityDifficulty: (
    activityId: ActivityId,
    difficultyId?: string
  ) => ActivityDifficultyConfig | null;
}

function buildContextValue(
  manager: CurriculumManager,
  levelId: string,
  applicationConfig: ValidatedApplicationConfig,
  activeLanguage: ValidatedLanguageConfig
): CurriculumContextValue {
  const resolution = manager.resolveCurriculum(levelId);
  const activeCurriculum = resolution.curriculum;
  const activeLevelId = resolution.resolvedLevelId;
  const languageResolution =
    activeLanguage === DEFAULT_ACTIVE_LANGUAGE
      ? DEFAULT_LANGUAGE_RESOLUTION
      : resolveLinguisticAdapter(activeLanguage);

  return {
    activeLevelId,
    activeCurriculum,
    metadata: activeCurriculum.metadata,
    availableCurricula: manager.listCurricula(),
    resolution,
    applicationConfig,
    activeLanguage,
    linguisticAdapter: languageResolution.adapter,
    languageResolution,
    getActivityConfig: (activityId) => manager.getActivityConfig(activityId, activeLevelId),
    getEnabledActivities: () => manager.getEnabledActivities(activeLevelId),
    getActivityDifficulty: (activityId, difficultyId) =>
      manager.getActivityDifficulty(activityId, difficultyId, activeLevelId),
  };
}

const DEFAULT_CONTEXT_VALUE: CurriculumContextValue = buildContextValue(
  curriculumManager,
  DEFAULT_SCHOOL_LEVEL_ID,
  DEFAULT_APPLICATION_CONFIG,
  DEFAULT_ACTIVE_LANGUAGE
);

const CurriculumContext = createContext<CurriculumContextValue>(DEFAULT_CONTEXT_VALUE);

export interface CurriculumProviderProps {
  readonly children: React.ReactNode;
  readonly manager?: CurriculumManager;
  /** Active school level driven by ProgressProvider (single source of truth). */
  readonly levelId?: SchoolLevelId;
  /** Backwards-compatible fallback prop when `levelId` is omitted. */
  readonly initialLevelId?: SchoolLevelId;
  /** Optional validated application config override (defaults to bundled singleton). */
  readonly applicationConfig?: ValidatedApplicationConfig;
  /** Optional validated active language config override (defaults to bundled Arabic singleton). */
  readonly languageConfig?: ValidatedLanguageConfig;
}

/**
 * Curriculum provider deriving the active curriculum, application configuration, active language,
 * and linguistic adapter locally (zero network I/O, zero storage mutation, zero duplicated state).
 */
export const CurriculumProvider: React.FC<CurriculumProviderProps> = ({
  children,
  manager = curriculumManager,
  levelId,
  initialLevelId = DEFAULT_SCHOOL_LEVEL_ID,
  applicationConfig = DEFAULT_APPLICATION_CONFIG,
  languageConfig = DEFAULT_ACTIVE_LANGUAGE,
}) => {
  const effectiveLevelId = levelId ?? initialLevelId;
  const value = useMemo(
    () => buildContextValue(manager, effectiveLevelId, applicationConfig, languageConfig),
    [manager, effectiveLevelId, applicationConfig, languageConfig]
  );

  return <CurriculumContext.Provider value={value}>{children}</CurriculumContext.Provider>;
};

export function useCurriculum(): CurriculumContextValue {
  return useContext(CurriculumContext);
}

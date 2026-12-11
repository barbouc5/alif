import React, { createContext, useContext, useMemo } from 'react';
import {
  DEFAULT_ACTIVE_LANGUAGE,
  DEFAULT_APPLICATION_CONFIG,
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

export { DEFAULT_ACTIVE_LANGUAGE, DEFAULT_APPLICATION_CONFIG };

export type SupportedLinguisticAdapterResolution = Extract<
  LinguisticAdapterResolution,
  { readonly supported: true }
>;

const DEFAULT_LANGUAGE_RESOLUTION: SupportedLinguisticAdapterResolution = (() => {
  const resolved = resolveLinguisticAdapter(DEFAULT_ACTIVE_LANGUAGE);
  if (!resolved.supported) {
    throw new Error(resolved.diagnostic);
  }
  return resolved;
})();

export interface CurriculumContextValue {
  readonly activeLevelId: SchoolLevelId;
  readonly activeCurriculum: ValidatedCurriculum;
  readonly metadata: CurriculumMetadata;
  readonly availableCurricula: readonly CurriculumRegistryEntry[];
  readonly resolution: CurriculumResolutionResult;
  readonly applicationConfig: ValidatedApplicationConfig;
  readonly activeLanguage: ValidatedLanguageConfig;
  readonly linguisticAdapter: LinguisticAdapter;
  readonly languageResolution: SupportedLinguisticAdapterResolution;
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
  activeLanguage: ValidatedLanguageConfig,
  languageResolution: SupportedLinguisticAdapterResolution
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
  DEFAULT_ACTIVE_LANGUAGE,
  DEFAULT_LANGUAGE_RESOLUTION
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
 *
 * Central compatibility guard: pedagogical children are ONLY rendered when the active
 * `LanguageConfig` resolves to a compatible `LinguisticAdapter`. Incompatible languages
 * emit the explicit `[AlifLanguage]` diagnostic and display a safe error state without
 * ever falling back silently to Arabic.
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

  const languageResolution = useMemo<LinguisticAdapterResolution>(
    () =>
      languageConfig === DEFAULT_ACTIVE_LANGUAGE
        ? DEFAULT_LANGUAGE_RESOLUTION
        : resolveLinguisticAdapter(languageConfig),
    [languageConfig]
  );

  const value = useMemo<CurriculumContextValue | null>(
    () =>
      languageResolution.supported
        ? buildContextValue(
            manager,
            effectiveLevelId,
            applicationConfig,
            languageConfig,
            languageResolution
          )
        : null,
    [manager, effectiveLevelId, applicationConfig, languageConfig, languageResolution]
  );

  if (!languageResolution.supported || value === null) {
    const languageLabel = languageResolution.languageId || 'inconnue';
    return (
      <div
        role="alert"
        data-testid="unsupported-language-guard"
        className="min-h-screen bg-[#F7F9FC] text-[#0F172A] flex items-center justify-center p-6"
      >
        <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-3xl shadow-sm p-6 text-center space-y-3">
          <h1 className="font-display text-xl font-bold text-[#0F172A]">
            Langue non prise en charge
          </h1>
          <p className="text-sm text-[#475569] leading-relaxed">
            La configuration linguistique « {languageLabel} » (script :{' '}
            {languageConfig.script || 'inconnu'}) n’est pas compatible avec cette version de{' '}
            {applicationConfig.name}.
          </p>
          <p className="text-xs text-[#64748B]">
            Les activités pédagogiques sont désactivées pour éviter tout affichage incohérent.
            Votre progression et vos données enregistrées restent intactes.
          </p>
        </div>
      </div>
    );
  }

  return <CurriculumContext.Provider value={value}>{children}</CurriculumContext.Provider>;
};

export function useCurriculum(): CurriculumContextValue {
  return useContext(CurriculumContext);
}

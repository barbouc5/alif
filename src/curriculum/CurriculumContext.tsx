import { useUiLocale } from './UiLocaleContext';
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { type AudioManifest } from '../utils/audioInventory';
import {
  getEnrichmentContextEpoch,
  notifyCurriculumContextChanged,
  refreshCurriculumResources,
  setActiveCurriculumExtraStaticWords,
} from '../utils/dynamicEnrichmentService';
import { getAudioMode, subscribeAudioConfig } from '../utils/audioModeConfig';
import { isDynamicCacheLimitReached, subscribeDynamicCache } from '../utils/dynamicCacheService';
import { clearSessionSeenWords } from '../utils/pedagogicalContentService';
import {
  getMergedAudioManifest,
  loadAudioManifestsWithExtras,
  stopSpeech,
} from '../utils/soundEngine';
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
  type CurriculumResourceBundle,
  resolveCurriculumResources,
} from './curriculumResourceLoader';
import {
  type LinguisticAdapter,
  type LinguisticAdapterResolution,
  resolveLinguisticAdapter,
} from './languages/linguisticAdapter';
import { type ToolId } from './toolRegistry';
import { resolveCurriculumRefreshCandidates } from './curriculumRefresh';
import {
  ActivityConfig,
  ActivityDifficultyConfig,
  ActivityInstanceId,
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
  /** Resolved static pedagogical resource bundle driven strictly by `activeCurriculum.resourceRefs`. */
  readonly activeResources: CurriculumResourceBundle;
  /** Merged static AudioManifest (base + any declared extra audio manifests for the active curriculum). */
  readonly mergedManifest: AudioManifest | null;
  /** True once base + declared curriculum audio manifests have finished loading. */
  readonly resourcesReady: boolean;
  /** Monotonic epoch incremented on school-level switches to discard stale async results. */
  readonly contextEpoch: number;
  readonly getActivityConfig: (activityId: ActivityInstanceId) => ActivityConfig | null;
  readonly getActivitiesByTool: (toolId: ToolId) => readonly ActivityConfig[];
  readonly getActivityToolBinding: (
    activityId: ActivityInstanceId
  ) => { readonly toolId: ToolId; readonly mode: string } | null;
  readonly getEnabledActivities: () => readonly ActivityConfig[];
  readonly getActivityDifficulty: (
    activityId: ActivityInstanceId,
    difficultyId?: string
  ) => ActivityDifficultyConfig | null;
}

function buildContextValue(
  manager: CurriculumManager,
  levelId: string,
  applicationConfig: ValidatedApplicationConfig,
  activeLanguage: ValidatedLanguageConfig,
  languageResolution: SupportedLinguisticAdapterResolution,
  mergedManifest: AudioManifest | null,
  resourcesReady: boolean,
  contextEpoch: number
): CurriculumContextValue {
  const resolution = manager.resolveCurriculum(levelId);
  const activeCurriculum = resolution.curriculum;
  const activeLevelId = resolution.resolvedLevelId;
  const activeResources = resolveCurriculumResources(activeCurriculum, mergedManifest);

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
    activeResources,
    mergedManifest,
    resourcesReady,
    contextEpoch,
    getActivityConfig: (activityId) => manager.getActivityConfig(activityId, activeLevelId),
    getActivitiesByTool: (toolId) => manager.getActivitiesByTool(toolId, activeLevelId),
    getActivityToolBinding: (activityId) => manager.getActivityToolBinding(activityId, activeLevelId),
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
  DEFAULT_LANGUAGE_RESOLUTION,
  null,
  false,
  0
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
 * linguistic adapter, and JSON-driven static resource bundle locally (zero duplicated state).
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
  const { t: uiTranslate } = useUiLocale();
  const effectiveLevelId = levelId ?? initialLevelId;
  const [audioResources, setAudioResources] = useState<{
    readonly refsKey: string;
    readonly manifest: AudioManifest | null;
  } | null>(null);
  const [contextEpoch, setContextEpoch] = useState<number>(() => getEnrichmentContextEpoch());
  const prevLevelIdRef = useRef<string | null>(null);

  const languageResolution = useMemo<LinguisticAdapterResolution>(
    () =>
      languageConfig === DEFAULT_ACTIVE_LANGUAGE
        ? DEFAULT_LANGUAGE_RESOLUTION
        : resolveLinguisticAdapter(languageConfig),
    [languageConfig]
  );

  const resolution = useMemo(
    () => manager.resolveCurriculum(effectiveLevelId),
    [manager, effectiveLevelId]
  );

  const activeCurriculum = resolution.curriculum;
  const resolvedLevelId = resolution.resolvedLevelId;
  const extraAudioManifestRefsKey = (
    activeCurriculum.resourceRefs?.audioManifestPackRefs ?? []
  ).join('|');
  const resourcesReady = audioResources?.refsKey === extraAudioManifestRefsKey;
  const mergedManifest = resourcesReady ? audioResources.manifest : null;

  // Load base + curriculum-declared extra static audio manifests whenever the active curriculum changes
  useEffect(() => {
    if (typeof window === 'undefined' || typeof fetch !== 'function') return;
    let cancelled = false;
    const extraRefs = activeCurriculum.resourceRefs?.audioManifestPackRefs ?? [];

    void loadAudioManifestsWithExtras(extraRefs)
      .then((manifest) => {
        if (cancelled) return;
        setAudioResources({ refsKey: extraAudioManifestRefsKey, manifest });
      })
      .catch(() => {
        if (cancelled) return;
        setAudioResources({ refsKey: extraAudioManifestRefsKey, manifest: null });
      });

    return () => {
      cancelled = true;
    };
  }, [activeCurriculum, extraAudioManifestRefsKey]);

  const value = useMemo<CurriculumContextValue | null>(
    () =>
      languageResolution.supported
        ? buildContextValue(
            manager,
            effectiveLevelId,
            applicationConfig,
            languageConfig,
            languageResolution,
            mergedManifest,
            resourcesReady,
            contextEpoch
          )
        : null,
    [
      manager,
      effectiveLevelId,
      applicationConfig,
      languageConfig,
      languageResolution,
      mergedManifest,
      resourcesReady,
      contextEpoch,
    ]
  );

  // Keep enrichment exclusion list synced with active curriculum pack words & cleanly
  // stop audio + invalidate stale async enrichment + reset seen cycles on school-level change
  // (NEVER clearing the persistent dynamic cache or user progress).
  useEffect(() => {
    if (!value) return;
    const contextKey = `${value.activeLanguage.id}:${resolvedLevelId}`;
    const prev = prevLevelIdRef.current;
    prevLevelIdRef.current = contextKey;

    if (prev === null) {
      notifyCurriculumContextChanged(contextKey, value.activeResources.completePackWords);
      return;
    }

    if (prev !== contextKey) {
      stopSpeech();
      clearSessionSeenWords();
      notifyCurriculumContextChanged(contextKey, value.activeResources.completePackWords);
      setContextEpoch(getEnrichmentContextEpoch());
    } else {
      setActiveCurriculumExtraStaticWords(value.activeResources.completePackWords);
    }
  }, [value, resolvedLevelId]);

  const activeResources = value?.activeResources;
  useEffect(() => {
    const limit = activeCurriculum.enrichmentPolicy?.sessionRefreshLetters ?? 0;
    if (!limit || !resourcesReady || !activeResources || typeof window === 'undefined') return;
    const candidates = resolveCurriculumRefreshCandidates(activeCurriculum, activeResources);
    if (!candidates.length) return;
    const controller = new AbortController();
    const selected = new Set<string>();
    let running = false;
    const refresh = () => {
      if (running || selected.size >= limit || document.visibilityState === 'hidden') return;
      running = true;
      void refreshCurriculumResources(candidates, mergedManifest, limit - selected.size, selected, controller.signal)
        .catch(() => { /* The static curriculum remains usable if inventory is unavailable. */ })
        .finally(() => { running = false; });
    };
    let previousMode = getAudioMode();
    const unsubscribeMode = subscribeAudioConfig(() => {
      const mode = getAudioMode();
      if (mode !== previousMode && mode === 'gemini-live') refresh();
      previousMode = mode;
    });
    let wasSaturated = isDynamicCacheLimitReached();
    const unsubscribeCache = subscribeDynamicCache(() => {
      const saturated = isDynamicCacheLimitReached();
      if (wasSaturated && !saturated) refresh();
      wasSaturated = saturated;
    });
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('online', refresh);
    refresh();
    return () => {
      controller.abort();
      unsubscribeMode();
      unsubscribeCache();
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('online', refresh);
    };
  }, [activeCurriculum, activeResources, mergedManifest, resourcesReady]);

  if (!languageResolution.supported || value === null) {
    const languageLabel = languageResolution.languageId || 'inconnue';
    return (
      <div
        role="alert"
        data-testid="unsupported-language-guard"
        className="min-h-screen bg-[#F7F9FC] text-[#0F172A] flex items-center justify-center p-6"
      >
        <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-3xl shadow-sm p-6 text-center space-y-3">
          <h1 className="font-display text-xl font-bold text-[#0F172A]">{uiTranslate("screens.curriculumContext.text001")}</h1>
          <p className="text-sm text-[#475569] leading-relaxed">{uiTranslate("screens.curriculumContext.text002", { p0: languageLabel })}{' '}
            {languageConfig.script || uiTranslate("screens.curriculumContext.text005")}{uiTranslate("screens.curriculumContext.text003")}{' '}
            {applicationConfig.name}.
          </p>
          <p className="text-xs text-[#64748B]">{uiTranslate("screens.curriculumContext.text004")}</p>
        </div>
      </div>
    );
  }

  return <CurriculumContext.Provider value={value}>{children}</CurriculumContext.Provider>;
};

export function useCurriculum(): CurriculumContextValue {
  return useContext(CurriculumContext);
}

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ARABIC_LETTERS, TREASURE_STICKERS } from '../data/arabicCurriculum';
import { CurriculumManager, curriculumManager } from '../curriculum/curriculumRegistry';
import {
  computeCompetencyProgressReport,
  createPedagogicalSessionId,
  createEmptyLevelPedagogicalProgress,
  type CompetencyProgressReport,
  type LevelPedagogicalProgress,
  type PedagogicalEvent,
} from '../curriculum/progressionService';
import { SchoolLevelId, ValidatedCurriculum } from '../curriculum/types';
import { playSoundEffect, stopSpeech } from '../utils/soundEngine';
import { resetEnrichmentQueue } from '../utils/dynamicEnrichmentService';
import { clearSessionSeenWords } from '../utils/pedagogicalContentService';
import {
  LevelProgress,
  NumbersDifficultyId,
  PlayerProgress,
  ProgressLoadStatus,
  StorageAdapter,
  StoredProgressV2,
  type AnnualWritingVersions,
  type PedagogicalEventOptions,
  applyAwardStars,
  applyCompletePathStep,
  applyIncrementGamesPlayed,
  applyMarkLetterMastered,
  applyRecordPedagogicalEvent,
  applySaveAnnualWriting,
  applySaveAnnualLearning,
  applyResetPathProgress,
  applySetActiveCompanion,
  applySetNumbersLevel,
  applySetSchoolLevel,
  applyToggleSound,
  applySupervisorPreference,
  applyUnlockSticker,
  createResetStoredProgressV2,
  getBrowserStorageAdapter,
  getLevelProgress,
  isValidNumbersDifficultyId,
  projectPlayerProgress,
  resolveActiveSchoolLevel,
  PROGRESS_STORAGE_KEY_V2,
} from './progressStorage';
import { createProgressSession, PROGRESS_LOCK } from './progressSession';
import { checkpointSchoolLevel, usesNativeSchoolLevelCheckpoint } from './schoolLevelCheckpoint';
import { readSupervisorPreferences, type SupervisorPreference, type SupervisorPreferences } from './supervisorPreferences';
import { resolveUiLocale } from '../curriculum/localization';
import { markPreferencesRestored, markSchoolLevelRestored } from '../utils/startupBoot';

export type {
  LevelProgress,
  NumbersDifficultyId,
  PlayerProgress,
  ProgressLoadStatus,
  StorageAdapter,
  StoredProgressV2,
};

interface RewardToast {
  id: number;
  message: string;
  starsDelta?: number;
  spokenKey?: 'enc_bravo_2';
}

export interface ActiveLearningPathContext {
  readonly pathId: string;
  readonly stepId: string;
  readonly activityId: string;
  readonly difficultyId?: string;
  readonly requiredStepIds: readonly string[];
}

export interface ProgressContextValue {
  progress: PlayerProgress;
  schoolLevelId: SchoolLevelId;
  storedSchoolLevelId: SchoolLevelId;
  levelProgress: LevelProgress;
  pedagogicalProgress: LevelPedagogicalProgress;
  byLevel: Readonly<Partial<Record<SchoolLevelId, LevelProgress>>>;
  storageStatus: ProgressLoadStatus;
  unsavedProgress: boolean;
  retryProgressSave: () => Promise<boolean>;
  resetId?: string;
  usedLevelFallback: boolean;
  rewardToast: RewardToast | null;
  activePathContext: ActiveLearningPathContext | null;
  setActivePathContext: (ctx: ActiveLearningPathContext | null) => void;
  awardStars: (amount: number, reason?: string) => void;
  markLetterMastered: (letterId: string, targetLevelId?: SchoolLevelId) => void;
  unlockSticker: (stickerId: string) => boolean;
  setActiveCompanion: (stickerId: string) => void;
  incrementGamesPlayed: () => void;
  toggleSound: () => void;
  supervisorPreferences: SupervisorPreferences;
  setSupervisorPreference: (key: SupervisorPreference, value: boolean) => void;
  uiLocaleId?: string;
  setUiLocale: (id: string) => void;
  setNumbersLevel: (level: NumbersDifficultyId, targetLevelId?: SchoolLevelId) => void;
  setSchoolLevelId: (levelId: SchoolLevelId) => Promise<boolean>;
  saveAnnualLearning: (lessonId: string, stepId: string, finished: boolean) => void;
  saveAnnualWriting: (taskId: string, versions: AnnualWritingVersions) => void;
  recordPedagogicalEvent: (
    event: PedagogicalEvent,
    targetLevelId?: SchoolLevelId,
    options?: PedagogicalEventOptions
  ) => void;
  completePathStep: (
    pathId: string,
    stepId: string,
    activityId: string,
    targetLevelId?: SchoolLevelId,
    pathRequiredStepIds?: readonly string[]
  ) => void;
  resetPathProgress: (pathId: string, targetLevelId?: SchoolLevelId) => void;
  getCompetencyProgress: (
    curriculum: ValidatedCurriculum,
    targetLevelId?: SchoolLevelId
  ) => readonly CompetencyProgressReport[];
  resetProgress: () => void;
  dismissToast: () => void;
}

export interface ProgressProviderProps {
  children: React.ReactNode;
  manager?: CurriculumManager;
  storage?: StorageAdapter | null;
}

const ProgressContext = createContext<ProgressContextValue | null>(null);

export const ProgressProvider: React.FC<ProgressProviderProps> = ({
  children,
  manager = curriculumManager,
  storage,
}) => {
  const session = useMemo(() => createProgressSession(
    () => storage === undefined ? getBrowserStorageAdapter() : storage,
    manager,
    async (write) => {
      if (storage !== undefined && storage !== getBrowserStorageAdapter()) {
        write();
        return;
      }
      if (globalThis.navigator?.locks) {
        await navigator.locks.request(PROGRESS_LOCK, write);
        return;
      }
      // The Fire OS build runs in an isolated native WebView and has no same-origin browser tabs.
      if (import.meta.env?.MODE === 'fireos5' && 'AlifNative' in window) {
        write();
        return;
      }
      throw new Error('Progress storage lock unavailable');
    },
  ), [manager, storage]);
  const { stored: storedProgress, status: storageStatus, unsaved } = useSyncExternalStore(
    session.subscribe, session.getSnapshot, session.getSnapshot,
  );
  const [rewardToast, setRewardToast] = useState<RewardToast | null>(null);
  const [activePathContext, setActivePathContextState] =
    useState<ActiveLearningPathContext | null>(null);

  const switchingLevel = useRef(false);
  const storedRef = useRef<StoredProgressV2>(storedProgress);
  storedRef.current = storedProgress;
  const activePathContextRef = useRef<ActiveLearningPathContext | null>(activePathContext);
  activePathContextRef.current = activePathContext;

  const setActivePathContext = (ctx: ActiveLearningPathContext | null) => {
    activePathContextRef.current = ctx;
    setActivePathContextState(ctx);
  };

  const levelResolution = useMemo(
    () => resolveActiveSchoolLevel(storedProgress.schoolLevelId, manager),
    [storedProgress.schoolLevelId, manager]
  );

  const activeSchoolLevelId = levelResolution.activeSchoolLevelId;
  const activeLevelProgress = useMemo(
    () => getLevelProgress(storedProgress, activeSchoolLevelId),
    [storedProgress, activeSchoolLevelId]
  );
  const pedagogicalProgress = useMemo(
    () => activeLevelProgress.pedagogical ?? createEmptyLevelPedagogicalProgress(),
    [activeLevelProgress]
  );

  const progress = useMemo<PlayerProgress>(
    () => projectPlayerProgress(storedProgress, activeSchoolLevelId),
    [storedProgress, activeSchoolLevelId]
  );
  const supervisorPreferences = useMemo(() => readSupervisorPreferences(storedProgress.supervisor),
    [storedProgress.supervisor]);
  const setUiLocale = useCallback((id: string) => {
    const localeId = resolveUiLocale(id).id;
    session.update({ owner: storedProgress.resetId, update: (current) =>
      current.uiLocaleId === localeId ? current : { ...current, uiLocaleId: localeId } });
  }, [session, storedProgress.resetId]);

  useEffect(() => {
    markPreferencesRestored();
    markSchoolLevelRestored(activeSchoolLevelId);
  }, [activeSchoolLevelId]);

  useEffect(() => {
    void session.flush();
    const sync = (event: StorageEvent) => {
      if (event.key === PROGRESS_STORAGE_KEY_V2 || event.key === null) void session.flush();
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [session]);

  useEffect(() => {
    setActivePathContext(null);
  }, [storedProgress.resetId]);

  useEffect(() => {
    if (!rewardToast) return;
    const timer = window.setTimeout(() => setRewardToast(null), 3600);
    return () => window.clearTimeout(timer);
  }, [rewardToast]);

  const mutateStored = (update: (prev: StoredProgressV2) => StoredProgressV2) => {
    session.update({ owner: storedProgress.resetId, update });
  };

  const awardStars = (amount: number, reason?: string) => {
    if (!Number.isFinite(amount) || amount <= 0) return;
    mutateStored((prev) => applyAwardStars(prev, amount));
    setRewardToast({
      id: Date.now(),
      message: reason || 'Bravo ! Tu as gagné de nouvelles étoiles !',
      starsDelta: Math.floor(amount),
    });
  };

  const markLetterMastered = (letterId: string, targetLevelId?: SchoolLevelId) => {
    const valid = ARABIC_LETTERS.some((l) => l.id === letterId);
    if (!valid) return;
    const effectiveLevel = targetLevelId ?? activeSchoolLevelId;
    const currentLevel = getLevelProgress(storedRef.current, effectiveLevel);
    if (currentLevel.masteredLetterIds.includes(letterId)) return;

    playSoundEffect('success', storedRef.current.soundEnabled);
    setRewardToast({
      id: Date.now(),
      message: 'Nouvelle lettre maîtrisée !',
      starsDelta: 2,
    });

    mutateStored((prev) => applyMarkLetterMastered(prev, letterId, effectiveLevel).next);
  };

  const unlockSticker = (stickerId: string): boolean => {
    const sticker = TREASURE_STICKERS.find((s) => s.id === stickerId);
    if (!sticker) return false;
    const preview = applyUnlockSticker(storedRef.current, stickerId, sticker.costStars);
    if (!preview.unlocked) return false;
    if (preview.alreadyOwned) return true;

    playSoundEffect('unlock', storedRef.current.soundEnabled);
    mutateStored((prev) => applyUnlockSticker(prev, stickerId, sticker.costStars).next);
    setRewardToast({
      id: Date.now(),
      message: `Trésor débloqué : ${sticker.title} !`,
      spokenKey: 'enc_bravo_2',
    });
    return true;
  };

  const setActiveCompanion = (stickerId: string) => {
    if (!storedRef.current.unlockedStickerIds.includes(stickerId)) return;
    playSoundEffect('pop', storedRef.current.soundEnabled);
    mutateStored((prev) => applySetActiveCompanion(prev, stickerId).next);
  };

  const incrementGamesPlayed = () => {
    mutateStored((prev) => applyIncrementGamesPlayed(prev));
  };

  const toggleSound = () => {
    mutateStored((prev) => applyToggleSound(prev));
  };

  const setNumbersLevel = (level: NumbersDifficultyId, targetLevelId?: SchoolLevelId) => {
    if (!isValidNumbersDifficultyId(level)) return;
    const effectiveLevel = targetLevelId ?? activeSchoolLevelId;
    mutateStored((prev) => applySetNumbersLevel(prev, level, effectiveLevel));
  };

  const setSchoolLevelId = async (nextLevelId: SchoolLevelId): Promise<boolean> => {
    // No-op when requesting the already-active level (avoids redundant transition & preserves fallback preference)
    if (nextLevelId === activeSchoolLevelId) {
      return false;
    }
    const preview = applySetSchoolLevel(storedRef.current, nextLevelId, manager);
    if (!preview.accepted || switchingLevel.current) return false;
    if (storage === undefined && usesNativeSchoolLevelCheckpoint()) {
      const resetId = storedRef.current.resetId;
      switchingLevel.current = true;
      try {
        await checkpointSchoolLevel(nextLevelId, resetId);
      } catch (error) {
        // Keep the existing progress path available if the WebView denies IndexedDB.
        console.warn('[AlifProgress] School preference checkpoint unavailable', error);
      } finally {
        switchingLevel.current = false;
      }
      if (storedRef.current.resetId !== resetId) return false;
    }

    // Cleanly stop audio, cancel stale background enrichment tasks (preserving IndexedDB cache),
    // and clear incompatible anti-repetition word cycles before activating the new level.
    stopSpeech();
    resetEnrichmentQueue('school-level-switch');
    clearSessionSeenWords();
    setRewardToast(null);
    setActivePathContext(null);

    mutateStored((prev) => applySetSchoolLevel(prev, nextLevelId, manager).next);
    return true;
  };

  const recordPedagogicalEvent = (
    event: PedagogicalEvent,
    targetLevelId?: SchoolLevelId,
    options?: PedagogicalEventOptions
  ) => {
    const effectiveLevel = targetLevelId ?? event.schoolLevelId ?? activeSchoolLevelId;
    const currentPathCtx = activePathContextRef.current;
    const reward = options?.reward;
    if (reward?.stars && !getLevelProgress(storedRef.current, effectiveLevel)
      .pedagogical?.recentDedupeKeys.includes(event.dedupeKey ?? '')) {
      setRewardToast({
        id: Date.now(),
        message: reward.reason ?? 'Bravo ! Tu as gagné de nouvelles étoiles !',
        starsDelta: Math.floor(reward.stars),
      });
    }
    const shouldAutoCompleteStep =
      currentPathCtx !== null &&
      currentPathCtx.activityId === event.activityId &&
      (!currentPathCtx.difficultyId || currentPathCtx.difficultyId === event.difficultyId) &&
      (event.type === 'session_completed' ||
        (event.type === 'exercise_completed' &&
          (event.toolId === 'creative-canvas' || event.toolId === 'lexical-explorer')));

    mutateStored((prev) => {
      let next = applyRecordPedagogicalEvent(
        prev,
        { ...event, schoolLevelId: effectiveLevel },
        effectiveLevel,
        options
      );
      if (next !== prev && shouldAutoCompleteStep && currentPathCtx) {
        next = applyCompletePathStep(
          next,
          currentPathCtx.pathId,
          currentPathCtx.stepId,
          currentPathCtx.activityId,
          effectiveLevel,
          currentPathCtx.requiredStepIds
        );
      }
      return next;
    });
  };

  const completePathStep = (
    pathId: string,
    stepId: string,
    activityId: string,
    targetLevelId?: SchoolLevelId,
    pathRequiredStepIds?: readonly string[]
  ) => {
    const effectiveLevel = targetLevelId ?? activeSchoolLevelId;
    mutateStored((prev) =>
      applyCompletePathStep(prev, pathId, stepId, activityId, effectiveLevel, pathRequiredStepIds)
    );
  };

  const resetPathProgress = (pathId: string, targetLevelId?: SchoolLevelId) => {
    const effectiveLevel = targetLevelId ?? activeSchoolLevelId;
    mutateStored((prev) => applyResetPathProgress(prev, pathId, effectiveLevel));
  };

  const getCompetencyProgress = (
    curriculum: ValidatedCurriculum,
    targetLevelId?: SchoolLevelId
  ): readonly CompetencyProgressReport[] => {
    const lvl = targetLevelId ?? curriculum.metadata.id ?? activeSchoolLevelId;
    const lvlProgress = getLevelProgress(storedRef.current, lvl);
    return computeCompetencyProgressReport(curriculum, lvlProgress.pedagogical);
  };

  const resetProgress = () => {
    const cleanV2 = { ...createResetStoredProgressV2(), resetId: createPedagogicalSessionId() };
    session.update({ reset: true, update: (current) => ({
      ...cleanV2, supervisor: current.supervisor, uiLocaleId: current.uiLocaleId,
    }) });
    setRewardToast(null);
  };

  const dismissToast = () => setRewardToast(null);

  return (
    <ProgressContext.Provider
      value={{
        progress,
        schoolLevelId: activeSchoolLevelId,
        storedSchoolLevelId: storedProgress.schoolLevelId,
        levelProgress: activeLevelProgress,
        pedagogicalProgress,
        byLevel: storedProgress.byLevel,
        storageStatus,
        unsavedProgress: unsaved,
        retryProgressSave: session.flush,
        resetId: storedProgress.resetId,
        usedLevelFallback: levelResolution.usedFallback,
        rewardToast,
        activePathContext,
        setActivePathContext,
        awardStars,
        markLetterMastered,
        unlockSticker,
        setActiveCompanion,
        incrementGamesPlayed,
        toggleSound,
        supervisorPreferences,
        setSupervisorPreference: (key, value) => mutateStored((current) => applySupervisorPreference(current, key, value)),
        uiLocaleId: storedProgress.uiLocaleId,
        setUiLocale,
        setNumbersLevel,
        setSchoolLevelId,
        saveAnnualLearning: (lessonId, stepId, finished) =>
          mutateStored((current) => applySaveAnnualLearning(current, activeSchoolLevelId, lessonId, stepId, finished)),
        saveAnnualWriting: (taskId, versions) =>
          mutateStored((current) => applySaveAnnualWriting(current, activeSchoolLevelId, taskId, versions)),
        recordPedagogicalEvent,
        completePathStep,
        resetPathProgress,
        getCompetencyProgress,
        resetProgress,
        dismissToast,
      }}
    >
      {children}
    </ProgressContext.Provider>
  );
};

export function useProgress(): ProgressContextValue {
  const ctx = useContext(ProgressContext);
  if (!ctx) throw new Error('useProgress must be used inside ProgressProvider');
  return ctx;
}

import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ARABIC_LETTERS, TREASURE_STICKERS } from '../data/arabicCurriculum';
import { CurriculumManager, curriculumManager } from '../curriculum/curriculumRegistry';
import { SchoolLevelId } from '../curriculum/types';
import { playSoundEffect, stopSpeech } from '../utils/soundEngine';
import { resetEnrichmentQueue } from '../utils/dynamicEnrichmentService';
import { clearSessionSeenWords } from '../utils/pedagogicalContentService';
import {
  LevelProgress,
  NumbersDifficultyId,
  PlayerProgress,
  ProgressLoadResult,
  ProgressLoadStatus,
  StorageAdapter,
  StoredProgressV2,
  applyAwardStars,
  applyIncrementGamesPlayed,
  applyMarkLetterMastered,
  applySetActiveCompanion,
  applySetNumbersLevel,
  applySetSchoolLevel,
  applyToggleSound,
  applyUnlockSticker,
  createResetStoredProgressV2,
  getBrowserStorageAdapter,
  getLevelProgress,
  isValidNumbersDifficultyId,
  loadOrMigrateProgress,
  projectPlayerProgress,
  resolveActiveSchoolLevel,
  saveStoredProgressV2,
} from './progressStorage';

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
}

export interface ProgressContextValue {
  progress: PlayerProgress;
  schoolLevelId: SchoolLevelId;
  storedSchoolLevelId: SchoolLevelId;
  levelProgress: LevelProgress;
  byLevel: Readonly<Partial<Record<SchoolLevelId, LevelProgress>>>;
  storageStatus: ProgressLoadStatus;
  usedLevelFallback: boolean;
  rewardToast: RewardToast | null;
  awardStars: (amount: number, reason?: string) => void;
  markLetterMastered: (letterId: string, targetLevelId?: SchoolLevelId) => void;
  unlockSticker: (stickerId: string) => boolean;
  setActiveCompanion: (stickerId: string) => void;
  incrementGamesPlayed: () => void;
  toggleSound: () => void;
  setNumbersLevel: (level: NumbersDifficultyId, targetLevelId?: SchoolLevelId) => void;
  setSchoolLevelId: (levelId: SchoolLevelId) => boolean;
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
  const resolvedStorage = useMemo<StorageAdapter | null>(
    () => (storage === undefined ? getBrowserStorageAdapter() : storage),
    [storage]
  );

  const initialLoadRef = useRef<ProgressLoadResult | null>(null);
  if (initialLoadRef.current === null) {
    initialLoadRef.current = loadOrMigrateProgress(resolvedStorage, manager);
  }
  const initialLoad = initialLoadRef.current;

  const [storedProgress, setStoredProgress] = useState<StoredProgressV2>(initialLoad.stored);
  const [storageStatus, setStorageStatus] = useState<ProgressLoadStatus>(initialLoad.status);
  const [rewardToast, setRewardToast] = useState<RewardToast | null>(null);

  // Prevents overwriting corrupt or unsupported stored payloads automatically on mount.
  const canPersistRef = useRef<boolean>(!initialLoad.preserveStorageOnMount);
  // Avoids redundant immediate writes when v2 was just loaded or verified during migration.
  const shouldWriteOnNextEffectRef = useRef<boolean>(initialLoad.status === 'fresh-install');
  const storedRef = useRef<StoredProgressV2>(storedProgress);
  storedRef.current = storedProgress;

  const levelResolution = useMemo(
    () => resolveActiveSchoolLevel(storedProgress.schoolLevelId, manager),
    [storedProgress.schoolLevelId, manager]
  );

  const activeSchoolLevelId = levelResolution.activeSchoolLevelId;
  const activeLevelProgress = useMemo(
    () => getLevelProgress(storedProgress, activeSchoolLevelId),
    [storedProgress, activeSchoolLevelId]
  );

  const progress = useMemo<PlayerProgress>(
    () => projectPlayerProgress(storedProgress, activeSchoolLevelId),
    [storedProgress, activeSchoolLevelId]
  );

  useEffect(() => {
    if (!canPersistRef.current || !shouldWriteOnNextEffectRef.current) {
      return;
    }
    shouldWriteOnNextEffectRef.current = false;
    saveStoredProgressV2(storedProgress, resolvedStorage);
  }, [storedProgress, resolvedStorage]);

  useEffect(() => {
    if (!rewardToast) return;
    const timer = window.setTimeout(() => setRewardToast(null), 3600);
    return () => window.clearTimeout(timer);
  }, [rewardToast]);

  const mutateStored = (updater: (prev: StoredProgressV2) => StoredProgressV2) => {
    setStoredProgress((prev) => {
      const next = updater(prev);
      if (next !== prev) {
        shouldWriteOnNextEffectRef.current = true;
      }
      return next;
    });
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

  const setSchoolLevelId = (nextLevelId: SchoolLevelId): boolean => {
    // No-op when requesting the already-active level (avoids redundant transition & preserves fallback preference)
    if (nextLevelId === activeSchoolLevelId) {
      return false;
    }
    const preview = applySetSchoolLevel(storedRef.current, nextLevelId, manager);
    if (!preview.accepted) return false;

    // Cleanly stop audio, cancel stale background enrichment tasks (preserving IndexedDB cache),
    // and clear incompatible anti-repetition word cycles before activating the new level.
    stopSpeech();
    resetEnrichmentQueue('school-level-switch');
    clearSessionSeenWords();
    setRewardToast(null);

    mutateStored((prev) => applySetSchoolLevel(prev, nextLevelId, manager).next);
    return true;
  };

  const resetProgress = () => {
    const cleanV2 = createResetStoredProgressV2();
    // Explicit user reset writes a clean valid v2 record so reloads NEVER re-import v1 backup.
    canPersistRef.current = true;
    shouldWriteOnNextEffectRef.current = false;
    saveStoredProgressV2(cleanV2, resolvedStorage);
    setStoredProgress(cleanV2);
    setStorageStatus('loaded-v2');
    setRewardToast({
      id: Date.now(),
      message: 'Progression remise à zéro pour une nouvelle aventure.',
    });
  };

  const dismissToast = () => setRewardToast(null);

  return (
    <ProgressContext.Provider
      value={{
        progress,
        schoolLevelId: activeSchoolLevelId,
        storedSchoolLevelId: storedProgress.schoolLevelId,
        levelProgress: activeLevelProgress,
        byLevel: storedProgress.byLevel,
        storageStatus,
        usedLevelFallback: levelResolution.usedFallback,
        rewardToast,
        awardStars,
        markLetterMastered,
        unlockSticker,
        setActiveCompanion,
        incrementGamesPlayed,
        toggleSound,
        setNumbersLevel,
        setSchoolLevelId,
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

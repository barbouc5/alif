import React, { createContext, useContext, useEffect, useState } from 'react';
import { ARABIC_LETTERS, TREASURE_STICKERS } from '../data/arabicCurriculum';
import {
  DEFAULT_NUMBER_LEVEL,
  NumberLevelId,
  isValidNumberLevelId,
} from '../data/arabicNumbersCurriculum';
import { playSoundEffect } from '../utils/soundEngine';

export interface PlayerProgress {
  stars: number;
  totalEarnedStars: number;
  streak: number;
  masteredLetterIds: string[];
  unlockedStickerIds: string[];
  activeCompanionId: string;
  gamesPlayed: number;
  soundEnabled: boolean;
  numbersLevel: NumberLevelId;
}

const DEFAULT_PROGRESS: PlayerProgress = {
  stars: 6,
  totalEarnedStars: 6,
  streak: 1,
  masteredLetterIds: ['alif'],
  unlockedStickerIds: ['stk_fennec'],
  activeCompanionId: 'stk_fennec',
  gamesPlayed: 0,
  soundEnabled: true,
  numbersLevel: DEFAULT_NUMBER_LEVEL,
};

const STORAGE_KEY = 'alif_compagnie_progress_v1';

interface RewardToast {
  id: number;
  message: string;
  starsDelta?: number;
}

interface ProgressContextValue {
  progress: PlayerProgress;
  rewardToast: RewardToast | null;
  awardStars: (amount: number, reason?: string) => void;
  markLetterMastered: (letterId: string) => void;
  unlockSticker: (stickerId: string) => boolean;
  setActiveCompanion: (stickerId: string) => void;
  incrementGamesPlayed: () => void;
  toggleSound: () => void;
  setNumbersLevel: (level: NumberLevelId) => void;
  resetProgress: () => void;
  dismissToast: () => void;
}

const ProgressContext = createContext<ProgressContextValue | null>(null);

export const ProgressProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [progress, setProgress] = useState<PlayerProgress>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<PlayerProgress>;
        return {
          ...DEFAULT_PROGRESS,
          ...parsed,
          numbersLevel: isValidNumberLevelId(parsed.numbersLevel)
            ? parsed.numbersLevel
            : DEFAULT_NUMBER_LEVEL,
        };
      }
    } catch {
      // Ignore storage errors
    }
    return DEFAULT_PROGRESS;
  });

  const [rewardToast, setRewardToast] = useState<RewardToast | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // Ignore storage errors
    }
  }, [progress]);

  useEffect(() => {
    if (!rewardToast) return;
    const timer = window.setTimeout(() => setRewardToast(null), 3600);
    return () => window.clearTimeout(timer);
  }, [rewardToast]);

  const awardStars = (amount: number, reason?: string) => {
    if (amount <= 0) return;
    setProgress((prev) => ({
      ...prev,
      stars: prev.stars + amount,
      totalEarnedStars: prev.totalEarnedStars + amount,
    }));
    setRewardToast({
      id: Date.now(),
      message: reason || 'Bravo ! Tu as gagné de nouvelles étoiles !',
      starsDelta: amount,
    });
  };

  const markLetterMastered = (letterId: string) => {
    const valid = ARABIC_LETTERS.some((l) => l.id === letterId);
    if (!valid) return;
    setProgress((prev) => {
      if (prev.masteredLetterIds.includes(letterId)) return prev;
      playSoundEffect('success', prev.soundEnabled);
      setRewardToast({
        id: Date.now(),
        message: 'Nouvelle lettre maîtrisée !',
        starsDelta: 2,
      });
      return {
        ...prev,
        stars: prev.stars + 2,
        totalEarnedStars: prev.totalEarnedStars + 2,
        masteredLetterIds: [...prev.masteredLetterIds, letterId],
      };
    });
  };

  const unlockSticker = (stickerId: string): boolean => {
    const sticker = TREASURE_STICKERS.find((s) => s.id === stickerId);
    if (!sticker) return false;
    if (progress.unlockedStickerIds.includes(stickerId)) return true;
    if (progress.stars < sticker.costStars) return false;

    playSoundEffect('unlock', progress.soundEnabled);
    setProgress((prev) => ({
      ...prev,
      stars: prev.stars - sticker.costStars,
      unlockedStickerIds: [...prev.unlockedStickerIds, stickerId],
      activeCompanionId: stickerId,
    }));
    setRewardToast({
      id: Date.now(),
      message: `Trésor débloqué : ${sticker.title} !`,
    });
    return true;
  };

  const setActiveCompanion = (stickerId: string) => {
    if (!progress.unlockedStickerIds.includes(stickerId)) return;
    playSoundEffect('pop', progress.soundEnabled);
    setProgress((prev) => ({ ...prev, activeCompanionId: stickerId }));
  };

  const incrementGamesPlayed = () => {
    setProgress((prev) => ({
      ...prev,
      gamesPlayed: prev.gamesPlayed + 1,
      streak: prev.streak + (prev.gamesPlayed % 3 === 2 ? 1 : 0),
    }));
  };

  const toggleSound = () => {
    setProgress((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }));
  };

  const setNumbersLevel = (level: NumberLevelId) => {
    if (!isValidNumberLevelId(level)) return;
    setProgress((prev) => (prev.numbersLevel === level ? prev : { ...prev, numbersLevel: level }));
  };

  const resetProgress = () => {
    setProgress(DEFAULT_PROGRESS);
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
        rewardToast,
        awardStars,
        markLetterMastered,
        unlockSticker,
        setActiveCompanion,
        incrementGamesPlayed,
        toggleSound,
        setNumbersLevel,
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

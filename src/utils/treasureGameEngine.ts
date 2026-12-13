import { ARABIC_LETTERS } from '../data/arabicCurriculum';
import { AudioManifest } from './audioInventory';
import {
  AlifWordEntry,
  normalizeArabicKey,
  splitArabicWordForHighlight,
} from './alifWordBank';
import { AudioMode } from './audioModeConfig';
import { hydrateAllDynamicWords } from './dynamicCacheService';
import {
  CurriculumEnrichmentContext,
  requestLetterEnrichment,
} from './dynamicEnrichmentService';
import {
  buildCycleWordKey,
  buildSessionWordDeck,
  getSessionSeenWords,
  isDynamicWordEligibleForCurriculum,
  markSessionWordSeen,
} from './pedagogicalContentService';
import { ResourceOrigin } from './resourceResolverService';

export type TreasureDifficulty = 'easy' | 'medium' | 'hard';

export interface TreasureDifficultyConfig {
  id: TreasureDifficulty;
  label: string;
  count: number;
}

export const TREASURE_DIFFICULTIES: Record<TreasureDifficulty, TreasureDifficultyConfig> = {
  easy: { id: 'easy', label: 'Facile', count: 4 },
  medium: { id: 'medium', label: 'Intermédiaire', count: 6 },
  hard: { id: 'hard', label: 'Difficile', count: 8 },
};

export interface TreasureRewardRange {
  min: number;
  max: number;
}

export const DEFAULT_TREASURE_REWARD_RANGE: TreasureRewardRange = {
  min: 1,
  max: 10,
};

export interface TreasureSlot {
  id: string;
  entry: AlifWordEntry;
  rewardStars: number;
  solved: boolean;
  visualOrigin: ResourceOrigin;
  audioOrigin: ResourceOrigin;
}

export type TreasureDifficultyId = TreasureDifficulty | (string & {});

export interface TreasureRoundState {
  roundId: number;
  difficulty: TreasureDifficultyId;
  slots: TreasureSlot[];
  /** Shuffled slot IDs defining the order of Arabic word labels in Bloc 2 */
  wordOrder: string[];
  score: number;
  solvedCount: number;
  totalCount: number;
  completed: boolean;
}

function resolveTargetCount(difficulty: TreasureDifficultyId, explicitCount?: number): number {
  if (typeof explicitCount === 'number' && Number.isFinite(explicitCount) && explicitCount >= 1) {
    return Math.floor(explicitCount);
  }
  const known = TREASURE_DIFFICULTIES[difficulty as TreasureDifficulty];
  return known ? known.count : TREASURE_DIFFICULTIES.medium.count;
}

export interface TreasureDropEvaluation {
  outcome: 'correct' | 'wrong' | 'ignored';
  awardedStars: number;
  matchedSlot?: TreasureSlot;
  nextState: TreasureRoundState;
}

export function shuffleItems<T>(items: T[], rng: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function randomRewardStars(
  range: TreasureRewardRange = DEFAULT_TREASURE_REWARD_RANGE,
  rng: () => number = Math.random
): number {
  const min = Math.max(1, Math.floor(range.min));
  const max = Math.max(min, Math.floor(range.max));
  return min + Math.floor(rng() * (max - min + 1));
}

function visualIdentityKey(entry: AlifWordEntry): string {
  if (entry.customOutline) {
    return `custom:${normalizeArabicKey(entry.arabicWord)}`;
  }
  return `${entry.visual.type}:${entry.visual.id}`;
}

export interface TreasureDeckCandidate {
  entry: AlifWordEntry;
  visualOrigin: ResourceOrigin;
  audioOrigin: ResourceOrigin;
}

/**
 * Creates an initialized Treasure Chest round:
 * - Shuffles illustration order and word label order independently (never identical when count >= 2)
 * - Assigns fixed random star rewards (1..10) ONCE per treasure
 * - Starts with all rewards hidden, solved=false, score=0
 */
export function createTreasureRound(params: {
  roundId: number;
  difficulty: TreasureDifficultyId;
  candidates: TreasureDeckCandidate[];
  count?: number;
  rewardRange?: TreasureRewardRange;
  rng?: () => number;
}): TreasureRoundState {
  const {
    roundId,
    difficulty,
    candidates,
    count,
    rewardRange = DEFAULT_TREASURE_REWARD_RANGE,
    rng = Math.random,
  } = params;

  const targetCount = resolveTargetCount(difficulty, count);
  const deduplicated: TreasureDeckCandidate[] = [];
  const usedWords = new Set<string>();
  const usedVisuals = new Set<string>();

  for (const c of candidates) {
    if (deduplicated.length >= targetCount) break;
    if (!c.entry?.arabicWord?.trim()) continue;
    const wKey = normalizeArabicKey(c.entry.arabicWord);
    const vKey = visualIdentityKey(c.entry);
    if (!wKey || usedWords.has(wKey) || usedVisuals.has(vKey)) continue;
    usedWords.add(wKey);
    usedVisuals.add(vKey);
    deduplicated.push(c);
  }

  const shuffledSlots = shuffleItems(deduplicated, rng).map<TreasureSlot>((item, idx) => ({
    id: `tr_${roundId}_${idx}_${normalizeArabicKey(item.entry.arabicWord)}`,
    entry: item.entry,
    rewardStars: randomRewardStars(rewardRange, rng),
    solved: false,
    visualOrigin: item.visualOrigin,
    audioOrigin: item.audioOrigin,
  }));

  const slotIds = shuffledSlots.map((s) => s.id);
  let wordOrder = shuffleItems(slotIds, rng);

  // Guarantee the word list order differs from the illustration grid order when >= 2 items
  if (slotIds.length >= 2 && wordOrder.every((id, idx) => id === slotIds[idx])) {
    wordOrder = [...wordOrder.slice(1), wordOrder[0]];
  }

  return {
    roundId,
    difficulty,
    slots: shuffledSlots,
    wordOrder,
    score: 0,
    solvedCount: 0,
    totalCount: shuffledSlots.length,
    completed: false,
  };
}

/**
 * Pure transition for dropping/placing an Arabic word (`draggedSlotId`) onto an illustration (`targetSlotId`).
 * - Guarantees a validated treasure can NEVER award points more than once.
 * - On wrong match: preserves rewardStars and score (zero penalty, zero reward reveal).
 */
export function evaluateTreasureDrop(
  state: TreasureRoundState,
  draggedSlotId: string,
  targetSlotId: string
): TreasureDropEvaluation {
  const draggedSlot = state.slots.find((s) => s.id === draggedSlotId);
  const targetSlot = state.slots.find((s) => s.id === targetSlotId);

  if (!draggedSlot || !targetSlot || draggedSlot.solved || targetSlot.solved) {
    return {
      outcome: 'ignored',
      awardedStars: 0,
      nextState: state,
    };
  }

  if (draggedSlot.id !== targetSlot.id) {
    return {
      outcome: 'wrong',
      awardedStars: 0,
      nextState: state,
    };
  }

  const nextSlots = state.slots.map((slot) =>
    slot.id === targetSlot.id ? { ...slot, solved: true } : slot
  );
  const nextSolvedCount = state.solvedCount + 1;
  const nextScore = state.score + targetSlot.rewardStars;
  const nextCompleted = nextSolvedCount >= state.totalCount;
  const matchedSlot = nextSlots.find((s) => s.id === targetSlot.id)!;

  return {
    outcome: 'correct',
    awardedStars: targetSlot.rewardStars,
    matchedSlot,
    nextState: {
      ...state,
      slots: nextSlots,
      score: nextScore,
      solvedCount: nextSolvedCount,
      completed: nextCompleted,
    },
  };
}

/**
 * Builds a synchronous static offline deck (0 network calls, works with empty dynamic cache).
 */
export function buildStaticTreasureDeck(params: {
  difficulty: TreasureDifficultyId;
  manifest: AudioManifest | null;
  count?: number;
  allowedEntries?: readonly AlifWordEntry[];
  scope?: string;
}): TreasureDeckCandidate[] {
  const { difficulty, manifest, count: explicitCount, allowedEntries, scope = 'treasure-chest' } = params;
  const count = resolveTargetCount(difficulty, explicitCount);

  const words = buildSessionWordDeck({
    scope,
    count,
    manifest,
    mode: 'mp3',
    uniqueVisuals: true,
    staticPoolOverride: allowedEntries,
    consumeDynamicCache: false,
  });

  return words.map((entry) => ({
    entry,
    visualOrigin: 'static',
    audioOrigin: 'static',
  }));
}

const ARABIC_LETTER_BY_ID = new Map(ARABIC_LETTERS.map((l) => [l.id, l]));

/**
 * Builds a validated Treasure Chest deck respecting ALIF-DYNAMIC-03 & curriculum constraints:
 * - In MP3 (offline) mode: 100% static words (from curated `allowedEntries` baseline when provided,
 *   or full static bank), static SVGs, static MP3s (0 network calls, 0 dynamic cache reads).
 * - In Gemini Live (online) mode: reuses strictly complete, pedagogically compatible persistent
 *   cached dynamic words (even when `allowedEntries` defines the static baseline), triggers
 *   non-blocking enrichment for one letter with optional active curriculum context, and fills
 *   remaining slots with non-repeating static baseline words.
 */
export async function buildTreasureDeck(params: {
  difficulty: TreasureDifficultyId;
  manifest: AudioManifest | null;
  mode: AudioMode;
  signal?: AbortSignal;
  count?: number;
  allowedEntries?: readonly AlifWordEntry[];
  scope?: string;
  allowedLetterIds?: readonly string[] | null;
  enableEnrichment?: boolean;
  consumeDynamicCache?: boolean;
  curriculumContext?: CurriculumEnrichmentContext;
}): Promise<TreasureDeckCandidate[]> {
  const {
    difficulty,
    manifest,
    mode,
    signal,
    count: explicitCount,
    allowedEntries,
    scope = 'treasure-chest',
    allowedLetterIds = null,
    enableEnrichment = true,
    consumeDynamicCache = true,
    curriculumContext,
  } = params;
  const count = resolveTargetCount(difficulty, explicitCount);

  // Strict offline MP3 mode: 100% static baseline, zero dynamic cache reads, zero network calls
  if (mode === 'mp3') {
    return buildStaticTreasureDeck({ difficulty, manifest, count, allowedEntries, scope });
  }

  const chosen: TreasureDeckCandidate[] = [];
  const usedWords = new Set<string>();
  const usedVisuals = new Set<string>();
  const allowedLetterSet = allowedLetterIds ? new Set(allowedLetterIds) : null;

  const tryAdd = (candidate: TreasureDeckCandidate): boolean => {
    if (chosen.length >= count) return false;
    const wKey = normalizeArabicKey(candidate.entry.arabicWord);
    const vKey = visualIdentityKey(candidate.entry);
    if (!wKey || usedWords.has(wKey) || usedVisuals.has(vKey)) return false;
    usedWords.add(wKey);
    usedVisuals.add(vKey);
    chosen.push(candidate);
    return true;
  };

  // 1. Mix in ONLY complete, pedagogically compatible cached dynamic words (word + exact visual + exact audio; 0 network wait)
  if (consumeDynamicCache) {
    try {
      const seen = getSessionSeenWords(scope);
      const compatibleComplete = (await hydrateAllDynamicWords(manifest)).filter((item) => {
        if (!item.isComplete) return false;
        if (allowedLetterSet && !allowedLetterSet.has(item.record.letterId)) return false;
        const letterObj = ARABIC_LETTER_BY_ID.get(item.record.letterId);
        if (!letterObj) return false;
        if (
          !isDynamicWordEligibleForCurriculum(item.entry, {
            allowedLetterIds,
            targetLetter: letterObj,
            minLetters: curriculumContext?.minWordLetters,
            maxLetters: curriculumContext?.maxWordLetters,
            requireDiacritics: curriculumContext?.requireDiacritics === true,
            requireCompleteMedia: true,
          })
        ) {
          return false;
        }
        return splitArabicWordForHighlight(item.entry.arabicWord, letterObj.letter).some(
          (part) => part.isTarget
        );
      });

      const unseenDynamic = shuffleItems(
        compatibleComplete.filter((item) => !seen.has(buildCycleWordKey(item.entry.arabicWord)))
      );
      const seenDynamic = shuffleItems(
        compatibleComplete.filter((item) => seen.has(buildCycleWordKey(item.entry.arabicWord)))
      );
      const orderedDynamic = [...unseenDynamic, ...seenDynamic];

      const maxDynamicSlots = Math.min(orderedDynamic.length, Math.max(2, Math.floor(count / 2)));
      for (const item of orderedDynamic) {
        if (chosen.length >= maxDynamicSlots || signal?.aborted) break;
        const added = tryAdd({
          entry: item.entry,
          visualOrigin: item.visualSource === 'static' ? 'static' : 'cache',
          audioOrigin: item.audioSource === 'static' ? 'static' : 'cache',
        });
        if (added) {
          markSessionWordSeen(scope, item.entry.arabicWord);
        }
      }
    } catch {
      // Graceful fallback if IndexedDB is unavailable
    }
  }

  // 2. Trigger fire-and-forget enrichment for ONE allowed letter only (never blocks the game, never all 28 letters)
  if (enableEnrichment && !signal?.aborted) {
    const candidateLetters = allowedLetterSet
      ? ARABIC_LETTERS.filter((l) => allowedLetterSet.has(l.id))
      : ARABIC_LETTERS;
    const pool = candidateLetters.length > 0 ? candidateLetters : ARABIC_LETTERS;
    const singleLetter = pool[Math.floor(Math.random() * pool.length)];
    requestLetterEnrichment(singleLetter, manifest, { curriculumContext });
  }

  // 3. Complete remaining slots with verified non-repeating static baseline entries (guarantees full valid round immediately)
  if (chosen.length < count) {
    const staticFill = buildSessionWordDeck({
      scope,
      count: count + 6,
      manifest,
      mode: 'mp3',
      uniqueVisuals: true,
      staticPoolOverride: allowedEntries,
      consumeDynamicCache: false,
    });
    for (const entry of staticFill) {
      if (chosen.length >= count) break;
      tryAdd({
        entry,
        visualOrigin: 'static',
        audioOrigin: 'static',
      });
    }
  }

  return shuffleItems(chosen);
}

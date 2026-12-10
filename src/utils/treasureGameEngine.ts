import { ARABIC_LETTERS } from '../data/arabicCurriculum';
import { AudioManifest } from './audioInventory';
import { AlifWordEntry, normalizeArabicKey } from './alifWordBank';
import { AudioMode } from './audioModeConfig';
import { hydrateAllDynamicWords } from './dynamicCacheService';
import { requestLetterEnrichment } from './dynamicEnrichmentService';
import {
  buildSessionWordDeck,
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
}): TreasureDeckCandidate[] {
  const { difficulty, manifest, count: explicitCount, allowedEntries } = params;
  const count = resolveTargetCount(difficulty, explicitCount);

  if (allowedEntries && allowedEntries.length > 0) {
    const picked: TreasureDeckCandidate[] = [];
    const usedWords = new Set<string>();
    const usedVisuals = new Set<string>();
    for (const entry of shuffleItems([...allowedEntries])) {
      if (picked.length >= count) break;
      const wKey = normalizeArabicKey(entry.arabicWord);
      const vKey = visualIdentityKey(entry);
      if (!wKey || usedWords.has(wKey) || usedVisuals.has(vKey)) continue;
      usedWords.add(wKey);
      usedVisuals.add(vKey);
      picked.push({
        entry,
        visualOrigin: 'static',
        audioOrigin: 'static',
      });
    }
    return picked;
  }

  const words = buildSessionWordDeck({
    scope: 'treasure-chest',
    count,
    manifest,
    mode: 'mp3',
    uniqueVisuals: true,
  });

  return words.map((entry) => ({
    entry,
    visualOrigin: 'static',
    audioOrigin: 'static',
  }));
}

/**
 * Builds a validated Treasure Chest deck respecting ALIF-DYNAMIC-03 priorities:
 * - In MP3 (offline) mode: 100% static words, static SVGs, static MP3s (0 network calls).
 * - In Gemini Live (online) mode: reuses persistent cached dynamic words + discovers up to 2 fresh
 *   words via `fetchNextPedagogicalWord` (which strictly resolves Static -> Cache -> Gemini Kore/SVG),
 *   filling remaining slots with non-repeating static words so every card has valid coherent resources.
 */
export async function buildTreasureDeck(params: {
  difficulty: TreasureDifficultyId;
  manifest: AudioManifest | null;
  mode: AudioMode;
  signal?: AbortSignal;
  count?: number;
  allowedEntries?: readonly AlifWordEntry[];
  enableEnrichment?: boolean;
  consumeDynamicCache?: boolean;
}): Promise<TreasureDeckCandidate[]> {
  const {
    difficulty,
    manifest,
    mode,
    signal,
    count: explicitCount,
    allowedEntries,
    enableEnrichment = true,
    consumeDynamicCache = true,
  } = params;
  const count = resolveTargetCount(difficulty, explicitCount);

  // Strict offline MP3 mode OR curriculum-restricted lexical pool: zero network calls
  if (mode === 'mp3' || (allowedEntries && allowedEntries.length > 0)) {
    return buildStaticTreasureDeck({ difficulty, manifest, count, allowedEntries });
  }

  const chosen: TreasureDeckCandidate[] = [];
  const usedWords = new Set<string>();
  const usedVisuals = new Set<string>();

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

  // 1. Mix in ONLY complete cached dynamic words (word + exact visual/SVG + exact audio; 0 network wait)
  if (consumeDynamicCache) {
    try {
      const hydrated = shuffleItems(await hydrateAllDynamicWords(manifest)).filter(
        (item) => item.isComplete
      );
      const maxDynamicSlots = Math.min(hydrated.length, Math.max(2, Math.floor(count / 2)));
      for (const item of hydrated) {
        if (chosen.length >= maxDynamicSlots || signal?.aborted) break;
        const added = tryAdd({
          entry: item.entry,
          visualOrigin: item.visualSource === 'static' ? 'static' : 'cache',
          audioOrigin: item.audioSource === 'static' ? 'static' : 'cache',
        });
        if (added) {
          markSessionWordSeen('treasure-chest', item.entry.arabicWord);
        }
      }
    } catch {
      // Graceful fallback if IndexedDB is unavailable
    }
  }

  // 2. Trigger fire-and-forget enrichment for ONE letter only (never blocks the game, never all 28 letters)
  if (enableEnrichment && !signal?.aborted) {
    const singleLetter = ARABIC_LETTERS[Math.floor(Math.random() * ARABIC_LETTERS.length)];
    requestLetterEnrichment(singleLetter, manifest);
  }

  // 3. Complete remaining slots with verified non-repeating static entries (guarantees full valid round immediately)
  if (chosen.length < count) {
    const staticFill = buildSessionWordDeck({
      scope: 'treasure-chest',
      count: count + 6,
      manifest,
      mode: 'mp3',
      uniqueVisuals: true,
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

  return chosen;
}

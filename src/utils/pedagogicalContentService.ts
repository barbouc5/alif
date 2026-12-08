import { useEffect, useRef } from 'react';
import { ARABIC_LETTERS, ArabicLetter } from '../data/arabicCurriculum';
import { AudioManifest } from './audioInventory';
import {
  AlifWordEntry,
  entryHasAudio,
  extractBaseArabicLetters,
  getCachedLiveWordsForLetter,
  normalizeArabicKey,
  pickNextLocalWord,
} from './alifWordBank';
import {
  AudioMode,
  getAudioMode,
} from './audioModeConfig';
import {
  DynamicWordResourceState,
  hydrateDynamicWordsForLetter,
  lookupDynamicOrStaticAudioForWord,
  subscribeDynamicCache,
} from './dynamicCacheService';
import { requestLetterEnrichment } from './dynamicEnrichmentService';
import {
  EffectiveContentSource,
  logContentResolution,
  logOfflineFallback,
} from './firebaseAiService';
import { ResourceOrigin } from './resourceResolverService';
import {
  getAllStaticWords,
  getStaticWordsForLetter,
} from './staticResourceService';
import { playAudioMediaUrl, speakArabicText } from './soundEngine';

export type PedagogicalPurpose = 'vocabulary' | 'drawing' | 'slate' | 'builder';

// Shared session-wide anti-repetition tracking per activity scope
const sessionSeenByScope = new Map<string, Set<string>>();

export function getSessionSeenWords(scope: string): Set<string> {
  let set = sessionSeenByScope.get(scope);
  if (!set) {
    set = new Set<string>();
    sessionSeenByScope.set(scope, set);
  }
  return set;
}

export function markSessionWordSeen(scope: string, arabicWord: string): void {
  getSessionSeenWords(scope).add(normalizeArabicKey(arabicWord));
}

export function clearSessionSeenWords(scope?: string): void {
  if (scope) {
    sessionSeenByScope.delete(scope);
  } else {
    sessionSeenByScope.clear();
  }
}

export function resetLiveServiceCooldown(): void {
  // Handled centrally by audioModeConfig & firebaseAiService per-service circuits
}

/**
 * Plays a pedagogical word entry without EVER substituting another word or playing wrong audio:
 * - If the entry has no matching audio yet (`!entryHasAudio(entry)`), finishes immediately cleanly.
 * - Static MP3 words (`source === 'mp3'`) play directly from the embedded static pack (0 network).
 * - Dynamic Kore words (`source === 'gemini-live'` + `audioUrl`) play from their cached Blob ObjectURL.
 *   If playback fails, keeps the displayed word intact instead of replacing it with an old static word.
 */
export function playPedagogicalWord(
  entry: AlifWordEntry,
  options: {
    enabled: boolean;
    fallbackPool?: AlifWordEntry[];
    onFallbackEntry?: (fallback: AlifWordEntry) => void;
    onEnd?: () => void;
  }
): void {
  if (!entryHasAudio(entry)) {
    options.onEnd?.();
    return;
  }

  if (entry.source === 'gemini-live' && entry.audioUrl) {
    void playAudioMediaUrl(entry.audioUrl, entry.id, {
      enabled: options.enabled,
      onEnd: options.onEnd,
      onError: () => {
        logOfflineFallback(
          'playPedagogicalWord',
          'Lecture audio dynamique impossible — mot affiché conservé sans audio',
          'unknown',
          'Aucun remplacement par un ancien mot statique'
        );
        options.onEnd?.();
      },
    });
    return;
  }

  speakArabicText(entry.arabicWord, {
    enabled: options.enabled,
    style: 'word',
    onEnd: options.onEnd,
  });
}

export interface LiveAudioUpgrade {
  source: 'mp3' | 'gemini-live';
  canonicalArabicWord: string;
  audioUrl?: string;
  audioByteLength?: number;
}

/**
 * React hook that listens to dynamic cache updates and seamlessly enables pronunciation
 * for the CURRENTLY displayed word as soon as its exact Kore audio finishes in the background,
 * WITHOUT modifying the displayed word, its SVG illustration, or the child's drawing strokes.
 */
export function useLiveWordAudioActivation(
  entry: AlifWordEntry | null,
  manifest: AudioManifest | null,
  onAudioActivated: (upgrade: LiveAudioUpgrade) => void
): void {
  const callbackRef = useRef(onAudioActivated);
  callbackRef.current = onAudioActivated;

  const entryKey = entry ? `${entry.id}:${normalizeArabicKey(entry.arabicWord)}` : '';
  const alreadyHasAudio = entry ? entryHasAudio(entry) : true;
  const targetWord = entry?.arabicWord ?? '';

  useEffect(() => {
    if (!entryKey || alreadyHasAudio || !targetWord) return;

    let cancelled = false;
    const checkForAudio = async () => {
      const found = await lookupDynamicOrStaticAudioForWord(targetWord, manifest);
      if (cancelled || !found) return;
      callbackRef.current(found);
    };

    void checkForAudio();
    const unsub = subscribeDynamicCache(() => {
      void checkForAudio();
    });

    return () => {
      cancelled = true;
      unsub();
    };
  }, [entryKey, alreadyHasAudio, targetWord, manifest]);
}

function filterPoolForPurpose(
  pool: AlifWordEntry[],
  purpose: PedagogicalPurpose,
  maxBaseLetters?: number
): AlifWordEntry[] {
  if (purpose === 'builder' || typeof maxBaseLetters === 'number') {
    const maxLen = maxBaseLetters ?? 5;
    const filtered = pool.filter((w) => {
      const letters = extractBaseArabicLetters(w.arabicWord);
      return letters.length >= 3 && letters.length <= maxLen;
    });
    if (filtered.length > 0) return filtered;
  }
  return pool;
}

function matchesPurposeLength(
  arabicWord: string,
  purpose: PedagogicalPurpose,
  maxBaseLetters?: number
): boolean {
  if (purpose === 'builder' || typeof maxBaseLetters === 'number') {
    const maxLen = maxBaseLetters ?? 5;
    const len = extractBaseArabicLetters(arabicWord).length;
    return len >= 3 && len <= maxLen;
  }
  return true;
}

export function pickInitialLocalWordForLetter(params: {
  scope: string;
  letter: ArabicLetter;
  manifest: AudioManifest | null;
  purpose?: PedagogicalPurpose;
  preferAnimalShape?: boolean;
}): AlifWordEntry {
  const { scope, letter, manifest, purpose = 'vocabulary', preferAnimalShape = false } = params;
  const rawPool = getStaticWordsForLetter(letter, manifest);
  const pool = filterPoolForPurpose(rawPool, purpose);
  const seen = getSessionSeenWords(scope);

  const preferredPool = preferAnimalShape
    ? pool.filter((w) => w.visual.type === 'animal')
    : pool;
  const candidatePool = preferredPool.length > 0 ? preferredPool : pool;

  const picked =
    pickNextLocalWord(candidatePool, null, seen) ||
    candidatePool[Math.floor(Math.random() * candidatePool.length)] ||
    pool[0];

  if (picked) {
    seen.add(normalizeArabicKey(picked.arabicWord));
  }
  return picked;
}

export interface FetchNextWordOptions {
  scope: string;
  letter: ArabicLetter;
  manifest: AudioManifest | null;
  currentArabicWord: string | null;
  purpose?: PedagogicalPurpose;
  maxBaseLetters?: number;
  /**
   * Set to `true` ONLY for audio-mandatory exercises (e.g. LetterHunt word stage).
   * Visual activities (Alif, Dessiner, Ardoise, Mots à construire, Memory, Trésor)
   * keep `requireAudio: false` so new dynamic words/SVGs are immediately usable without audio.
   */
  requireAudio?: boolean;
  /** Prefer dynamic words that already have an exact visual/SVG (default: true for `drawing`). */
  preferVisual?: boolean;
  mode?: AudioMode;
  signal?: AbortSignal;
}

export interface FetchNextWordResult {
  word: AlifWordEntry | null;
  usedFallback: boolean;
  visualOrigin?: ResourceOrigin;
  audioOrigin?: ResourceOrigin;
  wordSource?: EffectiveContentSource;
  visualSource?: EffectiveContentSource;
  audioSource?: EffectiveContentSource;
}

function pickBestDynamicCandidate(
  items: DynamicWordResourceState[],
  preferVisual: boolean
): DynamicWordResourceState | null {
  if (items.length === 0) return null;

  if (preferVisual) {
    const withVisualComplete = items.filter((i) => i.hasExactVisual && i.hasAudio);
    if (withVisualComplete.length > 0) {
      return withVisualComplete[Math.floor(Math.random() * withVisualComplete.length)];
    }
    const withVisual = items.filter((i) => i.hasExactVisual);
    if (withVisual.length > 0) {
      return withVisual[Math.floor(Math.random() * withVisual.length)];
    }
  } else {
    const complete = items.filter((i) => i.isComplete);
    if (complete.length > 0) {
      return complete[Math.floor(Math.random() * complete.length)];
    }
    const withVisual = items.filter((i) => i.hasExactVisual);
    if (withVisual.length > 0) {
      return withVisual[Math.floor(Math.random() * withVisual.length)];
    }
  }

  return items[Math.floor(Math.random() * items.length)];
}

/**
 * Shared NON-BLOCKING pedagogical content provider (ALIF-DYNAMIC-PERFORMANCE-03).
 *
 * Guarantees:
 * - ZERO network calls on the user-interaction critical path (instant selection).
 * - Mode Local (`mode === 'mp3'`): strictly static catalog only, 0 network, 0 dynamic cache reads.
 * - Mode En Ligne (`mode === 'gemini-live'`):
 *     1. Serves immediately from combined static + persistent dynamic cache, prioritizing unseen
 *        compatible dynamic words first (without ever repeating the currently displayed word).
 *     2. Triggers fire-and-forget background enrichment ONLY for the active letter via
 *        `dynamicEnrichmentService` (never awaited, never overwrites displayed content).
 *     3. Respects `requireAudio` (true only for audio-mandatory exercises; false for visual
 *        activities so validated words & SVGs remain usable even without audio).
 */
export async function fetchNextPedagogicalWord(
  options: FetchNextWordOptions
): Promise<FetchNextWordResult> {
  const {
    scope,
    letter,
    manifest,
    currentArabicWord,
    purpose = 'vocabulary',
    maxBaseLetters,
    requireAudio = false,
    preferVisual = purpose === 'drawing',
    mode = getAudioMode(),
    signal,
  } = options;

  if (signal?.aborted) {
    return { word: null, usedFallback: false };
  }

  const seen = getSessionSeenWords(scope);
  const currentNorm = currentArabicWord ? normalizeArabicKey(currentArabicWord) : '';
  const staticPool = filterPoolForPurpose(
    getStaticWordsForLetter(letter, manifest),
    purpose,
    maxBaseLetters
  );

  const pickStatic = (usedFallback: boolean): FetchNextWordResult => {
    const next = pickNextLocalWord(staticPool, currentArabicWord, seen);
    if (next) {
      seen.add(normalizeArabicKey(next.arabicWord));
      logContentResolution({
        context: `${scope}:${letter.id}`,
        wordSource: 'static',
        visualSource: 'static',
        audioSource: 'static',
        displayedArabicWord: next.arabicWord,
        displayedFrench: next.french,
        usedFallback,
      });
    }
    return {
      word: next,
      usedFallback,
      visualOrigin: 'static',
      audioOrigin: 'static',
      wordSource: 'static',
      visualSource: 'static',
      audioSource: 'static',
    };
  };

  // Strict manual offline MP3 mode: 100% static build-time catalog, zero dynamic cache, zero network
  if (mode === 'mp3') {
    return pickStatic(false);
  }

  // Online mode: read hydrated dynamic cache locally (0 network calls, instant)
  let dynamicItems: DynamicWordResourceState[] = [];
  try {
    dynamicItems = await hydrateDynamicWordsForLetter(letter, manifest);
  } catch {
    dynamicItems = [];
  }

  if (signal?.aborted) {
    return { word: null, usedFallback: false };
  }

  // Filter dynamic entries for activity compatibility
  const compatibleDynamic = dynamicItems.filter((item) => {
    if (requireAudio && !item.hasAudio) return false;
    if (!matchesPurposeLength(item.entry.arabicWord, purpose, maxBaseLetters)) return false;
    return true;
  });

  const unseenDynamic = compatibleDynamic.filter(
    (item) =>
      item.record.normalizedArabic !== currentNorm &&
      !seen.has(item.record.normalizedArabic)
  );

  // Fire-and-forget background enrichment ONLY for the active letter (never awaited!)
  const allExistingDynamicSeen =
    dynamicItems.length > 0 &&
    dynamicItems.every((item) => seen.has(item.record.normalizedArabic));
  requestLetterEnrichment(letter, manifest, {
    forceBatch: !requireAudio && allExistingDynamicSeen && dynamicItems.length < 12,
  });

  // Priority 1: Unseen dynamic words (delivering genuinely new content immediately)
  const pickedDynamicUnseen = pickBestDynamicCandidate(unseenDynamic, preferVisual);
  if (pickedDynamicUnseen) {
    return finalizeDynamicPick(scope, letter, pickedDynamicUnseen, seen);
  }

  // Priority 2: Unseen static words (so every word in the combined catalog is explored before repeating)
  const unseenStatic = staticPool.filter((w) => {
    const norm = normalizeArabicKey(w.arabicWord);
    return norm !== currentNorm && !seen.has(norm);
  });
  if (unseenStatic.length > 0) {
    const pickedStatic = unseenStatic[Math.floor(Math.random() * unseenStatic.length)];
    seen.add(normalizeArabicKey(pickedStatic.arabicWord));
    logContentResolution({
      context: `${scope}:${letter.id}`,
      wordSource: 'static',
      visualSource: 'static',
      audioSource: 'static',
      displayedArabicWord: pickedStatic.arabicWord,
      displayedFrench: pickedStatic.french,
      usedFallback: false,
    });
    return {
      word: pickedStatic,
      usedFallback: false,
      visualOrigin: 'static',
      audioOrigin: 'static',
      wordSource: 'static',
      visualSource: 'static',
      audioSource: 'static',
    };
  }

  // Priority 3: Previously seen dynamic words (different from current) before cycling static
  const otherDynamic = compatibleDynamic.filter(
    (item) => item.record.normalizedArabic !== currentNorm
  );
  const pickedDynamicSeen = pickBestDynamicCandidate(otherDynamic, preferVisual);
  if (pickedDynamicSeen) {
    return finalizeDynamicPick(scope, letter, pickedDynamicSeen, seen);
  }

  // Priority 4: Cycle static catalog (never blocks)
  return pickStatic(false);
}

function finalizeDynamicPick(
  scope: string,
  letter: ArabicLetter,
  picked: DynamicWordResourceState,
  seen: Set<string>
): FetchNextWordResult {
  seen.add(normalizeArabicKey(picked.entry.arabicWord));

  const visualOrigin: ResourceOrigin =
    picked.visualSource === 'static'
      ? 'static'
      : picked.visualSource === 'cache'
      ? 'cache'
      : 'static-fallback';
  const audioOrigin: ResourceOrigin =
    picked.audioSource === 'static'
      ? 'static'
      : picked.audioSource === 'cache'
      ? 'cache'
      : 'static-fallback';
  const visualSource: EffectiveContentSource =
    picked.visualSource === 'cache' ? 'cache' : 'static';
  const audioSource: EffectiveContentSource =
    picked.audioSource === 'cache' ? 'cache' : 'static';

  logContentResolution({
    context: `${scope}:${letter.id}`,
    wordSource: 'cache',
    visualSource,
    audioSource,
    displayedArabicWord: picked.entry.arabicWord,
    displayedFrench: picked.entry.french,
    usedFallback: false,
  });

  return {
    word: picked.entry,
    usedFallback: false,
    visualOrigin,
    audioOrigin,
    wordSource: 'cache',
    visualSource,
    audioSource,
  };
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Picks a diverse, non-repeating deck of words for WordBuilder or MemoryPairs
 * using all verified static MP3 words (and optionally in-memory Live words in Live mode).
 */
export function buildSessionWordDeck(params: {
  scope: string;
  count: number;
  manifest: AudioManifest | null;
  mode?: AudioMode;
  minLetters?: number;
  maxLetters?: number;
  uniqueVisuals?: boolean;
}): AlifWordEntry[] {
  const {
    scope,
    count,
    manifest,
    mode = getAudioMode(),
    minLetters = 2,
    maxLetters = 10,
    uniqueVisuals = false,
  } = params;

  const seen = getSessionSeenWords(scope);
  const localWords = getAllStaticWords(manifest);

  const combined: AlifWordEntry[] = [...localWords];
  if (mode === 'gemini-live') {
    const existingKeys = new Set(localWords.map((w) => normalizeArabicKey(w.arabicWord)));
    for (const letter of ARABIC_LETTERS) {
      for (const liveWord of getCachedLiveWordsForLetter(letter.id)) {
        const norm = normalizeArabicKey(liveWord.arabicWord);
        if (!existingKeys.has(norm)) {
          existingKeys.add(norm);
          combined.push(liveWord);
        }
      }
    }
  }

  const eligible = combined.filter((w) => {
    const len = extractBaseArabicLetters(w.arabicWord).length;
    return len >= minLetters && len <= maxLetters;
  });

  const unseen = shuffleArray(
    eligible.filter((w) => !seen.has(normalizeArabicKey(w.arabicWord)))
  );
  const seenFallback = shuffleArray(
    eligible.filter((w) => seen.has(normalizeArabicKey(w.arabicWord)))
  );

  const orderedCandidates = [...unseen, ...seenFallback];
  const picked: AlifWordEntry[] = [];
  const usedVisualKeys = new Set<string>();
  const usedWordKeys = new Set<string>();

  for (const candidate of orderedCandidates) {
    if (picked.length >= count) break;
    const wordKey = normalizeArabicKey(candidate.arabicWord);
    if (usedWordKeys.has(wordKey)) continue;

    if (uniqueVisuals) {
      const visualKey = candidate.customOutline
        ? `custom:${wordKey}`
        : `${candidate.visual.type}:${candidate.visual.id}`;
      if (usedVisualKeys.has(visualKey)) continue;
      usedVisualKeys.add(visualKey);
    }

    usedWordKeys.add(wordKey);
    picked.push(candidate);
  }

  for (const w of picked) {
    seen.add(normalizeArabicKey(w.arabicWord));
  }

  return picked;
}

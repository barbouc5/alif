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
  splitArabicWordForHighlight,
} from './alifWordBank';
import {
  AudioMode,
  getAudioMode,
} from './audioModeConfig';
import {
  DynamicWordResourceState,
  MissingResourceReason,
  RequiredResourceKind,
  getMissingReasonForRequirements,
  hydrateDynamicWordsForLetter,
  lookupDynamicOrStaticAudioForWord,
  meetsActivityRequirements,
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

export type PedagogicalPurpose =
  | 'vocabulary'
  | 'drawing'
  | 'slate'
  | 'builder'
  | 'audio-only'
  | 'text-only';

export type ActivityResourceRequirement = RequiredResourceKind;

export interface AtomicPedagogicalContent {
  contentId: string;
  letterId: string;
  entry: AlifWordEntry;
  wordSource: EffectiveContentSource;
  visualSource: EffectiveContentSource | 'none';
  audioSource: EffectiveContentSource | 'none';
  requiredResources: ActivityResourceRequirement[];
  availableResources: ActivityResourceRequirement[];
}

/**
 * Centralized per-activity availability rules (ALIF-DYNAMIC-CONSISTENCY-04):
 * - Visual + audio activities (`vocabulary` / Alif, `drawing` / Dessiner, `slate`, `builder`):
 *     require `word` + exact `visual` + exact `audio`.
 * - Audio-only exercises (`audio-only` / Chasse aux Lettres word stage):
 *     require `word` + exact `audio` (visual not displayed).
 * - Text-only exercises (`text-only`):
 *     require `word` only.
 */
export function getRequiredResourcesForPurpose(
  purpose: PedagogicalPurpose,
  overrides?: { requireVisual?: boolean; requireAudio?: boolean }
): ActivityResourceRequirement[] {
  const defaultNeedsVisual =
    purpose === 'vocabulary' ||
    purpose === 'drawing' ||
    purpose === 'slate' ||
    purpose === 'builder';
  const defaultNeedsAudio =
    purpose === 'vocabulary' ||
    purpose === 'drawing' ||
    purpose === 'slate' ||
    purpose === 'builder' ||
    purpose === 'audio-only';

  const needsVisual =
    typeof overrides?.requireVisual === 'boolean' ? overrides.requireVisual : defaultNeedsVisual;
  const needsAudio =
    typeof overrides?.requireAudio === 'boolean' ? overrides.requireAudio : defaultNeedsAudio;

  const required: ActivityResourceRequirement[] = ['word'];
  if (needsVisual) required.push('visual');
  if (needsAudio) required.push('audio');
  return required;
}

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
 * Legacy helper retained for optional audio-late activation in non-atomic contexts.
 * Atomic activities (Alif, Dessiner, Ardoise, Mots Mêlés, Mémo, Trésor) select only
 * already-complete contents and do NOT mutate displayed content from background arrivals.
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

function wordBelongsToLetter(arabicWord: string, letter: ArabicLetter): boolean {
  return splitArabicWordForHighlight(arabicWord, letter.letter).some((part) => part.isTarget);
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
  /** Optional explicit override of visual requirement (otherwise derived from `purpose`). */
  requireVisual?: boolean;
  /** Optional explicit override of audio requirement (otherwise derived from `purpose`). */
  requireAudio?: boolean;
  /** Kept for compatibility; complete visual selection is strictly enforced when visual is required. */
  preferVisual?: boolean;
  mode?: AudioMode;
  signal?: AbortSignal;
}

export interface FetchNextWordResult {
  word: AlifWordEntry | null;
  content: AtomicPedagogicalContent | null;
  usedFallback: boolean;
  visualOrigin?: ResourceOrigin;
  audioOrigin?: ResourceOrigin;
  wordSource?: EffectiveContentSource;
  visualSource?: EffectiveContentSource | 'none';
  audioSource?: EffectiveContentSource | 'none';
  completeSelectableCount?: number;
  partialEnrichingCount?: number;
  staticFallbackReason?: string;
}

interface SelectionDiagContext {
  requiredResources: ActivityResourceRequirement[];
  completeSelectableCount: number;
  partialEnrichingCount: number;
  skippedSample?: { arabicWord: string; reason: MissingResourceReason };
}

function pickRandomDynamicCandidate(
  items: DynamicWordResourceState[]
): DynamicWordResourceState | null {
  if (items.length === 0) return null;
  // Prefer fully complete items first even for activities with relaxed requirements (e.g. audio-only/text-only)
  const fullyComplete = items.filter((i) => i.isComplete);
  const pool = fullyComplete.length > 0 ? fullyComplete : items;
  return pool[Math.floor(Math.random() * pool.length)];
}

/**
 * Shared NON-BLOCKING atomic pedagogical content provider (ALIF-DYNAMIC-CONSISTENCY-04).
 *
 * Guarantees:
 * - ZERO network calls on the user-interaction critical path (instant selection).
 * - Strict atomic completeness per activity: a dynamic word is NEVER selected unless EVERY
 *   resource required by `purpose` exists, is valid, and corresponds to that EXACT word.
 * - Mode Local (`mode === 'mp3'`): strictly static catalog only, 0 network, 0 dynamic cache reads.
 * - Mode En Ligne (`mode === 'gemini-live'`):
 *     1. Priority 1: Unseen complete dynamic content for the active letter & activity.
 *     2. Priority 2: Other complete dynamic content in cache (different from currently displayed).
 *     3. Priority 3: Complete static content matching the letter & activity.
 *     4. Triggers non-blocking background enrichment ONLY for the active letter without ever
 *        cancelling ongoing enrichment or mutating displayed content.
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
    requireVisual,
    requireAudio,
    mode = getAudioMode(),
    signal,
  } = options;

  if (signal?.aborted) {
    return { word: null, content: null, usedFallback: false };
  }

  const requiredResources = getRequiredResourcesForPurpose(purpose, {
    requireVisual,
    requireAudio,
  });
  const requiredStr = requiredResources.join(',');

  const seen = getSessionSeenWords(scope);
  const currentNorm = currentArabicWord ? normalizeArabicKey(currentArabicWord) : '';
  const staticPool = filterPoolForPurpose(
    getStaticWordsForLetter(letter, manifest),
    purpose,
    maxBaseLetters
  );

  const pickStatic = (
    usedFallback: boolean,
    staticFallbackReason: string | undefined,
    diag: SelectionDiagContext
  ): FetchNextWordResult => {
    const next = pickNextLocalWord(staticPool, currentArabicWord, seen);
    if (!next) {
      return {
        word: null,
        content: null,
        usedFallback,
        completeSelectableCount: diag.completeSelectableCount,
        partialEnrichingCount: diag.partialEnrichingCount,
        staticFallbackReason,
      };
    }

    seen.add(normalizeArabicKey(next.arabicWord));
    const availableResources: ActivityResourceRequirement[] = ['word', 'visual', 'audio'];
    const content: AtomicPedagogicalContent = {
      contentId: next.id,
      letterId: letter.id,
      entry: next,
      wordSource: 'static',
      visualSource: 'static',
      audioSource: 'static',
      requiredResources,
      availableResources,
    };

    logContentResolution({
      context: `${scope}:${letter.id}`,
      contentId: content.contentId,
      wordSource: 'static',
      visualSource: 'static',
      audioSource: 'static',
      requiredResources: requiredStr,
      availableResources: availableResources.join(','),
      completeSelectableCount: diag.completeSelectableCount,
      partialEnrichingCount: diag.partialEnrichingCount,
      skippedPartialWord: diag.skippedSample?.arabicWord,
      skippedPartialReason: diag.skippedSample?.reason ?? undefined,
      staticFallbackReason,
      displayedArabicWord: next.arabicWord,
      displayedFrench: next.french,
      usedFallback,
    });

    return {
      word: next,
      content,
      usedFallback,
      visualOrigin: 'static',
      audioOrigin: 'static',
      wordSource: 'static',
      visualSource: 'static',
      audioSource: 'static',
      completeSelectableCount: diag.completeSelectableCount,
      partialEnrichingCount: diag.partialEnrichingCount,
      staticFallbackReason,
    };
  };

  // Strict manual offline MP3 mode: 100% static build-time catalog, zero dynamic cache, zero network
  if (mode === 'mp3') {
    return pickStatic(false, 'manual_local_mode', {
      requiredResources,
      completeSelectableCount: 0,
      partialEnrichingCount: 0,
    });
  }

  // Online mode: read hydrated dynamic cache locally (0 network calls, instant)
  let dynamicItems: DynamicWordResourceState[] = [];
  try {
    dynamicItems = await hydrateDynamicWordsForLetter(letter, manifest);
  } catch {
    dynamicItems = [];
  }

  if (signal?.aborted) {
    return { word: null, content: null, usedFallback: false };
  }

  // Filter cached dynamic items strictly by letter belonging, purpose length, and activity resource requirements
  const eligibleComplete: DynamicWordResourceState[] = [];
  const skippedPartials: Array<{ arabicWord: string; reason: MissingResourceReason }> = [];

  for (const item of dynamicItems) {
    if (item.record.letterId !== letter.id) continue;
    if (!wordBelongsToLetter(item.entry.arabicWord, letter)) continue;
    if (!matchesPurposeLength(item.entry.arabicWord, purpose, maxBaseLetters)) continue;

    if (meetsActivityRequirements(item, requiredResources)) {
      eligibleComplete.push(item);
    } else {
      skippedPartials.push({
        arabicWord: item.entry.arabicWord,
        reason: getMissingReasonForRequirements(item, requiredResources),
      });
    }
  }

  const diag: SelectionDiagContext = {
    requiredResources,
    completeSelectableCount: eligibleComplete.length,
    partialEnrichingCount: skippedPartials.length,
    skippedSample: skippedPartials[0],
  };

  // Fire-and-forget background enrichment ONLY for the active letter (never awaited, never cancels active tasks).
  // Prioritize completing partial entries BEFORE requesting an extra batch of new words!
  const allExistingDynamicCompleteAndSeen =
    dynamicItems.length > 0 &&
    skippedPartials.length === 0 &&
    dynamicItems.every((item) => item.isComplete && seen.has(item.record.normalizedArabic));

  requestLetterEnrichment(letter, manifest, {
    forceBatch: allExistingDynamicCompleteAndSeen && dynamicItems.length < 12,
  });

  // Priority 1: Unseen complete dynamic content for the active letter & activity
  const unseenCompleteDynamic = eligibleComplete.filter(
    (item) =>
      item.record.normalizedArabic !== currentNorm &&
      !seen.has(item.record.normalizedArabic)
  );
  const pickedDynamicUnseen = pickRandomDynamicCandidate(unseenCompleteDynamic);
  if (pickedDynamicUnseen) {
    return finalizeDynamicPick(scope, letter, pickedDynamicUnseen, seen, diag);
  }

  // Priority 2: Other complete dynamic content already in cache (different from current)
  const otherCompleteDynamic = eligibleComplete.filter(
    (item) => item.record.normalizedArabic !== currentNorm
  );
  const pickedDynamicOther = pickRandomDynamicCandidate(otherCompleteDynamic);
  if (pickedDynamicOther) {
    return finalizeDynamicPick(scope, letter, pickedDynamicOther, seen, diag);
  }

  // Priority 3: Complete static content matching the active letter & activity (instant, never blocks)
  const fallbackReason =
    skippedPartials.length > 0
      ? 'dynamic_incomplete_waiting_media'
      : dynamicItems.length === 0
      ? 'dynamic_cache_empty'
      : 'dynamic_only_current_complete';

  return pickStatic(skippedPartials.length > 0, fallbackReason, diag);
}

function finalizeDynamicPick(
  scope: string,
  letter: ArabicLetter,
  picked: DynamicWordResourceState,
  seen: Set<string>,
  diag: SelectionDiagContext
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

  // Strictly report real effective source: NEVER log 'static' when a resource is absent!
  const visualSource: EffectiveContentSource | 'none' =
    picked.visualSource === 'cache'
      ? 'cache'
      : picked.visualSource === 'static'
      ? 'static'
      : 'none';
  const audioSource: EffectiveContentSource | 'none' =
    picked.audioSource === 'cache'
      ? 'cache'
      : picked.audioSource === 'static'
      ? 'static'
      : 'none';

  const content: AtomicPedagogicalContent = {
    contentId: picked.contentId,
    letterId: letter.id,
    entry: picked.entry,
    wordSource: 'cache',
    visualSource,
    audioSource,
    requiredResources: diag.requiredResources,
    availableResources: picked.availableResources,
  };

  logContentResolution({
    context: `${scope}:${letter.id}`,
    contentId: content.contentId,
    wordSource: 'cache',
    visualSource,
    audioSource,
    requiredResources: diag.requiredResources.join(','),
    availableResources: picked.availableResources.join(','),
    completeSelectableCount: diag.completeSelectableCount,
    partialEnrichingCount: diag.partialEnrichingCount,
    skippedPartialWord: diag.skippedSample?.arabicWord,
    skippedPartialReason: diag.skippedSample?.reason ?? undefined,
    displayedArabicWord: picked.entry.arabicWord,
    displayedFrench: picked.entry.french,
    usedFallback: false,
  });

  return {
    word: picked.entry,
    content,
    usedFallback: false,
    visualOrigin,
    audioOrigin,
    wordSource: 'cache',
    visualSource,
    audioSource,
    completeSelectableCount: diag.completeSelectableCount,
    partialEnrichingCount: diag.partialEnrichingCount,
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
 * Picks a diverse, non-repeating deck of complete words for WordBuilder or MemoryPairs
 * using verified static MP3 words (and strictly complete in-memory Live words in Live mode).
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
        // Strict atomic completeness guard: NEVER include partial live words lacking exact visual or audio
        if (liveWord.hasExactVisual === false || !entryHasAudio(liveWord)) continue;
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

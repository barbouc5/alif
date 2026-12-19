import { useEffect, useRef } from 'react';
import { ARABIC_LETTERS, ArabicLetter } from '../data/arabicCurriculum';
import { AudioManifest, normalizeAudioText } from './audioInventory';
import {
  AlifWordEntry,
  entryHasAudio,
  extractBaseArabicLetters,
  getCachedLiveWordsForLetter,
  normalizeArabicKey,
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
  hydrateAllDynamicWords,
  hydrateDynamicWordsForLetter,
  lookupDynamicOrStaticAudioForWord,
  meetsActivityRequirements,
  subscribeDynamicCache,
} from './dynamicCacheService';
import { requestLetterEnrichment } from './dynamicEnrichmentService';
import {
  CurriculumEnrichmentContext,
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

/**
 * Vocalization-preserving cycle key:
 * - Normalizes whitespace/tatweel/unicode and strips ONLY optional trailing case-ending vowels
 *   (`tanwin` / final haraka) so `أَسَدٌ` and `أَسَد` deduplicate cleanly,
 * - While preserving internal harakat so distinct words like `عَلَمٌ` (drapeau) vs `عِلْمٌ` (science)
 *   or `دُبٌّ` (ours) vs `دَبَّ` (ramper) remain strictly distinct!
 */
export function buildCycleWordKey(arabicWord: string): string {
  const clean = normalizeAudioText(arabicWord).replace(/[\u064B-\u0650]+$/, '');
  return clean || normalizeArabicKey(arabicWord);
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
  const key = buildCycleWordKey(arabicWord);
  if (key) {
    getSessionSeenWords(scope).add(key);
  }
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
    // As for a missing entry or failed dynamic word, release the activity's feedback.
    onError: options.onEnd,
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
  maxBaseLetters?: number,
  minBaseLetters?: number
): AlifWordEntry[] {
  if (
    purpose === 'builder' ||
    typeof maxBaseLetters === 'number' ||
    typeof minBaseLetters === 'number'
  ) {
    const minLen = minBaseLetters ?? 3;
    const maxLen = maxBaseLetters ?? (purpose === 'builder' ? 5 : 10);
    const filtered = pool.filter((w) => {
      const letters = extractBaseArabicLetters(w.arabicWord);
      return letters.length >= minLen && letters.length <= maxLen;
    });
    if (filtered.length > 0) return filtered;
  }
  return pool;
}

function matchesPurposeLength(
  arabicWord: string,
  purpose: PedagogicalPurpose,
  maxBaseLetters?: number,
  minBaseLetters?: number
): boolean {
  if (
    purpose === 'builder' ||
    typeof maxBaseLetters === 'number' ||
    typeof minBaseLetters === 'number'
  ) {
    const minLen = minBaseLetters ?? 3;
    const maxLen = maxBaseLetters ?? (purpose === 'builder' ? 5 : 10);
    const len = extractBaseArabicLetters(arabicWord).length;
    return len >= minLen && len <= maxLen;
  }
  return true;
}

function wordBelongsToLetter(arabicWord: string, letter: ArabicLetter): boolean {
  return splitArabicWordForHighlight(arabicWord, letter.letter).some((part) => part.isTarget);
}

function pickRandomEntry<T>(items: T[]): T | null {
  if (items.length === 0) return null;
  return items[Math.floor(Math.random() * items.length)];
}

export interface DynamicEligibilityConstraints {
  readonly allowedLetterIds?: readonly string[] | null;
  readonly targetLetter?: ArabicLetter | null;
  readonly minLetters?: number;
  readonly maxLetters?: number;
  readonly requireDiacritics?: boolean;
  readonly requireCompleteMedia?: boolean;
}

const ARABIC_DIACRITICS_RE = /[\u064B-\u0652\u0670]/;

/**
 * Validates whether a cached/generated dynamic word is pedagogically eligible for the
 * active curriculum and activity WITHOUT ever using static `allowedLexicalIds` or
 * `allowedSlateIds` as a closed exclusion list.
 */
export function isDynamicWordEligibleForCurriculum(
  entry: AlifWordEntry,
  constraints: DynamicEligibilityConstraints = {}
): boolean {
  if (!entry || typeof entry.arabicWord !== 'string' || !entry.arabicWord.trim()) {
    return false;
  }
  if (typeof entry.french !== 'string' || !entry.french.trim()) {
    return false;
  }

  const baseLetters = extractBaseArabicLetters(entry.arabicWord);
  if (baseLetters.length === 0) return false;

  if (
    typeof constraints.minLetters === 'number' &&
    baseLetters.length < constraints.minLetters
  ) {
    return false;
  }
  if (
    typeof constraints.maxLetters === 'number' &&
    baseLetters.length > constraints.maxLetters
  ) {
    return false;
  }
  if (constraints.requireDiacritics && !ARABIC_DIACRITICS_RE.test(entry.arabicWord)) {
    return false;
  }
  if (constraints.requireCompleteMedia !== false) {
    if (entry.hasExactVisual === false || !entryHasAudio(entry)) {
      return false;
    }
  }
  if (constraints.targetLetter && !wordBelongsToLetter(entry.arabicWord, constraints.targetLetter)) {
    return false;
  }
  if (constraints.allowedLetterIds && constraints.allowedLetterIds.length > 0) {
    const allowedSet = new Set(constraints.allowedLetterIds);
    if (!isDynamicEntryCompatibleWithLetters(entry, allowedSet)) {
      return false;
    }
  }
  return true;
}

export function pickInitialLocalWordForLetter(params: {
  scope: string;
  letter: ArabicLetter;
  manifest: AudioManifest | null;
  purpose?: PedagogicalPurpose;
  preferAnimalShape?: boolean;
  staticPoolOverride?: readonly AlifWordEntry[];
}): AlifWordEntry {
  const {
    scope,
    letter,
    manifest,
    purpose = 'vocabulary',
    preferAnimalShape = false,
    staticPoolOverride,
  } = params;
  const rawPool =
    staticPoolOverride && staticPoolOverride.length > 0
      ? [...staticPoolOverride]
      : getStaticWordsForLetter(letter, manifest);
  const pool = filterPoolForPurpose(rawPool, purpose);
  const seen = getSessionSeenWords(scope);

  const preferredPool = preferAnimalShape
    ? pool.filter((w) => w.visual.type === 'animal')
    : pool;
  const candidatePool = preferredPool.length > 0 ? preferredPool : pool;

  const unseen = candidatePool.filter((w) => !seen.has(buildCycleWordKey(w.arabicWord)));
  const picked =
    pickRandomEntry(unseen) ||
    pickRandomEntry(candidatePool) ||
    pool[0];

  if (picked) {
    seen.add(buildCycleWordKey(picked.arabicWord));
  }
  return picked;
}

export interface FetchNextWordOptions {
  scope: string;
  letter: ArabicLetter;
  manifest: AudioManifest | null;
  currentArabicWord: string | null;
  purpose?: PedagogicalPurpose;
  minBaseLetters?: number;
  maxBaseLetters?: number;
  /**
   * Optional curriculum-curated static baseline pool for this letter (e.g. from `allowedLexicalIds`
   * or `allowedSlateIds`). Defines the static baseline WITHOUT excluding pedagogically compatible
   * complete dynamic cached entries in Online mode.
   */
  staticPoolOverride?: readonly AlifWordEntry[];
  /** Optional allowed letter IDs constraint enforced on dynamic candidates and enrichment. */
  allowedLetterIds?: readonly string[] | null;
  /** Whether to read complete entries from the shared persistent dynamic cache (default `true`). */
  consumeDynamicCache?: boolean;
  /** Whether to trigger non-blocking background enrichment for this letter (default `true`). */
  enableEnrichment?: boolean;
  /** Optional active curriculum guidance passed to background AI generation requests. */
  curriculumContext?: CurriculumEnrichmentContext;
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
  eligiblePoolCount?: number;
  cycleReset?: boolean;
  staticFallbackReason?: string;
}

interface SelectionDiagContext {
  requiredResources: ActivityResourceRequirement[];
  completeSelectableCount: number;
  partialEnrichingCount: number;
  eligiblePoolCount: number;
  seenInCycleCount: number;
  cycleReset: boolean;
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
 * Shared NON-BLOCKING atomic pedagogical content provider (ALIF-DYNAMIC-SELECTION-05).
 *
 * Guarantees:
 * - ZERO network calls on the user-interaction critical path (instant selection).
 * - Strict atomic completeness per activity: a dynamic word is NEVER selected unless EVERY
 *   resource required by `purpose` exists, is valid, and corresponds to that EXACT word.
 * - Mode Local (`mode === 'mp3'`): strictly static catalog only, 0 network, 0 dynamic cache reads.
 * - Mode En Ligne (`mode === 'gemini-live'`):
 *     Combines BOTH complete dynamic items and static items into ONE unified cycle per letter:
 *     1. Priority 1: Unseen complete dynamic content for the active letter & activity.
 *     2. Priority 2: Unseen complete static content (deduplicated against complete dynamic items
 *        using vocalization-preserving keys so distinct harakat/meanings are never collapsed).
 *     3. Newly completed dynamic items arriving mid-cycle are immediately eligible at Priority 1
 *        on the very next refresh.
 *     4. Cycle reset occurs ONLY when the ENTIRE combined eligible pool (dynamic + static) has been
 *        exhausted — never looping on only 2–3 dynamic items — and avoids repeating the immediately
 *        preceding item across cycle boundaries when more than 1 item exists.
 *     5. Triggers non-blocking background enrichment ONLY for the active letter without blocking.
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
    minBaseLetters,
    maxBaseLetters,
    staticPoolOverride,
    allowedLetterIds = null,
    consumeDynamicCache = true,
    enableEnrichment = true,
    curriculumContext,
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
  const currentKey = currentArabicWord ? buildCycleWordKey(currentArabicWord) : '';
  if (currentKey) {
    seen.add(currentKey);
  }

  const baseStaticCandidates =
    staticPoolOverride && staticPoolOverride.length > 0
      ? [...staticPoolOverride]
      : getStaticWordsForLetter(letter, manifest);

  const rawStaticPool = filterPoolForPurpose(
    baseStaticCandidates,
    purpose,
    maxBaseLetters,
    minBaseLetters
  );

  // Deduplicate static entries by vocalization-preserving key
  const staticPool: AlifWordEntry[] = [];
  const seenStaticKeys = new Set<string>();
  for (const w of rawStaticPool) {
    if (requiredResources.includes('audio') && !entryHasAudio(w)) continue;
    if (requiredResources.includes('visual') && w.hasExactVisual === false) continue;
    const k = buildCycleWordKey(w.arabicWord);
    if (!k || seenStaticKeys.has(k)) continue;
    seenStaticKeys.add(k);
    staticPool.push(w);
  }

  const finalizeStaticPick = (
    next: AlifWordEntry,
    usedFallback: boolean,
    staticFallbackReason: string | undefined,
    diag: SelectionDiagContext
  ): FetchNextWordResult => {
    seen.add(buildCycleWordKey(next.arabicWord));
    const availableResources: ActivityResourceRequirement[] = ['word'];
    const visualSource = next.hasExactVisual === false ? 'none' : 'static';
    const audioSource = entryHasAudio(next) ? 'static' : 'none';
    if (visualSource === 'static') availableResources.push('visual');
    if (audioSource === 'static') availableResources.push('audio');
    const content: AtomicPedagogicalContent = {
      contentId: next.id,
      letterId: letter.id,
      entry: next,
      wordSource: 'static',
      visualSource,
      audioSource,
      requiredResources,
      availableResources,
    };

    logContentResolution({
      context: `${scope}:${letter.id}`,
      contentId: content.contentId,
      wordSource: 'static',
      visualSource,
      audioSource,
      requiredResources: requiredStr,
      availableResources: availableResources.join(','),
      completeSelectableCount: diag.completeSelectableCount,
      partialEnrichingCount: diag.partialEnrichingCount,
      eligiblePoolCount: diag.eligiblePoolCount,
      seenInCycleCount: diag.seenInCycleCount,
      cycleReset: diag.cycleReset,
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
      visualOrigin: visualSource === 'static' ? 'static' : 'static-fallback',
      audioOrigin: audioSource === 'static' ? 'static' : 'static-fallback',
      wordSource: 'static',
      visualSource,
      audioSource,
      completeSelectableCount: diag.completeSelectableCount,
      partialEnrichingCount: diag.partialEnrichingCount,
      eligiblePoolCount: diag.eligiblePoolCount,
      cycleReset: diag.cycleReset,
      staticFallbackReason,
    };
  };

  // Strict manual offline MP3 mode: 100% static build-time catalog, zero dynamic cache, zero network
  if (mode === 'mp3') {
    const unseenStatic = staticPool.filter((w) => {
      const k = buildCycleWordKey(w.arabicWord);
      return k !== currentKey && !seen.has(k);
    });

    let cycleReset = false;
    let picked = pickRandomEntry(unseenStatic);

    if (!picked && staticPool.length > 1) {
      for (const w of staticPool) {
        seen.delete(buildCycleWordKey(w.arabicWord));
      }
      cycleReset = true;
      const afterReset = staticPool.filter((w) => buildCycleWordKey(w.arabicWord) !== currentKey);
      picked = pickRandomEntry(afterReset);
    }

    if (!picked) {
      return {
        word: null,
        content: null,
        usedFallback: false,
        completeSelectableCount: 0,
        partialEnrichingCount: 0,
        eligiblePoolCount: staticPool.length,
        cycleReset,
        staticFallbackReason: 'manual_local_mode',
      };
    }

    const seenCount = staticPool.filter((w) => seen.has(buildCycleWordKey(w.arabicWord))).length;
    return finalizeStaticPick(picked, false, 'manual_local_mode', {
      requiredResources,
      completeSelectableCount: 0,
      partialEnrichingCount: 0,
      eligiblePoolCount: staticPool.length,
      seenInCycleCount: seenCount + 1,
      cycleReset,
    });
  }

  const letterAllowed = !allowedLetterIds || allowedLetterIds.includes(letter.id);

  // Online mode: read hydrated dynamic cache locally (0 network calls, instant)
  let dynamicItems: DynamicWordResourceState[] = [];
  if (consumeDynamicCache && letterAllowed) {
    try {
      dynamicItems = await hydrateDynamicWordsForLetter(letter, manifest);
    } catch {
      dynamicItems = [];
    }
  }

  if (signal?.aborted) {
    return { word: null, content: null, usedFallback: false };
  }

  // Filter cached dynamic items strictly by letter belonging, pedagogical bounds, and activity resource requirements
  const eligibleComplete: DynamicWordResourceState[] = [];
  const completeDynamicKeys = new Set<string>();
  const skippedPartials: Array<{ arabicWord: string; reason: MissingResourceReason }> = [];

  const effectiveMinDynamicLetters = minBaseLetters ?? curriculumContext?.minWordLetters;
  const effectiveMaxDynamicLetters = maxBaseLetters ?? curriculumContext?.maxWordLetters;
  const requireDiacritics = curriculumContext?.requireDiacritics === true;

  for (const item of dynamicItems) {
    if (item.record.letterId !== letter.id) continue;
    if (!wordBelongsToLetter(item.entry.arabicWord, letter)) continue;
    if (
      !matchesPurposeLength(
        item.entry.arabicWord,
        purpose,
        effectiveMaxDynamicLetters,
        effectiveMinDynamicLetters
      )
    ) {
      continue;
    }
    if (requireDiacritics && !ARABIC_DIACRITICS_RE.test(item.entry.arabicWord)) {
      continue;
    }

    if (meetsActivityRequirements(item, requiredResources)) {
      const key = buildCycleWordKey(item.entry.arabicWord);
      if (key && !completeDynamicKeys.has(key)) {
        completeDynamicKeys.add(key);
        eligibleComplete.push(item);
      }
    } else {
      skippedPartials.push({
        arabicWord: item.entry.arabicWord,
        reason: getMissingReasonForRequirements(item, requiredResources),
      });
    }
  }

  // Deduplicate static pool against complete dynamic equivalents (preserving vocalization & meaning differences)
  const dedupStaticPool = staticPool.filter(
    (w) => !completeDynamicKeys.has(buildCycleWordKey(w.arabicWord))
  );

  const combinedKeys: string[] = [
    ...eligibleComplete.map((item) => buildCycleWordKey(item.entry.arabicWord)),
    ...dedupStaticPool.map((w) => buildCycleWordKey(w.arabicWord)),
  ];
  const eligiblePoolCount = combinedKeys.length;

  // Fire-and-forget background enrichment ONLY for the active letter (never awaited, never cancels active tasks).
  // Prioritize completing partial entries BEFORE requesting an extra batch of new words!
  if (enableEnrichment && letterAllowed) {
    const allExistingDynamicCompleteAndSeen =
      dynamicItems.length > 0 &&
      skippedPartials.length === 0 &&
      dynamicItems.every((item) => item.isComplete && seen.has(buildCycleWordKey(item.entry.arabicWord)));

    requestLetterEnrichment(letter, manifest, {
      forceBatch: allExistingDynamicCompleteAndSeen && dynamicItems.length < 12,
      curriculumContext,
    });
  }

  const makeDiag = (cycleReset: boolean): SelectionDiagContext => {
    const seenCount = combinedKeys.filter((k) => seen.has(k)).length;
    return {
      requiredResources,
      completeSelectableCount: eligibleComplete.length,
      partialEnrichingCount: skippedPartials.length,
      eligiblePoolCount,
      seenInCycleCount: seenCount + 1,
      cycleReset,
      skippedSample: skippedPartials[0],
    };
  };

  const resolveStaticReason = (): { usedFallback: boolean; reason: string } => {
    if (eligibleComplete.length > 0) {
      return { usedFallback: false, reason: 'cycle_diversity_static_pool' };
    }
    if (skippedPartials.length > 0) {
      return { usedFallback: true, reason: 'dynamic_incomplete_waiting_media' };
    }
    return { usedFallback: false, reason: 'dynamic_cache_empty' };
  };

  // Step 1: Unseen complete dynamic content for the active letter & activity
  // (Automatically integrates newly completed dynamic items on the very next refresh!)
  const unseenCompleteDynamic = eligibleComplete.filter((item) => {
    const key = buildCycleWordKey(item.entry.arabicWord);
    return key !== currentKey && !seen.has(key);
  });
  const pickedDynamicUnseen = pickRandomDynamicCandidate(unseenCompleteDynamic);
  if (pickedDynamicUnseen) {
    return finalizeDynamicPick(scope, letter, pickedDynamicUnseen, seen, makeDiag(false));
  }

  // Step 2: Unseen complete static content across the combined pool
  // (Ensures full diversity: e.g. 3 complete dynamic + 39 static = 42 distinct items per cycle!)
  const unseenStatic = dedupStaticPool.filter((w) => {
    const key = buildCycleWordKey(w.arabicWord);
    return key !== currentKey && !seen.has(key);
  });
  const pickedStaticUnseen = pickRandomEntry(unseenStatic);
  if (pickedStaticUnseen) {
    const { usedFallback, reason } = resolveStaticReason();
    return finalizeStaticPick(pickedStaticUnseen, usedFallback, reason, makeDiag(false));
  }

  // Step 3: Entire combined eligible pool (dynamic + static) has been seen -> reset ONLY this letter's cycle
  // and immediately re-select (dynamic first, then static) while excluding `currentKey` to avoid back-to-back repeats.
  if (eligiblePoolCount <= 1) {
    return {
      word: null,
      content: null,
      usedFallback: skippedPartials.length > 0 && eligibleComplete.length === 0,
      completeSelectableCount: eligibleComplete.length,
      partialEnrichingCount: skippedPartials.length,
      eligiblePoolCount,
      cycleReset: false,
      staticFallbackReason: 'single_eligible_content',
    };
  }

  for (const key of combinedKeys) {
    seen.delete(key);
  }

  const dynamicAfterReset = eligibleComplete.filter(
    (item) => buildCycleWordKey(item.entry.arabicWord) !== currentKey
  );
  const pickedDynamicReset = pickRandomDynamicCandidate(dynamicAfterReset);
  if (pickedDynamicReset) {
    return finalizeDynamicPick(scope, letter, pickedDynamicReset, seen, makeDiag(true));
  }

  const staticAfterReset = dedupStaticPool.filter(
    (w) => buildCycleWordKey(w.arabicWord) !== currentKey
  );
  const pickedStaticReset = pickRandomEntry(staticAfterReset);
  if (pickedStaticReset) {
    const { usedFallback, reason } = resolveStaticReason();
    return finalizeStaticPick(pickedStaticReset, usedFallback, reason, makeDiag(true));
  }

  return {
    word: null,
    content: null,
    usedFallback: false,
    completeSelectableCount: eligibleComplete.length,
    partialEnrichingCount: skippedPartials.length,
    eligiblePoolCount,
    cycleReset: true,
  };
}

function finalizeDynamicPick(
  scope: string,
  letter: ArabicLetter,
  picked: DynamicWordResourceState,
  seen: Set<string>,
  diag: SelectionDiagContext
): FetchNextWordResult {
  seen.add(buildCycleWordKey(picked.entry.arabicWord));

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
    eligiblePoolCount: diag.eligiblePoolCount,
    seenInCycleCount: diag.seenInCycleCount,
    cycleReset: diag.cycleReset,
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
    eligiblePoolCount: diag.eligiblePoolCount,
    cycleReset: diag.cycleReset,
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

const ARABIC_LETTER_BY_ID: ReadonlyMap<string, ArabicLetter> = new Map(
  ARABIC_LETTERS.map((l) => [l.id, l])
);

function resolveEntryLetterId(entry: AlifWordEntry): string | null {
  if (entry.id.startsWith('dyn:')) {
    const parts = entry.id.split(':');
    if (parts.length >= 3 && parts[1]) {
      return parts[1];
    }
  }
  return null;
}

function isDynamicEntryCompatibleWithLetters(
  entry: AlifWordEntry,
  allowedLetterSet: ReadonlySet<string> | null
): boolean {
  const entryLetterId = resolveEntryLetterId(entry);
  if (entryLetterId) {
    if (allowedLetterSet && !allowedLetterSet.has(entryLetterId)) {
      return false;
    }
    const letterObj = ARABIC_LETTER_BY_ID.get(entryLetterId);
    if (letterObj && !wordBelongsToLetter(entry.arabicWord, letterObj)) {
      return false;
    }
    return true;
  }
  if (!allowedLetterSet) return true;
  for (const letterId of allowedLetterSet) {
    const letterObj = ARABIC_LETTER_BY_ID.get(letterId);
    if (letterObj && wordBelongsToLetter(entry.arabicWord, letterObj)) {
      return true;
    }
  }
  return false;
}

export interface BuildSessionWordDeckParams {
  scope: string;
  count: number;
  manifest: AudioManifest | null;
  mode?: AudioMode;
  minLetters?: number;
  maxLetters?: number;
  uniqueVisuals?: boolean;
  /**
   * Optional curriculum-curated static baseline pool (e.g. from `allowedLexicalIds`).
   * Defines the static baseline WITHOUT excluding pedagogically compatible complete dynamic
   * entries in Online mode.
   */
  staticPoolOverride?: readonly AlifWordEntry[];
  /** Optional allowed letter IDs constraint enforced on dynamic entries. */
  allowedLetterIds?: readonly string[] | null;
  /** Whether to include complete dynamic entries in Online mode (default `true`). */
  consumeDynamicCache?: boolean;
  /** Whether to require short vowel diacritics on dynamic entries (from curriculum enrichmentPolicy). */
  requireDiacritics?: boolean;
  /** Optional pre-hydrated complete dynamic entries from `alif_dynamic_cache_v1`. */
  dynamicEntries?: readonly AlifWordEntry[];
}

/**
 * Picks a diverse, non-repeating deck of complete words for WordBuilder, MemoryPairs, or TreasureChest
 * using verified static MP3 words (and strictly complete compatible dynamic entries in Online mode).
 */
export function buildSessionWordDeck(params: BuildSessionWordDeckParams): AlifWordEntry[] {
  const {
    scope,
    count,
    manifest,
    mode = getAudioMode(),
    minLetters = 2,
    maxLetters = 10,
    uniqueVisuals = false,
    staticPoolOverride,
    allowedLetterIds = null,
    consumeDynamicCache = true,
    requireDiacritics = false,
    dynamicEntries,
  } = params;

  const seen = getSessionSeenWords(scope);
  const localWords =
    staticPoolOverride ?? getAllStaticWords(manifest);

  const allowedLetterSet = allowedLetterIds ? new Set(allowedLetterIds) : null;
  const dynamicCandidates: AlifWordEntry[] = [];
  const dynamicKeys = new Set<string>();

  if (mode === 'gemini-live' && consumeDynamicCache) {
    const staticKeys = new Set(localWords.map((w) => buildCycleWordKey(w.arabicWord)));
    const pushIfEligibleDynamic = (liveWord: AlifWordEntry) => {
      if (
        !isDynamicWordEligibleForCurriculum(liveWord, {
          allowedLetterIds,
          minLetters,
          maxLetters,
          requireDiacritics,
          requireCompleteMedia: true,
        })
      ) {
        return;
      }
      const key = buildCycleWordKey(liveWord.arabicWord);
      if (key && !staticKeys.has(key) && !dynamicKeys.has(key)) {
        dynamicKeys.add(key);
        dynamicCandidates.push(liveWord);
      }
    };

    if (dynamicEntries) {
      for (const entry of dynamicEntries) {
        pushIfEligibleDynamic(entry);
      }
    }
    for (const letter of ARABIC_LETTERS) {
      if (allowedLetterSet && !allowedLetterSet.has(letter.id)) continue;
      for (const liveWord of getCachedLiveWordsForLetter(letter.id)) {
        pushIfEligibleDynamic(liveWord);
      }
    }
  }

  const eligibleStatic = localWords.filter((w) => {
    const len = extractBaseArabicLetters(w.arabicWord).length;
    return len >= minLetters && len <= maxLetters;
  });

  const eligibleAll = [...dynamicCandidates, ...eligibleStatic];
  if (eligibleAll.length === 0) return [];

  let unseenDynamic = shuffleArray(
    dynamicCandidates.filter((w) => !seen.has(buildCycleWordKey(w.arabicWord)))
  );
  let unseenStatic = shuffleArray(
    eligibleStatic.filter((w) => !seen.has(buildCycleWordKey(w.arabicWord)))
  );

  if (unseenDynamic.length === 0 && unseenStatic.length === 0) {
    for (const w of eligibleAll) {
      seen.delete(buildCycleWordKey(w.arabicWord));
    }
    unseenDynamic = shuffleArray(dynamicCandidates);
    unseenStatic = shuffleArray(eligibleStatic);
  }

  const seenFallback = shuffleArray(
    eligibleAll.filter((w) => seen.has(buildCycleWordKey(w.arabicWord)))
  );

  // Mix unseen complete dynamic entries (up to half the deck) with unseen static baseline entries
  // so newly generated compatible words surface promptly while respecting anti-repetition across rounds.
  const maxDynamicSlots =
    unseenDynamic.length > 0 ? Math.min(unseenDynamic.length, Math.max(1, Math.floor(count / 2))) : 0;
  const prioritizedDynamic = unseenDynamic.slice(0, maxDynamicSlots);
  const remainingDynamic = unseenDynamic.slice(maxDynamicSlots);

  const orderedCandidates = [
    ...prioritizedDynamic,
    ...unseenStatic,
    ...remainingDynamic,
    ...seenFallback,
  ];
  const picked: AlifWordEntry[] = [];
  const usedVisualKeys = new Set<string>();
  const usedWordKeys = new Set<string>();

  for (const candidate of orderedCandidates) {
    if (picked.length >= count) break;
    const wordKey = buildCycleWordKey(candidate.arabicWord);
    if (!wordKey || usedWordKeys.has(wordKey)) continue;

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
    seen.add(buildCycleWordKey(w.arabicWord));
  }

  return shuffleArray(picked);
}

/**
 * Async wrapper around `buildSessionWordDeck` that hydrates strictly complete, pedagogically
 * compatible entries from the single persistent `alif_dynamic_cache_v1` store in Online mode
 * (0 network calls). In Local (`mp3`) mode or when `consumeDynamicCache` is false, performs
 * zero dynamic cache reads and returns strictly from the static baseline.
 */
export async function buildSessionWordDeckWithCache(
  params: Omit<BuildSessionWordDeckParams, 'dynamicEntries'> & { signal?: AbortSignal }
): Promise<AlifWordEntry[]> {
  const {
    manifest,
    mode = getAudioMode(),
    consumeDynamicCache = true,
    allowedLetterIds = null,
    signal,
  } = params;

  if (mode === 'mp3' || !consumeDynamicCache) {
    return buildSessionWordDeck({
      ...params,
      mode: 'mp3',
      consumeDynamicCache: false,
    });
  }

  let dynamicEntries: AlifWordEntry[] = [];
  try {
    const allowedLetterSet = allowedLetterIds ? new Set(allowedLetterIds) : null;
    const hydrated = await hydrateAllDynamicWords(manifest);
    if (signal?.aborted) return [];
    dynamicEntries = hydrated
      .filter((item) => {
        if (!item.isComplete) return false;
        if (allowedLetterSet && !allowedLetterSet.has(item.record.letterId)) return false;
        const letterObj = ARABIC_LETTER_BY_ID.get(item.record.letterId);
        if (!letterObj || !wordBelongsToLetter(item.entry.arabicWord, letterObj)) return false;
        return true;
      })
      .map((item) => item.entry);
  } catch {
    dynamicEntries = [];
  }

  if (signal?.aborted) return [];

  return buildSessionWordDeck({
    ...params,
    mode,
    consumeDynamicCache,
    dynamicEntries,
  });
}


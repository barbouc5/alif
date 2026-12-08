import { ARABIC_LETTERS, ArabicLetter } from '../data/arabicCurriculum';
import { AudioManifest } from './audioInventory';
import {
  AlifWordEntry,
  extractBaseArabicLetters,
  getCachedLiveWordsForLetter,
  normalizeArabicKey,
  pickNextLocalWord,
  validateDynamicArabicWord,
} from './alifWordBank';
import {
  AudioMode,
  getAudioMode,
  markLiveAvailable,
  markLiveFallbackToMp3,
  resolveLiveApiUrl,
} from './audioModeConfig';
import {
  getCachedDynamicWordsForLetter,
  getOrCreateInstallationId,
  registerGenerationController,
} from './dynamicCacheService';
import {
  classifyFirebaseError,
  getFallbackReasonForError,
  isFirebaseAiConfigured,
  logOfflineFallback,
  selectDynamicWordViaFirebaseAi,
} from './firebaseAiService';
import {
  resolveResourcesForWord,
  ResourceOrigin,
} from './resourceResolverService';
import {
  getAllStaticWords,
  getStaticWordsForLetter,
} from './staticResourceService';
import { playAudioMediaUrl, speakArabicText } from './soundEngine';

export type PedagogicalPurpose = 'vocabulary' | 'drawing' | 'slate' | 'builder';

const SELECT_WORD_TIMEOUT_MS = 10_000;
const LIVE_FALLBACK_COOLDOWN_MS = 15_000;

interface ServerSelectWordPayload {
  arabicWord?: unknown;
  french?: unknown;
  suggestedVisualToken?: unknown;
  visual?: { type?: string; id?: string };
}

// Shared session-wide anti-repetition tracking per activity scope
const sessionSeenByScope = new Map<string, Set<string>>();
const liveTurnCountByScope = new Map<string, number>();
let sharedLiveCooldownUntil = 0;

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

export function resetLiveServiceCooldown(): void {
  sharedLiveCooldownUntil = 0;
}

/**
 * Plays a pedagogical word entry:
 * - Static MP3 words (`source === 'mp3'`) ALWAYS play directly from the embedded static pack (0 network).
 * - Dynamic Live words (`source === 'gemini-live'`) play from their cached Blob ObjectURL,
 *   with silent automatic fallback to a local static MP3 if playback fails.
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
  if (entry.source === 'gemini-live' && entry.audioUrl && getAudioMode() === 'gemini-live') {
    void playAudioMediaUrl(entry.audioUrl, entry.id, {
      enabled: options.enabled,
      onEnd: options.onEnd,
      onError: () => {
        markLiveFallbackToMp3('Lecture audio Live impossible');
        const pool = options.fallbackPool || [];
        const fallback =
          pool.find(
            (w) => normalizeArabicKey(w.arabicWord) === normalizeArabicKey(entry.arabicWord)
          ) || pool[0];
        if (fallback) {
          options.onFallbackEntry?.(fallback);
          speakArabicText(fallback.arabicWord, {
            enabled: options.enabled,
            style: 'word',
            onEnd: options.onEnd,
          });
        } else {
          options.onEnd?.();
        }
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
  mode?: AudioMode;
  signal?: AbortSignal;
}

export interface FetchNextWordResult {
  word: AlifWordEntry | null;
  usedFallback: boolean;
  visualOrigin?: ResourceOrigin;
  audioOrigin?: ResourceOrigin;
}

/**
 * Shared dynamic pedagogical content provider:
 *
 * - In MP3 (offline) mode:
 *     Strictly uses the static build-time bank (`staticResourceService`), zero network calls,
 *     zero dependency on the dynamic cache.
 *
 * - In Gemini Live (online) mode:
 *     1. Balances regular discovery of brand-new words with persistent cache reuse across sessions
 *        (reuses an unseen cached dynamic word ~1 out of 3 turns when available, and discovers
 *         new words via `/api/alif-live/select-word` on the other turns).
 *     2. Once a word is selected, resolves BOTH its SVG illustration and its audio independently
 *        via `resolveResourcesForWord` strictly following:
 *          Static build-time resource → Persistent dynamic cache → On-the-fly Gemini generation.
 *     3. Automatically falls back to the static local bank on any network/quota/service error.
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
    mode = getAudioMode(),
    signal,
  } = options;

  const seen = getSessionSeenWords(scope);
  const staticPool = filterPoolForPurpose(
    getStaticWordsForLetter(letter, manifest),
    purpose,
    maxBaseLetters
  );

  const pickStatic = (): AlifWordEntry | null => {
    const next = pickNextLocalWord(staticPool, currentArabicWord, seen);
    if (next) {
      seen.add(normalizeArabicKey(next.arabicWord));
    }
    return next;
  };

  // Strict offline MP3 mode: 100% static build-time resources, zero network calls, zero cache dependency
  if (mode === 'mp3') {
    return {
      word: pickStatic(),
      usedFallback: false,
      visualOrigin: 'static',
      audioOrigin: 'static',
    };
  }

  // Offline or cooldown: seamless fallback to static local MP3 bank
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    markLiveFallbackToMp3('Appareil hors connexion');
    return {
      word: pickStatic(),
      usedFallback: true,
      visualOrigin: 'static',
      audioOrigin: 'static',
    };
  }

  if (Date.now() < sharedLiveCooldownUntil) {
    markLiveFallbackToMp3('Repli temporaire actif');
    return {
      word: pickStatic(),
      usedFallback: true,
      visualOrigin: 'static',
      audioOrigin: 'static',
    };
  }

  const turnCount = (liveTurnCountByScope.get(scope) ?? 0) + 1;
  liveTurnCountByScope.set(scope, turnCount);

  // Periodically reuse an unseen word from the persistent dynamic cache (e.g. after app restart)
  // while keeping 2 out of 3 turns discovering brand-new words via Gemini.
  const currentNorm = currentArabicWord ? normalizeArabicKey(currentArabicWord) : '';
  if (turnCount % 3 === 0) {
    try {
      const cachedDynamicWords = await getCachedDynamicWordsForLetter(letter.id);
      const unseenCached = cachedDynamicWords.filter((w) => {
        if (w.normalizedArabic === currentNorm || seen.has(w.normalizedArabic)) return false;
        if (typeof maxBaseLetters === 'number') {
          const len = extractBaseArabicLetters(w.arabicWord).length;
          if (len < 3 || len > maxBaseLetters) return false;
        }
        return true;
      });
      if (unseenCached.length > 0 && !signal?.aborted) {
        const pickedCached = unseenCached[Math.floor(Math.random() * unseenCached.length)];
        const resolved = await resolveResourcesForWord({
          letter,
          arabicWord: pickedCached.arabicWord,
          french: pickedCached.french,
          manifest,
          suggestedVisualToken: pickedCached.visualToken,
          mode,
          signal,
          persistWordMetadata: false,
        });
        if (resolved && !signal?.aborted) {
          seen.add(normalizeArabicKey(resolved.entry.arabicWord));
          return {
            word: resolved.entry,
            usedFallback: false,
            visualOrigin: resolved.visualOrigin,
            audioOrigin: resolved.audioOrigin,
          };
        }
      }
    } catch {
      // Ignore cache lookup errors and proceed to online word selection
    }
  }

  // Online word discovery (unrestricted vocabulary): select word first, then resolve SVG & audio
  const controller = new AbortController();
  const unregisterController = registerGenerationController(controller);
  const onExternalAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      unregisterController();
      return { word: null, usedFallback: false };
    }
    signal.addEventListener('abort', onExternalAbort, { once: true });
  }
  const timeoutId = window.setTimeout(() => controller.abort(), SELECT_WORD_TIMEOUT_MS);

  try {
    const excludeList = Array.from(seen);
    if (currentArabicWord) excludeList.push(currentArabicWord);

    let payload: ServerSelectWordPayload;
    if (isFirebaseAiConfigured()) {
      const fbWord = await selectDynamicWordViaFirebaseAi({
        letter,
        excludeWords: excludeList.slice(-45),
        excludeNormalized: seen,
        purpose,
        maxBaseLetters,
        signal: controller.signal,
      });
      payload = {
        arabicWord: fbWord.arabicWord,
        french: fbWord.french,
        suggestedVisualToken: fbWord.suggestedVisualToken,
        visual: fbWord.visual,
      };
    } else {
      const res = await fetch(resolveLiveApiUrl('/api/alif-live/select-word'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Alif-Client-Id': getOrCreateInstallationId(),
        },
        body: JSON.stringify({
          letterId: letter.id,
          purpose,
          maxBaseLetters,
          excludeWords: excludeList.slice(-45),
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        sharedLiveCooldownUntil = Date.now() + LIVE_FALLBACK_COOLDOWN_MS;
        throw new Error(`HTTP ${res.status}`);
      }

      payload = (await res.json()) as ServerSelectWordPayload;
    }

    if (controller.signal.aborted) {
      return { word: null, usedFallback: false };
    }

    const validation = validateDynamicArabicWord(
      payload.arabicWord,
      payload.french,
      letter.letter
    );
    if (!validation.valid) {
      throw new Error(validation.reason);
    }

    if (typeof maxBaseLetters === 'number') {
      const baseLen = extractBaseArabicLetters(validation.arabicWord).length;
      if (baseLen < 3 || baseLen > maxBaseLetters) {
        throw new Error('Longueur de mot hors contrainte exercice');
      }
    }

    const suggestedVisualToken =
      typeof payload.suggestedVisualToken === 'string'
        ? payload.suggestedVisualToken
        : payload.visual?.type && payload.visual?.id
        ? `${payload.visual.type}:${payload.visual.id}`
        : undefined;

    // Resolve SVG and Audio independently: Static → Persistent Dynamic Cache → On-the-fly Gemini
    const resolved = await resolveResourcesForWord({
      letter,
      arabicWord: validation.arabicWord,
      french: validation.french,
      manifest,
      suggestedVisualToken,
      mode,
      signal: controller.signal,
      persistWordMetadata: true,
    });

    if (controller.signal.aborted || signal?.aborted) {
      return { word: null, usedFallback: false };
    }

    if (!resolved) {
      throw new Error('Impossible de résoudre les ressources du mot');
    }

    markLiveAvailable();
    seen.add(normalizeArabicKey(resolved.entry.arabicWord));
    return {
      word: resolved.entry,
      usedFallback: false,
      visualOrigin: resolved.visualOrigin,
      audioOrigin: resolved.audioOrigin,
    };
  } catch (err) {
    if (signal?.aborted) {
      return { word: null, usedFallback: false };
    }
    sharedLiveCooldownUntil = Date.now() + LIVE_FALLBACK_COOLDOWN_MS;
    const category = classifyFirebaseError(err);
    const reason = getFallbackReasonForError(err, controller.signal.aborted);
    logOfflineFallback('fetchNextPedagogicalWord', reason, category);
    markLiveFallbackToMp3(reason);
    return {
      word: pickStatic(),
      usedFallback: true,
      visualOrigin: 'static',
      audioOrigin: 'static',
    };
  } finally {
    window.clearTimeout(timeoutId);
    unregisterController();
    if (signal) {
      signal.removeEventListener('abort', onExternalAbort);
    }
  }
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

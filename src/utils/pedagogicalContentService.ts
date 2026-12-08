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
  canAttemptOnlineRequest,
  getAudioMode,
  markLiveAvailable,
  markLiveFallbackToMp3,
  reportAuthFailure,
  reportDailyQuotaExhausted,
  reportTemporaryOnlineFailure,
  resolveLiveApiUrl,
} from './audioModeConfig';
import {
  getCachedDynamicWordsForLetter,
  getOrCreateInstallationId,
  registerGenerationController,
} from './dynamicCacheService';
import {
  EffectiveContentSource,
  classifyFirebaseError,
  getAudioTransportStatus,
  getFallbackReasonForError,
  isFirebaseAiConfigured,
  logContentResolution,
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

interface ServerSelectWordPayload {
  arabicWord?: unknown;
  french?: unknown;
  suggestedVisualToken?: unknown;
  visual?: { type?: string; id?: string };
  modelUsed?: string;
}

// Shared session-wide anti-repetition tracking & in-flight deduplication per activity scope
const sessionSeenByScope = new Map<string, Set<string>>();
const liveTurnCountByScope = new Map<string, number>();
const inFlightWordFetchByScope = new Map<string, Promise<FetchNextWordResult>>();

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
  // Handled centrally by audioModeConfig operational state
}

/**
 * Plays a pedagogical word entry:
 * - Static MP3 words (`source === 'mp3'`) ALWAYS play directly from the embedded static pack (0 network).
 * - Dynamic Live words (`source === 'gemini-live'`) play from their cached Blob ObjectURL,
 *   with silent per-action fallback to a local static MP3 if playback fails (without turning off online mode).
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
        logOfflineFallback(
          'playPedagogicalWord',
          'Lecture audio dynamique impossible pour cette action — secours MP3 local',
          'unknown',
          'Préférence en ligne conservée'
        );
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
  wordSource?: EffectiveContentSource;
  visualSource?: EffectiveContentSource;
  audioSource?: EffectiveContentSource;
}

/**
 * Shared dynamic pedagogical content provider:
 *
 * - Strictly respects manual offline mode (`mode === 'mp3'`): 100% static build-time resources,
 *   zero network calls, zero cache dependency.
 * - In online mode (`mode === 'gemini-live'`):
 *     1. Checks operational gate (`canAttemptOnlineRequest`) which auto-recovers expired backoffs
 *        and respects daily quota suspension without altering the user's persistent preference.
 *     2. Deduplicates concurrent in-flight requests per scope to avoid unnecessary bursts.
 *     3. Uses independent timeouts for word selection vs SVG/Audio resolution.
 *     4. On a punctual failure (or when dynamic audio transports are unavailable for a word),
 *        falls back to local static resources for THAT action without disabling online mode.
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

  const pickStatic = (logContext?: string): AlifWordEntry | null => {
    const next = pickNextLocalWord(staticPool, currentArabicWord, seen);
    if (next) {
      seen.add(normalizeArabicKey(next.arabicWord));
      if (logContext) {
        logContentResolution({
          context: logContext,
          wordSource: 'static',
          visualSource: 'static',
          audioSource: 'static',
        });
      }
    }
    return next;
  };

  // Strict manual offline MP3 mode: 100% static build-time resources, zero network calls
  if (mode === 'mp3') {
    return {
      word: pickStatic(),
      usedFallback: false,
      visualOrigin: 'static',
      audioOrigin: 'static',
      wordSource: 'static',
      visualSource: 'static',
      audioSource: 'static',
    };
  }

  // Check operational gate (handles offline, temporary backoff auto-recovery, and daily quota suspension)
  const gate = canAttemptOnlineRequest(mode);
  if (!gate.allowed) {
    logOfflineFallback(
      `fetchNextPedagogicalWord:${scope}`,
      gate.reason || 'Mode local temporaire actif',
      undefined,
      gate.recoveryCondition,
      gate.retryAt
    );
    return {
      word: pickStatic(`fallback:${letter.id}`),
      usedFallback: true,
      visualOrigin: 'static',
      audioOrigin: 'static',
      wordSource: 'static',
      visualSource: 'static',
      audioSource: 'static',
    };
  }

  // Prevent simultaneous duplicate requests for the same activity scope
  const dedupKey = `${scope}:${letter.id}:${purpose}`;
  const existingTask = inFlightWordFetchByScope.get(dedupKey);
  if (existingTask) {
    return existingTask;
  }

  const runFetch = async (): Promise<FetchNextWordResult> => {
    const turnCount = (liveTurnCountByScope.get(scope) ?? 0) + 1;
    liveTurnCountByScope.set(scope, turnCount);

    // Periodically reuse an unseen word from the persistent dynamic cache (0 API calls)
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
            wordSource: 'cache',
          });
          if (resolved && !signal?.aborted) {
            seen.add(normalizeArabicKey(resolved.entry.arabicWord));
            return {
              word: resolved.entry,
              usedFallback: false,
              visualOrigin: resolved.visualOrigin,
              audioOrigin: resolved.audioOrigin,
              wordSource: 'cache',
              visualSource: resolved.visualSource,
              audioSource: resolved.audioSource,
            };
          }
        }
      } catch {
        // Ignore cache lookup errors and proceed to online word selection
      }
    }

    // Phase 1: Word selection with its own dedicated timeout (does NOT abort Phase 2 SVG/Audio)
    const selectController = new AbortController();
    const unregisterSelect = registerGenerationController(selectController);
    const onExternalAbort = () => selectController.abort();
    if (signal) {
      if (signal.aborted) {
        unregisterSelect();
        return { word: null, usedFallback: false };
      }
      signal.addEventListener('abort', onExternalAbort, { once: true });
    }
    const selectTimeoutId = window.setTimeout(
      () => selectController.abort(),
      SELECT_WORD_TIMEOUT_MS
    );

    let payload: ServerSelectWordPayload;
    try {
      const excludeList = Array.from(seen);
      if (currentArabicWord) excludeList.push(currentArabicWord);

      if (isFirebaseAiConfigured()) {
        const fbWord = await selectDynamicWordViaFirebaseAi({
          letter,
          excludeWords: excludeList.slice(-45),
          excludeNormalized: seen,
          purpose,
          maxBaseLetters,
          signal: selectController.signal,
        });
        payload = {
          arabicWord: fbWord.arabicWord,
          french: fbWord.french,
          suggestedVisualToken: fbWord.suggestedVisualToken,
          visual: fbWord.visual,
          modelUsed: fbWord.modelUsed,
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
          signal: selectController.signal,
        });

        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }

        payload = (await res.json()) as ServerSelectWordPayload;
      }
    } catch (err) {
      if (signal?.aborted) {
        return { word: null, usedFallback: false };
      }
      const category = classifyFirebaseError(err);
      const timedOut = selectController.signal.aborted && !signal?.aborted;
      const reason = getFallbackReasonForError(err, timedOut);

      if (category === 'quota-daily') {
        reportDailyQuotaExhausted(reason, `selectWord:${scope}`);
      } else if (category === 'auth') {
        reportAuthFailure(reason, `selectWord:${scope}`);
      } else if (category === 'quota-rate' || category === 'network' || timedOut) {
        reportTemporaryOnlineFailure(reason, {
          category: timedOut ? 'network' : category,
          context: `selectWord:${scope}`,
        });
      } else {
        // Punctual validation/model response issue: use local resource for THIS action only
        logOfflineFallback(
          `selectWord:${scope}`,
          reason,
          category,
          'Repli ponctuel pour cette action — mode en ligne maintenu'
        );
      }

      return {
        word: pickStatic(`fallback:${letter.id}`),
        usedFallback: true,
        visualOrigin: 'static',
        audioOrigin: 'static',
        wordSource: 'static',
        visualSource: 'static',
        audioSource: 'static',
      };
    } finally {
      window.clearTimeout(selectTimeoutId);
      unregisterSelect();
      if (signal) {
        signal.removeEventListener('abort', onExternalAbort);
      }
    }

    if (signal?.aborted) {
      return { word: null, usedFallback: false };
    }

    // Validate selected word
    const validation = validateDynamicArabicWord(
      payload.arabicWord,
      payload.french,
      letter.letter
    );
    if (!validation.valid) {
      logOfflineFallback(
        `validateWord:${scope}`,
        validation.reason,
        'unknown',
        'Repli ponctuel pour cette action — mode en ligne maintenu'
      );
      return {
        word: pickStatic(`fallback:${letter.id}`),
        usedFallback: true,
        visualOrigin: 'static',
        audioOrigin: 'static',
        wordSource: 'static',
        visualSource: 'static',
        audioSource: 'static',
      };
    }

    if (typeof maxBaseLetters === 'number') {
      const baseLen = extractBaseArabicLetters(validation.arabicWord).length;
      if (baseLen < 3 || baseLen > maxBaseLetters) {
        return {
          word: pickStatic(`fallback:${letter.id}`),
          usedFallback: true,
          visualOrigin: 'static',
          audioOrigin: 'static',
          wordSource: 'static',
          visualSource: 'static',
          audioSource: 'static',
        };
      }
    }

    const suggestedVisualToken =
      typeof payload.suggestedVisualToken === 'string'
        ? payload.suggestedVisualToken
        : payload.visual?.type && payload.visual?.id
        ? `${payload.visual.type}:${payload.visual.id}`
        : undefined;

    // Phase 2: Resolve SVG & Audio independently (each has its own 15s timeout)
    const resolved = await resolveResourcesForWord({
      letter,
      arabicWord: validation.arabicWord,
      french: validation.french,
      manifest,
      suggestedVisualToken,
      mode,
      signal,
      persistWordMetadata: true,
      wordSource: 'gemini-text',
      modelUsed: payload.modelUsed,
    });

    if (signal?.aborted) {
      return { word: null, usedFallback: false };
    }

    if (!resolved) {
      // Gemini text succeeded, but audio could not be synthesized (e.g., Live WebSocket
      // incompatible + TTS HTTPS unavailable on Spark and word not in static MP3s).
      // Use a static local word with native MP3 for THIS action without disabling online mode!
      const transport = getAudioTransportStatus();
      const reason =
        transport.liveWebSocket === 'incompatible' && transport.httpsTts !== 'available'
          ? 'Audio dynamique indisponible (Live WebSocket incompatible, TTS HTTPS indisponible) — secours MP3 pour cette action'
          : 'Audio dynamique indisponible pour ce mot — secours MP3 pour cette action';

      logOfflineFallback(
        `resolveAudio:${scope}`,
        reason,
        undefined,
        'Préférence en ligne maintenue — les mots statiques/en cache restent actifs'
      );

      // Do NOT downgrade operational status globally when Gemini text itself is healthy
      if (!isFirebaseAiConfigured()) {
        markLiveFallbackToMp3('Audio Live indisponible', 'unknown', `resolveAudio:${scope}`);
      }

      return {
        word: pickStatic(`fallback:${letter.id}`),
        usedFallback: true,
        visualOrigin: 'static',
        audioOrigin: 'static',
        wordSource: 'static',
        visualSource: 'static',
        audioSource: 'static',
      };
    }

    markLiveAvailable();
    seen.add(normalizeArabicKey(resolved.entry.arabicWord));
    return {
      word: resolved.entry,
      usedFallback: false,
      visualOrigin: resolved.visualOrigin,
      audioOrigin: resolved.audioOrigin,
      wordSource: 'gemini-text',
      visualSource: resolved.visualSource,
      audioSource: resolved.audioSource,
    };
  };

  const task = runFetch().finally(() => {
    inFlightWordFetchByScope.delete(dedupKey);
  });
  inFlightWordFetchByScope.set(dedupKey, task);
  return task;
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

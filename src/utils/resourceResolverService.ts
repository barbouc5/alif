import { ArabicLetter, IllustrationId } from '../data/arabicCurriculum';
import { AudioManifest } from './audioInventory';
import { AlifVisualKind, AlifWordEntry, normalizeArabicKey } from './alifWordBank';
import {
  AudioMode,
  canAttemptOnlineRequest,
  getAudioConfigSnapshot,
  getAudioMode,
  markLiveFallbackToMp3,
  reportAuthFailure,
  reportDailyQuotaExhausted,
  resolveLiveApiUrl,
  subscribeAudioConfig,
} from './audioModeConfig';
import { DottedOutlineGeometry, sanitizeDynamicOutline } from './drawingOutlineShapes';
import {
  buildDynamicAudioId,
  buildDynamicSvgId,
  getCacheEpoch,
  getCachedDynamicAudio,
  getCachedDynamicSvg,
  getOrCreateInstallationId,
  isDynamicCacheLimitReached,
  putCachedDynamicAudio,
  putCachedDynamicSvg,
  putCachedDynamicWord,
  registerGenerationController,
} from './dynamicCacheService';
import {
  EffectiveContentSource,
  classifyFirebaseError,
  generateDynamicAudioViaFirebaseAi,
  generateDynamicSvgViaFirebaseAi,
  getAudioTransportStatus,
  getFallbackReasonForError,
  isFirebaseAiConfigured,
  logContentResolution,
} from './firebaseAiService';
import {
  findStaticAudioForWord,
  findStaticVisualForWord,
  formatVisualToken,
} from './staticResourceService';

/**
 * Unified Pedagogical Resource Resolver Service.
 *
 * Enforces the mandatory priority order for EVERY resource across ALL pages:
 *   1. Static build-time resource (embedded in bundle / APK — 0 API calls)
 *   2. Persistent dynamic local cache (IndexedDB `alif_dynamic_cache_v1` — 0 API calls)
 *   3. On-the-fly Gemini generation (online mode only) → validated → cached locally
 *
 * Deduplicates concurrent in-flight generations for the same SVG or audio key and reports
 * exact effective sources (`static`, `cache`, `gemini-text`, `gemini-live`, `gemini-tts-https`).
 */

export type ResourceOrigin = 'static' | 'cache' | 'generated' | 'static-fallback';

export interface ResolvedVisualResult {
  visual: AlifVisualKind;
  customOutline?: DottedOutlineGeometry;
  origin: ResourceOrigin;
  contentSource: EffectiveContentSource | 'none';
  visualToken?: string;
}

export interface ResolvedAudioResult {
  source: 'mp3' | 'gemini-live';
  canonicalArabicWord: string;
  audioUrl?: string;
  audioByteLength?: number;
  origin: ResourceOrigin;
  contentSource: EffectiveContentSource;
  modelUsed?: string;
}

export interface ResolvedWordBundle {
  entry: AlifWordEntry;
  visualOrigin: ResourceOrigin;
  audioOrigin: ResourceOrigin;
  visualSource: EffectiveContentSource | 'none';
  audioSource: EffectiveContentSource | 'none';
}

export interface ResolveResourceCallbacks {
  generateSvg?: (params: {
    arabicWord: string;
    french: string;
    signal: AbortSignal;
  }) => Promise<unknown>;
  generateAudio?: (params: {
    arabicWord: string;
    signal: AbortSignal;
  }) => Promise<{
    audioBase64: string;
    mimeType?: string;
    voice?: string;
    source?: 'gemini-live' | 'gemini-tts-https';
    modelUsed?: string;
  } | null>;
}

const SVG_GEN_TIMEOUT_MS = 15_000;
const AUDIO_GEN_TIMEOUT_MS = 28_000;

// In-flight deduplication maps keyed by stable deterministic IDs
const inFlightSvgMap = new Map<string, Promise<ResolvedVisualResult>>();
export type AudioUnavailableReason = 'missing' | 'offline' | 'quota' | 'temporary';
type AudioOutcome = { audio: ResolvedAudioResult } | { reason: AudioUnavailableReason };
const inFlightAudioMap = new Map<string, Promise<AudioOutcome>>();
const audioRetryAfter = new Map<string, { until: number; reason: AudioUnavailableReason }>();

function handleOnlineResourceError(err: unknown, context: string): void {
  const category = classifyFirebaseError(err);
  if (category === 'aborted') return;
  const reason = getFallbackReasonForError(err);

  if (category === 'quota-daily') {
    reportDailyQuotaExhausted(reason, context);
  } else if (category === 'auth') {
    reportAuthFailure(reason, context);
  } else if (category === 'quota-rate') {
    markLiveFallbackToMp3(reason, 'quota-rate', context);
  }
}

async function defaultFetchDynamicSvg(params: {
  arabicWord: string;
  french: string;
  signal: AbortSignal;
}): Promise<unknown> {
  if (isFirebaseAiConfigured()) {
    try {
      return await generateDynamicSvgViaFirebaseAi({
        arabicWord: params.arabicWord,
        french: params.french,
        signal: params.signal,
      });
    } catch (err) {
      handleOnlineResourceError(err, 'resolveWordVisual');
      throw err;
    }
  }

  const res = await fetch(resolveLiveApiUrl('/api/alif-live/svg'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Alif-Client-Id': getOrCreateInstallationId(),
    },
    body: JSON.stringify({
      arabicWord: params.arabicWord,
      french: params.french,
    }),
    signal: params.signal,
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const data = (await res.json()) as { outline?: unknown };
  return data.outline;
}

async function defaultFetchDynamicAudio(params: {
  arabicWord: string;
  signal: AbortSignal;
}): Promise<{
  audioBase64: string;
  mimeType?: string;
  voice?: string;
  source?: 'gemini-live' | 'gemini-tts-https';
  modelUsed?: string;
} | null> {
  if (isFirebaseAiConfigured()) {
    // Audio transport errors are tracked independently in firebaseAiService per-service circuits
    // and must NEVER degrade Gemini Text or flip the global mode into fallback.
    return await generateDynamicAudioViaFirebaseAi({
      arabicWord: params.arabicWord,
      signal: params.signal,
    });
  }

  const res = await fetch(resolveLiveApiUrl('/api/alif-live/audio'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Alif-Client-Id': getOrCreateInstallationId(),
    },
    body: JSON.stringify({
      arabicWord: params.arabicWord,
    }),
    signal: params.signal,
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const data = (await res.json()) as {
    audioBase64?: unknown;
    mimeType?: unknown;
    voice?: unknown;
  };
  if (typeof data.audioBase64 !== 'string' || data.audioBase64.length < 100) {
    return null;
  }
  return {
    audioBase64: data.audioBase64,
    mimeType: typeof data.mimeType === 'string' ? data.mimeType : 'audio/wav',
    voice: typeof data.voice === 'string' ? data.voice : 'Kore',
    source: 'gemini-live',
  };
}

/**
 * Resolves the SVG illustration / dotted outline for a word following strict priority:
 *   1. Static local SVG (compiled into bundle)
 *   2. Persistent dynamic SVG cache (IndexedDB)
 *   3. On-the-fly Gemini SVG generation (online mode only) -> sanitize -> persist in cache
 */
export async function resolveWordVisual(params: {
  arabicWord: string;
  french: string;
  fallbackIllustrationId: IllustrationId;
  suggestedVisualToken?: unknown;
  inlineOutline?: unknown;
  mode?: AudioMode;
  signal?: AbortSignal;
  callbacks?: ResolveResourceCallbacks;
}): Promise<ResolvedVisualResult> {
  const {
    arabicWord,
    french,
    fallbackIllustrationId,
    suggestedVisualToken,
    inlineOutline,
    mode = getAudioMode(),
    signal,
    callbacks,
  } = params;

  const fallbackVisual: AlifVisualKind = { type: 'story', id: fallbackIllustrationId };
  const fallback = { visual: fallbackVisual, origin: 'static-fallback', contentSource: 'none' } as const;

  // Priority 1: Static compiled SVG illustration (NEVER calls Gemini)
  const staticMatch = findStaticVisualForWord(arabicWord, suggestedVisualToken);
  if (staticMatch) {
    return {
      visual: staticMatch.visual,
      origin: 'static',
      contentSource: 'static',
      visualToken: staticMatch.token,
    };
  }

  // Priority 2: Persistent dynamic SVG cache (NEVER calls Gemini)
  if (mode === 'mp3' || signal?.aborted) return fallback;
  const cachedSvg = await getCachedDynamicSvg(arabicWord);
  if (signal?.aborted) return fallback;
  if (cachedSvg) {
    return {
      visual: fallbackVisual,
      customOutline: cachedSvg.outline,
      origin: 'cache',
      contentSource: 'cache',
    };
  }

  // Priority 3: On-the-fly generation (ONLY when online mode is preferred & gate allows)
  const gate = canAttemptOnlineRequest(mode);
  if (!gate.allowed || signal?.aborted) {
    return {
      visual: fallbackVisual,
      origin: 'static-fallback',
      contentSource: 'none',
    };
  }

  const epochAtStart = getCacheEpoch();

  if (inlineOutline) {
    const safeInline = sanitizeDynamicOutline(inlineOutline);
    if (safeInline) {
      await putCachedDynamicSvg({
        arabicWord,
        french,
        outline: safeInline,
        expectedEpoch: epochAtStart,
      });
      return {
        visual: fallbackVisual,
        customOutline: safeInline,
        origin: 'generated',
        contentSource: 'gemini-text',
      };
    }
  }

  const dedupKey = buildDynamicSvgId(arabicWord);
  const existingInFlight = inFlightSvgMap.get(dedupKey);
  if (existingInFlight) {
    return existingInFlight;
  }

  const task = (async (): Promise<ResolvedVisualResult> => {
    const controller = new AbortController();
    const unregister = registerGenerationController(controller);
    const onExternalAbort = () => controller.abort();
    if (signal) {
      if (signal.aborted) {
        unregister();
        return { visual: fallbackVisual, origin: 'static-fallback', contentSource: 'none' };
      }
      signal.addEventListener('abort', onExternalAbort, { once: true });
    }
    const timer = setTimeout(() => controller.abort(), SVG_GEN_TIMEOUT_MS);

    try {
      const fetcher = callbacks?.generateSvg ?? defaultFetchDynamicSvg;
      const rawOutline = await fetcher({
        arabicWord,
        french,
        signal: controller.signal,
      });

      const safeOutline = sanitizeDynamicOutline(rawOutline);
      if (controller.signal.aborted || !safeOutline) {
        return { visual: fallbackVisual, origin: 'static-fallback', contentSource: 'none' };
      }

      await putCachedDynamicSvg({
        arabicWord,
        french,
        outline: safeOutline,
        expectedEpoch: epochAtStart,
      });

      return {
        visual: fallbackVisual,
        customOutline: safeOutline,
        origin: 'generated',
        contentSource: 'gemini-text',
      };
    } catch {
      return { visual: fallbackVisual, origin: 'static-fallback', contentSource: 'none' };
    } finally {
      clearTimeout(timer);
      unregister();
      if (signal) signal.removeEventListener('abort', onExternalAbort);
      inFlightSvgMap.delete(dedupKey);
    }
  })();

  inFlightSvgMap.set(dedupKey, task);
  return task;
}

/**
 * Resolves the pronunciation audio for a word following strict priority:
 *   1. Static production MP3 in manifest.json (0 API calls)
 *   2. Persistent dynamic audio cache in IndexedDB (0 API calls)
 *   3. On-the-fly Gemini Kore audio generation (Live WebSocket if compatible -> TTS HTTPS)
 *      -> validate -> persist in cache
 */
export async function resolveWordAudio(params: {
  arabicWord: string;
  manifest: AudioManifest | null;
  mode?: AudioMode;
  signal?: AbortSignal;
  callbacks?: ResolveResourceCallbacks;
  onPending?: () => void;
  onUnavailable?: (reason: AudioUnavailableReason) => void;
}): Promise<ResolvedAudioResult | null> {
  const { arabicWord, manifest, mode = getAudioMode(), signal, callbacks } = params;
  const unavailable = (reason: AudioUnavailableReason) => {
    if (!signal?.aborted) params.onUnavailable?.(reason);
    return null;
  };
  const staticAudio = findStaticAudioForWord(arabicWord, manifest);
  if (staticAudio) {
    return {
      source: 'mp3',
      canonicalArabicWord: staticAudio.canonicalWordText,
      audioByteLength: staticAudio.entry.bytes,
      origin: 'static',
      contentSource: 'static',
    };
  }
  if (signal?.aborted) return null;
  if (mode === 'mp3') return unavailable('missing');
  const cached = await readDynamicAudio(arabicWord).catch(() => null);
  if (signal?.aborted) return null;
  if (cached) return cached;
  if (getAudioMode() === 'mp3') return unavailable('missing');
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return unavailable('offline');

  const key = buildDynamicAudioId(arabicWord);
  let pending = inFlightAudioMap.get(key);
  if (!pending) {
    for (const [id, retry] of audioRetryAfter) {
      if (retry.until <= Date.now()) audioRetryAfter.delete(id);
    }
    const retry = audioRetryAfter.get(key);
    if (retry) return unavailable(retry.reason);
    if (isDynamicCacheLimitReached()) return unavailable('temporary');
    pending = requestDynamicAudio(key, arabicWord, callbacks?.generateAudio);
    inFlightAudioMap.set(key, pending);
    void pending.then((outcome) => {
      inFlightAudioMap.delete(key);
      if ('reason' in outcome && outcome.reason !== 'offline') {
        audioRetryAfter.set(key, { until: Date.now() + 2500, reason: outcome.reason });
      }
    });
  }

  params.onPending?.();
  // Cancelling playback (another tap, a new number or navigation) only detaches the listener.
  const outcome = await waitForAudio(pending, signal);
  if (!outcome || signal?.aborted || getAudioMode() !== 'gemini-live') return null;
  return 'audio' in outcome ? outcome.audio : unavailable(outcome.reason);
}

async function readDynamicAudio(arabicWord: string): Promise<ResolvedAudioResult | null> {
  const cached = await getCachedDynamicAudio(arabicWord);
  return cached && {
    source: 'gemini-live',
    canonicalArabicWord: cached.record.arabicWord,
    audioUrl: cached.objectUrl,
    audioByteLength: cached.record.byteLength,
    origin: 'cache',
    contentSource: 'cache',
  };
}

function currentAudioFailure(): AudioUnavailableReason {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'offline';
  const { httpsTts } = getAudioTransportStatus();
  if (getAudioConfigSnapshot().operationalState === 'daily_quota_suspended' ||
      httpsTts === 'daily-quota') return 'quota';
  return 'temporary';
}

function waitForAudio(task: Promise<AudioOutcome>, signal?: AbortSignal): Promise<AudioOutcome | null> {
  if (signal?.aborted) return Promise.resolve(null);
  return new Promise((resolve) => {
    const finish = (value: AudioOutcome | null) => {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', cancel);
      resolve(value);
    };
    const cancel = () => finish(null);
    const timeout = setTimeout(() => finish({ reason: currentAudioFailure() }), AUDIO_GEN_TIMEOUT_MS);
    signal?.addEventListener('abort', cancel, { once: true });
    void task.then(finish);
  });
}

async function requestDynamicAudio(
  key: string,
  arabicWord: string,
  fetcher = defaultFetchDynamicAudio,
): Promise<AudioOutcome> {
  const controller = new AbortController();
  const unregister = registerGenerationController(controller);
  const epoch = getCacheEpoch();
  const onOffline = () => controller.abort();
  const unsubscribe = subscribeAudioConfig(() => {
    if (getAudioMode() !== 'gemini-live') controller.abort();
  });
  if (typeof window !== 'undefined') window.addEventListener?.('offline', onOffline);
  const timeout = setTimeout(() => controller.abort(), AUDIO_GEN_TIMEOUT_MS);

  const generate = async (): Promise<AudioOutcome> => {
    const cached = await readDynamicAudio(arabicWord);
    if (cached) return { audio: cached };
    if (controller.signal.aborted || getAudioMode() !== 'gemini-live' ||
        !canAttemptOnlineRequest().allowed || isDynamicCacheLimitReached()) {
      return { reason: currentAudioFailure() };
    }
    if (isFirebaseAiConfigured()) {
      const { httpsTts, liveWebSocket } = getAudioTransportStatus();
      if (httpsTts !== 'available' && liveWebSocket !== 'available') return { reason: currentAudioFailure() };
    }
    const generated = await fetcher({ arabicWord, signal: controller.signal });
    if (controller.signal.aborted || !generated || typeof generated.audioBase64 !== 'string') {
      return { reason: currentAudioFailure() };
    }
    const stored = await putCachedDynamicAudio({
      arabicWord, audioBase64: generated.audioBase64, mimeType: generated.mimeType || 'audio/wav',
      voice: generated.voice || 'Kore', expectedEpoch: epoch,
    });
    if (!stored) return { reason: 'temporary' };
    return { audio: {
      source: 'gemini-live', canonicalArabicWord: stored.record.arabicWord, audioUrl: stored.objectUrl,
      audioByteLength: stored.record.byteLength, origin: 'generated',
      contentSource: generated.source ?? 'gemini-tts-https', modelUsed: generated.modelUsed,
    } };
  };

  try {
    const locks = globalThis.navigator?.locks;
    if (!locks) {
      // Browsers without origin-wide locks can still play cached audio.
      return typeof document === 'undefined' ? await generate() : { reason: 'temporary' };
    }
    const lockName = `alif/${key}`;
    const leader = await locks.request(lockName, { ifAvailable: true }, (lock) => lock ? generate() : null);
    if (leader) return leader;
    // Followers wait for publication and never generate as part of this request, even if the leader fails.
    return await locks.request(lockName, { signal: controller.signal }, async () => {
      const cached = await readDynamicAudio(arabicWord);
      return cached ? { audio: cached } : { reason: currentAudioFailure() };
    });
  } catch (error) {
    const category = classifyFirebaseError(error);
    return { reason: category === 'quota-daily' || category === 'quota-rate' ? 'quota' : currentAudioFailure() };
  } finally {
    clearTimeout(timeout);
    unregister();
    unsubscribe();
    if (typeof window !== 'undefined') window.removeEventListener?.('offline', onOffline);
  }
}

/**
 * Resolves BOTH visual (SVG) and audio resources for a selected Arabic word in parallel,
 * strictly respecting Static → Dynamic Cache → On-the-fly Generation independently for each asset.
 */
export async function resolveResourcesForWord(params: {
  letter: ArabicLetter;
  arabicWord: string;
  french: string;
  manifest: AudioManifest | null;
  suggestedVisualToken?: unknown;
  inlineOutline?: unknown;
  mode?: AudioMode;
  signal?: AbortSignal;
  persistWordMetadata?: boolean;
  allowWithoutAudio?: boolean;
  wordSource?: EffectiveContentSource;
  modelUsed?: string;
  callbacks?: ResolveResourceCallbacks;
}): Promise<ResolvedWordBundle | null> {
  const {
    letter,
    arabicWord,
    french,
    manifest,
    suggestedVisualToken,
    inlineOutline,
    mode = getAudioMode(),
    signal,
    persistWordMetadata = true,
    allowWithoutAudio = true,
    wordSource = 'gemini-text',
    modelUsed,
    callbacks,
  } = params;

  const epochAtStart = getCacheEpoch();

  const [visualResult, audioResult] = await Promise.all([
    resolveWordVisual({
      arabicWord,
      french,
      fallbackIllustrationId: letter.illustrationId,
      suggestedVisualToken,
      inlineOutline,
      mode,
      signal,
      callbacks,
    }),
    resolveWordAudio({
      arabicWord,
      manifest,
      mode,
      signal,
      callbacks,
    }),
  ]);

  // Always preserve the validated dynamic word metadata independently of audio success!
  const isDynamicWord =
    persistWordMetadata &&
    (visualResult.origin !== 'static' || !audioResult || audioResult.origin !== 'static');

  if (isDynamicWord) {
    await putCachedDynamicWord({
      letterId: letter.id,
      arabicWord,
      french,
      visualToken:
        visualResult.origin === 'static' ? formatVisualToken(visualResult.visual) : undefined,
      expectedEpoch: epochAtStart,
    });
  }

  if (!audioResult && !allowWithoutAudio) {
    return null;
  }

  const hasAudio = Boolean(audioResult);
  const hasExactVisual = visualResult.origin !== 'static-fallback';
  const normalizedKey = normalizeArabicKey(arabicWord);
  const entry: AlifWordEntry = {
    id: `${audioResult?.source === 'mp3' ? 'mp3' : 'live'}:${letter.id}:${normalizedKey}`,
    arabicWord:
      audioResult?.source === 'mp3' ? audioResult.canonicalArabicWord : arabicWord,
    french,
    visual: visualResult.visual,
    ...(visualResult.customOutline ? { customOutline: visualResult.customOutline } : {}),
    source: audioResult?.source ?? 'gemini-live',
    ...(audioResult?.audioUrl ? { audioUrl: audioResult.audioUrl } : {}),
    ...(audioResult?.audioByteLength ? { audioByteLength: audioResult.audioByteLength } : {}),
    hasAudio,
    hasExactVisual,
  };

  const resolvedVisualSource: EffectiveContentSource | 'none' =
    visualResult.origin === 'static-fallback' ? 'none' : visualResult.contentSource;
  const resolvedAudioSource: EffectiveContentSource | 'none' =
    audioResult?.contentSource ?? 'none';

  logContentResolution({
    context: `mot:${letter.id}`,
    contentId: entry.id,
    wordSource,
    visualSource: resolvedVisualSource,
    audioSource: resolvedAudioSource,
    model: audioResult?.modelUsed || modelUsed,
    displayedArabicWord: entry.arabicWord,
    displayedFrench: entry.french,
    geminiArabicWord: wordSource === 'gemini-text' ? arabicWord : undefined,
    usedFallback: false,
  });

  return {
    entry,
    visualOrigin: visualResult.origin,
    audioOrigin: audioResult?.origin ?? 'static-fallback',
    visualSource: resolvedVisualSource,
    audioSource: resolvedAudioSource,
  };
}

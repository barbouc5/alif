import {
  ArabicAudioType,
  AudioManifest,
  buildFrenchAudioKey,
  resolveArabicCanonicalKey,
} from './audioInventory';
import { AudioCatalog, createAudioCatalog, mergeAudioManifests } from './audioCatalog';
import { FrenchAudioKey } from '../data/frenchAudioPhrases';

export interface SpeakOptions {
  enabled?: boolean;
  rate?: number;
  pitch?: number;
  style?: ArabicAudioType;
  onEnd?: () => void;
  onError?: (error: AudioPlaybackError) => void;
}

export interface FrenchSpeakOptions {
  enabled?: boolean;
  onEnd?: () => void;
  onError?: (error: AudioPlaybackError) => void;
}

export interface AudioPlaybackError {
  code: 'MANIFEST_LOAD_FAILED' | 'ENTRY_MISSING' | 'FILE_LOAD_FAILED' | 'PLAYBACK_FAILED';
  key: string;
  message: string;
}

export interface AudioPackStatus {
  ready: boolean;
  loading: boolean;
  manifest: AudioManifest | null;
  error: string | null;
}

export const AUDIO_ERROR_EVENT = 'alif-audio-error';

let sharedAudioCtx: AudioContext | null = null;
let manifestCache: AudioManifest | null = null;
let mergedManifestCache: AudioManifest | null = null;
let catalogCache: AudioCatalog | null = null;
let preManifestCatalog: AudioCatalog | null = null;
let manifestPromise: Promise<AudioManifest> | null = null;
const extraManifestCache = new Map<string, AudioManifest>();
const extraManifestPromises = new Map<string, Promise<AudioManifest | null>>();
let activeExtraManifestRefs: readonly string[] = [];
let activeExtraManifestLoadPromise: Promise<AudioManifest> | null = null;
let activeSpeechAudio: HTMLAudioElement | null = null;
let activePlaybackToken = 0;
let lessonPlaybackToken: number | null = null;
let finishCancellableAssetPlayback: (() => void) | undefined;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!sharedAudioCtx) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
  }
  if (sharedAudioCtx && sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Normalizes a workspace-relative public asset reference (e.g. "public/audio/p1-manifest.json"
 * or "visuals/shared/vis_p1_umm.svg") into a clean URL path relative to `BASE_URL`.
 */
export function normalizePublicAssetRef(relativePath: string): string {
  return relativePath.replace(/^\/+/, '').replace(/^public\//, '');
}

export function resolvePublicAssetUrl(relativePath: string): string {
  const cleanRel = normalizePublicAssetRef(relativePath);
  const base =
    typeof import.meta !== 'undefined' &&
    typeof import.meta.env !== 'undefined' &&
    typeof import.meta.env.BASE_URL === 'string'
      ? import.meta.env.BASE_URL
      : '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${cleanRel}`;
}

function emitAudioError(
  err: AudioPlaybackError,
  callback?: (error: AudioPlaybackError) => void
): void {
  console.error(`[AlifAudio] (${err.code}) ${err.key}: ${err.message}`);
  callback?.(err);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<AudioPlaybackError>(AUDIO_ERROR_EVENT, { detail: err }));
  }
}

function rebuildActiveManifestAndCatalog(): void {
  const extras: AudioManifest[] = [];
  for (const ref of activeExtraManifestRefs) {
    const cached = extraManifestCache.get(ref);
    if (cached) {
      extras.push(cached);
    }
  }
  mergedManifestCache =
    extras.length > 0 ? mergeAudioManifests(manifestCache, extras) : manifestCache;
  if (mergedManifestCache) {
    catalogCache = createAudioCatalog(mergedManifestCache);
  }
}

async function fetchExtraAudioManifest(ref: string): Promise<AudioManifest | null> {
  const cleanRef = normalizePublicAssetRef(ref);
  const cached = extraManifestCache.get(cleanRef);
  if (cached) return cached;
  const inflight = extraManifestPromises.get(cleanRef);
  if (inflight) return inflight;

  const url = resolvePublicAssetUrl(cleanRef);
  const promise = fetch(url, { cache: 'default' })
    .then(async (res) => {
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} (${url})`);
      }
      const data = (await res.json()) as AudioManifest;
      if (!data || typeof data.entries !== 'object') {
        throw new Error(`Manifeste audio supplémentaire invalide (${cleanRef}).`);
      }
      extraManifestCache.set(cleanRef, data);
      return data;
    })
    .catch((err) => {
      extraManifestPromises.delete(cleanRef);
      console.warn(`[AlifAudio] Impossible de charger le manifeste supplémentaire "${cleanRef}":`, err);
      return null;
    });

  extraManifestPromises.set(cleanRef, promise);
  return promise;
}

/**
 * Loads the static base audio manifest once per session.
 * Never caches raw MP3 bytes in JS memory to preserve 1 GB RAM on Fire 7 Kids.
 */
export async function loadAudioManifest(forceReload = false): Promise<AudioManifest> {
  if (manifestCache && !forceReload) {
    return manifestCache;
  }
  if (manifestPromise && !forceReload) {
    return manifestPromise;
  }

  const url = resolvePublicAssetUrl('audio/manifest.json');
  manifestPromise = fetch(url, { cache: 'default' })
    .then(async (res) => {
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} (${url})`);
      }
      const data = (await res.json()) as AudioManifest;
      if (!data || typeof data.entries !== 'object') {
        throw new Error('Manifeste audio invalide.');
      }
      manifestCache = data;
      rebuildActiveManifestAndCatalog();
      return data;
    })
    .catch((err) => {
      manifestPromise = null;
      throw err;
    });

  return manifestPromise;
}

/**
 * Loads the base static audio manifest merged with any extra static audio manifests
 * declared in the active curriculum JSON (`resourceRefs.audioManifestPackRefs`).
 * Updates `getLoadedAudioCatalog()` so synchronous playback works immediately for all active words.
 */
export async function loadAudioManifestsWithExtras(
  extraManifestRefs: readonly string[] = []
): Promise<AudioManifest> {
  const normalizedRefs = Array.from(
    new Set(
      extraManifestRefs
        .map((r) => (typeof r === 'string' ? normalizePublicAssetRef(r.trim()) : ''))
        .filter(Boolean)
    )
  );
  activeExtraManifestRefs = normalizedRefs;
  rebuildActiveManifestAndCatalog();

  const task = Promise.all([
    loadAudioManifest(),
    ...normalizedRefs.map((ref) => fetchExtraAudioManifest(ref)),
  ]).then(([base, ...loadedExtras]) => {
    // Only apply if these refs are still the active selection
    if (
      activeExtraManifestRefs.length === normalizedRefs.length &&
      activeExtraManifestRefs.every((r, i) => r === normalizedRefs[i])
    ) {
      rebuildActiveManifestAndCatalog();
    }
    const validExtras = loadedExtras.filter((m): m is AudioManifest => m !== null);
    return validExtras.length > 0 ? mergeAudioManifests(base, validExtras) ?? base : base;
  });

  activeExtraManifestLoadPromise = task;
  return task;
}

/**
 * Returns the currently active merged static AudioManifest (base + curriculum extra manifests),
 * or `null` if not yet loaded.
 */
export function getMergedAudioManifest(): AudioManifest | null {
  return mergedManifestCache ?? manifestCache;
}

/**
 * Returns the unified static audio catalog currently loaded in memory (zero network I/O).
 * Static number recordings (0..20) are immediately available even before manifest.json loads.
 */
export function getLoadedAudioCatalog(): AudioCatalog {
  if (catalogCache) {
    return catalogCache;
  }
  if (mergedManifestCache || manifestCache) {
    catalogCache = createAudioCatalog(mergedManifestCache ?? manifestCache);
    return catalogCache;
  }
  if (!preManifestCatalog) {
    preManifestCatalog = createAudioCatalog(null);
  }
  return preManifestCatalog;
}

/**
 * Loads the unified static audio catalog (base manifest + active curriculum extra manifests + 21 numbers)
 * by reusing cached manifest calls.
 */
export async function loadAudioCatalog(forceReload = false): Promise<AudioCatalog> {
  if (activeExtraManifestRefs.length > 0 && !forceReload) {
    await loadAudioManifestsWithExtras(activeExtraManifestRefs);
    return getLoadedAudioCatalog();
  }
  const manifest = await loadAudioManifest(forceReload);
  if (!catalogCache || forceReload) {
    rebuildActiveManifestAndCatalog();
    if (!catalogCache) {
      catalogCache = createAudioCatalog(manifest);
    }
  }
  return catalogCache;
}

export async function getAudioPackStatus(): Promise<AudioPackStatus> {
  try {
    const manifest = await loadAudioManifest();
    const total = manifest.stats?.total || Object.keys(manifest.entries).length;
    return {
      ready: total > 0,
      loading: false,
      manifest,
      error: total > 0 ? null : 'Aucune piste audio déclarée dans le manifeste.',
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      ready: false,
      loading: false,
      manifest: null,
      error: `Manifeste audio hors ligne indisponible (${message}).`,
    };
  }
}

export interface AudioPlayOptions {
  enabled?: boolean;
  onEnd?: () => void;
  onStart?: (latencyMs: number) => void;
  onError?: (error: AudioPlaybackError) => void;
}

/**
 * Triggers non-blocking manifest warm-up once at app startup (JSON metadata only; 0 MP3 RAM).
 */
export function warmAudioManifest(): void {
  if (manifestCache || typeof window === 'undefined') return;
  void loadAudioManifest().catch(() => {
    // Error will be surfaced cleanly when playback or pack status is queried
  });
}

/**
 * Stops any ongoing voice playback without tearing down the underlying MediaPlayer on WebView.
 */
export function stopSpeech(): void {
  activePlaybackToken += 1;
  lessonPlaybackToken = null;
  finishCancellableAssetPlayback?.();
  if (activeSpeechAudio) {
    try {
      activeSpeechAudio.onended = null;
      activeSpeechAudio.onerror = null;
      activeSpeechAudio.onplaying = null;
      activeSpeechAudio.pause();
      if (activeSpeechAudio.readyState > 0) {
        activeSpeechAudio.currentTime = 0;
      }
    } catch {
      // Ignore cleanup errors on older WebViews
    }
  }
}

function getReusableSpeechAudio(): HTMLAudioElement {
  if (!activeSpeechAudio) {
    activeSpeechAudio = new Audio();
    activeSpeechAudio.preload = 'auto';
  }
  return activeSpeechAudio;
}

type AssetPlaybackOptions = AudioPlayOptions & {
  signal?: AbortSignal;
  /** Transient media activity, including buffering and resumption, for the speaking animation. */
  onPlayingChange?: (playing: boolean) => void;
};

function startAssetPlayback(
  relativePath: string,
  keyForErrors: string,
  options: AssetPlaybackOptions,
  token: number,
  signal?: AbortSignal
): Promise<void> {
  const audio = getReusableSpeechAudio();
  const assetUrl = resolvePublicAssetUrl(relativePath);
  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  let startReported = false;

  const reportStart = () => {
    if (token !== activePlaybackToken || startReported) return;
    options.onPlayingChange?.(true);
    startReported = true;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    options.onStart?.(Math.max(0, Math.round(now - startedAt)));
  };

  return new Promise<void>((resolve) => {
    let settled = false;
    const suspend = () => {
      if (token === activePlaybackToken && !audio.ended) options.onPlayingChange?.(false);
    };
    const finish = () => {
      if (settled) return;
      settled = true;
      if (lessonPlaybackToken === token) lessonPlaybackToken = null;
      signal?.removeEventListener('abort', abort);
      if (options.onPlayingChange) {
        audio.removeEventListener('waiting', suspend);
        audio.removeEventListener('pause', suspend);
      }
      if (finishCancellableAssetPlayback === finish) finishCancellableAssetPlayback = undefined;
      if (token === activePlaybackToken) {
        audio.onended = null;
        audio.onerror = null;
        audio.onplaying = null;
      }
      resolve();
    };
    const abort = () => {
      if (token === activePlaybackToken) stopSpeech();
    };
    finishCancellableAssetPlayback = finish;
    if (signal) {
      signal.addEventListener('abort', abort, { once: true });
    }

    if (options.onPlayingChange) {
      audio.addEventListener('waiting', suspend);
      audio.addEventListener('pause', suspend);
    }
    audio.onplaying = () => {
      if (!startReported) reportStart();
      else if (token === activePlaybackToken) options.onPlayingChange?.(true);
    };

    audio.onended = () => {
      const ended = token === activePlaybackToken;
      finish();
      if (ended) options.onEnd?.();
    };

    audio.onerror = () => {
      if (token === activePlaybackToken) {
        emitAudioError(
          {
            code: 'FILE_LOAD_FAILED',
            key: keyForErrors,
            message: `Fichier audio introuvable ou illisible : "${relativePath}".`,
          },
          options.onError
        );
      }
      finish();
    };

    try {
      audio.src = assetUrl;
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            reportStart();
          })
          .catch((err) => {
            if (token !== activePlaybackToken) {
              finish();
              return;
            }
            const msg = err instanceof Error ? err.message : String(err);
            // AbortError happens naturally when interrupted by a newer click; do not report as failure.
            if (err instanceof DOMException && err.name === 'AbortError') {
              finish();
              return;
            }
            emitAudioError(
              {
                code: 'PLAYBACK_FAILED',
                key: keyForErrors,
                message: `Lecture audio impossible pour "${relativePath}" (${msg}).`,
              },
              options.onError
            );
            finish();
          });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      emitAudioError(
        {
          code: 'PLAYBACK_FAILED',
          key: keyForErrors,
          message: `Erreur de lecture audio pour "${relativePath}" (${msg}).`,
        },
        options.onError
      );
      finish();
    }
  });
}

/**
 * Plays a specific relative MP3 asset path (e.g. "audio/ar/word-bayt.mp3")
 * using the exact shared low-latency WebView audio element.
 */
export function playAudioFileUrl(relativePath: string, options: AssetPlaybackOptions = {},
  supervisor = false): Promise<void> {
  if (options.signal?.aborted || (supervisor && lessonPlaybackToken !== null)) return Promise.resolve();
  if (options.enabled === false) {
    options.onEnd?.();
    return Promise.resolve();
  }
  stopSpeech();
  const token = activePlaybackToken;
  if (!supervisor) lessonPlaybackToken = token;
  return startAssetPlayback(relativePath, relativePath, options, token, options.signal);
}

/**
 * Plays a direct media URL (e.g. blob: or data:audio/wav URL from Gemini Live cache)
 * through the exact same single reusable HTMLAudioElement to protect 1 GB RAM on Fire 7 Kids.
 */
export function playAudioMediaUrl(
  mediaUrl: string,
  keyForErrors = 'live-audio',
  options: AudioPlayOptions = {}
): Promise<void> {
  if (options.enabled === false) {
    options.onEnd?.();
    return Promise.resolve();
  }
  stopSpeech();
  const token = activePlaybackToken;
  lessonPlaybackToken = token;
  const audio = getReusableSpeechAudio();
  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  let startReported = false;

  const reportStart = () => {
    if (startReported || token !== activePlaybackToken) return;
    startReported = true;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    options.onStart?.(Math.max(0, Math.round(now - startedAt)));
  };

  return new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      if (lessonPlaybackToken === token) lessonPlaybackToken = null;
      if (finishCancellableAssetPlayback === finish) finishCancellableAssetPlayback = undefined;
      if (token === activePlaybackToken) {
        audio.onended = null;
        audio.onerror = null;
        audio.onplaying = null;
      }
      resolve();
    };
    finishCancellableAssetPlayback = finish;

    audio.onplaying = () => reportStart();
    audio.onended = () => {
      const ended = token === activePlaybackToken;
      finish();
      if (ended) options.onEnd?.();
    };
    audio.onerror = () => {
      if (token === activePlaybackToken) {
        emitAudioError(
          {
            code: 'PLAYBACK_FAILED',
            key: keyForErrors,
            message: 'Audio dynamique illisible.',
          },
          options.onError
        );
      }
      finish();
    };

    try {
      audio.src = mediaUrl;
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => reportStart())
          .catch((err) => {
            if (token !== activePlaybackToken) {
              finish();
              return;
            }
            if (err instanceof DOMException && err.name === 'AbortError') {
              finish();
              return;
            }
            const msg = err instanceof Error ? err.message : String(err);
            emitAudioError(
              {
                code: 'PLAYBACK_FAILED',
                key: keyForErrors,
                message: `Lecture audio dynamique impossible (${msg}).`,
              },
              options.onError
            );
            finish();
          });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      emitAudioError(
        {
          code: 'PLAYBACK_FAILED',
          key: keyForErrors,
          message: `Erreur lecture audio dynamique (${msg}).`,
        },
        options.onError
      );
      finish();
    }
  });
}

function playManifestEntry(
  key: string, options: AudioPlayOptions & { signal?: AbortSignal } = {}, supervisor = false,
): Promise<void> {
  if (options.signal?.aborted || (supervisor && lessonPlaybackToken !== null)) return Promise.resolve();
  if (options.enabled === false) {
    options.onEnd?.();
    return Promise.resolve();
  }

  stopSpeech();
  const token = activePlaybackToken;
  if (!supervisor) lessonPlaybackToken = token;

  // Fast synchronous path inside the user gesture stack (numbers work even before manifest loads;
  // all 275 entries resolve synchronously once manifestCache is warm).
  const warmCatalog = getLoadedAudioCatalog();
  const immediateResource = warmCatalog.resolve(key);
  if (immediateResource && immediateResource.path) {
    return startAssetPlayback(immediateResource.path, key, options, token, options.signal);
  }

  const hasPendingExtraManifests = activeExtraManifestRefs.some(
    (ref) => !extraManifestCache.has(ref)
  );

  if (manifestCache && !hasPendingExtraManifests) {
    if (lessonPlaybackToken === token) lessonPlaybackToken = null;
    emitAudioError(
      {
        code: 'ENTRY_MISSING',
        key,
        message: `Ressource audio absente du manifeste pour la clé "${key}".`,
      },
      options.onError
    );
    return Promise.resolve();
  }

  const waitCatalog =
    hasPendingExtraManifests && activeExtraManifestLoadPromise
      ? activeExtraManifestLoadPromise.then(() => getLoadedAudioCatalog())
      : loadAudioCatalog();

  return waitCatalog
    .then((catalog) => {
      if (token !== activePlaybackToken || options.signal?.aborted) return;
      const resource = catalog.resolve(key);
      if (!resource || !resource.path) {
        emitAudioError(
          {
            code: 'ENTRY_MISSING',
            key,
            message: `Ressource audio absente du manifeste pour la clé "${key}".`,
          },
          options.onError
        );
        return;
      }
      return startAssetPlayback(resource.path, key, options, token, options.signal);
    })
    .catch((err) => {
      if (token !== activePlaybackToken) return;
      const msg = err instanceof Error ? err.message : String(err);
      emitAudioError(
        {
          code: 'MANIFEST_LOAD_FAILED',
          key,
          message: `Impossible de charger le manifeste audio : ${msg}`,
        },
        options.onError
      );
    }).finally(() => {
      if (lessonPlaybackToken === token) lessonPlaybackToken = null;
    });
}

/**
 * Plays any static resource from the unified audio catalog by stable ID or canonical key
 * (letters, vowels, words, numbers 0..20, French instructions & encouragements),
 * reusing the exact shared HTMLAudioElement and monotonic playback cancellation token.
 */
export function playCatalogAudio(
  idOrKey: string,
  options: AudioPlayOptions = {}
): Promise<void> {
  return playManifestEntry(idOrKey, options);
}

/**
 * Plays synthesized Web Audio UI sound effects for responsive tactile feedback.
 */
export function playSoundEffect(
  type: 'pop' | 'success' | 'tryAgain' | 'unlock' | 'fanfare',
  enabled = true
): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  const playNote = (
    freq: number,
    startOffset: number,
    duration: number,
    wave: OscillatorType = 'sine',
    volume = 0.14
  ) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, now + startOffset);
    gain.gain.setValueAtTime(0.001, now + startOffset);
    gain.gain.exponentialRampToValueAtTime(volume, now + startOffset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + startOffset);
    osc.stop(now + startOffset + duration + 0.02);
  };

  switch (type) {
    case 'pop':
      playNote(520, 0, 0.09, 'sine', 0.12);
      break;
    case 'success':
      playNote(523.25, 0, 0.14, 'triangle', 0.14);
      playNote(659.25, 0.1, 0.16, 'triangle', 0.14);
      playNote(783.99, 0.2, 0.24, 'triangle', 0.16);
      break;
    case 'tryAgain':
      playNote(330, 0, 0.16, 'sine', 0.1);
      playNote(262, 0.14, 0.22, 'sine', 0.1);
      break;
    case 'unlock':
      playNote(587.33, 0, 0.12, 'triangle', 0.14);
      playNote(783.99, 0.1, 0.14, 'triangle', 0.14);
      playNote(1046.5, 0.22, 0.32, 'triangle', 0.16);
      break;
    case 'fanfare':
      playNote(523.25, 0, 0.12, 'triangle', 0.15);
      playNote(659.25, 0.11, 0.12, 'triangle', 0.15);
      playNote(783.99, 0.22, 0.12, 'triangle', 0.15);
      playNote(1046.5, 0.34, 0.38, 'triangle', 0.18);
      break;
  }
}

/**
 * Kept as a lightweight manifest warm-up for API compatibility.
 * Never preloads/decodes MP3 payloads into RAM (Fire 7 Kids 1 GB RAM).
 */
export async function preloadArabicSpeech(
  _text: string,
  _style: ArabicAudioType = 'letter'
): Promise<boolean> {
  try {
    await loadAudioManifest();
    return true;
  } catch {
    return false;
  }
}

/**
 * Plays pre-generated offline Edge-TTS Arabic audio (ar-JO-SanaNeural) from static MP3 assets.
 */
export function speakArabicText(text: string, options: SpeakOptions = {}): void {
  const { enabled = true, style = 'letter', onEnd, onError } = options;
  const key = resolveArabicCanonicalKey(text, style);
  void playManifestEntry(key, { enabled, onEnd, onError });
}

/**
 * Plays pre-generated offline Edge-TTS French pedagogical audio (fr-FR-YvetteNeural).
 */
export function speakFrenchAudio(keyId: FrenchAudioKey, options: FrenchSpeakOptions = {}): void {
  const { enabled = true, onEnd, onError } = options;
  const key = buildFrenchAudioKey(keyId);
  void playManifestEntry(key, { enabled, onEnd, onError });
}

const BRAVO_KEYS: FrenchAudioKey[] = ['enc_bravo_1', 'enc_bravo_2', 'enc_bravo_3'];
const RETRY_KEYS: FrenchAudioKey[] = ['retry_1', 'retry_2'];

export function pickFrenchEncouragement(kind: 'bravo' | 'retry'): FrenchAudioKey {
  const keys = kind === 'bravo' ? BRAVO_KEYS : RETRY_KEYS;
  return keys[Math.floor(Math.random() * keys.length)];
}

export function playSupervisorFrench(key: FrenchAudioKey, options: AudioPlayOptions & { signal: AbortSignal }): Promise<void> {
  return playManifestEntry(buildFrenchAudioKey(key), options, true);
}

export function speakFrenchBravo(options: FrenchSpeakOptions = {}): void {
  const picked = pickFrenchEncouragement('bravo');
  speakFrenchAudio(picked, options);
}

export function speakFrenchRetry(options: FrenchSpeakOptions = {}): void {
  const picked = pickFrenchEncouragement('retry');
  speakFrenchAudio(picked, options);
}

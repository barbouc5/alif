import {
  ArabicAudioType,
  AudioManifest,
  AudioManifestEntry,
  buildFrenchAudioKey,
  resolveArabicCanonicalKey,
} from './audioInventory';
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
let manifestPromise: Promise<AudioManifest> | null = null;
let activeSpeechAudio: HTMLAudioElement | null = null;
let activePlaybackToken = 0;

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

function resolvePublicAssetUrl(relativePath: string): string {
  const cleanRel = relativePath.replace(/^\/+/, '');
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

/**
 * Loads the static Edge-TTS audio manifest once per session.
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
      return data;
    })
    .catch((err) => {
      manifestPromise = null;
      throw err;
    });

  return manifestPromise;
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

/**
 * Stops any ongoing voice playback cleanly and frees HTMLAudioElement buffers.
 */
export function stopSpeech(): void {
  activePlaybackToken += 1;
  if (activeSpeechAudio) {
    try {
      activeSpeechAudio.onended = null;
      activeSpeechAudio.onerror = null;
      activeSpeechAudio.pause();
      activeSpeechAudio.currentTime = 0;
      activeSpeechAudio.removeAttribute('src');
      activeSpeechAudio.load();
    } catch {
      // Ignore cleanup errors on older WebViews
    }
  }
}

function getReusableSpeechAudio(): HTMLAudioElement {
  if (!activeSpeechAudio) {
    activeSpeechAudio = new Audio();
    activeSpeechAudio.preload = 'none';
  }
  return activeSpeechAudio;
}

async function playManifestEntry(
  key: string,
  options: {
    enabled?: boolean;
    onEnd?: () => void;
    onError?: (error: AudioPlaybackError) => void;
  } = {}
): Promise<void> {
  if (options.enabled === false) {
    options.onEnd?.();
    return;
  }

  stopSpeech();
  const token = activePlaybackToken;

  let manifest: AudioManifest;
  try {
    manifest = await loadAudioManifest();
  } catch (err) {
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
    return;
  }

  if (token !== activePlaybackToken) return;

  const entry: AudioManifestEntry | undefined = manifest.entries[key];
  if (!entry || !entry.file) {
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

  const audio = getReusableSpeechAudio();
  const assetUrl = resolvePublicAssetUrl(entry.file);

  return new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      audio.onended = null;
      audio.onerror = null;
      resolve();
    };

    audio.onended = () => {
      if (token === activePlaybackToken) {
        options.onEnd?.();
      }
      finish();
    };

    audio.onerror = () => {
      if (token === activePlaybackToken) {
        emitAudioError(
          {
            code: 'FILE_LOAD_FAILED',
            key,
            message: `Fichier audio introuvable ou illisible : "${entry.file}".`,
          },
          options.onError
        );
      }
      finish();
    };

    try {
      audio.src = assetUrl;
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch((err) => {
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
              key,
              message: `Lecture audio impossible pour "${entry.file}" (${msg}).`,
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
          key,
          message: `Erreur de lecture audio pour "${entry.file}" (${msg}).`,
        },
        options.onError
      );
      finish();
    }
  });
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

export function speakFrenchBravo(options: FrenchSpeakOptions = {}): void {
  const picked = BRAVO_KEYS[Math.floor(Math.random() * BRAVO_KEYS.length)];
  speakFrenchAudio(picked, options);
}

export function speakFrenchRetry(options: FrenchSpeakOptions = {}): void {
  const picked = RETRY_KEYS[Math.floor(Math.random() * RETRY_KEYS.length)];
  speakFrenchAudio(picked, options);
}

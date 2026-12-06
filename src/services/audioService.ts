export type ArabicSpeechStyle = 'letter' | 'vowel' | 'word';
export type ListenCueType = 'fatha' | 'kasra' | 'damma' | 'word';
export type SoundEffectType = 'pop' | 'success' | 'tryAgain' | 'unlock' | 'fanfare';

export type AudioCueId =
  | 'cue_listen_letter'
  | 'cue_find_letter'
  | 'cue_trace_letter'
  | 'cue_build_word'
  | 'cue_speak_now'
  | 'cue_memory_pairs'
  | 'cue_alphabet_order'
  | 'cue_draw_missing'
  | 'enc_bravo_1'
  | 'enc_bravo_2'
  | 'enc_bravo_pronounce'
  | 'enc_try_again'
  | 'enc_listen_again';

export interface SpeakOptions {
  enabled?: boolean;
  style?: ArabicSpeechStyle;
  cue?: ListenCueType;
  onEnd?: () => void;
}

export interface CueOptions {
  enabled?: boolean;
  onEnd?: () => void;
}

export interface AudioManifest {
  version: number;
  arabicVoice: string;
  frenchVoice: string;
  clips: Record<string, string>;
}

export interface AudioDiagnosticError {
  code:
    | 'MANIFEST_LOAD_ERROR'
    | 'AUDIO_RESOURCE_NOT_FOUND'
    | 'AUDIO_RESOURCE_LOAD_ERROR'
    | 'AUDIO_INVALID_PAYLOAD'
    | 'AUDIO_DECODE_ERROR'
    | 'AUDIO_PLAYBACK_ERROR'
    | 'AUDIO_CONTEXT_UNAVAILABLE';
  message: string;
  clipKey?: string;
  url?: string;
  timestamp: number;
}

export interface AudioDiagnosticsSnapshot {
  manifestStatus: 'idle' | 'loading' | 'ready' | 'error';
  totalClips: number;
  arabicVoice: string | null;
  frenchVoice: string | null;
  audioContextState: AudioContextState | 'unavailable';
  decodedCacheCount: number;
  playSuccessCount: number;
  htmlAudioFallbackCount: number;
  lastError: AudioDiagnosticError | null;
}

const MANIFEST_URL = '/audio/manifest.json';
const MAX_DECODED_BUFFERS = 24;
const LEGACY_CLEANUP_KEY = 'alif_legacy_audio_cache_purged_v1';

let audioCtx: AudioContext | null = null;
let masterCompressor: DynamicsCompressorNode | null = null;
let activeSpeechSource: AudioBufferSourceNode | null = null;
let activeHtmlAudio: HTMLAudioElement | null = null;
let activeHtmlAudioUrl: string | null = null;
let speechSeq = 0;
let unlockAttached = false;
let silentBufferPlayed = false;
let sfxPreloaded = false;

let manifestStatus: 'idle' | 'loading' | 'ready' | 'error' = 'idle';
let cachedManifest: AudioManifest | null = null;
let manifestPromise: Promise<AudioManifest | null> | null = null;

// Bounded LRU cache of decoded AudioBuffers to stay light on 1GB Fire OS tablets
const decodedLru = new Map<string, AudioBuffer>();
const inflightDecodes = new Map<string, Promise<{ buffer: AudioBuffer | null; rawBytes: ArrayBuffer | null; mime: string }>>();

let playSuccessCount = 0;
let htmlAudioFallbackCount = 0;
let lastDiagnosticError: AudioDiagnosticError | null = null;

function recordDiagnosticError(err: Omit<AudioDiagnosticError, 'timestamp'>): void {
  lastDiagnosticError = { ...err, timestamp: Date.now() };
  console.warn(`[AlifAudio] ${err.code}: ${err.message}`, err.clipKey || '', err.url || '');
}

function purgeLegacyCorruptedAudioCaches(): void {
  if (typeof window === 'undefined') return;
  try {
    if (window.localStorage?.getItem(LEGACY_CLEANUP_KEY) === '1') return;
    window.localStorage?.setItem(LEGACY_CLEANUP_KEY, '1');
  } catch {
    // Ignore localStorage restrictions
  }

  try {
    if (typeof indexedDB !== 'undefined') {
      indexedDB.deleteDatabase('alif_offline_audio_v1');
    }
  } catch {
    // Ignore IDB cleanup error
  }

  try {
    if ('caches' in window) {
      void window.caches.delete('alif-audio-wav-v1');
      void window.caches.delete('tts-api-wav-cache');
    }
  } catch {
    // Ignore Cache API cleanup error
  }
}

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;

  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
      masterCompressor = audioCtx.createDynamicsCompressor();
      masterCompressor.threshold.setValueAtTime(-14, audioCtx.currentTime);
      masterCompressor.ratio.setValueAtTime(6, audioCtx.currentTime);
      masterCompressor.connect(audioCtx.destination);
    } catch (err) {
      recordDiagnosticError({
        code: 'AUDIO_CONTEXT_UNAVAILABLE',
        message: err instanceof Error ? err.message : 'AudioContext creation failed',
      });
      audioCtx = null;
      return null;
    }
  }
  return audioCtx;
}

function primeAudioContextInGesture(): AudioContext | null {
  const ctx = getOrCreateAudioContext();
  if (!ctx) return null;

  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }

  if (!silentBufferPlayed) {
    try {
      const buffer = ctx.createBuffer(1, 1, 22050);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
      silentBufferPlayed = true;
    } catch {
      // Ignore unlock failure before first interaction
    }
  }

  if (!sfxPreloaded) {
    sfxPreloaded = true;
    void preloadStaticSfx();
  }

  return ctx;
}

async function ensureRunningAudio(): Promise<{ ctx: AudioContext; dest: AudioNode } | null> {
  const ctx = getOrCreateAudioContext();
  if (!ctx) return null;

  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      return null;
    }
  }
  return { ctx, dest: masterCompressor || ctx.destination };
}

export function initAudioService(): void {
  if (typeof window === 'undefined' || unlockAttached) return;
  unlockAttached = true;

  purgeLegacyCorruptedAudioCaches();
  void loadAudioManifest();

  const unlock = () => {
    primeAudioContextInGesture();
  };

  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('touchstart', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
}

initAudioService();

export async function loadAudioManifest(): Promise<AudioManifest | null> {
  if (cachedManifest) return cachedManifest;
  if (manifestPromise) return manifestPromise;

  manifestStatus = 'loading';
  manifestPromise = (async () => {
    try {
      const res = await fetch(MANIFEST_URL, { method: 'GET' });
      if (!res.ok) {
        manifestStatus = 'error';
        recordDiagnosticError({
          code: 'MANIFEST_LOAD_ERROR',
          message: `HTTP ${res.status}`,
          url: MANIFEST_URL,
        });
        return null;
      }
      const data = (await res.json()) as AudioManifest;
      if (!data || typeof data.clips !== 'object') {
        manifestStatus = 'error';
        recordDiagnosticError({
          code: 'MANIFEST_LOAD_ERROR',
          message: 'Format manifest.json invalide',
          url: MANIFEST_URL,
        });
        return null;
      }
      cachedManifest = data;
      manifestStatus = 'ready';
      console.info(
        `[AlifAudio] Manifest ready: ${Object.keys(data.clips).length} clips (${data.arabicVoice}, ${data.frenchVoice})`
      );
      return data;
    } catch (err) {
      manifestStatus = 'error';
      recordDiagnosticError({
        code: 'MANIFEST_LOAD_ERROR',
        message: err instanceof Error ? err.message : 'Erreur chargement manifest.json',
        url: MANIFEST_URL,
      });
      return null;
    } finally {
      if (!cachedManifest) {
        manifestPromise = null;
      }
    }
  })();

  return manifestPromise;
}

function lruGet(key: string): AudioBuffer | undefined {
  const hit = decodedLru.get(key);
  if (hit) {
    decodedLru.delete(key);
    decodedLru.set(key, hit);
  }
  return hit;
}

function lruSet(key: string, buffer: AudioBuffer): void {
  if (decodedLru.has(key)) {
    decodedLru.delete(key);
  } else if (decodedLru.size >= MAX_DECODED_BUFFERS) {
    const oldestKey = decodedLru.keys().next().value;
    if (oldestKey) {
      decodedLru.delete(oldestKey);
    }
  }
  decodedLru.set(key, buffer);
}

function detectValidAudioMime(bytes: ArrayBuffer, headerMime: string): string | null {
  if (headerMime.toLowerCase().includes('text/html')) return null;
  if (bytes.byteLength < 64) return null;

  const u8 = new Uint8Array(bytes, 0, Math.min(12, bytes.byteLength));
  // WAV: "RIFF"
  if (u8[0] === 0x52 && u8[1] === 0x49 && u8[2] === 0x46 && u8[3] === 0x46) {
    return 'audio/wav';
  }
  // MP3 with ID3 tag: "ID3"
  if (u8[0] === 0x49 && u8[1] === 0x44 && u8[2] === 0x33) {
    return 'audio/mpeg';
  }
  // MP3 raw frame sync: 11 set bits (0xFF, 0xE0..0xFF)
  if (u8[0] === 0xff && (u8[1] & 0xe0) === 0xe0) {
    return 'audio/mpeg';
  }
  // OGG: "OggS"
  if (u8[0] === 0x4f && u8[1] === 0x67 && u8[2] === 0x67 && u8[3] === 0x53) {
    return 'audio/ogg';
  }
  return null;
}

async function fetchAndDecodeClip(
  clipKey: string,
  ctxHint: AudioContext | null
): Promise<{ buffer: AudioBuffer | null; rawBytes: ArrayBuffer | null; mime: string }> {
  const mem = lruGet(clipKey);
  if (mem) {
    return { buffer: mem, rawBytes: null, mime: 'audio/mpeg' };
  }

  const existing = inflightDecodes.get(clipKey);
  if (existing) {
    return existing;
  }

  const task = (async () => {
    try {
      const manifest = cachedManifest || (await loadAudioManifest());
      const url = manifest?.clips[clipKey];
      if (!url) {
        recordDiagnosticError({
          code: 'AUDIO_RESOURCE_NOT_FOUND',
          message: `Clip introuvable dans manifest.json`,
          clipKey,
        });
        return { buffer: null, rawBytes: null, mime: 'audio/mpeg' };
      }

      const res = await fetch(url, { method: 'GET' });
      if (!res.ok) {
        recordDiagnosticError({
          code: 'AUDIO_RESOURCE_LOAD_ERROR',
          message: `HTTP ${res.status}`,
          clipKey,
          url,
        });
        return { buffer: null, rawBytes: null, mime: 'audio/mpeg' };
      }

      const contentType = res.headers.get('content-type') || '';
      const bytes = await res.arrayBuffer();
      const detectedMime = detectValidAudioMime(bytes, contentType);
      if (!detectedMime) {
        recordDiagnosticError({
          code: 'AUDIO_INVALID_PAYLOAD',
          message: `Payload non audio (type=${contentType}, len=${bytes.byteLength})`,
          clipKey,
          url,
        });
        return { buffer: null, rawBytes: null, mime: 'audio/mpeg' };
      }

      const ctx = ctxHint || getOrCreateAudioContext();
      if (ctx) {
        try {
          const decoded = await ctx.decodeAudioData(bytes.slice(0));
          lruSet(clipKey, decoded);
          return { buffer: decoded, rawBytes: bytes, mime: detectedMime };
        } catch (err) {
          recordDiagnosticError({
            code: 'AUDIO_DECODE_ERROR',
            message: err instanceof Error ? err.message : 'decodeAudioData failed',
            clipKey,
            url,
          });
        }
      }

      return { buffer: null, rawBytes: bytes, mime: detectedMime };
    } catch (err) {
      recordDiagnosticError({
        code: 'AUDIO_RESOURCE_LOAD_ERROR',
        message: err instanceof Error ? err.message : 'Fetch error',
        clipKey,
      });
      return { buffer: null, rawBytes: null, mime: 'audio/mpeg' };
    } finally {
      inflightDecodes.delete(clipKey);
    }
  })();

  inflightDecodes.set(clipKey, task);
  return task;
}

export function stopAllAudioPlayback(): void {
  speechSeq += 1;
  if (activeSpeechSource) {
    try {
      activeSpeechSource.onended = null;
      activeSpeechSource.stop();
      activeSpeechSource.disconnect();
    } catch {
      // Ignore already stopped source
    }
    activeSpeechSource = null;
  }
  if (activeHtmlAudio) {
    try {
      activeHtmlAudio.onended = null;
      activeHtmlAudio.onerror = null;
      activeHtmlAudio.pause();
      activeHtmlAudio.currentTime = 0;
    } catch {
      // Ignore pause error
    }
    activeHtmlAudio = null;
  }
  if (activeHtmlAudioUrl) {
    URL.revokeObjectURL(activeHtmlAudioUrl);
    activeHtmlAudioUrl = null;
  }
}

function playDecodedBuffer(
  ctx: AudioContext,
  dest: AudioNode,
  buffer: AudioBuffer,
  onEnd?: () => void
): void {
  if (activeSpeechSource) {
    try {
      activeSpeechSource.onended = null;
      activeSpeechSource.stop();
      activeSpeechSource.disconnect();
    } catch {
      // Ignore
    }
    activeSpeechSource = null;
  }
  if (activeHtmlAudio) {
    try {
      activeHtmlAudio.onended = null;
      activeHtmlAudio.onerror = null;
      activeHtmlAudio.pause();
    } catch {
      // Ignore
    }
    activeHtmlAudio = null;
  }
  if (activeHtmlAudioUrl) {
    URL.revokeObjectURL(activeHtmlAudioUrl);
    activeHtmlAudioUrl = null;
  }

  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(dest);
  source.onended = () => {
    if (activeSpeechSource === source) {
      activeSpeechSource = null;
    }
    onEnd?.();
  };
  activeSpeechSource = source;
  source.start(0);
  playSuccessCount += 1;
}

async function playViaHtmlAudio(
  bytes: ArrayBuffer,
  mime: string,
  clipKey: string,
  onEnd?: () => void
): Promise<boolean> {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return false;
  try {
    if (activeHtmlAudio) {
      activeHtmlAudio.pause();
    }
    if (activeHtmlAudioUrl) {
      URL.revokeObjectURL(activeHtmlAudioUrl);
    }
    const blob = new Blob([bytes], { type: mime });
    const url = URL.createObjectURL(blob);
    const el = new Audio(url);
    activeHtmlAudio = el;
    activeHtmlAudioUrl = url;

    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      if (activeHtmlAudio === el) activeHtmlAudio = null;
      if (activeHtmlAudioUrl === url) {
        URL.revokeObjectURL(url);
        activeHtmlAudioUrl = null;
      }
      onEnd?.();
    };

    el.onended = finish;
    el.onerror = finish;
    await el.play();
    htmlAudioFallbackCount += 1;
    playSuccessCount += 1;
    return true;
  } catch (err) {
    recordDiagnosticError({
      code: 'AUDIO_PLAYBACK_ERROR',
      message: err instanceof Error ? err.message : 'HTMLAudio play failed',
      clipKey,
    });
    return false;
  }
}

function playClipByKey(clipKey: string, enabled: boolean, onEnd?: () => void): boolean {
  if (!enabled) {
    onEnd?.();
    return false;
  }

  const ctx = primeAudioContextInGesture();
  const reqSeq = ++speechSeq;

  const cached = lruGet(clipKey);
  if (cached && ctx) {
    if (ctx.state === 'running') {
      playDecodedBuffer(ctx, masterCompressor || ctx.destination, cached, onEnd);
      return true;
    }
    void ensureRunningAudio().then((audio) => {
      if (!audio || reqSeq !== speechSeq) return;
      playDecodedBuffer(audio.ctx, audio.dest, cached, onEnd);
    });
    return true;
  }

  const loadPromise = fetchAndDecodeClip(clipKey, ctx);
  void (async () => {
    const [audio, asset] = await Promise.all([ensureRunningAudio(), loadPromise]);
    if (reqSeq !== speechSeq) return;

    if (asset.buffer && audio) {
      playDecodedBuffer(audio.ctx, audio.dest, asset.buffer, onEnd);
      return;
    }

    if (asset.rawBytes) {
      const ok = await playViaHtmlAudio(asset.rawBytes, asset.mime, clipKey, onEnd);
      if (ok) return;
    }

    onEnd?.();
  })();

  return true;
}

export function makeClipKey(text: string, style: ArabicSpeechStyle): string {
  return `${style}:${text.trim()}`;
}

export function speakArabicText(
  arabicText: string,
  enabledOrOptions: boolean | SpeakOptions = true,
  legacyOnEnd?: () => void
): boolean {
  const opts: SpeakOptions =
    typeof enabledOrOptions === 'boolean'
      ? { enabled: enabledOrOptions, onEnd: legacyOnEnd }
      : enabledOrOptions;

  const cleanText = arabicText.trim();
  if (!cleanText) {
    opts.onEnd?.();
    return false;
  }

  const style: ArabicSpeechStyle = opts.style ?? 'word';
  return playClipByKey(makeClipKey(cleanText, style), opts.enabled ?? true, opts.onEnd);
}

export function playVoiceCue(cueId: AudioCueId, options: CueOptions = {}): boolean {
  return playClipByKey(`cue:${cueId}`, options.enabled ?? true, options.onEnd);
}

export async function preloadArabicSpeech(
  arabicText: string,
  style: ArabicSpeechStyle = 'letter'
): Promise<boolean> {
  const clean = arabicText.trim();
  if (!clean) return false;
  const key = makeClipKey(clean, style);
  if (lruGet(key)) return true;
  const result = await fetchAndDecodeClip(key, getOrCreateAudioContext());
  return Boolean(result.buffer || result.rawBytes);
}

async function preloadStaticSfx(): Promise<void> {
  const sfxKeys = ['sfx:pop', 'sfx:success', 'sfx:tryAgain', 'sfx:unlock', 'sfx:fanfare'];
  const ctx = getOrCreateAudioContext();
  await Promise.allSettled(sfxKeys.map((k) => fetchAndDecodeClip(k, ctx)));
}

function scheduleOscillatorNote(
  ctx: AudioContext,
  dest: AudioNode,
  freq: number,
  startOffset: number,
  duration: number,
  gainPeak: number,
  oscType: OscillatorType = 'triangle'
) {
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = oscType;
  osc.frequency.setValueAtTime(freq, now + startOffset);
  gain.gain.setValueAtTime(0.0001, now + startOffset);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + startOffset + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(now + startOffset);
  osc.stop(now + startOffset + duration + 0.03);
}

function playOscillatorSfx(ctx: AudioContext, dest: AudioNode, type: SoundEffectType): void {
  if (type === 'pop') {
    scheduleOscillatorNote(ctx, dest, 587.33, 0, 0.12, 0.25, 'triangle');
  } else if (type === 'success') {
    scheduleOscillatorNote(ctx, dest, 523.25, 0, 0.15, 0.25, 'triangle');
    scheduleOscillatorNote(ctx, dest, 659.25, 0.08, 0.17, 0.25, 'triangle');
    scheduleOscillatorNote(ctx, dest, 783.99, 0.16, 0.26, 0.28, 'sine');
  } else if (type === 'tryAgain') {
    scheduleOscillatorNote(ctx, dest, 349.23, 0, 0.16, 0.22, 'triangle');
    scheduleOscillatorNote(ctx, dest, 293.66, 0.13, 0.24, 0.22, 'sine');
  } else if (type === 'unlock') {
    scheduleOscillatorNote(ctx, dest, 587.33, 0, 0.14, 0.25, 'triangle');
    scheduleOscillatorNote(ctx, dest, 739.99, 0.09, 0.14, 0.25, 'triangle');
    scheduleOscillatorNote(ctx, dest, 880, 0.18, 0.18, 0.26, 'triangle');
    scheduleOscillatorNote(ctx, dest, 1174.66, 0.27, 0.36, 0.28, 'sine');
  } else if (type === 'fanfare') {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      scheduleOscillatorNote(ctx, dest, n, idx * 0.09, 0.3, 0.26, 'triangle');
    });
  }
}

export function playSoundEffect(type: SoundEffectType, enabled = true): void {
  if (!enabled) return;
  primeAudioContextInGesture();

  const sfxKey = `sfx:${type}`;
  const cachedSfx = lruGet(sfxKey);

  void ensureRunningAudio().then((audio) => {
    if (audio && cachedSfx) {
      const src = audio.ctx.createBufferSource();
      src.buffer = cachedSfx;
      src.connect(audio.dest);
      src.start(0);
      playSuccessCount += 1;
      return;
    }

    if (audio) {
      playOscillatorSfx(audio.ctx, audio.dest, type);
      playSuccessCount += 1;
      return;
    }

    // Fallback to static WAV via HTMLAudio if WebAudio Context is unavailable
    void fetchAndDecodeClip(sfxKey, null).then((asset) => {
      if (asset.rawBytes) {
        void playViaHtmlAudio(asset.rawBytes, asset.mime, sfxKey);
      }
    });
  });
}

export async function getAudioPackSummary(): Promise<{
  ready: boolean;
  totalClips: number;
  arabicVoice: string | null;
  frenchVoice: string | null;
}> {
  const manifest = await loadAudioManifest();
  if (!manifest) {
    return {
      ready: false,
      totalClips: 0,
      arabicVoice: null,
      frenchVoice: null,
    };
  }
  return {
    ready: true,
    totalClips: Object.keys(manifest.clips).length,
    arabicVoice: manifest.arabicVoice,
    frenchVoice: manifest.frenchVoice,
  };
}

export function getAudioDiagnostics(): AudioDiagnosticsSnapshot {
  return {
    manifestStatus,
    totalClips: cachedManifest ? Object.keys(cachedManifest.clips).length : 0,
    arabicVoice: cachedManifest?.arabicVoice ?? null,
    frenchVoice: cachedManifest?.frenchVoice ?? null,
    audioContextState: audioCtx ? audioCtx.state : 'unavailable',
    decodedCacheCount: decodedLru.size,
    playSuccessCount,
    htmlAudioFallbackCount,
    lastError: lastDiagnosticError,
  };
}

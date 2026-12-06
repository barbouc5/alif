import {
  buildTtsRequestUrl,
  getCachedWav,
  makeAudioCacheKey,
  putCachedWav,
} from './offlineAudioCache';

let audioCtx: AudioContext | null = null;
let masterCompressor: DynamicsCompressorNode | null = null;
let activeTtsSource: AudioBufferSourceNode | null = null;
let activeHtmlAudio: HTMLAudioElement | null = null;
let activeHtmlAudioUrl: string | null = null;
let playbackRequestSeq = 0;
let unlockAttached = false;
let silentBufferPlayed = false;
let serverTtsCooldownUntil = 0;
let cachedSpeechVoices: SpeechSynthesisVoice[] = [];

export type ArabicSpeechStyle = 'letter' | 'vowel' | 'word';
export type ListenCueType = 'fatha' | 'kasra' | 'damma' | 'word';

export interface SpeakOptions {
  enabled?: boolean;
  style?: ArabicSpeechStyle;
  cue?: ListenCueType;
  onEnd?: () => void;
}

interface LoadedAudioAsset {
  wavBytes: ArrayBuffer;
  decoded: AudioBuffer | null;
}

const decodedTtsCache = new Map<string, AudioBuffer>();
const inflightLoads = new Map<string, Promise<LoadedAudioAsset | null>>();

function refreshSpeechVoices(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    const list = window.speechSynthesis.getVoices();
    if (list.length > 0) {
      cachedSpeechVoices = list;
    }
  } catch {
    // Ignore speechSynthesis voice listing errors
  }
}

function createOrGetContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
    masterCompressor = audioCtx.createDynamicsCompressor();
    masterCompressor.threshold.setValueAtTime(-14, audioCtx.currentTime);
    masterCompressor.ratio.setValueAtTime(6, audioCtx.currentTime);
    masterCompressor.connect(audioCtx.destination);
  }
  return audioCtx;
}

/**
 * Unlocks AudioContext synchronously inside a user tap/pointer gesture so that
 * async playback completing seconds later (e.g. after a first TTS fetch on tablet)
 * is not blocked by Android / Fire OS / iOS autoplay restrictions.
 */
function primeAudioContextInGesture(): AudioContext | null {
  const ctx = createOrGetContext();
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
      // Ignore if context cannot start yet
    }
  }

  return ctx;
}

export function initAudioUnlock(): void {
  if (typeof window === 'undefined' || unlockAttached) return;
  unlockAttached = true;

  refreshSpeechVoices();
  if ('speechSynthesis' in window) {
    window.speechSynthesis.addEventListener?.('voiceschanged', refreshSpeechVoices);
  }

  const unlock = () => {
    primeAudioContextInGesture();
    refreshSpeechVoices();
  };

  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('touchstart', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
}

initAudioUnlock();

async function ensureRunningAudio(): Promise<{ ctx: AudioContext; dest: AudioNode } | null> {
  const ctx = createOrGetContext();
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

function scheduleNote(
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

export type SoundEffectType = 'pop' | 'success' | 'tryAgain' | 'unlock' | 'fanfare';

export function playSoundEffect(type: SoundEffectType, enabled = true): void {
  if (!enabled) return;
  primeAudioContextInGesture();

  void ensureRunningAudio().then((audio) => {
    if (!audio) return;
    const { ctx, dest } = audio;

    if (type === 'pop') {
      scheduleNote(ctx, dest, 587.33, 0, 0.12, 0.25, 'triangle');
    } else if (type === 'success') {
      scheduleNote(ctx, dest, 523.25, 0, 0.15, 0.25, 'triangle'); // C5
      scheduleNote(ctx, dest, 659.25, 0.08, 0.17, 0.25, 'triangle'); // E5
      scheduleNote(ctx, dest, 783.99, 0.16, 0.26, 0.28, 'sine'); // G5
    } else if (type === 'tryAgain') {
      scheduleNote(ctx, dest, 349.23, 0, 0.16, 0.22, 'triangle'); // F4
      scheduleNote(ctx, dest, 293.66, 0.13, 0.24, 0.22, 'sine'); // D4
    } else if (type === 'unlock') {
      scheduleNote(ctx, dest, 587.33, 0, 0.14, 0.25, 'triangle'); // D5
      scheduleNote(ctx, dest, 739.99, 0.09, 0.14, 0.25, 'triangle'); // F#5
      scheduleNote(ctx, dest, 880, 0.18, 0.18, 0.26, 'triangle'); // A5
      scheduleNote(ctx, dest, 1174.66, 0.27, 0.36, 0.28, 'sine'); // D6
    } else if (type === 'fanfare') {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, idx) => {
        scheduleNote(ctx, dest, n, idx * 0.09, 0.3, 0.26, 'triangle');
      });
    }
  });
}

function stopCurrentTtsPlayback(): void {
  if (activeTtsSource) {
    try {
      activeTtsSource.stop();
      activeTtsSource.disconnect();
    } catch {
      // Ignore already stopped
    }
    activeTtsSource = null;
  }
  if (activeHtmlAudio) {
    try {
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
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // Ignore cancel errors
    }
  }
}

function playDecodedBuffer(
  ctx: AudioContext,
  dest: AudioNode,
  buffer: AudioBuffer,
  onEnd?: () => void
): void {
  stopCurrentTtsPlayback();
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(dest);
  source.onended = () => {
    if (activeTtsSource === source) {
      activeTtsSource = null;
    }
    onEnd?.();
  };
  activeTtsSource = source;
  source.start(0);
}

async function playWavViaHtmlAudio(
  wavBytes: ArrayBuffer,
  onEnd?: () => void
): Promise<boolean> {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return false;
  try {
    stopCurrentTtsPlayback();
    const blob = new Blob([wavBytes], { type: 'audio/wav' });
    const url = URL.createObjectURL(blob);
    const el = new Audio(url);
    activeHtmlAudio = el;
    activeHtmlAudioUrl = url;

    let cleaned = false;
    const cleanup = (notifyEnd: boolean) => {
      if (cleaned) return;
      cleaned = true;
      if (activeHtmlAudio === el) activeHtmlAudio = null;
      if (activeHtmlAudioUrl === url) {
        URL.revokeObjectURL(url);
        activeHtmlAudioUrl = null;
      }
      if (notifyEnd) onEnd?.();
    };

    el.onended = () => cleanup(true);
    el.onerror = () => cleanup(true);

    await el.play();
    return true;
  } catch {
    stopCurrentTtsPlayback();
    return false;
  }
}

async function fetchArabicTtsWav(
  text: string,
  style: ArabicSpeechStyle
): Promise<ArrayBuffer | null> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return null;
  }
  if (Date.now() < serverTtsCooldownUntil) {
    return null;
  }

  const url = buildTtsRequestUrl(text, style);

  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 12_000);
    try {
      const res = await fetch(url, {
        method: 'GET',
        signal: controller.signal,
      });

      if (res.status === 429) {
        serverTtsCooldownUntil = Date.now() + 8_000;
        return null;
      }

      if (res.ok) {
        const buf = await res.arrayBuffer();
        if (buf.byteLength > 44) {
          return buf;
        }
      }
    } catch {
      // Retry once on transient network hiccup or timeout
    } finally {
      window.clearTimeout(timer);
    }

    if (attempt === 0) {
      await new Promise((r) => setTimeout(r, 400));
    }
  }

  return null;
}

/**
 * Ensures the WAV clip for (text, style) is fetched, saved into IndexedDB & CacheStorage,
 * and decoded into memory. Detached from playback cancellation so even if the user taps
 * a second time or navigates away during tap #1, the download finishes and caches locally
 * so tap #2 (and offline taps later) play instantaneously from cache.
 */
async function ensureAudioLoadedAndDecoded(
  cleanText: string,
  style: ArabicSpeechStyle,
  ctxHint: AudioContext | null
): Promise<LoadedAudioAsset | null> {
  const cacheKey = makeAudioCacheKey(cleanText, style);

  const existingInflight = inflightLoads.get(cacheKey);
  if (existingInflight) {
    return existingInflight;
  }

  const task = (async (): Promise<LoadedAudioAsset | null> => {
    try {
      let wavBytes = await getCachedWav(cacheKey);

      if (!wavBytes || wavBytes.byteLength <= 44) {
        wavBytes = await fetchArabicTtsWav(cleanText, style);
        if (wavBytes && wavBytes.byteLength > 44) {
          // Await persistence BEFORE resolving so tap #2 is guaranteed to find it in cache
          await putCachedWav(cacheKey, wavBytes.slice(0));
        }
      }

      if (!wavBytes || wavBytes.byteLength <= 44) {
        return null;
      }

      let decoded = decodedTtsCache.get(cacheKey) || null;
      if (!decoded) {
        const ctx = ctxHint || createOrGetContext();
        if (ctx) {
          try {
            decoded = await ctx.decodeAudioData(wavBytes.slice(0));
            decodedTtsCache.set(cacheKey, decoded);
          } catch {
            decoded = null;
          }
        }
      }

      return { wavBytes, decoded };
    } finally {
      inflightLoads.delete(cacheKey);
    }
  })();

  inflightLoads.set(cacheKey, task);
  return task;
}

/**
 * Quietly preloads & decodes a specific Arabic clip into local cache (no playback).
 * Useful when displaying a letter so the speaker button is ready offline or on first tap.
 */
export async function preloadArabicSpeech(
  arabicText: string,
  style: ArabicSpeechStyle = 'letter'
): Promise<boolean> {
  const cleanText = arabicText.trim();
  if (!cleanText) return false;

  const cacheKey = makeAudioCacheKey(cleanText, style);
  if (decodedTtsCache.has(cacheKey)) return true;

  const loaded = await ensureAudioLoadedAndDecoded(cleanText, style, createOrGetContext());
  return Boolean(loaded && (loaded.decoded || loaded.wavBytes.byteLength > 44));
}

function tryBrowserNativeArabicSpeech(
  arabicText: string,
  enabled: boolean,
  onEnd?: () => void
): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  try {
    refreshSpeechVoices();
    const voices =
      cachedSpeechVoices.length > 0
        ? cachedSpeechVoices
        : window.speechSynthesis.getVoices();

    const arabicVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith('ar-sa')) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('ar'));

    // If voices are populated and none is Arabic, don't force a French/English voice on Arabic text
    if (voices.length > 0 && !arabicVoice) {
      return false;
    }

    stopCurrentTtsPlayback();
    const utterance = new SpeechSynthesisUtterance(arabicText);
    if (arabicVoice) {
      utterance.voice = arabicVoice;
      utterance.lang = arabicVoice.lang;
    } else {
      utterance.lang = 'ar-SA';
    }
    utterance.rate = 0.82;
    utterance.pitch = 1.05;
    utterance.volume = 1;

    let finished = false;
    const finishOnce = (hadError: boolean) => {
      if (finished) return;
      finished = true;
      if (hadError) {
        playSoundEffect('pop', enabled);
      }
      onEnd?.();
    };

    utterance.onend = () => finishOnce(false);
    utterance.onerror = () => finishOnce(true);
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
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

  const enabled = opts.enabled ?? true;
  const style: ArabicSpeechStyle = opts.style ?? 'word';
  const onEnd = opts.onEnd;

  if (!enabled) {
    onEnd?.();
    return false;
  }

  // Unlock AudioContext synchronously inside user gesture before any async awaits
  const ctx = primeAudioContextInGesture();

  const reqSeq = ++playbackRequestSeq;
  const cleanText = arabicText.trim();
  const cacheKey = makeAudioCacheKey(cleanText, style);

  // 1. Fast synchronous path if already decoded in RAM
  const memBuffer = decodedTtsCache.get(cacheKey);
  if (memBuffer && ctx) {
    if (ctx.state === 'running') {
      playDecodedBuffer(ctx, masterCompressor || ctx.destination, memBuffer, onEnd);
      return true;
    }
    void ensureRunningAudio().then((audio) => {
      if (!audio || reqSeq !== playbackRequestSeq) return;
      playDecodedBuffer(audio.ctx, audio.dest, memBuffer, onEnd);
    });
    return true;
  }

  // 2. Start or join detached loader (cache -> GET /api/tts -> save to cache -> decode)
  const loadPromise = ensureAudioLoadedAndDecoded(cleanText, style, ctx);

  void (async () => {
    const audio = await ensureRunningAudio();
    const asset = await loadPromise;
    if (reqSeq !== playbackRequestSeq) {
      // A newer tap superseded playback, but `loadPromise` still saved the audio to cache!
      return;
    }

    if (asset) {
      let decoded = asset.decoded || decodedTtsCache.get(cacheKey) || null;
      if (!decoded && audio && asset.wavBytes.byteLength > 44) {
        try {
          decoded = await audio.ctx.decodeAudioData(asset.wavBytes.slice(0));
          decodedTtsCache.set(cacheKey, decoded);
        } catch {
          decoded = null;
        }
      }

      if (reqSeq !== playbackRequestSeq) return;

      if (decoded && audio) {
        playDecodedBuffer(audio.ctx, audio.dest, decoded, onEnd);
        return;
      }

      if (asset.wavBytes.byteLength > 44) {
        if (await playWavViaHtmlAudio(asset.wavBytes.slice(0), onEnd)) {
          return;
        }
      }
      if (reqSeq !== playbackRequestSeq) return;
    }

    // 3. Fallback to native Arabic OS speech or soft cue when completely offline & uncached
    if (!tryBrowserNativeArabicSpeech(cleanText, enabled, onEnd)) {
      playSoundEffect('pop', enabled);
      onEnd?.();
    }
  })();

  return true;
}

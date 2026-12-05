import {
  getCachedWav,
  makeAudioCacheKey,
  putCachedWav,
} from './offlineAudioCache';

let audioCtx: AudioContext | null = null;
let masterCompressor: DynamicsCompressorNode | null = null;
let activeTtsSource: AudioBufferSourceNode | null = null;
let playbackRequestSeq = 0;
let unlockAttached = false;

const decodedTtsCache = new Map<string, AudioBuffer>();
const inflightTtsRequests = new Map<string, Promise<ArrayBuffer | null>>();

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

export function initAudioUnlock(): void {
  if (typeof window === 'undefined' || unlockAttached) return;
  unlockAttached = true;

  const unlock = () => {
    const ctx = createOrGetContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  };

  window.addEventListener('pointerdown', unlock, { passive: true });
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

  void ensureRunningAudio().then((audio) => {
    if (!audio) return;
    const { ctx, dest } = audio;

    if (type === 'pop') {
      scheduleNote(ctx, dest, 587.33, 0, 0.1, 0.22, 'triangle');
    } else if (type === 'success') {
      scheduleNote(ctx, dest, 523.25, 0, 0.15, 0.24, 'triangle'); // C5
      scheduleNote(ctx, dest, 659.25, 0.08, 0.17, 0.24, 'triangle'); // E5
      scheduleNote(ctx, dest, 783.99, 0.16, 0.26, 0.26, 'sine'); // G5
    } else if (type === 'tryAgain') {
      scheduleNote(ctx, dest, 349.23, 0, 0.16, 0.2, 'triangle'); // F4
      scheduleNote(ctx, dest, 293.66, 0.13, 0.24, 0.2, 'sine'); // D4
    } else if (type === 'unlock') {
      scheduleNote(ctx, dest, 587.33, 0, 0.14, 0.24, 'triangle'); // D5
      scheduleNote(ctx, dest, 739.99, 0.09, 0.14, 0.24, 'triangle'); // F#5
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

export type ArabicSpeechStyle = 'letter' | 'vowel' | 'word';
export type ListenCueType = 'fatha' | 'kasra' | 'damma' | 'word';

export interface SpeakOptions {
  enabled?: boolean;
  style?: ArabicSpeechStyle;
  cue?: ListenCueType;
  onEnd?: () => void;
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

async function fetchArabicTtsWav(text: string, style: ArabicSpeechStyle): Promise<ArrayBuffer | null> {
  const key = `${style}:${text}`;
  const existing = inflightTtsRequests.get(key);
  if (existing) {
    const buf = await existing;
    return buf ? buf.slice(0) : null;
  }

  const reqPromise = (async () => {
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, style }),
      });
      if (!res.ok) return null;
      return await res.arrayBuffer();
    } catch {
      return null;
    } finally {
      inflightTtsRequests.delete(key);
    }
  })();

  inflightTtsRequests.set(key, reqPromise);
  const result = await reqPromise;
  return result ? result.slice(0) : null;
}

function tryBrowserNativeArabicSpeech(arabicText: string, onEnd?: () => void): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  try {
    const voices = window.speechSynthesis.getVoices();
    const arabicVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith('ar-sa')) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('ar'));

    if (!arabicVoice) return false;

    const utterance = new SpeechSynthesisUtterance(arabicText);
    utterance.voice = arabicVoice;
    utterance.lang = arabicVoice.lang;
    utterance.rate = 0.82;
    utterance.pitch = 1.05;
    utterance.volume = 1;
    utterance.onend = () => onEnd?.();
    utterance.onerror = () => onEnd?.();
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

  // Eagerly unlock AudioContext synchronously inside the user gesture
  const ctx = createOrGetContext();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }

  const reqSeq = ++playbackRequestSeq;
  const cacheKey = makeAudioCacheKey(arabicText.trim(), style);

  void (async () => {
    const audio = await ensureRunningAudio();
    if (!audio || reqSeq !== playbackRequestSeq) return;

    const cachedBuffer = decodedTtsCache.get(cacheKey);
    if (cachedBuffer) {
      playDecodedBuffer(audio.ctx, audio.dest, cachedBuffer, onEnd);
      return;
    }

    // Check persistent IndexedDB cache first (works completely offline)
    const persistedWav = await getCachedWav(cacheKey);
    if (reqSeq !== playbackRequestSeq) return;

    if (persistedWav && persistedWav.byteLength > 44) {
      try {
        const decoded = await audio.ctx.decodeAudioData(persistedWav.slice(0));
        if (reqSeq !== playbackRequestSeq) return;
        decodedTtsCache.set(cacheKey, decoded);
        playDecodedBuffer(audio.ctx, audio.dest, decoded, onEnd);
        return;
      } catch {
        // Fall through to network/fallback if cached bytes are corrupted
      }
    }

    const wavBytes = await fetchArabicTtsWav(arabicText, style);
    if (reqSeq !== playbackRequestSeq) return;

    if (wavBytes && wavBytes.byteLength > 44) {
      void putCachedWav(cacheKey, wavBytes);
      try {
        const decoded = await audio.ctx.decodeAudioData(wavBytes.slice(0));
        if (reqSeq !== playbackRequestSeq) return;
        decodedTtsCache.set(cacheKey, decoded);
        playDecodedBuffer(audio.ctx, audio.dest, decoded, onEnd);
        return;
      } catch {
        // Fallback below if decode failed
      }
    }

    // Fallback when offline or server TTS unavailable: use ONLY native Arabic OS voice if present
    if (!tryBrowserNativeArabicSpeech(arabicText, onEnd)) {
      playSoundEffect('pop', enabled);
      onEnd?.();
    }
  })();

  return true;
}

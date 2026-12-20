import { DEFAULT_ACTIVE_LANGUAGE } from '../curriculum/configValidator.ts';
import {
  type PronunciationStatus,
  type PronunciationTargetType,
  evaluateTranscriptLocally,
  normalizeSpeechText,
} from '../curriculum/languages/ar/arabicLanguageAdapter.ts';

export type { PronunciationStatus, PronunciationTargetType };
export { evaluateTranscriptLocally, normalizeSpeechText };

export const VOICE_CONSENT_STORAGE_KEY = 'alif_vocal_online_consent_v1';
export const VOCAL_MIC_CONSTRAINTS: MediaStreamConstraints = {
  audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
};

// Keep the confirmation scoped to the same historical parental consent.
let voiceConsentForSession: boolean | undefined;

export function readStoredVoiceConsent(): boolean {
  if (typeof window === 'undefined') return false;
  if (voiceConsentForSession !== undefined) return voiceConsentForSession;
  try {
    return window.localStorage.getItem(VOICE_CONSENT_STORAGE_KEY) === 'granted';
  } catch {
    return false;
  }
}

export function storeVoiceConsent(granted: boolean): void {
  try {
    if (granted) window.localStorage.setItem(VOICE_CONSENT_STORAGE_KEY, 'granted');
    else window.localStorage.removeItem(VOICE_CONSENT_STORAGE_KEY);
    voiceConsentForSession = undefined;
  } catch {
    voiceConsentForSession = granted;
  }
}

export function getVocalAudioContextConstructor(): typeof AudioContext | undefined {
  return window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
}

export function getVocalRms(analyser: AnalyserNode, samples: Uint8Array<ArrayBuffer>): number {
  analyser.getByteTimeDomainData(samples);
  let sumSquares = 0;
  for (const sample of samples) {
    const amplitude = (sample - 128) / 128;
    sumSquares += amplitude * amplitude;
  }
  return Math.sqrt(sumSquares / samples.length);
}

export const VOCAL_ACTIVE_FRAME_RMS = 0.022;

export interface PronunciationEvaluationResult {
  status: PronunciationStatus;
  heardSummary: string;
  tipFr: string;
  source: 'server' | 'local' | 'vad';
}

export function computeRecommendedRecordingMs(
  targetType: PronunciationTargetType = 'letter',
  text = '',
  overrideMs?: number
): number {
  if (typeof overrideMs === 'number' && Number.isFinite(overrideMs)) {
    return Math.max(1000, Math.min(20000, Math.round(overrideMs)));
  }
  switch (targetType) {
    case 'letter':
    case 'syllable':
      return 3800;
    case 'word': {
      const charCount = text.replace(/[\u064B-\u065F\u0670\s]/g, '').length;
      return charCount >= 6 ? 5500 : 4800;
    }
    case 'sentence': {
      const wordCount = text.trim().split(/\s+/).filter(Boolean).length;
      return Math.max(6500, Math.min(12000, 4500 + wordCount * 1500));
    }
  }
}

export function encodePcm16ToWavBlob(
  chunks: Float32Array[],
  sampleRate: number
): Blob {
  let totalLength = 0;
  for (const chunk of chunks) {
    totalLength += chunk.length;
  }

  // Downsample to max ~16kHz when sampleRate > 24kHz to keep transient payload lightweight
  const step = sampleRate >= 32000 ? 2 : 1;
  const effectiveSampleRate = Math.round(sampleRate / step);
  const outSamples = Math.floor(totalLength / step);
  const dataBytes = outSamples * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM
  view.setUint16(20, 1, true); // Linear PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, effectiveSampleRate, true);
  view.setUint32(28, effectiveSampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  let writeOffset = 44;
  let sampleCounter = 0;
  for (const chunk of chunks) {
    for (let i = 0; i < chunk.length; i++) {
      if (step === 1 || sampleCounter % step === 0) {
        if (writeOffset + 1 < buffer.byteLength) {
          const clamped = Math.max(-1, Math.min(1, chunk[i]));
          view.setInt16(
            writeOffset,
            clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff,
            true
          );
          writeOffset += 2;
        }
      }
      sampleCounter += 1;
    }
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    parts.push(String.fromCharCode(...slice));
  }
  return btoa(parts.join(''));
}

export interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

const DEFAULT_SPEECH_RECOGNITION_LOCALE: string =
  DEFAULT_ACTIVE_LANGUAGE.audio.speechRecognitionLocale ??
  DEFAULT_ACTIVE_LANGUAGE.audio.ttsLocale;

export function createOptionalArabicSpeechRecognition(
  speechLocale?: string
): SpeechRecognitionLike | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
  if (!Ctor) return null;
  try {
    const rec = new Ctor();
    rec.lang = speechLocale || DEFAULT_SPEECH_RECOGNITION_LOCALE;
    rec.interimResults = false;
    rec.maxAlternatives = 3;
    rec.continuous = false;
    return rec;
  } catch {
    return null;
  }
}

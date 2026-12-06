import { ARABIC_LETTERS, ArabicLetter } from '../data/arabicCurriculum';

export type PronunciationStatus = 'correct' | 'incorrect' | 'uncertain';

export interface PronunciationEvaluationResult {
  status: PronunciationStatus;
  heardSummary: string;
  tipFr: string;
  source: 'server' | 'local' | 'vad';
}

const LETTER_ALIASES: Record<string, string[]> = {
  alif: ['ا', 'أ', 'إ', 'آ', 'الف', 'ألف', 'alif', 'alef', 'a'],
  ba: ['ب', 'با', 'باء', 'ba', 'baa', 'be'],
  ta: ['ت', 'تا', 'تاء', 'ta', 'taa', 'te'],
  tha: ['ث', 'ثا', 'ثاء', 'tha', 'thaa', 'sa'],
  jim: ['ج', 'جيم', 'jim', 'djim', 'jeem', 'gim'],
  ha: ['ح', 'حا', 'حاء', 'ha', 'haa'],
  kha: ['خ', 'خا', 'خاء', 'kha', 'khaa'],
  dal: ['د', 'دال', 'dal', 'daal'],
  dhal: ['ذ', 'ذال', 'dhal', 'zal', 'thal'],
  ra: ['ر', 'را', 'راء', 'ra', 'raa'],
  zay: ['ز', 'زاي', 'زين', 'زا', 'zay', 'zayn', 'za', 'zai'],
  sin: ['س', 'سين', 'sin', 'seen', 'sine'],
  shin: ['ش', 'شين', 'shin', 'sheen', 'chin', 'chine'],
  sad: ['ص', 'صاد', 'sad', 'saad', 'sod'],
  dad: ['ض', 'ضاد', 'dad', 'daad', 'dod'],
  ta_emph: ['ط', 'طا', 'طاء', 'ta', 'taa', 'to'],
  dha_emph: ['ظ', 'ظا', 'ظاء', 'dha', 'zaa', 'dho', 'zo'],
  ayn: ['ع', 'عين', 'ayn', 'ain', 'ayne', 'aïn'],
  ghayn: ['غ', 'غين', 'ghayn', 'ghain', 'ghayne', 'rain'],
  fa: ['ف', 'فا', 'فاء', 'fa', 'faa'],
  qaf: ['ق', 'قاف', 'qaf', 'qaaf', 'kaf', 'gaf'],
  kaf: ['ك', 'كاف', 'kaf', 'kaaf', 'kef'],
  lam: ['ل', 'لام', 'lam', 'laam', 'lame'],
  mim: ['م', 'ميم', 'mim', 'meem', 'mime'],
  nun: ['ن', 'نون', 'nun', 'noon', 'noune', 'noun'],
  ha_round: ['ه', 'ها', 'هاء', 'هـ', 'ha', 'haa'],
  waw: ['و', 'واو', 'waw', 'waaw', 'ouaou', 'wow'],
  ya: ['ي', 'يا', 'ياء', 'ya', 'yaa'],
};

export function normalizeSpeechText(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[‘’'"`.,!?؛،\-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function evaluateTranscriptLocally(
  rawTranscript: string,
  targetLetter: ArabicLetter
): PronunciationStatus {
  const normalized = normalizeSpeechText(rawTranscript);
  if (!normalized) return 'uncertain';

  const tokens = normalized.split(' ').filter(Boolean);
  const targetAliases = (LETTER_ALIASES[targetLetter.id] || []).map(normalizeSpeechText);
  const fullTargetAliases = [
    ...targetAliases,
    normalizeSpeechText(targetLetter.letter),
    normalizeSpeechText(targetLetter.arabicName),
    normalizeSpeechText(targetLetter.nameFr),
  ];

  for (const alias of fullTargetAliases) {
    if (!alias) continue;
    if (normalized === alias || tokens.includes(alias)) {
      return 'correct';
    }
    if (alias.length >= 2 && normalized.includes(alias)) {
      return 'correct';
    }
  }

  // Check if the child clearly pronounced another Arabic letter
  for (const other of ARABIC_LETTERS) {
    if (other.id === targetLetter.id) continue;
    // Allow overlapping emphatic/non-emphatic Latin pairs not to false-fail
    if (
      (targetLetter.id === 'ta' && other.id === 'ta_emph') ||
      (targetLetter.id === 'ta_emph' && other.id === 'ta') ||
      (targetLetter.id === 'ha' && other.id === 'ha_round') ||
      (targetLetter.id === 'ha_round' && other.id === 'ha') ||
      (targetLetter.id === 'kaf' && other.id === 'qaf') ||
      (targetLetter.id === 'qaf' && other.id === 'kaf')
    ) {
      continue;
    }

    const otherAliases = [
      ...(LETTER_ALIASES[other.id] || []),
      other.letter,
      other.arabicName,
      other.nameFr,
    ].map(normalizeSpeechText);

    for (const alias of otherAliases) {
      if (!alias) continue;
      if (normalized === alias || tokens.includes(alias)) {
        return 'incorrect';
      }
    }
  }

  return 'uncertain';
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

export function createOptionalArabicSpeechRecognition(): SpeechRecognitionLike | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
  if (!Ctor) return null;
  try {
    const rec = new Ctor();
    rec.lang = 'ar-SA';
    rec.interimResults = false;
    rec.maxAlternatives = 3;
    rec.continuous = false;
    return rec;
  } catch {
    return null;
  }
}

import { ARABIC_LETTERS, ArabicLetter } from '../data/arabicCurriculum';

export type PronunciationStatus = 'correct' | 'incorrect' | 'uncertain';

export interface PronunciationEvaluationResult {
  status: PronunciationStatus;
  heardSummary: string;
  tipFr: string;
  source: 'native-on-device' | 'system';
}

const MAX_ALTERNATIVES = 5;
const MIN_TOP1_CORRECT_CONFIDENCE = 0.35;
const MIN_ALT_CORRECT_CONFIDENCE = 0.55;
const MIN_TOP1_INCORRECT_CONFIDENCE = 0.45;
const MIN_RANK2_INCORRECT_CONFIDENCE = 0.65;
const MAX_AMBIGUOUS_CONFIDENCE_GAP = 0.15;

const LETTER_ALIASES: Record<string, string[]> = {
  alif: ['ا', 'أ', 'إ', 'آ', 'الف', 'ألف', 'alif', 'alef'],
  ba: ['ب', 'با', 'باء', 'ba', 'baa'],
  ta: ['ت', 'تا', 'تاء', 'ta', 'taa'],
  tha: ['ث', 'ثا', 'ثاء', 'tha', 'thaa'],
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
  ghayn: ['غ', 'غين', 'ghayn', 'ghain', 'ghayne'],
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

const LATIN_ONLY_REGEX = /^[a-z0-9\s]+$/;

export function normalizeSpeechText(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[‘’'"`.,!?؛،\-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function expandNormalizedTokens(normalized: string): string[] {
  const rawTokens = normalized.split(' ').filter(Boolean);
  const expanded = new Set<string>();
  for (const token of rawTokens) {
    expanded.add(token);
    // Arabic ASR often adds the definite article "ال" (e.g. "الباء", "السين", "الألف").
    if (token.startsWith('ال') && token.length >= 3 && token !== 'الف') {
      expanded.add(token.slice(2));
    }
  }
  return Array.from(expanded);
}

function buildNormalizedAliases(letter: ArabicLetter): string[] {
  const rawList = [
    ...(LETTER_ALIASES[letter.id] || []),
    letter.letter,
    letter.arabicName,
    letter.nameFr,
  ];
  const unique = new Set<string>();
  for (const item of rawList) {
    const norm = normalizeSpeechText(item);
    if (norm) unique.add(norm);
  }
  return Array.from(unique);
}

function isOverlappingLatinPair(targetId: string, otherId: string): boolean {
  return (
    (targetId === 'ta' && otherId === 'ta_emph') ||
    (targetId === 'ta_emph' && otherId === 'ta') ||
    (targetId === 'ha' && otherId === 'ha_round') ||
    (targetId === 'ha_round' && otherId === 'ha') ||
    (targetId === 'kaf' && otherId === 'qaf') ||
    (targetId === 'qaf' && otherId === 'kaf')
  );
}

/**
 * Evaluates a single recognized transcript against the expected Arabic letter.
 * Uses exact / token-level matching (with optional Arabic definite prefix "ال" stripping),
 * deliberately avoiding loose substring matches that could falsely validate another letter.
 */
export function evaluateTranscriptLocally(
  rawTranscript: string,
  targetLetter: ArabicLetter
): PronunciationStatus {
  const normalized = normalizeSpeechText(rawTranscript);
  if (!normalized) return 'uncertain';

  const tokens = expandNormalizedTokens(normalized);
  const targetAliases = buildNormalizedAliases(targetLetter);

  for (const alias of targetAliases) {
    if (normalized === alias || tokens.includes(alias)) {
      return 'correct';
    }
  }

  const isLatinTranscript = LATIN_ONLY_REGEX.test(normalized);

  // Check whether the child clearly pronounced a different Arabic letter
  for (const other of ARABIC_LETTERS) {
    if (other.id === targetLetter.id) continue;
    // Only exempt Latin-transliteration overlaps; Arabic script distinguishes ت/ط, ح/ه, ك/ق.
    if (isLatinTranscript && isOverlappingLatinPair(targetLetter.id, other.id)) {
      continue;
    }

    const otherAliases = buildNormalizedAliases(other);
    for (const alias of otherAliases) {
      if (normalized === alias || tokens.includes(alias)) {
        return 'incorrect';
      }
    }
  }

  return 'uncertain';
}

export interface EvaluatedCandidatesOutcome {
  status: PronunciationStatus;
  matchedRank: number | null;
  matchedConfidence: number | null;
  topConfidence: number | null;
  candidateCount: number;
  ambiguous: boolean;
  rejectionReason: VocalRejectionReason;
}

function normalizeConfidence(raw: number | undefined): number | null {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) {
    return null;
  }
  return Math.min(1, Math.max(0, Number(raw.toFixed(4))));
}

/**
 * Evaluates up to 5 recognition alternatives returned by Android on-device SpeechRecognizer.
 * Prevents low-confidence tail alternatives from auto-validating a pronunciation while
 * remaining fair and encouraging on ambiguous recognitions.
 */
export function evaluateCandidatesLocally(
  transcripts: string[],
  confidences: number[] | undefined,
  targetLetter: ArabicLetter
): EvaluatedCandidatesOutcome {
  const limited = transcripts
    .slice(0, MAX_ALTERNATIVES)
    .map((text, idx) => ({
      rank: idx,
      text: typeof text === 'string' ? text.trim() : '',
      confidence: normalizeConfidence(confidences?.[idx]),
    }))
    .filter((item) => item.text.length > 0);

  if (limited.length === 0) {
    return {
      status: 'uncertain',
      matchedRank: null,
      matchedConfidence: null,
      topConfidence: null,
      candidateCount: 0,
      ambiguous: false,
      rejectionReason: 'no_match',
    };
  }

  const evaluated = limited.map((item) => ({
    ...item,
    verdict: evaluateTranscriptLocally(item.text, targetLetter),
  }));

  const top = evaluated[0];
  const topConfidence = top.confidence;

  // Case 1: Top-1 matches the expected letter
  if (top.verdict === 'correct') {
    if (top.confidence !== null && top.confidence < MIN_TOP1_CORRECT_CONFIDENCE) {
      return {
        status: 'uncertain',
        matchedRank: top.rank,
        matchedConfidence: top.confidence,
        topConfidence,
        candidateCount: evaluated.length,
        ambiguous: true,
        rejectionReason: 'low_confidence',
      };
    }
    return {
      status: 'correct',
      matchedRank: top.rank,
      matchedConfidence: top.confidence,
      topConfidence,
      candidateCount: evaluated.length,
      ambiguous: false,
      rejectionReason: 'none',
    };
  }

  // Case 2: Top-1 clearly matches another Arabic letter
  if (top.verdict === 'incorrect') {
    const second = evaluated[1];
    if (second && second.verdict === 'correct') {
      const closelyCompeting =
        second.confidence !== null && top.confidence !== null
          ? second.confidence >= MIN_ALT_CORRECT_CONFIDENCE &&
            top.confidence - second.confidence <= MAX_AMBIGUOUS_CONFIDENCE_GAP
          : false;
      if (closelyCompeting) {
        return {
          status: 'uncertain',
          matchedRank: second.rank,
          matchedConfidence: second.confidence,
          topConfidence,
          candidateCount: evaluated.length,
          ambiguous: true,
          rejectionReason: 'ambiguous_alternatives',
        };
      }
    }

    if (top.confidence !== null && top.confidence < MIN_TOP1_INCORRECT_CONFIDENCE) {
      return {
        status: 'uncertain',
        matchedRank: top.rank,
        matchedConfidence: top.confidence,
        topConfidence,
        candidateCount: evaluated.length,
        ambiguous: true,
        rejectionReason: 'low_confidence',
      };
    }

    return {
      status: 'incorrect',
      matchedRank: top.rank,
      matchedConfidence: top.confidence,
      topConfidence,
      candidateCount: evaluated.length,
      ambiguous: false,
      rejectionReason: 'incorrect_pronunciation',
    };
  }

  // Case 3: Top-1 is uncertain (non-letter word or noise)
  // Check top-2 / top-3 alternatives ONLY if confidence is strong enough (never accept rank 4-5)
  const firstCorrect = evaluated.find((c) => c.verdict === 'correct');
  const firstIncorrect = evaluated.find((c) => c.verdict === 'incorrect');

  if (firstCorrect) {
    const precededByIncorrect = Boolean(firstIncorrect && firstIncorrect.rank < firstCorrect.rank);
    const rankAllowed =
      firstCorrect.confidence !== null
        ? firstCorrect.rank <= 2 && firstCorrect.confidence >= MIN_ALT_CORRECT_CONFIDENCE
        : firstCorrect.rank === 1;

    if (!precededByIncorrect && rankAllowed) {
      return {
        status: 'correct',
        matchedRank: firstCorrect.rank,
        matchedConfidence: firstCorrect.confidence,
        topConfidence,
        candidateCount: evaluated.length,
        ambiguous: false,
        rejectionReason: 'none',
      };
    }

    return {
      status: 'uncertain',
      matchedRank: firstCorrect.rank,
      matchedConfidence: firstCorrect.confidence,
      topConfidence,
      candidateCount: evaluated.length,
      ambiguous: true,
      rejectionReason:
        firstCorrect.rank > 2 || (firstCorrect.confidence !== null && firstCorrect.confidence < MIN_ALT_CORRECT_CONFIDENCE)
          ? 'low_confidence'
          : 'ambiguous_alternatives',
    };
  }

  if (
    firstIncorrect &&
    firstIncorrect.rank === 1 &&
    firstIncorrect.confidence !== null &&
    firstIncorrect.confidence >= MIN_RANK2_INCORRECT_CONFIDENCE
  ) {
    return {
      status: 'incorrect',
      matchedRank: firstIncorrect.rank,
      matchedConfidence: firstIncorrect.confidence,
      topConfidence,
      candidateCount: evaluated.length,
      ambiguous: false,
      rejectionReason: 'incorrect_pronunciation',
    };
  }

  return {
    status: 'uncertain',
    matchedRank: null,
    matchedConfidence: null,
    topConfidence,
    candidateCount: evaluated.length,
    ambiguous: evaluated.length > 1,
    rejectionReason: 'unmatched_transcript',
  };
}

export type VocalRejectionReason =
  | 'none'
  | 'incorrect_pronunciation'
  | 'ambiguous_alternatives'
  | 'low_confidence'
  | 'unmatched_transcript'
  | 'no_match'
  | 'no_speech_detected'
  | 'permission_denied'
  | 'engine_unavailable'
  | 'unsupported_android_version'
  | 'model_download_required'
  | 'model_download_pending'
  | 'model_download_failed'
  | 'language_unavailable'
  | 'technical_error';

export type VocalEngineUsed = 'android_on_device_speech_recognizer' | 'none';

export interface AlifVocalDiagnosticPayload {
  event:
    | 'vocal_capability_check'
    | 'vocal_model_download'
    | 'vocal_attempt_result'
    | 'vocal_technical_error';
  attemptSeq: number;
  expectedLetter: {
    id: string;
    letter: string;
    arabicName: string;
    nameFr: string;
  };
  engine: VocalEngineUsed;
  androidVersion?: string | null;
  androidApiLevel: number | null;
  onDeviceEngineAvailable?: boolean;
  recognitionProvider?: string | null;
  locale: string | null;
  capabilityStatus: string;
  microphoneDisabledReason?: string;
  languages?: {
    installedLocal: string[];
    supportedLocal: string[];
    downloadableLocal: string[];
    installedArabic: string[];
    supportedArabic: string[];
    pendingArabic: string[];
    downloadableArabic: string[];
  };
  downloadResult?: {
    triggered: boolean;
    status: string;
    locale: string | null;
    fallbackSettingsOpened: boolean;
    settingsTarget: string | null;
    androidErrorCode: number | null;
    detail: string | null;
  };
  referenceAudio: {
    source: 'static_mp3_kore_playback_only';
    usedForComparison: false;
  };
  session: {
    durationMs: number;
    peakRmsDb: number | null;
    rmsSamples: number;
    speechDetected: boolean;
  };
  recognition: {
    candidateCount: number;
    topConfidence: number | null;
    matchedRank: number | null;
    matchedConfidence: number | null;
    ambiguous: boolean;
    androidErrorCode: number | null;
  };
  outcome: {
    status: PronunciationStatus;
    rejectionReason: VocalRejectionReason;
  };
  processingDurationMs: number;
  privacy: {
    strictlyOnDevice: true;
    externalNetworkDependency: false;
    geminiQuotaDependency: false;
  };
}

/**
 * Emits structured JSON diagnostics prefixed with [AlifVocal].
 * Privacy rule: NEVER logs raw child audio, PCM buffers, base64, or personal speech recordings.
 */
export function logAlifVocal(payload: AlifVocalDiagnosticPayload): void {
  try {
    console.info(`[AlifVocal] ${JSON.stringify(payload)}`);
  } catch {
    // Ignore console serialization issues in restricted WebViews
  }
}

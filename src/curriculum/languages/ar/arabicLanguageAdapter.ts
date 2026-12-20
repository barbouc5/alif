import { ARABIC_LETTERS } from '../../../data/arabicCurriculum.ts';
import type { ValidatedLanguageConfig } from '../../types.ts';
import type {
  DynamicWordValidationResult,
  GraphemeSegment,
  LinguisticAdapter,
  MissingUnitGap,
  PronunciationStatus,
  PronunciationTargetType,
  PronunciationTargetUnit,
  VocalTarget,
} from '../linguisticAdapter.ts';

export type ArabicGraphemePart = GraphemeSegment;
export type { PronunciationStatus, PronunciationTargetType };

const ARABIC_COMBINING_RE = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/;
const ARABIC_DIACRITIC_RE = /[\u064B-\u0652\u0670]/;
const ARABIC_STRIP_ALL_RE = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640\s]/g;
const ARABIC_ALLOWED_WORD_RE = /^[\u0621-\u064A\u064B-\u065F\u0670]+$/;
const NON_LEFT_CONNECTING_ARABIC = new Set(['ا', 'أ', 'إ', 'آ', 'د', 'ذ', 'ر', 'ز', 'و', 'ة']);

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

/**
 * Identity normalization preserving exact NFC vocalization (never merges vocalized variants).
 */
export function normalizeArabicIdentityText(input: string): string {
  return input.normalize('NFC').replace(/\s+/g, ' ').trim();
}

/**
 * Strips Arabic diacritics/harakat, tatweel (\u0640), and whitespace while preserving
 * hamza forms (أ إ آ) and alif maqsura (ى).
 */
export function stripArabicDiacritics(input: string): string {
  return input.replace(ARABIC_STRIP_ALL_RE, '').trim();
}

/**
 * Search/deduplication/cache normalization (folds أ/إ/آ -> ا and ى -> ي).
 * Intentionally distinct from `normalizeArabicIdentityText` and `normalizeSpeechText`.
 */
export function normalizeArabicKey(input: string): string {
  return stripArabicDiacritics(input)
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي');
}

/**
 * Consonant-skeleton key used strictly for non-destructive variant grouping (e.g. خُرُوف / خَرُوف).
 * Never used as primary lexical or audio identity.
 */
export function computeArabicConsonantSkeleton(input: string): string {
  return normalizeArabicIdentityText(input)
    .replace(ARABIC_STRIP_ALL_RE, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .trim();
}

export function isBaseCharMatchingTarget(baseChar: string, targetLetter: string): boolean {
  const cleanTarget = stripArabicDiacritics(targetLetter);
  if (!baseChar || !cleanTarget) return false;
  if (cleanTarget === 'أ' || cleanTarget === 'ا') {
    return baseChar === 'أ' || baseChar === 'إ' || baseChar === 'آ' || baseChar === 'ا';
  }
  return baseChar === cleanTarget;
}

/**
 * Splits a diacritized Arabic word into base-letter clusters with their attached harakat,
 * marking every occurrence of the studied letter for inline visual highlighting.
 */
export function splitArabicWordForHighlight(
  word: string,
  targetLetter: string
): ArabicGraphemePart[] {
  const parts: ArabicGraphemePart[] = [];
  for (const ch of Array.from(word)) {
    if (ARABIC_COMBINING_RE.test(ch) && parts.length > 0) {
      parts[parts.length - 1].cluster += ch;
    } else {
      parts.push({
        base: ch,
        cluster: ch,
        isTarget: isBaseCharMatchingTarget(ch, targetLetter),
      });
    }
  }
  return parts;
}

export function wordContainsTargetLetter(word: string, targetLetter: string): boolean {
  const parts = splitArabicWordForHighlight(word, targetLetter);
  return parts.some((p) => p.isTarget);
}

/**
 * Extracts clean base Arabic letters (no harakat) for tile-building games.
 */
export function extractBaseArabicLetters(arabicWord: string): string[] {
  return Array.from(stripArabicDiacritics(arabicWord)).filter((ch) =>
    /^[\u0621-\u064A]$/.test(ch)
  );
}

/**
 * Splits any vocalized Arabic word into beforeGap / afterGap around the first occurrence
 * of `targetLetter`, inserting proper Arabic tatweel joiners when neighboring letters connect.
 */
export function buildMissingLetterGap(
  arabicWord: string,
  targetLetter: string
): MissingUnitGap | null {
  const parts = splitArabicWordForHighlight(arabicWord, targetLetter);
  const targetIdx = parts.findIndex((p) => p.isTarget);
  if (targetIdx === -1) return null;

  const beforeParts = parts.slice(0, targetIdx);
  const afterParts = parts.slice(targetIdx + 1);

  let beforeGap = beforeParts.map((p) => p.cluster).join('');
  let afterGap = afterParts.map((p) => p.cluster).join('');

  const prevBase = beforeParts[beforeParts.length - 1]?.base;
  const targetBase = parts[targetIdx]?.base;

  if (prevBase && !NON_LEFT_CONNECTING_ARABIC.has(prevBase)) {
    beforeGap += 'ـ';
  }
  if (afterParts.length > 0 && targetBase && !NON_LEFT_CONNECTING_ARABIC.has(targetBase)) {
    afterGap = `ـ${afterGap}`;
  }

  return { beforeGap, afterGap };
}

export function validateDynamicArabicWord(
  arabicWord: unknown,
  french: unknown,
  targetLetter: string,
  excludeNormalized?: Set<string>
): DynamicWordValidationResult {
  if (typeof arabicWord !== 'string' || typeof french !== 'string') {
    return { valid: false, reason: 'Champs manquants' };
  }

  // Strip harmless tatweel (kashida) and accidental outer punctuation/quotes before strict regex check
  const cleanAr = arabicWord
    .replace(/\u0640/g, '')
    .replace(/^[«»"'،,.!?؛:\s]+|[«»"'،,.!?؛:\s]+$/g, '')
    .trim();
  const cleanFr = french
    .replace(/^[«»"'\s]+|[«»"'\s]+$/g, '')
    .trim();

  if (!cleanAr || !cleanFr || cleanFr.length > 40) {
    return { valid: false, reason: 'Texte vide ou trop long' };
  }

  if (!ARABIC_ALLOWED_WORD_RE.test(cleanAr)) {
    return { valid: false, reason: 'Caractères non arabes ou espaces détectés' };
  }

  const baseOnly = stripArabicDiacritics(cleanAr);
  if (baseOnly.length < 2 || baseOnly.length > 12) {
    return { valid: false, reason: 'Longueur de mot inadaptée' };
  }

  if (!ARABIC_DIACRITIC_RE.test(cleanAr)) {
    return { valid: false, reason: 'Voyelles diacritiques absentes' };
  }

  if (!wordContainsTargetLetter(cleanAr, targetLetter)) {
    return { valid: false, reason: 'Lettre cible absente du mot' };
  }

  if (excludeNormalized && excludeNormalized.has(normalizeArabicKey(cleanAr))) {
    return { valid: false, reason: 'Mot déjà présent dans le catalogue ou la session' };
  }

  return { valid: true, arabicWord: cleanAr, french: cleanFr };
}

/**
 * Vocal speech transcript normalization (Latin accents + Arabic harakat + hamza + ة->ه + punctuation).
 * Preserves single-space token boundaries for local transcript matching.
 */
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
  targetLetter: PronunciationTargetUnit
): PronunciationStatus {
  const normalized = normalizeSpeechText(rawTranscript);
  if (!normalized) return 'uncertain';

  const targetType: PronunciationTargetType = targetLetter.targetType ?? 'letter';
  const tokens = normalized.split(' ').filter(Boolean);

  if (targetType === 'syllable') {
    const rawTarget = targetLetter.targetText || targetLetter.letter;
    const expectedBase = normalizeSpeechText(rawTarget);
    const expectedTranslit = normalizeSpeechText(targetLetter.translit || '');
    const elongatedForms = new Set<string>();
    if (expectedBase) {
      elongatedForms.add(expectedBase);
      if (rawTarget.includes('\u064E')) elongatedForms.add(`${expectedBase}ا`);
      if (rawTarget.includes('\u0650')) elongatedForms.add(`${expectedBase}ي`);
      if (rawTarget.includes('\u064F')) elongatedForms.add(`${expectedBase}و`);
    }

    if (
      (expectedBase && (normalized === expectedBase || tokens.some((t) => elongatedForms.has(t)))) ||
      (expectedTranslit && (normalized === expectedTranslit || tokens.includes(expectedTranslit)))
    ) {
      return 'correct';
    }

    // If spoken text contains another clear Arabic base letter or syllable that does not start with expectedBase
    const arabicChars = Array.from(normalized).filter((ch) => /[\u0621-\u064A]/.test(ch));
    if (arabicChars.length > 0 && expectedBase && !arabicChars.some((ch) => ch === expectedBase)) {
      return 'incorrect';
    }
    return 'uncertain';
  }

  if (targetType === 'word') {
    const expectedArabic = normalizeSpeechText(
      targetLetter.targetText || targetLetter.arabicName || targetLetter.letter
    );
    const expectedTranslit = normalizeSpeechText(targetLetter.translit || '');

    if (
      (expectedArabic && (normalized === expectedArabic || tokens.includes(expectedArabic))) ||
      (expectedTranslit && (normalized === expectedTranslit || tokens.includes(expectedTranslit)))
    ) {
      return 'correct';
    }

    const spokenArabic = Array.from(normalized).filter((ch) => /[\u0621-\u064A]/.test(ch));
    const expectedChars = new Set(Array.from(expectedArabic).filter((ch) => /[\u0621-\u064A]/.test(ch)));
    if (spokenArabic.length >= 2 && expectedChars.size > 0) {
      const overlap = spokenArabic.filter((ch) => expectedChars.has(ch)).length;
      if (overlap === 0) {
        return 'incorrect';
      }
    }
    return 'uncertain';
  }

  if (targetType === 'sentence') {
    const expectedSentence = normalizeSpeechText(
      targetLetter.targetText || targetLetter.arabicName || targetLetter.letter
    );
    const expectedTokens = expectedSentence.split(' ').filter(Boolean);
    if (expectedTokens.length === 0) return 'uncertain';

    const spokenSet = new Set(tokens);
    let matchedCount = 0;
    for (const token of expectedTokens) {
      if (spokenSet.has(token)) {
        matchedCount += 1;
      }
    }

    const coverage = matchedCount / expectedTokens.length;
    if (coverage >= 0.7) {
      return 'correct';
    }
    if (matchedCount === 0 && tokens.length >= 1) {
      return 'incorrect';
    }
    return 'uncertain';
  }

  // targetType === 'letter': preserve exact legacy letter-alias matching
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

function describeVocalTarget(target: VocalTarget): string {
  switch (target.criterion) {
    case 'letter-identity':
      return `Lettre arabe attendue : ${JSON.stringify(target.letterName ?? target.text)}.
Accepte le nom de la lettre ou son son isolé si la lettre est identifiable à l’écoute.`;
    case 'syllable-vowel':
      return `Syllabe arabe attendue : ${JSON.stringify(target.text)}.
Écoute la consonne et la voyelle, y compris sa durée courte ou longue. Le nom de la lettre ne suffit pas.`;
    case 'word-identity':
      return `Mot arabe attendu : ${JSON.stringify(target.text)}.
Vérifie si le mot entier est reconnaissable à l’écoute. Accepte la prononciation arabe standard à la pause.`;
    case 'sentence-reading':
      return `Phrase arabe attendue : ${JSON.stringify(target.text)}.
Écoute la phrase entière. Vérifie les mots et leur ordre, en acceptant les pauses naturelles et les reprises suivies d’une lecture complète.`;
  }
}

function compareVocalObservation(heard: string, target: VocalTarget): PronunciationStatus {
  const cleaned = normalizeArabicIdentityText(heard.replace(/[.!?؟،؛«»]/g, ' ').replace(/ـ/g, ''));
  const expected = normalizeArabicIdentityText(target.text.replace(/[.!?؟،؛«»]/g, ' ').replace(/ـ/g, ''));
  if (!cleaned || !expected) return 'uncertain';

  if (target.contentType === 'letter') {
    const evidence = stripArabicDiacritics(cleaned);
    if (!/^[ء-ي]+$/.test(evidence) || cleaned.includes(' ')) return 'uncertain';
    const glyph = (value: string) => stripArabicDiacritics(value).replace(/[أإآٱ]/g, 'ا');
    const candidates = ARABIC_LETTERS.filter((letter) =>
      glyph(letter.letter) === glyph(evidence) ||
      normalizeSpeechText(letter.arabicName) === normalizeSpeechText(cleaned) ||
      LETTER_ALIASES[letter.id]?.some((alias) => /^[ء-ي]+$/.test(alias) &&
        normalizeSpeechText(alias) === normalizeSpeechText(cleaned)),
    );
    if (candidates.length !== 1) return 'uncertain';
    return glyph(candidates[0].letter) === glyph(expected) ? 'correct' : 'incorrect';
  }

  const observedWords = cleaned.split(' ');
  const expectedWords = expected.split(' ');
  if (!observedWords.every((word) => ARABIC_ALLOWED_WORD_RE.test(word))) return 'uncertain';
  if (observedWords.length !== expectedWords.length) return 'incorrect';
  for (const [index, observed] of observedWords.entries()) {
    const wanted = expectedWords[index];
    if (stripArabicDiacritics(observed) !== stripArabicDiacritics(wanted)) return 'incorrect';
    const units = splitArabicWordForHighlight(observed, '');
    const model = splitArabicWordForHighlight(wanted, '');
    for (const [position, unit] of units.entries()) {
      // In words and phrases the final inflection can disappear at a pause.
      if (target.contentType !== 'syllable' && position === units.length - 1) continue;
      const heardVowels = unit.cluster.match(/[\u064b-\u0650\u0652]/g);
      const expectedVowels = model[position].cluster.match(/[\u064b-\u0650\u0652]/g);
      if (heardVowels && expectedVowels && heardVowels.join('') !== expectedVowels.join('')) return 'incorrect';
      if (target.contentType === 'syllable' && expectedVowels && !heardVowels) {
        const longVowel = { 'َ': 'ا', 'ُ': 'و', 'ِ': 'ي' }[expectedVowels.join('')];
        if (!longVowel || units[position + 1]?.base !== longVowel) return 'uncertain';
      }
    }
  }
  return 'correct';
}

export const arabicLanguageAdapter: LinguisticAdapter = {
  id: 'ar-default',
  supportedLanguageIds: ['ar'],
  supportsLanguage: (config: Pick<ValidatedLanguageConfig, 'id' | 'script'>): boolean =>
    config.id === 'ar' && config.script === 'Arab',
  normalizeIdentityText: normalizeArabicIdentityText,
  stripDiacritics: stripArabicDiacritics,
  normalizeSearchKey: normalizeArabicKey,
  computeVariantSkeleton: computeArabicConsonantSkeleton,
  normalizeSpeechTranscript: normalizeSpeechText,
  isUnitMatchingTarget: isBaseCharMatchingTarget,
  segmentWord: splitArabicWordForHighlight,
  wordContainsTargetUnit: wordContainsTargetLetter,
  extractBaseUnits: extractBaseArabicLetters,
  buildMissingUnitGap: buildMissingLetterGap,
  validateDynamicWord: validateDynamicArabicWord,
  evaluatePronunciationTranscript: evaluateTranscriptLocally,
  describeVocalTarget,
  compareVocalObservation,
};

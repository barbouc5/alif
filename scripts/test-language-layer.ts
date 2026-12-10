import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  CurriculumProvider,
  DEFAULT_ACTIVE_LANGUAGE,
  DEFAULT_APPLICATION_CONFIG,
  useCurriculum,
} from '../src/curriculum/CurriculumContext.tsx';
import {
  arabicLanguageAdapter,
  computeArabicConsonantSkeleton,
  normalizeArabicIdentityText,
} from '../src/curriculum/languages/ar/arabicLanguageAdapter.ts';
import { resolveLinguisticAdapter } from '../src/curriculum/languages/linguisticAdapter.ts';
import { ARABIC_LETTERS } from '../src/data/arabicCurriculum.ts';
import {
  buildMissingLetterGap,
  extractBaseArabicLetters,
  isBaseCharMatchingTarget,
  normalizeArabicKey,
  splitArabicWordForHighlight,
  stripArabicDiacritics,
  validateDynamicArabicWord,
  wordContainsTargetLetter,
} from '../src/utils/alifWordBank.ts';
import { createAudioCatalog } from '../src/utils/audioCatalog.ts';
import {
  type AudioManifest,
  buildArabicAudioKey,
  normalizeAudioText,
  resolveArabicCanonicalKey,
} from '../src/utils/audioInventory.ts';
import { buildLexicalId, createLexicalCatalog } from '../src/utils/lexicalCatalog.ts';
import {
  evaluateTranscriptLocally,
  normalizeSpeechText,
} from '../src/utils/vocalPronunciation.ts';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
}

function assertEqual<T>(actual: T, expected: T, label: string): void {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) {
    throw new Error(`ASSERTION FAILED (${label}):\n  expected: ${b}\n  actual:   ${a}`);
  }
}

let passed = 0;
function test(name: string, fn: () => void): void {
  try {
    fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    console.error(`  FAIL  ${name}`);
    throw err;
  }
}

const manifestPath = path.resolve(process.cwd(), 'public/audio/manifest.json');
const manifest: AudioManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const audioCatalog = createAudioCatalog(manifest);
const lexicalCatalog = createLexicalCatalog(audioCatalog);

const letterById = (id: string) => {
  const found = ARABIC_LETTERS.find((l) => l.id === id);
  assert(found, `Missing Arabic letter "${id}"`);
  return found;
};

console.log('=== ALIF-CURRICULUM-LANGUAGE-01 — Characterization & Linguistic Layer Tests ===');

// ---------------------------------------------------------------------------
// 1. Diacritics stripping vs search normalization vs identity normalization
// ---------------------------------------------------------------------------
test('1. Diacritics, short vowels, shadda, sukun, tatweel & hamza separation', () => {
  // Simple letters & short vowels (fatha, kasra, damma, tanwin, sukun, shadda)
  assertEqual(stripArabicDiacritics('أَسَد'), 'أسد', 'strip fatha');
  assertEqual(stripArabicDiacritics('بَيْتٌ'), 'بيت', 'strip fatha+sukun+tanwin');
  assertEqual(stripArabicDiacritics('تُفَّاحَة'), 'تفاحة', 'strip damma+shadda+fatha');
  assertEqual(stripArabicDiacritics('قِطَّةٌ'), 'قطة', 'strip kasra+shadda+tanwin');
  assertEqual(stripArabicDiacritics('كِتَـاب'), 'كتاب', 'strip tatweel');
  assertEqual(stripArabicDiacritics(' أَ سَ د '), 'أسد', 'strip whitespace');
  assertEqual(stripArabicDiacritics('هٰذَا'), 'هذا', 'strip superscript alef');

  // stripArabicDiacritics preserves hamza forms and alif maqsura; normalizeArabicKey folds [أإآ]->ا and ى->ي
  assertEqual(stripArabicDiacritics('أَرْنَب'), 'أرنب', 'strip keeps أ');
  assertEqual(stripArabicDiacritics('إِبْرَة'), 'إبرة', 'strip keeps إ');
  assertEqual(stripArabicDiacritics('آكِل'), 'آكل', 'strip keeps آ');
  assertEqual(stripArabicDiacritics('مُوسَى'), 'موسى', 'strip keeps ى');

  assertEqual(normalizeArabicKey('أَرْنَب'), 'ارنب', 'normalizeKey folds أ->ا');
  assertEqual(normalizeArabicKey('إِبْرَة'), 'ابرة', 'normalizeKey folds إ->ا');
  assertEqual(normalizeArabicKey('آكِل'), 'اكل', 'normalizeKey folds آ->ا');
  assertEqual(normalizeArabicKey('مُوسَى'), 'موسي', 'normalizeKey folds ى->ي');
  // normalizeArabicKey intentionally does NOT fold ٱ or ة (distinct from normalizeSpeechText!)
  assertEqual(normalizeArabicKey('ٱلْبَيْت'), 'ٱلبيت', 'normalizeKey preserves ٱ');
  assertEqual(normalizeArabicKey('تُفَّاحَة'), 'تفاحة', 'normalizeKey preserves ة');

  // normalizeAudioText preserves exact NFC vocalization and internal single spaces
  assertEqual(normalizeAudioText('  تُفَّاحَة  '), 'تُفَّاحَة', 'normalizeAudioText keeps harakat');
  assertEqual(normalizeAudioText('أَ سَ   د'), 'أَ سَ د', 'normalizeAudioText collapses spaces');
});

// ---------------------------------------------------------------------------
// 2. Vocalized variants (خُرُوف vs خَرُوف) MUST remain distinct in identity
// ---------------------------------------------------------------------------
test('2. Vocalized variants خُرُوف vs خَرُوف preserve distinct identity & shared skeleton', () => {
  const khuruf = 'خُرُوف';
  const kharuf = 'خَرُوف';

  assert(normalizeAudioText(khuruf) !== normalizeAudioText(kharuf), 'audio identity distinct');
  assert(
    buildArabicAudioKey('word', khuruf) !== buildArabicAudioKey('word', kharuf),
    'audio keys distinct'
  );
  assert(buildLexicalId(khuruf) !== buildLexicalId(kharuf), 'lexical IDs distinct');

  assertEqual(stripArabicDiacritics(khuruf), 'خروف', 'khuruf stripped');
  assertEqual(stripArabicDiacritics(kharuf), 'خروف', 'kharuf stripped');
  assertEqual(normalizeArabicKey(khuruf), 'خروف', 'khuruf search key');
  assertEqual(normalizeArabicKey(kharuf), 'خروف', 'kharuf search key');

  const variants = audioCatalog.findVariants(khuruf);
  const variantTexts = variants.map((v) => v.text).sort();
  assert(variantTexts.includes(khuruf), 'audioCatalog variants include خُرُوف');
  assert(variantTexts.includes(kharuf), 'audioCatalog variants include خَرُوف');
  assertEqual(variants.length, 2, 'exactly 2 distinct vocalized variants for خروف');
});

// ---------------------------------------------------------------------------
// 3. Base-char matching & word segmentation with shadda/harakat & multi-occurrences
// ---------------------------------------------------------------------------
test('3. Grapheme segmentation, shadda clustering, hamza matching & multi-occurrence words', () => {
  // Hamza equivalence for alif
  assertEqual(isBaseCharMatchingTarget('أ', 'أ'), true, 'أ matches أ');
  assertEqual(isBaseCharMatchingTarget('إ', 'أ'), true, 'إ matches أ');
  assertEqual(isBaseCharMatchingTarget('آ', 'أ'), true, 'آ matches أ');
  assertEqual(isBaseCharMatchingTarget('ا', 'أ'), true, 'ا matches أ');
  assertEqual(isBaseCharMatchingTarget('أ', 'ا'), true, 'أ matches ا');
  assertEqual(isBaseCharMatchingTarget('ب', 'أ'), false, 'ب does not match أ');
  assertEqual(isBaseCharMatchingTarget('ب', 'بَ'), true, 'diacritized target stripped');
  assertEqual(isBaseCharMatchingTarget('', 'أ'), false, 'empty baseChar false');
  assertEqual(isBaseCharMatchingTarget('أ', ''), false, 'empty targetLetter false');

  // Shadda + fatha stays in same cluster: تُفَّاحَة
  const appleParts = splitArabicWordForHighlight('تُفَّاحَة', 'ف');
  assertEqual(appleParts.length, 5, 'تُفَّاحَة has 5 base grapheme clusters');
  assertEqual(appleParts[0], { base: 'ت', cluster: 'تُ', isTarget: false }, 'cluster 0');
  assertEqual(appleParts[1], { base: 'ف', cluster: 'فَّ', isTarget: true }, 'cluster 1 shadda+fatha');
  assertEqual(appleParts[2], { base: 'ا', cluster: 'ا', isTarget: false }, 'cluster 2');
  assertEqual(appleParts[3], { base: 'ح', cluster: 'حَ', isTarget: false }, 'cluster 3');
  assertEqual(appleParts[4], { base: 'ة', cluster: 'ة', isTarget: false }, 'cluster 4');

  // Multiple occurrences in the same word: بَاب for ب
  const doorParts = splitArabicWordForHighlight('بَاب', 'ب');
  assertEqual(doorParts.length, 3, 'بَاب has 3 clusters');
  assertEqual(
    doorParts.map((p) => p.isTarget),
    [true, false, true],
    'both occurrences of ب highlighted'
  );
  assertEqual(wordContainsTargetLetter('بَاب', 'ب'), true, 'بَاب contains ب');
  assertEqual(wordContainsTargetLetter('بَاب', 'ت'), false, 'بَاب does not contain ت');

  // Extract base Arabic letters
  assertEqual(extractBaseArabicLetters('تُفَّاحَة'), ['ت', 'ف', 'ا', 'ح', 'ة'], 'base letters تُفَّاحَة');
  assertEqual(extractBaseArabicLetters('أَسَد'), ['أ', 'س', 'د'], 'base letters أَسَد');
  assertEqual(extractBaseArabicLetters(''), [], 'base letters empty');
});

// ---------------------------------------------------------------------------
// 4. Contextual joiner gap builder (connecting vs non-left-connecting letters)
// ---------------------------------------------------------------------------
test('4. Contextual joiners in buildMissingLetterGap', () => {
  // Initial connecting letter: بَاب missing first ب (only first occurrence)
  assertEqual(
    buildMissingLetterGap('بَاب', 'ب'),
    { beforeGap: '', afterGap: 'ـاب' },
    'initial connecting ب adds leading tatweel to afterGap'
  );
  // Initial non-left-connecting letter: أَسَد missing أ
  assertEqual(
    buildMissingLetterGap('أَسَد', 'أ'),
    { beforeGap: '', afterGap: 'سَد' },
    'initial non-connecting أ does not add tatweel'
  );
  // Medial connecting between connecting letters: بَيْت missing ي
  assertEqual(
    buildMissingLetterGap('بَيْت', 'ي'),
    { beforeGap: 'بَـ', afterGap: 'ـت' },
    'medial connecting adds tatweel on both sides'
  );
  // Medial after non-connecting letter: أَسَد missing س
  assertEqual(
    buildMissingLetterGap('أَسَد', 'س'),
    { beforeGap: 'أَ', afterGap: 'ـد' },
    'after non-connecting أ no before tatweel, connecting س adds after tatweel'
  );
  // Final letter after connecting letter: قَلَم missing م
  assertEqual(
    buildMissingLetterGap('قَلَم', 'م'),
    { beforeGap: 'قَلَـ', afterGap: '' },
    'final after connecting ل adds before tatweel'
  );
  // Target letter absent
  assertEqual(buildMissingLetterGap('أَسَد', 'ب'), null, 'absent target returns null');
});

// ---------------------------------------------------------------------------
// 5. Dynamic Arabic word validation
// ---------------------------------------------------------------------------
test('5. Dynamic Arabic word validation rules & edge cases', () => {
  assertEqual(
    validateDynamicArabicWord(' «بَـيْت» ', ' "Maison" ', 'ب'),
    { valid: true, arabicWord: 'بَيْت', french: 'Maison' },
    'valid vocalized word trims tatweel & quotes'
  );
  assertEqual(
    validateDynamicArabicWord('بيت', 'Maison', 'ب').valid,
    false,
    'rejects missing diacritics'
  );
  assertEqual(
    validateDynamicArabicWord('بَيْت', 'Maison', 'س').valid,
    false,
    'rejects missing target letter'
  );
  assertEqual(
    validateDynamicArabicWord('بَ', 'B', 'ب').valid,
    false,
    'rejects 1-letter word'
  );
  assertEqual(
    validateDynamicArabicWord('بَيْت سَعِيد', 'Maison', 'ب').valid,
    false,
    'rejects multi-word input with space'
  );
  assertEqual(
    validateDynamicArabicWord('بَيْت', 'Maison', 'ب', new Set(['بيت'])).valid,
    false,
    'rejects excluded normalized key'
  );
  assertEqual(
    validateDynamicArabicWord(null, 'Maison', 'ب').valid,
    false,
    'rejects non-string input'
  );
});

// ---------------------------------------------------------------------------
// 6. Vocal speech normalization & local transcript evaluation
// ---------------------------------------------------------------------------
test('6. Vocal speech normalization & local transcript evaluation', () => {
  // normalizeSpeechText specifics (distinct from normalizeArabicKey!)
  assertEqual(normalizeSpeechText('  Aïn!  '), 'ain', 'lowercases, strips Latin accents & punct');
  assertEqual(normalizeSpeechText('تُفَّاحَةٌ'), 'تفاحه', 'strips harakat & maps ة->ه');
  assertEqual(normalizeSpeechText('ٱلْأَلِفُ'), 'الالف', 'maps ٱ and أ -> ا');
  assertEqual(normalizeSpeechText('مُوسَى، بَاب!'), 'موسي باب', 'maps ى->ي & punct->space');
  assertEqual(normalizeSpeechText('   ...  '), '', 'punctuation-only becomes empty');

  // Correct evaluations
  assertEqual(evaluateTranscriptLocally('ألف', letterById('alif')), 'correct', 'Arabic name match');
  assertEqual(evaluateTranscriptLocally('Alif', letterById('alif')), 'correct', 'French name match');
  assertEqual(evaluateTranscriptLocally('Aïn', letterById('ayn')), 'correct', 'Accented alias match');
  assertEqual(evaluateTranscriptLocally('جيم جميل', letterById('jim')), 'correct', 'Token match in phrase');
  assertEqual(evaluateTranscriptLocally('ب', letterById('ba')), 'correct', 'Single glyph match');

  // Incorrect evaluations (clearly another letter)
  assertEqual(evaluateTranscriptLocally('باء', letterById('alif')), 'incorrect', 'ba when alif expected');
  assertEqual(evaluateTranscriptLocally('sin', letterById('jim')), 'incorrect', 'sin when jim expected');

  // Emphatic / near-pair tolerance (must NOT false-fail as incorrect)
  assertEqual(evaluateTranscriptLocally('ط', letterById('ta')), 'uncertain', 'ta_emph glyph tolerated for ta');
  assertEqual(evaluateTranscriptLocally('ت', letterById('ta_emph')), 'uncertain', 'ta glyph tolerated for ta_emph');
  assertEqual(evaluateTranscriptLocally('ه', letterById('ha')), 'uncertain', 'ha_round tolerated for ha');
  assertEqual(evaluateTranscriptLocally('ح', letterById('ha_round')), 'uncertain', 'ha tolerated for ha_round');
  assertEqual(evaluateTranscriptLocally('ق', letterById('kaf')), 'uncertain', 'qaf tolerated for kaf');
  assertEqual(evaluateTranscriptLocally('ك', letterById('qaf')), 'uncertain', 'kaf tolerated for qaf');

  // Uncertain / empty edge cases
  assertEqual(evaluateTranscriptLocally('', letterById('ba')), 'uncertain', 'empty transcript');
  assertEqual(evaluateTranscriptLocally('   ...  ', letterById('ba')), 'uncertain', 'punct-only transcript');
  assertEqual(evaluateTranscriptLocally('bonjour soleil', letterById('ba')), 'uncertain', 'unrelated speech');
});

// ---------------------------------------------------------------------------
// 7. Edge cases & historical ID / audio key / dynamic cache key stability
// ---------------------------------------------------------------------------
test('7. Empty edge cases & historical IDs, audio keys, and dynamic cache keys stability', () => {
  // Empty / whitespace edge cases
  assertEqual(stripArabicDiacritics(''), '', 'strip empty');
  assertEqual(stripArabicDiacritics('   '), '', 'strip whitespace');
  assertEqual(normalizeArabicKey(''), '', 'normalizeKey empty');
  assertEqual(splitArabicWordForHighlight('', 'أ'), [], 'split empty word');
  assertEqual(wordContainsTargetLetter('', 'أ'), false, 'contains empty word');
  assertEqual(buildMissingLetterGap('', 'أ'), null, 'gap empty word');
  assertEqual(normalizeSpeechText(''), '', 'speech empty');

  // Exact historical counts preserved
  assertEqual(ARABIC_LETTERS.length, 28, '28 Arabic letters');
  assertEqual(audioCatalog.size, 275, '275 static audio resources');
  assertEqual(lexicalCatalog.size, 122, '122 lexical entries');
  assertEqual(lexicalCatalog.stats.totalOccurrences, 243, '243 historical occurrences');
  assertEqual(lexicalCatalog.stats.totalLetterAssociations, 408, '408 letter associations');

  // Deterministic snapshots for historical lexical IDs, audio keys, and dynamic cache keys
  assertEqual(buildLexicalId('أَسَد'), 'lex_asd_ea1dca7a', 'lexical ID أَسَد');
  assertEqual(buildLexicalId('خُرُوف'), 'lex_khrwf_51a4bfb5', 'lexical ID خُرُوف');
  assertEqual(buildLexicalId('خَرُوف'), 'lex_khrwf_7de1105e', 'lexical ID خَرُوف');

  assertEqual(resolveArabicCanonicalKey('ب', 'letter'), 'ar:letter:بَاء', 'canonical letter key ب');
  assertEqual(resolveArabicCanonicalKey('أَسَد', 'word'), 'ar:word:أَسَد', 'canonical word key أَسَد');
  assertEqual(resolveArabicCanonicalKey('خُرُوف', 'word'), 'ar:word:خُرُوف', 'canonical word key خُرُوف');
  assertEqual(resolveArabicCanonicalKey('خَرُوف', 'word'), 'ar:word:خَرُوف', 'canonical word key خَرُوف');

  // Dynamic IndexedDB cache key formulas (from dynamicCacheService.ts)
  const makeWordCacheKey = (letterId: string, w: string) =>
    `word:${letterId.trim()}:${normalizeArabicKey(w)}`;
  const makeSvgCacheKey = (w: string) => `svg:${normalizeArabicKey(w)}`;
  const makeAudioCacheKey = (w: string) => `audio:ar:word:${normalizeAudioText(w)}`;

  assertEqual(makeWordCacheKey('alif', 'أَسَد'), 'word:alif:اسد', 'dynamic word cache key');
  assertEqual(makeSvgCacheKey('أَسَد'), 'svg:اسد', 'dynamic svg cache key');
  assertEqual(makeAudioCacheKey('خُرُوف'), 'audio:ar:word:خُرُوف', 'dynamic audio cache key خُرُوف');
  assertEqual(makeAudioCacheKey('خَرُوف'), 'audio:ar:word:خَرُوف', 'dynamic audio cache key خَرُوف');
});

// ---------------------------------------------------------------------------
// 8. Arabic LinguisticAdapter direct parity & reference identity (zero duplication)
// ---------------------------------------------------------------------------
test('8. arabicLanguageAdapter parity & zero-duplication reference identity', () => {
  assertEqual(arabicLanguageAdapter.id, 'ar-default', 'adapter id');
  assertEqual(arabicLanguageAdapter.supportedLanguageIds, ['ar'], 'supported language IDs');

  // Strict reference identity guarantees historical modules re-export rather than duplicate logic
  assert(
    arabicLanguageAdapter.stripDiacritics === stripArabicDiacritics,
    'stripDiacritics re-exported by reference'
  );
  assert(
    arabicLanguageAdapter.normalizeSearchKey === normalizeArabicKey,
    'normalizeSearchKey re-exported by reference'
  );
  assert(
    arabicLanguageAdapter.computeVariantSkeleton === computeArabicConsonantSkeleton,
    'computeVariantSkeleton matches helper'
  );
  assert(
    arabicLanguageAdapter.normalizeSpeechTranscript === normalizeSpeechText,
    'normalizeSpeechTranscript re-exported by reference'
  );
  assert(
    arabicLanguageAdapter.isUnitMatchingTarget === isBaseCharMatchingTarget,
    'isUnitMatchingTarget re-exported by reference'
  );
  assert(
    arabicLanguageAdapter.segmentWord === splitArabicWordForHighlight,
    'segmentWord re-exported by reference'
  );
  assert(
    arabicLanguageAdapter.wordContainsTargetUnit === wordContainsTargetLetter,
    'wordContainsTargetUnit re-exported by reference'
  );
  assert(
    arabicLanguageAdapter.extractBaseUnits === extractBaseArabicLetters,
    'extractBaseUnits re-exported by reference'
  );
  assert(
    arabicLanguageAdapter.buildMissingUnitGap === buildMissingLetterGap,
    'buildMissingUnitGap re-exported by reference'
  );
  assert(
    arabicLanguageAdapter.validateDynamicWord === validateDynamicArabicWord,
    'validateDynamicWord re-exported by reference'
  );
  assert(
    arabicLanguageAdapter.evaluatePronunciationTranscript === evaluateTranscriptLocally,
    'evaluatePronunciationTranscript re-exported by reference'
  );

  // Direct behavioral verification through LinguisticAdapter contract
  assertEqual(
    arabicLanguageAdapter.normalizeIdentityText('  خُرُوف  '),
    normalizeArabicIdentityText('خُرُوف'),
    'adapter normalizeIdentityText preserves vocalization'
  );
  assertEqual(
    arabicLanguageAdapter.computeVariantSkeleton('خُرُوف'),
    arabicLanguageAdapter.computeVariantSkeleton('خَرُوف'),
    'adapter computeVariantSkeleton groups خُرُوف / خَرُوف'
  );
  assertEqual(
    arabicLanguageAdapter.computeVariantSkeleton('ٱلْبَيْت'),
    'البيت',
    'adapter computeVariantSkeleton folds ٱ->ا'
  );
});

// ---------------------------------------------------------------------------
// 9. Minimal language resolver: Arabic supported, unsupported NEVER falls back silently
// ---------------------------------------------------------------------------
test('9. resolveLinguisticAdapter resolves Arabic and explicitly rejects unsupported languages', () => {
  const byId = resolveLinguisticAdapter('ar');
  assert(byId.supported, 'resolveLinguisticAdapter("ar") must succeed');
  assert(byId.adapter === arabicLanguageAdapter, 'resolves arabicLanguageAdapter');
  assertEqual(byId.diagnostic, null, 'no diagnostic on supported language');

  const byConfig = resolveLinguisticAdapter(DEFAULT_ACTIVE_LANGUAGE);
  assert(byConfig.supported, 'resolveLinguisticAdapter(DEFAULT_ACTIVE_LANGUAGE) must succeed');
  assert(byConfig.adapter === arabicLanguageAdapter, 'resolves arabicLanguageAdapter from config');

  // Unsupported languages MUST fail explicitly with diagnostic and adapter === null
  const capturedErrors: string[] = [];
  const origError = console.error;
  console.error = (...args: unknown[]) => {
    capturedErrors.push(args.map(String).join(' '));
  };
  try {
    const enRes = resolveLinguisticAdapter('en');
    assert(!enRes.supported, '"en" must NOT be supported');
    assertEqual(enRes.adapter, null, '"en" must NEVER silently fall back to Arabic');
    assertEqual(enRes.reason, 'UNSUPPORTED_LANGUAGE', '"en" failure reason');
    assert(enRes.diagnostic.includes('[AlifLanguage]'), '"en" diagnostic tagged');

    const frRes = resolveLinguisticAdapter('fr');
    assert(!frRes.supported, '"fr" must NOT be supported');
    assertEqual(frRes.adapter, null, '"fr" adapter must be null');

    const emptyRes = resolveLinguisticAdapter('   ');
    assert(!emptyRes.supported, 'empty language must NOT be supported');
    assertEqual(emptyRes.adapter, null, 'empty adapter must be null');

    const mismatchedScript = resolveLinguisticAdapter({ id: 'ar', script: 'Latn' });
    assert(!mismatchedScript.supported, 'incompatible ar/Latn config must be rejected');
    assertEqual(mismatchedScript.adapter, null, 'incompatible config must NOT fall back');
    assertEqual(
      mismatchedScript.reason,
      'INCOMPATIBLE_LANGUAGE_CONFIG',
      'incompatible config reason'
    );
  } finally {
    console.error = origError;
  }

  assertEqual(
    capturedErrors.length,
    4,
    'every unsupported resolution emitted an explicit diagnostic via console.error'
  );
  assert(
    capturedErrors.every((msg) => msg.includes('[AlifLanguage]')),
    'all emitted diagnostics include [AlifLanguage]'
  );
});

// ---------------------------------------------------------------------------
// 10. Runtime exposure in CurriculumContext (singletons, zero network, SSR verified)
// ---------------------------------------------------------------------------
test('10. CurriculumContext exposes validated applicationConfig, activeLanguage & linguisticAdapter', () => {
  // Verify bundled singletons
  assertEqual(DEFAULT_APPLICATION_CONFIG.appId, 'alif', 'appId');
  assertEqual(DEFAULT_APPLICATION_CONFIG.targetLanguageId, 'ar', 'targetLanguageId');
  assertEqual(DEFAULT_APPLICATION_CONFIG.uiLanguageId, 'fr', 'uiLanguageId');
  assertEqual(DEFAULT_APPLICATION_CONFIG.defaultSchoolLevelId, '1P', 'defaultSchoolLevelId');

  assertEqual(DEFAULT_ACTIVE_LANGUAGE.id, 'ar', 'activeLanguage.id');
  assertEqual(DEFAULT_ACTIVE_LANGUAGE.script, 'Arab', 'activeLanguage.script');
  assertEqual(DEFAULT_ACTIVE_LANGUAGE.readingDirection, 'rtl', 'activeLanguage.readingDirection');
  assertEqual(DEFAULT_ACTIVE_LANGUAGE.writingDirection, 'rtl', 'activeLanguage.writingDirection');
  assertEqual(
    DEFAULT_ACTIVE_LANGUAGE.typography.fontClass,
    'font-arabic',
    'activeLanguage.typography.fontClass'
  );
  assertEqual(DEFAULT_ACTIVE_LANGUAGE.audio.ttsLocale, 'ar-SA', 'activeLanguage.audio.ttsLocale');
  assertEqual(
    DEFAULT_ACTIVE_LANGUAGE.audio.speechRecognitionLocale,
    'ar-SA',
    'activeLanguage.audio.speechRecognitionLocale'
  );

  // Guard against any accidental network fetch during provider rendering
  let fetchCalled = false;
  const origFetch = globalThis.fetch;
  globalThis.fetch = ((..._args: unknown[]) => {
    fetchCalled = true;
    throw new Error('Unexpected network call in offline runtime test');
  }) as typeof fetch;

  const holderA: { value: ReturnType<typeof useCurriculum> | null } = { value: null };
  const holderB: { value: ReturnType<typeof useCurriculum> | null } = { value: null };

  const ProbeA: React.FC = () => {
    holderA.value = useCurriculum();
    return React.createElement('span', null, holderA.value.activeLanguage.id);
  };
  const ProbeB: React.FC = () => {
    holderB.value = useCurriculum();
    return React.createElement('span', null, holderB.value.applicationConfig.appId);
  };

  try {
    const html1 = renderToStaticMarkup(
      React.createElement(CurriculumProvider, {
        levelId: '1P',
        children: React.createElement(ProbeA),
      })
    );
    const html2 = renderToStaticMarkup(
      React.createElement(CurriculumProvider, {
        levelId: '1P',
        children: React.createElement(ProbeB),
      })
    );
    assertEqual(html1, '<span>ar</span>', 'SSR probe A rendered activeLanguage.id');
    assertEqual(html2, '<span>alif</span>', 'SSR probe B rendered applicationConfig.appId');
  } finally {
    globalThis.fetch = origFetch;
  }

  assert(!fetchCalled, 'zero network calls during CurriculumProvider mount');
  assert(holderA.value !== null && holderB.value !== null, 'probes captured context values');
  const observedA = holderA.value;
  const observedB = holderB.value;
  // Singleton identity proves zero repeated JSON validation per render
  assert(
    observedA.applicationConfig === DEFAULT_APPLICATION_CONFIG,
    'applicationConfig is pre-validated singleton'
  );
  assert(
    observedA.activeLanguage === DEFAULT_ACTIVE_LANGUAGE,
    'activeLanguage is pre-validated singleton'
  );
  assert(
    observedA.applicationConfig === observedB.applicationConfig &&
      observedA.activeLanguage === observedB.activeLanguage,
    'same validated object references across separate renders'
  );
  assert(
    observedA.linguisticAdapter === arabicLanguageAdapter,
    'CurriculumContext exposes resolved arabicLanguageAdapter'
  );
  assertEqual(observedA.languageResolution.supported, true, 'languageResolution.supported is true');
  assertEqual(observedA.activeLevelId, '1P', 'existing activeLevelId preserved');
  assertEqual(observedA.getEnabledActivities().length, 11, 'all 11 activities preserved');
});

// ---------------------------------------------------------------------------
// 11. Zero-duplication structural boundary check
// ---------------------------------------------------------------------------
test('11. Zero duplication in alifWordBank, vocalPronunciation & audioCatalog', () => {
  const wordBankSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/utils/alifWordBank.ts'),
    'utf8'
  );
  const vocalSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/utils/vocalPronunciation.ts'),
    'utf8'
  );
  const audioCatalogSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/utils/audioCatalog.ts'),
    'utf8'
  );

  assert(
    wordBankSrc.includes('arabicLanguageAdapter') && !wordBankSrc.includes('ARABIC_COMBINING_RE'),
    'alifWordBank delegates to arabicLanguageAdapter without duplicated regexes'
  );
  assert(
    vocalSrc.includes('arabicLanguageAdapter') && !vocalSrc.includes('const LETTER_ALIASES'),
    'vocalPronunciation delegates to arabicLanguageAdapter without duplicated aliases'
  );
  assert(
    audioCatalogSrc.includes('arabicLanguageAdapter') &&
      !audioCatalogSrc.includes('ARABIC_STRIP_FOR_GROUPING_RE'),
    'audioCatalog delegates consonant skeleton to arabicLanguageAdapter without duplicated regex'
  );
});

console.log(`\nALL ${passed}/${passed} LANGUAGE LAYER & CHARACTERIZATION TESTS PASSED.`);

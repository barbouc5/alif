/**
 * Automated qualification suite for ALIF-CURRICULUM-RESOURCES-01:
 * Verifies externalization of static pedagogical data into schema-versioned JSON resources:
 *  - Zero network calls (offline guard)
 *  - 24/24 deterministic SHA-256 parity against pre-migration TypeScript baseline
 *  - Exact historical counts & preservation of vocalized variants (خُرُوف vs خَرُوف)
 *    and legitimate multi-letter pedagogical occurrences (حُوت, جَمَل, فِيل, بَيْت, كِتَاب)
 *  - Strict schema & cross-reference validation (valid bundle + negative cases across all 8 JSON types)
 *  - Fail-fast `assertValidResource` with ZERO silent fallback
 *  - Real CLI pre-build failure test (`scripts/verify-curriculum.ts --resource-fixture ...`)
 *  - Static single-source-of-truth & zero-duplication audit on the 5 `src/data/*.ts` facades
 *    and `src/curriculum/languages/ar/language.json`
 *  - Full SSR smoke check across all 11 pedagogical activities with JSON-backed facades
 *
 * Run with: npx tsx scripts/test-pedagogical-resources.ts
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// Block any accidental network access during offline test execution
let fetchCallCount = 0;
const originalFetch = globalThis.fetch;
globalThis.fetch = (async () => {
  fetchCallCount += 1;
  throw new Error('Unexpected network fetch during offline resource qualification test');
}) as typeof fetch;

import {
  ARABIC_LETTERS,
  CHAPTERS,
  WORD_CHALLENGES,
  TREASURE_STICKERS,
  getExplorerRank,
} from '../src/data/arabicCurriculum.ts';
import {
  ANIMAL_SHAPES,
  ANIMAL_DRAWING_BANK,
  getAnimalsForLetter,
} from '../src/data/animalDrawingBank.ts';
import {
  SLATE_WORDS_BANK,
  getWordsForLetter,
} from '../src/data/wordSlateBank.ts';
import {
  DEFAULT_NUMBER_LEVEL,
  NUMBER_LEVELS,
  ARABIC_NUMBERS_CATALOG,
  ARABIC_NUMBER_BY_VALUE,
  getNumberLevelDefinition,
  getNumbersForLevel,
  isValidNumberLevelId,
} from '../src/data/arabicNumbersCurriculum.ts';
import {
  FRENCH_AUDIO_PHRASES,
  FRENCH_PHRASE_MAP,
} from '../src/data/frenchAudioPhrases.ts';
import {
  getAllVerifiedLocalWords,
  getLocalMp3WordsForLetter,
} from '../src/utils/alifWordBank.ts';
import { createAudioCatalog } from '../src/utils/audioCatalog.ts';
import type { AudioManifest } from '../src/utils/audioInventory.ts';
import { createLexicalCatalog } from '../src/utils/lexicalCatalog.ts';
import {
  PEDAGOGICAL_RESOURCE_SCHEMA_VERSION,
  assertValidResource,
  validateAllPedagogicalResources,
  validateAlphabetResource,
  validateAnimalDrawingBankResource,
  validateAnimalShapesResource,
  validateAudioPhrasesResource,
  validateNumbersResource,
  validateTreasureStickersResource,
  validateWordChallengesResource,
  validateWordSlateBankResource,
} from '../src/curriculum/resourceValidator.ts';
import rawAlphabet from '../src/curriculum/resources/ar/alphabet.json';
import rawWordChallenges from '../src/curriculum/resources/ar/word-challenges.json';
import rawTreasureStickers from '../src/curriculum/resources/ar/treasure-stickers.json';
import rawAnimalShapes from '../src/curriculum/resources/shared/animal-shapes.json';
import rawAnimalDrawingBank from '../src/curriculum/resources/ar/animal-drawing-bank.json';
import rawWordSlateBank from '../src/curriculum/resources/ar/word-slate-bank.json';
import rawNumbers from '../src/curriculum/resources/ar/numbers.json';
import rawAudioPhrases from '../src/curriculum/resources/instructions/fr/audio-phrases.json';
import rawArabicLanguageConfig from '../src/curriculum/languages/ar/language.json';
import { CurriculumProvider } from '../src/curriculum/CurriculumContext.tsx';
import { ProgressProvider, type StorageAdapter } from '../src/context/ProgressContext.tsx';
import { AlphabetExplorer } from '../src/components/AlphabetExplorer.tsx';
import { NumbersView } from '../src/components/NumbersView.tsx';
import { DrawAnimalsView } from '../src/components/DrawAnimalsView.tsx';
import { TestVocalView } from '../src/components/TestVocalView.tsx';
import { LetterHuntGame } from '../src/components/games/LetterHuntGame.tsx';
import { WordBuilderGame } from '../src/components/games/WordBuilderGame.tsx';
import { CalligraphyTraceGame } from '../src/components/games/CalligraphyTraceGame.tsx';
import { DrawMissingLetterGame } from '../src/components/games/DrawMissingLetterGame.tsx';
import { MemoryPairsGame } from '../src/components/games/MemoryPairsGame.tsx';
import { AlphabetOrderGame } from '../src/components/games/AlphabetOrderGame.tsx';
import { TreasureChestView } from '../src/components/TreasureChestView.tsx';

const ROOT_DIR = path.resolve(process.cwd());

// Pre-migration deterministic SHA-256 baseline captured BEFORE modifying any src/data/*.ts file
const PRE_MIGRATION_HASHES = {
  ARABIC_LETTERS: '2d8f299a412bd33094b483e5a857ea71fad60df4e9e838e0f27b037cf8ff3728',
  CHAPTERS: '7f79c322eeb5057ea6bfc3dd5eb2f5310e0bb337406c3f03d1db6e6adf7aca8a',
  WORD_CHALLENGES: '203ea4b79135c35bf3db29cdd50a337ab4c9787e76309fb16c65cc6063fb927e',
  TREASURE_STICKERS: '7c10df8c5d7fe7514a6534d87268d6a2e195b9fdc58394ac8b23c957d25b9426',
  ANIMAL_SHAPES: '06cf23bfe3b5b3dad50fb86e8e867aee9e29f0fdd9d981917ce01efbdfacccea',
  ANIMAL_DRAWING_BANK: '7843415311cd77e7b83793709254ff603ce734f7d125c6102ba76864f67c27c8',
  SLATE_WORDS_BANK: '70c1312f138b1f7200aa39b498e9c9b3e9b4d179b01b2aee1d358a84291d3753',
  NUMBER_LEVELS: '766502659ebd4e45001edd953b54cb7719a7ca6fad55b95ed7b9f3aab62cff01',
  ARABIC_NUMBERS_CATALOG: 'de2fca5ca2768c6fd66dfcb754bef7fcf6d7c4408836c3ebe596bde6da3488e2',
  ARABIC_NUMBER_BY_VALUE: 'c0bfa5cf7c851e90d3a4b4080d577916749b5bdb923fa6f390905b3d4f496113',
  FRENCH_AUDIO_PHRASES: '77a43f883d1b5ba1847dfe6297e192283a21a4f8613271963a33c7dfbee4b7b5',
  FRENCH_PHRASE_MAP: 'ce467893f0a99278bff52c3435a29250ddf7cd59f8a49465fca87c798e5711c1',
  audioCatalogAll: '5348b9a59698d9b03368ea09ead16a298eda24fc74e21e9d1e43561928519ee6',
  lexicalEntriesAll: '7a544001ed72a699ed31c454dcc1837def6bd7c0a1b23dbc3b909761603ee4f6',
  lexicalOccurrencesAll: '17705e8c49d3ce1855a3d16e7d6a6180fff8e8b070f1c6d7c07fd64bd13bd495',
  lexicalLetterAssociations: 'dc84f9f25dc7eda16adfde4f5275d8dbe5b97d7e7a3e2da409f8f69c03149ed2',
  lexicalHistoricalSets: 'cdabc21827fcdd8f92c4122b6fffdd093d5176b219a42f09682d52c0e0e10051',
  lexicalStats: '67c6bed1b21f9ecf520c96bccc206881602fa6a170ed8b3873a63da450c1ac1c',
  verifiedLocalWords: 'aaa55edbe6d7c3bb4e527da4783d81f02576bde433d5cfd8c4b8cc7aebdee163',
  perLetterLocalWords: '9b368cb97324bd7177d01d5208b3d5b935cc7c4be9ae8af2767d3f7d2dea98c5',
  perLetterAnimals: '61d7a5271ae946a7c4cdc8419b67d89db62b5cc619f32659c40205600b42ff54',
  perLetterSlate: '2a419a3b5b291bcad4e2ce984c805d1dd77e098e58a34f39e3c9e4dfc2fd53ff',
  numbersByLevel: 'f9c48a4694205c22d4a6c825d0bc0a4bf10419a7ec90b86e64670b1567166725',
  explorerRanks: 'd5c3ab39b206738866c2751f162de9dd45cdf00e78db4c19a0a85091c152b624',
} as const;

function sha256(value: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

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

function makeMemoryStorage(): StorageAdapter {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void): void {
  try {
    fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`  FAIL  ${name}`);
    console.error(`        ${err instanceof Error ? err.message : String(err)}`);
  }
}

console.log('\n=== ALIF-CURRICULUM-RESOURCES-01 Qualification Suite ===\n');

const manifest = JSON.parse(
  fs.readFileSync(path.resolve(ROOT_DIR, 'public/audio/manifest.json'), 'utf8')
) as AudioManifest;

test('1. Bit-for-bit SHA-256 parity across all 24 pre-migration baseline fingerprints', () => {
  const audioCat = createAudioCatalog(manifest);
  const lexCat = createLexicalCatalog(audioCat);

  const currentHashes: Record<string, string> = {
    ARABIC_LETTERS: sha256(ARABIC_LETTERS),
    CHAPTERS: sha256(CHAPTERS),
    WORD_CHALLENGES: sha256(WORD_CHALLENGES),
    TREASURE_STICKERS: sha256(TREASURE_STICKERS),
    ANIMAL_SHAPES: sha256(ANIMAL_SHAPES),
    ANIMAL_DRAWING_BANK: sha256(ANIMAL_DRAWING_BANK),
    SLATE_WORDS_BANK: sha256(SLATE_WORDS_BANK),
    NUMBER_LEVELS: sha256(NUMBER_LEVELS),
    ARABIC_NUMBERS_CATALOG: sha256(ARABIC_NUMBERS_CATALOG),
    ARABIC_NUMBER_BY_VALUE: sha256(Array.from(ARABIC_NUMBER_BY_VALUE.entries())),
    FRENCH_AUDIO_PHRASES: sha256(FRENCH_AUDIO_PHRASES),
    FRENCH_PHRASE_MAP: sha256(FRENCH_PHRASE_MAP),
    audioCatalogAll: sha256(audioCat.getAll()),
    lexicalEntriesAll: sha256(lexCat.getAll()),
    lexicalOccurrencesAll: sha256(lexCat.getAllOccurrences()),
    lexicalLetterAssociations: sha256(lexCat.getAllLetterAssociations()),
    lexicalHistoricalSets: sha256(lexCat.reconstructHistoricalSets()),
    lexicalStats: sha256(lexCat.stats),
    verifiedLocalWords: sha256(getAllVerifiedLocalWords(manifest)),
    perLetterLocalWords: sha256(
      ARABIC_LETTERS.map((l) => [l.id, getLocalMp3WordsForLetter(l, manifest)])
    ),
    perLetterAnimals: sha256(ARABIC_LETTERS.map((l) => [l.id, getAnimalsForLetter(l.id)])),
    perLetterSlate: sha256(ARABIC_LETTERS.map((l) => [l.id, getWordsForLetter(l.id)])),
    numbersByLevel: sha256(NUMBER_LEVELS.map((l) => getNumbersForLevel(l.id))),
    explorerRanks: sha256([0, 14, 15, 34, 35, 59, 60].map((s) => getExplorerRank(s))),
  };

  for (const [key, expected] of Object.entries(PRE_MIGRATION_HASHES)) {
    assertEqual(currentHashes[key], expected, `SHA-256 parity for ${key}`);
  }
});

test('2. Exact historical counts & pedagogical invariants preserved (100% Arabic 1P parity)', () => {
  const audioCat = createAudioCatalog(manifest);
  const lexCat = createLexicalCatalog(audioCat);
  const lexStats = lexCat.stats;

  assertEqual(ARABIC_LETTERS.length, 28, 'ARABIC_LETTERS count');
  assertEqual(CHAPTERS.length, 28, 'CHAPTERS count');
  assertEqual(WORD_CHALLENGES.length, 12, 'WORD_CHALLENGES count');
  assertEqual(TREASURE_STICKERS.length, 8, 'TREASURE_STICKERS count');
  assertEqual(Object.keys(ANIMAL_SHAPES).length, 44, 'ANIMAL_SHAPES count');
  assertEqual(ANIMAL_DRAWING_BANK.length, 75, 'ANIMAL_DRAWING_BANK count');
  assertEqual(SLATE_WORDS_BANK.length, 120, 'SLATE_WORDS_BANK count');
  assertEqual(NUMBER_LEVELS.length, 2, 'NUMBER_LEVELS count');
  assertEqual(DEFAULT_NUMBER_LEVEL, 'level-10', 'DEFAULT_NUMBER_LEVEL');
  assertEqual(ARABIC_NUMBERS_CATALOG.length, 21, 'ARABIC_NUMBERS_CATALOG count');
  assertEqual(ARABIC_NUMBER_BY_VALUE.size, 21, 'ARABIC_NUMBER_BY_VALUE size');
  assertEqual(FRENCH_AUDIO_PHRASES.length, 20, 'FRENCH_AUDIO_PHRASES count');
  assertEqual(
    FRENCH_AUDIO_PHRASES.filter((p) => p.category === 'instruction').length,
    9,
    'FR instructions count'
  );
  assertEqual(
    FRENCH_AUDIO_PHRASES.filter((p) => p.category === 'encouragement').length,
    11,
    'FR encouragements count'
  );
  assertEqual(audioCat.getAll().length, 275, 'AudioCatalog active resources');
  assertEqual(lexStats.totalOccurrences, 243, 'LexicalCatalog total occurrences');
  assertEqual(lexStats.distinctVocalizedEntries, 122, 'LexicalCatalog vocalized entries');
  assertEqual(lexStats.distinctUnvocalizedForms, 121, 'LexicalCatalog unvocalized forms');
  assertEqual(lexStats.totalLetterAssociations, 408, 'LexicalCatalog letter associations');

  // Specific historical fixes and derived fields
  const malik = WORD_CHALLENGES.find((w) => w.id === 'w_malik');
  assert(malik, 'w_malik exists');
  assertEqual(malik.letters, ['م', 'ل', 'ك'], 'w_malik letters preserved');

  const num15 = ARABIC_NUMBER_BY_VALUE.get(15);
  assert(num15, 'number 15 exists');
  assertEqual(num15.display, '15', 'Western LTR numeral preserved');
  assertEqual(num15.quantity, 15, 'derived quantity');
  assertEqual(num15.tens, 1, 'derived tens');
  assertEqual(num15.units, 5, 'derived units');
  assert(isValidNumberLevelId('level-10') && isValidNumberLevelId('level-20'), 'valid level ids');
  assert(!isValidNumberLevelId('level-100'), 'reject unknown level id');
  assertEqual(getNumberLevelDefinition('level-20').max, 20, 'level-20 max');
});

test('3. Vocalized variants (خُرُوف vs خَرُوف) & multi-letter pedagogical occurrences preserved', () => {
  const audioCat = createAudioCatalog(manifest);
  const lexCat = createLexicalCatalog(audioCat);
  const vocalizedSet = new Set(lexCat.getAll().map((e) => e.arabicText));
  assert(vocalizedSet.has('خُرُوف'), 'خُرُوف preserved as distinct vocalized entry');
  assert(vocalizedSet.has('خَرُوف'), 'خَرُوف preserved as distinct vocalized entry');

  // Verify legitimate pedagogical duplicates across letters remain intact
  const animalWords = (word: string) =>
    ANIMAL_DRAWING_BANK.filter((a) => a.arabicWord === word).map((a) => a.letterId);
  assert(animalWords('جَمَل').length >= 2, 'جَمَل appears under multiple letters in animal bank');
  assert(animalWords('فِيل').length >= 2, 'فِيل appears under multiple letters in animal bank');
  assert(animalWords('حُوت').length >= 2, 'حُوت appears under multiple letters in animal bank');

  const slateWords = (word: string) =>
    SLATE_WORDS_BANK.filter((w) => w.arabicWord === word).map((w) => w.letterId);
  assert(slateWords('بَيْت').length >= 2, 'بَيْت appears under multiple letters in slate bank');
  assert(slateWords('كِتَاب').length >= 2, 'كِتَاب appears under multiple letters in slate bank');
});

test('4. Full 8-resource bundle passes validateAllPedagogicalResources with disk & manifest checks', () => {
  const fileExists = (relPath: string) => fs.existsSync(path.resolve(ROOT_DIR, relPath));
  const result = validateAllPedagogicalResources(
    {
      alphabet: rawAlphabet,
      wordChallenges: rawWordChallenges,
      treasureStickers: rawTreasureStickers,
      animalShapes: rawAnimalShapes,
      animalDrawingBank: rawAnimalDrawingBank,
      wordSlateBank: rawWordSlateBank,
      numbers: rawNumbers,
      audioPhrases: rawAudioPhrases,
    },
    {
      expectedTaughtLanguageId: 'ar',
      expectedInstructionLanguageId: 'fr',
      fileExists,
      hasManifestKey: (key) => {
        const entry = manifest.entries[key];
        return Boolean(entry?.file && fileExists(`public/${entry.file}`));
      },
    }
  );
  assert(result.valid, `Bundle should be valid: ${JSON.stringify(result.issues)}`);
  assertEqual(
    result.data.alphabet.schemaVersion,
    PEDAGOGICAL_RESOURCE_SCHEMA_VERSION,
    'schemaVersion v1'
  );
});

test('5. Negative validation tests reject malformed schemas, missing/duplicate IDs, and broken references', () => {
  // 5a. Invalid schemaVersion
  const badSchema = validateAlphabetResource({ ...rawAlphabet, schemaVersion: 99 });
  assert(!badSchema.valid && badSchema.issues.some((i) => i.code === 'INVALID_SCHEMA_VERSION'), 'rejects bad schemaVersion');

  // 5b. Duplicate letter ID & out-of-range trace point
  const dupLetters = structuredClone(rawAlphabet);
  dupLetters.letters[1].id = dupLetters.letters[0].id;
  dupLetters.letters[0].tracePoints[0].x = 150;
  const badAlphabet = validateAlphabetResource(dupLetters);
  assert(!badAlphabet.valid, 'rejects duplicate letter id and out-of-range trace point');
  assert(badAlphabet.issues.some((i) => i.code === 'DUPLICATE_ID'), 'reports DUPLICATE_ID');
  assert(
    badAlphabet.issues.some((i) => i.code === 'TRACE_POINT_OUT_OF_RANGE'),
    'reports TRACE_POINT_OUT_OF_RANGE'
  );

  // 5c. Unknown illustrationId in word challenges & stickers
  const badChallenges = structuredClone(rawWordChallenges);
  badChallenges.items[0].illustrationId = 'unknown_pic';
  const chRes = validateWordChallengesResource(badChallenges);
  assert(!chRes.valid && chRes.issues.some((i) => i.code === 'UNKNOWN_ILLUSTRATION_ID'), 'rejects unknown illustrationId in challenges');

  const badStickers = structuredClone(rawTreasureStickers);
  badStickers.items[0].costStars = -5;
  const stRes = validateTreasureStickersResource(badStickers);
  assert(!stRes.valid && stRes.issues.some((i) => i.code === 'INVALID_COST_STARS'), 'rejects negative costStars');

  // 5d. Invalid shape geometry
  const badShapes = structuredClone(rawAnimalShapes);
  (badShapes.shapes.lion as { paths: string[] }).paths = [];
  const shRes = validateAnimalShapesResource(badShapes);
  assert(!shRes.valid && shRes.issues.some((i) => i.code === 'INVALID_PATHS'), 'rejects empty shape paths');

  // 5e. Cross-reference rejection: unknown letterId and unknown shape in animal bank
  const badAnimal = structuredClone(rawAnimalDrawingBank);
  badAnimal.items[0].letterId = 'nonexistent_letter';
  badAnimal.items[1].shape = 'nonexistent_shape';
  const anRes = validateAnimalDrawingBankResource(badAnimal, {
    validLetterIds: new Set(ARABIC_LETTERS.map((l) => l.id)),
    validShapeKeys: new Set(Object.keys(ANIMAL_SHAPES)),
  });
  assert(!anRes.valid, 'rejects broken cross-references in animal bank');
  assert(anRes.issues.some((i) => i.code === 'UNKNOWN_LETTER_ID'), 'reports UNKNOWN_LETTER_ID');
  assert(anRes.issues.some((i) => i.code === 'UNKNOWN_SHAPE_KEY'), 'reports UNKNOWN_SHAPE_KEY');

  // 5f. Unknown letterId & unknown illustrationId in slate bank
  const badSlate = structuredClone(rawWordSlateBank);
  badSlate.items[0].letterId = 'unknown_letter';
  badSlate.items[1].illustrationId = 'bad_story_img';
  const slRes = validateWordSlateBankResource(badSlate, {
    validLetterIds: new Set(ARABIC_LETTERS.map((l) => l.id)),
  });
  assert(!slRes.valid, 'rejects invalid slate references');
  assert(slRes.issues.some((i) => i.code === 'UNKNOWN_LETTER_ID'), 'reports slate UNKNOWN_LETTER_ID');
  assert(
    slRes.issues.some((i) => i.code === 'UNKNOWN_ILLUSTRATION_ID'),
    'reports slate UNKNOWN_ILLUSTRATION_ID'
  );

  // 5g. Numbers: missing audio file on disk + mismatched display
  const badNumbers = structuredClone(rawNumbers);
  badNumbers.numbers[0].display = '٠';
  badNumbers.numbers[1].audioFile = 'audio/ar/numbers/does_not_exist.mp3';
  const numRes = validateNumbersResource(badNumbers, {
    fileExists: (rel) => fs.existsSync(path.resolve(ROOT_DIR, rel)),
  });
  assert(!numRes.valid, 'rejects bad number display and missing audio file');
  assert(numRes.issues.some((i) => i.code === 'INVALID_DISPLAY'), 'reports INVALID_DISPLAY');
  assert(numRes.issues.some((i) => i.code === 'MISSING_AUDIO_FILE'), 'reports MISSING_AUDIO_FILE');

  // 5h. Audio phrases: missing manifest entry
  const badPhrases = structuredClone(rawAudioPhrases);
  badPhrases.phrases[0].id = 'inst_missing_from_manifest';
  const phRes = validateAudioPhrasesResource(badPhrases, {
    hasManifestKey: (key) => Boolean(manifest.entries[key]),
  });
  assert(
    !phRes.valid && phRes.issues.some((i) => i.code === 'MISSING_AUDIO_MANIFEST_ENTRY'),
    'rejects audio phrase absent from manifest'
  );
});

test('6. Fail-fast assertValidResource throws explicit error with ZERO silent fallback', () => {
  const invalidResult = validateAlphabetResource({ schemaVersion: 1, languageId: 'ar', letters: [] });
  let thrownMessage = '';
  try {
    assertValidResource(invalidResult, 'alphabet.json');
  } catch (err) {
    thrownMessage = err instanceof Error ? err.message : String(err);
  }
  assert(
    thrownMessage.includes('[AlifResources]') && thrownMessage.includes('alphabet.json'),
    `Expected explicit [AlifResources] error, got: "${thrownMessage}"`
  );
});

test('7. Real pre-build CLI rejects invalid externalized resource fixture with non-zero exit', () => {
  const tmpFile = path.join(os.tmpdir(), `alif-bad-alphabet-${Date.now()}.json`);
  fs.writeFileSync(
    tmpFile,
    JSON.stringify({ schemaVersion: 1, languageId: 'ar', letters: [{ id: 'broken' }] }, null, 2),
    'utf8'
  );
  try {
    let failedAsExpected = false;
    let stderrOutput = '';
    try {
      execFileSync(
        'npx',
        ['tsx', 'scripts/verify-curriculum.ts', '--resource-fixture', `alphabet=${tmpFile}`],
        { cwd: ROOT_DIR, stdio: 'pipe', encoding: 'utf8' }
      );
    } catch (err) {
      failedAsExpected = true;
      const execErr = err as { stderr?: string; status?: number };
      stderrOutput = execErr.stderr || '';
      assert(execErr.status !== 0, 'CLI must exit with non-zero status');
    }
    assert(failedAsExpected, 'verify-curriculum CLI must fail on invalid resource fixture');
    assert(
      stderrOutput.includes('[AlifResources][verify]'),
      `CLI stderr must report [AlifResources][verify], got: ${stderrOutput}`
    );
  } finally {
    if (fs.existsSync(tmpFile)) {
      fs.unlinkSync(tmpFile);
    }
  }
});

test('8. Single source of truth: src/data/*.ts facades hold zero hardcoded data & language.json points to JSON', () => {
  const facadeChecks: Array<{ file: string; expectedImport: string; forbiddenTokens: string[] }> = [
    {
      file: 'src/data/arabicCurriculum.ts',
      expectedImport: '../curriculum/resources/ar/alphabet.json',
      forbiddenTokens: ['أَسَد', 'Fennec Éclaireur', 'w_malik'],
    },
    {
      file: 'src/data/animalDrawingBank.ts',
      expectedImport: '../curriculum/resources/shared/animal-shapes.json',
      forbiddenTokens: ['M 105 32 C 122 20', 'an_alif_1', 'أَخْطَبُوط'],
    },
    {
      file: 'src/data/wordSlateBank.ts',
      expectedImport: '../curriculum/resources/ar/word-slate-bank.json',
      forbiddenTokens: ['sw_alif_1', 'sw_ya_4', 'أَمِير'],
    },
    {
      file: 'src/data/arabicNumbersCurriculum.ts',
      expectedImport: '../curriculum/resources/ar/numbers.json',
      forbiddenTokens: ['RAW_NUMBERS_0_TO_20', 'صِفْر', 'عِشْرُونَ'],
    },
    {
      file: 'src/data/frenchAudioPhrases.ts',
      expectedImport: '../curriculum/resources/instructions/fr/audio-phrases.json',
      forbiddenTokens: ['Écoute bien et touche la bonne lettre arabe.', 'Bravo ! C’est exactement ça.'],
    },
  ];

  for (const check of facadeChecks) {
    const src = fs.readFileSync(path.resolve(ROOT_DIR, check.file), 'utf8');
    assert(src.includes(check.expectedImport), `${check.file} must import ${check.expectedImport}`);
    assert(src.includes('assertValidResource'), `${check.file} must validate via assertValidResource`);
    for (const token of check.forbiddenTokens) {
      assert(!src.includes(token), `${check.file} must not duplicate hardcoded token "${token}"`);
    }
  }

  // Verify language.json points directly to externalized JSON files
  assertEqual(
    rawArabicLanguageConfig.resources.alphabetSourceRef,
    'src/curriculum/resources/ar/alphabet.json',
    'language.json alphabetSourceRef'
  );
  assertEqual(
    rawArabicLanguageConfig.resources.numbersSourceRef,
    'src/curriculum/resources/ar/numbers.json',
    'language.json numbersSourceRef'
  );
  assertEqual(
    rawArabicLanguageConfig.resources.animalDrawingSourceRef,
    'src/curriculum/resources/ar/animal-drawing-bank.json',
    'language.json animalDrawingSourceRef'
  );
  assertEqual(
    rawArabicLanguageConfig.resources.wordSlateSourceRef,
    'src/curriculum/resources/ar/word-slate-bank.json',
    'language.json wordSlateSourceRef'
  );
});

test('9. All 11 pedagogical activities render cleanly via SSR against JSON-backed facades with zero fetch', () => {
  const noop = () => {};
  const storage = makeMemoryStorage();
  const wrap = (child: React.ReactElement) =>
    React.createElement(CurriculumProvider, {
      initialLevelId: '1P',
      children: React.createElement(ProgressProvider, {
        storage,
        children: child,
      }),
    });

  const views: Array<[string, React.ReactElement]> = [
    ['AlphabetExplorer', React.createElement(AlphabetExplorer, { onPracticeTrace: noop })],
    ['NumbersView', React.createElement(NumbersView)],
    ['DrawAnimalsView', React.createElement(DrawAnimalsView)],
    ['TestVocalView', React.createElement(TestVocalView)],
    ['LetterHuntGame', React.createElement(LetterHuntGame, { initialChapter: 1, onBack: noop })],
    ['WordBuilderGame', React.createElement(WordBuilderGame, { onBack: noop })],
    ['CalligraphyTraceGame', React.createElement(CalligraphyTraceGame, { onBack: noop })],
    ['DrawMissingLetterGame', React.createElement(DrawMissingLetterGame, { onBack: noop })],
    ['MemoryPairsGame', React.createElement(MemoryPairsGame, { onBack: noop })],
    ['AlphabetOrderGame', React.createElement(AlphabetOrderGame, { onBack: noop })],
    ['TreasureChestView', React.createElement(TreasureChestView, { onBack: noop })],
  ];

  for (const [name, element] of views) {
    const html = renderToStaticMarkup(wrap(element));
    assert(html.length > 50, `${name} rendered non-empty HTML`);
  }
  assertEqual(fetchCallCount, 0, 'Zero network fetch calls during entire qualification suite');
});

globalThis.fetch = originalFetch;

console.log(`\nResult: ${passed}/${passed + failed} passed\n`);
if (failed > 0) {
  process.exit(1);
}

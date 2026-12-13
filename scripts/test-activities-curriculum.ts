/**
 * Automated qualification suite for ALIF-CURRICULUM-07 (07-A through 07-J + 07-CLOSURE):
 * Verifies all 10 newly migrated activities (plus full 11/11 curriculum integrity):
 *  - 100% 1P parity (lossless historical pools, rewards, bonuses, thresholds, difficulties)
 *  - Real React SSR rendering in BOTH 1P and unpublished alternative curriculum fixtures
 *  - Explicit resolution of 404 vs 408 letter-word associations (خُرُوف vs خَرُوف)
 *  - Pedagogical vs engine compatibility rejection tests across all 10 activities
 *  - Zero network calls, zero 2P publication, zero hardcoded 1P branches in components
 *
 * Run with: npx tsx scripts/test-activities-curriculum.ts
 */

import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import raw1pCurriculum from '../src/curriculum/levels/1p/curriculum.json';
import {
  DEFAULT_CURRICULUM_SOURCES,
  createCurriculumManager,
  curriculumManager,
} from '../src/curriculum/curriculumRegistry';
import { CurriculumProvider } from '../src/curriculum/CurriculumContext';
import { validateCurriculum } from '../src/curriculum/curriculumValidator';
import type { ActivityConfig } from '../src/curriculum/types';

interface MutableCurriculumActivity {
  id: string;
  enabled?: boolean;
  labelFr?: string;
  labelAr?: string;
  questionsPerSession?: number;
  rewardStars?: number;
  defaultDifficultyId?: string;
  usesDynamicEnrichment?: boolean;
  consumesDynamicCache?: boolean;
  params?: Record<string, unknown>;
  difficulties?: Array<Record<string, unknown>>;
}

interface MutableCurriculumDoc {
  schemaVersion: number;
  metadata: Record<string, unknown>;
  activities: MutableCurriculumActivity[];
}
import {
  filterWordEntriesByAllowedLexicalIds,
  getCurriculumAnimalOccurrencesForLetter,
  getCurriculumSlateOccurrencesForLetter,
  resolveAlphabetConfig,
  resolveAlphabetOrderConfig,
  resolveCalligraphyConfig,
  resolveDrawAnimalsConfig,
  resolveDrawMissingLetterConfig,
  resolveLetterHuntConfig,
  resolveMemoryConfig,
  resolveTreasureChestConfig,
  resolveVocalConfig,
  resolveWordBuilderConfig,
  validateActivityCurriculumConfig,
  validateCurriculumActivitiesCompatibility,
} from '../src/curriculum/activityConfig';
import { ProgressProvider } from '../src/context/ProgressContext';
import {
  ARABIC_LETTERS,
  TREASURE_STICKERS,
  WORD_CHALLENGES,
} from '../src/data/arabicCurriculum';
import { ANIMAL_DRAWING_BANK } from '../src/data/animalDrawingBank';
import { SLATE_WORDS_BANK } from '../src/data/wordSlateBank';
import {
  getAllVerifiedLocalWords,
  wordContainsTargetLetter,
} from '../src/utils/alifWordBank';
import { createLexicalCatalog } from '../src/utils/lexicalCatalog';
import {
  buildStaticTreasureDeck,
  createTreasureRound,
  evaluateTreasureDrop,
} from '../src/utils/treasureGameEngine';
import { AlphabetExplorer } from '../src/components/AlphabetExplorer';
import { DrawAnimalsView } from '../src/components/DrawAnimalsView';
import { LetterHuntGame } from '../src/components/games/LetterHuntGame';
import { WordBuilderGame } from '../src/components/games/WordBuilderGame';
import { CalligraphyTraceGame } from '../src/components/games/CalligraphyTraceGame';
import { DrawMissingLetterGame } from '../src/components/games/DrawMissingLetterGame';
import { MemoryPairsGame } from '../src/components/games/MemoryPairsGame';
import { AlphabetOrderGame } from '../src/components/games/AlphabetOrderGame';
import { TreasureChestView } from '../src/components/TreasureChestView';
import { TestVocalView } from '../src/components/TestVocalView';

const ROOT_DIR = path.resolve(process.cwd());

// Strictly guarantee zero network calls during the entire test run
let fetchCalls = 0;
const originalFetch = globalThis.fetch;
(globalThis as unknown as { fetch: typeof fetch }).fetch = (async () => {
  fetchCalls += 1;
  throw new Error('Unexpected network fetch call during offline curriculum test!');
}) as typeof fetch;

interface TestResult {
  name: string;
  passed: boolean;
  error?: string;
}

const results: TestResult[] = [];

function assert(condition: unknown, message: string): void {
  if (!condition) {
    throw new Error(message);
  }
}

function assertEqual<T>(actual: T, expected: T, message: string): void {
  if (actual !== expected) {
    throw new Error(`${message} (expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)})`);
  }
}

function test(name: string, fn: () => void): void {
  try {
    fn();
    results.push({ name, passed: true });
    console.log(`  ✓ ${name}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    results.push({ name, passed: false, error: msg });
    console.error(`  ✗ ${name}\n    → ${msg}`);
  }
}

function clone1pRaw(): MutableCurriculumDoc {
  return JSON.parse(JSON.stringify(raw1pCurriculum)) as MutableCurriculumDoc;
}

function buildAltCurriculumRaw(
  mutator: (doc: MutableCurriculumDoc) => void
): MutableCurriculumDoc {
  const doc = clone1pRaw();
  doc.metadata = {
    ...doc.metadata,
    id: '2P',
    code: '2P',
    labelFr: '2P Test Fixture (Non publié)',
    shortLabelFr: '2P Fixture',
    status: 'active',
  };
  mutator(doc);
  return doc;
}

function renderWithCurriculum(
  element: React.ReactElement,
  customRaw?: MutableCurriculumDoc
): string {
  if (!customRaw) {
    return renderToStaticMarkup(
      React.createElement(
        ProgressProvider,
        {
          children: React.createElement(CurriculumProvider, {
            levelId: '1P',
            children: element,
          }),
        }
      )
    );
  }

  const manager = createCurriculumManager({
    '1P': raw1pCurriculum,
    '2P': customRaw,
  });

  return renderToStaticMarkup(
    React.createElement(
      ProgressProvider,
      {
        children: React.createElement(CurriculumProvider, {
          manager,
          levelId: '2P',
          children: element,
        }),
      }
    )
  );
}

function getActivityFrom1P(id: ActivityConfig['id']): ActivityConfig {
  const found = curriculumManager.getActivityConfig(id, '1P');
  assert(found, `Activity "${id}" must exist in 1P curriculum`);
  return found!;
}

console.log('\n=== ALIF-CURRICULUM-07 — Suite de qualification des 10 activités migrées ===\n');

// ---------------------------------------------------------------------------
// 1. Global 1P integrity & 404 vs 408 reconciliation
// ---------------------------------------------------------------------------
test('1. 1P curriculum passes structural, pedagogical, and engine validation (11/11 activities)', () => {
  const validated = validateCurriculum(raw1pCurriculum);
  assert(validated.valid && validated.curriculum, '1P curriculum must pass structural validation');
  assertEqual(validated.curriculum!.activities.length, 11, '1P must declare 11 activities');

  const compat = validateCurriculumActivitiesCompatibility(validated.curriculum!);
  assert(
    compat.valid,
    `1P compatibility failed: ${compat.issues.map((i) => `${i.activityId}:${i.code}:${i.message}`).join('; ')}`
  );
  for (const [id, raw] of Object.entries(DEFAULT_CURRICULUM_SOURCES)) {
    const discovered = validateCurriculum(raw);
    assert(discovered.valid && discovered.curriculum?.metadata.id === id, id + ' must be a valid discovered program');
  }
  assert(curriculumManager.hasCurriculum('1P') && curriculumManager.hasCurriculum('2P'), '1P and 2P must be active');

  assertEqual(Object.keys(DEFAULT_CURRICULUM_SOURCES)[0], '1P', 'Default published curriculum must be 1P');
});

test('2. Exact 404 vs 408 letter-word association reconciliation (خُرُوف vs خَرُوف delta = 4 pairs)', () => {
  const catalog = createLexicalCatalog();
  const bankWords = getAllVerifiedLocalWords(null);

  assertEqual(bankWords.length, 121, 'alifWordBank verified local words count must remain 121');
  assertEqual(catalog.getAll().length, 122, 'LexicalCatalog must preserve all 122 distinct vocalized words');

  // Count distinct (letterId, arabicWord) associations in alifWordBank vs LexicalCatalog
  const bankPairs = new Set<string>();
  for (const letter of ARABIC_LETTERS) {
    for (const w of bankWords) {
      if (wordContainsTargetLetter(w.arabicWord, letter.letter)) {
        bankPairs.add(`${letter.id}|${w.arabicWord}`);
      }
    }
  }
  const catalogPairs = new Set<string>();
  for (const assoc of catalog.getAllLetterAssociations()) {
    catalogPairs.add(`${assoc.letterId}|${assoc.arabicText}`);
  }

  assertEqual(bankPairs.size, 404, 'alifWordBank letter-word pairs must equal 404');
  assertEqual(catalogPairs.size, 408, 'LexicalCatalog letter-word pairs must equal 408');

  const extraPairs = [...catalogPairs].filter((pair) => !bankPairs.has(pair)).sort();
  assertEqual(extraPairs.length, 4, 'Exact delta between LexicalCatalog and alifWordBank must be 4 pairs');
  assertEqual(
    extraPairs.join(','),
    'fa|خُرُوف,kha|خُرُوف,ra|خُرُوف,waw|خُرُوف',
    'The 4 extra pairs must be exclusively the 4 letters of خُرُوف (kha, ra, waw, fa)'
  );
});

test('3. Historical asset pools remain 100% lossless (28 letters, 75 animals, 120 slate, 12 challenges, 8 stickers)', () => {
  const catalog = createLexicalCatalog();
  const historical = catalog.reconstructHistoricalSets();
  assertEqual(ARABIC_LETTERS.length, 28, '28 Arabic letters preserved');
  assertEqual(ANIMAL_DRAWING_BANK.length, 75, '75 historical animal drawing models preserved');
  assertEqual(historical.animalDrawingModels.length, 75, 'LexicalCatalog reconstructs 75 animal models');
  assertEqual(SLATE_WORDS_BANK.length, 120, '120 historical slate words preserved');
  assertEqual(historical.slateWords.length, 120, 'LexicalCatalog reconstructs 120 slate words');
  assertEqual(WORD_CHALLENGES.length, 12, '12 word challenges preserved');
  assertEqual(TREASURE_STICKERS.length, 8, '8 treasure stickers preserved');
});

// ---------------------------------------------------------------------------
// 2. Per-activity 1P parity + Alt fixture SSR rendering (07-A through 07-J)
// ---------------------------------------------------------------------------
const curriculum1P = curriculumManager.resolveCurriculum('1P').curriculum;

test('07-A AlphabetExplorer: 1P parity + alt 4-letter fixture SSR rendering', () => {
  const cfg = resolveAlphabetConfig(curriculum1P);
  assert(!cfg.usedFallback, '1P alphabet config should not fall back');
  assertEqual(cfg.letters.length, 28, '1P alphabet has 28 letters');
  assertEqual(cfg.usesDynamicEnrichment, true, '1P alphabet allows enrichment');

  const html1P = renderWithCurriculum(React.createElement(AlphabetExplorer));
  assert(html1P.includes('28 lettres'), '1P AlphabetExplorer must render "28 lettres"');
  assert(html1P.includes('Chapitre 1/28'), '1P AlphabetExplorer must render "Chapitre 1/28"');

  const altDoc = buildAltCurriculumRaw((doc) => {
    const act = doc.activities.find((a) => a.id === 'alphabet')!;
    act.params = { ...act.params, allowedLetterIds: 'alif,ba,ta,jim' };
    act.usesDynamicEnrichment = false;
  });
  const htmlAlt = renderWithCurriculum(React.createElement(AlphabetExplorer), altDoc);
  assert(htmlAlt.includes('4 lettres'), 'Alt AlphabetExplorer must render "4 lettres"');
  assert(htmlAlt.includes('Chapitre 1/4'), 'Alt AlphabetExplorer must render "Chapitre 1/4"');
});

test('07-B DrawAnimalsView: 1P parity + alt 3-letter/reward=4 fixture SSR rendering', () => {
  const cfg = resolveDrawAnimalsConfig(curriculum1P);
  assert(!cfg.usedFallback, '1P draw-animals config should not fall back');
  assertEqual(cfg.letters.length, 28, '1P draw-animals has 28 letters');
  assertEqual(cfg.rewardStars, 2, '1P draw-animals awards 2 stars');

  const alifAnimals = getCurriculumAnimalOccurrencesForLetter('alif', cfg.allowedAnimalIds);
  assert(alifAnimals.length >= 2, '1P Alif must keep all its curated animal drawing models');

  const html1P = renderWithCurriculum(React.createElement(DrawAnimalsView));
  assert(html1P.includes('1/28'), '1P DrawAnimalsView must show "1/28"');
  assert(html1P.includes('28 lettres'), '1P DrawAnimalsView must show "28 lettres"');

  const altDoc = buildAltCurriculumRaw((doc) => {
    const act = doc.activities.find((a) => a.id === 'draw-animals')!;
    act.rewardStars = 4;
    act.params = {
      ...act.params,
      allowedLetterIds: 'alif,ba,ta',
      allowedAnimalIds: alifAnimals[0].id,
    };
  });
  const altValidation = validateCurriculum(altDoc);
  assert(altValidation.valid && altValidation.curriculum, 'Alt draw-animals doc must validate');
  const altCfg = resolveDrawAnimalsConfig(altValidation.curriculum!);
  assertEqual(altCfg.letters.length, 3, 'Alt draw-animals has 3 letters');
  assertEqual(altCfg.rewardStars, 4, 'Alt draw-animals has rewardStars=4');
  const altAlifAnimals = getCurriculumAnimalOccurrencesForLetter('alif', altCfg.allowedAnimalIds);
  assertEqual(altAlifAnimals.length, 1, 'Alt draw-animals restricts animal pool to 1 model');

  const htmlAlt = renderWithCurriculum(React.createElement(DrawAnimalsView), altDoc);
  assert(htmlAlt.includes('1/3'), 'Alt DrawAnimalsView must show "1/3"');
  assert(htmlAlt.includes('3 lettres'), 'Alt DrawAnimalsView must show "3 lettres"');
});

test('07-C LetterHuntGame: 1P parity + alt 4-round/3-choice/5-letter fixture SSR rendering', () => {
  const cfg = resolveLetterHuntConfig(curriculum1P);
  assert(!cfg.usedFallback, '1P letter-hunt config should not fall back');
  assertEqual(cfg.letters.length, 28, '1P letter-hunt has 28 letters');
  assertEqual(cfg.questionsPerSession, 8, '1P letter-hunt has 8 questions');
  assertEqual(cfg.choicesCount, 4, '1P letter-hunt has 4 choices');
  assertEqual(cfg.rewardStars, 2, '1P letter-hunt first-try reward is 2');
  assertEqual(cfg.retryRewardStars, 1, '1P letter-hunt retry reward is 1');
  assertEqual(cfg.highScoreThreshold, 7, '1P letter-hunt high score threshold is 7');
  assertEqual(cfg.highScoreBonusStars, 3, '1P letter-hunt high score bonus is 3');
  assertEqual(cfg.standardBonusStars, 1, '1P letter-hunt standard bonus is 1');

  const html1P = renderWithCurriculum(React.createElement(LetterHuntGame));
  assert(html1P.includes('Manche 1/8'), '1P LetterHuntGame must render "Manche 1/8"');

  const altDoc = buildAltCurriculumRaw((doc) => {
    const act = doc.activities.find((a) => a.id === 'letter-hunt')!;
    act.questionsPerSession = 4;
    act.rewardStars = 3;
    act.params = {
      ...act.params,
      allowedLetterIds: 'alif,ba,ta,tha,jim',
      choicesCount: 3,
      highScoreThreshold: 3,
      supportsChapterFilter: false,
    };
  });
  const htmlAlt = renderWithCurriculum(React.createElement(LetterHuntGame), altDoc);
  assert(htmlAlt.includes('Manche 1/4'), 'Alt LetterHuntGame must render "Manche 1/4"');
  // Ensure only 3 choice tiles appear in the answer grid
  const choiceMatches = htmlAlt.match(/font-arabic leading-none mb-1\.5/g) ?? [];
  assertEqual(choiceMatches.length, 3, 'Alt LetterHuntGame must render exactly 3 choices');
});

test('07-D WordBuilderGame: 1P parity + alt 3-word/custom-difficulty fixture SSR rendering', () => {
  const cfg = resolveWordBuilderConfig(curriculum1P);
  assert(!cfg.usedFallback, '1P word-builder config should not fall back');
  assertEqual(cfg.questionsPerSession, 6, '1P word-builder has 6 words/session');
  assertEqual(cfg.minWordLetters, 3, '1P word-builder minWordLetters is 3');
  assertEqual(cfg.maxWordLetters, 5, '1P word-builder maxWordLetters is 5');
  assertEqual(cfg.rewardStars, 3, '1P word-builder reward is 3');
  assertEqual(cfg.completionBonusStars, 2, '1P word-builder completion bonus is 2');
  assertEqual(cfg.difficulties.length, 2, '1P word-builder has 2 difficulties');
  assertEqual(cfg.defaultDifficultyId, 'discovery', '1P word-builder default difficulty is discovery');

  const html1P = renderWithCurriculum(React.createElement(WordBuilderGame));
  assert(html1P.includes('Mot 1/6 · Découverte'), '1P WordBuilderGame must render "Mot 1/6 · Découverte"');

  const altDoc = buildAltCurriculumRaw((doc) => {
    const act = doc.activities.find((a) => a.id === 'word-builder')!;
    act.questionsPerSession = 3;
    act.defaultDifficultyId = 'guided-trap';
    act.difficulties = [
      {
        id: 'guided-trap',
        labelFr: 'Défi 1 piège',
        shortLabel: '1 piège',
        params: { distractorCount: 1 },
      },
    ];
  });
  const htmlAlt = renderWithCurriculum(React.createElement(WordBuilderGame), altDoc);
  assert(
    htmlAlt.includes('Mot 1/3 · 1 piège'),
    'Alt WordBuilderGame must render "Mot 1/3 · 1 piège"'
  );
});

test('07-E CalligraphyTraceGame: 1P parity + alt 5-letter fixture SSR rendering', () => {
  const cfg = resolveCalligraphyConfig(curriculum1P);
  assert(!cfg.usedFallback, '1P calligraphy config should not fall back');
  assertEqual(cfg.letters.length, 28, '1P calligraphy has 28 letters');
  assertEqual(cfg.rewardStars, 3, '1P calligraphy reward is 3');

  const html1P = renderWithCurriculum(React.createElement(CalligraphyTraceGame));
  assert(html1P.includes('(1/28)'), '1P CalligraphyTraceGame must render "(1/28)"');
  assert(html1P.includes('28 lettres'), '1P CalligraphyTraceGame must render "28 lettres"');

  const altDoc = buildAltCurriculumRaw((doc) => {
    const act = doc.activities.find((a) => a.id === 'calligraphy')!;
    act.rewardStars = 5;
    act.params = { ...act.params, allowedLetterIds: 'alif,ba,ta,tha,jim' };
  });
  const htmlAlt = renderWithCurriculum(React.createElement(CalligraphyTraceGame), altDoc);
  assert(htmlAlt.includes('(1/5)'), 'Alt CalligraphyTraceGame must render "(1/5)"');
  assert(htmlAlt.includes('5 lettres'), 'Alt CalligraphyTraceGame must render "5 lettres"');
});

test('07-F DrawMissingLetterGame: 1P parity + LexicalCatalog slate reconstruction + alt fixture SSR', () => {
  const cfg = resolveDrawMissingLetterConfig(curriculum1P);
  assert(!cfg.usedFallback, '1P draw-missing-letter config should not fall back');
  assertEqual(cfg.letters.length, 28, '1P draw-missing-letter has 28 letters');
  assertEqual(cfg.rewardStars, 3, '1P draw-missing-letter reward is 3');

  // Verify curated beforeGap/afterGap are reconstructed losslessly through LexicalCatalog
  const alifSlate = getCurriculumSlateOccurrencesForLetter('alif', cfg.allowedSlateIds);
  assert(alifSlate.length >= 3, '1P Alif must keep all its curated slate occurrences');
  assert(
    alifSlate.every((o) => o.beforeGap !== undefined && o.afterGap !== undefined),
    'All reconstructed slate occurrences must preserve beforeGap/afterGap'
  );

  const html1P = renderWithCurriculum(React.createElement(DrawMissingLetterGame));
  assert(html1P.includes('(1/28)'), '1P DrawMissingLetterGame must render "(1/28)"');
  assert(html1P.includes('28 lettres'), '1P DrawMissingLetterGame must render "28 lettres"');

  const altDoc = buildAltCurriculumRaw((doc) => {
    const act = doc.activities.find((a) => a.id === 'draw-missing-letter')!;
    act.rewardStars = 4;
    act.params = {
      ...act.params,
      allowedLetterIds: 'alif,ba,ta,jim',
      allowedSlateIds: alifSlate[0].id,
    };
  });
  const htmlAlt = renderWithCurriculum(React.createElement(DrawMissingLetterGame), altDoc);
  assert(htmlAlt.includes('(1/4)'), 'Alt DrawMissingLetterGame must render "(1/4)"');
  assert(htmlAlt.includes('4 lettres'), 'Alt DrawMissingLetterGame must render "4 lettres"');
});

test('07-G MemoryPairsGame: 1P parity (zero AI enrichment) + alt 4-pair fixture SSR rendering', () => {
  const cfg = resolveMemoryConfig(curriculum1P);
  assert(!cfg.usedFallback, '1P memory config should not fall back');
  assertEqual(cfg.pairsCount, 6, '1P memory has 6 pairs');
  assertEqual(cfg.fastMovesThreshold, 10, '1P memory fastMovesThreshold is 10');
  assertEqual(cfg.fastRewardStars, 6, '1P memory fastRewardStars is 6');
  assertEqual(cfg.standardRewardStars, 4, '1P memory standardRewardStars is 4');
  assertEqual(cfg.usesDynamicEnrichment, false, '1P memory must never run active AI enrichment');

  const html1P = renderWithCurriculum(React.createElement(MemoryPairsGame));
  assert(html1P.includes('Paires : 0/6'), '1P MemoryPairsGame must render "Paires : 0/6"');

  const altDoc = buildAltCurriculumRaw((doc) => {
    const act = doc.activities.find((a) => a.id === 'memory')!;
    act.params = {
      ...act.params,
      pairsCount: 4,
      fastMovesThreshold: 7,
      fastRewardStars: 5,
      standardRewardStars: 2,
    };
  });
  const htmlAlt = renderWithCurriculum(React.createElement(MemoryPairsGame), altDoc);
  assert(htmlAlt.includes('Paires : 0/4'), 'Alt MemoryPairsGame must render "Paires : 0/4"');
});

test('07-H AlphabetOrderGame: 1P parity + alt custom groups fixture SSR rendering', () => {
  const cfg = resolveAlphabetOrderConfig(curriculum1P);
  assert(!cfg.usedFallback, '1P alphabet-order config should not fall back');
  assertEqual(cfg.defaultDifficultyId, 'all', '1P alphabet-order default group is all');
  assertEqual(cfg.difficulties.length, 5, '1P alphabet-order has 5 groups');
  assertEqual(cfg.difficulties[0].letters.length, 28, 'all group has 28 letters');
  assertEqual(cfg.difficulties[0].rewardStars, 12, 'all group awards 12 stars');
  assertEqual(cfg.difficulties[1].rewardStars, 5, 'g1 group awards 5 stars');

  const html1P = renderWithCurriculum(React.createElement(AlphabetOrderGame));
  assert(html1P.includes('28/28'), '1P AlphabetOrderGame must render "28/28"');

  const altDoc = buildAltCurriculumRaw((doc) => {
    const act = doc.activities.find((a) => a.id === 'alphabet-order')!;
    act.defaultDifficultyId = 'first-6';
    act.difficulties = [
      {
        id: 'first-6',
        labelFr: 'Premières lettres (6)',
        shortLabel: '1-6',
        params: { startOrder: 1, endOrder: 6, rewardStars: 4 },
      },
      {
        id: 'next-6',
        labelFr: 'Suite (7 à 12)',
        shortLabel: '7-12',
        params: { startOrder: 7, endOrder: 12, rewardStars: 4 },
      },
    ];
  });
  const htmlAlt = renderWithCurriculum(React.createElement(AlphabetOrderGame), altDoc);
  assert(htmlAlt.includes('Premières lettres (6)'), 'Alt AlphabetOrderGame must render custom group label');
  assert(htmlAlt.includes('6/6'), 'Alt AlphabetOrderGame must render "6/6"');
});

test('07-I TreasureChestView & treasureGameEngine: 1P parity, custom fixture SSR, single-award & visual uniqueness', () => {
  const cfg = resolveTreasureChestConfig(curriculum1P);
  assert(!cfg.usedFallback, '1P treasure-chest config should not fall back');
  assertEqual(cfg.defaultDifficultyId, 'medium', '1P treasure-chest default difficulty is medium');
  assertEqual(cfg.difficulties.length, 3, '1P treasure-chest has 3 difficulties (4/6/8)');
  assertEqual(cfg.rewardStarsMin, 1, '1P treasure-chest rewardStarsMin is 1');
  assertEqual(cfg.rewardStarsMax, 10, '1P treasure-chest rewardStarsMax is 10');

  const html1P = renderWithCurriculum(React.createElement(TreasureChestView));
  assert(html1P.includes('0 / 6 trésors'), '1P TreasureChestView must render "0 / 6 trésors"');
  assert(html1P.includes('Facile'), '1P TreasureChestView must render "Facile"');
  assert(html1P.includes('Intermédiaire'), '1P TreasureChestView must render "Intermédiaire"');
  assert(html1P.includes('Difficile'), '1P TreasureChestView must render "Difficile"');

  // Verify custom fixture with 3-word difficulty, reward 2..5, and restricted lexical pool (>= 6 unique visuals)
  const catalog = createLexicalCatalog();
  const seenVisuals = new Set<string>();
  const sampleLexIds: string[] = [];
  for (const w of getAllVerifiedLocalWords(null)) {
    const vKey = `${w.visual.type}:${w.visual.id}`;
    if (seenVisuals.has(vKey)) continue;
    const lex = catalog.getByVocalizedText(w.arabicWord);
    if (!lex) continue;
    seenVisuals.add(vKey);
    sampleLexIds.push(lex.id);
    if (sampleLexIds.length >= 8) break;
  }
  assert(sampleLexIds.length >= 6, 'Must find at least 6 distinct-visual lexical entries for fixture');
  const altDoc = buildAltCurriculumRaw((doc) => {
    const act = doc.activities.find((a) => a.id === 'treasure-chest')!;
    act.defaultDifficultyId = 'mini';
    act.params = {
      ...act.params,
      rewardStarsMin: 2,
      rewardStarsMax: 5,
      allowedLexicalIds: sampleLexIds.join(','),
    };
    act.difficulties = [
      { id: 'mini', labelFr: '3 mots', shortLabel: 'Mini', params: { pairsCount: 3 } },
      { id: 'duo', labelFr: '5 mots', shortLabel: 'Moyen', params: { pairsCount: 5 } },
    ];
  });
  const htmlAlt = renderWithCurriculum(React.createElement(TreasureChestView), altDoc);
  assert(htmlAlt.includes('0 / 3 trésors'), 'Alt TreasureChestView must render "0 / 3 trésors"');
  assert(htmlAlt.includes('Mini'), 'Alt TreasureChestView must render custom difficulty "Mini"');

  // Engine invariant check: custom count, reward bounds, unique visuals, single-award guarantee
  const allowedEntries = filterWordEntriesByAllowedLexicalIds(
    getAllVerifiedLocalWords(null),
    sampleLexIds,
    catalog
  );
  const deck = buildStaticTreasureDeck({
    difficulty: 'mini',
    count: 3,
    manifest: null,
    allowedEntries,
  });
  assertEqual(deck.length, 3, 'Custom static treasure deck must build exactly 3 slots');
  const round = createTreasureRound({
    roundId: 99,
    difficulty: 'mini',
    count: 3,
    rewardRange: { min: 2, max: 5 },
    candidates: deck,
  });
  assertEqual(round.totalCount, 3, 'Custom round totalCount must be 3');
  assert(
    round.slots.every((s) => s.rewardStars >= 2 && s.rewardStars <= 5),
    'All treasure rewards must fall within configured [2..5] range'
  );
  const visualKeys = new Set(round.slots.map((s) => `${s.entry.visual.type}:${s.entry.visual.id}`));
  assertEqual(visualKeys.size, 3, 'All treasure slots must have unique visuals');

  // Wrong drop: zero stars, zero state mutation
  const wrongEval = evaluateTreasureDrop(round, round.slots[0].id, round.slots[1].id);
  assertEqual(wrongEval.outcome, 'wrong', 'Mismatched drop must return wrong');
  assertEqual(wrongEval.awardedStars, 0, 'Mismatched drop must award 0 stars');

  // Correct drop then duplicate drop: single-award guarantee
  const okEval = evaluateTreasureDrop(round, round.slots[0].id, round.slots[0].id);
  assertEqual(okEval.outcome, 'correct', 'Matching drop must succeed');
  assertEqual(okEval.awardedStars, round.slots[0].rewardStars, 'Matching drop awards exact hidden stars');
  const dupEval = evaluateTreasureDrop(okEval.nextState, round.slots[0].id, round.slots[0].id);
  assertEqual(dupEval.outcome, 'ignored', 'Second drop on already-solved treasure must be ignored');
  assertEqual(dupEval.awardedStars, 0, 'Duplicate drop must award 0 stars');
});

test('07-J TestVocalView: 1P parity + alt 4-letter/reward=5 fixture SSR (zero mic/AI invocation)', () => {
  const cfg = resolveVocalConfig(curriculum1P);
  assert(!cfg.usedFallback, '1P vocal config should not fall back');
  assertEqual(cfg.letters.length, 28, '1P vocal has 28 letters');
  assertEqual(cfg.rewardStars, 2, '1P vocal reward is 2');
  assertEqual(cfg.targetType, 'letter', '1P vocal targetType is letter');

  const html1P = renderWithCurriculum(React.createElement(TestVocalView));
  assert(html1P.includes('Lettre 1/28'), '1P TestVocalView must render "Lettre 1/28"');
  assert(html1P.includes('Choisir (1/28)'), '1P TestVocalView must render "Choisir (1/28)"');

  const altDoc = buildAltCurriculumRaw((doc) => {
    const act = doc.activities.find((a) => a.id === 'vocal')!;
    act.rewardStars = 5;
    act.params = { ...act.params, allowedLetterIds: 'alif,ba,ta,jim' };
  });
  const htmlAlt = renderWithCurriculum(React.createElement(TestVocalView), altDoc);
  assert(htmlAlt.includes('Lettre 1/4'), 'Alt TestVocalView must render "Lettre 1/4"');
  assert(htmlAlt.includes('Choisir (1/4)'), 'Alt TestVocalView must render "Choisir (1/4)"');
});

// ---------------------------------------------------------------------------
// 3. Explicit rejection of incompatible pedagogical & engine configs
// ---------------------------------------------------------------------------
test('4. Rejects incompatible pedagogical & engine configs across all 10 activities', () => {
  // Alphabet: unknown letter ID (engine) + empty list (pedagogical)
  const badAlpha = validateActivityCurriculumConfig({
    ...getActivityFrom1P('alphabet'),
    params: { allowedLetterIds: 'not_a_letter' },
  });
  assert(!badAlpha.valid, 'Unknown letter ID must be rejected');
  assert(badAlpha.issues.some((i) => i.scope === 'engine' && i.code === 'UNKNOWN_LETTER_ID'), 'Must flag UNKNOWN_LETTER_ID as engine issue');

  // Draw-animals: unknown animal ID (engine)
  const badAnimals = validateActivityCurriculumConfig({
    ...getActivityFrom1P('draw-animals'),
    params: { allowedAnimalIds: 'animal-does-not-exist' },
  });
  assert(!badAnimals.valid, 'Unknown animal ID must be rejected');
  assert(badAnimals.issues.some((i) => i.scope === 'engine' && i.code === 'UNKNOWN_ANIMAL_MODEL_ID'), 'Must flag UNKNOWN_ANIMAL_MODEL_ID');

  // Letter-hunt: choicesCount > letters.length (pedagogical) and choicesCount > 6 (engine)
  const badHuntPed = validateActivityCurriculumConfig({
    ...getActivityFrom1P('letter-hunt'),
    params: { allowedLetterIds: 'alif,ba,ta', choicesCount: 4 },
  });
  assert(!badHuntPed.valid && !badHuntPed.pedagogicallyValid, 'choicesCount > letters.length must be pedagogically rejected');

  const badHuntEng = validateActivityCurriculumConfig({
    ...getActivityFrom1P('letter-hunt'),
    params: { choicesCount: 9 },
  });
  assert(!badHuntEng.valid && !badHuntEng.engineCompatible, 'choicesCount > 6 must be rejected by engine compatibility');

  // Word-builder: maxWordLetters > 10 (engine) and distractorCount > 4 (engine)
  const badWordLen = validateActivityCurriculumConfig({
    ...getActivityFrom1P('word-builder'),
    params: { minWordLetters: 3, maxWordLetters: 14 },
  });
  assert(!badWordLen.valid && !badWordLen.engineCompatible, 'maxWordLetters > 10 must fail engine compatibility');

  const badWordDist = validateActivityCurriculumConfig({
    ...getActivityFrom1P('word-builder'),
    difficulties: [{ id: 'x', labelFr: 'X', params: { distractorCount: 9 } }],
    defaultDifficultyId: 'x',
  });
  assert(!badWordDist.valid && !badWordDist.engineCompatible, 'distractorCount > 4 must fail engine compatibility');

  // Calligraphy: negative rewardStars (pedagogical)
  const badCallig = validateActivityCurriculumConfig({
    ...getActivityFrom1P('calligraphy'),
    rewardStars: -2,
  });
  assert(!badCallig.valid && !badCallig.pedagogicallyValid, 'Negative rewardStars must be rejected');

  // Draw-missing-letter: unknown slate ID (engine)
  const badSlate = validateActivityCurriculumConfig({
    ...getActivityFrom1P('draw-missing-letter'),
    params: { allowedSlateIds: 'slate-unknown-999' },
  });
  assert(!badSlate.valid && !badSlate.engineCompatible, 'Unknown slate ID must fail engine compatibility');

  // Memory: pairsCount exceeding unique visuals in allowedLexicalIds (pedagogical)
  const catalog = createLexicalCatalog();
  const twoIds = catalog.getAll().slice(0, 2).map((e) => e.id).join(',');
  const badMemory = validateActivityCurriculumConfig({
    ...getActivityFrom1P('memory'),
    params: { pairsCount: 6, allowedLexicalIds: twoIds },
  });
  assert(!badMemory.valid && !badMemory.pedagogicallyValid, 'Memory pairsCount > unique visuals must be rejected');

  // Alphabet-order: out-of-range startOrder/endOrder (1..35)
  const badOrder = validateActivityCurriculumConfig({
    ...getActivityFrom1P('alphabet-order'),
    difficulties: [{ id: 'bad', labelFr: 'Bad', params: { startOrder: 1, endOrder: 35 } }],
    defaultDifficultyId: 'bad',
  });
  assert(!badOrder.valid && !badOrder.engineCompatible, 'alphabet-order endOrder > 28 must fail engine compatibility');

  // Treasure-chest: rewardStarsMin > rewardStarsMax (pedagogical) & pairsCount > 12 (engine)
  const badTreasure = validateActivityCurriculumConfig({
    ...getActivityFrom1P('treasure-chest'),
    params: { rewardStarsMin: 12, rewardStarsMax: 4 },
    difficulties: [{ id: 'huge', labelFr: 'Huge', params: { pairsCount: 20 } }],
    defaultDifficultyId: 'huge',
  });
  assert(!badTreasure.valid && !badTreasure.pedagogicallyValid && !badTreasure.engineCompatible, 'Invalid treasure reward bounds & excessive pairsCount must be rejected');

  // Vocal: unsupported targetType="sentence" (engine)
  const badVocal = validateActivityCurriculumConfig({
    ...getActivityFrom1P('vocal'),
    params: { targetType: 'sentence' },
  });
  assert(!badVocal.valid && !badVocal.engineCompatible, 'Unsupported vocal targetType="sentence" must fail engine compatibility');
  assert(
    badVocal.issues.some((i) => i.code === 'ENGINE_UNSUPPORTED_TARGET_TYPE'),
    'Must emit ENGINE_UNSUPPORTED_TARGET_TYPE'
  );
});

// ---------------------------------------------------------------------------
// 4. Static Architectural Hygiene & Invariant Verification
// ---------------------------------------------------------------------------
test('5. All 11 activity components consume CurriculumContext with zero hardcoded 1P branches or JSON imports', () => {
  const activityFiles = [
    'src/components/AlphabetExplorer.tsx',
    'src/components/DrawAnimalsView.tsx',
    'src/components/NumbersView.tsx',
    'src/components/TreasureChestView.tsx',
    'src/components/TestVocalView.tsx',
    'src/components/games/LetterHuntGame.tsx',
    'src/components/games/WordBuilderGame.tsx',
    'src/components/games/CalligraphyTraceGame.tsx',
    'src/components/games/DrawMissingLetterGame.tsx',
    'src/components/games/MemoryPairsGame.tsx',
    'src/components/games/AlphabetOrderGame.tsx',
  ];

  for (const relPath of activityFiles) {
    const absPath = path.join(ROOT_DIR, relPath);
    const content = fs.readFileSync(absPath, 'utf8');
    assert(content.includes('useCurriculum'), `${relPath} must consume useCurriculum()`);
    assert(
      !content.includes('levels/1p/curriculum.json'),
      `${relPath} must never directly import levels/1p/curriculum.json`
    );
    assert(
      !/schoolLevelId\s*===?\s*['"]1P['"]/.test(content) &&
        !/activeLevelId\s*===?\s*['"]1P['"]/.test(content),
      `${relPath} must never branch on schoolLevelId === '1P'`
    );
  }
});

test('6. Zero network calls occurred throughout the entire qualification suite', () => {
  assertEqual(fetchCalls, 0, 'Offline curriculum test suite must perform zero fetch() calls');
});

// Restore fetch
(globalThis as unknown as { fetch: typeof fetch }).fetch = originalFetch;

const passedCount = results.filter((r) => r.passed).length;
const failedCount = results.length - passedCount;

console.log(`\nRésumé ALIF-CURRICULUM-07 : ${passedCount}/${results.length} tests réussis`);
if (failedCount > 0) {
  console.error(`${failedCount} test(s) en échec.`);
  process.exit(1);
}

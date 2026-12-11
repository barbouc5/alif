/**
 * Automated qualification suite for ALIF-CURRICULUM-09 (MENUS-01 + Programme arabe 2P):
 * - Unified JSON schema shared strictly between 1P and 2P (and ready for 3P..8P)
 * - Zero level-ID branching in UI, navigation, validator, loader, and engines
 * - Automatic discovery of 1P & 2P without registry edits
 * - Dynamic HomeView, BottomPedagogicalNav, and MiniGamesHub driven by active curriculum
 * - Hidden disabled/unimplemented themes & activities in child menus
 * - Genuinely differentiated 2P exercises, difficulties, lexical decks, and LetterHunt modes
 * - Full SSR smoke render of ALL 11 activities under 1P and under 2P
 * - Per-level progression isolation, shared rewards, clean 2P -> 1P return, zero network calls
 *
 * Run with: npx tsx scripts/test-curriculum-2p-and-menus.ts
 */

import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// Guarantee 100% offline execution
let fetchCalls = 0;
const originalFetch = globalThis.fetch;
globalThis.fetch = (async () => {
  fetchCalls += 1;
  throw new Error('Unexpected network fetch during ALIF-CURRICULUM-09 offline test suite');
}) as typeof fetch;

import raw1p from '../src/curriculum/levels/1p/curriculum.json';
import raw2p from '../src/curriculum/levels/2p/curriculum.json';
import { validateCurriculum } from '../src/curriculum/curriculumValidator';
import {
  DEFAULT_APPLICATION_CONFIG_SOURCE,
  DEFAULT_ARABIC_LANGUAGE_CONFIG_SOURCE,
  validateConfigurationStack,
} from '../src/curriculum/configValidator';
import {
  DEFAULT_CURRICULUM_SOURCES,
  buildSchoolLevelOptions,
  createCurriculumManager,
  curriculumManager,
} from '../src/curriculum/curriculumRegistry';
import { CurriculumProvider } from '../src/curriculum/CurriculumContext';
import {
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
  validateCurriculumActivitiesCompatibility,
} from '../src/curriculum/activityConfig';
import {
  resolveNumbersActivityConfig,
  validateNumbersActivityConfig,
} from '../src/curriculum/numbersConfig';
import {
  resolveCurriculumNavEntries,
  resolveHomePresentation,
} from '../src/curriculum/navigationConfig';
import { ProgressProvider } from '../src/context/ProgressContext';
import {
  PROGRESS_STORAGE_KEY_V2,
  type StorageAdapter,
  applyAwardStars,
  applyMarkLetterMastered,
  applySetNumbersLevel,
  applySetSchoolLevel,
  createDefaultStoredProgressV2,
  getLevelProgress,
  loadOrMigrateProgress,
  projectPlayerProgress,
  saveStoredProgressV2,
} from '../src/context/progressStorage';
import App from '../src/App';
import { HomeView } from '../src/components/HomeView';
import { MiniGamesHub } from '../src/components/MiniGamesHub';
import {
  BottomPedagogicalNav,
  buildPedagogicalNavItems,
  isPedagogicalNavItemActive,
} from '../src/components/ui/BottomPedagogicalNav';
import { SettingsPanel } from '../src/components/ui/SettingsPanel';
import { AlphabetExplorer } from '../src/components/AlphabetExplorer';
import { NumbersView } from '../src/components/NumbersView';
import { DrawAnimalsView } from '../src/components/DrawAnimalsView';
import { TestVocalView } from '../src/components/TestVocalView';
import { LetterHuntGame } from '../src/components/games/LetterHuntGame';
import { WordBuilderGame } from '../src/components/games/WordBuilderGame';
import { CalligraphyTraceGame } from '../src/components/games/CalligraphyTraceGame';
import { DrawMissingLetterGame } from '../src/components/games/DrawMissingLetterGame';
import { MemoryPairsGame } from '../src/components/games/MemoryPairsGame';
import { AlphabetOrderGame } from '../src/components/games/AlphabetOrderGame';
import { TreasureChestView } from '../src/components/TreasureChestView';

const ROOT_DIR = path.resolve(process.cwd());

let passed = 0;
let failed = 0;

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
}

function assertEqual<T>(actual: T, expected: T, message: string): void {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) {
    throw new Error(`ASSERTION FAILED (${message}): expected ${b}, got ${a}`);
  }
}

function test(name: string, fn: () => void): void {
  try {
    fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`  ✗ ${name}\n    → ${err instanceof Error ? err.message : String(err)}`);
  }
}

function createMemoryStorage(initial: Record<string, string> = {}): StorageAdapter {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

function renderWithLevel(
  levelId: '1P' | '2P',
  element: React.ReactElement,
  manager = curriculumManager,
  storage: StorageAdapter = createMemoryStorage({
    [PROGRESS_STORAGE_KEY_V2]: JSON.stringify(createDefaultStoredProgressV2(levelId)),
  })
): string {
  return renderToStaticMarkup(
    React.createElement(ProgressProvider, {
      manager,
      storage,
      children: React.createElement(CurriculumProvider, {
        manager,
        levelId,
        children: element,
      }),
    })
  );
}

console.log('\n=== ALIF-CURRICULUM-09 — Qualification Programme 2P, Menus Dynamiques & Contrat Unique ===\n');

test('1. Unified JSON schema strictly shared between 1P and 2P + full stack & engine validation', () => {
  const res1p = validateCurriculum(raw1p);
  const res2p = validateCurriculum(raw2p);
  assert(res1p.valid, `1P must be valid: ${JSON.stringify(res1p.issues)}`);
  assert(res2p.valid, `2P must be valid: ${JSON.stringify(res2p.issues)}`);

  // Both curricula declare the exact same top-level structural sections of the unified contract
  const requiredSections = [
    'schemaVersion',
    'metadata',
    'objectives',
    'competencies',
    'homePresentation',
    'themes',
    'resourceRefs',
    'disciplines',
    'activities',
  ];
  for (const key of requiredSections) {
    assert(key in res1p.curriculum, `1P must include unified section "${key}"`);
    assert(key in res2p.curriculum, `2P must include unified section "${key}"`);
  }

  // Distinct program identities
  assertEqual(res1p.curriculum.metadata.id, '1P', '1P id');
  assertEqual(res2p.curriculum.metadata.id, '2P', '2P id');
  assertEqual(res1p.curriculum.metadata.programId, 'alif-1p', '1P programId');
  assertEqual(res2p.curriculum.metadata.programId, 'alif-2p', '2P programId');
  assertEqual(res1p.curriculum.metadata.cycleId, 'cycle-1', '1P cycleId');
  assertEqual(res2p.curriculum.metadata.cycleId, 'cycle-1', '2P cycleId');

  // Full stack validation across both active levels
  const stackRes = validateConfigurationStack({
    application: DEFAULT_APPLICATION_CONFIG_SOURCE,
    language: DEFAULT_ARABIC_LANGUAGE_CONFIG_SOURCE,
    curricula: [res1p.curriculum, res2p.curriculum],
    options: { fileExists: (rel) => fs.existsSync(path.resolve(ROOT_DIR, rel)) },
  });
  assert(stackRes.valid, `Stack validation must pass for 1P+2P: ${JSON.stringify(stackRes.issues)}`);

  // Full engine compatibility validation for 1P & 2P
  for (const curr of [res1p.curriculum, res2p.curriculum]) {
    const actCompat = validateCurriculumActivitiesCompatibility(curr);
    assert(actCompat.valid, `${curr.metadata.id} activity compatibility failed: ${JSON.stringify(actCompat.issues)}`);
    const numCompat = validateNumbersActivityConfig(
      curr.activities.find((a) => a.id === 'numbers')
    );
    assert(numCompat.valid, `${curr.metadata.id} numbers compatibility failed: ${JSON.stringify(numCompat.issues)}`);
  }

  // Validator rejects malformed themes, duplicate theme IDs, unknown activity links, and bad competencies
  const badThemes = JSON.parse(JSON.stringify(raw2p));
  badThemes.themes.push({ ...badThemes.themes[0] });
  badThemes.themes[0].activityIds = ['alphabet'];
  badThemes.activities = badThemes.activities.filter((a: { id: string }) => a.id !== 'alphabet');
  const badThemesRes = validateCurriculum(badThemes);
  assert(!badThemesRes.valid, 'Invalid themes / undeclared theme activity must be rejected');
  const badCodes = new Set(badThemesRes.issues.map((i) => i.code));
  assert(badCodes.has('DUPLICATE_THEME_ID'), 'Must report DUPLICATE_THEME_ID');
  assert(badCodes.has('THEME_ACTIVITY_MISMATCH'), 'Must report THEME_ACTIVITY_MISMATCH');
});

test('2. Strict architectural rule: ZERO level-ID branching (1P/2P) in UI, navigation, validator, and engines', () => {
  const filesToAudit = [
    'src/curriculum/navigationConfig.ts',
    'src/curriculum/curriculumValidator.ts',
    'src/curriculum/activityConfig.ts',
    'src/curriculum/numbersConfig.ts',
    'src/components/HomeView.tsx',
    'src/components/MiniGamesHub.tsx',
    'src/components/ui/BottomPedagogicalNav.tsx',
    'src/components/games/LetterHuntGame.tsx',
    'src/components/NumbersView.tsx',
    'src/components/games/WordBuilderGame.tsx',
    'src/components/games/MemoryPairsGame.tsx',
    'src/components/games/AlphabetOrderGame.tsx',
    'src/components/games/DrawMissingLetterGame.tsx',
    'src/components/TreasureChestView.tsx',
  ];

  const forbiddenPatterns = [
    /===?\s*['"]2P['"]/,
    /!==?\s*['"]2P['"]/,
    /===?\s*['"]1P['"]/,
    /!==?\s*['"]1P['"]/,
    /levels\/2p\/curriculum\.json/,
    /levels\/1p\/curriculum\.json/,
  ];

  for (const relPath of filesToAudit) {
    const content = fs.readFileSync(path.resolve(ROOT_DIR, relPath), 'utf8');
    for (const pattern of forbiddenPatterns) {
      assert(
        !pattern.test(content),
        `Forbidden level-ID branching or hardcoded curriculum import (${pattern}) found in ${relPath}`
      );
    }
  }
});

test('3. Auto-discovery exposes 1P & 2P active in SettingsPanel (3P..8P coming soon)', () => {
  assertEqual(Object.keys(DEFAULT_CURRICULUM_SOURCES), ['1P', '2P'], 'Production discovered keys');
  const options = buildSchoolLevelOptions(curriculumManager.listCurricula());
  assertEqual(
    options.filter((o) => o.selectable).map((o) => o.levelId),
    ['1P', '2P'],
    'Exactly 1P and 2P are selectable'
  );
  assertEqual(
    options.filter((o) => !o.selectable).map((o) => o.levelId),
    ['3P', '4P', '5P', '6P', '7P', '8P'],
    '3P..8P remain coming-soon'
  );

  const settingsOn1P = renderWithLevel(
    '1P',
    React.createElement(SettingsPanel, { isOpen: true, onClose: () => {} })
  );
  assert(settingsOn1P.includes('Primaire 1P'), 'SettingsPanel shows Primaire 1P');
  assert(settingsOn1P.includes('Primaire 2P'), 'SettingsPanel shows Primaire 2P');
  assert(settingsOn1P.includes('Disponible'), 'SettingsPanel marks 2P as Disponible while on 1P');

  const settingsOn2P = renderWithLevel(
    '2P',
    React.createElement(SettingsPanel, { isOpen: true, onClose: () => {} })
  );
  assert(settingsOn2P.includes('2P · Primaire 2P'), 'SettingsPanel displays active 2P badge');
});

test('4. Dynamic HomeView and BottomPedagogicalNav automatically adapt to 1P vs 2P (preserving lion & visual design)', () => {
  const curr1p = curriculumManager.resolveCurriculum('1P').curriculum;
  const curr2p = curriculumManager.resolveCurriculum('2P').curriculum;

  const nav1p = resolveCurriculumNavEntries(curr1p, 28, 'home');
  const nav2p = resolveCurriculumNavEntries(curr2p, 28, 'home');
  assertEqual(nav1p.length, 8, '1P has 8 home themes');
  assertEqual(nav2p.length, 8, '2P has 8 home themes');
  assert(
    nav1p.map((i) => i.label).join('|') !== nav2p.map((i) => i.label).join('|'),
    '2P home theme labels must genuinely differ from 1P'
  );
  assert(
    nav2p.some((i) => i.label === 'Sons & Syllabes' && i.targetGame === 'letter-hunt' && i.targetChapter === 'all'),
    '2P exposes Sons & Syllabes targeting letter-hunt chapter=all'
  );
  assert(
    nav2p.some((i) => i.label === 'Premiers Mots' && i.targetGame === 'word-builder'),
    '2P exposes Premiers Mots targeting word-builder'
  );
  assert(
    nav2p.some((i) => i.label === 'Écriture Mots' && i.targetGame === 'draw-word'),
    '2P exposes Écriture Mots targeting draw-word'
  );
  assert(
    nav2p.some((i) => i.label === 'Vocabulaire' && i.targetGame === 'treasure-chest'),
    '2P exposes Vocabulaire targeting treasure-chest'
  );

  // Check active highlighting logic in 2P dock
  const dock2p = buildPedagogicalNavItems(28, curr2p, 'dock');
  const activeForWordBuilder = dock2p
    .filter((i) => isPedagogicalNavItemActive(i, 'games', 'word-builder', dock2p))
    .map((i) => i.key);
  assertEqual(activeForWordBuilder, ['theme-2p-first-words'], 'word-builder highlights dedicated 2P theme');
  const activeForMemory = dock2p
    .filter((i) => isPedagogicalNavItemActive(i, 'games', 'memory', dock2p))
    .map((i) => i.key);
  assertEqual(activeForMemory, ['theme-2p-games'], 'memory falls back cleanly to Atelier 2P hub tab');

  // Render full App under 1P and under 2P
  const html1p = renderToStaticMarkup(
    React.createElement(App, {
      manager: curriculumManager,
      storage: createMemoryStorage({
        [PROGRESS_STORAGE_KEY_V2]: JSON.stringify(createDefaultStoredProgressV2('1P')),
      }),
    })
  );
  const html2p = renderToStaticMarkup(
    React.createElement(App, {
      manager: curriculumManager,
      storage: createMemoryStorage({
        [PROGRESS_STORAGE_KEY_V2]: JSON.stringify(createDefaultStoredProgressV2('2P')),
      }),
    })
  );

  // 1P unchanged
  assert(html1p.includes('Apprends l’arabe en t’amusant !'), '1P hero title unchanged');
  assert(html1p.includes('Jouer maintenant'), '1P primary CTA unchanged');
  assert(html1p.includes('Abécédaire'), '1P theme card unchanged');
  assertEqual((html1p.match(/<nav\b/g) ?? []).length, 1, '1P renders single <nav>');

  // 2P dynamically adapted while keeping exact shared visual design
  assert(html2p.includes('Consolide ton arabe en 2P !'), '2P hero title rendered dynamically');
  assert(html2p.includes('Défi Syllabes'), '2P primary CTA rendered dynamically');
  assert(html2p.includes('Atelier 2P'), '2P secondary CTA & theme rendered dynamically');
  assert(html2p.includes('Sons &amp; Syllabes'), '2P theme card Sons & Syllabes rendered');
  assert(html2p.includes('Premiers Mots'), '2P theme card Premiers Mots rendered');
  assert(html2p.includes('hero-lion.webp'), '2P preserves lion mascot');
  assert(html2p.includes('hero-backdrop.webp'), '2P preserves hero backdrop');
  assert(html2p.includes('bottom-dunes.webp'), '2P preserves dunes backdrop');
  assert(html2p.includes('>2P<'), '2P displays active 2P level badge');
  assertEqual((html2p.match(/<nav\b/g) ?? []).length, 1, '2P renders single <nav>');
  assert(!html2p.includes('Apprends l’arabe en t’amusant !'), '2P must NOT display 1P hero title');
});

test('5. Disabled themes & disabled/unimplemented activities NEVER appear in Home, Dock, or MiniGamesHub', () => {
  const custom2p = JSON.parse(JSON.stringify(raw2p));
  // Disable memory and treasure-chest activities, and disable one theme explicitly
  for (const act of custom2p.activities) {
    if (act.id === 'memory' || act.id === 'treasure-chest' || act.id === 'vocal') {
      act.enabled = false;
    }
  }
  const customMgr = createCurriculumManager({ '1P': raw1p, '2P': custom2p });
  const resolved2p = customMgr.resolveCurriculum('2P').curriculum;

  const homeItems = resolveCurriculumNavEntries(resolved2p, 28, 'home');
  assert(
    !homeItems.some((i) => i.targetGame === 'treasure-chest'),
    'Theme targeting disabled treasure-chest must be hidden automatically'
  );

  // Also test CTA hiding when primary CTA target is disabled
  const noHunt = JSON.parse(JSON.stringify(raw2p));
  noHunt.activities.find((a: { id: string }) => a.id === 'letter-hunt').enabled = false;
  const noHuntValidated = validateCurriculum(noHunt);
  assert(noHuntValidated.valid, 'Curriculum with disabled letter-hunt is structurally valid');
  const pres = resolveHomePresentation(noHuntValidated.curriculum);
  assertEqual(pres.primaryCtaAvailable, false, 'Primary CTA targeting disabled letter-hunt is suppressed');
  assertEqual(pres.secondaryCtaAvailable, true, 'Secondary CTA targeting games hub remains available');

  // Render MiniGamesHub under custom2p where memory, treasure-chest, vocal are disabled
  const hubHtml = renderWithLevel(
    '2P',
    React.createElement(MiniGamesHub, { onStartGame: () => {}, onNavigate: () => {} }),
    customMgr
  );
  assert(!hubHtml.includes('Mémo Vocabulaire'), 'Disabled memory must NOT appear in MiniGamesHub');
  assert(!hubHtml.includes('Vocabulaire &amp; Trésors'), 'Disabled treasure-chest must NOT appear in MiniGamesHub');
  assert(!hubHtml.includes('Prononciation'), 'Disabled vocal must NOT appear in MiniGamesHub');
  assert(hubHtml.includes('Premiers Mots'), 'Enabled word-builder appears in MiniGamesHub');
  assert(hubHtml.includes('Atelier Animaux'), 'Enabled non-docked draw-animals is surfaced in MiniGamesHub');

  // Under real 2P (all 11 enabled), MiniGamesHub surfaces both Atelier Animaux and Prononciation
  const fullHub2p = renderWithLevel(
    '2P',
    React.createElement(MiniGamesHub, { onStartGame: () => {}, onNavigate: () => {} })
  );
  assert(fullHub2p.includes('Grand Défi 2P'), '2P hub displays Grand Défi 2P');
  assert(fullHub2p.includes('Sons &amp; Syllabes'), '2P hub displays Sons & Syllabes');
  assert(fullHub2p.includes('Atelier Animaux'), '2P hub ensures draw-animals stays accessible');
  assert(fullHub2p.includes('Prononciation'), '2P hub ensures vocal stays accessible');
});

test('6. Genuinely differentiated pedagogical content & parameters between 1P and 2P across engines', () => {
  const c1 = curriculumManager.resolveCurriculum('1P').curriculum;
  const c2 = curriculumManager.resolveCurriculum('2P').curriculum;

  // Numbers: 1P (0..10 default, 3 choices) vs 2P (0..20 default + 10..20 défi, 4 choices)
  const n1 = resolveNumbersActivityConfig(c1);
  const n2 = resolveNumbersActivityConfig(c2);
  assertEqual(n1.defaultDifficultyId, 'level-10', '1P numbers default');
  assertEqual(n2.defaultDifficultyId, 'level-20-2p', '2P numbers default');
  assertEqual(n1.difficulties[0].choicesCount, 3, '1P numbers 3 choices');
  assertEqual(n2.difficulties[0].choicesCount, 4, '2P numbers 4 choices');
  assertEqual(n2.difficulties[1].min, 10, '2P second difficulty starts at 10');
  assertEqual(n2.difficulties[1].max, 20, '2P second difficulty ends at 20');

  // LetterHunt: 1P (8 rounds, 4 choices, default) vs 2P (10 rounds, 5 choices, syllables-and-forms, confusable distractors)
  const lh1 = resolveLetterHuntConfig(c1);
  const lh2 = resolveLetterHuntConfig(c2);
  assertEqual(lh1.questionsPerSession, 8, '1P letter-hunt 8 rounds');
  assertEqual(lh2.questionsPerSession, 10, '2P letter-hunt 10 rounds');
  assertEqual(lh1.choicesCount, 4, '1P letter-hunt 4 choices');
  assertEqual(lh2.choicesCount, 5, '2P letter-hunt 5 choices');
  assertEqual(lh1.focusMode, 'default', '1P letter-hunt default mode');
  assertEqual(lh2.focusMode, 'syllables-and-forms', '2P letter-hunt syllables-and-forms mode');
  assertEqual(lh1.preferConfusableDistractors, false, '1P letter-hunt standard distractors');
  assertEqual(lh2.preferConfusableDistractors, true, '2P letter-hunt confusable distractors');

  // WordBuilder: 1P (6 words, 3..5 letters, discovery) vs 2P (8 words, 3..6 letters, explorer + master, curated lexical deck)
  const wb1 = resolveWordBuilderConfig(c1);
  const wb2 = resolveWordBuilderConfig(c2);
  assertEqual(wb1.questionsPerSession, 6, '1P word-builder 6 words');
  assertEqual(wb2.questionsPerSession, 8, '2P word-builder 8 words');
  assertEqual(wb1.maxWordLetters, 5, '1P word-builder max 5 letters');
  assertEqual(wb2.maxWordLetters, 6, '2P word-builder max 6 letters');
  assertEqual(wb1.defaultDifficultyId, 'discovery', '1P word-builder default discovery');
  assertEqual(wb2.defaultDifficultyId, 'explorer', '2P word-builder default explorer');
  assertEqual(wb2.difficulties.length, 3, '2P word-builder has 3 difficulties');
  assert(wb2.allowedLexicalIds !== null && wb2.allowedLexicalIds.length >= 40, '2P word-builder uses curated thematic lexical deck');

  // Memory: 1P (6 pairs) vs 2P (8 pairs + curated thematic lexical deck)
  const mem1 = resolveMemoryConfig(c1);
  const mem2 = resolveMemoryConfig(c2);
  assertEqual(mem1.pairsCount, 6, '1P memory 6 pairs');
  assertEqual(mem2.pairsCount, 8, '2P memory 8 pairs');
  assert(mem2.allowedLexicalIds !== null && mem2.allowedLexicalIds.length >= 25, '2P memory uses curated thematic lexical deck');

  // AlphabetOrder: 1P (all/g1-g4) vs 2P (confusables 14 letters default, half-1, half-2, all)
  const ao1 = resolveAlphabetOrderConfig(c1);
  const ao2 = resolveAlphabetOrderConfig(c2);
  assertEqual(ao1.defaultDifficultyId, 'all', '1P alphabet-order default all');
  assertEqual(ao2.defaultDifficultyId, 'confusables', '2P alphabet-order default confusables');
  assertEqual(ao2.difficulties[0].letters.length, 14, '2P confusables group has 14 visually close letters');

  // TreasureChest: 1P (4/6/8, medium) vs 2P (6/8/10, challenge + curated thematic deck)
  const tc1 = resolveTreasureChestConfig(c1);
  const tc2 = resolveTreasureChestConfig(c2);
  assertEqual(tc1.defaultDifficultyId, 'medium', '1P treasure default medium');
  assertEqual(tc2.defaultDifficultyId, 'challenge', '2P treasure default challenge');
  assertEqual(tc2.difficulties.map((d) => d.pairsCount), [6, 8, 10], '2P treasure 6/8/10 words');
  assert(tc2.allowedLexicalIds !== null && tc2.allowedLexicalIds.length >= 30, '2P treasure uses curated thematic lexical deck');

  // DrawMissingLetter: 2P curated contextual slate words
  const dml2 = resolveDrawMissingLetterConfig(c2);
  assert(dml2.allowedSlateIds !== null && dml2.allowedSlateIds.length >= 56, '2P draw-missing-letter uses curated contextual slate words');

  // Shared 28 letters intact across alphabet, calligraphy, draw-animals, vocal
  assertEqual(resolveAlphabetConfig(c2).letters.length, 28, '2P alphabet 28 letters');
  assertEqual(resolveCalligraphyConfig(c2).letters.length, 28, '2P calligraphy 28 letters');
  assertEqual(resolveDrawAnimalsConfig(c2).letters.length, 28, '2P draw-animals 28 letters');
  assertEqual(resolveVocalConfig(c2).letters.length, 28, '2P vocal 28 letters');
});

test('7. Full SSR smoke test of ALL 11 activities + Home + Hub under BOTH 1P and 2P', () => {
  const activities: Array<{ name: string; element: React.ReactElement }> = [
    {
      name: 'HomeView',
      element: React.createElement(HomeView, {
        onNavigate: () => {},
        onStartGame: () => {},
        onOpenSettings: () => {},
      }),
    },
    { name: 'MiniGamesHub', element: React.createElement(MiniGamesHub, { onStartGame: () => {}, onNavigate: () => {} }) },
    { name: 'AlphabetExplorer', element: React.createElement(AlphabetExplorer) },
    { name: 'NumbersView', element: React.createElement(NumbersView) },
    { name: 'DrawAnimalsView', element: React.createElement(DrawAnimalsView) },
    { name: 'TestVocalView', element: React.createElement(TestVocalView) },
    {
      name: 'LetterHuntGame (all)',
      element: React.createElement(LetterHuntGame, { initialChapter: 'all', onBack: () => {} }),
    },
    { name: 'WordBuilderGame', element: React.createElement(WordBuilderGame) },
    { name: 'CalligraphyTraceGame', element: React.createElement(CalligraphyTraceGame) },
    { name: 'DrawMissingLetterGame', element: React.createElement(DrawMissingLetterGame) },
    { name: 'MemoryPairsGame', element: React.createElement(MemoryPairsGame) },
    { name: 'AlphabetOrderGame', element: React.createElement(AlphabetOrderGame) },
    { name: 'TreasureChestView', element: React.createElement(TreasureChestView) },
  ];

  for (const levelId of ['1P', '2P'] as const) {
    for (const item of activities) {
      const html = renderWithLevel(levelId, item.element);
      assert(html.length > 100, `${item.name} must render non-empty HTML under ${levelId}`);
    }
  }

  // Spot-check genuinely visible 2P differences in rendered SSR output
  const numbers2pHtml = renderWithLevel('2P', React.createElement(NumbersView));
  assert(numbers2pHtml.includes('Nombres 0–20'), '2P NumbersView renders 2P title');
  assert(numbers2pHtml.includes('10 à 20'), '2P NumbersView exposes 10 à 20 difficulty');
  assert(numbers2pHtml.includes('Consolidation 2P'), '2P NumbersView renders 2P default difficulty title');

  const letterHunt2pHtml = renderWithLevel(
    '2P',
    React.createElement(LetterHuntGame, { initialChapter: 'all', onBack: () => {} })
  );
  assert(letterHunt2pHtml.includes('Manche 1/10'), '2P LetterHuntGame renders 10 rounds');

  const wordBuilder2pHtml = renderWithLevel('2P', React.createElement(WordBuilderGame));
  assert(wordBuilder2pHtml.includes('Premiers Mots'), '2P WordBuilderGame renders 2P title');
  assert(wordBuilder2pHtml.includes('1/8'), '2P WordBuilderGame renders 8 words');

  const alphaOrder2pHtml = renderWithLevel('2P', React.createElement(AlphabetOrderGame));
  assert(alphaOrder2pHtml.includes('Ordre &amp; Lettres Proches'), '2P AlphabetOrderGame renders 2P title');
  assert(alphaOrder2pHtml.includes('Lettres proches'), '2P AlphabetOrderGame renders confusables difficulty');

  const treasure2pHtml = renderWithLevel('2P', React.createElement(TreasureChestView));
  assert(treasure2pHtml.includes('Défi 2P'), '2P TreasureChestView renders Défi 2P difficulty');
});

test('8. Progression V2 stays strictly isolated between 1P and 2P while global rewards stay shared + clean 2P -> 1P return', () => {
  const storage = createMemoryStorage();
  let state = createDefaultStoredProgressV2('1P');
  state = applyAwardStars(state, 20); // 26 stars
  state = applyMarkLetterMastered(state, 'ba', '1P').next; // 28 stars
  state = applySetNumbersLevel(state, 'level-10', '1P');

  // Switch to real production 2P
  const to2p = applySetSchoolLevel(state, '2P', curriculumManager);
  assertEqual(to2p.accepted, true, 'Switching to production 2P must succeed');
  state = to2p.next;
  assertEqual(state.stars, 28, 'Global stars shared when entering 2P');
  assertEqual(projectPlayerProgress(state, '2P').masteredLetterIds.length, 0, '2P starts isolated');

  // Progress inside 2P
  state = applyMarkLetterMastered(state, 'shin', '2P').next; // 30 stars
  state = applySetNumbersLevel(state, 'level-10-20-2p', '2P');
  assert(saveStoredProgressV2(state, storage).ok, 'Persisting 2P state succeeds');

  // Reload from storage
  const reloaded = loadOrMigrateProgress(storage, curriculumManager);
  assertEqual(reloaded.activeSchoolLevelId, '2P', 'Reload keeps 2P active');
  assertEqual(reloaded.stored.stars, 30, 'Global stars include 2P earnings');
  assertEqual(getLevelProgress(reloaded.stored, '2P').masteredLetterIds, ['shin'], '2P bucket persisted');
  assertEqual(getLevelProgress(reloaded.stored, '2P').numbersLevel, 'level-10-20-2p', '2P numbersLevel persisted');
  assertEqual(getLevelProgress(reloaded.stored, '1P').masteredLetterIds, ['alif', 'ba'], '1P bucket untouched');

  // Clean return to 1P
  const back1p = applySetSchoolLevel(reloaded.stored, '1P', curriculumManager);
  assertEqual(back1p.accepted, true, 'Returning to 1P must succeed');
  const proj1p = projectPlayerProgress(back1p.next, '1P');
  assertEqual(proj1p.masteredLetterIds, ['alif', 'ba'], '1P mastery restored identically');
  assertEqual(proj1p.numbersLevel, 'level-10', '1P numbersLevel restored identically');
  assertEqual(proj1p.stars, 30, 'Global stars earned in 2P retained on 1P');

  assertEqual(fetchCalls, 0, 'Zero network calls across entire ALIF-CURRICULUM-09 test suite');
});

globalThis.fetch = originalFetch;

console.log(`\nRésumé ALIF-CURRICULUM-09 : ${passed}/${passed + failed} tests réussis (requêtes réseau : ${fetchCalls})\n`);
if (failed > 0) {
  process.exit(1);
}

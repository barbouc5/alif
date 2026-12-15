/**
 * Automated verification suite for ALIF-CURRICULUM-08:
 * Global school level setting, registry-driven UI selector, active level indicator,
 * controlled transition, progression isolation, async cleanup, and fallback resilience.
 *
 * Covers Section 21 (A through E) and Section 19 with zero network requests and
 * zero extra npm dependencies.
 * Run with: npx tsx scripts/test-school-level-switch.ts
 */

import { deepStrictEqual } from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import raw1pCurriculum from '../src/curriculum/levels/1p/curriculum.json';
import {
  DEFAULT_CURRICULUM_SOURCES,
  buildSchoolLevelOptions,
  createCurriculumManager,
  curriculumManager,
} from '../src/curriculum/curriculumRegistry';
import { CurriculumProvider } from '../src/curriculum/CurriculumContext';
import {
  resolveAlphabetConfig,
  resolveLetterHuntConfig,
  resolveMemoryConfig,
  resolveTreasureChestConfig,
  resolveVocalConfig,
  resolveWordBuilderConfig,
  validateCurriculumActivitiesCompatibility,
} from '../src/curriculum/activityConfig';
import { resolveActiveNumbersDifficulty, resolveNumbersActivityConfig } from '../src/curriculum/numbersConfig';
import { ProgressProvider } from '../src/context/ProgressContext';
import { recoverSchoolLevel } from '../src/context/schoolLevelCheckpoint';
import {
  PROGRESS_SCHEMA_VERSION,
  PROGRESS_STORAGE_KEY_V2,
  type StorageAdapter,
  applyAwardStars,
  applyMarkLetterMastered,
  applySetActiveCompanion,
  applySetNumbersLevel,
  applySetSchoolLevel,
  applyToggleSound,
  applyUnlockSticker,
  createDefaultStoredProgressV2,
  getLevelProgress,
  loadOrMigrateProgress,
  projectPlayerProgress,
  saveStoredProgressV2,
} from '../src/context/progressStorage';
import {
  clearSessionSeenWords,
  getSessionSeenWords,
  markSessionWordSeen,
} from '../src/utils/pedagogicalContentService';
import {
  getEnrichmentStatus,
  resetEnrichmentQueue,
} from '../src/utils/dynamicEnrichmentService';
import { stopSpeech } from '../src/utils/soundEngine';
import App from '../src/App';
import { HomeView } from '../src/components/HomeView';
import { SettingsPanel } from '../src/components/ui/SettingsPanel';
import { AlphabetExplorer } from '../src/components/AlphabetExplorer';
import { NumbersView } from '../src/components/NumbersView';
import { LetterHuntGame } from '../src/components/games/LetterHuntGame';
import { TestVocalView } from '../src/components/TestVocalView';

const ROOT_DIR = path.resolve(process.cwd());

// Block all network requests to guarantee 100% offline execution
let fetchCalls = 0;
const originalFetch = globalThis.fetch;
(globalThis as unknown as { fetch: typeof fetch }).fetch = (async () => {
  fetchCalls += 1;
  throw new Error('Unexpected network fetch during ALIF-CURRICULUM-08 offline test suite');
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
    throw new Error(
      `${message} (expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)})`
    );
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

function createMemoryStorage(initial: Record<string, string> = {}): StorageAdapter & {
  dump(): Record<string, string>;
  writeCount: number;
} {
  const map = new Map<string, string>(Object.entries(initial));
  const adapter = {
    writeCount: 0,
    getItem(key: string): string | null {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string): void {
      adapter.writeCount += 1;
      map.set(key, value);
    },
    removeItem(key: string): void {
      map.delete(key);
    },
    dump(): Record<string, string> {
      return Object.fromEntries(map.entries());
    },
  };
  return adapter;
}

interface MutableActivity {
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

interface MutableCurriculum {
  schemaVersion: number;
  metadata: Record<string, unknown>;
  activities: MutableActivity[];
}

/**
 * Unpublished test-only alternative curriculum fixture (NEVER published in production registry).
 * Exercises reduced letters, custom number ranges, custom session counts, custom choices,
 * and custom rewards across multiple activities.
 */
function buildUnpublishedAlt2pFixture(status: 'active' | 'coming-soon' | 'disabled' = 'active'): MutableCurriculum {
  const doc = JSON.parse(JSON.stringify(raw1pCurriculum)) as MutableCurriculum;
  doc.metadata = {
    ...doc.metadata,
    id: '2P',
    code: '2P',
    labelFr: 'Primaire 2P (Fixture test)',
    labelAr: 'السنة الثانية ابتدائي',
    ageRangeFr: '6 – 7 ans',
    descriptionFr: 'Fixture interne de qualification multiniveau (non publiée).',
    status,
  };

  const alpha = doc.activities.find((a) => a.id === 'alphabet')!;
  alpha.params = { ...alpha.params, allowedLetterIds: 'alif,ba,ta,tha,jim' };

  const numbers = doc.activities.find((a) => a.id === 'numbers')!;
  numbers.defaultDifficultyId = 'range-0-5';
  numbers.difficulties = [
    {
      id: 'range-0-5',
      labelFr: 'Nombres de 0 à 5',
      shortLabel: '0–5',
      params: { min: 0, max: 5, choicesCount: 2, titleFr: 'Niveau 1 · 0 à 5', rangeLabelFr: '0 à 5' },
    },
    {
      id: 'range-5-15',
      labelFr: 'Nombres de 5 à 15',
      shortLabel: '5–15',
      params: { min: 5, max: 15, choicesCount: 4, titleFr: 'Niveau 2 · 5 à 15', rangeLabelFr: '5 à 15' },
    },
  ];

  const hunt = doc.activities.find((a) => a.id === 'letter-hunt')!;
  hunt.questionsPerSession = 4;
  hunt.rewardStars = 3;
  hunt.params = {
    ...hunt.params,
    allowedLetterIds: 'alif,ba,ta,tha,jim',
    choicesCount: 3,
    highScoreThreshold: 3,
  };

  const wordBuilder = doc.activities.find((a) => a.id === 'word-builder')!;
  wordBuilder.questionsPerSession = 3;

  const memory = doc.activities.find((a) => a.id === 'memory')!;
  memory.params = { ...memory.params, pairsCount: 4, fastMovesThreshold: 7 };

  const treasure = doc.activities.find((a) => a.id === 'treasure-chest')!;
  treasure.defaultDifficultyId = 'mini';
  treasure.params = { ...treasure.params, rewardStarsMin: 2, rewardStarsMax: 5 };
  treasure.difficulties = [
    { id: 'mini', labelFr: '3 mots', shortLabel: 'Mini', params: { pairsCount: 3 } },
    { id: 'std', labelFr: '5 mots', shortLabel: 'Moyen', params: { pairsCount: 5 } },
  ];

  const vocal = doc.activities.find((a) => a.id === 'vocal')!;
  vocal.rewardStars = 4;
  vocal.params = { ...vocal.params, allowedLetterIds: 'alif,ba,ta,tha,jim' };

  return doc;
}

function renderPanelAndHome(params: {
  manager: ReturnType<typeof createCurriculumManager>;
  storage: StorageAdapter;
}) {
  const { manager, storage } = params;
  const homeHtml = renderToStaticMarkup(
    React.createElement(App, { manager, storage })
  );

  // Render SettingsPanel explicitly open inside the same ProgressProvider -> CurriculumProvider chain
  const Wrapper: React.FC = () => {
    const resolved = loadOrMigrateProgress(storage, manager);
    return React.createElement(ProgressProvider, {
      manager,
      storage,
      children: React.createElement(CurriculumProvider, {
        manager,
        levelId: resolved.activeSchoolLevelId,
        children: React.createElement(SettingsPanel, {
          isOpen: true,
          onClose: () => {},
        }),
      }),
    });
  };
  const settingsHtml = renderToStaticMarkup(React.createElement(Wrapper));
  return { homeHtml, settingsHtml };
}

console.log('\n=== ALIF-CURRICULUM-08 — Suite de qualification du paramétrage global du niveau scolaire ===\n');

// ---------------------------------------------------------------------------
// A. Paramètres (Scénarios 1 à 7)
// ---------------------------------------------------------------------------
const shippedManager = createCurriculumManager({ '1P': DEFAULT_CURRICULUM_SOURCES['1P'], '2P': DEFAULT_CURRICULUM_SOURCES['2P'] });

test('A.1-4 Shipped 1P and 2P are active; unregistered levels are disabled', () => {
  const publishedKeys = Object.keys(DEFAULT_CURRICULUM_SOURCES);
  assert(publishedKeys.includes('1P') && publishedKeys.includes('2P'), 'Published levels are discovered');
  assertEqual(publishedKeys[0], '1P', 'Published default level must be 1P');

  const options = buildSchoolLevelOptions(shippedManager.listCurricula());
  assertEqual(options.length, 8, 'Must list all 8 Geneva primary levels (1P..8P)');
  assertEqual(options[0].levelId, '1P', 'First level must be 1P');
  assertEqual(options[0].selectable, true, '1P must be selectable');
  assertEqual(options[0].status, 'active', '1P must have status active');
  assertEqual(options[1].levelId, '2P', 'Second level must be 2P');
  assertEqual(options[1].selectable, true, '2P must be selectable');
  assertEqual(options[1].status, 'active', '2P must have status active');

  for (const opt of options.slice(2)) {
    assertEqual(opt.selectable, false, `${opt.levelId} must NOT be selectable in production`);
    assertEqual(opt.status, 'coming-soon', `${opt.levelId} must have status coming-soon`);
  }

  const storage = createMemoryStorage();
  const { homeHtml, settingsHtml } = renderPanelAndHome({
    manager: shippedManager,
    storage,
  });

  // HomeView selects "1P" and preserves its other core elements
  assert(homeHtml.includes('Niveau scolaire actif : Primaire 1P'), 'HomeView must carry active level aria-label for 1P');
  assert(/<select[^>]*data-home-level[^>]*>/.test(homeHtml), 'HomeView must render a native level selector');
  assert(/<option[^>]*value="1P"[^>]*selected=""/.test(homeHtml), 'Home selector must display the selected 1P option');
  assert(/<option[^>]*value="8P"[^>]*disabled=""/.test(homeHtml), 'Home selector must show unavailable 8P as disabled');
  assert(homeHtml.includes('hero-arabic-letters-and-numbers.jpg'), 'School level changes preserve the shared home illustration');
  assert(homeHtml.includes('bottom-dunes.webp'), 'HomeView must preserve the dunes backdrop');
  assert(homeHtml.includes('hero-backdrop.webp'), 'HomeView must preserve the hero palms backdrop');

  // SettingsPanel renders Niveau scolaire section with 1P & 2P active and 3P..8P disabled "À venir"
  assert(settingsHtml.includes('Niveau scolaire'), 'SettingsPanel must display "Niveau scolaire" section');
  assert(settingsHtml.includes('1P · Primaire 1P'), 'SettingsPanel must show active 1P badge');
  assert(settingsHtml.includes('aria-pressed="true"'), 'Active 1P button must have aria-pressed="true"');
  const comingSoonButtons = settingsHtml.match(/>À venir</g) ?? [];
  assertEqual(comingSoonButtons.length, 6, 'SettingsPanel must show exactly 6 "À venir" levels (3P..8P)');
  const disabledButtons = settingsHtml.match(/disabled=""/g) ?? [];
  assert(disabledButtons.length >= 6, 'All 6 unavailable school levels must be disabled');
});

test('A.5-6 Unavailable level selection is rejected and selecting already-active level is a strict no-op', () => {
  const initial = createDefaultStoredProgressV2('1P');
  const rejected3P = applySetSchoolLevel(initial, '3P', shippedManager);
  assertEqual(rejected3P.accepted, false, 'Selecting unavailable 3P must be rejected');
  assert(rejected3P.next === initial, 'Rejected switch must not mutate state');

  const rejectedUnknown = applySetSchoolLevel(initial, '9P', shippedManager);
  assertEqual(rejectedUnknown.accepted, false, 'Selecting unknown 9P must be rejected');
  assert(rejectedUnknown.next === initial, 'Unknown level switch must not mutate state');

  // Verify ProgressContext no-op guard on same active level
  const ctxSource = fs.readFileSync(
    path.join(ROOT_DIR, 'src/context/ProgressContext.tsx'),
    'utf8'
  );
  assert(
    ctxSource.includes('if (nextLevelId === activeSchoolLevelId)'),
    'ProgressContext.setSchoolLevelId must short-circuit when requesting the already-active level'
  );
});

test('A.7 Selector automatically enables a newly registered valid active curriculum & Home indicator updates', () => {
  const alt2p = buildUnpublishedAlt2pFixture('active');
  const multiManager = createCurriculumManager({
    '1P': raw1pCurriculum,
    '2P': alt2p,
  });

  const options = buildSchoolLevelOptions(multiManager.listCurricula());
  assertEqual(options[0].selectable, true, '1P remains selectable');
  assertEqual(options[1].selectable, true, '2P automatically becomes selectable when registered active');
  assertEqual(options[2].selectable, false, '3P remains coming-soon');

  // Verify SettingsPanel renders 2P as "Disponible" (enabled) while on 1P
  const storage1P = createMemoryStorage({
    [PROGRESS_STORAGE_KEY_V2]: JSON.stringify(createDefaultStoredProgressV2('1P')),
  });
  const on1P = renderPanelAndHome({ manager: multiManager, storage: storage1P });
  assert(on1P.settingsHtml.includes('Disponible'), 'SettingsPanel must automatically display 2P as Disponible');
  assert(/<option[^>]*value="1P"[^>]*selected=""/.test(on1P.homeHtml), 'Home selector shows the current 1P');
  assert(/<option[^>]*value="2P">/.test(on1P.homeHtml), 'Home selector enables the newly available 2P');

  // Verify Home indicator updates to 2P when active level is 2P
  const storage2P = createMemoryStorage({
    [PROGRESS_STORAGE_KEY_V2]: JSON.stringify(createDefaultStoredProgressV2('2P')),
  });
  const on2P = renderPanelAndHome({ manager: multiManager, storage: storage2P });
  assert(/<option[^>]*value="2P"[^>]*selected=""/.test(on2P.homeHtml), 'Home selector must select the new 2P');
  assert(
    on2P.homeHtml.includes('Niveau scolaire actif : Primaire 2P (Fixture test)'),
    'Home indicator aria-label must match active 2P metadata'
  );
  assert(on2P.homeHtml.includes('5 lettres'), 'Home alphabet shortcut dynamically reflects 5 letters in 2P fixture');
});

test('Native school checkpoint restores only the selected level in the current progress generation', () => {
  const withHistory = applyMarkLetterMastered(createDefaultStoredProgressV2('1P'), 'ba', '6P').next;
  const stored = { ...applyAwardStars(withHistory, 12), resetId: 'current' };
  const storage = createMemoryStorage({ [PROGRESS_STORAGE_KEY_V2]: JSON.stringify(stored) });

  recoverSchoolLevel({ levelId: '3P', resetId: 'before-reset' }, curriculumManager, storage);
  assertEqual(storage.getItem(PROGRESS_STORAGE_KEY_V2), JSON.stringify(stored),
    'A pre-reset checkpoint cannot change the current profile');

  recoverSchoolLevel({ levelId: '6P', resetId: 'current' }, curriculumManager, storage);
  deepStrictEqual(loadOrMigrateProgress(storage, curriculumManager, false).stored, { ...stored, schoolLevelId: '6P' },
    'Recovery merges the selection into the existing rewards and progress');

  const invalid = createMemoryStorage({ [PROGRESS_STORAGE_KEY_V2]: 'unreadable-progress' });
  recoverSchoolLevel({ levelId: '6P' }, curriculumManager, invalid);
  assertEqual(invalid.getItem(PROGRESS_STORAGE_KEY_V2), 'unreadable-progress',
    'Preference recovery must not overwrite unreadable historical progress');
});

// ---------------------------------------------------------------------------
// B. Transition pédagogique (Scénarios 8 à 14)
// ---------------------------------------------------------------------------
test('B.8-14 Full 1P -> unpublished 2P -> 1P curriculum transition updates all activity parameters cleanly', () => {
  const alt2p = buildUnpublishedAlt2pFixture('active');
  const multiManager = createCurriculumManager({
    '1P': raw1pCurriculum,
    '2P': alt2p,
  });

  const res1P = multiManager.resolveCurriculum('1P');
  const res2P = multiManager.resolveCurriculum('2P');
  assert(!res1P.usedFallback && res1P.resolvedLevelId === '1P', '1P resolves natively');
  assert(!res2P.usedFallback && res2P.resolvedLevelId === '2P', '2P fixture resolves natively');

  const compat2P = validateCurriculumActivitiesCompatibility(res2P.curriculum);
  assert(
    compat2P.valid,
    `2P fixture must pass full activity compatibility: ${compat2P.issues.map((i) => i.message).join('; ')}`
  );

  // Compare resolved configs between 1P and 2P across activities
  assertEqual(resolveAlphabetConfig(res1P.curriculum).letters.length, 28, '1P alphabet = 28 letters');
  assertEqual(resolveAlphabetConfig(res2P.curriculum).letters.length, 5, '2P alphabet = 5 letters');

  const num1P = resolveNumbersActivityConfig(res1P.curriculum);
  const num2P = resolveNumbersActivityConfig(res2P.curriculum);
  assertEqual(num1P.defaultDifficultyId, 'level-10', '1P numbers default = level-10');
  assertEqual(num2P.defaultDifficultyId, 'range-0-5', '2P numbers default = range-0-5');
  assertEqual(
    resolveActiveNumbersDifficulty(num2P, 'level-20').difficulty.id,
    'range-0-5',
    'Incompatible stored difficulty level-20 falls back cleanly to 2P default range-0-5'
  );

  assertEqual(resolveLetterHuntConfig(res2P.curriculum).questionsPerSession, 4, '2P letter-hunt = 4 rounds');
  assertEqual(resolveLetterHuntConfig(res2P.curriculum).choicesCount, 3, '2P letter-hunt = 3 choices');
  assertEqual(resolveWordBuilderConfig(res2P.curriculum).questionsPerSession, 3, '2P word-builder = 3 words');
  assertEqual(resolveMemoryConfig(res2P.curriculum).pairsCount, 4, '2P memory = 4 pairs');
  assertEqual(resolveTreasureChestConfig(res2P.curriculum).difficulties[0].pairsCount, 3, '2P treasure mini = 3');
  assertEqual(resolveVocalConfig(res2P.curriculum).letters.length, 5, '2P vocal = 5 letters');
  assertEqual(resolveVocalConfig(res2P.curriculum).rewardStars, 4, '2P vocal reward = 4 stars');

  // Render real activity components on 2P fixture via CurriculumProvider
  const storage2P = createMemoryStorage({
    [PROGRESS_STORAGE_KEY_V2]: JSON.stringify(createDefaultStoredProgressV2('2P')),
  });
  const renderAct = (el: React.ReactElement) =>
    renderToStaticMarkup(
      React.createElement(ProgressProvider, {
        manager: multiManager,
        storage: storage2P,
        children: React.createElement(CurriculumProvider, {
          manager: multiManager,
          levelId: '2P',
          children: el,
        }),
      })
    );

  assert(renderAct(React.createElement(AlphabetExplorer)).includes('Chapitre 1/5'), '2P AlphabetExplorer renders 1/5');
  assert(renderAct(React.createElement(NumbersView)).includes('0 à 5'), '2P NumbersView renders 0 à 5');
  assert(renderAct(React.createElement(LetterHuntGame)).includes('Manche 1/4'), '2P LetterHuntGame renders Manche 1/4');
  assert(renderAct(React.createElement(TestVocalView)).includes('Lettre 1/5'), '2P TestVocalView renders Lettre 1/5');
});

// ---------------------------------------------------------------------------
// C. Progression globale et isolée par niveau (Scénarios 15 à 22)
// ---------------------------------------------------------------------------
test('C.15-22 Global rewards preserved, per-level progress isolated, persisted across reload, restored on return to 1P', () => {
  const alt2p = buildUnpublishedAlt2pFixture('active');
  const multiManager = createCurriculumManager({
    '1P': raw1pCurriculum,
    '2P': alt2p,
  });
  const storage = createMemoryStorage();

  // 1. Build rich 1P user state
  let state = createDefaultStoredProgressV2('1P');
  state = applyAwardStars(state, 36); // 6 + 36 = 42 stars
  state = applyUnlockSticker(state, 'stk_camel', 12).next; // 42 - 12 = 30 stars
  state = applySetActiveCompanion(state, 'stk_camel').next;
  state = applyToggleSound(state); // soundEnabled = false
  state = applyMarkLetterMastered(state, 'ba', '1P').next; // +2 stars -> 32
  state = applyMarkLetterMastered(state, 'ta', '1P').next; // +2 stars -> 34
  state = applySetNumbersLevel(state, 'level-20', '1P');
  const starsBeforeSwitch = state.stars;
  const totalStarsBeforeSwitch = state.totalEarnedStars;
  const stickersBeforeSwitch = [...state.unlockedStickerIds];

  // 2. Switch 1P -> 2P
  const to2p = applySetSchoolLevel(state, '2P', multiManager);
  assertEqual(to2p.accepted, true, '1P -> 2P switch must be accepted');
  state = to2p.next;

  // Global fields strictly preserved
  assertEqual(state.stars, starsBeforeSwitch, 'Global stars preserved on switch');
  assertEqual(state.totalEarnedStars, totalStarsBeforeSwitch, 'Global totalEarnedStars preserved');
  assertEqual(state.activeCompanionId, 'stk_camel', 'Active companion preserved');
  assertEqual(state.soundEnabled, false, 'Audio preference preserved');
  assertEqual(
    state.unlockedStickerIds.join(','),
    stickersBeforeSwitch.join(','),
    'Unlocked treasures preserved'
  );

  // 2P bucket starts isolated
  const proj2pInit = projectPlayerProgress(state, '2P');
  assertEqual(proj2pInit.masteredLetterIds.length, 0, '2P starts with isolated empty mastered letters');
  assertEqual(proj2pInit.numbersLevel, 'level-10', '2P starts with default numbersLevel bucket');

  // 3. Earn progress in 2P and persist to storage v2
  state = applyAwardStars(state, 5);
  state = applyMarkLetterMastered(state, 'jim', '2P').next; // +2 stars
  state = applySetNumbersLevel(state, 'range-5-15', '2P');

  const saveRes = saveStoredProgressV2(state, storage);
  assert(saveRes.ok, 'Saving v2 progress after 2P switch must succeed');
  assertEqual(
    Object.keys(storage.dump()).join(','),
    PROGRESS_STORAGE_KEY_V2,
    'Must use ONLY the existing v2 storage key (no extra localStorage key)'
  );
  assertEqual(state.schemaVersion, PROGRESS_SCHEMA_VERSION, 'Schema must remain strictly v2');

  // 4. Simulate close & relaunch
  const reloaded = loadOrMigrateProgress(storage, multiManager);
  assertEqual(reloaded.status, 'loaded-v2', 'Reload must load v2 cleanly');
  assertEqual(reloaded.activeSchoolLevelId, '2P', 'Reload must restore selected 2P school level');
  assertEqual(reloaded.stored.stars, starsBeforeSwitch + 7, 'Stars earned in 2P persisted');
  assertEqual(
    getLevelProgress(reloaded.stored, '2P').masteredLetterIds.join(','),
    'jim',
    '2P mastered letters persisted'
  );
  assertEqual(
    getLevelProgress(reloaded.stored, '2P').numbersLevel,
    'range-5-15',
    '2P numbers difficulty persisted'
  );

  // 5. Switch back 2P -> 1P and verify exact 1P restoration
  const back1p = applySetSchoolLevel(reloaded.stored, '1P', multiManager);
  assertEqual(back1p.accepted, true, '2P -> 1P switch must be accepted');
  const proj1pRestored = projectPlayerProgress(back1p.next, '1P');
  assertEqual(
    proj1pRestored.masteredLetterIds.join(','),
    'alif,ba,ta',
    '1P mastered letters restored identically after returning from 2P'
  );
  assertEqual(proj1pRestored.numbersLevel, 'level-20', '1P numbersLevel restored identically');
  assertEqual(proj1pRestored.stars, starsBeforeSwitch + 7, 'Global stars earned in 2P retained on 1P');
  assertEqual(
    getLevelProgress(back1p.next, '2P').masteredLetterIds.join(','),
    'jim',
    '2P progress stays preserved after returning to 1P'
  );
});

// ---------------------------------------------------------------------------
// D. Traitements asynchrones & cycle de vie (Scénarios 23 à 28)
// ---------------------------------------------------------------------------
test('D.23-28 Audio stop, enrichment queue abort, session cycle reset, and lifecycle unmount isolation', () => {
  // 1. Session anti-repetition cycles are cleanly cleared on switch
  markSessionWordSeen('letter-hunt', 'أَسَد');
  markSessionWordSeen('treasure-chest', 'بَيْت');
  assert(getSessionSeenWords('letter-hunt').size > 0, 'Session word recorded before reset');
  clearSessionSeenWords();
  assertEqual(getSessionSeenWords('letter-hunt').size, 0, 'letter-hunt session cycle cleared');
  assertEqual(getSessionSeenWords('treasure-chest').size, 0, 'treasure-chest session cycle cleared');

  // 2. Audio stop & enrichment queue reset operate safely without touching dynamic cache or network
  stopSpeech();
  const aborted = resetEnrichmentQueue('school-level-switch');
  assert(Number.isInteger(aborted) && aborted >= 0, 'resetEnrichmentQueue completes cleanly');
  const status = getEnrichmentStatus();
  assertEqual(status.queuedTasks, 0, 'Queued enrichment tasks must be empty after level switch reset');
  assertEqual(status.activeTaskType, null, 'No active enrichment task must remain after level switch reset');

  // 3. Verify both level switches and voluntary resets remount the activity stage.
  const appSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/App.tsx'), 'utf8');
  assert(
    /<main\s+key=\{\x60\$\{schoolLevelId\}:\$\{resetId\b/.test(appSrc),
    'App.tsx must key <main> on the level and reset generation to remount the active session'
  );
  assert(
    appSrc.includes('onSchoolLevelChanged={handleSchoolLevelChanged}'),
    'SettingsPanel level switch must return cleanly to Home view'
  );
  assert(
    !appSrc.includes('<ProgressProvider key='),
    'ProgressProvider must NEVER be remounted on school level switch'
  );

  // 4. Verify ProgressContext.setSchoolLevelId invokes stopSpeech, resetEnrichmentQueue, clearSessionSeenWords
  const ctxSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/context/ProgressContext.tsx'), 'utf8');
  assert(ctxSrc.includes('stopSpeech()'), 'setSchoolLevelId must stop active speech');
  assert(
    ctxSrc.includes("resetEnrichmentQueue('school-level-switch')"),
    'setSchoolLevelId must cancel stale enrichment queue tasks without clearing IndexedDB'
  );
  assert(
    ctxSrc.includes('clearSessionSeenWords()'),
    'setSchoolLevelId must reset incompatible pedagogical anti-repetition cycles'
  );

  // 5. Verify TestVocalView invalidates attemptSeqRef & cleans recording resources on curriculum change
  const vocalSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/components/TestVocalView.tsx'), 'utf8');
  assert(
    vocalSrc.includes('prevConfigSignatureRef.current === config.configSignature') &&
      vocalSrc.includes('attemptSeqRef.current += 1') &&
      vocalSrc.includes('cleanupRecordingResources()'),
    'TestVocalView must invalidate in-flight vocal evaluation on curriculum change'
  );
});

// ---------------------------------------------------------------------------
// E. Résilience, fallback & fichier parasite AI Studio (Scénarios 29 à 36 + §19)
// ---------------------------------------------------------------------------
test('E.29-34 Unavailable/disabled/coming-soon/invalid curricula fall back to 1P WITHOUT overwriting stored preference', () => {
  const disabled2p = buildUnpublishedAlt2pFixture('disabled');
  const comingSoon3p = buildUnpublishedAlt2pFixture('coming-soon');
  comingSoon3p.metadata.id = '3P';
  comingSoon3p.metadata.code = '3P';
  const invalid4p = { schemaVersion: 99, metadata: { id: '4P' }, activities: [] };

  const resilienceManager = createCurriculumManager({
    '1P': raw1pCurriculum,
    '2P': disabled2p,
    '3P': comingSoon3p,
    '4P': invalid4p,
  });

  // Disabled, coming-soon, invalid, absent, and unknown levels all resolve cleanly to 1P
  for (const probe of ['2P', '3P', '4P', '5P', '9P']) {
    const res = resilienceManager.resolveCurriculum(probe);
    assertEqual(res.usedFallback, true, `Probe "${probe}" must trigger fallback`);
    assertEqual(res.resolvedLevelId, '1P', `Probe "${probe}" must resolve to 1P`);
  }

  // Persisted preference '2P' becomes unavailable -> loadOrMigrateProgress resolves 1P WITHOUT mutating storage
  const stored2pPayload = JSON.stringify(createDefaultStoredProgressV2('2P'));
  const storage = createMemoryStorage({
    [PROGRESS_STORAGE_KEY_V2]: stored2pPayload,
  });
  const loaded = loadOrMigrateProgress(storage, resilienceManager);
  assertEqual(loaded.status, 'loaded-v2', 'Must load v2 cleanly');
  assertEqual(loaded.stored.schoolLevelId, '2P', 'Stored preference must stay 2P');
  assertEqual(loaded.activeSchoolLevelId, '1P', 'Active resolved level must fall back to 1P');
  assertEqual(loaded.usedLevelFallback, true, 'usedLevelFallback flag must be true');
  assertEqual(storage.writeCount, 0, 'Fallback resolution must NEVER overwrite persisted storage');
  assertEqual(
    storage.getItem(PROGRESS_STORAGE_KEY_V2),
    stored2pPayload,
    'Persisted JSON must remain byte-for-byte intact'
  );

  // UI distinguishes stored preference (2P) from actually active curriculum (1P)
  const { homeHtml, settingsHtml } = renderPanelAndHome({
    manager: resilienceManager,
    storage,
  });
  assert(homeHtml.includes('>1P<'), 'HomeView must display actually resolved 1P (never unavailable 2P)');
  assert(
    settingsHtml.includes('Niveau mémorisé (2P) indisponible'),
    'SettingsPanel must explicitly distinguish memorized unavailable 2P from active 1P'
  );
  assert(
    settingsHtml.includes('Indisponible'),
    'SettingsPanel must mark disabled/invalid curricula as Indisponible'
  );
});

test('E.35-36 + §19 Temporary AI Studio paste file deleted, historical assets & zero-network invariant preserved', () => {
  const parasitePath = path.join(
    ROOT_DIR,
    'public/assets/aistudio/Paste_December_10__2026_-_9_59AM_4851539b'
  );
  assert(!fs.existsSync(parasitePath), 'Temporary AI Studio paste file must be removed from public/');

  // Ensure existing historical PNGs in public/assets/aistudio were NOT deleted
  const aistudioDir = path.join(ROOT_DIR, 'public/assets/aistudio');
  const remainingFiles = fs.readdirSync(aistudioDir).filter((f) => f.endsWith('.png'));
  assertEqual(remainingFiles.length, 6, 'All 6 historical PNG assets in public/assets/aistudio must stay intact');

  // Ensure dynamicCacheService was NOT modified to add per-level IndexedDB schema or migrations
  const cacheSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/utils/dynamicCacheService.ts'), 'utf8');
  assert(
    cacheSrc.includes("alif_dynamic_cache_v1"),
    'IndexedDB alif_dynamic_cache_v1 must remain preserved'
  );

  assertEqual(fetchCalls, 0, 'Zero network requests must occur during the entire test suite');
});

// Restore fetch
(globalThis as unknown as { fetch: typeof fetch }).fetch = originalFetch;

const passedCount = results.filter((r) => r.passed).length;
const failedCount = results.length - passedCount;
console.log(`\nRésumé ALIF-CURRICULUM-08 : ${passedCount}/${results.length} tests réussis`);
if (failedCount > 0) {
  console.error(`${failedCount} test(s) en échec.`);
  process.exit(1);
}

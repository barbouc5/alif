/**
 * Automated Qualification Suite for ALIF-TOOLS-02 — Generic Navigation & Multi-Instance Execution.
 *
 * Verifies:
 *  - Prerequisite fixes A, B, C, D (template interpolation, MiniGamesHub activeResources,
 *    baseManifest=null partial manifest safety, and audio manifest `file`/`path` dual support)
 *  - Centralized `(toolId, mode) -> UI` bindings supporting `multi-instance` across all
 *    14 `(toolId, mode)` bindings (all 9 pedagogical tools)
 *  - Strict `resolveActivityLaunchTarget` rejection on missing/disabled/invalid instances
 *  - Multi-instance `number-explorer` POC fixture (3 instances: 0..20 / 3 choices, 20..50 / 4 choices,
 *    50..100 / 5 choices) + pure-JSON 4th instance addition without TypeScript changes
 *  - `NumbersView` strict isolation (no cross-instance `progress.numbersLevel` contamination,
 *    distinct bounds/titles/subtitles, clean unavailable screen on disabled/missing instance)
 *  - `BottomPedagogicalNav` exact active-instance highlighting & `MiniGamesHub` multi-instance cards
 *  - 100% backward compatibility of 1P and 2P and zero network calls
 *
 * Run with: npx tsx scripts/test-tools-multi-instance-routing.ts
 */

import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import raw1pCurriculum from '../src/curriculum/levels/1p/curriculum.json';
import raw2pCurriculum from '../src/curriculum/levels/2p/curriculum.json';
import multiInstanceFixture from './fixtures/multi-instance-curriculum.fixture.json';
import App from '../src/App';
import { HomeView } from '../src/components/HomeView';
import { MiniGamesHub } from '../src/components/MiniGamesHub';
import { NumbersView } from '../src/components/NumbersView';
import {
  BottomPedagogicalNav,
  buildPedagogicalNavItems,
  isPedagogicalNavItemActive,
} from '../src/components/ui/BottomPedagogicalNav';
import { ProgressProvider } from '../src/context/ProgressContext';
import {
  PROGRESS_STORAGE_KEY_V2,
  type StorageAdapter,
  applySetNumbersLevel,
  createDefaultStoredProgressV2,
} from '../src/context/progressStorage';
import { CurriculumProvider } from '../src/curriculum/CurriculumContext';
import {
  DEFAULT_CURRICULUM_SOURCES,
  createCurriculumManager,
  type CurriculumManager,
} from '../src/curriculum/curriculumRegistry';
import { resolveCurriculumResources } from '../src/curriculum/curriculumResourceLoader';
import { validateCurriculum } from '../src/curriculum/curriculumValidator';
import {
  TOOL_UI_BINDINGS,
  getToolUiBinding,
  isToolMultiInstanceRoutingSupported,
  resolveActivityLaunchTarget,
  resolveCurriculumNavEntries,
} from '../src/curriculum/navigationConfig';
import { resolveNumbersInstanceConfig } from '../src/curriculum/numbersConfig';
import { ARABIC_LETTERS } from '../src/data/arabicCurriculum';
import { createAudioCatalog } from '../src/utils/audioCatalog';
import { resolveManifestEntryPath, type AudioManifest } from '../src/utils/audioInventory';
import { getAllVerifiedLocalWords, getLocalMp3WordsForLetter } from '../src/utils/alifWordBank';
import { findStaticAudioForWord } from '../src/utils/staticResourceService';

const ROOT_DIR = path.resolve(process.cwd());
const BASE_AUDIO_MANIFEST = JSON.parse(
  fs.readFileSync(path.resolve(ROOT_DIR, 'public/audio/manifest.json'), 'utf8')
) as AudioManifest;

let fetchCallCount = 0;
const originalFetch = globalThis.fetch;
globalThis.fetch = (async () => {
  fetchCallCount += 1;
  throw new Error('Unexpected network fetch during offline ALIF-TOOLS-02 test suite!');
}) as typeof fetch;

interface TestResult {
  readonly name: string;
  readonly passed: boolean;
  readonly error?: string;
}

const results: TestResult[] = [];

function assert(condition: unknown, message = 'Assertion failed'): asserts condition {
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

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function createMemoryStorage(initial: Record<string, string> = {}): StorageAdapter {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key) => (map.has(key) ? map.get(key)! : null),
    setItem: (key, value) => map.set(key, value),
    removeItem: (key) => map.delete(key),
  };
}

function renderWithCustomLevel(
  levelId: '1P' | '2P' | '3P',
  manager: CurriculumManager,
  element: React.ReactElement,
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

/**
 * Builds an independent 3P POC fixture (kept strictly in test memory, never in src/curriculum/levels/3p)
 * with 3 active `number-explorer` instances (0..20/3 choices, 20..50/4 choices, 50..100/5 choices)
 * exposed simultaneously on Home, Dock, and MiniGamesHub.
 */
function createThreeInstanceNumbersPocJson() {
  const base = cloneJson(multiInstanceFixture);
  const adv = base.activities.find((a) => a.id === 'numbers-advanced')!;
  (adv.params as Record<string, unknown>).choicesCount = 5;
  (adv.difficulties[0].params as Record<string, unknown>).choicesCount = 5;

  for (const act of base.activities) {
    if (act.id === 'numbers-beginner') {
      (act.params as Record<string, unknown>).descriptionFr = 'Compter les petits nombres';
    } else if (act.id === 'numbers-intermediate') {
      (act.params as Record<string, unknown>).descriptionFr = 'Maîtriser les dizaines 20 à 50';
    } else if (act.id === 'numbers-advanced') {
      (act.params as Record<string, unknown>).descriptionFr = 'Grands nombres jusqu’à 100';
    }
  }

  base.themes = [
    {
      id: 'theme-home',
      titleFr: 'Accueil',
      dockLabelFr: 'Accueil',
      shortLabelFr: 'Accueil',
      descriptionFr: 'Page principale',
      icon: 'home',
      tone: 'slate',
      order: 0,
      activityIds: [],
      enabled: true,
      showOnHome: true,
      showInNav: true,
      target: { kind: 'section', section: 'home' },
    },
    {
      id: 'theme-numbers-beginner',
      titleFr: 'Nombres 0–20',
      dockLabelFr: 'Nombres 0–20',
      shortLabelFr: '0–20',
      descriptionFr: 'Palier débutant',
      icon: 'numbers-blocks',
      tone: 'amber',
      order: 1,
      activityIds: ['numbers-beginner'],
      enabled: true,
      showOnHome: true,
      showInNav: true,
      target: {
        kind: 'activity',
        activityId: 'numbers-beginner',
        difficultyId: 'range-0-20',
      },
    },
    {
      id: 'theme-numbers-intermediate',
      titleFr: 'Nombres 20–50',
      dockLabelFr: 'Nombres 20–50',
      shortLabelFr: '20–50',
      descriptionFr: 'Palier intermédiaire',
      icon: 'numbers-blocks',
      tone: 'emerald',
      order: 2,
      activityIds: ['numbers-intermediate'],
      enabled: true,
      showOnHome: true,
      showInNav: true,
      target: {
        kind: 'activity',
        activityId: 'numbers-intermediate',
        difficultyId: 'range-20-50',
      },
    },
    {
      id: 'theme-numbers-advanced',
      titleFr: 'Nombres 50–100',
      dockLabelFr: 'Nombres 50–100',
      shortLabelFr: '50–100',
      descriptionFr: 'Palier avancé',
      icon: 'numbers-blocks',
      tone: 'indigo',
      order: 3,
      activityIds: ['numbers-advanced'],
      enabled: true,
      showOnHome: true,
      showInNav: true,
      target: {
        kind: 'activity',
        activityId: 'numbers-advanced',
        difficultyId: 'range-50-100',
      },
    },
    {
      id: 'theme-games',
      titleFr: 'Mini-jeux',
      dockLabelFr: 'Mini-jeux',
      shortLabelFr: 'Jeux',
      descriptionFr: 'Toutes les activités',
      icon: 'sparkles',
      tone: 'violet',
      order: 4,
      activityIds: ['words-easy', 'memo-pairs', 'treasure-pairs'],
      enabled: true,
      showOnHome: true,
      showInNav: true,
      target: { kind: 'section', section: 'games' },
    },
  ] as unknown as typeof base.themes;

  return base;
}

console.log('\n=== ALIF-TOOLS-02 — Suite de qualification navigation générique & multi-instances ===\n');

// -----------------------------------------------------------------------------
// 1. Fixes A, B, C, D verification
// -----------------------------------------------------------------------------
test('1. Fix A: {{alphabetCount}} template interpolation applies across titleFr, dockLabelFr, shortLabelFr, descriptionFr', () => {
  const custom = cloneJson(raw1pCurriculum);
  const alphaTheme = custom.themes.find((t) => t.id === 'alphabet')! as Record<string, unknown>;
  alphaTheme.titleFr = 'Référence des {{alphabetCount}} lettres';
  alphaTheme.dockLabelFr = 'Dock {{alphabetCount}}';
  alphaTheme.shortLabelFr = '{{alphabetCount}}L';
  alphaTheme.descriptionFr = 'Explorer {{alphabetCount}} lettres arabes';

  const validated = validateCurriculum(custom);
  assert(validated.valid && validated.curriculum);
  const homeEntries = resolveCurriculumNavEntries(validated.curriculum, 24, 'home');
  const alpha = homeEntries.find((e) => e.id === 'alphabet')!;
  assertEqual(alpha.label, 'Référence des 24 lettres', 'titleFr interpolated');
  assertEqual(alpha.dockLabel, 'Dock 24', 'dockLabelFr interpolated');
  assertEqual(alpha.shortLabel, '24L', 'shortLabelFr interpolated');
  assertEqual(alpha.sublabel, 'Explorer 24 lettres arabes', 'descriptionFr interpolated');
});

test('2. Fix B & C: MiniGamesHub passes activeResources & baseManifest=null preserves verified historical static words', () => {
  const v2p = validateCurriculum(raw2pCurriculum);
  assert(v2p.valid && v2p.curriculum);

  // When baseManifest is null (SSR / initial mount) + partial P1 extra manifest on disk
  const ssrRes = resolveCurriculumResources(v2p.curriculum, null);
  assertEqual(
    ssrRes.completePackWords.length,
    21,
    'Expected 21 complete P1 pack words verified on disk'
  );
  assert(
    ssrRes.completeStaticWords.length >= 142,
    `Expected >= 142 complete static words (121 base + 21 P1), got ${ssrRes.completeStaticWords.length}`
  );

  // With empty extra manifest + baseManifest=null, historical 121 words MUST remain intact
  const ssrEmptyPack = resolveCurriculumResources(v2p.curriculum, null, {
    packDataOverrides: { 'public/audio/p1-manifest.json': { version: 1, entries: {} } },
  });
  assertEqual(ssrEmptyPack.completePackWords.length, 0, 'Empty P1 override must not hallucinate P1 audio');
  assertEqual(
    ssrEmptyPack.completeStaticWords.length,
    121,
    'Historical 121 static words must stay preserved when baseManifest is null'
  );

  // MiniGamesHub uses activeResources without throwing or hiding enabled 2P games
  const mgr = createCurriculumManager({ '1P': raw1pCurriculum, '2P': raw2pCurriculum });
  const hub2p = renderWithCustomLevel(
    '2P',
    mgr,
    React.createElement(MiniGamesHub, { onStartGame: () => {}, onNavigate: () => {} })
  );
  assert(hub2p.includes('Atelier des mots du quotidien'), 'MiniGamesHub renders 2P word-builder');
  assert(hub2p.includes('Coffre du vocabulaire 2P'), 'MiniGamesHub renders 2P treasure-chest');
});

test('3. Fix D: Audio manifest `file` & `path` entries both resolve across inventory, AudioCatalog, wordBank, and staticResourceService', () => {
  const pathEntry = {
    id: 'ar_word_p1_akh',
    key: 'ar:word:أَخ',
    lang: 'ar' as const,
    type: 'word' as const,
    text: 'أَخ',
    path: 'audio/ar/words/ar_word_p1_akh.mp3',
    voice: 'Kore',
  };
  const fileEntry = {
    id: 'ar_word_asad',
    key: 'ar:word:أَسَد',
    lang: 'ar' as const,
    type: 'word' as const,
    text: 'أَسَد',
    file: 'audio/ar/words/ar_word_asad.mp3',
    voice: 'Kore',
  };
  assertEqual(resolveManifestEntryPath(pathEntry), 'audio/ar/words/ar_word_p1_akh.mp3', 'path field resolved');
  assertEqual(resolveManifestEntryPath(fileEntry), 'audio/ar/words/ar_word_asad.mp3', 'file field resolved');

  const baseStats = {
    total: 2,
    arLetters: 0,
    arVowels: 0,
    arWords: 2,
    frInstructions: 0,
    frEncouragements: 0,
    totalBytes: 0,
  };

  const syntheticManifest: AudioManifest = {
    version: 1,
    generatedAt: '2026-01-01T00:00:00Z',
    voices: BASE_AUDIO_MANIFEST.voices,
    stats: baseStats,
    entries: {
      'ar:word:أَخ': pathEntry,
      'ar:word:أَسَد': fileEntry,
    },
  };
  const catalog = createAudioCatalog(syntheticManifest);
  assertEqual(
    catalog.resolveArabic('أَخ', 'word')?.path,
    'audio/ar/words/ar_word_p1_akh.mp3',
    'AudioCatalog resolves path-based manifest entry'
  );
  assertEqual(
    catalog.resolveArabic('أَسَد', 'word')?.path,
    'audio/ar/words/ar_word_asad.mp3',
    'AudioCatalog resolves file-based manifest entry'
  );
  assertEqual(
    resolveManifestEntryPath(findStaticAudioForWord('أَخ', syntheticManifest)?.entry),
    'audio/ar/words/ar_word_p1_akh.mp3',
    'staticResourceService resolves path-based manifest entry'
  );
  const alifLetter = ARABIC_LETTERS.find((l) => l.id === 'alif')!;
  assertEqual(
    getLocalMp3WordsForLetter(alifLetter, syntheticManifest).length >= 1,
    true,
    'alifWordBank accepts path and file entries'
  );
  assertEqual(
    getAllVerifiedLocalWords(syntheticManifest).some((w) => w.arabicWord === 'أَسَد'),
    true,
    'getAllVerifiedLocalWords resolves file-based manifest entry'
  );
  const pathConvertedManifest: AudioManifest = {
    version: 1,
    generatedAt: '2026-01-01T00:00:00Z',
    voices: BASE_AUDIO_MANIFEST.voices,
    stats: { ...baseStats, total: 1, arWords: 1 },
    entries: {
      'ar:word:أَسَد': {
        ...fileEntry,
        file: undefined,
        path: 'audio/ar/words/ar_word_asad.mp3',
      },
    },
  };
  assertEqual(
    getAllVerifiedLocalWords(pathConvertedManifest).some((w) => w.arabicWord === 'أَسَد'),
    true,
    'getAllVerifiedLocalWords resolves path-based manifest entry'
  );
});

// -----------------------------------------------------------------------------
// 2. Centralized (toolId, mode) UI binding & multi-instance capability guard
// -----------------------------------------------------------------------------
test('4. Centralized TOOL_UI_BINDINGS registers all 14 (toolId, mode) bindings with multi-instance routing', () => {
  assertEqual(Object.keys(TOOL_UI_BINDINGS).length, 14, 'All 14 (toolId, mode) bindings registered');
  for (const [toolId, mode] of [
    ['number-explorer', 'default'],
    ['lexical-explorer', 'default'],
    ['qcm-recognition', 'default'],
    ['qcm-recognition', 'syllables-and-forms'],
    ['tile-assembly', 'default'],
    ['pair-matching', 'memory-flip'],
    ['pair-matching', 'drag-and-drop'],
    ['sequence-ordering', 'default'],
    ['writing-slate', 'isolated-trace'],
    ['writing-slate', 'word-gap-trace'],
    ['writing-slate', 'practice'],
    ['creative-canvas', 'default'],
    ['pronunciation-studio', 'letter'],
    ['pronunciation-studio', 'practice'],
  ] as const) {
    assertEqual(
      isToolMultiInstanceRoutingSupported(toolId, mode),
      true,
      `${toolId}:${mode} must support multi-instance UI routing`
    );
    assert(getToolUiBinding(toolId, mode) !== null, `Binding exists for ${toolId}:${mode}`);
  }
});

// -----------------------------------------------------------------------------
// 3. Strict resolveActivityLaunchTarget rejection (no silent fallback)
// -----------------------------------------------------------------------------
test('5. resolveActivityLaunchTarget resolves custom multi-instance targets and rejects nonexistent/disabled ones', () => {
  const pocJson = createThreeInstanceNumbersPocJson();
  // Disable numbers-advanced in a copy
  const disabledCopy = cloneJson(pocJson);
  disabledCopy.activities.find((a) => a.id === 'numbers-advanced')!.enabled = false;
  const invalidDefault = validateCurriculum(disabledCopy);
  assert(!invalidDefault.valid && invalidDefault.issues.some((issue) => issue.code === 'DISABLED_DEFAULT_ACTIVITY'),
    'A category cannot open a disabled default');
  disabledCopy.themes = disabledCopy.themes.filter((theme) => theme.id !== 'theme-numbers-advanced');
  const validatedDisabled = validateCurriculum(disabledCopy);
  assert(validatedDisabled.valid && validatedDisabled.curriculum);
  const curr = validatedDisabled.curriculum;

  const missing = resolveActivityLaunchTarget(curr, 'numbers-does-not-exist');
  assert(!missing.ok && missing.code === 'INSTANCE_NOT_FOUND', 'Rejects missing activityId');

  const disabled = resolveActivityLaunchTarget(curr, 'numbers-advanced');
  assert(!disabled.ok && disabled.code === 'INSTANCE_DISABLED', 'Rejects disabled activityId');

  const qcmCustom = resolveActivityLaunchTarget(curr, 'qcm-syllables');
  assert(
    qcmCustom.ok &&
      qcmCustom.routeKind === 'game' &&
      qcmCustom.routeTargetId === 'letter-hunt' &&
      qcmCustom.routingSupport === 'multi-instance',
    'Custom qcm-syllables instance resolves cleanly via multi-instance binding'
  );

  // Legacy 1P/2P activityId works cleanly
  const v1p = validateCurriculum(raw1pCurriculum);
  assert(v1p.valid && v1p.curriculum);
  const legacyWordBuilder = resolveActivityLaunchTarget(v1p.curriculum, 'word-builder');
  assert(
    legacyWordBuilder.ok &&
      legacyWordBuilder.routeKind === 'game' &&
      legacyWordBuilder.routeTargetId === 'word-builder',
    'Legacy activityId word-builder launches cleanly'
  );
});

// -----------------------------------------------------------------------------
// 4. 3-Instance number-explorer POC + SSR isolation + no progress contamination
// -----------------------------------------------------------------------------
test('6. Three simultaneous number-explorer instances render distinct configs & isolate from progress.numbersLevel', () => {
  const pocJson = createThreeInstanceNumbersPocJson();
  const mgr = createCurriculumManager({
    '1P': raw1pCurriculum,
    '2P': raw2pCurriculum,
    '3P': pocJson,
  });

  // Pre-seed storage with 1P preference 'level-10' to verify custom instances ignore it
  let stored = createDefaultStoredProgressV2('3P');
  stored = applySetNumbersLevel(stored, 'level-10', '3P');
  const storage = createMemoryStorage({
    [PROGRESS_STORAGE_KEY_V2]: JSON.stringify(stored),
  });

  const begHtml = renderWithCustomLevel(
    '3P',
    mgr,
    React.createElement(NumbersView, { activityId: 'numbers-beginner' }),
    storage
  );
  const midHtml = renderWithCustomLevel(
    '3P',
    mgr,
    React.createElement(NumbersView, { activityId: 'numbers-intermediate' }),
    storage
  );
  const advHtml = renderWithCustomLevel(
    '3P',
    mgr,
    React.createElement(NumbersView, { activityId: 'numbers-advanced' }),
    storage
  );

  assert(begHtml.includes('Nombres Débutant (0 à 20)'), 'Beginner title rendered');
  assert(begHtml.includes('Compter les petits nombres'), 'Beginner descriptionFr rendered');
  assert(begHtml.includes('0 à 20'), 'Beginner bounds rendered');

  assert(midHtml.includes('Nombres Intermédiaire (20 à 50)'), 'Intermediate title rendered');
  assert(midHtml.includes('Maîtriser les dizaines 20 à 50'), 'Intermediate descriptionFr rendered');
  assert(midHtml.includes('20 à 50'), 'Intermediate bounds rendered');
  assert(midHtml.includes('>20<'), 'Intermediate starts at min=20, not 0');

  assert(advHtml.includes('Nombres Avancé (50 à 100)'), 'Advanced title rendered');
  assert(advHtml.includes('Grands nombres jusqu’à 100'), 'Advanced descriptionFr rendered');
  assert(advHtml.includes('50 à 100'), 'Advanced bounds rendered');
  assert(advHtml.includes('>50<'), 'Advanced starts at min=50, not 0');

  // Verify choicesCount per instance in resolved config
  const resolvedCurr = mgr.resolveCurriculum('3P').curriculum;
  const begRes = resolveNumbersInstanceConfig(resolvedCurr, 'numbers-beginner');
  const midRes = resolveNumbersInstanceConfig(resolvedCurr, 'numbers-intermediate');
  const advRes = resolveNumbersInstanceConfig(resolvedCurr, 'numbers-advanced');
  assert(begRes.ok && midRes.ok && advRes.ok, 'All 3 instances must resolve cleanly');
  assertEqual(begRes.config.difficulties[0].choicesCount, 3, 'numbers-beginner choicesCount=3');
  assertEqual(midRes.config.difficulties[0].choicesCount, 4, 'numbers-intermediate choicesCount=4');
  assertEqual(advRes.config.difficulties[0].choicesCount, 5, 'numbers-advanced choicesCount=5');

  // Unavailable instance guard (disabled / nonexistent) never falls back silently
  const missingHtml = renderWithCustomLevel(
    '3P',
    mgr,
    React.createElement(NumbersView, { activityId: 'numbers-missing' }),
    storage
  );
  assert(missingHtml.includes('Activité indisponible'), 'Missing activityId renders unavailable state');
  assert(!missingHtml.includes('Nombres Débutant'), 'Missing activityId must not silently render another instance');
});

// -----------------------------------------------------------------------------
// 5. Adding a 4th number-explorer instance purely via JSON requires zero TS edits
// -----------------------------------------------------------------------------
test('7. Adding a 4th number-explorer instance purely in JSON works across validator, dock, hub, and NumbersView', () => {
  const poc4 = createThreeInstanceNumbersPocJson();
  (poc4.disciplines[0].activityIds as string[]).push('numbers-expert');
  (poc4.activities as Array<Record<string, unknown>>).push({
    id: 'numbers-expert',
    toolId: 'number-explorer',
    mode: 'default',
    enabled: true,
    labelFr: 'Nombres Expert (60 à 100)',
    labelAr: 'الأَعْدَاد ٤',
    disciplineId: 'ar-lang',
    defaultDifficultyId: 'range-60-100',
    rewardStars: 4,
    params: {
      choicesCount: 6,
      continuousCycles: true,
      descriptionFr: 'Défi 6 choix de 60 à 100',
    },
    difficulties: [
      {
        id: 'range-60-100',
        labelFr: 'Nombres de 60 à 100',
        shortLabel: '60–100',
        params: {
          min: 60,
          max: 100,
          choicesCount: 6,
          rewardStars: 4,
          titleFr: 'Palier Expert',
          rangeLabelFr: '60 à 100',
        },
      },
    ],
  });
  const gamesTheme = poc4.themes.find((t) => t.id === 'theme-games');
  if (gamesTheme) gamesTheme.order = 5;
  (poc4.themes as Array<Record<string, unknown>>).push({
    id: 'theme-numbers-expert',
    titleFr: 'Nombres 60–100',
    dockLabelFr: 'Nombres 60–100',
    shortLabelFr: '60–100',
    descriptionFr: 'Palier expert',
    icon: 'numbers-blocks',
    tone: 'rose',
    order: 4,
    activityIds: ['numbers-expert'],
    enabled: true,
    showOnHome: true,
    showInNav: true,
    target: {
      kind: 'activity',
      activityId: 'numbers-expert',
      difficultyId: 'range-60-100',
    },
  });

  const validated = validateCurriculum(poc4);
  assert(validated.valid && validated.curriculum, '4th JSON-only instance must validate');

  const launch = resolveActivityLaunchTarget(validated.curriculum, 'numbers-expert');
  assert(
    launch.ok && launch.routeKind === 'section' && launch.routeTargetId === 'numbers',
    '4th JSON-only instance resolves launch route dynamically'
  );

  const mgr = createCurriculumManager({ '1P': raw1pCurriculum, '3P': poc4 });
  const expertHtml = renderWithCustomLevel(
    '3P',
    mgr,
    React.createElement(NumbersView, { activityId: 'numbers-expert' })
  );
  assert(expertHtml.includes('Nombres Expert (60 à 100)'), '4th instance title rendered');
  assert(expertHtml.includes('Défi 6 choix de 60 à 100'), '4th instance description rendered');
  assert(expertHtml.includes('>60<'), '4th instance starts at min=60');

  const hubHtml = renderWithCustomLevel(
    '3P',
    mgr,
    React.createElement(MiniGamesHub, {
      onStartGame: () => {},
      onNavigate: () => {},
      onStartActivity: () => {},
    })
  );
  assert(hubHtml.includes('Nombres Expert (60 à 100)'), 'MiniGamesHub automatically surfaces 4th instance');
});

// -----------------------------------------------------------------------------
// 6. Active instance highlighting in BottomPedagogicalNav & MiniGamesHub cards
// -----------------------------------------------------------------------------
test('8. BottomPedagogicalNav highlights ONLY the active number-explorer instance & MiniGamesHub surfaces all instances', () => {
  const pocJson = createThreeInstanceNumbersPocJson();
  const validated = validateCurriculum(pocJson);
  assert(validated.valid && validated.curriculum);
  const items = buildPedagogicalNavItems(28, validated.curriculum, 'dock');

  const activeForIntermediate = items
    .filter((i) => isPedagogicalNavItemActive(i, 'numbers', null, 'numbers-intermediate'))
    .map((i) => i.key);
  assertEqual(
    activeForIntermediate.join(','),
    'theme-numbers-intermediate',
    'Only numbers-intermediate dock item must be active when numbers-intermediate is running'
  );

  const mgr = createCurriculumManager({ '1P': raw1pCurriculum, '3P': pocJson });
  const dockHtml = renderWithCustomLevel(
    '3P',
    mgr,
    React.createElement(BottomPedagogicalNav, {
      variant: 'dock',
      activeSection: 'numbers',
      activeGame: null,
      activeActivityId: 'numbers-intermediate',
      onNavigate: () => {},
      onStartGame: () => {},
      onStartActivity: () => {},
    })
  );
  const currentMatches = dockHtml.match(/aria-current="page"/g) ?? [];
  assertEqual(currentMatches.length, 1, 'Exactly 1 dock button must carry aria-current="page"');
  assert(
    dockHtml.includes('aria-current="page" aria-label="Nombres 20–50"'),
    'Active dock button must be Nombres 20–50'
  );

  const hubHtml = renderWithCustomLevel(
    '3P',
    mgr,
    React.createElement(MiniGamesHub, {
      onStartGame: () => {},
      onNavigate: () => {},
      onStartActivity: () => {},
    })
  );
  assert(hubHtml.includes('Nombres Débutant (0 à 20)'), 'Hub includes beginner instance');
  assert(hubHtml.includes('Nombres Intermédiaire (20 à 50)'), 'Hub includes intermediate instance');
  assert(hubHtml.includes('Nombres Avancé (50 à 100)'), 'Hub includes advanced instance');

  const homeHtml = renderWithCustomLevel(
    '3P',
    mgr,
    React.createElement(HomeView, {
      onNavigate: () => {},
      onStartGame: () => {},
      onStartActivity: () => {},
      onOpenSettings: () => {},
    })
  );
  assert(homeHtml.includes('Commencer les nombres'), 'HomeView renders activity CTA');
  assert(homeHtml.includes('Nombres 0–20'), 'HomeView renders beginner card');
  assert(homeHtml.includes('Nombres 20–50'), 'HomeView renders intermediate card');
  assert(homeHtml.includes('Nombres 50–100'), 'HomeView renders advanced card');
});

// -----------------------------------------------------------------------------
// 7. Production 1P/2P integrity, App.tsx clean routing/isolation, and 0 network
// -----------------------------------------------------------------------------
test('9. AppShell isolation, navigation 1P/2P, indépendance du 3P local et zéro appel réseau', () => {
  assert(DEFAULT_CURRICULUM_SOURCES['1P'] && DEFAULT_CURRICULUM_SOURCES['2P'], '1P et 2P sont auto-découverts');

  const appSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/App.tsx'), 'utf8');
  assert(
    appSrc.includes('resolveActivityLaunchTarget') &&
      appSrc.includes('key={`${schoolLevelId}:${activeActivityId ?? \'default-numbers\'}`}'),
    'App.tsx must validate launch targets and key NumbersView per (schoolLevelId, activeActivityId)'
  );
  assert(
    appSrc.includes('stopSpeech();'),
    'App.tsx must stop speech when switching activities or navigating'
  );

  // Full App render under 1P & 2P remains intact
  for (const levelId of ['1P', '2P'] as const) {
    const storage = createMemoryStorage({
      [PROGRESS_STORAGE_KEY_V2]: JSON.stringify(createDefaultStoredProgressV2(levelId)),
    });
    const html = renderToStaticMarkup(
      React.createElement(App, {
        manager: createCurriculumManager({ '1P': raw1pCurriculum, '2P': raw2pCurriculum }),
        storage,
      })
    );
    assert(html.includes(`<nav`), `App renders navigation cleanly under ${levelId}`);
  }

  assertEqual(fetchCallCount, 0, 'Must perform zero network calls');
});

globalThis.fetch = originalFetch;

const passed = results.filter((r) => r.passed).length;
const failed = results.length - passed;
console.log(`\nRésumé ALIF-TOOLS-02 : ${passed}/${results.length} scénario(s) validé(s).`);

if (failed > 0) {
  process.exit(1);
}

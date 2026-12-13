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
import { resolveCurriculumResources } from '../src/curriculum/curriculumResourceLoader';
import { type AudioManifest } from '../src/utils/audioInventory';
import {
  getTargetRequiredActivityId,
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
const BASE_AUDIO_MANIFEST = JSON.parse(
  fs.readFileSync(path.resolve(ROOT_DIR, 'public/audio/manifest.json'), 'utf8')
) as AudioManifest;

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

  // Distinct program identities matching declared JSON metadata
  assertEqual(res1p.curriculum.metadata.id, '1P', '1P id');
  assertEqual(res2p.curriculum.metadata.id, '2P', '2P id');
  assertEqual(res1p.curriculum.metadata.programId, raw1p.metadata.programId, '1P programId matches JSON');
  assertEqual(res2p.curriculum.metadata.programId, 'alif-2p-per-candidate', '2P programId matches PER candidate');
  assertEqual(res2p.curriculum.metadata.version, '1.0.0-candidate', '2P version matches PER candidate');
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

  // Full engine compatibility validation for 1P & 2P with resolved curriculum resources
  for (const curr of [res1p.curriculum, res2p.curriculum]) {
    const resolvedRes = resolveCurriculumResources(curr, BASE_AUDIO_MANIFEST);
    assertEqual(
      resolvedRes.packValidationIssues.length,
      0,
      `${curr.metadata.id} resource pack validation must succeed`
    );
    const actCompat = validateCurriculumActivitiesCompatibility(curr, resolvedRes.lexicalCatalog, {
      resources: resolvedRes,
    });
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

test('3. The shipped 1P and 2P levels are selectable and unregistered levels are coming soon', () => {
  assert(DEFAULT_CURRICULUM_SOURCES['1P'] && DEFAULT_CURRICULUM_SOURCES['2P'], 'Découverte des niveaux publiés');
  const shipped = createCurriculumManager({ '1P': raw1p, '2P': raw2p });
  const options = buildSchoolLevelOptions(shipped.listCurricula());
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

test('4. Dynamic HomeView and BottomPedagogicalNav strictly obey JSON themes (visibility, order, labels, icons, targets, dock vs home)', () => {
  const curr1p = curriculumManager.resolveCurriculum('1P').curriculum;
  const curr2p = curriculumManager.resolveCurriculum('2P').curriculum;

  const nav1pHome = resolveCurriculumNavEntries(curr1p, 28, 'home');
  const nav2pHome = resolveCurriculumNavEntries(curr2p, 28, 'home');
  const nav2pDock = resolveCurriculumNavEntries(curr2p, 28, 'dock');

  // Verify 2P Home & Dock entries conform strictly to JSON declarations (never hardcoded count)
  const expected2pHome = raw2p.themes
    .filter((t) => t.enabled && t.showOnHome)
    .sort((a, b) => a.order - b.order);
  const expected2pDock = raw2p.themes
    .filter((t) => t.enabled && t.showInNav)
    .sort((a, b) => a.order - b.order);

  assertEqual(
    nav2pHome.map((e) => e.id),
    expected2pHome.map((t) => t.id),
    '2P home theme IDs and order match JSON showOnHome declarations'
  );
  assertEqual(
    nav2pDock.map((e) => e.id),
    expected2pDock.map((t) => t.id),
    '2P dock theme IDs and order match JSON showInNav declarations'
  );
  assertEqual(nav2pHome.map((e) => e.id), nav2pDock.filter((e) => e.targetSection !== 'home').map((e) => e.id),
    'Les catégories 2P sont identiques sur les deux surfaces');

  for (let i = 0; i < expected2pHome.length; i += 1) {
    const rawTheme = expected2pHome[i];
    const resolved = nav2pHome[i];
    assertEqual(resolved.label, rawTheme.titleFr.replace('{{alphabetCount}}', '28'), `Home label[${i}]`);
    assertEqual(resolved.iconId, rawTheme.icon, `Home icon[${i}]`);
    assertEqual(resolved.tone, rawTheme.tone, `Home tone[${i}]`);
    assertEqual(resolved.order, rawTheme.order, `Home order[${i}]`);
    assertEqual(resolved.kind, rawTheme.activityIds.length === 1 ? 'activity' : 'category', `Mode d’ouverture[${i}]`);
  }

  assert(
    nav1pHome.map((i) => i.label).join('|') !== nav2pHome.map((i) => i.label).join('|'),
    '2P home theme labels must genuinely differ from 1P'
  );
  const forms = nav2pHome.find((item) => item.id === 'theme-2p-forms-syllables');
  assertEqual(forms?.activityIds, ['alphabet', 'letter-hunt', 'alphabet-order'], 'Sous-menu Formes & Syllabes complet');
  assertEqual(forms?.targetChapter, 'all', 'Le raccourci de la chasse conserve son chapitre');
  assertEqual(nav2pHome.find((item) => item.id === 'theme-2p-everyday-words')?.activityIds, ['word-builder', 'memory'], 'Mots du quotidien groupe ses activités');
  assertEqual(nav2pHome.find((item) => item.id === 'theme-2p-writing-context')?.activityIds, ['draw-missing-letter', 'calligraphy'], 'Écriture groupe ses deux tracés');
  assertEqual(nav2pHome.find((item) => item.id === 'theme-2p-thematic-vocab')?.activityIds, ['treasure-chest', 'draw-animals'], 'Vocabulaire groupe le coffre et le dessin');

  // Independent synthetic fixture with arbitrary count (2 home, 2 dock, out-of-order array, 1 disabled)
  const customMenuJson = JSON.parse(JSON.stringify(raw2p));
  customMenuJson.homePresentation.secondaryCtaTarget = { kind: 'section', section: 'games' };
  customMenuJson.themes = [
    {
      id: 'custom-b',
      titleFr: 'Carte B',
      dockLabelFr: 'Dock B',
      shortLabelFr: 'B',
      descriptionFr: 'Desc B ({{alphabetCount}})',
      icon: 'gem',
      tone: 'rose',
      order: 2,
      activityIds: ['numbers'],
      enabled: true,
      showOnHome: true,
      showInNav: false,
      target: { kind: 'section', section: 'numbers' },
    },
    {
      id: 'custom-hidden',
      titleFr: 'Carte Cachée',
      descriptionFr: 'Inactive',
      icon: 'sparkles',
      tone: 'amber',
      order: 0,
      activityIds: ['word-builder'],
      enabled: false,
      showOnHome: true,
      showInNav: true,
      target: { kind: 'game', gameId: 'word-builder' },
    },
    {
      id: 'custom-a',
      titleFr: 'Carte A',
      dockLabelFr: 'Dock A',
      shortLabelFr: 'A',
      descriptionFr: 'Desc A',
      icon: 'book-open',
      tone: 'sky',
      order: 1,
      activityIds: ['alphabet'],
      enabled: true,
      showOnHome: true,
      showInNav: true,
      target: { kind: 'section', section: 'alphabet' },
    },
  ];
  const customValidated = validateCurriculum(customMenuJson);
  assert(customValidated.valid, 'Custom menu fixture must validate');
  const customHome = resolveCurriculumNavEntries(customValidated.curriculum, 28, 'home');
  const customDock = resolveCurriculumNavEntries(customValidated.curriculum, 28, 'dock');
  assertEqual(customHome.map((e) => e.id), ['custom-a', 'custom-b'], 'Custom fixture sorted by order & excludes disabled');
  assertEqual(customDock.filter((e) => e.targetSection !== 'home').map((e) => e.id), ['custom-a', 'custom-b'], 'Les deux surfaces partagent la visibilité des catégories');
  assertEqual(customHome[1].sublabel, 'Desc B (28)', 'Interpolates {{alphabetCount}} dynamically');

  // Check active highlighting logic in 2P dock
  const dock2p = buildPedagogicalNavItems(28, curr2p, 'dock');
  const activeForWordBuilder = dock2p
    .filter((i) => isPedagogicalNavItemActive(i, 'games', 'word-builder'))
    .map((i) => i.key);
  assertEqual(activeForWordBuilder, ['theme-2p-everyday-words'], 'word-builder highlights dedicated 2P theme');
  const activeForMemory = dock2p
    .filter((i) => isPedagogicalNavItemActive(i, 'games', 'memory'))
    .map((i) => i.key);
  assertEqual(activeForMemory, ['theme-2p-everyday-words'], 'memory highlights Mots du quotidien');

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

  // 2P dynamically adapted to declared PER candidate presentation while preserving shared visual design
  assert(html2p.includes('Cap sur la lecture arabe en 2P !'), '2P hero title rendered dynamically');
  assert(html2p.includes('Construire des mots'), '2P primary CTA rendered dynamically');
  assert(html2p.includes(raw2p.homePresentation.secondaryCtaLabelFr), '2P secondary CTA rendered dynamically');
  assert(html2p.includes('Formes &amp; Syllabes'), '2P theme card Formes & Syllabes rendered');
  assert(html2p.includes('Mots du quotidien'), '2P theme card Mots du quotidien rendered');
  assert(html2p.includes('Écriture en contexte'), '2P theme card Écriture en contexte rendered');
  assert(html2p.includes('hero-arabic-letters-and-numbers.jpg'), '2P uses the shared home illustration');
  assert(html2p.includes('hero-backdrop.webp'), '2P preserves hero backdrop');
  assert(html2p.includes('bottom-dunes.webp'), '2P preserves dunes backdrop');
  assert(html2p.includes('>2P<'), '2P displays active 2P level badge');
  assertEqual((html2p.match(/<nav\b/g) ?? []).length, 1, '2P renders single <nav>');
  assert(!html2p.includes('Apprends l’arabe en t’amusant !'), '2P must NOT display 1P hero title');
});

test('5. Disabled themes, disabled CTA targets, and nonexistent CTA targets behave strictly as specified', () => {
  const custom2p = JSON.parse(JSON.stringify(raw2p));
  // Disable memory, treasure-chest, and vocal activities
  for (const act of custom2p.activities) {
    if (act.id === 'memory' || act.id === 'treasure-chest' || act.id === 'vocal') {
      act.enabled = false;
    }
  }
  // The category falls back to its enabled member when it has no explicit default.
  delete custom2p.themes.find((theme: { id: string }) => theme.id === 'theme-2p-thematic-vocab').target;
  const customMgr = createCurriculumManager({ '1P': raw1p, '2P': custom2p });
  const resolved2p = customMgr.resolveCurriculum('2P').curriculum;

  const homeItems = resolveCurriculumNavEntries(resolved2p, 28, 'home');
  assert(
    !homeItems.some((i) => i.activityIds.includes('treasure-chest')),
    'Theme targeting disabled treasure-chest must be hidden automatically'
  );

  // Active CTA target stays available
  const active2pRes = validateCurriculum(raw2p);
  assert(active2pRes.valid, 'Active 2P curriculum valid');
  const activePres = resolveHomePresentation(active2pRes.curriculum);
  assertEqual(activePres.primaryCtaAvailable, true, 'Primary CTA targeting active activity stays available');
  assertEqual(activePres.secondaryCtaAvailable, true, 'Secondary CTA targeting games section stays available');

  // Identify the REAL activity targeted by primaryCtaTarget and disable THAT activity
  const primaryTargetActivityId = getTargetRequiredActivityId(raw2p.homePresentation.primaryCtaTarget as never);
  assertEqual(primaryTargetActivityId, 'word-builder', '2P primary CTA targets word-builder');

  const noPrimaryAct = JSON.parse(JSON.stringify(raw2p));
  noPrimaryAct.activities.find((a: { id: string }) => a.id === primaryTargetActivityId).enabled = false;
  delete noPrimaryAct.themes.find((theme: { id: string }) => theme.id === 'theme-2p-everyday-words').target;
  const noPrimaryValidated = validateCurriculum(noPrimaryAct);
  assert(noPrimaryValidated.valid, 'Curriculum with disabled primary CTA activity is structurally valid');

  const suppressedPres = resolveHomePresentation(noPrimaryValidated.curriculum);
  assertEqual(
    suppressedPres.primaryCtaAvailable,
    false,
    `Primary CTA targeting disabled ${primaryTargetActivityId} must be suppressed`
  );
  assertEqual(suppressedPres.secondaryCtaAvailable, true, 'Secondary CTA targeting games hub remains available');

  // Verify HomeView SSR omits the suppressed CTA label and menus hide the theme targeting disabled word-builder
  const noPrimaryMgr = createCurriculumManager({ '1P': raw1p, '2P': noPrimaryAct });
  const noPrimaryHomeHtml = renderWithLevel(
    '2P',
    React.createElement(HomeView, {
      onNavigate: () => {},
      onStartGame: () => {},
      onOpenSettings: () => {},
    }),
    noPrimaryMgr
  );
  assert(
    !noPrimaryHomeHtml.includes(raw2p.homePresentation.primaryCtaLabelFr),
    'HomeView SSR must NOT render suppressed primary CTA button'
  );
  assert(
    noPrimaryHomeHtml.includes(raw2p.homePresentation.secondaryCtaLabelFr),
    'HomeView SSR still renders active secondary CTA button'
  );
  assert(
    !resolveCurriculumNavEntries(noPrimaryValidated.curriculum, 28, 'home').some(
      (i) => i.activityIds.includes('word-builder')
    ),
    'Theme targeting disabled word-builder must be absent from Home menu'
  );
  assert(
    !resolveCurriculumNavEntries(noPrimaryValidated.curriculum, 28, 'dock').some(
      (i) => i.activityIds.includes('word-builder')
    ),
    'Theme targeting disabled word-builder must be absent from Dock menu'
  );

  // Nonexistent CTA target activity is explicitly rejected by validator
  const missingCtaActivity = JSON.parse(JSON.stringify(raw2p));
  missingCtaActivity.homePresentation.primaryCtaTarget = {
    kind: 'activity',
    activityId: 'nonexistent-cta-activity',
  };
  const missingCtaRes = validateCurriculum(missingCtaActivity);
  assert(
    !missingCtaRes.valid && missingCtaRes.issues.some((i) => i.code === 'UNKNOWN_TARGET_ACTIVITY'),
    'CTA targeting nonexistent activityId must be rejected with UNKNOWN_TARGET_ACTIVITY'
  );

  const invalidGameCta = JSON.parse(JSON.stringify(raw2p));
  invalidGameCta.homePresentation.primaryCtaTarget = {
    kind: 'game',
    gameId: 'nonexistent-game',
  };
  const invalidGameRes = validateCurriculum(invalidGameCta);
  assert(
    !invalidGameRes.valid && invalidGameRes.issues.some((i) => i.code === 'INVALID_HOME_PRESENTATION'),
    'CTA targeting nonexistent gameId must be rejected with INVALID_HOME_PRESENTATION'
  );

  // Render MiniGamesHub under custom2p where memory, treasure-chest, vocal are disabled
  const hubHtml = renderWithLevel(
    '2P',
    React.createElement(MiniGamesHub, { onStartGame: () => {}, onNavigate: () => {} }),
    customMgr
  );
  assert(!hubHtml.includes('Mémoire lexicale thématique'), 'Disabled memory must NOT appear in MiniGamesHub');
  assert(!hubHtml.includes('Coffre du vocabulaire 2P'), 'Disabled treasure-chest must NOT appear in MiniGamesHub');
  assert(!hubHtml.includes('Prononciation des lettres'), 'Disabled vocal must NOT appear in MiniGamesHub');
  assert(hubHtml.includes('Atelier des mots du quotidien'), 'Enabled word-builder appears in MiniGamesHub');
  assertEqual(homeItems.find((item) => item.id === 'theme-2p-thematic-vocab')?.targetActivityId, 'draw-animals',
    'Le dessin reste accessible directement quand il est le seul membre actif du vocabulaire');

  // Under real 2P (all 11 enabled), MiniGamesHub surfaces Grand Défi 2P, Syllabes, Animaux, and Vocal
  const fullHub2p = renderWithLevel(
    '2P',
    React.createElement(MiniGamesHub, { onStartGame: () => {}, onNavigate: () => {} })
  );
  assert(fullHub2p.includes('Grand Défi 2P'), '2P hub displays Grand Défi 2P');
  assert(fullHub2p.includes('Défi Syllabes &amp; Lettres proches'), '2P hub displays Défi Syllabes & Lettres proches');
  assert(fullHub2p.includes('Atelier du vivant (Animaux)'), '2P hub ensures draw-animals stays accessible');
  assert(resolveCurriculumNavEntries(curriculumManager.resolveCurriculum('2P').curriculum, 28, 'dock')
    .some((item) => item.targetActivityId === 'vocal'), '2P conserve un accès direct au Test Vocal');
});

test('6. Genuinely differentiated pedagogical content & parameters between 1P, 2P, and independent synthetic fixture', () => {
  const c1 = curriculumManager.resolveCurriculum('1P').curriculum;
  const c2 = curriculumManager.resolveCurriculum('2P').curriculum;
  const res1 = resolveCurriculumResources(c1, BASE_AUDIO_MANIFEST);
  const res2 = resolveCurriculumResources(c2, BASE_AUDIO_MANIFEST);

  // Numbers: 1P (0..10, 3 choices) vs 2P (familiers-0-12 default, 0..50 consolidation, 10..20 dizaine)
  const n1 = resolveNumbersActivityConfig(c1);
  const n2 = resolveNumbersActivityConfig(c2);
  assertEqual(n1.defaultDifficultyId, 'level-10', '1P numbers default');
  assertEqual(n2.defaultDifficultyId, 'familiers-0-12', '2P numbers default matches JSON');
  assertEqual(n1.difficulties[0].choicesCount, 3, '1P numbers 3 choices');
  assertEqual(n2.difficulties.length, 3, '2P numbers has 3 declared difficulties');
  assertEqual(n2.difficulties[0].min, 0, '2P familiers min=0');
  assertEqual(n2.difficulties[0].max, 12, '2P familiers max=12');
  assertEqual(n2.difficulties[0].choicesCount, 3, '2P familiers choicesCount=3');
  assertEqual(n2.difficulties[0].rewardStars, 1, '2P familiers rewardStars=1');
  assertEqual(n2.difficulties[1].id, 'consolidation-0-50', '2P second difficulty id');
  assertEqual(n2.difficulties[1].min, 0, '2P second difficulty min=0');
  assertEqual(n2.difficulties[1].max, 50, '2P second difficulty max=50');
  assertEqual(n2.difficulties[1].choicesCount, 4, '2P second difficulty choicesCount=4');
  assertEqual(n2.difficulties[2].id, 'dizaine-10-20', '2P third difficulty id');
  assertEqual(n2.difficulties[2].min, 10, '2P third difficulty min=10');
  assertEqual(n2.difficulties[2].max, 20, '2P third difficulty max=20');

  // LetterHunt: 1P (8 rounds, 4 choices, default) vs 2P (10 rounds, 4 choices, syllables-and-forms, confusable distractors)
  const lh1 = resolveLetterHuntConfig(c1);
  const lh2 = resolveLetterHuntConfig(c2);
  assertEqual(lh1.questionsPerSession, 8, '1P letter-hunt 8 rounds');
  assertEqual(lh2.questionsPerSession, 10, '2P letter-hunt 10 rounds');
  assertEqual(lh1.choicesCount, 4, '1P letter-hunt 4 choices');
  assertEqual(lh2.choicesCount, 4, '2P letter-hunt 4 choices');
  assertEqual(lh2.highScoreThreshold, 8, '2P letter-hunt highScoreThreshold=8');
  assertEqual(lh1.focusMode, 'default', '1P letter-hunt default mode');
  assertEqual(lh2.focusMode, 'syllables-and-forms', '2P letter-hunt syllables-and-forms mode');
  assertEqual(lh1.preferConfusableDistractors, false, '1P letter-hunt standard distractors');
  assertEqual(lh2.preferConfusableDistractors, true, '2P letter-hunt confusable distractors');

  // WordBuilder: 1P (6 words, 3..5 letters, discovery) vs 2P (6 words, 3..6 letters, guided + consolidation + challenge, curated lexical deck)
  const wb1 = resolveWordBuilderConfig(c1, res1);
  const wb2 = resolveWordBuilderConfig(c2, res2);
  assertEqual(wb1.questionsPerSession, 6, '1P word-builder 6 words');
  assertEqual(wb2.questionsPerSession, 6, '2P word-builder 6 words');
  assertEqual(wb1.maxWordLetters, 5, '1P word-builder max 5 letters');
  assertEqual(wb2.maxWordLetters, 6, '2P word-builder max 6 letters');
  assertEqual(wb1.defaultDifficultyId, 'discovery', '1P word-builder default discovery');
  assertEqual(wb2.defaultDifficultyId, 'guided', '2P word-builder default guided');
  assertEqual(wb2.difficulties.length, 3, '2P word-builder has 3 difficulties');
  assert(wb2.allowedLexicalIds !== null && wb2.allowedLexicalIds.length >= 80, '2P word-builder uses curated 2P lexical deck');

  // Memory: 1P (global bank) vs 2P (6 pairs, fastMovesThreshold=12, fastRewardStars=5, curated thematic lexical deck)
  const mem1 = resolveMemoryConfig(c1, res1);
  const mem2 = resolveMemoryConfig(c2, res2);
  assertEqual(mem1.pairsCount, 6, '1P memory 6 pairs');
  assertEqual(mem2.pairsCount, 6, '2P memory 6 pairs');
  assertEqual(mem2.fastMovesThreshold, 12, '2P memory fastMovesThreshold=12');
  assertEqual(mem2.fastRewardStars, 5, '2P memory fastRewardStars=5');
  assert(mem2.allowedLexicalIds !== null && mem2.allowedLexicalIds.length >= 80, '2P memory uses curated 2P lexical deck');

  // AlphabetOrder: 1P (all/g1-g4) vs 2P (non-connecting 6 letters default, dot-families-1, dot-families-2, full-alphabet)
  const ao1 = resolveAlphabetOrderConfig(c1);
  const ao2 = resolveAlphabetOrderConfig(c2);
  assertEqual(ao1.defaultDifficultyId, 'all', '1P alphabet-order default all');
  assertEqual(ao2.defaultDifficultyId, 'non-connecting', '2P alphabet-order default non-connecting');
  assertEqual(ao2.difficulties.length, 4, '2P alphabet-order has 4 difficulties');
  assertEqual(ao2.difficulties[0].letters.length, 6, '2P non-connecting group has 6 letters');

  // TreasureChest: 1P (4/6/8, medium) vs 2P (4/6/8, thematic + curated thematic deck)
  const tc1 = resolveTreasureChestConfig(c1, res1);
  const tc2 = resolveTreasureChestConfig(c2, res2);
  assertEqual(tc1.defaultDifficultyId, 'medium', '1P treasure default medium');
  assertEqual(tc2.defaultDifficultyId, 'thematic', '2P treasure default thematic');
  assertEqual(tc2.difficulties.map((d) => d.pairsCount), [4, 6, 8], '2P treasure 4/6/8 words');
  assert(tc2.allowedLexicalIds !== null && tc2.allowedLexicalIds.length >= 80, '2P treasure uses curated 2P lexical deck');

  // DrawMissingLetter: 2P curated contextual slate words (42 medial & final words)
  const dml2 = resolveDrawMissingLetterConfig(c2, res2);
  assert(dml2.allowedSlateIds !== null && dml2.allowedSlateIds.length === 42, '2P draw-missing-letter uses 42 curated medial/final slate words');

  // Shared 28 letters intact across alphabet, calligraphy, draw-animals, vocal
  assertEqual(resolveAlphabetConfig(c2).letters.length, 28, '2P alphabet 28 letters');
  assertEqual(resolveCalligraphyConfig(c2).letters.length, 28, '2P calligraphy 28 letters');
  assertEqual(resolveDrawAnimalsConfig(c2).letters.length, 28, '2P draw-animals 28 letters');
  assertEqual(resolveVocalConfig(c2).letters.length, 28, '2P vocal 28 letters');

  // Non-tautological check: independent synthetic fixture with custom values overrides defaults
  const synthetic = JSON.parse(JSON.stringify(raw2p));
  const synNum = synthetic.activities.find((a: { id: string }) => a.id === 'numbers');
  synNum.defaultDifficultyId = 'probe-5-18';
  synNum.difficulties = [
    {
      id: 'probe-5-18',
      labelFr: 'Probe 5 à 18',
      shortLabel: '5–18',
      params: { min: 5, max: 18, choicesCount: 5, rewardStars: 7, titleFr: 'Sonde 5–18', rangeLabelFr: '5 à 18' },
    },
  ];
  const synLh = synthetic.activities.find((a: { id: string }) => a.id === 'letter-hunt');
  synLh.questionsPerSession = 7;
  synLh.params.choicesCount = 3;
  synLh.params.highScoreThreshold = 5;
  const synValidated = validateCurriculum(synthetic);
  assert(synValidated.valid, 'Synthetic curriculum fixture valid');
  const synNumRes = resolveNumbersActivityConfig(synValidated.curriculum);
  assertEqual(synNumRes.defaultDifficultyId, 'probe-5-18', 'Resolver respects synthetic defaultDifficultyId');
  assertEqual(synNumRes.difficulties[0].min, 5, 'Resolver respects synthetic min=5');
  assertEqual(synNumRes.difficulties[0].max, 18, 'Resolver respects synthetic max=18');
  assertEqual(synNumRes.difficulties[0].choicesCount, 5, 'Resolver respects synthetic choicesCount=5');
  assertEqual(synNumRes.difficulties[0].rewardStars, 7, 'Resolver respects synthetic rewardStars=7');
  const synLhRes = resolveLetterHuntConfig(synValidated.curriculum);
  assertEqual(synLhRes.questionsPerSession, 7, 'Resolver respects synthetic questionsPerSession=7');
  assertEqual(synLhRes.choicesCount, 3, 'Resolver respects synthetic letter-hunt choicesCount=3');
  assertEqual(synLhRes.highScoreThreshold, 5, 'Resolver respects synthetic letter-hunt highScoreThreshold=5');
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
  assert(numbers2pHtml.includes('Nombres arabes 0 à 20'), '2P NumbersView renders 2P title');
  assert(numbers2pHtml.includes('0 à 12'), '2P NumbersView exposes 0 à 12 difficulty');
  assert(numbers2pHtml.includes('0 à 50'), '2P NumbersView exposes 0 à 50 difficulty');
  assert(numbers2pHtml.includes('10 à 20'), '2P NumbersView exposes 10 à 20 difficulty');
  assert(numbers2pHtml.includes('Nombres familiers 0 à 12 (PER 2P)'), '2P NumbersView renders 2P default difficulty title');
  assert(!numbers2pHtml.includes('Nombres de 0 à 10'), '2P NumbersView does NOT render 1P difficulty title');

  const letterHunt2pHtml = renderWithLevel(
    '2P',
    React.createElement(LetterHuntGame, { initialChapter: 'all', onBack: () => {} })
  );
  assert(letterHunt2pHtml.includes('Manche 1/10'), '2P LetterHuntGame renders 10 rounds');

  const wordBuilder2pHtml = renderWithLevel('2P', React.createElement(WordBuilderGame));
  assert(wordBuilder2pHtml.includes('Atelier des mots du quotidien'), '2P WordBuilderGame renders 2P title');
  assert(wordBuilder2pHtml.includes('1/6'), '2P WordBuilderGame renders 6 words');

  const alphaOrder2pHtml = renderWithLevel('2P', React.createElement(AlphabetOrderGame));
  assert(alphaOrder2pHtml.includes('Familles de lettres &amp; Ordre'), '2P AlphabetOrderGame renders 2P title');
  assert(alphaOrder2pHtml.includes('6 lettres non-liantes'), '2P AlphabetOrderGame renders non-connecting difficulty');

  const treasure2pHtml = renderWithLevel('2P', React.createElement(TreasureChestView));
  assert(treasure2pHtml.includes('Coffre du vocabulaire 2P'), '2P TreasureChestView renders 2P title');
  assert(treasure2pHtml.includes('6 mots'), '2P TreasureChestView renders thematic 6 mots difficulty');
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
  state = applySetNumbersLevel(state, 'dizaine-10-20', '2P');
  assert(saveStoredProgressV2(state, storage).ok, 'Persisting 2P state succeeds');

  // Reload from storage
  const reloaded = loadOrMigrateProgress(storage, curriculumManager);
  assertEqual(reloaded.activeSchoolLevelId, '2P', 'Reload keeps 2P active');
  assertEqual(reloaded.stored.stars, 30, 'Global stars include 2P earnings');
  assertEqual(getLevelProgress(reloaded.stored, '2P').masteredLetterIds, ['shin'], '2P bucket persisted');
  assertEqual(getLevelProgress(reloaded.stored, '2P').numbersLevel, 'dizaine-10-20', '2P numbersLevel persisted');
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

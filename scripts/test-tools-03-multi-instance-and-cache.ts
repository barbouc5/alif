/**
 * Automated Qualification Suite for ALIF-TOOLS-03 — Multi-Instance Generalization
 * across all 9 pedagogical tools (14 tool/mode bindings) & Dynamic Cache Byte Capacity.
 *
 * Verifies:
 *  - Multi-instance JSON-only declaration, validation, routing, SSR rendering, config
 *    isolation, and strict "Activité indisponible" rejection across all 8 newly
 *    generalized tools (+ mode isolation for pair-matching & writing-slate)
 *  - MiniGamesHub automatic multi-instance card generation across all 9 tools
 *  - 1P & 2P untouched curriculum & hub compatibility
 *  - Removal of 120/120/80 item-count blocking ceilings (>120 words, >120 SVGs, >80 audios)
 *  - Default 100 Mo byte capacity, presets (50 Mo..1 Go), localStorage persistence,
 *    byte-limit enforcement without silent deletion, lowering/raising cap behavior
 *  - Zero Gemini API calls when cache saturated & automatic enrichment resume on raise
 *  - Clean QuotaExceededError handling (`physicalQuotaReached`) without deletion
 *  - Browser storage estimation wrapper (`estimateBrowserStorageCapacity`)
 *
 * Run with: npx tsx scripts/test-tools-03-multi-instance-and-cache.ts
 */

import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import raw1pCurriculum from '../src/curriculum/levels/1p/curriculum.json';
import raw2pCurriculum from '../src/curriculum/levels/2p/curriculum.json';
import { AlphabetExplorer } from '../src/components/AlphabetExplorer';
import { DrawAnimalsView } from '../src/components/DrawAnimalsView';
import { MiniGamesHub } from '../src/components/MiniGamesHub';
import { NumbersView } from '../src/components/NumbersView';
import { TestVocalView } from '../src/components/TestVocalView';
import { TreasureChestView } from '../src/components/TreasureChestView';
import { AlphabetOrderGame } from '../src/components/games/AlphabetOrderGame';
import { CalligraphyTraceGame } from '../src/components/games/CalligraphyTraceGame';
import { DrawMissingLetterGame } from '../src/components/games/DrawMissingLetterGame';
import { LetterHuntGame } from '../src/components/games/LetterHuntGame';
import { MemoryPairsGame } from '../src/components/games/MemoryPairsGame';
import { WordBuilderGame } from '../src/components/games/WordBuilderGame';
import { ProgressProvider } from '../src/context/ProgressContext';
import {
  PROGRESS_STORAGE_KEY_V2,
  type StorageAdapter,
  createDefaultStoredProgressV2,
} from '../src/context/progressStorage';
import { CurriculumProvider } from '../src/curriculum/CurriculumContext';
import { createCurriculumManager, type CurriculumManager } from '../src/curriculum/curriculumRegistry';
import { resolveToolInstanceConfig } from '../src/curriculum/activityConfig';
import {
  TOOL_UI_BINDINGS,
  resolveActivityLaunchTarget,
} from '../src/curriculum/navigationConfig';
import { validateCurriculum } from '../src/curriculum/curriculumValidator';
import { ARABIC_LETTERS } from '../src/data/arabicCurriculum';
import type { AudioManifest } from '../src/utils/audioInventory';
import { setAudioMode } from '../src/utils/audioModeConfig';
import {
  DEFAULT_DYNAMIC_CACHE_MAX_BYTES,
  DYNAMIC_CACHE_CAPACITY_PRESETS,
  MAX_BYTES_STORAGE_KEY,
  clearDynamicCache,
  configureDynamicCache,
  estimateBrowserStorageCapacity,
  getDynamicCacheLimitState,
  getDynamicCacheMaxBytes,
  getDynamicCacheStats,
  putCachedDynamicAudio,
  putCachedDynamicSvg,
  putCachedDynamicWord,
  setDynamicCacheMaxBytes,
  setDynamicCacheTestHooks,
} from '../src/utils/dynamicCacheService';
import {
  getEnrichmentStatus,
  requestLetterEnrichment,
  resetEnrichmentQueue,
  setDynamicEnrichmentTestHooks,
  waitForEnrichmentIdle,
} from '../src/utils/dynamicEnrichmentService';

const ROOT_DIR = path.resolve(process.cwd());
const BASE_MANIFEST = JSON.parse(
  fs.readFileSync(path.resolve(ROOT_DIR, 'public/audio/manifest.json'), 'utf8')
) as AudioManifest;

let fetchCallCount = 0;
const originalFetch = globalThis.fetch;
globalThis.fetch = (async () => {
  fetchCallCount += 1;
  throw new Error('Unexpected network fetch during offline ALIF-TOOLS-03 qualification suite!');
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

async function test(name: string, fn: () => void | Promise<void>): Promise<void> {
  try {
    await fn();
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

function renderInCurriculum(
  levelId: '1P' | '2P' | '3P',
  manager: CurriculumManager,
  element: React.ReactElement
): string {
  const storage = createMemoryStorage({
    [PROGRESS_STORAGE_KEY_V2]: JSON.stringify(createDefaultStoredProgressV2(levelId)),
  });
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
 * Builds an in-memory multi-instance curriculum fixture declaring 2+ independent
 * instances across all 9 tools (all 12 historical tool/mode bindings). Never written to src/curriculum/levels.
 */
function buildAllToolsMultiInstanceCurriculumJson() {
  const base = cloneJson(raw2pCurriculum) as Record<string, unknown>;
  delete base.annualPlan;
  const metadata = base.metadata as Record<string, unknown>;
  metadata.id = '3P';
  metadata.code = '3P';
  metadata.labelFr = '3P — Multi-Instance Test';

  const activities: Array<Record<string, unknown>> = [
    // 1. number-explorer:default
    {
      id: 'num-a',
      toolId: 'number-explorer',
      mode: 'default',
      enabled: true,
      labelFr: 'Nombres A (0-10)',
      labelAr: 'الأَرْقَام أ',
      disciplineId: 'arabic-language',
      defaultDifficultyId: 'd-0-10',
      rewardStars: 1,
      params: { choicesCount: 3, descriptionFr: 'Palier A' },
      difficulties: [
        {
          id: 'd-0-10',
          labelFr: '0 à 10',
          shortLabel: '0-10',
          params: { min: 0, max: 10, choicesCount: 3, rewardStars: 1, titleFr: 'A', rangeLabelFr: '0 à 10' },
        },
      ],
    },
    {
      id: 'num-b',
      toolId: 'number-explorer',
      mode: 'default',
      enabled: true,
      labelFr: 'Nombres B (10-30)',
      labelAr: 'الأَرْقَام ب',
      disciplineId: 'arabic-language',
      defaultDifficultyId: 'd-10-30',
      rewardStars: 2,
      params: { choicesCount: 4, descriptionFr: 'Palier B' },
      difficulties: [
        {
          id: 'd-10-30',
          labelFr: '10 à 30',
          shortLabel: '10-30',
          params: { min: 10, max: 30, choicesCount: 4, rewardStars: 2, titleFr: 'B', rangeLabelFr: '10 à 30' },
        },
      ],
    },

    // 2. lexical-explorer:default
    {
      id: 'lex-voyelles',
      toolId: 'lexical-explorer',
      mode: 'default',
      enabled: true,
      labelFr: 'Abécédaire Court (4 lettres)',
      labelAr: 'الحُرُوف ١',
      disciplineId: 'arabic-language',
      rewardStars: 1,
      params: {
        allowedLetterIds: 'alif,ba,ta,tha',
        descriptionFr: 'Premiers sons',
      },
      usesDynamicEnrichment: false,
      consumesDynamicCache: false,
      difficulties: [],
    },
    {
      id: 'lex-solaires',
      toolId: 'lexical-explorer',
      mode: 'default',
      enabled: true,
      labelFr: 'Abécédaire Étendu (8 lettres)',
      labelAr: 'الحُرُوف ٢',
      disciplineId: 'arabic-language',
      rewardStars: 2,
      params: {
        allowedLetterIds: 'alif,ba,ta,tha,jim,ha,kha,dal',
        descriptionFr: 'Lettres solaires',
      },
      usesDynamicEnrichment: false,
      consumesDynamicCache: false,
      difficulties: [],
    },

    // 3. qcm-recognition:default & syllables-and-forms
    {
      id: 'qcm-letters',
      toolId: 'qcm-recognition',
      mode: 'default',
      enabled: true,
      labelFr: 'Chasse Lettres A',
      labelAr: 'الْبَحْث أ',
      disciplineId: 'arabic-language',
      questionsPerSession: 4,
      rewardStars: 1,
      params: {
        chapterCount: 2,
        allowedLetterIds: 'alif,ba,ta,tha,jim,ha',
        descriptionFr: 'Mode lettres',
      },
      usesDynamicEnrichment: false,
      consumesDynamicCache: false,
      difficulties: [],
    },
    {
      id: 'qcm-syllables',
      toolId: 'qcm-recognition',
      mode: 'syllables-and-forms',
      enabled: true,
      labelFr: 'Chasse Syllabes B',
      labelAr: 'المَقَاطِع ب',
      disciplineId: 'arabic-language',
      questionsPerSession: 7,
      rewardStars: 2,
      params: {
        focusMode: 'syllables-and-forms',
        chapterCount: 3,
        allowedLetterIds: 'alif,ba,ta,tha,jim,ha,kha,dal',
        descriptionFr: 'Mode syllabes & formes',
      },
      usesDynamicEnrichment: false,
      consumesDynamicCache: false,
      difficulties: [],
    },

    // 4. tile-assembly:default
    {
      id: 'tiles-short',
      toolId: 'tile-assembly',
      mode: 'default',
      enabled: true,
      labelFr: 'Mots Courts (2-3 lettres)',
      labelAr: 'كَلِمَات قَصِيرَة',
      disciplineId: 'arabic-language',
      defaultDifficultyId: 'easy',
      questionsPerSession: 4,
      rewardStars: 2,
      params: {
        minWordLetters: 2,
        maxWordLetters: 3,
        descriptionFr: 'Assemblage simple',
      },
      usesDynamicEnrichment: false,
      consumesDynamicCache: false,
      difficulties: [
        {
          id: 'easy',
          labelFr: 'Facile',
          shortLabel: 'Facile',
          params: { distractorCount: 1, descriptionFr: '1 intrus' },
        },
      ],
    },
    {
      id: 'tiles-challenge',
      toolId: 'tile-assembly',
      mode: 'default',
      enabled: true,
      labelFr: 'Mots Défi (2-5 lettres)',
      labelAr: 'تَحَدِّي الكَلِمَات',
      disciplineId: 'arabic-language',
      defaultDifficultyId: 'hard',
      questionsPerSession: 6,
      rewardStars: 4,
      params: {
        minWordLetters: 2,
        maxWordLetters: 5,
        descriptionFr: 'Assemblage avancé',
      },
      usesDynamicEnrichment: false,
      consumesDynamicCache: false,
      difficulties: [
        {
          id: 'hard',
          labelFr: 'Avancé',
          shortLabel: 'Avancé',
          params: { distractorCount: 4, descriptionFr: '4 intrus' },
        },
      ],
    },

    // 5. pair-matching:memory-flip
    {
      id: 'mem-mini',
      toolId: 'pair-matching',
      mode: 'memory-flip',
      enabled: true,
      labelFr: 'Mémo Mini (4 paires)',
      labelAr: 'الذَّاكِرَة ٤',
      disciplineId: 'arabic-language',
      rewardStars: 2,
      params: {
        pairsCount: 4,
        descriptionFr: '4 paires rapides',
        usesDynamicEnrichment: false,
        consumesDynamicCache: false,
      },
      difficulties: [],
    },
    {
      id: 'mem-grand',
      toolId: 'pair-matching',
      mode: 'memory-flip',
      enabled: true,
      labelFr: 'Mémo Grand (6 paires)',
      labelAr: 'الذَّاكِرَة ٦',
      disciplineId: 'arabic-language',
      rewardStars: 4,
      params: {
        pairsCount: 6,
        descriptionFr: '6 paires complètes',
        usesDynamicEnrichment: false,
        consumesDynamicCache: false,
      },
      difficulties: [],
    },

    // 6. pair-matching:drag-and-drop
    {
      id: 'chest-a',
      toolId: 'pair-matching',
      mode: 'drag-and-drop',
      enabled: true,
      labelFr: 'Coffre Découverte',
      labelAr: 'كَنْز ١',
      disciplineId: 'arabic-language',
      defaultDifficultyId: 'duo',
      rewardStars: 2,
      params: {
        rewardStarsMin: 1,
        rewardStarsMax: 2,
        descriptionFr: 'Trésors débutant',
        usesDynamicEnrichment: false,
        consumesDynamicCache: false,
      },
      difficulties: [
        {
          id: 'duo',
          labelFr: '4 trésors',
          shortLabel: '4 trésors',
          params: { pairsCount: 4 },
        },
      ],
    },
    {
      id: 'chest-b',
      toolId: 'pair-matching',
      mode: 'drag-and-drop',
      enabled: true,
      labelFr: 'Coffre Champion',
      labelAr: 'كَنْز ٢',
      disciplineId: 'arabic-language',
      defaultDifficultyId: 'octo',
      rewardStars: 5,
      params: {
        rewardStarsMin: 2,
        rewardStarsMax: 5,
        descriptionFr: 'Trésors expert',
        usesDynamicEnrichment: false,
        consumesDynamicCache: false,
      },
      difficulties: [
        {
          id: 'octo',
          labelFr: '8 trésors',
          shortLabel: '8 trésors',
          params: { pairsCount: 8 },
        },
      ],
    },

    // 7. sequence-ordering:default
    {
      id: 'order-debut',
      toolId: 'sequence-ordering',
      mode: 'default',
      enabled: true,
      labelFr: 'Ordre Début Alphabet',
      labelAr: 'التَّرْتِيب أ',
      disciplineId: 'arabic-language',
      defaultDifficultyId: 'p1',
      rewardStars: 2,
      params: {
        descriptionFr: 'Premières 4 lettres',
      },
      difficulties: [
        {
          id: 'p1',
          labelFr: '4 lettres',
          shortLabel: '4 lettres',
          params: { startOrder: 1, endOrder: 4, rewardStars: 2 },
        },
      ],
    },
    {
      id: 'order-milieu',
      toolId: 'sequence-ordering',
      mode: 'default',
      enabled: true,
      labelFr: 'Ordre Milieu Alphabet',
      labelAr: 'التَّرْتِيب ب',
      disciplineId: 'arabic-language',
      defaultDifficultyId: 'p2',
      rewardStars: 3,
      params: {
        descriptionFr: 'Lettres suivantes',
      },
      difficulties: [
        {
          id: 'p2',
          labelFr: '6 lettres',
          shortLabel: '6 lettres',
          params: { startOrder: 5, endOrder: 10, rewardStars: 3 },
        },
      ],
    },

    // 8. writing-slate:isolated-trace
    {
      id: 'trace-a',
      toolId: 'writing-slate',
      mode: 'isolated-trace',
      enabled: true,
      labelFr: 'Calligraphie Alif-Tha',
      labelAr: 'الخَط أ',
      disciplineId: 'arabic-language',
      rewardStars: 1,
      params: {
        allowedLetterIds: 'alif,ba,ta,tha',
        descriptionFr: 'Tracés de base',
      },
      difficulties: [],
    },
    {
      id: 'trace-b',
      toolId: 'writing-slate',
      mode: 'isolated-trace',
      enabled: true,
      labelFr: 'Calligraphie Jim-Dal',
      labelAr: 'الخَط ب',
      disciplineId: 'arabic-language',
      rewardStars: 3,
      params: {
        allowedLetterIds: 'jim,ha,kha,dal',
        descriptionFr: 'Tracés avancés',
      },
      difficulties: [],
    },

    // 9. writing-slate:word-gap-trace
    {
      id: 'gap-a',
      toolId: 'writing-slate',
      mode: 'word-gap-trace',
      enabled: true,
      labelFr: 'Mot Manquant A',
      labelAr: 'إِكْمَال أ',
      disciplineId: 'arabic-language',
      rewardStars: 2,
      params: {
        allowedLetterIds: 'alif,ba,ta',
        descriptionFr: 'Compléter 3 lettres',
      },
      usesDynamicEnrichment: false,
      consumesDynamicCache: false,
      difficulties: [],
    },
    {
      id: 'gap-b',
      toolId: 'writing-slate',
      mode: 'word-gap-trace',
      enabled: true,
      labelFr: 'Mot Manquant B',
      labelAr: 'إِكْمَال ب',
      disciplineId: 'arabic-language',
      rewardStars: 4,
      params: {
        allowedLetterIds: 'jim,ha,kha,dal,ra',
        descriptionFr: 'Compléter 5 lettres',
      },
      usesDynamicEnrichment: false,
      consumesDynamicCache: false,
      difficulties: [],
    },

    // 10. creative-canvas:default
    {
      id: 'draw-a',
      toolId: 'creative-canvas',
      mode: 'default',
      enabled: true,
      labelFr: 'Dessin Libre A',
      labelAr: 'الرَّسْم أ',
      disciplineId: 'arabic-language',
      rewardStars: 1,
      params: {
        descriptionFr: 'Modèles simples',
      },
      usesDynamicEnrichment: false,
      consumesDynamicCache: false,
      difficulties: [],
    },
    {
      id: 'draw-b',
      toolId: 'creative-canvas',
      mode: 'default',
      enabled: true,
      labelFr: 'Dessin Atelier B',
      labelAr: 'الرَّسْم ب',
      disciplineId: 'arabic-language',
      rewardStars: 2,
      params: {
        descriptionFr: 'Modèles variés',
      },
      usesDynamicEnrichment: false,
      consumesDynamicCache: false,
      difficulties: [],
    },

    // 11. pronunciation-studio:letter
    {
      id: 'vocal-a',
      toolId: 'pronunciation-studio',
      mode: 'letter',
      enabled: true,
      labelFr: 'Studio Vocal A',
      labelAr: 'النُّطْق أ',
      disciplineId: 'arabic-language',
      rewardStars: 2,
      params: {
        allowedLetterIds: 'alif,ba,ta',
        descriptionFr: '3 sons faciles',
      },
      difficulties: [],
    },
    {
      id: 'vocal-b',
      toolId: 'pronunciation-studio',
      mode: 'letter',
      enabled: true,
      labelFr: 'Studio Vocal B',
      labelAr: 'النُّطْق ب',
      disciplineId: 'arabic-language',
      rewardStars: 4,
      params: {
        allowedLetterIds: 'ha,kha,ayn,ghayn,qaf',
        descriptionFr: '5 sons emphatiques',
      },
      difficulties: [],
    },

    // Disabled instance for strict unavailable verification
    {
      id: 'disabled-qcm',
      toolId: 'qcm-recognition',
      mode: 'default',
      enabled: false,
      labelFr: 'QCM Désactivé',
      labelAr: 'مُعَطَّل',
      disciplineId: 'arabic-language',
      rewardStars: 1,
      params: {},
      difficulties: [],
    },
  ];

  const existingDisciplines = (base.disciplines as Array<Record<string, unknown>>) || [];
  base.disciplines = [
    {
      ...(existingDisciplines[0] ?? {
        id: 'arabic-language',
        kind: 'language',
        labelFr: 'Arabe complet',
        labelAr: 'العربية',
        enabled: true,
      }),
      id: 'arabic-language',
      kind: 'language',
      enabled: true,
      activityIds: activities.map((a) => String(a.id)),
    },
  ];
  base.competencies = [];
  base.activities = activities;
  base.homePresentation = {
    heroTitleFr: 'Ateliers multi-instances',
    primaryCtaLabelFr: 'Écouter les lettres', primaryCtaTarget: { kind: 'activity', activityId: 'qcm-letters' },
    secondaryCtaLabelFr: 'Jeux', secondaryCtaTarget: { kind: 'category', categoryId: 'theme-games' },
  };
  base.themes = [
    {
      id: 'theme-home',
      titleFr: 'Accueil',
      dockLabelFr: 'Accueil',
      shortLabelFr: 'Accueil',
      descriptionFr: 'Accueil',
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
      id: 'theme-games',
      titleFr: 'Jeux',
      dockLabelFr: 'Jeux',
      shortLabelFr: 'Jeux',
      descriptionFr: 'Multi-instances',
      icon: 'sparkles',
      tone: 'violet',
      order: 1,
      activityIds: ['qcm-letters', 'qcm-syllables'],
      enabled: true,
      showOnHome: true,
      showInNav: true,
      target: { kind: 'section', section: 'games' },
    },
  ];

  return base;
}

async function runAll() {
  console.log('\n=== Suite ALIF-TOOLS-03 — Multi-instance (9 outils) & Capacité cache ===\n');

  await test('1. Validation & routage multi-instance des 14 couples (toolId, mode)', () => {
    assertEqual(Object.keys(TOOL_UI_BINDINGS).length, 14, '14 bindings dans TOOL_UI_BINDINGS');
    assertEqual(TOOL_UI_BINDINGS['writing-slate:practice'].routeTargetId, 'calligraphy', 'Route de l’ardoise générique');
    assertEqual(TOOL_UI_BINDINGS['pronunciation-studio:practice'].routeTargetId, 'vocal', 'Route du studio générique');
    for (const binding of Object.values(TOOL_UI_BINDINGS)) {
      assertEqual(
        binding.routingSupport,
        'multi-instance',
        `${binding.toolId}:${binding.mode} doit être multi-instance`
      );
    }

    const customJson = buildAllToolsMultiInstanceCurriculumJson();
    const validated = validateCurriculum(customJson);
    assert(validated.valid && validated.curriculum, 'Fixture multi-instance valide');
    const curr = validated.curriculum;

    const pairsToCheck = [
      ['num-a', 'section', 'numbers'],
      ['num-b', 'section', 'numbers'],
      ['lex-voyelles', 'section', 'alphabet'],
      ['lex-solaires', 'section', 'alphabet'],
      ['qcm-letters', 'game', 'letter-hunt'],
      ['qcm-syllables', 'game', 'letter-hunt'],
      ['tiles-short', 'game', 'word-builder'],
      ['tiles-challenge', 'game', 'word-builder'],
      ['mem-mini', 'game', 'memory'],
      ['mem-grand', 'game', 'memory'],
      ['chest-a', 'game', 'treasure-chest'],
      ['chest-b', 'game', 'treasure-chest'],
      ['order-debut', 'game', 'alphabet-order'],
      ['order-milieu', 'game', 'alphabet-order'],
      ['trace-a', 'game', 'calligraphy'],
      ['trace-b', 'game', 'calligraphy'],
      ['gap-a', 'game', 'draw-word'],
      ['gap-b', 'game', 'draw-word'],
      ['draw-a', 'section', 'draw'],
      ['draw-b', 'section', 'draw'],
      ['vocal-a', 'section', 'vocal'],
      ['vocal-b', 'section', 'vocal'],
    ] as const;

    for (const [actId, expectedKind, expectedTarget] of pairsToCheck) {
      const res = resolveActivityLaunchTarget(curr, actId);
      assert(res.ok, `${actId} doit résoudre`);
      assertEqual(res.routeKind, expectedKind, `${actId} routeKind`);
      assertEqual(res.routeTargetId, expectedTarget, `${actId} routeTargetId`);
    }

    const disabledLaunch = resolveActivityLaunchTarget(curr, 'disabled-qcm');
    assert(!disabledLaunch.ok && disabledLaunch.code === 'INSTANCE_DISABLED', 'Rejet strict instance désactivée');
  });

  await test('2. Rendu isolé multi-instance des 8 outils nouvellement généralisés & rejet strict sans repli silencieux', () => {
    const customJson = buildAllToolsMultiInstanceCurriculumJson();
    const mgr = createCurriculumManager({ '1P': raw1pCurriculum, '2P': raw2pCurriculum, '3P': customJson });
    const curr = mgr.resolveCurriculum('3P').curriculum;

    // lexical-explorer
    const lexA = renderInCurriculum('3P', mgr, React.createElement(AlphabetExplorer, { activityId: 'lex-voyelles', onPracticeTrace: () => {} }));
    const lexB = renderInCurriculum('3P', mgr, React.createElement(AlphabetExplorer, { activityId: 'lex-solaires', onPracticeTrace: () => {} }));
    assert(lexA.includes('Abécédaire Court (4 lettres)') && lexA.includes('1/4'), 'lex-voyelles isolé');
    assert(lexB.includes('Abécédaire Étendu (8 lettres)') && lexB.includes('1/8'), 'lex-solaires isolé');

    // qcm-recognition (both modes)
    const qcmA = renderInCurriculum('3P', mgr, React.createElement(LetterHuntGame, { activityId: 'qcm-letters', onBack: () => {} }));
    const qcmB = renderInCurriculum('3P', mgr, React.createElement(LetterHuntGame, { activityId: 'qcm-syllables', onBack: () => {} }));
    assert(qcmA.includes('Chasse Lettres A') && qcmA.includes('1/4'), 'qcm-letters isolé');
    assert(qcmB.includes('Chasse Syllabes B') && qcmB.includes('1/7'), 'qcm-syllables isolé');

    // tile-assembly
    const tilesA = renderInCurriculum('3P', mgr, React.createElement(WordBuilderGame, { activityId: 'tiles-short', onBack: () => {} }));
    const tilesB = renderInCurriculum('3P', mgr, React.createElement(WordBuilderGame, { activityId: 'tiles-challenge', onBack: () => {} }));
    assert(tilesA.includes('Mots Courts (2-3 lettres)') && tilesA.includes('1/4'), 'tiles-short isolé');
    assert(tilesB.includes('Mots Défi (2-5 lettres)') && tilesB.includes('1/6'), 'tiles-challenge isolé');

    // pair-matching:memory-flip
    const memA = renderInCurriculum('3P', mgr, React.createElement(MemoryPairsGame, { activityId: 'mem-mini', onBack: () => {} }));
    const memB = renderInCurriculum('3P', mgr, React.createElement(MemoryPairsGame, { activityId: 'mem-grand', onBack: () => {} }));
    assert(memA.includes('Mémo Mini (4 paires)') && memA.includes('0/4'), 'mem-mini isolé');
    assert(memB.includes('Mémo Grand (6 paires)') && memB.includes('0/6'), 'mem-grand isolé');

    // pair-matching:drag-and-drop
    const chestA = renderInCurriculum('3P', mgr, React.createElement(TreasureChestView, { activityId: 'chest-a', onBack: () => {} }));
    const chestB = renderInCurriculum('3P', mgr, React.createElement(TreasureChestView, { activityId: 'chest-b', onBack: () => {} }));
    assert(chestA.includes('Coffre Découverte') && chestA.includes('0 / 4'), 'chest-a isolé');
    assert(chestB.includes('Coffre Champion') && chestB.includes('0 / 8'), 'chest-b isolé');

    // sequence-ordering
    const seqA = renderInCurriculum('3P', mgr, React.createElement(AlphabetOrderGame, { activityId: 'order-debut', onBack: () => {} }));
    const seqB = renderInCurriculum('3P', mgr, React.createElement(AlphabetOrderGame, { activityId: 'order-milieu', onBack: () => {} }));
    assert(seqA.includes('Ordre Début Alphabet') && seqA.includes('/4'), 'order-debut isolé');
    assert(seqB.includes('Ordre Milieu Alphabet') && seqB.includes('/6'), 'order-milieu isolé');

    // writing-slate:isolated-trace
    const traceA = renderInCurriculum('3P', mgr, React.createElement(CalligraphyTraceGame, { activityId: 'trace-a', onBack: () => {} }));
    const traceB = renderInCurriculum('3P', mgr, React.createElement(CalligraphyTraceGame, { activityId: 'trace-b', onBack: () => {} }));
    assert(traceA.includes('Calligraphie Alif-Tha') && traceA.includes('1/4'), 'trace-a isolé');
    assert(traceB.includes('Calligraphie Jim-Dal') && traceB.includes('1/4') && traceB.includes('Jim'), 'trace-b isolé');

    // writing-slate:word-gap-trace
    const gapA = renderInCurriculum('3P', mgr, React.createElement(DrawMissingLetterGame, { activityId: 'gap-a', onBack: () => {} }));
    const gapB = renderInCurriculum('3P', mgr, React.createElement(DrawMissingLetterGame, { activityId: 'gap-b', onBack: () => {} }));
    assert(gapA.includes('Mot Manquant A') && gapA.includes('1/3'), 'gap-a isolé');
    assert(gapB.includes('Mot Manquant B') && gapB.includes('1/5'), 'gap-b isolé');

    // creative-canvas
    const drawA = renderInCurriculum('3P', mgr, React.createElement(DrawAnimalsView, { activityId: 'draw-a' }));
    const drawB = renderInCurriculum('3P', mgr, React.createElement(DrawAnimalsView, { activityId: 'draw-b' }));
    assert(drawA.includes('Dessin Libre A') && drawA.includes('Modèles simples'), 'draw-a isolé');
    assert(drawB.includes('Dessin Atelier B') && drawB.includes('Modèles variés'), 'draw-b isolé');

    // pronunciation-studio
    const vocalA = renderInCurriculum('3P', mgr, React.createElement(TestVocalView, { activityId: 'vocal-a' }));
    const vocalB = renderInCurriculum('3P', mgr, React.createElement(TestVocalView, { activityId: 'vocal-b' }));
    assert(vocalA.includes('Studio Vocal A') && vocalA.includes('1/3'), 'vocal-a isolé');
    assert(vocalB.includes('Studio Vocal B') && vocalB.includes('1/5'), 'vocal-b isolé');

    // Mode mismatch & missing instance strict rejection across all engines
    const mismatchCases: Array<[string, React.ReactElement]> = [
      ['lexical missing', React.createElement(AlphabetExplorer, { activityId: 'missing-id', onPracticeTrace: () => {} })],
      ['qcm disabled', React.createElement(LetterHuntGame, { activityId: 'disabled-qcm', onBack: () => {} })],
      ['word-builder wrong tool', React.createElement(WordBuilderGame, { activityId: 'qcm-letters', onBack: () => {} })],
      ['memory wrong mode', React.createElement(MemoryPairsGame, { activityId: 'chest-a', onBack: () => {} })],
      ['treasure wrong mode', React.createElement(TreasureChestView, { activityId: 'mem-mini', onBack: () => {} })],
      ['order wrong tool', React.createElement(AlphabetOrderGame, { activityId: 'lex-voyelles', onBack: () => {} })],
      ['calligraphy wrong mode', React.createElement(CalligraphyTraceGame, { activityId: 'gap-a', onBack: () => {} })],
      ['draw-missing wrong mode', React.createElement(DrawMissingLetterGame, { activityId: 'trace-a', onBack: () => {} })],
      ['draw missing', React.createElement(DrawAnimalsView, { activityId: 'missing-draw' })],
      ['vocal wrong tool', React.createElement(TestVocalView, { activityId: 'draw-a' })],
    ];

    for (const [label, el] of mismatchCases) {
      const html = renderInCurriculum('3P', mgr, el);
      assert(html.includes('Activité indisponible'), `${label} doit afficher "Activité indisponible" sans repli silencieux`);
    }

    // Verify expectedMode rejection at resolver level too
    const wrongModeRes = resolveToolInstanceConfig(curr, 'gap-a', {
      expectedToolId: 'writing-slate',
      expectedMode: 'isolated-trace',
    });
    assert(!wrongModeRes.ok && wrongModeRes.code === 'UNSUPPORTED_MODE', 'Rejet strict UNSUPPORTED_MODE');
  });

  await test('3. MiniGamesHub expose automatiquement toutes les instances multi-outils et préserve 1P/2P', () => {
    const customJson = buildAllToolsMultiInstanceCurriculumJson();
    const mgr = createCurriculumManager({ '1P': raw1pCurriculum, '2P': raw2pCurriculum, '3P': customJson });

    const hub3p = renderInCurriculum(
      '3P',
      mgr,
      React.createElement(MiniGamesHub, {
        onStartGame: () => {},
        onNavigate: () => {},
        onStartActivity: () => {},
      })
    );
    for (const expectedTitle of [
      'Nombres A (0-10)',
      'Nombres B (10-30)',
      'Abécédaire Court (4 lettres)',
      'Abécédaire Étendu (8 lettres)',
      'Chasse Lettres A',
      'Chasse Syllabes B',
      'Mots Courts (2-3 lettres)',
      'Mots Défi (2-5 lettres)',
      'Mémo Mini (4 paires)',
      'Mémo Grand (6 paires)',
      'Coffre Découverte',
      'Coffre Champion',
      'Ordre Début Alphabet',
      'Ordre Milieu Alphabet',
      'Calligraphie Alif-Tha',
      'Calligraphie Jim-Dal',
      'Mot Manquant A',
      'Mot Manquant B',
      'Dessin Libre A',
      'Dessin Atelier B',
      'Studio Vocal A',
      'Studio Vocal B',
    ]) {
      assert(hub3p.includes(expectedTitle), `MiniGamesHub 3P doit exposer "${expectedTitle}"`);
    }
    assert(!hub3p.includes('QCM Désactivé'), 'Instance désactivée absente du Hub');

    const hub1p = renderInCurriculum(
      '1P',
      mgr,
      React.createElement(MiniGamesHub, {
        onStartGame: () => {},
        onNavigate: () => {},
        onStartActivity: () => {},
      })
    );
    assert(hub1p.includes('Grand Défi') && hub1p.includes('Chasse aux Lettres'), 'Hub 1P intact');
    assert(!hub1p.includes('Abécédaire de Base'), 'Hub 1P ne duplique pas les ateliers du dock');
  });

  await test('4. Capacité cache dynamique par défaut = 100 Mo, presets (50 Mo..1 Go) et persistance localStorage', async () => {
    assertEqual(DEFAULT_DYNAMIC_CACHE_MAX_BYTES, 100 * 1024 * 1024, 'Défaut = 100 Mo');
    assertEqual(getDynamicCacheMaxBytes(), 100 * 1024 * 1024, 'Valeur initiale = 100 Mo');
    assertEqual(
      DYNAMIC_CACHE_CAPACITY_PRESETS.map((p) => p.label).join(','),
      '50 Mo,100 Mo,250 Mo,500 Mo,1 Go',
      'Presets attendus'
    );

    const lsMap = new Map<string, string>();
    const prevWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window: unknown }).window = {
      localStorage: {
        getItem: (k: string) => (lsMap.has(k) ? lsMap.get(k)! : null),
        setItem: (k: string, v: string) => lsMap.set(k, v),
        removeItem: (k: string) => lsMap.delete(k),
      },
    };

    try {
      await setDynamicCacheMaxBytes(250 * 1024 * 1024);
      assertEqual(getDynamicCacheMaxBytes(), 250 * 1024 * 1024, 'Preset 250 Mo appliqué');
      assertEqual(lsMap.get(MAX_BYTES_STORAGE_KEY), String(250 * 1024 * 1024), 'Persisté dans localStorage');

      await setDynamicCacheMaxBytes(1024 * 1024 * 1024);
      assertEqual(getDynamicCacheMaxBytes(), 1024 * 1024 * 1024, 'Preset 1 Go appliqué');
    } finally {
      (globalThis as { window?: unknown }).window = prevWindow;
      await setDynamicCacheMaxBytes(DEFAULT_DYNAMIC_CACHE_MAX_BYTES);
    }
  });

  await test('5. Suppression des plafonds de comptage (120 mots / 120 SVG / 80 audios) — seule la taille en octets limite', async () => {
    await clearDynamicCache({ clearServerCache: false, reason: 'test-no-count-limits' });
    configureDynamicCache({ maxTotalBytes: 20 * 1024 * 1024 });

    const outlineSample = {
      paths: ['M24 48 L180 220 Z'],
      circles: [{ cx: 105, cy: 140, r: 24 }],
    };
    const fakeWav = new ArrayBuffer(128);

    // Build 135 distinct synthetic Arabic words (>120 words, >120 SVGs, >80 audios)
    const lettersPool = ARABIC_LETTERS.slice(0, 15);
    const consonantPool = ARABIC_LETTERS.slice(1, 21); // non-alif consonants with unique normalized keys
    const totalToInsert = 135;
    for (let i = 0; i < totalToInsert; i++) {
      const letter = lettersPool[i % lettersPool.length];
      const a = consonantPool[i % 20].letter;
      const b = consonantPool[Math.floor(i / 20) % 20].letter;
      const c = consonantPool[(i * 3 + 5) % 20].letter;
      const arabicWord = `${letter.letter}َ${a}ِ${b}ُ${c}`;
      const w = await putCachedDynamicWord({
        letterId: letter.id,
        arabicWord,
        french: `Mot ${i}`,
      });
      assert(w !== null, `Mot #${i} (>120) doit être enregistré`);

      const s = await putCachedDynamicSvg({
        arabicWord,
        french: `Mot ${i}`,
        outline: outlineSample,
      });
      assert(s !== null, `SVG #${i} (>120) doit être enregistré`);

      if (i < 95) {
        const au = await putCachedDynamicAudio({
          arabicWord,
          audioBuffer: fakeWav,
          mimeType: 'audio/wav',
        });
        assert(au !== null, `Audio #${i} (>80) doit être enregistré`);
      }
    }

    const stats = await getDynamicCacheStats();
    assertEqual(stats.wordCount, 135, '135 mots enregistrés (>120)');
    assertEqual(stats.svgCount, 135, '135 SVG enregistrés (>120)');
    assertEqual(stats.audioCount, 95, '95 audios enregistrés (>80)');
    assertEqual(stats.limitReached, false, 'Aucune limite déclenchée tant que maxTotalBytes non atteint');
  });

  await test('6. Saturation par taille en octets, conservation sans suppression à la baisse et reprise auto à la hausse', async () => {
    await clearDynamicCache({ clearServerCache: false, reason: 'test-byte-limit-resume' });
    setAudioMode('gemini-live');

    const letter = ARABIC_LETTERS[0];
    const smallAudio = new ArrayBuffer(200);
    configureDynamicCache({ maxTotalBytes: 100 * 1024 * 1024 });

    const w1 = await putCachedDynamicWord({ letterId: letter.id, arabicWord: 'بَيْت', french: 'Maison' });
    const a1 = await putCachedDynamicAudio({ arabicWord: 'بَيْت', audioBuffer: smallAudio });
    assert(w1 && a1, 'Entrées initiales enregistrées');

    const statsAfterInit = await getDynamicCacheStats();
    const initialBytes = statsAfterInit.totalBytes;
    assert(initialBytes > 200, 'Taille logique calculée sur les données dynamiques');

    // Lower cap BELOW existing size -> zero items deleted & writes blocked
    await setDynamicCacheMaxBytes(Math.max(64, initialBytes - 100));
    const statsAfterLower = await getDynamicCacheStats();
    assertEqual(statsAfterLower.wordCount, 1, 'Aucun mot supprimé après réduction de capacité');
    assertEqual(statsAfterLower.audioCount, 1, 'Aucun audio supprimé après réduction de capacité');
    assertEqual(statsAfterLower.configuredLimitReached, true, 'Capacité configurée atteinte');
    assertEqual(statsAfterLower.limitReached, true, 'Enrichissement bloqué');

    // Attempt write while saturated -> blocked without deleting existing items
    const blockedWord = await putCachedDynamicWord({ letterId: letter.id, arabicWord: 'قَلَم', french: 'Crayon' });
    assertEqual(blockedWord, null, 'Nouvelle écriture refusée quand saturé');
    assertEqual((await getDynamicCacheStats()).wordCount, 1, 'Données existantes intactes');

    // Verify 0 Gemini API calls when saturated
    let wordApiCalls = 0;
    let svgApiCalls = 0;
    let audioApiCalls = 0;
    setDynamicEnrichmentTestHooks({
      isBackendReady: () => true,
      isTextServiceAvailable: () => true,
      isAudioServiceAvailable: () => true,
      generateWordBatch: async () => {
        wordApiCalls += 1;
        return {
          words: [{ arabicWord: 'مِظَلَّةُ', french: 'Parapluie dynamique' }],
          rejectedCount: 0,
          modelUsed: 'mock',
          durationMs: 1,
        };
      },
      generateSvg: async () => {
        svgApiCalls += 1;
        return { paths: ['M40 60 H160 V220 H40 Z'] };
      },
      generateAudio: async () => {
        audioApiCalls += 1;
        return {
          audioBase64: Buffer.from(new Uint8Array(128).fill(7)).toString('base64'),
          mimeType: 'audio/wav',
          voice: 'Kore',
          source: 'gemini-tts-https',
          modelUsed: 'mock',
        };
      },
    });

    try {
      requestLetterEnrichment(letter, BASE_MANIFEST, { forceBatch: true });
      await waitForEnrichmentIdle(1500);
      assertEqual(wordApiCalls, 0, '0 appel Gemini mots quand cache saturé');
      assertEqual(svgApiCalls, 0, '0 appel Gemini SVG quand cache saturé');
      assertEqual(audioApiCalls, 0, '0 appel Gemini audio quand cache saturé');
      assertEqual(getEnrichmentStatus().label, 'capacité atteinte', 'Statut UI distingue capacité atteinte');

      // Raise capacity -> automatic background enrichment resumption WITHOUT restart!
      await setDynamicCacheMaxBytes(250 * 1024 * 1024);
      await waitForEnrichmentIdle(2500);

      assert(wordApiCalls >= 1, 'Reprise automatique des appels après augmentation de capacité');
      const statsAfterResume = await getDynamicCacheStats();
      assertEqual(statsAfterResume.limitReached, false, 'Verrou de capacité levé après hausse');
      assert(statsAfterResume.wordCount >= 2, 'Nouveaux mots persistés après reprise automatique');
    } finally {
      resetEnrichmentQueue('test-cleanup');
      setDynamicEnrichmentTestHooks(null);
      setAudioMode('mp3');
    }
  });

  await test('7. QuotaExceededError capturé proprement sans crash ni suppression (physicalQuotaReached)', async () => {
    await clearDynamicCache({ clearServerCache: false, reason: 'test-quota-exceeded' });
    await setDynamicCacheMaxBytes(100 * 1024 * 1024);

    const keepWord = await putCachedDynamicWord({
      letterId: 'ba',
      arabicWord: 'بَاب',
      french: 'Porte',
    });
    assert(keepWord !== null, 'Donnée initiale présente avant QuotaExceededError');

    setDynamicCacheTestHooks({
      onBeforePut: () => {
        const err = new Error('Storage quota exceeded') as Error & { name: string; code: number };
        err.name = 'QuotaExceededError';
        err.code = 22;
        throw err;
      },
    });

    try {
      const failedWrite = await putCachedDynamicWord({
        letterId: 'ba',
        arabicWord: 'بَحْر',
        french: 'Mer',
      });
      assertEqual(failedWrite, null, 'putCachedDynamicWord retourne null sans crash sur QuotaExceededError');

      const state = getDynamicCacheLimitState();
      assertEqual(state.limitReached, true, 'limitReached actif');
      assertEqual(state.physicalQuotaReached, true, 'physicalQuotaReached activé');
      assert(
        state.reason?.includes('physique') ?? false,
        'Raison distingue la capacité physique insuffisante'
      );
      assertEqual(state.wordCount, 1, 'Aucune donnée existante supprimée lors du QuotaExceededError');
    } finally {
      setDynamicCacheTestHooks(null);
      await clearDynamicCache({ clearServerCache: false, reason: 'test-quota-cleanup' });
    }
  });

  await test('8. estimateBrowserStorageCapacity & intégrité finale 1P/2P (0 appel réseau)', async () => {
    const unsupportedEst = await estimateBrowserStorageCapacity();
    assertEqual(unsupportedEst.supported, false, 'Fallback propre si navigator.storage absent');

    const prevNav = globalThis.navigator;
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        ...prevNav,
        storage: {
          estimate: async () => ({ usage: 1024 * 1024, quota: 512 * 1024 * 1024 }),
        },
      },
    });
    try {
      const est = await estimateBrowserStorageCapacity();
      assertEqual(est.supported, true, 'Estimation navigateur détectée');
      assertEqual(est.usageBytes, 1024 * 1024, 'Usage rapporté correctement');
      assertEqual(est.quotaBytes, 512 * 1024 * 1024, 'Quota rapporté correctement');
    } finally {
      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: prevNav,
      });
    }

    assertEqual(fetchCallCount, 0, '0 appel réseau en mode hors ligne');
  });

  globalThis.fetch = originalFetch;

  const passed = results.filter((r) => r.passed).length;
  const failed = results.length - passed;
  console.log(`\nRésumé ALIF-TOOLS-03 : ${passed}/${results.length} scénario(s) validé(s).`);

  if (failed > 0) {
    process.exit(1);
  }
}

void runAll();

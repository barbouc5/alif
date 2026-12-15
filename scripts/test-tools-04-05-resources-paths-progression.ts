/**
 * Automated Qualification Suite for ALIF-TOOLS-04 & ALIF-TOOLS-05:
 * - Common Pedagogical Library (`letter | syllable | word | sentence | number | text` placeholder)
 * - Strict Tool × Content × Exercise compatibility matrix (zero silent fallback)
 * - Shared reusable `resourceSets` driving multiple pedagogical tools from one pool
 * - Declarative thematic `learningPaths` validation, resolution, launch & resume
 * - Non-destructive `StoredProgressV2.pedagogical` bucket, level/instance isolation, bounded LRU & dedupe
 * - Honest competency evaluation (creative/tracing protection, vocal technical error protection,
 *   unimplemented/`not_evaluated` handling, JSON `masteryCriteria` thresholds)
 * - Complete independence from `dynamicCacheService` (0 Gemini calls, offline `ALIF-TUTOR` snapshot)
 * - 1P & 2P non-regression and SSR smoke across ProgressionOverviewModal & LearningPathsModal
 *
 * Run with: npx tsx scripts/test-tools-04-05-resources-paths-progression.ts
 */

import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import raw1pCurriculum from '../src/curriculum/levels/1p/curriculum.json';
import raw2pCurriculum from '../src/curriculum/levels/2p/curriculum.json';
import { ProgressionOverviewModal } from '../src/components/ProgressionOverviewModal';
import { LearningPathsModal } from '../src/components/LearningPathsModal';
import { ProgressProvider } from '../src/context/ProgressContext';
import {
  PROGRESS_SCHEMA_VERSION,
  PROGRESS_STORAGE_KEY_V1,
  PROGRESS_STORAGE_KEY_V2,
  type StorageAdapter,
  applyCompletePathStep,
  applyRecordPedagogicalEvent,
  applyResetPathProgress,
  createDefaultStoredProgressV2,
  getLevelProgress,
  loadOrMigrateProgress,
  saveStoredProgressV2,
} from '../src/context/progressStorage';
import { CurriculumProvider } from '../src/curriculum/CurriculumContext';
import { createCurriculumManager } from '../src/curriculum/curriculumRegistry';
import { resolveCurriculumResources } from '../src/curriculum/curriculumResourceLoader';
import { validateCurriculum } from '../src/curriculum/curriculumValidator';
import { resolveToolInstanceConfig } from '../src/curriculum/activityConfig';
import { resolveNumbersInstanceConfig } from '../src/curriculum/numbersConfig';
import {
  resolveCurriculumLearningPaths,
  resolveLearningPathStepById,
} from '../src/curriculum/learningPaths';
import {
  TOOL_CONTENT_COMPATIBILITY,
  type TextResourcePlaceholder,
  buildCommonPedagogicalLibrary,
  resolveResourceSet,
  validateActivityResourceCompatibility,
} from '../src/curriculum/pedagogicalResources';
import {
  MAX_RECENT_DEDUPE_KEYS,
  MAX_TRACKED_RESOURCES_PER_LEVEL,
  applyPedagogicalEvent,
  computeCompetencyProgressReport,
  createEmptyLevelPedagogicalProgress,
} from '../src/curriculum/progressionService';
import {
  buildTutorPedagogicalSnapshot,
  formatCompetencyStatusLineFr,
} from '../src/curriculum/tutorConsultationService';
import type { AudioManifest } from '../src/utils/audioInventory';
import { mergeAudioManifests } from '../src/utils/audioCatalog';
import {
  clearDynamicCache,
  configureDynamicCache,
  putCachedDynamicAudio,
  putCachedDynamicSvg,
  putCachedDynamicWord,
} from '../src/utils/dynamicCacheService';

const ROOT_DIR = path.resolve(process.cwd());
const BASE_MANIFEST = JSON.parse(
  fs.readFileSync(path.resolve(ROOT_DIR, 'public/audio/manifest.json'), 'utf8')
) as AudioManifest;
const P1_MANIFEST = JSON.parse(
  fs.readFileSync(path.resolve(ROOT_DIR, 'public/audio/p1-manifest.json'), 'utf8')
) as AudioManifest;
const MERGED_MANIFEST = mergeAudioManifests(BASE_MANIFEST, [P1_MANIFEST]);

let fetchCallCount = 0;
globalThis.fetch = (async () => {
  fetchCallCount += 1;
  throw new Error('Unexpected network fetch during offline ALIF-TOOLS-04-05 suite!');
}) as typeof fetch;

interface TestResult {
  readonly name: string;
  readonly passed: boolean;
  readonly error?: string;
}

const results: TestResult[] = [];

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

function createMemoryStorage(initial: Record<string, string> = {}): StorageAdapter & {
  dump: () => Record<string, string>;
} {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem(key: string): string | null {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string): void {
      map.set(key, String(value));
    },
    removeItem(key: string): void {
      map.delete(key);
    },
    dump(): Record<string, string> {
      return Object.fromEntries(map.entries());
    },
  };
}

function makeFixture3P() {
  const clone = JSON.parse(JSON.stringify(raw2pCurriculum)) as Record<string, unknown>;
  delete clone.annualPlan;
  clone.metadata = {
    ...(clone.metadata as Record<string, unknown>),
    id: '3P',
    code: '3P',
    labelFr: '3e Primaire (Fixture Test)',
    order: 3,
    status: 'active',
  };

  clone.resourceSets = [
    {
      id: 'set-colors-core',
      labelFr: 'Couleurs du programme',
      contentType: 'word',
      categories: ['colors'],
      minWordLetters: 2,
      maxWordLetters: 8,
      requireAudio: true,
      requireVisual: true,
      dynamicPolicy: { includeDynamic: true, consumesDynamicCache: true },
    },
    {
      id: 'set-letters-dotted',
      labelFr: 'Lettres ciblées',
      contentType: 'letter',
      itemIds: ['ba', 'ta', 'tha', 'nun', 'ya'],
    },
    {
      id: 'set-numbers-0-10',
      labelFr: 'Nombres 0 à 10',
      contentType: 'number',
      itemIds: ['num:0', 'num:1', 'num:2', 'num:3', 'num:4', 'num:5', 'num:6', 'num:7', 'num:8', 'num:9', 'num:10'],
      requireAudio: true,
    },
  ];

  const activities = (clone.activities as Array<Record<string, unknown>>).slice();
  const findAct = (id: string) => activities.find((a) => a.id === id)!;

  // Drive multiple tools from the SAME shared resourceSet `set-colors-core`
  findAct('alphabet').resourceSetId = 'set-colors-core';
  findAct('word-builder').resourceSetId = 'set-colors-core';
  findAct('memory').resourceSetId = 'set-colors-core';
  findAct('treasure-chest').resourceSetId = 'set-colors-core';
  findAct('draw-animals').resourceSetId = 'set-colors-core';

  // Add a second independent tile-assembly instance sharing the same resourceSet
  activities.push({
    id: 'word-builder-colors',
    toolId: 'tile-assembly',
    mode: 'default',
    labelFr: 'Atelier Mots Couleurs',
    enabled: true,
    order: 25,
    difficulty: 'medium',
    resourceSetId: 'set-colors-core',
    params: {
      questionsPerSession: 4,
      minWordLetters: 2,
      maxWordLetters: 8,
      rewardStars: 3,
      completionBonusStars: 4,
    },
    difficulties: [
      { id: 'easy', labelFr: 'Sans piège', shortLabel: 'Facile', params: { includeDistractors: false, distractorCount: 0 } },
      { id: 'medium', labelFr: 'Avec pièges', shortLabel: 'Moyen', params: { includeDistractors: true, distractorCount: 3 } },
    ],
  });

  // Bind numbers instance to `set-numbers-0-10`
  findAct('numbers').resourceSetId = 'set-numbers-0-10';
  findAct('numbers').difficulties = [
    {
      id: 'discovery-0-10',
      labelFr: 'Nombres 0 à 10',
      rangeLabelFr: '0–10',
      params: { min: 0, max: 10, choicesCount: 4, rewardStars: 2 },
    },
  ];
  findAct('numbers').defaultDifficultyId = 'discovery-0-10';

  // Bind vocal instance to `set-letters-dotted`
  findAct('vocal').resourceSetId = 'set-letters-dotted';

  clone.activities = activities;

  clone.objectives = [
    { id: 'obj-lexical', titleFr: 'Lexique thématique et décodage' },
    { id: 'obj-grapho', titleFr: 'Graphisme et dessin guidé' },
    { id: 'obj-vocal', titleFr: 'Prononciation orale' },
    { id: 'obj-explore', titleFr: 'Exploration libre' },
    { id: 'obj-future', titleFr: 'Compétence future non outillée' },
  ];

  clone.competencies = [
    {
      id: 'comp-colors-words',
      labelFr: 'Lire et assembler les mots de couleurs',
      objectiveId: 'obj-lexical',
      implemented: true,
      activityIds: ['word-builder-colors', 'memory'],
      masteryCriteria: {
        minSessions: 2,
        minExercises: 4,
        minSuccessRate: 0.75,
        minFirstTryRate: 0.5,
        requiresMeasurableEvaluation: true,
      },
    },
    {
      id: 'comp-creative-drawing',
      labelFr: 'Dessiner et tracer les lettres',
      objectiveId: 'obj-grapho',
      implemented: true,
      activityIds: ['draw-animals', 'calligraphy'],
      masteryCriteria: {
        minSessions: 1,
        minExercises: 2,
        minSuccessRate: 0.8,
        requiresMeasurableEvaluation: true,
      },
    },
    {
      id: 'comp-vocal-letters',
      labelFr: 'Prononcer les lettres ciblées',
      objectiveId: 'obj-vocal',
      implemented: true,
      activityIds: ['vocal'],
      masteryCriteria: {
        minSessions: 1,
        minExercises: 2,
        minSuccessRate: 0.75,
        requiresMeasurableEvaluation: true,
      },
    },
    {
      id: 'comp-no-criteria',
      labelFr: 'Exploration sans seuil chiffré',
      objectiveId: 'obj-explore',
      implemented: true,
      activityIds: ['alphabet'],
    },
    {
      id: 'comp-future-dictation',
      labelFr: 'Dictée complète (non implémentée)',
      objectiveId: 'obj-future',
      implemented: false,
      activityIds: [],
    },
  ];

  clone.learningPaths = [
    {
      id: 'path-colors',
      labelFr: 'Parcours Couleurs & Mots',
      descriptionFr: 'Découvrir, assembler et mémoriser les couleurs en arabe',
      enabled: true,
      order: 1,
      competencyIds: ['comp-colors-words'],
      steps: [
        {
          id: 'step-explore-colors',
          labelFr: 'Découvrir les couleurs',
          activityId: 'alphabet',
        },
        {
          id: 'step-build-colors',
          labelFr: 'Assembler les mots couleurs',
          activityId: 'word-builder-colors',
          difficultyId: 'medium',
        },
        {
          id: 'step-memory-colors',
          labelFr: 'Mémo des couleurs',
          activityId: 'memory',
          optional: true,
        },
      ],
    },
  ];

  return clone;
}

async function runSuite() {
  console.log('\n=== ALIF-TOOLS-04 & ALIF-TOOLS-05 — Qualification Complète ===\n');

  const val1p = validateCurriculum(raw1pCurriculum);
  const val2p = validateCurriculum(raw2pCurriculum);
  assert.strictEqual(val1p.valid, true, '1P curriculum must remain valid');
  assert.strictEqual(val2p.valid, true, '2P curriculum must remain valid');
  const curr1p = val1p.curriculum!;
  const curr2p = val2p.curriculum!;
  const res1p = resolveCurriculumResources(curr1p, MERGED_MANIFEST);
  const res2p = resolveCurriculumResources(curr2p, MERGED_MANIFEST);

  // 1. 1P & 2P non-regression without resourceSets / learningPaths
  await test('1. Non-régression 1P et 2P sans resourceSets ni learningPaths', () => {
    assert.strictEqual(curr1p.resourceSets, undefined);
    assert.strictEqual(curr1p.learningPaths, undefined);
    assert.strictEqual(curr2p.resourceSets, undefined);
    assert.strictEqual(curr2p.learningPaths, undefined);
    assert.strictEqual(resolveCurriculumLearningPaths(curr1p).length, 0);
    assert.strictEqual(resolveCurriculumLearningPaths(curr2p).length, 0);
    const snap1p = buildTutorPedagogicalSnapshot(curr1p, res1p, undefined);
    assert.strictEqual(snap1p.learningPaths.length, 0);
    assert.strictEqual(snap1p.sharedLibrarySummary.resourceSetIds.length, 0);
  });

  // 2. Common library unifies all 6 contentTypes & preserves harakat
  await test('2. Bibliothèque commune unifiée (6 types dont text placeholder) sans écraser les harakat', () => {
    const lib2p = buildCommonPedagogicalLibrary(res2p, 'ar');
    assert.strictEqual(lib2p.letters.length, 28, '28 lettres');
    assert.strictEqual(lib2p.syllables.length, 84, '84 syllabes voyellées (28x3)');
    assert.ok(lib2p.words.length >= 140, `Mots unifiés attendus >= 140, reçu ${lib2p.words.length}`);
    assert.strictEqual(lib2p.numbers.length, 101, '101 nombres (0..100)');
    assert.strictEqual(lib2p.sentences.length, 0, 'Aucune phrase sans sentencePackRefs');

    // Harakat preservation check (distinct vocalized variants keep distinct IDs)
    const distinctIds = new Set(lib2p.words.map((w) => w.id));
    assert.strictEqual(distinctIds.size, lib2p.words.length);

    // `text` placeholder contract shape check
    const placeholderText: TextResourcePlaceholder = {
      id: 'txt:story-1',
      contentType: 'text',
      languageId: 'ar',
      titleFr: 'Petit récit (futur)',
      contentText: 'ذَهَبَ الوَلَدُ إِلَى المَدْرَسَةِ.',
      categories: ['stories'],
    };
    assert.strictEqual(placeholderText.contentType, 'text');
    assert.ok(!Object.values(TOOL_CONTENT_COMPATIBILITY).some((s) => s.supportedContentTypes.includes('text')));
  });

  // 3. One shared resourceSet driving multiple tools cleanly
  await test('3. Un même resourceSet alimente plusieurs outils sans duplication', () => {
    const raw3p = makeFixture3P();
    const val3p = validateCurriculum(raw3p);
    assert.strictEqual(val3p.valid, true, `3P fixture invalide: ${JSON.stringify(val3p.issues)}`);
    const curr3p = val3p.curriculum!;
    const res3p = resolveCurriculumResources(curr3p, MERGED_MANIFEST);

    const alpha = resolveToolInstanceConfig(curr3p, 'alphabet', { resources: res3p, expectedToolId: 'lexical-explorer' });
    const wbColors = resolveToolInstanceConfig(curr3p, 'word-builder-colors', { resources: res3p, expectedToolId: 'tile-assembly' });
    const mem = resolveToolInstanceConfig(curr3p, 'memory', { resources: res3p, expectedToolId: 'pair-matching', expectedMode: 'memory-flip' });
    const tc = resolveToolInstanceConfig(curr3p, 'treasure-chest', { resources: res3p, expectedToolId: 'pair-matching', expectedMode: 'drag-and-drop' });

    assert.strictEqual(alpha.ok, true);
    assert.strictEqual(wbColors.ok, true);
    assert.strictEqual(mem.ok, true);
    assert.strictEqual(tc.ok, true);

    if (wbColors.ok && mem.ok && tc.ok && 'allowedLexicalIds' in wbColors.config && 'allowedLexicalIds' in mem.config && 'allowedLexicalIds' in tc.config) {
      assert.ok(wbColors.config.allowedLexicalIds && wbColors.config.allowedLexicalIds.length > 0);
      assert.deepStrictEqual(wbColors.config.allowedLexicalIds, mem.config.allowedLexicalIds);
      assert.deepStrictEqual(mem.config.allowedLexicalIds, tc.config.allowedLexicalIds);
    }
  });

  // 4. Strict rejection of unknown resourceSetId, incompatible contentType, unsupported filters, empty set, planned exerciseType
  await test('4. Rejet strict (zéro repli silencieux) des resourceSet/contentType/exerciseType invalides', () => {
    const base = makeFixture3P();
    const resBase = resolveCurriculumResources(validateCurriculum(base).curriculum!, MERGED_MANIFEST);

    // 4a. Unknown resourceSetId
    const badUnknownSet = JSON.parse(JSON.stringify(base)) as Record<string, unknown>;
    ((badUnknownSet.activities as Array<Record<string, unknown>>).find((a) => a.id === 'word-builder-colors')!).resourceSetId = 'missing-set';
    const vUnknown = validateCurriculum(badUnknownSet);
    assert.strictEqual(vUnknown.valid, false);
    assert.ok(vUnknown.issues.some((i) => i.code === 'UNKNOWN_RESOURCE_SET_ID'));

    // 4b. Incompatible contentType (number set bound to tile-assembly)
    const badCompat = JSON.parse(JSON.stringify(base)) as Record<string, unknown>;
    ((badCompat.activities as Array<Record<string, unknown>>).find((a) => a.id === 'word-builder-colors')!).resourceSetId = 'set-numbers-0-10';
    const currCompat = validateCurriculum(badCompat).curriculum!;
    const compatCheck = validateActivityResourceCompatibility(
      currCompat.activities.find((a) => a.id === 'word-builder-colors')!,
      currCompat,
      resBase
    );
    assert.strictEqual(compatCheck.valid, false);
    assert.ok(compatCheck.issues.some((i) => i.code === 'INCOMPATIBLE_RESOURCE_CONTENT_TYPE'));

    // 4c. Empty resourceSet after filtering
    const badEmpty = JSON.parse(JSON.stringify(base)) as Record<string, unknown>;
    (badEmpty.resourceSets as Array<Record<string, unknown>>).push({
      id: 'set-empty-category',
      labelFr: 'Catégorie inexistante',
      contentType: 'word',
      categories: ['nonexistent-theme-xyz'],
    });
    ((badEmpty.activities as Array<Record<string, unknown>>).find((a) => a.id === 'word-builder-colors')!).resourceSetId = 'set-empty-category';
    const currEmpty = validateCurriculum(badEmpty).curriculum!;
    const emptyCheck = validateActivityResourceCompatibility(
      currEmpty.activities.find((a) => a.id === 'word-builder-colors')!,
      currEmpty,
      resBase
    );
    assert.strictEqual(emptyCheck.valid, false);
    assert.ok(emptyCheck.issues.some((i) => i.code === 'EMPTY_RESOURCE_SET'));

    // 4d. Planned/unimplemented exerciseType strictly rejected
    const badExercise = JSON.parse(JSON.stringify(base)) as Record<string, unknown>;
    ((badExercise.activities as Array<Record<string, unknown>>).find((a) => a.id === 'calligraphy')!).exerciseType = 'dictation';
    const currEx = validateCurriculum(badExercise).curriculum!;
    const exCheck = validateActivityResourceCompatibility(
      currEx.activities.find((a) => a.id === 'calligraphy')!,
      currEx,
      resBase
    );
    assert.strictEqual(exCheck.valid, false);
    assert.ok(exCheck.issues.some((i) => i.code === 'UNSUPPORTED_EXERCISE_TYPE'));
  });

  // 5. Strict number resourceSet filtering in number-explorer
  await test('5. Filtrage strict des nombres par resourceSet dans number-explorer', () => {
    const raw3p = makeFixture3P();
    // Narrow number set to 2,4,6,8 only while keeping difficulty 0..10
    (raw3p.resourceSets as Array<Record<string, unknown>>).find((r) => r.id === 'set-numbers-0-10')!.itemIds = [
      'num:2',
      'num:4',
      'num:6',
      'num:8',
    ];
    const curr3p = validateCurriculum(raw3p).curriculum!;
    const res3p = resolveCurriculumResources(curr3p, MERGED_MANIFEST);
    const numRes = resolveNumbersInstanceConfig(curr3p, 'numbers', res3p.audioCatalog, res3p);
    assert.strictEqual(numRes.ok, true);
    if (numRes.ok) {
      assert.deepStrictEqual(numRes.config.difficulties[0].values, [2, 4, 6, 8]);
    }
  });

  // 6. sentencePackRefs loading & validation
  await test('6. Chargement générique de sentencePackRefs dans la bibliothèque commune', () => {
    const raw3p = makeFixture3P();
    (raw3p.resourceRefs as Record<string, unknown>).sentencePackRefs = [
      'src/curriculum/resources/ar/sentences-pack-test.json',
    ];
    const curr3p = validateCurriculum(raw3p).curriculum!;
    const res3p = resolveCurriculumResources(curr3p, MERGED_MANIFEST, {
      packDataOverrides: {
        'src/curriculum/resources/ar/sentences-pack-test.json': {
          schemaVersion: 1,
          packId: 'sentences-test',
          languageId: 'ar',
          items: [
            {
              id: 'sent-1',
              arabicText: 'بَابٌ كَبِيرٌ',
              translationFr: 'Une grande porte',
              categories: ['objects'],
              letterIds: ['ba', 'alif', 'kaf', 'ya', 'ra'],
            },
          ],
        },
      },
    });
    const lib3p = buildCommonPedagogicalLibrary(res3p, 'ar');
    assert.strictEqual(lib3p.sentences.length, 1);
    assert.strictEqual(lib3p.sentences[0].contentType, 'sentence');
    assert.strictEqual(lib3p.sentences[0].translationFr, 'Une grande porte');
  });

  // 7. Learning paths validation & resolution
  await test('7. Validation et résolution des parcours thématiques (learningPaths)', () => {
    const badPath = makeFixture3P();
    (badPath.learningPaths as Array<Record<string, unknown>>)[0].steps = [
      { id: 's1', activityId: 'unknown-activity-xyz' },
    ];
    const vBad = validateCurriculum(badPath);
    assert.strictEqual(vBad.valid, false);
    assert.ok(vBad.issues.some((i) => i.code === 'UNKNOWN_TARGET_ACTIVITY'));

    const curr3p = validateCurriculum(makeFixture3P()).curriculum!;
    let ped = createEmptyLevelPedagogicalProgress();
    let paths = resolveCurriculumLearningPaths(curr3p, ped);
    assert.strictEqual(paths.length, 1);
    assert.strictEqual(paths[0].completedRequiredCount, 0);
    assert.strictEqual(paths[0].totalRequiredCount, 2, 'Step 3 is optional');
    assert.strictEqual(paths[0].nextStep?.step.id, 'step-explore-colors');

    ped = applyPedagogicalEvent(
      ped,
      {
        type: 'path_step_completed',
        activityId: 'alphabet',
        pathId: 'path-colors',
        stepId: 'step-explore-colors',
      },
      { pathRequiredStepIds: ['step-explore-colors', 'step-build-colors'] }
    );
    paths = resolveCurriculumLearningPaths(curr3p, ped);
    assert.strictEqual(paths[0].completedRequiredCount, 1);
    assert.strictEqual(paths[0].isCompleted, false);
    assert.strictEqual(paths[0].nextStep?.step.id, 'step-build-colors');

    const stepLookup = resolveLearningPathStepById(curr3p, 'path-colors', 'step-build-colors', ped);
    assert.ok(stepLookup?.step.launchTarget?.difficultyId === 'medium');
  });

  // 8. PedagogicalEvent reducer across all 10 event types + StoredProgressV2 round-trip + v1 migration
  await test('8. Réducteur PedagogicalEvent, persistance StoredProgressV2 et compatibilité v1->v2', () => {
    let ped = createEmptyLevelPedagogicalProgress();
    ped = applyPedagogicalEvent(ped, { type: 'activity_started', activityId: 'word-builder', toolId: 'tile-assembly', mode: 'default', difficultyId: 'medium' });
    ped = applyPedagogicalEvent(ped, { type: 'question_presented', activityId: 'word-builder', toolId: 'tile-assembly', resourceId: 'lex_lion', contentType: 'word', difficultyId: 'medium' });
    ped = applyPedagogicalEvent(ped, { type: 'hint_used', activityId: 'word-builder', toolId: 'tile-assembly', resourceId: 'lex_lion', contentType: 'word', difficultyId: 'medium' });
    ped = applyPedagogicalEvent(ped, { type: 'answer_incorrect', activityId: 'word-builder', toolId: 'tile-assembly', resourceId: 'lex_lion', contentType: 'word', difficultyId: 'medium', measurable: true });
    ped = applyPedagogicalEvent(ped, { type: 'retry', activityId: 'word-builder', toolId: 'tile-assembly', resourceId: 'lex_lion', contentType: 'word' });
    ped = applyPedagogicalEvent(ped, { type: 'answer_correct', activityId: 'word-builder', toolId: 'tile-assembly', resourceId: 'lex_lion', contentType: 'word', difficultyId: 'medium', firstTry: false, measurable: true });
    ped = applyPedagogicalEvent(ped, { type: 'exercise_completed', activityId: 'word-builder', toolId: 'tile-assembly', resourceId: 'lex_lion', contentType: 'word', difficultyId: 'medium', measurable: true });
    ped = applyPedagogicalEvent(ped, { type: 'session_completed', activityId: 'word-builder', toolId: 'tile-assembly', difficultyId: 'medium', score: 1, total: 1, measurable: true });
    ped = applyPedagogicalEvent(ped, { type: 'session_abandoned', activityId: 'memory', toolId: 'pair-matching', mode: 'memory-flip' });

    const wb = ped.byActivity['word-builder'];
    assert.strictEqual(wb.sessionsStarted, 1);
    assert.strictEqual(wb.sessionsCompleted, 1);
    assert.strictEqual(wb.exercisesPresented, 1);
    assert.strictEqual(wb.exercisesCompleted, 1);
    assert.strictEqual(wb.measurableExercisesCompleted, 1);
    assert.strictEqual(wb.attemptsCount, 2);
    assert.strictEqual(wb.firstTrySuccessCount, 0);
    assert.strictEqual(wb.multiTrySuccessCount, 1);
    assert.strictEqual(wb.errorsCount, 1);
    assert.strictEqual(wb.hintsUsedCount, 1);
    assert.strictEqual(ped.byActivity['memory'].sessionsAbandoned, 1);

    // Persistence round-trip + v1 compatibility
    const storage = createMemoryStorage();
    let stored = createDefaultStoredProgressV2();
    stored = applyRecordPedagogicalEvent(stored, {
      type: 'session_completed',
      activityId: 'word-builder',
      toolId: 'tile-assembly',
      measurable: true,
    }, '2P');
    stored = applyCompletePathStep(stored, 'path-colors', 'step-explore-colors', 'alphabet', '2P', ['step-explore-colors']);
    saveStoredProgressV2(stored, storage);

    const manager = createCurriculumManager({ '1P': raw1pCurriculum, '2P': raw2pCurriculum });
    const loaded = loadOrMigrateProgress(storage, manager);
    assert.strictEqual(loaded.status, 'loaded-v2');
    assert.strictEqual(getLevelProgress(loaded.stored, '2P').pedagogical?.byActivity['word-builder'].sessionsCompleted, 1);
    assert.deepStrictEqual(getLevelProgress(loaded.stored, '2P').pedagogical?.byPath['path-colors'].completedStepIds, ['step-explore-colors']);

    stored = applyResetPathProgress(loaded.stored, 'path-colors', '2P');
    assert.strictEqual(getLevelProgress(stored, '2P').pedagogical?.byPath['path-colors'], undefined);

    // v1 migration retains compatibility cleanly without requiring `pedagogical` in v1
    const v1Storage = createMemoryStorage({
      [PROGRESS_STORAGE_KEY_V1]: JSON.stringify({
        stars: 15,
        masteredLetterIds: ['alif'],
        unlockedStickerIds: [],
        activeCompanionId: '',
        gamesPlayed: 3,
        soundEnabled: true,
        numbersLevel: '0-10',
      }),
    });
    const migrated = loadOrMigrateProgress(v1Storage, manager);
    assert.strictEqual(migrated.status, 'migrated-from-v1');
    assert.strictEqual(migrated.stored.schemaVersion, PROGRESS_SCHEMA_VERSION);
    assert.strictEqual(getLevelProgress(migrated.stored, '1P').pedagogical, undefined);
  });

  // 9. Multi-instance & multi-level isolation
  await test('9. Isolation stricte multi-instance et multiniveau (1P vs 2P vs 3P)', () => {
    let stored = createDefaultStoredProgressV2();
    stored = applyRecordPedagogicalEvent(
      stored,
      { type: 'session_completed', activityId: 'word-builder', toolId: 'tile-assembly', measurable: true },
      '1P'
    );
    stored = applyRecordPedagogicalEvent(
      stored,
      { type: 'session_completed', activityId: 'word-builder-colors', toolId: 'tile-assembly', measurable: true },
      '2P'
    );
    const p1 = getLevelProgress(stored, '1P').pedagogical!;
    const p2 = getLevelProgress(stored, '2P').pedagogical!;
    assert.strictEqual(p1.byActivity['word-builder']?.sessionsCompleted, 1);
    assert.strictEqual(p1.byActivity['word-builder-colors'], undefined);
    assert.strictEqual(p2.byActivity['word-builder-colors']?.sessionsCompleted, 1);
    assert.strictEqual(p2.byActivity['word-builder'], undefined);
  });

  // 10. Bounded resource LRU & bounded dedupe keys + idempotency
  await test('10. Bornage mémoire LRU (<=200 ressources, <=64 dedupeKeys) et idempotence', () => {
    let ped = createEmptyLevelPedagogicalProgress();
    for (let i = 0; i < MAX_TRACKED_RESOURCES_PER_LEVEL + 40; i += 1) {
      ped = applyPedagogicalEvent(ped, {
        type: 'question_presented',
        timestamp: `2026-12-12T00:${String(Math.floor(i / 60)).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}.000Z`,
        activityId: 'letter-hunt',
        resourceId: `res_${i}`,
        contentType: 'word',
        dedupeKey: `dk_${i}`,
      });
    }
    assert.ok(Object.keys(ped.byResource).length <= MAX_TRACKED_RESOURCES_PER_LEVEL);
    assert.ok(ped.recentDedupeKeys.length <= MAX_RECENT_DEDUPE_KEYS);

    // Duplicate dedupeKey must be strictly ignored
    const before = ped.totalEventsRecorded;
    ped = applyPedagogicalEvent(ped, {
      type: 'session_completed',
      activityId: 'letter-hunt',
      dedupeKey: `dk_${MAX_TRACKED_RESOURCES_PER_LEVEL + 39}`,
    });
    assert.strictEqual(ped.totalEventsRecorded, before, 'Duplicate dedupeKey must not double-count');
  });

  // 11. Creative/tracing protection: NEVER auto-promotes mastery
  await test('11. Protection créative/traçage : aucune promotion artificielle en maîtrise', () => {
    const curr3p = validateCurriculum(makeFixture3P()).curriculum!;
    let ped = createEmptyLevelPedagogicalProgress();
    for (let i = 0; i < 5; i += 1) {
      ped = applyPedagogicalEvent(ped, {
        type: 'activity_started',
        activityId: 'draw-animals',
        toolId: 'creative-canvas',
        mode: 'default',
        measurable: false,
      });
      ped = applyPedagogicalEvent(ped, {
        type: 'exercise_completed',
        activityId: 'calligraphy',
        toolId: 'writing-slate',
        mode: 'isolated-trace',
        resourceId: 'alif',
        contentType: 'letter',
        measurable: false,
      });
    }
    const reports = computeCompetencyProgressReport(curr3p, ped);
    const creativeComp = reports.find((r) => r.competencyId === 'comp-creative-drawing')!;
    assert.strictEqual(creativeComp.status, 'discovering');
    assert.strictEqual(creativeComp.attemptsCount, 0);
    assert.notStrictEqual(creativeComp.status, 'mastered');
  });

  // 12. Vocal technical error protection: NEVER increments errorsCount
  await test('12. Protection Test Vocal : les incidents techniques ne comptent jamais comme erreurs', () => {
    const curr3p = validateCurriculum(makeFixture3P()).curriculum!;
    let ped = createEmptyLevelPedagogicalProgress();
    ped = applyPedagogicalEvent(ped, {
      type: 'activity_started',
      activityId: 'vocal',
      toolId: 'pronunciation-studio',
      mode: 'letter',
      measurable: true,
    });
    // Simulate 5 technical errors (offline / quota / mic)
    for (let i = 0; i < 5; i += 1) {
      ped = applyPedagogicalEvent(ped, {
        type: 'answer_incorrect',
        activityId: 'vocal',
        toolId: 'pronunciation-studio',
        mode: 'letter',
        resourceId: 'ba',
        contentType: 'letter',
        measurable: true,
        technical: true,
      });
    }
    // Plus 2 genuine correct pronunciations
    for (let i = 0; i < 2; i += 1) {
      ped = applyPedagogicalEvent(ped, {
        type: 'answer_correct',
        activityId: 'vocal',
        toolId: 'pronunciation-studio',
        mode: 'letter',
        resourceId: i === 0 ? 'ba' : 'ta',
        contentType: 'letter',
        firstTry: true,
        measurable: true,
      });
      ped = applyPedagogicalEvent(ped, {
        type: 'exercise_completed',
        activityId: 'vocal',
        toolId: 'pronunciation-studio',
        mode: 'letter',
        resourceId: i === 0 ? 'ba' : 'ta',
        contentType: 'letter',
        measurable: true,
      });
    }
    const voc = ped.byActivity['vocal'];
    assert.strictEqual(voc.errorsCount, 0);
    assert.strictEqual(voc.attemptsCount, 2);
    const reports = computeCompetencyProgressReport(curr3p, ped);
    const vocComp = reports.find((r) => r.competencyId === 'comp-vocal-letters')!;
    assert.strictEqual(vocComp.errorsCount, 0);
    assert.strictEqual(vocComp.successRate, 1);
  });

  // 13. Honest competency evaluator states (`not_evaluated`, `not_started`, `in_progress`, `to_consolidate`, `mastered`)
  await test('13. Évaluateur honnête des compétences (critères JSON, non évaluée, à consolider, maîtrisée)', () => {
    const curr3p = validateCurriculum(makeFixture3P()).curriculum!;
    let ped = createEmptyLevelPedagogicalProgress();
    ped = applyPedagogicalEvent(ped, {
      type: 'exercise_completed',
      activityId: 'alphabet',
      toolId: 'lexical-explorer',
      measurable: false,
    });

    // Initially: `comp-colors-words` not_started, `comp-no-criteria` not_evaluated, `comp-future-dictation` not_evaluated
    let reports = computeCompetencyProgressReport(curr3p, ped);
    assert.strictEqual(reports.find((r) => r.competencyId === 'comp-colors-words')!.status, 'not_started');
    assert.strictEqual(reports.find((r) => r.competencyId === 'comp-no-criteria')!.status, 'not_evaluated');
    assert.strictEqual(reports.find((r) => r.competencyId === 'comp-future-dictation')!.status, 'not_evaluated');

    // Low score -> `to_consolidate`
    ped = applyPedagogicalEvent(ped, { type: 'answer_incorrect', activityId: 'word-builder-colors', toolId: 'tile-assembly', measurable: true });
    ped = applyPedagogicalEvent(ped, { type: 'answer_incorrect', activityId: 'word-builder-colors', toolId: 'tile-assembly', measurable: true });
    ped = applyPedagogicalEvent(ped, { type: 'answer_correct', activityId: 'word-builder-colors', toolId: 'tile-assembly', firstTry: true, measurable: true });
    reports = computeCompetencyProgressReport(curr3p, ped);
    assert.strictEqual(reports.find((r) => r.competencyId === 'comp-colors-words')!.status, 'to_consolidate');

    // Meet all JSON criteria -> `mastered`
    for (let i = 0; i < 8; i += 1) {
      ped = applyPedagogicalEvent(ped, { type: 'answer_correct', activityId: 'word-builder-colors', toolId: 'tile-assembly', firstTry: true, measurable: true });
      ped = applyPedagogicalEvent(ped, { type: 'exercise_completed', activityId: 'word-builder-colors', toolId: 'tile-assembly', measurable: true });
    }
    ped = applyPedagogicalEvent(ped, { type: 'session_completed', activityId: 'word-builder-colors', toolId: 'tile-assembly', measurable: true });
    ped = applyPedagogicalEvent(ped, { type: 'session_completed', activityId: 'memory', toolId: 'pair-matching', measurable: true });
    reports = computeCompetencyProgressReport(curr3p, ped);
    assert.strictEqual(reports.find((r) => r.competencyId === 'comp-colors-words')!.status, 'mastered');
  });

  // 14. Total independence from dynamicCacheService
  await test('14. Séparation stricte avec dynamicCacheService (clearDynamicCache ne touche pas StoredProgressV2)', async () => {
    const storage = createMemoryStorage();
    let stored = createDefaultStoredProgressV2();
    stored = applyRecordPedagogicalEvent(
      stored,
      { type: 'session_completed', activityId: 'word-builder', toolId: 'tile-assembly', measurable: true },
      '2P'
    );
    saveStoredProgressV2(stored, storage);

    configureDynamicCache({ maxTotalBytes: 10 * 1024 * 1024 });
    await putCachedDynamicWord({
      letterId: 'alif',
      arabicWord: 'أَزْرَق',
      french: 'Bleu',
      visualToken: 'pictogram:sun',
    });
    await putCachedDynamicAudio({
      arabicWord: 'أَزْرَق',
      audioBuffer: new Uint8Array(128).fill(1).buffer,
      mimeType: 'audio/mpeg',
    });
    await putCachedDynamicSvg({
      arabicWord: 'أَزْرَق',
      french: 'Bleu',
      outline: { paths: ['M40 40 L160 160 Z'] },
    });
    await clearDynamicCache();

    const rawAfter = storage.getItem(PROGRESS_STORAGE_KEY_V2);
    assert.ok(rawAfter);
    const parsedAfter = JSON.parse(rawAfter);
    assert.strictEqual(parsedAfter.byLevel['2P'].pedagogical.byActivity['word-builder'].sessionsCompleted, 1);
  });

  // 15. Offline Tutor Snapshot + SSR rendering check
  await test('15. Snapshot ALIF-TUTOR hors ligne (0 appel Gemini) & rendu SSR des modales', () => {
    const fetchBeforeTutor = fetchCallCount;
    const curr3p = validateCurriculum(makeFixture3P()).curriculum!;
    const res3p = resolveCurriculumResources(curr3p, MERGED_MANIFEST);
    let ped = createEmptyLevelPedagogicalProgress();
    ped = applyPedagogicalEvent(ped, {
      type: 'answer_correct',
      activityId: 'word-builder-colors',
      toolId: 'tile-assembly',
      resourceId: res3p.completeStaticWords[0]?.arabicWord ? 'num:1' : 'alif',
      contentType: 'letter',
      firstTry: true,
      measurable: true,
    });
    ped = applyPedagogicalEvent(ped, {
      type: 'answer_correct',
      activityId: 'word-builder-colors',
      toolId: 'tile-assembly',
      resourceId: 'alif',
      contentType: 'letter',
      firstTry: true,
      measurable: true,
    });
    const snap = buildTutorPedagogicalSnapshot(
      curr3p,
      res3p,
      {
        masteredLetterIds: ['alif'],
        numbersLevel: 'discovery-0-10',
        pedagogical: ped,
      },
      { gamesPlayed: 1 }
    );
    assert.strictEqual(snap.curriculumCode, '3P');
    assert.ok(snap.sharedLibrarySummary.totalResources >= 200);
    assert.strictEqual(snap.learningPaths.length, 1);
    assert.ok(formatCompetencyStatusLineFr(snap.competencies[0]).length > 10);

    const manager = createCurriculumManager({ '1P': raw1pCurriculum, '2P': raw2pCurriculum });
    const storage = createMemoryStorage();
    const htmlOverview = renderToStaticMarkup(
      React.createElement(CurriculumProvider, {
        manager,
        initialLevelId: '2P',
        children: React.createElement(ProgressProvider, {
          manager,
          storage,
          children: React.createElement(ProgressionOverviewModal, { isOpen: true, onClose: () => {} }),
        }),
      })
    );
    assert.ok(htmlOverview.includes('Suivi pédagogique'));
    assert.ok(htmlOverview.includes('Compétences du programme'));

    const htmlPaths = renderToStaticMarkup(
      React.createElement(CurriculumProvider, {
        manager,
        initialLevelId: '2P',
        children: React.createElement(ProgressProvider, {
          manager,
          storage,
          children: React.createElement(LearningPathsModal, {
            isOpen: true,
            onClose: () => {},
            onLaunchPathStep: () => {},
          }),
        }),
      })
    );
    assert.ok(htmlPaths.includes('Parcours thématiques'));

    assert.strictEqual(fetchCallCount, fetchBeforeTutor, 'Zero network/Gemini fetches permitted');
  });

  const failed = results.filter((r) => !r.passed);
  console.log(`\nRésultat ALIF-TOOLS-04-05 : ${results.length - failed.length}/${results.length} tests réussis.\n`);
  if (failed.length > 0) {
    process.exitCode = 1;
  }
}

void runSuite();

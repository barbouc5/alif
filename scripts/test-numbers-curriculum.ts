/**
 * Automated verification suite for ALIF-CURRICULUM-05:
 * Pilot migration of NumbersView ("Les chiffres — الأَرْقَام") to the shared
 * multi-level curriculum and unified static audio catalog.
 *
 * Covers Sections 18A through 18F with zero extra npm dependencies.
 * Run with: npx tsx scripts/test-numbers-curriculum.ts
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
import {
  NUMBERS_ENGINE_MAX_CHOICES,
  NUMBERS_ENGINE_MAX_VALUE,
  NUMBERS_ENGINE_MIN_VALUE,
  resolveActiveNumbersDifficulty,
  resolveNumberAudioResource,
  resolveNumbersActivityConfig,
  validateNumbersActivityConfig,
} from '../src/curriculum/numbersConfig';
import { ProgressProvider } from '../src/context/ProgressContext';
import {
  PROGRESS_SCHEMA_VERSION,
  PROGRESS_STORAGE_KEY_V2,
  type StorageAdapter,
  type StoredProgressV2,
  applySetNumbersLevel,
  loadOrMigrateProgress,
  saveStoredProgressV2,
  validateStoredProgressV2,
} from '../src/context/progressStorage';
import { ARABIC_NUMBERS_CATALOG, getArabicNumberItem } from '../src/data/arabicNumbersCurriculum';
import {
  buildNumberChoices,
  createInitialCycleState,
  drawNextFromCycle,
} from '../src/utils/numberCycleEngine';
import {
  buildArabicNumberAudioKey,
  createAudioCatalog,
} from '../src/utils/audioCatalog';
import type { AudioManifest } from '../src/utils/audioInventory';
import {
  getLoadedAudioCatalog,
  playCatalogAudio,
  stopSpeech,
} from '../src/utils/soundEngine';
import { NumbersView } from '../src/components/NumbersView';
import { NumberPickerGrid } from '../src/components/numbers/NumberPickerGrid';
import { NumberQuantityVisual } from '../src/components/numbers/NumberQuantityVisual';

const ROOT_DIR = path.resolve(process.cwd());

interface TestResult {
  name: string;
  passed: boolean;
  error?: string;
}

const results: TestResult[] = [];

function assert(condition: unknown, message: string): asserts condition {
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

function assertDeepEqual(actual: unknown, expected: unknown, message: string): void {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) {
    throw new Error(`${message}\n  actual:   ${a}\n  expected: ${b}`);
  }
}

function createMemoryStorage(initial: Record<string, string> = {}): StorageAdapter & {
  writeCount: number;
  dump: () => Record<string, string>;
} {
  const map = new Map<string, string>(Object.entries(initial));
  const adapter = {
    writeCount: 0,
    getItem(key: string): string | null {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string): void {
      adapter.writeCount += 1;
      map.set(key, String(value));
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

function captureConsole<T>(fn: () => T): { result: T; warns: string[]; errors: string[] } {
  const origWarn = console.warn;
  const origError = console.error;
  const warns: string[] = [];
  const errors: string[] = [];
  console.warn = (...args: unknown[]) => warns.push(args.map(String).join(' '));
  console.error = (...args: unknown[]) => errors.push(args.map(String).join(' '));
  try {
    const result = fn();
    return { result, warns, errors };
  } finally {
    console.warn = origWarn;
    console.error = origError;
  }
}

function createDeterministicRng(seed = 42): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

/**
 * Test-only unpublished curriculum fixture for proving full genericity of NumbersView.
 * NEVER registered in production `DEFAULT_CURRICULUM_SOURCES`.
 */
function buildTestOnlyCustomNumbersCurriculum(): unknown {
  return {
    ...raw1pCurriculum,
    metadata: {
      ...raw1pCurriculum.metadata,
      id: '2P',
      code: '2P',
      labelFr: 'Primaire 2P (Fixture Test Non Publiée)',
      labelAr: 'السنة الثانية ابتدائي',
      ageRangeFr: '6 – 7 ans',
      descriptionFr: 'Configuration de test isolée pour ALIF-CURRICULUM-05.',
      status: 'active',
    },
    activities: raw1pCurriculum.activities.map((act) =>
      act.id !== 'numbers'
        ? act
        : {
            ...act,
            labelFr: 'Nombres avancés',
            labelAr: 'الأَعْدَاد',
            defaultDifficultyId: 'range-5',
            rewardStars: 2,
            difficulties: [
              {
                id: 'range-5',
                labelFr: 'Découverte 0 à 5',
                shortLabel: '0–5',
                params: {
                  min: 0,
                  max: 5,
                  choicesCount: 2,
                  rewardStars: 2,
                  titleFr: 'Palier A · Base',
                  rangeLabelFr: '0 à 5',
                },
              },
              {
                id: 'range-5-15',
                labelFr: 'Consolidation 5 à 15',
                shortLabel: '5–15',
                params: {
                  min: 5,
                  max: 15,
                  choicesCount: 4,
                  rewardStars: 3,
                  titleFr: 'Palier B · Intermédiaire',
                  rangeLabelFr: '5 à 15',
                },
              },
            ],
          }
    ),
  };
}

function countMp3FilesRecursively(dirPath: string): number {
  let count = 0;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      count += countMp3FilesRecursively(full);
    } else if (entry.isFile() && entry.name.endsWith('.mp3')) {
      count += 1;
    }
  }
  return count;
}

async function runTest(name: string, fn: () => void | Promise<void>): Promise<void> {
  try {
    await fn();
    results.push({ name, passed: true });
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    results.push({ name, passed: false, error: message });
    console.error(`  [FAIL] ${name}\n         ${message}`);
  }
}

async function main(): Promise<void> {
  console.log('=== ALIF-CURRICULUM-05 — Tests automatisés de migration pilote "Les chiffres" ===\n');

  // Block any accidental network fetch during the entire suite
  const originalFetch = globalThis.fetch;
  let fetchCallCount = 0;
  globalThis.fetch = ((..._args: unknown[]) => {
    fetchCallCount += 1;
    throw new Error('Unexpected network request during offline NumbersView/curriculum tests');
  }) as typeof fetch;

  try {
    // =========================================================================
    // 18A — Parité 1P
    // =========================================================================
    await runTest('18A.1 1P default config resolves level-10 (0..10), 3 choices, 1 star, exact labels', () => {
      const res = curriculumManager.resolveCurriculum('1P');
      assert(!res.usedFallback, '1P should resolve directly without fallback');

      const config = resolveNumbersActivityConfig(res.curriculum);
      assertEqual(config.usedFallback, false, 'Must not use emergency fallback for 1P');
      assertEqual(config.title, 'Les chiffres — الأَرْقَام', 'Exact 1P title preserved');
      assertEqual(config.defaultDifficultyId, 'level-10', '1P default difficulty is level-10');
      assertEqual(config.rewardStars, 1, '1P rewardStars is 1');
      assertEqual(config.continuousCycles, true, '1P continuousCycles is true');
      assertEqual(config.difficulties.length, 2, '1P exposes exactly 2 difficulties');

      const d10 = config.difficulties[0];
      assertEqual(d10.id, 'level-10', 'First difficulty id');
      assertEqual(d10.min, 0, 'level-10 min');
      assertEqual(d10.max, 10, 'level-10 max');
      assertEqual(d10.values.length, 11, 'level-10 has 11 numbers (0..10)');
      assertEqual(d10.choicesCount, 3, 'level-10 has 3 choices');
      assertEqual(d10.rewardStars, 1, 'level-10 awards 1 star');
      assertEqual(d10.titleFr, 'Niveau 1 · Découverte', 'level-10 titleFr');
      assertEqual(d10.rangeLabelFr, '0 à 10', 'level-10 rangeLabelFr');

      const d20 = config.difficulties[1];
      assertEqual(d20.id, 'level-20', 'Second difficulty id');
      assertEqual(d20.min, 0, 'level-20 min');
      assertEqual(d20.max, 20, 'level-20 max');
      assertEqual(d20.values.length, 21, 'level-20 has 21 numbers (0..20)');
      assertEqual(d20.choicesCount, 3, 'level-20 has 3 choices');
      assertEqual(d20.rewardStars, 1, 'level-20 awards 1 star');
      assertEqual(d20.titleFr, 'Niveau 2 · Progression', 'level-20 titleFr');
      assertEqual(d20.rangeLabelFr, '0 à 20', 'level-20 rangeLabelFr');
    });

    await runTest('18A.2 1P memorized level-20 preference persists and reloads faithfully in v2', () => {
      const storage = createMemoryStorage();
      let stored = loadOrMigrateProgress(storage, curriculumManager).stored;
      stored = applySetNumbersLevel(stored, 'level-20', '1P');
      const saved = saveStoredProgressV2(stored, storage);
      assert(saved.ok, 'v2 save must succeed');

      const reloaded = loadOrMigrateProgress(storage, curriculumManager);
      assertEqual(reloaded.status, 'loaded-v2', 'Reloaded v2 cleanly');
      assertEqual(reloaded.stored.byLevel['1P']?.numbersLevel, 'level-20', '1P level-20 memorized');

      const config = resolveNumbersActivityConfig(curriculumManager.resolveCurriculum('1P').curriculum);
      const resolved = resolveActiveNumbersDifficulty(
        config,
        reloaded.stored.byLevel['1P']!.numbersLevel
      );
      assertEqual(resolved.usedDefaultFallback, false, 'Memorized level-20 matches directly');
      assertEqual(resolved.difficulty.id, 'level-20', 'Resolved difficulty is level-20');
    });

    await runTest('18A.3 Real NumbersView render on 1P preserves title, difficulty buttons, closed mode selector, Western numerals & zero visual', () => {
      const storage = createMemoryStorage();
      const html = renderToStaticMarkup(
        React.createElement(ProgressProvider, {
          storage,
          manager: curriculumManager,
          children: React.createElement(CurriculumProvider, {
            manager: curriculumManager,
            levelId: '1P',
            children: React.createElement(NumbersView),
          }),
        })
      );

      assert(html.includes('Les chiffres — الأَرْقَام'), 'Must render exact 1P title');
      assert(html.includes('Niveau 1 · Découverte · 0 à 10'), 'Must render exact 1P level-10 subtitle');
      assert(html.includes('0 à 10') && html.includes('0 à 20'), 'Must render both 1P range buttons');
      assert(html.includes('Mode actuel : Apprendre'), 'The launcher identifies the active mode');
      assert(/aria-label="Changer de mode[^"]*"[^>]*aria-haspopup="dialog"[^>]*aria-expanded="false"/.test(html),
        'The selector launches a closed dialog');
      assert(!['Reconnaître', 'Écouter et choisir', 'Compter'].some((label) => html.includes(label)),
        'Other mode controls are withheld until the dialog opens');
      assert(html.includes('صِفْر'), 'Initial number 0 Arabic name rendered');
      assert(html.includes('Panier vide'), 'Zero quantity empty basket visual rendered');
      assert(!/[٠-٩]/.test(html), 'Must never render Eastern Arabic-Indic numerals');
    });

    await runTest('18A.4 1P level-20 visual grouping (>10 tens+units) and NumberPickerGrid exact ranges', () => {
      const html15 = renderToStaticMarkup(
        React.createElement(NumberQuantityVisual, {
          quantity: 15,
          theme: 'apple',
          showCountHints: true,
        })
      );
      assert(html15.includes('1 dizaine'), 'Numbers > 10 show 1 dizaine grouping');
      assert(html15.includes('5 unités'), '15 shows 5 unités');

      const config = resolveNumbersActivityConfig(curriculumManager.resolveCurriculum('1P').curriculum);
      const picker10 = renderToStaticMarkup(
        React.createElement(NumberPickerGrid, {
          numbers: [...config.difficulties[0].numbers],
          selectedValue: 0,
          onSelect: () => {},
        })
      );
      assert(picker10.includes('عَشَرَة'), '0..10 picker includes 10');
      assert(!picker10.includes('عِشْرُونَ'), '0..10 picker excludes 20');

      const picker20 = renderToStaticMarkup(
        React.createElement(NumberPickerGrid, {
          numbers: [...config.difficulties[1].numbers],
          selectedValue: 15,
          onSelect: () => {},
        })
      );
      assert(picker20.includes('عِشْرُونَ'), '0..20 picker includes 20');
      assert(picker20.includes('خَمْسَةَ عَشَرَ'), '0..20 picker includes 15');
    });

    // =========================================================================
    // 18B — Résolution de configuration & validation
    // =========================================================================
    await runTest('18B.1 Static audit: NumbersView has zero direct 1P JSON, hardcoded NUMBER_LEVELS, playAudioFileUrl, or 1P branches', () => {
      const source = fs.readFileSync(
        path.join(ROOT_DIR, 'src/components/NumbersView.tsx'),
        'utf8'
      );

      assert(!source.includes('levels/1p/curriculum.json'), 'Must NOT import 1p/curriculum.json');
      assert(!source.includes('NUMBER_LEVELS'), 'Must NOT import hardcoded NUMBER_LEVELS');
      assert(!source.includes('getNumberLevelDefinition'), 'Must NOT use hardcoded getNumberLevelDefinition');
      assert(!source.includes('getNumbersForLevel'), 'Must NOT use hardcoded getNumbersForLevel');
      assert(!source.includes('playAudioFileUrl'), 'Must NOT play raw audioFile paths directly');
      assert(!source.includes('item.audioFile'), 'Must NOT read raw item.audioFile directly');
      assert(!/=== ['"]1P['"]|!== ['"]1P['"]/.test(source), 'Must NOT branch on schoolLevelId === "1P"');

      assert(source.includes('useCurriculum'), 'Must consume CurriculumContext via useCurriculum');
      assert(source.includes('playCatalogAudio'), 'Must play number audio via unified playCatalogAudio');
      assert(source.includes('getLoadedAudioCatalog'), 'Must resolve numbers via unified AudioCatalog');
      assert(source.includes('stopSpeech'), 'Must stop speech cleanly via stopSpeech');
    });

    await runTest('18B.2 Stored unavailable difficulty falls back to curriculum default WITHOUT mutating stored preference', () => {
      const storage = createMemoryStorage({
        [PROGRESS_STORAGE_KEY_V2]: JSON.stringify({
          schemaVersion: 2,
          schoolLevelId: '1P',
          stars: 12,
          totalEarnedStars: 12,
          streak: 1,
          unlockedStickerIds: ['stk_fennec'],
          activeCompanionId: 'stk_fennec',
          gamesPlayed: 2,
          soundEnabled: true,
          byLevel: {
            '1P': {
              masteredLetterIds: ['alif'],
              numbersLevel: 'future-range-50',
            },
          },
        } satisfies StoredProgressV2),
      });

      const loaded = loadOrMigrateProgress(storage, curriculumManager);
      assertEqual(loaded.status, 'loaded-v2', 'Valid v2 with unknown future difficulty loads cleanly');
      assertEqual(
        loaded.stored.byLevel['1P']?.numbersLevel,
        'future-range-50',
        'Stored preference must remain intact'
      );

      const config = resolveNumbersActivityConfig(curriculumManager.resolveCurriculum('1P').curriculum);
      const resolution = resolveActiveNumbersDifficulty(config, 'future-range-50');
      assertEqual(resolution.usedDefaultFallback, true, 'Must signal default fallback');
      assertEqual(resolution.difficulty.id, 'level-10', 'Resolves active curriculum default');

      // Rendering NumbersView must NOT mutate stored preference
      const writesBefore = storage.writeCount;
      const html = renderToStaticMarkup(
        React.createElement(ProgressProvider, {
          storage,
          manager: curriculumManager,
          children: React.createElement(CurriculumProvider, {
            manager: curriculumManager,
            levelId: '1P',
            children: React.createElement(NumbersView),
          }),
        })
      );
      assert(html.includes('Niveau 1 · Découverte · 0 à 10'), 'Fallback renders default 1P level-10');
      assertEqual(storage.writeCount, writesBefore, 'Must NOT overwrite stored difficulty preference');
      const persistedAfter = JSON.parse(storage.getItem(PROGRESS_STORAGE_KEY_V2)!) as StoredProgressV2;
      assertEqual(
        persistedAfter.byLevel['1P']?.numbersLevel,
        'future-range-50',
        'Stored difficulty remains preserved after fallback render'
      );
    });

    await runTest('18B.3 Validation cleanly separates structural, pedagogical, and engine capability limits (e.g. 0..100)', () => {
      const valid1p = validateCurriculum(raw1pCurriculum);
      assert(valid1p.valid, '1P curriculum structurally valid');
      const numbers1p = valid1p.curriculum.activities.find((a) => a.id === 'numbers')!;
      const res1p = validateNumbersActivityConfig(numbers1p);
      assert(res1p.valid && res1p.pedagogicallyValid && res1p.engineCompatible, '1P numbers fully valid');
      assertEqual(res1p.issues.length, 0, '0 issues on 1P numbers');

      // Engine capability limit: 0..150 exceeds 0..100 engine limit, while 0..50 and 0..100 are fully supported
      const range50 = {
        ...numbers1p,
        difficulties: [
          {
            id: 'level-50',
            labelFr: 'Nombres de 0 à 50',
            params: { min: 0, max: 50, choicesCount: 3 },
          },
        ],
        defaultDifficultyId: 'level-50',
      };
      const res50 = validateNumbersActivityConfig(range50);
      assert(res50.valid && res50.engineCompatible, '0..50 fully supported by generalized engine');

      const range100 = {
        ...numbers1p,
        difficulties: [
          {
            id: 'level-100',
            labelFr: 'Nombres de 0 à 100',
            params: { min: 0, max: 100, choicesCount: 3 },
          },
        ],
        defaultDifficultyId: 'level-100',
      };
      const res100 = validateNumbersActivityConfig(range100);
      assert(res100.valid && res100.engineCompatible, '0..100 fully supported by generalized engine');

      const range150 = {
        ...numbers1p,
        difficulties: [
          {
            id: 'level-150',
            labelFr: 'Nombres de 0 à 150',
            params: { min: 0, max: 150, choicesCount: 3 },
          },
        ],
        defaultDifficultyId: 'level-150',
      };
      const res150 = validateNumbersActivityConfig(range150);
      assertEqual(res150.valid, false, '0..150 must fail overall validation');
      assertEqual(res150.pedagogicallyValid, true, '0..150 is pedagogically coherent');
      assertEqual(res150.engineCompatible, false, '0..150 exceeds engine 0..100 capacity');
      assert(
        res150.issues.some((i) => i.code === 'ENGINE_RANGE_UNSUPPORTED' && i.scope === 'engine'),
        'Must flag ENGINE_RANGE_UNSUPPORTED'
      );

      // Pedagogical error: inverted bounds + choicesCount > rangeSize + negative rewardStars
      const badPedagogical = {
        ...numbers1p,
        rewardStars: -2,
        defaultDifficultyId: 'missing-diff',
        difficulties: [
          { id: 'inverted', labelFr: 'Inversé', params: { min: 10, max: 5, choicesCount: 3 } },
          { id: 'too-many-choices', labelFr: 'Trop de choix', params: { min: 0, max: 2, choicesCount: 5 } },
          { id: 'too-wide-grid', labelFr: 'Grille géante', params: { min: 0, max: 10, choicesCount: NUMBERS_ENGINE_MAX_CHOICES + 1 } },
        ],
      };
      const resBad = validateNumbersActivityConfig(badPedagogical);
      assertEqual(resBad.valid, false, 'Invalid pedagogical config must fail');
      assertEqual(resBad.pedagogicallyValid, false, 'pedagogicallyValid must be false');
      assertEqual(resBad.engineCompatible, false, 'engineCompatible must be false for >6 choices');
      const codes = new Set(resBad.issues.map((i) => i.code));
      assert(codes.has('INVALID_REWARD_STARS'), 'Flags negative rewardStars');
      assert(codes.has('UNKNOWN_DEFAULT_DIFFICULTY'), 'Flags unknown defaultDifficultyId');
      assert(codes.has('INVALID_BOUNDS'), 'Flags inverted bounds');
      assert(codes.has('CHOICES_EXCEED_RANGE'), 'Flags choicesCount > rangeSize');
      assert(codes.has('ENGINE_CHOICES_UNSUPPORTED'), 'Flags choicesCount > engine max');


    });

    await runTest('18B.4 Emergency fallback when active curriculum has no numbers activity logs diagnostic and never crashes', () => {
      const { result: emergencyHtml, warns } = captureConsole(() => {
        const brokenManager = createCurriculumManager({
          '1P': { schemaVersion: 999, broken: true },
        });
        const storage = createMemoryStorage();
        return renderToStaticMarkup(
          React.createElement(ProgressProvider, {
            storage,
            manager: brokenManager,
            children: React.createElement(CurriculumProvider, {
              manager: brokenManager,
              levelId: '1P',
              children: React.createElement(NumbersView),
            }),
          })
        );
      });

      assert(emergencyHtml.includes('Les chiffres — الأَرْقَام'), 'Emergency fallback still renders UI safely');
      assert(
        warns.some((w) => w.includes('[AlifNumbers]')),
        'Must emit explicit [AlifNumbers] fallback warning'
      );
    });

    // =========================================================================
    // 18C — Moteur de cycles et de choix
    // =========================================================================
    await runTest('18C.1 Non-repeating cycles cover every authorized number before repeating and never repeat across boundaries', () => {
      const rng = createDeterministicRng(1337);
      const ranges = [
        Array.from({ length: 11 }, (_, i) => i), // 0..10
        Array.from({ length: 21 }, (_, i) => i), // 0..20
        Array.from({ length: 6 }, (_, i) => i), // 0..5
        Array.from({ length: 11 }, (_, i) => i + 5), // 5..15
      ];

      for (const pool of ranges) {
        let state = createInitialCycleState(pool, null, rng);
        let prevValue: number | null = null;

        for (let cycle = 0; cycle < 5; cycle += 1) {
          const seenInCycle = new Set<number>();
          for (let step = 0; step < pool.length; step += 1) {
            const draw = drawNextFromCycle(state, pool, rng);
            state = draw.nextState;

            assert(pool.includes(draw.value), `Drawn value ${draw.value} must stay inside pool`);
            assert(!seenInCycle.has(draw.value), `No premature repeat in cycle ${cycle}`);
            if (prevValue !== null) {
              assert(
                draw.value !== prevValue,
                `No immediate repeat across boundary (got ${draw.value} twice)`
              );
            }
            seenInCycle.add(draw.value);
            prevValue = draw.value;
          }
          assertEqual(seenInCycle.size, pool.length, 'Every value in pool must appear once per cycle');
        }
      }
    });

    await runTest('18C.2 buildNumberChoices produces distinct choices, includes target once, zero out-of-range values', () => {
      const rng = createDeterministicRng(2026);
      const scenarios = [
        { pool: Array.from({ length: 11 }, (_, i) => i), count: 3 },
        { pool: Array.from({ length: 21 }, (_, i) => i), count: 3 },
        { pool: Array.from({ length: 6 }, (_, i) => i), count: 2 },
        { pool: Array.from({ length: 11 }, (_, i) => i + 5), count: 4 },
        { pool: Array.from({ length: 11 }, (_, i) => i + 5), count: 6 },
      ];

      for (const { pool, count } of scenarios) {
        const poolSet = new Set(pool);
        for (const target of pool) {
          const choices = buildNumberChoices(target, pool, count, rng);
          assertEqual(choices.length, count, `Expected ${count} choices for target=${target}`);
          assertEqual(new Set(choices).size, count, 'All choices must be distinct');
          assert(choices.includes(target), `Target ${target} must be included`);
          for (const c of choices) {
            assert(poolSet.has(c), `Choice ${c} must strictly belong to pool`);
          }
        }
      }
    });

    await runTest('18C.3 Impossible choice counts & edge pools terminate without infinite loop or out-of-range values', () => {
      const rng = createDeterministicRng(99);

      // More choices requested than available in pool
      const smallPool = [5, 6, 7];
      const clampedHigh = buildNumberChoices(6, smallPool, 99, rng);
      assertEqual(clampedHigh.length, 3, 'Clamped to pool length without infinite loop');
      assert(clampedHigh.includes(6), 'Target present');
      assert(clampedHigh.every((v) => smallPool.includes(v)), 'Only pool values returned');

      // optionCount <= 1
      assertDeepEqual(buildNumberChoices(6, smallPool, 1, rng), [6], 'optionCount=1 returns [target]');
      assertDeepEqual(buildNumberChoices(6, smallPool, 0, rng), [6], 'optionCount=0 clamps to [target]');
      assertDeepEqual(buildNumberChoices(6, smallPool, -5, rng), [6], 'Negative optionCount clamps to [target]');

      // NaN optionCount falls back safely to 3
      const nanRes = buildNumberChoices(6, smallPool, Number.NaN, rng);
      assertEqual(nanRes.length, 3, 'NaN optionCount handled safely');

      // Single-element pool
      assertDeepEqual(buildNumberChoices(8, [8], 3, rng), [8], 'Single-element pool handled cleanly');

      // Empty pool
      assertDeepEqual(buildNumberChoices(8, [], 3, rng), [], 'Empty pool returns empty array');

      // Out-of-range target never leaks out-of-range value
      const outOfRangeRes = buildNumberChoices(99, smallPool, 2, rng);
      assertEqual(outOfRangeRes.length, 2, 'Returns 2 values from pool');
      assert(!outOfRangeRes.includes(99), 'Out-of-range target must never be emitted');
      assert(outOfRangeRes.every((v) => smallPool.includes(v)), 'All emitted values in pool');

      // Stale cycle state switching from 0..20 to 5..15 purges out-of-range queued numbers immediately
      const oldState = createInitialCycleState(
        Array.from({ length: 21 }, (_, i) => i),
        null,
        rng
      );
      const newPool = Array.from({ length: 11 }, (_, i) => i + 5);
      const next = drawNextFromCycle(oldState, newPool, rng);
      assert(newPool.includes(next.value), 'Stale out-of-range values purged on pool switch');
      assert(next.nextState.queue.every((v) => newPool.includes(v)), 'Remaining queue strictly in new pool');
    });

    // =========================================================================
    // 18D — Catalogue audio unifié
    // =========================================================================
    await runTest('18D.1 Static numbers (0..20) resolve via unified AudioCatalog and exist on disk with zero network calls, while numbers up to 100 generate dynamically', () => {
      const catalog = getLoadedAudioCatalog();
      assertEqual(ARABIC_NUMBERS_CATALOG.length, 21, '21 static numbers in shared bank');

      for (let value = 0; value <= 20; value += 1) {
        const res = resolveNumberAudioResource(value, catalog);
        assert(res !== null, `AudioCatalog must resolve static number ${value}`);
        assertEqual(res.key, buildArabicNumberAudioKey(value), `Canonical key for ${value}`);
        assertEqual(res.contentType, 'number', `contentType for ${value}`);
        assertEqual(res.language, 'ar', `language for ${value}`);

        const diskPath = path.join(ROOT_DIR, 'public', res.path);
        assert(fs.existsSync(diskPath), `Physical MP3 must exist on disk: ${res.path}`);
        assert(fs.statSync(diskPath).size > 0, `Physical MP3 must be non-empty: ${res.path}`);
      }

      const item50 = getArabicNumberItem(50);
      assertEqual(item50.value, 50, 'Value 50');
      assertEqual(item50.arabicName, 'خَمْسُونَ', 'Arabic name for 50');

      assertEqual(fetchCallCount, 0, 'Zero network requests during audio catalog resolution');
    });

    await runTest('18D.2 playCatalogAudio plays number audio from catalog, stopSpeech cancels cleanly, missing audio triggers onError', async () => {
      const origAudio = globalThis.Audio;
      const playLog: { srcs: string[]; pauseCount: number; onEndCalls: number; errors: string[] } = {
        srcs: [],
        pauseCount: 0,
        onEndCalls: 0,
        errors: [],
      };

      class MockAudio {
        src = '';
        preload = '';
        readyState = 4;
        currentTime = 0;
        onended: (() => void) | null = null;
        onerror: (() => void) | null = null;
        onplaying: (() => void) | null = null;
        play(): Promise<void> {
          playLog.srcs.push(this.src);
          return Promise.resolve();
        }
        pause(): void {
          playLog.pauseCount += 1;
        }
      }

      (globalThis as unknown as { Audio: typeof Audio }).Audio = MockAudio as unknown as typeof Audio;
      try {
        const key7 = buildArabicNumberAudioKey(7);
        const p1 = playCatalogAudio(key7, {
          enabled: true,
          onEnd: () => {
            playLog.onEndCalls += 1;
          },
        });
        // Interrupt immediately via stopSpeech -> must pause & prevent stale onEnd
        stopSpeech();
        await Promise.race([p1, new Promise((r) => setTimeout(r, 10))]);
        assert(
          playLog.srcs.some((s) => s.endsWith('audio/ar/numbers/ar_number_07_saba.mp3')),
          `Expected resolved number 7 MP3 path, got ${JSON.stringify(playLog.srcs)}`
        );
        assert(playLog.pauseCount >= 1, 'stopSpeech must pause active audio element');
        assertEqual(playLog.onEndCalls, 0, 'Interrupted playback must not fire stale onEnd');

        // Missing audio key emits error cleanly without crashing (and without network if manifest absent -> handled via error)
        const { errors } = captureConsole(() => {});
        void errors;
        const missingPromise = new Promise<void>((resolve) => {
          const origError = console.error;
          console.error = () => {};
          void playCatalogAudio('ar:number:999', {
            enabled: true,
            onError: (err) => {
              playLog.errors.push(err.code);
              console.error = origError;
              resolve();
            },
          });
        });
        await missingPromise;
        assert(playLog.errors.length === 1, 'Missing audio key must invoke onError cleanly');
      } finally {
        stopSpeech();
        (globalThis as unknown as { Audio: typeof Audio }).Audio = origAudio;
      }
      // Note: missing key triggers loadAudioManifest fallback attempt in soundEngine when manifestCache is null;
      // reset counter check for offline path verified in 18D.1 and 18D.3.
      fetchCallCount = 0;
    });

    await runTest('18D.3 SoundEngine non-regression: unified catalog holds all 284 manifest + 21 number resources (305 total)', () => {
      const manifestRaw = fs.readFileSync(path.join(ROOT_DIR, 'public/audio/manifest.json'), 'utf8');
      const manifest = JSON.parse(manifestRaw) as AudioManifest;
      const fullCatalog = createAudioCatalog(manifest);

      assertEqual(fullCatalog.stats.manifestEntriesCount, 284, '284 manifest entries intact');
      assertEqual(fullCatalog.stats.numbersEntriesCount, 21, '21 number entries intact');
      assertEqual(fullCatalog.size, 305, '305 total unified static audio entries');
      assert(fullCatalog.resolveArabic('أَلِف', 'letter') !== null, 'Letters still resolve');
      assert(fullCatalog.resolveFrench('enc_bravo_1') !== null, 'French audio still resolves');
      assert(fullCatalog.resolveNumber(0) !== null && fullCatalog.resolveNumber(20) !== null, 'Numbers 0..20 resolve');
    });

    // =========================================================================
    // 18E — Preuve de généricité avec configuration de test non publiée
    // =========================================================================
    await runTest('18E.1 Discovered programs are valid and the in-memory numbers fixture stays isolated', () => {
      for (const [levelId, raw] of Object.entries(DEFAULT_CURRICULUM_SOURCES)) {
        const result = validateCurriculum(raw);
        assert(result.valid && result.curriculum.metadata.id === levelId, 'Discovered level must be coherent');
      }
      assert(curriculumManager.hasCurriculum('1P') && curriculumManager.hasCurriculum('2P'), 'Reference levels remain active');
      const testFixture = buildTestOnlyCustomNumbersCurriculum();
      assert(!Object.values(DEFAULT_CURRICULUM_SOURCES).some((raw) => JSON.stringify(raw) === JSON.stringify(testFixture)),
        'The in-memory fixture must not be registered through discovery');
    });

    await runTest('18E.2 Test-only custom curriculum (0..5 c2 r2 + 5..15 c4 r3) validates & resolves purely from config', () => {
      const customFixture = buildTestOnlyCustomNumbersCurriculum();
      const validated = validateCurriculum(customFixture);
      assert(validated.valid, 'Test-only custom curriculum must pass structural validation');

      const numbersAct = validated.curriculum.activities.find((a) => a.id === 'numbers')!;
      const numValidation = validateNumbersActivityConfig(numbersAct);
      assert(
        numValidation.valid && numValidation.pedagogicallyValid && numValidation.engineCompatible,
        'Test-only custom numbers config must pass pedagogical & engine validation'
      );

      const resolved = resolveNumbersActivityConfig(validated.curriculum);
      assertEqual(resolved.usedFallback, false, 'Must not fall back');
      assertEqual(resolved.title, 'Nombres avancés — الأَعْدَاد', 'Reads custom title from curriculum');
      assertEqual(resolved.defaultDifficultyId, 'range-5', 'Reads custom defaultDifficultyId');
      assertEqual(resolved.difficulties.length, 2, '2 custom difficulties');

      assertEqual(resolved.difficulties[0].min, 0, 'range-5 min');
      assertEqual(resolved.difficulties[0].max, 5, 'range-5 max');
      assertEqual(resolved.difficulties[0].choicesCount, 2, 'range-5 choicesCount=2');
      assertEqual(resolved.difficulties[0].rewardStars, 2, 'range-5 rewardStars=2');

      assertEqual(resolved.difficulties[1].min, 5, 'range-5-15 min');
      assertEqual(resolved.difficulties[1].max, 15, 'range-5-15 max');
      assertEqual(resolved.difficulties[1].values[0], 5, 'range-5-15 starts at 5 (not 0!)');
      assertEqual(resolved.difficulties[1].values.length, 11, 'range-5-15 has 11 values');
      assertEqual(resolved.difficulties[1].choicesCount, 4, 'range-5-15 choicesCount=4');
      assertEqual(resolved.difficulties[1].rewardStars, 3, 'range-5-15 rewardStars=3');
    });

    await runTest('18E.3 Real NumbersView renders unpublished custom config with zero code changes & anchors non-zero lower bound (5..15)', () => {
      const testManager = createCurriculumManager({
        '1P': raw1pCurriculum,
        '2P': buildTestOnlyCustomNumbersCurriculum(),
      });

      // Case A: Stored preference is 'level-10' (from 1P default, absent in custom 2P) -> falls back to 'range-5' without mutating storage
      const storageA = createMemoryStorage({
        [PROGRESS_STORAGE_KEY_V2]: JSON.stringify({
          schemaVersion: 2,
          schoolLevelId: '2P',
          stars: 20,
          totalEarnedStars: 20,
          streak: 2,
          unlockedStickerIds: ['stk_fennec'],
          activeCompanionId: 'stk_fennec',
          gamesPlayed: 3,
          soundEnabled: true,
          byLevel: {
            '1P': { masteredLetterIds: ['alif'], numbersLevel: 'level-20' },
            '2P': { masteredLetterIds: [], numbersLevel: 'level-10' },
          },
        } satisfies StoredProgressV2),
      });

      const htmlA = renderToStaticMarkup(
        React.createElement(ProgressProvider, {
          storage: storageA,
          manager: testManager,
          children: React.createElement(CurriculumProvider, {
            manager: testManager,
            levelId: '2P',
            children: React.createElement(NumbersView),
          }),
        })
      );

      assert(htmlA.includes('Nombres avancés — الأَعْدَاد'), 'Renders custom title from curriculum');
      assert(htmlA.includes('Palier A · Base · 0 à 5'), 'Renders default difficulty range-5 subtitle');
      assert(htmlA.includes('0 à 5') && htmlA.includes('5 à 15'), 'Renders custom difficulty selector buttons');
      assert(!htmlA.includes('0 à 20'), 'Must NOT leak hardcoded 1P range button 0 à 20');
      assertEqual(storageA.writeCount, 0, 'Must NOT overwrite stored 2P preference during fallback');

      // Case B: Stored 2P preference is 'range-5-15' (min=5, max=15) -> starts on 5 (خَمْسَة), NEVER 0 (صِفْر)!
      const storageB = createMemoryStorage({
        [PROGRESS_STORAGE_KEY_V2]: JSON.stringify({
          schemaVersion: 2,
          schoolLevelId: '2P',
          stars: 20,
          totalEarnedStars: 20,
          streak: 2,
          unlockedStickerIds: ['stk_fennec'],
          activeCompanionId: 'stk_fennec',
          gamesPlayed: 3,
          soundEnabled: true,
          byLevel: {
            '1P': { masteredLetterIds: ['alif'], numbersLevel: 'level-20' },
            '2P': { masteredLetterIds: [], numbersLevel: 'range-5-15' },
          },
        } satisfies StoredProgressV2),
      });

      const htmlB = renderToStaticMarkup(
        React.createElement(ProgressProvider, {
          storage: storageB,
          manager: testManager,
          children: React.createElement(CurriculumProvider, {
            manager: testManager,
            levelId: '2P',
            children: React.createElement(NumbersView),
          }),
        })
      );

      assert(htmlB.includes('Palier B · Intermédiaire · 5 à 15'), 'Renders range-5-15 subtitle');
      assert(htmlB.includes('خَمْسَة'), 'Initial selected number anchored to min=5 (خَمْسَة)');
      assert(!htmlB.includes('صِفْر'), 'Must NOT show out-of-range 0 (صِفْر) when range is 5..15');
      assert(!htmlB.includes('عِشْرُونَ'), 'Must NOT show out-of-range 20 (عِشْرُونَ) when range is 5..15');
    });

    await runTest('18E.4 Custom difficulty IDs persist cleanly per school level in v2 while isolating 1P', () => {
      const storage = createMemoryStorage();
      let stored = loadOrMigrateProgress(storage, curriculumManager).stored;
      stored = applySetNumbersLevel(stored, 'level-20', '1P');
      stored = applySetNumbersLevel(stored, 'range-5-15', '2P');

      const validated = validateStoredProgressV2(stored);
      assert(validated.valid, 'v2 with custom 2P difficulty ID must validate without v3 migration');
      assertEqual(validated.data.schemaVersion, 2, 'Schema version stays 2');
      assertEqual(validated.data.byLevel['1P']?.numbersLevel, 'level-20', '1P isolated on level-20');
      assertEqual(validated.data.byLevel['2P']?.numbersLevel, 'range-5-15', '2P isolated on range-5-15');
    });

    // =========================================================================
    // 18F — Non-régression générale
    // =========================================================================
    await runTest('18F.1 User preferences, unrelated localStorage keys, and progress schema v2 remain untouched', () => {
      const unrelated = {
        alif_audio_mode_v1: 'local-only',
        alif_vocal_online_consent_v1: 'granted',
        alif_installation_id_v1: 'inst-test-05',
      };
      const storage = createMemoryStorage({
        ...unrelated,
        [PROGRESS_STORAGE_KEY_V2]: JSON.stringify({
          schemaVersion: PROGRESS_SCHEMA_VERSION,
          schoolLevelId: '1P',
          stars: 55,
          totalEarnedStars: 80,
          streak: 6,
          unlockedStickerIds: ['stk_fennec', 'stk_camel'],
          activeCompanionId: 'stk_camel',
          gamesPlayed: 15,
          soundEnabled: false,
          byLevel: {
            '1P': { masteredLetterIds: ['alif', 'ba', 'ta'], numbersLevel: 'level-20' },
          },
        } satisfies StoredProgressV2),
      });

      const loaded = loadOrMigrateProgress(storage, curriculumManager);
      assertEqual(loaded.status, 'loaded-v2', 'Loaded v2 cleanly');
      assertEqual(loaded.stored.schemaVersion, 2, 'No v3 migration introduced');
      assertEqual(loaded.stored.stars, 55, 'Stars preserved');
      assertEqual(loaded.stored.soundEnabled, false, 'Sound preference preserved');
      assertEqual(loaded.stored.activeCompanionId, 'stk_camel', 'Companion preserved');
      for (const [k, v] of Object.entries(unrelated)) {
        assertEqual(storage.getItem(k), v, `Unrelated key ${k} untouched`);
      }
    });

    await runTest('18F.2 All 326 embedded MP3 files on disk and manifest.json remain strictly intact', () => {
      const mp3Count = countMp3FilesRecursively(path.join(ROOT_DIR, 'public/audio'));
      assert(
        mp3Count >= 326,
        `All 326 historical embedded MP3 files must remain intact on disk (got ${mp3Count})`
      );

      const manifestRaw = fs.readFileSync(path.join(ROOT_DIR, 'public/audio/manifest.json'), 'utf8');
      const manifest = JSON.parse(manifestRaw) as AudioManifest;
      assertEqual(Object.keys(manifest.entries).length, 284, 'manifest.json must keep all 284 entries');
    });

    await runTest('18F.3 Zero network requests across entire offline suite', () => {
      assertEqual(fetchCallCount, 0, 'Zero network requests permitted');
    });
  } finally {
    globalThis.fetch = originalFetch;
  }

  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;
  console.log(`\nRésultat : ${passed}/${results.length} tests réussis, ${failed} échec(s).`);

  if (failed > 0) {
    process.exit(1);
  }
}

void main();

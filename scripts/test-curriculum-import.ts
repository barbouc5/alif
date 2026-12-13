/**
 * Automated qualification suite for ALIF-CURRICULUM-IMPORT-01:
 * Automatic build-time & Node-compatible discovery of school-level curriculum JSON files,
 * schema/coherence/engine validation, temporary multi-level injection, version replacement,
 * duplicate/invalid rejection, progression isolation, shared resources, and offline execution.
 *
 * Cross-platform (Windows & Linux) and strictly offline (zero network calls).
 * Never writes any fake 2P program into `src/curriculum/levels/`.
 *
 * Run with: npx tsx scripts/test-curriculum-import.ts
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { runVerifyCurriculumCli, type TsxCliRunResult } from './cliTestRunner.ts';

// Block any accidental network call during offline qualification
let fetchCallCount = 0;
const originalFetch = globalThis.fetch;
globalThis.fetch = (async () => {
  fetchCallCount += 1;
  throw new Error('Unexpected network fetch during offline ALIF-CURRICULUM-IMPORT-01 suite');
}) as typeof fetch;

import {
  discoverCurriculumDirectory,
  normalizeDiscoveredCurriculumEntries,
} from '../src/curriculum/curriculumDiscovery.ts';
import {
  DEFAULT_CURRICULUM_DISCOVERY,
  DEFAULT_CURRICULUM_SOURCES,
  buildSchoolLevelOptions,
  createCurriculumManager,
  curriculumManager,
} from '../src/curriculum/curriculumRegistry.ts';
import { validateCurriculum } from '../src/curriculum/curriculumValidator.ts';
import {
  DEFAULT_APPLICATION_CONFIG_SOURCE,
  DEFAULT_ARABIC_LANGUAGE_CONFIG_SOURCE,
  validateConfigurationStack,
} from '../src/curriculum/configValidator.ts';
import {
  IMPLEMENTED_ACTIVITY_ENGINES,
  validateCurriculumActivitiesCompatibility,
} from '../src/curriculum/activityConfig.ts';
import {
  resolveNumbersActivityConfig,
  validateNumbersActivityConfig,
} from '../src/curriculum/numbersConfig.ts';
import { CurriculumProvider, useCurriculum } from '../src/curriculum/CurriculumContext.tsx';
import { ProgressProvider, type StorageAdapter } from '../src/context/ProgressContext.tsx';
import {
  applyMarkLetterMastered,
  applySetNumbersLevel,
  applySetSchoolLevel,
  createDefaultStoredProgressV2,
  loadOrMigrateProgress,
  saveStoredProgressV2,
} from '../src/context/progressStorage.ts';
import { NumbersView } from '../src/components/NumbersView.tsx';
import { ARABIC_LETTERS } from '../src/data/arabicCurriculum.ts';
import { ARABIC_NUMBERS_CATALOG } from '../src/data/arabicNumbersCurriculum.ts';
import raw1pCurriculum from '../src/curriculum/levels/1p/curriculum.json';

const ROOT_DIR = path.resolve(process.cwd());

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

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function withTempLevelsDir(fn: (levelsDir: string) => void): void {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'alif-import-test-'));
  try {
    fn(tmpRoot);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

function writeLevelFile(levelsDir: string, dirName: string, payload: unknown): string {
  const dirPath = path.join(levelsDir, dirName);
  fs.mkdirSync(dirPath, { recursive: true });
  const filePath = path.join(dirPath, 'curriculum.json');
  fs.writeFileSync(
    filePath,
    typeof payload === 'string' ? payload : JSON.stringify(payload, null, 2),
    'utf8'
  );
  return filePath;
}

function runVerifyCli(args: string[]): TsxCliRunResult {
  return runVerifyCurriculumCli(args, ROOT_DIR);
}

function buildValidTemp2pFixture(): Record<string, unknown> {
  const fixture = cloneJson(raw1pCurriculum) as Record<string, unknown>;
  fixture.metadata = {
    ...(fixture.metadata as Record<string, unknown>),
    id: '2P',
    programId: 'alif-2p-fixture',
    version: '1.0.0',
    languageId: 'ar',
    code: '2P',
    labelFr: 'Primaire 2P (Fixture)',
    labelAr: 'السنة الثانية ابتدائي',
    ageRangeFr: '6 – 7 ans',
    descriptionFr: 'Fixture temporaire 2P pour qualification automatique (jamais publiée en prod).',
    status: 'active',
  };
  fixture.themeIds = ['theme-ecole', 'theme-famille'];
  fixture.objectiveIds = ['obj-ar-2p-lecture', 'obj-ar-2p-nombres'];
  fixture.competencyIds = ['comp-ar-2p-syllabes'];
  // Custom numbers difficulty proving curriculum authority over displayed difficulties
  const activities = fixture.activities as Array<Record<string, unknown>>;
  const numbersAct = activities.find((a) => a.id === 'numbers')!;
  numbersAct.defaultDifficultyId = 'level-15';
  numbersAct.difficulties = [
    {
      id: 'level-15',
      labelFr: 'Nombres de 0 à 15',
      shortLabel: '0–15',
      params: {
        min: 0,
        max: 15,
        choicesCount: 4,
        titleFr: 'Palier 2P · 0 à 15',
        rangeLabelFr: '0 à 15',
      },
    },
    {
      id: 'level-20',
      labelFr: 'Nombres de 0 à 20',
      shortLabel: '0–20',
      params: {
        min: 0,
        max: 20,
        choicesCount: 4,
        titleFr: 'Palier 2P · 0 à 20',
        rangeLabelFr: '0 à 20',
      },
    },
  ];
  return fixture;
}

function makeMemoryStorage(): StorageAdapter {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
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

console.log('\n=== ALIF-CURRICULUM-IMPORT-01 Qualification Suite ===\n');

test('1. Registry uses automatic discovery (zero manual JSON imports) and discovers 1P & 2P in production', () => {
  const registrySource = fs.readFileSync(
    path.resolve(ROOT_DIR, 'src/curriculum/curriculumRegistry.ts'),
    'utf8'
  );
  assert(
    !registrySource.includes('./levels/1p/curriculum.json') &&
      !registrySource.includes('./levels/2p/curriculum.json'),
    'curriculumRegistry.ts must NOT manually import ./levels/*/curriculum.json'
  );
  assert(
    registrySource.includes('discoverDefaultCurricula'),
    'curriculumRegistry.ts must use discoverDefaultCurricula()'
  );

  const raw1pMeta = (raw1pCurriculum as { metadata: Record<string, unknown> }).metadata;
  const raw2pDisk = JSON.parse(
    fs.readFileSync(path.resolve(ROOT_DIR, 'src/curriculum/levels/2p/curriculum.json'), 'utf8')
  ) as { metadata: Record<string, unknown>; activities: unknown[] };
  const raw2pMeta = raw2pDisk.metadata;

  assertEqual(DEFAULT_CURRICULUM_DISCOVERY.issues.length, 0, '0 discovery issues in production');
  assertEqual(Object.keys(DEFAULT_CURRICULUM_SOURCES).sort(),
    DEFAULT_CURRICULUM_DISCOVERY.records.map((record) => record.levelId).sort(),
    'each discovered record has a registered source');

  // Verify discovered records faithfully reflect declared JSON metadata & uniqueness
  assertEqual(DEFAULT_CURRICULUM_DISCOVERY.records[0].levelId, raw1pMeta.id, 'discovered levelId=1P');
  assertEqual(DEFAULT_CURRICULUM_DISCOVERY.records[0].programId, raw1pMeta.programId, 'discovered programId 1P matches JSON');
  assertEqual(DEFAULT_CURRICULUM_DISCOVERY.records[0].version, raw1pMeta.version, 'discovered version 1P matches JSON');
  assertEqual(DEFAULT_CURRICULUM_DISCOVERY.records[1].levelId, raw2pMeta.id, 'discovered levelId=2P');
  assertEqual(DEFAULT_CURRICULUM_DISCOVERY.records[1].programId, raw2pMeta.programId, 'discovered programId 2P matches JSON');
  assertEqual(DEFAULT_CURRICULUM_DISCOVERY.records[1].version, raw2pMeta.version, 'discovered version 2P matches JSON');
  assert(
    new Set(DEFAULT_CURRICULUM_DISCOVERY.records.map((r) => r.levelId)).size ===
      DEFAULT_CURRICULUM_DISCOVERY.records.length,
    'Discovered levelIds must be unique'
  );
  assert(
    new Set(DEFAULT_CURRICULUM_DISCOVERY.records.map((r) => r.programId)).size ===
      DEFAULT_CURRICULUM_DISCOVERY.records.length,
    'Discovered programIds must be unique'
  );

  // Verify that every level directory is discovered under its actual identifier.
  const prodDirs = fs
    .readdirSync(path.resolve(ROOT_DIR, 'src/curriculum/levels'), { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
  assertEqual(prodDirs, DEFAULT_CURRICULUM_DISCOVERY.records.map((record) => record.levelId.toLowerCase()).sort(),
    'every level directory has a matching discovered curriculum');
  assertEqual('1p'.toUpperCase(), raw1pMeta.id, '1p directory matches metadata.id');
  assertEqual('2p'.toUpperCase(), raw2pMeta.id, '2p directory matches metadata.id');

  const active1p = curriculumManager.getActiveCurriculum();
  assertEqual(active1p.metadata.id, '1P', 'Active default curriculum is 1P');
  assertEqual(active1p.metadata.programId, raw1pMeta.programId, 'Resolved 1P programId matches JSON');
  assertEqual(active1p.metadata.languageId, raw1pMeta.languageId, '1P languageId matches JSON');
  assertEqual(active1p.activities.length, 11, '1P keeps all 11 activities');

  const active2p = curriculumManager.resolveCurriculum('2P').curriculum;
  assertEqual(active2p.metadata.id, '2P', 'Resolved 2P curriculum is 2P');
  assertEqual(active2p.metadata.programId, raw2pMeta.programId, 'Resolved 2P programId matches JSON');
  assertEqual(active2p.metadata.languageId, raw2pMeta.languageId, '2P languageId matches JSON');
  assertEqual(active2p.activities.length, raw2pDisk.activities.length, '2P activity count matches JSON');
});

test('2. Auto-discovery of a temporary 2P program works without touching TypeScript (Windows & Linux paths)', () => {
  // Cross-platform backslash path normalization check (Windows)
  const winEntries = normalizeDiscoveredCurriculumEntries([
    { relativePath: '.\\levels\\2p\\curriculum.json', rawPayload: buildValidTemp2pFixture() },
    { relativePath: '.\\levels\\1p\\curriculum.json', rawPayload: cloneJson(raw1pCurriculum) },
  ]);
  assertEqual(winEntries.issues.length, 0, 'Windows backslash paths normalize cleanly');
  assertEqual(Object.keys(winEntries.sources), ['1P', '2P'], 'Deterministic 1P..2P ordering');

  // Real filesystem scan in temporary directory
  withTempLevelsDir((tmpDir) => {
    writeLevelFile(tmpDir, '1p', raw1pCurriculum);
    writeLevelFile(tmpDir, '2p', buildValidTemp2pFixture());

    const discovered = discoverCurriculumDirectory(tmpDir);
    assertEqual(discovered.issues.length, 0, 'No discovery issues for valid 1p + 2p dir');
    assertEqual(Object.keys(discovered.sources), ['1P', '2P'], 'Auto-discovered 1P and 2P');

    const mgr = createCurriculumManager(discovered.sources);
    assert(mgr.hasCurriculum('1P') && mgr.hasCurriculum('2P'), 'Both 1P and 2P active in manager');

    const options = buildSchoolLevelOptions(mgr.listCurricula());
    assertEqual(
      options.filter((o) => o.selectable).map((o) => o.levelId),
      ['1P', '2P'],
      '1P and 2P automatically become selectable'
    );

    // Pre-build CLI accepts temp dir with 1p + 2p cleanly
    const cliRes = runVerifyCli(['--levels-dir', tmpDir]);
    assert(cliRes.ok, `CLI should pass on valid 1p + 2p dir, got stderr: ${cliRes.stderr}`);
    assert(cliRes.stdout.includes('[1P, 2P]'), `CLI output should list [1P, 2P], got: ${cliRes.stdout}`);
  });
});

test('3. Replacing a curriculum JSON version updates loaded metadata & parameters automatically', () => {
  withTempLevelsDir((tmpDir) => {
    writeLevelFile(tmpDir, '1p', raw1pCurriculum);
    const v1 = discoverCurriculumDirectory(tmpDir);
    const mgrV1 = createCurriculumManager(v1.sources);
    assertEqual(mgrV1.getActiveCurriculum().metadata.version, '1.0.0', 'Initial version 1.0.0');
    assertEqual(mgrV1.getActivityConfig('letter-hunt', '1P')?.questionsPerSession, 8, 'Initial questions=8');

    // Replace 1p/curriculum.json with version 1.1.0 (no TS changes)
    const upgraded = cloneJson(raw1pCurriculum) as Record<string, unknown>;
    (upgraded.metadata as Record<string, unknown>).version = '1.1.0';
    const lh = (upgraded.activities as Array<Record<string, unknown>>).find(
      (a) => a.id === 'letter-hunt'
    )!;
    lh.questionsPerSession = 10;
    writeLevelFile(tmpDir, '1p', upgraded);

    const v2 = discoverCurriculumDirectory(tmpDir);
    assertEqual(v2.issues.length, 0, 'Upgraded 1p passes discovery');
    const mgrV2 = createCurriculumManager(v2.sources);
    assertEqual(mgrV2.getActiveCurriculum().metadata.version, '1.1.0', 'Replaced version 1.1.0 loaded');
    assertEqual(mgrV2.getActivityConfig('letter-hunt', '1P')?.questionsPerSession, 10, 'Replaced params loaded');

    const cliRes = runVerifyCli(['--levels-dir', tmpDir]);
    assert(cliRes.ok, `CLI should pass on upgraded 1.1.0 curriculum: ${cliRes.stderr}`);
  });
});

test('4. Rejects duplicate school levels, directory/ID mismatches, and duplicate programIds', () => {
  // 4a. Pure normalization duplicate level (e.g. 2p/ and 2P/)
  const dupLevel = normalizeDiscoveredCurriculumEntries([
    { relativePath: './levels/1p/curriculum.json', rawPayload: cloneJson(raw1pCurriculum) },
    { relativePath: './levels/2p/curriculum.json', rawPayload: buildValidTemp2pFixture() },
    { relativePath: './levels/2P/curriculum.json', rawPayload: buildValidTemp2pFixture() },
  ]);
  assert(
    dupLevel.issues.some((i) => i.code === 'DUPLICATE_LEVEL_ID'),
    'Must reject duplicate level across 2p/ and 2P/'
  );

  // 4b. Directory / metadata.id mismatch + duplicate programId in temp dir & CLI
  withTempLevelsDir((tmpDir) => {
    writeLevelFile(tmpDir, '1p', raw1pCurriculum);
    const dupProg = buildValidTemp2pFixture();
    (dupProg.metadata as Record<string, unknown>).programId = 'alif-1p'; // duplicates 1P programId
    writeLevelFile(tmpDir, '2p', dupProg);

    const disc = discoverCurriculumDirectory(tmpDir);
    assert(
      disc.issues.some((i) => i.code === 'DUPLICATE_PROGRAM_ID'),
      'Must reject duplicate programId'
    );
    const cliRes = runVerifyCli(['--levels-dir', tmpDir]);
    assert(!cliRes.ok && cliRes.status !== 0, 'CLI must block build on duplicate programId');
    assert(cliRes.stderr.includes('DUPLICATE_PROGRAM_ID'), `Expected DUPLICATE_PROGRAM_ID in stderr: ${cliRes.stderr}`);
  });

  // 4c. Folder name mismatch (3p/ declaring id: "2P")
  withTempLevelsDir((tmpDir) => {
    writeLevelFile(tmpDir, '1p', raw1pCurriculum);
    writeLevelFile(tmpDir, '3p', buildValidTemp2pFixture());
    const cliRes = runVerifyCli(['--levels-dir', tmpDir]);
    assert(!cliRes.ok, 'CLI must block build on folder/metadata.id mismatch');
    assert(
      cliRes.stderr.includes('LEVEL_DIRECTORY_MISMATCH'),
      `Expected LEVEL_DIRECTORY_MISMATCH in stderr: ${cliRes.stderr}`
    );
  });
});

test('5. Rejects invalid resourceRefs, path traversal, and invalid pedagogical references', () => {
  // 5a. Path traversal rejected at schema level
  const badPath = cloneJson(raw1pCurriculum) as Record<string, unknown>;
  badPath.resourceRefs = { alphabetRef: '../secrets/passwd.json' };
  const schemaRes = validateCurriculum(badPath);
  assert(
    !schemaRes.valid && schemaRes.issues.some((i) => i.code === 'INVALID_RESOURCE_REFS'),
    'Must reject path traversal in resourceRefs'
  );

  // 5b. Non-existent referenced resource blocks pre-build CLI
  withTempLevelsDir((tmpDir) => {
    writeLevelFile(tmpDir, '1p', raw1pCurriculum);
    const badRef2p = buildValidTemp2pFixture();
    badRef2p.resourceRefs = {
      alphabetRef: 'src/curriculum/resources/ar/does-not-exist.json',
    };
    writeLevelFile(tmpDir, '2p', badRef2p);

    const cliRes = runVerifyCli(['--levels-dir', tmpDir]);
    assert(!cliRes.ok, 'CLI must block build on missing resourceRefs file');
    assert(
      cliRes.stderr.includes('MISSING_REFERENCE_FILE'),
      `Expected MISSING_REFERENCE_FILE in stderr: ${cliRes.stderr}`
    );
  });

  // 5c. Invalid allowedLetterIds blocks pre-build CLI
  withTempLevelsDir((tmpDir) => {
    writeLevelFile(tmpDir, '1p', raw1pCurriculum);
    const badLetter2p = buildValidTemp2pFixture();
    const alpha = (badLetter2p.activities as Array<Record<string, unknown>>).find(
      (a) => a.id === 'alphabet'
    )!;
    alpha.params = { allowedLetterIds: 'alif,nonexistent_letter' };
    writeLevelFile(tmpDir, '2p', badLetter2p);

    const cliRes = runVerifyCli(['--levels-dir', tmpDir]);
    assert(!cliRes.ok, 'CLI must block build on unknown letter reference');
    assert(
      cliRes.stderr.includes('UNKNOWN_LETTER_ID'),
      `Expected UNKNOWN_LETTER_ID in stderr: ${cliRes.stderr}`
    );
  });
});

test('6. Rejects unsupported active activities, unavailable engines, and uncovered number ranges', () => {
  // 6a. Unknown enabled activity ID rejected by schema & CLI
  withTempLevelsDir((tmpDir) => {
    writeLevelFile(tmpDir, '1p', raw1pCurriculum);
    const badAct2p = buildValidTemp2pFixture();
    (badAct2p.activities as Array<Record<string, unknown>>).push({
      id: 'dictation-unsupported',
      enabled: true,
      labelFr: 'Dictée non implémentée',
      difficulties: [],
    });
    writeLevelFile(tmpDir, '2p', badAct2p);

    const cliRes = runVerifyCli(['--levels-dir', tmpDir]);
    assert(!cliRes.ok, 'CLI must reject unknown active activity');
    assert(cliRes.stderr.includes('INVALID_ACTIVITY_ID'), `Expected INVALID_ACTIVITY_ID: ${cliRes.stderr}`);
  });

  // 6b. Missing engine for an enabled known activity rejected explicitly (disabled activity allowed)
  const valid1p = validateCurriculum(raw1pCurriculum);
  assert(valid1p.valid, '1P must be valid');
  const subsetEngines = new Set(Array.from(IMPLEMENTED_ACTIVITY_ENGINES).filter((id) => id !== 'vocal'));
  const missingEngineRes = validateCurriculumActivitiesCompatibility(valid1p.curriculum, undefined, {
    implementedActivityIds: subsetEngines,
  });
  assert(
    !missingEngineRes.valid &&
      missingEngineRes.issues.some((i) => i.code === 'UNSUPPORTED_ACTIVITY_ENGINE' && i.activityId === 'vocal'),
    'Must reject enabled activity whose engine is unavailable'
  );

  // 6c. Dynamic numbers engine capability [0..100]: accepts 0..30 and 0..100,
  // rejects 0..101 (ENGINE_RANGE_UNSUPPORTED) and incoherent bounds (min > max -> INVALID_BOUNDS)
  withTempLevelsDir((tmpDir) => {
    writeLevelFile(tmpDir, '1p', raw1pCurriculum);

    // 6c.1 Accepts 0..30 (supported since ALIF-CURRICULUM-13)
    const num30 = buildValidTemp2pFixture();
    const numAct30 = (num30.activities as Array<Record<string, unknown>>).find(
      (a) => a.id === 'numbers'
    )!;
    numAct30.difficulties = [
      {
        id: 'level-30',
        labelFr: 'Nombres de 0 à 30',
        shortLabel: '0–30',
        params: { min: 0, max: 30, choicesCount: 3 },
      },
    ];
    numAct30.defaultDifficultyId = 'level-30';
    writeLevelFile(tmpDir, '2p', num30);

    const parsed30 = validateCurriculum(num30);
    assert(parsed30.valid, '0..30 schema valid');
    const check30 = validateNumbersActivityConfig(
      parsed30.curriculum.activities.find((a) => a.id === 'numbers')
    );
    assert(check30.valid, `Range 0..30 must be accepted: ${JSON.stringify(check30.issues)}`);
    const cli30 = runVerifyCli(['--levels-dir', tmpDir]);
    assert(!cli30.spawnFailed && cli30.ok, `CLI must accept 0..30: ${cli30.diagnosticSummary}`);

    // 6c.2 Accepts upper engine boundary 0..100
    const num100 = buildValidTemp2pFixture();
    const numAct100 = (num100.activities as Array<Record<string, unknown>>).find(
      (a) => a.id === 'numbers'
    )!;
    numAct100.difficulties = [
      {
        id: 'level-100',
        labelFr: 'Nombres de 0 à 100',
        shortLabel: '0–100',
        params: { min: 0, max: 100, choicesCount: 4 },
      },
    ];
    numAct100.defaultDifficultyId = 'level-100';
    writeLevelFile(tmpDir, '2p', num100);

    const parsed100 = validateCurriculum(num100);
    assert(parsed100.valid, '0..100 schema valid');
    const check100 = validateNumbersActivityConfig(
      parsed100.curriculum.activities.find((a) => a.id === 'numbers')
    );
    assert(check100.valid, `Range 0..100 must be accepted: ${JSON.stringify(check100.issues)}`);
    const cli100 = runVerifyCli(['--levels-dir', tmpDir]);
    assert(!cli100.spawnFailed && cli100.ok, `CLI must accept 0..100: ${cli100.diagnosticSummary}`);

    // 6c.3 Rejects 0..101 (exceeds real engine max=100)
    const badNum101 = buildValidTemp2pFixture();
    const numAct101 = (badNum101.activities as Array<Record<string, unknown>>).find(
      (a) => a.id === 'numbers'
    )!;
    numAct101.difficulties = [
      {
        id: 'level-101',
        labelFr: 'Nombres de 0 à 101',
        shortLabel: '0–101',
        params: { min: 0, max: 101, choicesCount: 3 },
      },
    ];
    numAct101.defaultDifficultyId = 'level-101';
    writeLevelFile(tmpDir, '2p', badNum101);

    const parsed101 = validateCurriculum(badNum101);
    assert(parsed101.valid, 'Schema valid before engine range check for 0..101');
    const numCheck101 = validateNumbersActivityConfig(
      parsed101.curriculum.activities.find((a) => a.id === 'numbers')
    );
    assert(
      !numCheck101.valid && numCheck101.issues.some((i) => i.code === 'ENGINE_RANGE_UNSUPPORTED'),
      'Must reject uncovered numeric range 0..101'
    );
    const cli101 = runVerifyCli(['--levels-dir', tmpDir]);
    assert(!cli101.spawnFailed, `CLI spawn failed: ${cli101.diagnosticSummary}`);
    assert(!cli101.ok && cli101.status !== 0, 'CLI must block build on uncovered numeric range 0..101');
    assert(
      cli101.stderr.includes('ENGINE_RANGE_UNSUPPORTED'),
      `Expected ENGINE_RANGE_UNSUPPORTED in stderr: ${cli101.diagnosticSummary}`
    );

    // 6c.4 Rejects incoherent bounds (min > max)
    const badIncoherent = buildValidTemp2pFixture();
    const numActBadBounds = (badIncoherent.activities as Array<Record<string, unknown>>).find(
      (a) => a.id === 'numbers'
    )!;
    numActBadBounds.difficulties = [
      {
        id: 'inverted-range',
        labelFr: 'Bornes inversées',
        shortLabel: '20–10',
        params: { min: 20, max: 10, choicesCount: 3 },
      },
    ];
    numActBadBounds.defaultDifficultyId = 'inverted-range';
    writeLevelFile(tmpDir, '2p', badIncoherent);

    const parsedIncoherent = validateCurriculum(badIncoherent);
    assert(parsedIncoherent.valid, 'Schema valid before bounds coherence check');
    const numCheckIncoherent = validateNumbersActivityConfig(
      parsedIncoherent.curriculum.activities.find((a) => a.id === 'numbers')
    );
    assert(
      !numCheckIncoherent.valid && numCheckIncoherent.issues.some((i) => i.code === 'INVALID_BOUNDS'),
      'Must reject incoherent bounds min=20 > max=10'
    );
    const cliIncoherent = runVerifyCli(['--levels-dir', tmpDir]);
    assert(!cliIncoherent.spawnFailed, `CLI spawn failed: ${cliIncoherent.diagnosticSummary}`);
    assert(!cliIncoherent.ok && cliIncoherent.status !== 0, 'CLI must reject incoherent bounds');
    assert(
      cliIncoherent.stderr.includes('INVALID_BOUNDS'),
      `Expected INVALID_BOUNDS in stderr: ${cliIncoherent.diagnosticSummary}`
    );
  });

  // 6d. Missing default 1P program blocks pre-build CLI (no silent fallback to 2P)
  withTempLevelsDir((tmpDir) => {
    writeLevelFile(tmpDir, '2p', buildValidTemp2pFixture());
    const cliRes = runVerifyCli(['--levels-dir', tmpDir]);
    assert(!cliRes.ok, 'CLI must fail when default 1P program is missing');
    assert(
      cliRes.stderr.includes('UNAVAILABLE_DEFAULT_PROGRAM') || cliRes.stderr.includes('INVALID_STATUS'),
      `Expected default program error in stderr: ${cliRes.stderr}`
    );
  });
});

test('7. Context level selection, shared common resources, numbers authority & V2 progress isolation across 1P and 2P', () => {
  withTempLevelsDir((tmpDir) => {
    writeLevelFile(tmpDir, '1p', raw1pCurriculum);
    writeLevelFile(tmpDir, '2p', buildValidTemp2pFixture());

    const discovered = discoverCurriculumDirectory(tmpDir);
    const mgr = createCurriculumManager(discovered.sources);

    // Stack coherence check passes with both 1P and 2P sharing the same Arabic resources
    const stackRes = validateConfigurationStack({
      application: DEFAULT_APPLICATION_CONFIG_SOURCE,
      language: DEFAULT_ARABIC_LANGUAGE_CONFIG_SOURCE,
      curricula: mgr.getActiveCurricula(),
      options: { fileExists: (rel) => fs.existsSync(path.resolve(ROOT_DIR, rel)) },
    });
    assert(stackRes.valid, `Multi-level stack must be valid: ${JSON.stringify(stackRes.issues)}`);

    // Numbers authority: 2P curriculum drives its own difficulty (0..15, 4 choices) from shared catalog
    const curr2p = mgr.resolveCurriculum('2P').curriculum;
    const nums2p = resolveNumbersActivityConfig(curr2p);
    assertEqual(nums2p.schoolLevelId, '2P', 'Numbers config bound to 2P');
    assertEqual(nums2p.defaultDifficultyId, 'level-15', '2P default difficulty respected');
    assertEqual(nums2p.difficulties[0].max, 15, '2P max=15 respected');
    assertEqual(nums2p.difficulties[0].choicesCount, 4, '2P choicesCount=4 respected');
    assertEqual(nums2p.difficulties[0].numbers.length, 16, 'Shared catalog supplies 0..15');
    assertEqual(ARABIC_LETTERS.length, 28, 'Shared alphabet resource untouched');
    assertEqual(ARABIC_NUMBERS_CATALOG.length, 21, 'Shared numbers resource untouched');

    // Render NumbersView under CurriculumProvider selected to 2P (verifies context selection + SSR)
    const storage = makeMemoryStorage();
    const LevelProbe: React.FC = () => {
      const { activeLevelId, activeCurriculum } = useCurriculum();
      return React.createElement(
        'div',
        { 'data-level': activeLevelId, 'data-version': activeCurriculum.metadata.version },
        React.createElement(NumbersView)
      );
    };

    const html2p = renderToStaticMarkup(
      React.createElement(CurriculumProvider, {
        manager: mgr,
        initialLevelId: '2P',
        children: React.createElement(ProgressProvider, {
          manager: mgr,
          storage,
          children: React.createElement(LevelProbe),
        }),
      })
    );
    assert(html2p.includes('data-level="2P"'), 'CurriculumProvider resolves 2P');
    assert(html2p.includes('0 à 15'), 'NumbersView displays 2P curriculum difficulty 0 à 15');
    assert(html2p.includes('Palier 2P'), 'NumbersView displays 2P custom titleFr');
    assert(!html2p.includes('0 à 10'), 'NumbersView does not display 1P difficulty 0 à 10 under 2P');

    // Progress V2 isolation between 1P and 2P
    let v2Store = createDefaultStoredProgressV2('1P');
    v2Store = applyMarkLetterMastered(v2Store, 'ba', '1P').next;
    v2Store = applySetNumbersLevel(v2Store, 'level-10', '1P');
    const switched = applySetSchoolLevel(v2Store, '2P', mgr);
    assert(switched.accepted, 'Switching stored progress to auto-discovered 2P must succeed');
    v2Store = applyMarkLetterMastered(switched.next, 'jim', '2P').next;
    v2Store = applySetNumbersLevel(v2Store, 'level-15', '2P');

    const saveRes = saveStoredProgressV2(v2Store, storage);
    assert(saveRes.ok, 'Saving V2 progress with 1P and 2P buckets must succeed');

    const reloaded = loadOrMigrateProgress(storage, mgr);
    assertEqual(reloaded.status, 'loaded-v2', 'Reloaded cleanly from v2 storage');
    assertEqual(reloaded.activeSchoolLevelId, '2P', 'Active level persisted as 2P');
    assertEqual(reloaded.stored.byLevel['1P']?.masteredLetterIds, ['alif', 'ba'], '1P letters isolated');
    assertEqual(reloaded.stored.byLevel['1P']?.numbersLevel, 'level-10', '1P numbersLevel isolated');
    assertEqual(reloaded.stored.byLevel['2P']?.masteredLetterIds, ['jim'], '2P letters isolated');
    assertEqual(reloaded.stored.byLevel['2P']?.numbersLevel, 'level-15', '2P numbersLevel isolated');
  });

  assertEqual(fetchCallCount, 0, 'Zero network requests throughout entire IMPORT-01 suite');
});

globalThis.fetch = originalFetch;

console.log(`\nResult: ${passed}/${passed + failed} passed\n`);
if (failed > 0) {
  process.exit(1);
}

/**
 * Automated verification suite for ALIF-CURRICULUM-03:
 * Multi-level progress storage (v2), non-destructive v1 -> v2 migration,
 * error resilience, multi-level isolation, and ProgressProvider + CurriculumProvider integration.
 *
 * Run with: npx tsx scripts/test-progress-migration.ts
 * Zero extra npm dependencies required.
 */

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DEFAULT_NUMBER_LEVEL } from '../src/data/arabicNumbersCurriculum';
import raw1pCurriculum from '../src/curriculum/levels/1p/curriculum.json';
import {
  DEFAULT_CURRICULUM_SOURCES,
  createCurriculumManager,
  curriculumManager,
} from '../src/curriculum/curriculumRegistry';
import { validateCurriculum } from '../src/curriculum/curriculumValidator';
import { CurriculumProvider, useCurriculum } from '../src/curriculum/CurriculumContext';
import { ProgressProvider, useProgress } from '../src/context/ProgressContext';
import {
  PROGRESS_SCHEMA_VERSION,
  PROGRESS_STORAGE_KEY_V1,
  PROGRESS_STORAGE_KEY_V2,
  StorageAdapter,
  StoredProgressV2,
  applyAwardStars,
  applyIncrementGamesPlayed,
  applyMarkLetterMastered,
  applySetActiveCompanion,
  applySetNumbersLevel,
  applySetSchoolLevel,
  applyToggleSound,
  applyUnlockSticker,
  createResetStoredProgressV2,
  loadOrMigrateProgress,
  migrateProgressV1ToV2,
  projectPlayerProgress,
  saveStoredProgressV2,
  validateStoredProgressV2,
} from '../src/context/progressStorage';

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

function assertDeepEqual(actual: unknown, expected: unknown, message: string): void {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) {
    throw new Error(`${message}\n  actual:   ${a}\n  expected: ${b}`);
  }
}

function createMemoryStorage(initial: Record<string, string> = {}): StorageAdapter & {
  dump: () => Record<string, string>;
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

function captureConsoleLogs<T>(fn: () => T): { result: T; warns: string[]; errors: string[] } {
  const origWarn = console.warn;
  const origError = console.error;
  const warns: string[] = [];
  const errors: string[] = [];

  console.warn = (...args: unknown[]) => {
    warns.push(args.map(String).join(' '));
  };
  console.error = (...args: unknown[]) => {
    errors.push(args.map(String).join(' '));
  };

  try {
    const result = fn();
    return { result, warns, errors };
  } finally {
    console.warn = origWarn;
    console.error = origError;
  }
}

/**
 * Test-only 2P curriculum fixture (NEVER registered in production DEFAULT_CURRICULUM_SOURCES).
 */
function buildTestOnly2pCurriculumFixture(): unknown {
  return {
    ...raw1pCurriculum,
    metadata: {
      ...raw1pCurriculum.metadata,
      id: '2P',
      code: '2P',
      labelFr: 'Primaire 2P (Fixture Test)',
      labelAr: 'السنة الثانية ابتدائي',
      ageRangeFr: '6 – 7 ans',
      descriptionFr: 'Fixture de test isolée pour qualification multiniveau ALIF-CURRICULUM-03.',
      status: 'active',
    },
  };
}

function runTest(name: string, fn: () => void): void {
  try {
    fn();
    results.push({ name, passed: true });
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    results.push({ name, passed: false, error: message });
    console.error(`  [FAIL] ${name}\n         ${message}`);
  }
}

console.log('=== ALIF-CURRICULUM-03 — Tests automatisés de progression & migration ===\n');

// ---------------------------------------------------------------------------
// 12A — Migration v1 -> v2
// ---------------------------------------------------------------------------
runTest('12A.1 Fresh install (v1 absent, v2 absent) returns clean v2 defaults on 1P', () => {
  const storage = createMemoryStorage();
  const loaded = loadOrMigrateProgress(storage, curriculumManager);

  assert(loaded.status === 'fresh-install', `Expected fresh-install, got ${loaded.status}`);
  assert(loaded.preserveStorageOnMount === false, 'fresh-install should allow persistence');
  assert(loaded.v1BackupPresent === false, 'v1 should not be reported present');
  assert(loaded.activeSchoolLevelId === '1P', 'Default active level must be 1P');
  assert(loaded.stored.schemaVersion === PROGRESS_SCHEMA_VERSION, 'schemaVersion must be 2');
  assert(loaded.stored.schoolLevelId === '1P', 'schoolLevelId must be 1P');
  assert(loaded.stored.stars === 6, 'Default stars must be 6');
  assert(loaded.stored.totalEarnedStars === 6, 'Default totalEarnedStars must be 6');
  assert(loaded.stored.streak === 1, 'Default streak must be 1');
  assert(loaded.stored.gamesPlayed === 0, 'Default gamesPlayed must be 0');
  assert(loaded.stored.soundEnabled === true, 'Default soundEnabled must be true');
  assertDeepEqual(loaded.stored.unlockedStickerIds, ['stk_fennec'], 'Default unlockedStickerIds');
  assert(loaded.stored.activeCompanionId === 'stk_fennec', 'Default companion');

  const projected = projectPlayerProgress(loaded.stored, loaded.activeSchoolLevelId);
  assertDeepEqual(projected.masteredLetterIds, ['alif'], 'Default 1P masteredLetterIds');
  assert(projected.numbersLevel === DEFAULT_NUMBER_LEVEL, 'Default 1P numbersLevel must be level-10');
});

runTest('12A.2 Full realistic v1 migrates faithfully to v2 under byLevel["1P"] with read-back verification', () => {
  const rawV1Obj = {
    stars: 42,
    totalEarnedStars: 88,
    streak: 5,
    masteredLetterIds: ['alif', 'ba', 'ta', 'tha', 'jim', 'ha'],
    unlockedStickerIds: ['stk_fennec', 'stk_camel', 'stk_star'],
    activeCompanionId: 'stk_camel',
    gamesPlayed: 17,
    soundEnabled: false,
    numbersLevel: 'level-20',
  };
  const rawV1Json = JSON.stringify(rawV1Obj);
  const storage = createMemoryStorage({
    [PROGRESS_STORAGE_KEY_V1]: rawV1Json,
  });

  const loaded = loadOrMigrateProgress(storage, curriculumManager);

  assert(loaded.status === 'migrated-from-v1', `Expected migrated-from-v1, got ${loaded.status}`);
  assert(loaded.preserveStorageOnMount === false, 'Migration succeeded, persistence allowed');
  assert(loaded.v1BackupPresent === true, 'v1 backup must be reported present');
  assert(loaded.activeSchoolLevelId === '1P', 'Migrated level must be 1P');

  // Verify v2 stored in localStorage
  const persistedV2Raw = storage.getItem(PROGRESS_STORAGE_KEY_V2);
  assert(persistedV2Raw !== null, 'v2 key must be persisted');
  const validatedV2 = validateStoredProgressV2(JSON.parse(persistedV2Raw));
  assert(validatedV2.valid, 'Persisted v2 must pass strict schema validation');

  assert(validatedV2.data.schemaVersion === 2, 'schemaVersion must be 2');
  assert(validatedV2.data.schoolLevelId === '1P', 'schoolLevelId must be 1P');
  assert(validatedV2.data.stars === 42, 'stars preserved');
  assert(validatedV2.data.totalEarnedStars === 88, 'totalEarnedStars preserved');
  assert(validatedV2.data.streak === 5, 'streak preserved');
  assert(validatedV2.data.gamesPlayed === 17, 'gamesPlayed preserved');
  assert(validatedV2.data.soundEnabled === false, 'soundEnabled preserved');
  assertDeepEqual(
    validatedV2.data.unlockedStickerIds,
    ['stk_fennec', 'stk_camel', 'stk_star'],
    'unlockedStickerIds preserved'
  );
  assert(validatedV2.data.activeCompanionId === 'stk_camel', 'activeCompanionId preserved');
  assertDeepEqual(
    validatedV2.data.byLevel['1P']?.masteredLetterIds,
    ['alif', 'ba', 'ta', 'tha', 'jim', 'ha'],
    'masteredLetterIds migrated into byLevel["1P"]'
  );
  assert(
    validatedV2.data.byLevel['1P']?.numbersLevel === 'level-20',
    'numbersLevel migrated into byLevel["1P"]'
  );

  // Verify non-destructiveness: v1 must be byte-for-byte identical
  assert(
    storage.getItem(PROGRESS_STORAGE_KEY_V1) === rawV1Json,
    'v1 backup MUST remain byte-for-byte intact after migration'
  );
});

runTest('12A.3 Partial historical v1 (missing numbersLevel, totalEarnedStars, stickers) migrates cleanly without loss', () => {
  const partialV1 = {
    stars: 19,
    masteredLetterIds: ['alif', 'ba', 'ba', 'sin'],
    soundEnabled: false,
  };
  const storage = createMemoryStorage({
    [PROGRESS_STORAGE_KEY_V1]: JSON.stringify(partialV1),
  });

  const loaded = loadOrMigrateProgress(storage, curriculumManager);
  assert(loaded.status === 'migrated-from-v1', `Expected migrated-from-v1, got ${loaded.status}`);
  assert(loaded.stored.stars === 19, 'stars preserved');
  assert(loaded.stored.totalEarnedStars === 19, 'missing totalEarnedStars derived from stars');
  assert(loaded.stored.streak === 1, 'missing streak defaulted to 1');
  assert(loaded.stored.gamesPlayed === 0, 'missing gamesPlayed defaulted to 0');
  assert(loaded.stored.soundEnabled === false, 'soundEnabled preserved');
  assertDeepEqual(loaded.stored.unlockedStickerIds, ['stk_fennec'], 'missing stickers defaulted');
  assert(loaded.stored.activeCompanionId === 'stk_fennec', 'missing companion defaulted');
  assertDeepEqual(
    loaded.stored.byLevel['1P']?.masteredLetterIds,
    ['alif', 'ba', 'sin'],
    'masteredLetterIds preserved and deduplicated'
  );
  assert(
    loaded.stored.byLevel['1P']?.numbersLevel === DEFAULT_NUMBER_LEVEL,
    'missing numbersLevel defaulted to level-10'
  );
});

runTest('12A.4 Unknown extra historical fields & unknown numbersLevel in v1 handled non-destructively', () => {
  const v1WithExtra = {
    stars: 12,
    totalEarnedStars: 12,
    streak: 2,
    masteredLetterIds: ['alif', 'ba'],
    unlockedStickerIds: ['stk_fennec'],
    activeCompanionId: 'stk_fennec',
    gamesPlayed: 3,
    soundEnabled: true,
    numbersLevel: 'obsolete-level',
    customBetaFlag: true,
    legacyNote: 'kept-safe',
  };
  const migrated = migrateProgressV1ToV2(v1WithExtra);
  assert(migrated.ok, 'Migration with extra fields should succeed');
  assert(
    migrated.data.byLevel['1P']?.numbersLevel === DEFAULT_NUMBER_LEVEL,
    'Invalid historical numbersLevel falls back cleanly to level-10'
  );
  assertDeepEqual(
    migrated.data.legacyExtraFields,
    { customBetaFlag: true, legacyNote: 'kept-safe' },
    'Extra historical fields must be preserved'
  );
});

runTest('12A.5 Idempotence: valid v2 is loaded directly and NEVER re-migrated from historical v1', () => {
  const oldV1 = JSON.stringify({
    stars: 5,
    totalEarnedStars: 5,
    streak: 1,
    masteredLetterIds: ['alif'],
    unlockedStickerIds: ['stk_fennec'],
    activeCompanionId: 'stk_fennec',
    gamesPlayed: 0,
    soundEnabled: true,
    numbersLevel: 'level-10',
  });

  const newerV2: StoredProgressV2 = {
    schemaVersion: 2,
    schoolLevelId: '1P',
    stars: 99,
    totalEarnedStars: 120,
    streak: 9,
    unlockedStickerIds: ['stk_fennec', 'stk_lion'],
    activeCompanionId: 'stk_lion',
    gamesPlayed: 30,
    soundEnabled: false,
    byLevel: {
      '1P': {
        masteredLetterIds: ['alif', 'ba', 'ta', 'mim'],
        numbersLevel: 'level-20',
      },
    },
  };

  const storage = createMemoryStorage({
    [PROGRESS_STORAGE_KEY_V1]: oldV1,
    [PROGRESS_STORAGE_KEY_V2]: JSON.stringify(newerV2),
  });

  const firstLoad = loadOrMigrateProgress(storage, curriculumManager);
  assert(firstLoad.status === 'loaded-v2', `Expected loaded-v2, got ${firstLoad.status}`);
  assert(firstLoad.stored.stars === 99, 'Must keep v2 stars, never overwrite from v1');
  assert(storage.writeCount === 0, 'Loading valid v2 must not rewrite storage');
  assert(storage.getItem(PROGRESS_STORAGE_KEY_V1) === oldV1, 'v1 backup still intact');

  // Second reload produces identical result
  const secondLoad = loadOrMigrateProgress(storage, curriculumManager);
  assert(secondLoad.status === 'loaded-v2', 'Second reload still loaded-v2');
  assertDeepEqual(secondLoad.stored, firstLoad.stored, 'Reload must be strictly idempotent');
});

runTest('12A.6 Deterministic migration & isolation from other Alif localStorage keys', () => {
  const otherKeys: Record<string, string> = {
    alif_audio_mode_v1: 'local-only',
    alif_daily_quota_suspended_until_v1: '1799999999999',
    alif_installation_id_v1: 'inst-abc-123',
    alif_vocal_online_consent_v1: 'granted',
  };
  const v1Payload = {
    stars: 14,
    totalEarnedStars: 20,
    streak: 3,
    masteredLetterIds: ['alif', 'dal'],
    unlockedStickerIds: ['stk_fennec'],
    activeCompanionId: 'stk_fennec',
    gamesPlayed: 4,
    soundEnabled: true,
    numbersLevel: 'level-20',
  };

  const run1 = migrateProgressV1ToV2(v1Payload);
  const run2 = migrateProgressV1ToV2(v1Payload);
  assert(run1.ok && run2.ok, 'Both migrations must succeed');
  assertDeepEqual(run1.data, run2.data, 'Migration must be deterministic');

  const storage = createMemoryStorage({
    ...otherKeys,
    [PROGRESS_STORAGE_KEY_V1]: JSON.stringify(v1Payload),
  });

  const loaded = loadOrMigrateProgress(storage, curriculumManager);
  assert(loaded.status === 'migrated-from-v1', 'Migration succeeded');
  for (const [k, v] of Object.entries(otherKeys)) {
    assert(storage.getItem(k) === v, `Unrelated key ${k} must remain untouched`);
  }
});

// ---------------------------------------------------------------------------
// 12B — Error handling & resilience
// ---------------------------------------------------------------------------
runTest('12B.1 Corrupt v1 JSON: no crash, [AlifProgress] diagnostic, v1 preserved intact, no destructive write', () => {
  const corruptRaw = '{broken_json_v1: [1, 2';
  const storage = createMemoryStorage({
    [PROGRESS_STORAGE_KEY_V1]: corruptRaw,
  });

  const { result, errors } = captureConsoleLogs(() =>
    loadOrMigrateProgress(storage, curriculumManager)
  );

  assert(result.status === 'error-corrupt-v1', `Expected error-corrupt-v1, got ${result.status}`);
  assert(result.preserveStorageOnMount === true, 'Must protect storage from overwrite on mount');
  assert(storage.getItem(PROGRESS_STORAGE_KEY_V1) === corruptRaw, 'Corrupt v1 must remain intact');
  assert(storage.getItem(PROGRESS_STORAGE_KEY_V2) === null, 'Must not write default v2 over corrupt v1');
  assert(storage.writeCount === 0, 'Zero writes on corrupt v1');
  assert(
    errors.some((e) => e.includes('[AlifProgress]') && e.includes('CORRUPT_V1_JSON')),
    'Must emit [AlifProgress] CORRUPT_V1_JSON diagnostic'
  );
  assert(
    errors.every((e) => !e.includes(corruptRaw)),
    'Diagnostic log must not dump raw user payload'
  );
});

runTest('12B.2 Corrupt v1 structure (array/null/primitive): no crash, diagnostic emitted, v1 untouched', () => {
  for (const raw of ['[]', 'null', '"just-a-string"', '12345']) {
    const storage = createMemoryStorage({ [PROGRESS_STORAGE_KEY_V1]: raw });
    const { result, errors } = captureConsoleLogs(() =>
      loadOrMigrateProgress(storage, curriculumManager)
    );
    assert(result.status === 'error-corrupt-v1', `Expected error-corrupt-v1 for ${raw}`);
    assert(result.preserveStorageOnMount === true, 'preserveStorageOnMount must be true');
    assert(storage.getItem(PROGRESS_STORAGE_KEY_V1) === raw, 'Raw v1 must remain untouched');
    assert(
      errors.some((e) => e.includes('[AlifProgress]') && e.includes('CORRUPT_V1_STRUCTURE')),
      'Expected CORRUPT_V1_STRUCTURE diagnostic'
    );
  }
});

runTest('12B.3 Corrupt v2 JSON: no crash, diagnostic emitted, raw v2 and v1 untouched', () => {
  const corruptV2 = '{"schemaVersion":2, broken';
  const intactV1 = JSON.stringify({ stars: 50, masteredLetterIds: ['alif', 'ba'] });
  const storage = createMemoryStorage({
    [PROGRESS_STORAGE_KEY_V2]: corruptV2,
    [PROGRESS_STORAGE_KEY_V1]: intactV1,
  });

  const { result, errors } = captureConsoleLogs(() =>
    loadOrMigrateProgress(storage, curriculumManager)
  );

  assert(result.status === 'error-corrupt-v2', `Expected error-corrupt-v2, got ${result.status}`);
  assert(result.preserveStorageOnMount === true, 'Must not overwrite corrupt v2');
  assert(storage.getItem(PROGRESS_STORAGE_KEY_V2) === corruptV2, 'Corrupt v2 preserved intact');
  assert(storage.getItem(PROGRESS_STORAGE_KEY_V1) === intactV1, 'v1 backup preserved intact');
  assert(storage.writeCount === 0, 'Zero writes on corrupt v2');
  assert(
    errors.some((e) => e.includes('[AlifProgress]') && e.includes('CORRUPT_V2_JSON')),
    'Must emit CORRUPT_V2_JSON diagnostic'
  );
});

runTest('12B.4 Corrupt v2 structure (invalid fields / negative stars / bad byLevel): rejected safely without overwrite', () => {
  const badV2 = JSON.stringify({
    schemaVersion: 2,
    schoolLevelId: '1P',
    stars: -5,
    totalEarnedStars: 10,
    streak: 1,
    unlockedStickerIds: ['stk_fennec'],
    activeCompanionId: 'stk_fennec',
    gamesPlayed: 0,
    soundEnabled: true,
    byLevel: { '1P': { masteredLetterIds: ['alif'], numbersLevel: 'level-10' } },
  });
  const storage = createMemoryStorage({ [PROGRESS_STORAGE_KEY_V2]: badV2 });

  const { result, errors } = captureConsoleLogs(() =>
    loadOrMigrateProgress(storage, curriculumManager)
  );

  assert(result.status === 'error-corrupt-v2', `Expected error-corrupt-v2, got ${result.status}`);
  assert(result.preserveStorageOnMount === true, 'Must protect raw v2');
  assert(storage.getItem(PROGRESS_STORAGE_KEY_V2) === badV2, 'Raw v2 untouched');
  assert(
    errors.some((e) => e.includes('[AlifProgress]') && e.includes('CORRUPT_V2_STRUCTURE')),
    'Must emit CORRUPT_V2_STRUCTURE diagnostic'
  );
});

runTest('12B.5 Unsupported future schemaVersion (e.g. 99): distinct diagnostic, zero silent reset', () => {
  const futureV2 = JSON.stringify({
    schemaVersion: 99,
    schoolLevelId: '1P',
    stars: 300,
    byLevel: {},
  });
  const storage = createMemoryStorage({ [PROGRESS_STORAGE_KEY_V2]: futureV2 });

  const { result, errors } = captureConsoleLogs(() =>
    loadOrMigrateProgress(storage, curriculumManager)
  );

  assert(
    result.status === 'error-unsupported-schema',
    `Expected error-unsupported-schema, got ${result.status}`
  );
  assert(result.preserveStorageOnMount === true, 'Must never overwrite future schema');
  assert(storage.getItem(PROGRESS_STORAGE_KEY_V2) === futureV2, 'Future schema payload untouched');
  assert(
    errors.some((e) => e.includes('[AlifProgress]') && e.includes('UNSUPPORTED_SCHEMA_VERSION')),
    'Must emit UNSUPPORTED_SCHEMA_VERSION diagnostic'
  );
});

runTest('12B.6 Storage unavailable (null) & storage read failure: graceful in-memory fallback', () => {
  const unavailable = captureConsoleLogs(() => loadOrMigrateProgress(null, curriculumManager));
  assert(
    unavailable.result.status === 'error-storage-unavailable',
    `Expected error-storage-unavailable, got ${unavailable.result.status}`
  );
  assert(unavailable.result.preserveStorageOnMount === true, 'preserveStorageOnMount true');
  assert(
    unavailable.warns.some((w) => w.includes('[AlifProgress]') && w.includes('STORAGE_UNAVAILABLE')),
    'Must emit STORAGE_UNAVAILABLE warn'
  );

  const throwingReadStorage: StorageAdapter = {
    getItem(): string | null {
      const err = new Error('Storage access denied');
      err.name = 'SecurityError';
      throw err;
    },
    setItem(): void {},
  };
  const readFail = captureConsoleLogs(() =>
    loadOrMigrateProgress(throwingReadStorage, curriculumManager)
  );
  assert(
    readFail.result.status === 'error-storage-read',
    `Expected error-storage-read, got ${readFail.result.status}`
  );
  assert(readFail.result.preserveStorageOnMount === true, 'preserveStorageOnMount true');
  assert(
    readFail.errors.some((e) => e.includes('[AlifProgress]') && e.includes('STORAGE_READ_ERROR')),
    'Must emit STORAGE_READ_ERROR'
  );
});

runTest('12B.7 Interrupted migration (write QuotaExceededError then recovery on next reload): zero data loss', () => {
  const v1Raw = JSON.stringify({
    stars: 33,
    totalEarnedStars: 55,
    streak: 4,
    masteredLetterIds: ['alif', 'ba', 'ta', 'jim'],
    unlockedStickerIds: ['stk_fennec', 'stk_camel'],
    activeCompanionId: 'stk_camel',
    gamesPlayed: 11,
    soundEnabled: false,
    numbersLevel: 'level-20',
  });

  let allowWrites = false;
  const backing = new Map<string, string>([[PROGRESS_STORAGE_KEY_V1, v1Raw]]);
  const flakyStorage: StorageAdapter = {
    getItem(key: string): string | null {
      return backing.has(key) ? backing.get(key)! : null;
    },
    setItem(key: string, value: string): void {
      if (!allowWrites) {
        const err = new Error('Quota exceeded');
        err.name = 'QuotaExceededError';
        throw err;
      }
      backing.set(key, value);
    },
  };

  // Attempt 1: write fails during migration
  const attempt1 = captureConsoleLogs(() => loadOrMigrateProgress(flakyStorage, curriculumManager));
  assert(
    attempt1.result.status === 'error-migration-write',
    `Expected error-migration-write, got ${attempt1.result.status}`
  );
  assert(attempt1.result.stored.stars === 33, 'Migrated progress still usable in memory');
  assertDeepEqual(
    attempt1.result.stored.byLevel['1P']?.masteredLetterIds,
    ['alif', 'ba', 'ta', 'jim'],
    'Migrated letters usable in memory'
  );
  assert(backing.get(PROGRESS_STORAGE_KEY_V1) === v1Raw, 'v1 backup untouched after write failure');
  assert(!backing.has(PROGRESS_STORAGE_KEY_V2), 'No partial v2 left behind');
  assert(
    attempt1.errors.some((e) => e.includes('[AlifProgress]') && e.includes('MIGRATION_WRITE_ERROR')),
    'Must emit MIGRATION_WRITE_ERROR'
  );

  // Attempt 2: storage recovers -> migration completes cleanly from intact v1
  allowWrites = true;
  const attempt2 = loadOrMigrateProgress(flakyStorage, curriculumManager);
  assert(attempt2.status === 'migrated-from-v1', `Expected migrated-from-v1, got ${attempt2.status}`);
  assert(attempt2.stored.stars === 33, 'Recovered stars exact');
  assert(backing.get(PROGRESS_STORAGE_KEY_V1) === v1Raw, 'v1 backup still intact');
  assert(backing.has(PROGRESS_STORAGE_KEY_V2), 'v2 persisted after recovery');
});

runTest('12B.8 Corrupted read-back during migration detected by verification step (MIGRATION_VERIFY_ERROR)', () => {
  const v1Raw = JSON.stringify({ stars: 25, masteredLetterIds: ['alif', 'ba'] });
  const backing = new Map<string, string>([[PROGRESS_STORAGE_KEY_V1, v1Raw]]);
  const truncatingStorage: StorageAdapter = {
    getItem(key: string): string | null {
      return backing.has(key) ? backing.get(key)! : null;
    },
    setItem(key: string, value: string): void {
      // Simulate truncated write
      backing.set(key, value.slice(0, 12));
    },
  };

  const { result, errors } = captureConsoleLogs(() =>
    loadOrMigrateProgress(truncatingStorage, curriculumManager)
  );
  assert(result.status === 'error-migration-write', 'Must flag failed read-back verification');
  assert(result.preserveStorageOnMount === true, 'preserveStorageOnMount true');
  assert(result.stored.stars === 25, 'In-memory migrated data still usable');
  assert(backing.get(PROGRESS_STORAGE_KEY_V1) === v1Raw, 'v1 intact');
  assert(
    errors.some((e) => e.includes('[AlifProgress]') && e.includes('MIGRATION_VERIFY_ERROR')),
    'Must emit MIGRATION_VERIFY_ERROR'
  );
});

runTest('12B.9 Privacy: [AlifProgress] logs never contain user mastered letters or sticker lists', () => {
  const secretLetter = 'SENSITIVE_USER_TOKEN_XYZ';
  const badV2 = JSON.stringify({
    schemaVersion: 2,
    schoolLevelId: '1P',
    stars: -1,
    unlockedStickerIds: [secretLetter],
  });
  const storage = createMemoryStorage({ [PROGRESS_STORAGE_KEY_V2]: badV2 });
  const { warns, errors } = captureConsoleLogs(() =>
    loadOrMigrateProgress(storage, curriculumManager)
  );
  const allLogs = [...warns, ...errors].join('\n');
  assert(!allLogs.includes(secretLetter), 'Logs must never leak user payload contents');
});

// ---------------------------------------------------------------------------
// 12C — Multi-level isolation (1P -> 2P -> 1P) using test-only 2P fixture
// ---------------------------------------------------------------------------
const unavailable3pManager = createCurriculumManager({
  '1P': DEFAULT_CURRICULUM_SOURCES['1P'],
  '2P': DEFAULT_CURRICULUM_SOURCES['2P'],
});

runTest('12C.1 Registered programs are coherent and 1P and 2P are active', () => {
  for (const [id, raw] of Object.entries(DEFAULT_CURRICULUM_SOURCES)) {
    const result = validateCurriculum(raw);
    assert(result.valid && result.curriculum?.metadata.id === id, id + ' must be a valid discovered program');
  }
  assert(curriculumManager.hasCurriculum('1P'), '1P active');
  assert(curriculumManager.hasCurriculum('2P'), '2P active');
  assert(!unavailable3pManager.hasCurriculum('3P'), '3P unavailable in the fallback test manager');
});

runTest('12C.2 Switching to unavailable 3P in an isolated manager is rejected cleanly without mutating state', () => {
  const storage = createMemoryStorage();
  const initial = loadOrMigrateProgress(storage, unavailable3pManager).stored;

  const { result, warns } = captureConsoleLogs(() =>
    applySetSchoolLevel(initial, '3P', unavailable3pManager)
  );
  assert(result.accepted === false, 'Switch to inactive 3P must be rejected');
  assert(result.next === initial, 'State reference must remain unchanged');
  assert(
    warns.some((w) => w.includes('[AlifProgress]') && w.includes('REJECTED_LEVEL_SWITCH')),
    'Must log REJECTED_LEVEL_SWITCH'
  );
});

runTest('12C.3 Stored v2 with schoolLevelId="3P" falls back safely to 1P in an isolated manager WITHOUT mutating stored preference', () => {
  const v2With3p: StoredProgressV2 = {
    schemaVersion: 2,
    schoolLevelId: '3P',
    stars: 40,
    totalEarnedStars: 40,
    streak: 3,
    unlockedStickerIds: ['stk_fennec'],
    activeCompanionId: 'stk_fennec',
    gamesPlayed: 6,
    soundEnabled: true,
    byLevel: {
      '1P': { masteredLetterIds: ['alif', 'ba'], numbersLevel: 'level-20' },
      '3P': { masteredLetterIds: ['jim'], numbersLevel: 'level-10' },
    },
  };
  const storage = createMemoryStorage({
    [PROGRESS_STORAGE_KEY_V2]: JSON.stringify(v2With3p),
  });

  const { result, warns } = captureConsoleLogs(() =>
    loadOrMigrateProgress(storage, unavailable3pManager)
  );

  assert(result.status === 'loaded-v2', `Expected loaded-v2, got ${result.status}`);
  assert(result.activeSchoolLevelId === '1P', 'Active level must fall back to 1P');
  assert(result.usedLevelFallback === true, 'usedLevelFallback must be true');
  assert(result.stored.schoolLevelId === '3P', 'Stored preference "3P" MUST NOT be overwritten');
  assertDeepEqual(
    result.stored.byLevel['3P']?.masteredLetterIds,
    ['jim'],
    'Stored 3P progress preserved untouched'
  );
  assert(
    warns.some((w) => w.includes('[AlifProgress]') && w.includes('LEVEL_FALLBACK')),
    'Must log [AlifProgress] LEVEL_FALLBACK'
  );
});

runTest('12C.4 Full multi-level round-trip 1P -> 2P -> 1P -> 2P isolates pedagogical progress & shares global rewards', () => {
  const multiManager = createCurriculumManager({
    '1P': raw1pCurriculum,
    '2P': buildTestOnly2pCurriculumFixture(),
  });
  assert(multiManager.hasCurriculum('1P') && multiManager.hasCurriculum('2P'), 'Test manager has 1P and 2P');

  const storage = createMemoryStorage();
  let state = loadOrMigrateProgress(storage, multiManager).stored;

  // Progress on 1P
  state = applyMarkLetterMastered(state, 'ba', '1P').next;
  state = applyMarkLetterMastered(state, 'ta', '1P').next;
  state = applySetNumbersLevel(state, 'level-20', '1P');
  state = applyAwardStars(state, 10);
  state = applyIncrementGamesPlayed(state);
  state = applyUnlockSticker(state, 'stk_camel', 5).next;
  state = applySetActiveCompanion(state, 'stk_camel').next;
  state = applyToggleSound(state); // false

  const starsAfter1P = state.stars; // 6 + 2 + 2 + 10 - 5 = 15
  assert(starsAfter1P === 15, `Expected 15 stars after 1P, got ${starsAfter1P}`);

  // Switch 1P -> 2P
  const to2p = applySetSchoolLevel(state, '2P', multiManager);
  assert(to2p.accepted === true, 'Switch to active test 2P must succeed');
  state = to2p.next;

  const view2pInitial = projectPlayerProgress(state, '2P');
  assert(view2pInitial.schoolLevelId === '2P', 'Projected level is 2P');
  assert(view2pInitial.stars === 15, 'Global stars shared on 2P');
  assert(view2pInitial.activeCompanionId === 'stk_camel', 'Global companion shared on 2P');
  assert(view2pInitial.soundEnabled === false, 'Global sound preference shared on 2P');
  assertDeepEqual(view2pInitial.masteredLetterIds, [], '2P starts with empty masteredLetterIds');
  assert(
    view2pInitial.numbersLevel === DEFAULT_NUMBER_LEVEL,
    '2P starts with default numbersLevel level-10'
  );

  // Progress on 2P
  state = applyMarkLetterMastered(state, 'jim', '2P').next;
  state = applyMarkLetterMastered(state, 'ha', '2P').next;
  state = applySetNumbersLevel(state, 'level-20', '2P');
  state = applyAwardStars(state, 6);

  // Switch back 2P -> 1P
  const backTo1p = applySetSchoolLevel(state, '1P', multiManager);
  assert(backTo1p.accepted === true, 'Switch back to 1P must succeed');
  state = backTo1p.next;

  const view1pAfter = projectPlayerProgress(state, '1P');
  assertDeepEqual(
    view1pAfter.masteredLetterIds,
    ['alif', 'ba', 'ta'],
    '1P masteredLetterIds must be completely unaffected by 2P activity'
  );
  assert(view1pAfter.numbersLevel === 'level-20', '1P numbersLevel untouched');
  assert(view1pAfter.stars === 25, `Global stars include 2P gains (15 + 2 + 2 + 6 = 25), got ${view1pAfter.stars}`);

  // Switch again 1P -> 2P to verify 2P progress was preserved
  const backTo2p = applySetSchoolLevel(state, '2P', multiManager);
  assert(backTo2p.accepted === true, 'Switch back to 2P must succeed');
  state = backTo2p.next;
  const view2pAfter = projectPlayerProgress(state, '2P');
  assertDeepEqual(view2pAfter.masteredLetterIds, ['jim', 'ha'], '2P masteredLetterIds preserved');
  assert(view2pAfter.numbersLevel === 'level-20', '2P numbersLevel preserved');

  // Persist & reload from storage
  const saved = saveStoredProgressV2(state, storage);
  assert(saved.ok === true, 'Multi-level v2 save must succeed');

  const reloaded = loadOrMigrateProgress(storage, multiManager);
  assert(reloaded.status === 'loaded-v2', 'Reloaded multi-level v2');
  assertDeepEqual(
    reloaded.stored.byLevel['1P'],
    { masteredLetterIds: ['alif', 'ba', 'ta'], numbersLevel: 'level-20' },
    'Reloaded 1P bucket exact'
  );
  assertDeepEqual(
    reloaded.stored.byLevel['2P'],
    { masteredLetterIds: ['jim', 'ha'], numbersLevel: 'level-20' },
    'Reloaded 2P bucket exact'
  );
});

runTest('12C.5 Level-scoped target mutation never leaks across levels', () => {
  const multiManager = createCurriculumManager({
    '1P': raw1pCurriculum,
    '2P': buildTestOnly2pCurriculumFixture(),
  });
  let state = loadOrMigrateProgress(createMemoryStorage(), multiManager).stored;
  state = applySetSchoolLevel(state, '2P', multiManager).next;

  // Target explicitly 1P while active schoolLevelId is 2P
  state = applyMarkLetterMastered(state, 'shin', '1P').next;
  assert(
    state.byLevel['1P']?.masteredLetterIds.includes('shin') === true,
    'Target 1P updated'
  );
  assert(
    state.byLevel['2P']?.masteredLetterIds.includes('shin') === false,
    'Active 2P must not receive 1P-targeted mutation'
  );
});

// ---------------------------------------------------------------------------
// 12D — React integration, reset non-resurrection, zero network/IDB
// ---------------------------------------------------------------------------
runTest('12D.1 React provider integration: ProgressProvider -> CurriculumProvider stay 100% consistent', () => {
  const renderCase = (
    storage: StorageAdapter,
    manager?: ReturnType<typeof createCurriculumManager>
  ) => {
    const observed = {
      progressLevel: '',
      storedLevel: '',
      curriculumLevel: '',
      stars: -1,
      letters: '',
      numbersLevel: '',
    };

    const Probe: React.FC = () => {
      const p = useProgress();
      const c = useCurriculum();
      observed.progressLevel = p.schoolLevelId;
      observed.storedLevel = p.storedSchoolLevelId;
      observed.curriculumLevel = c.activeLevelId;
      observed.stars = p.progress.stars;
      observed.letters = p.progress.masteredLetterIds.join(',');
      observed.numbersLevel = p.progress.numbersLevel;
      return React.createElement('div', null, `${p.schoolLevelId}|${c.activeLevelId}`);
    };

    const Bridge: React.FC = () => {
      const { schoolLevelId } = useProgress();
      return React.createElement(CurriculumProvider, {
        manager,
        levelId: schoolLevelId,
        children: React.createElement(Probe),
      });
    };

    const html = renderToStaticMarkup(
      React.createElement(ProgressProvider, {
        storage,
        manager,
        children: React.createElement(Bridge),
      })
    );
    return { html, observed };
  };

  // Case A: Migrated v1 in production manager
  const storageA = createMemoryStorage({
    [PROGRESS_STORAGE_KEY_V1]: JSON.stringify({
      stars: 28,
      totalEarnedStars: 28,
      streak: 2,
      masteredLetterIds: ['alif', 'ba', 'mim'],
      unlockedStickerIds: ['stk_fennec'],
      activeCompanionId: 'stk_fennec',
      gamesPlayed: 5,
      soundEnabled: true,
      numbersLevel: 'level-20',
    }),
  });
  const caseA = renderCase(storageA);
  assert(caseA.html.includes('1P|1P'), `Expected 1P|1P, got ${caseA.html}`);
  assert(
    caseA.observed.progressLevel === '1P' && caseA.observed.curriculumLevel === '1P',
    'Both contexts on 1P'
  );
  assert(caseA.observed.stars === 28, 'Projected stars match v1');
  assert(caseA.observed.letters === 'alif,ba,mim', 'Projected letters match v1');
  assert(caseA.observed.numbersLevel === 'level-20', 'Projected numbersLevel match v1');

  // Case B: v2 on 2P with test-only 2P manager
  const multiManager = createCurriculumManager({
    '1P': raw1pCurriculum,
    '2P': buildTestOnly2pCurriculumFixture(),
  });
  const v2On2p: StoredProgressV2 = {
    schemaVersion: 2,
    schoolLevelId: '2P',
    stars: 64,
    totalEarnedStars: 80,
    streak: 4,
    unlockedStickerIds: ['stk_fennec'],
    activeCompanionId: 'stk_fennec',
    gamesPlayed: 12,
    soundEnabled: true,
    byLevel: {
      '1P': { masteredLetterIds: ['alif'], numbersLevel: 'level-10' },
      '2P': { masteredLetterIds: ['qaf', 'kaf'], numbersLevel: 'level-20' },
    },
  };
  const storageB = createMemoryStorage({ [PROGRESS_STORAGE_KEY_V2]: JSON.stringify(v2On2p) });
  const caseB = renderCase(storageB, multiManager);
  assert(caseB.html.includes('2P|2P'), `Expected 2P|2P, got ${caseB.html}`);
  assert(
    caseB.observed.progressLevel === '2P' && caseB.observed.curriculumLevel === '2P',
    'Both contexts on 2P'
  );
  assert(caseB.observed.letters === 'qaf,kaf', 'Projected letters come from 2P bucket');
  assert(caseB.observed.numbersLevel === 'level-20', 'Projected numbersLevel comes from 2P bucket');

  // Case C: v2 on unavailable 3P with isolated manager -> both fallback consistently to 1P, stored preference kept
  const v2On3p: StoredProgressV2 = {
    ...v2On2p,
    schoolLevelId: '3P',
    byLevel: {
      '1P': { masteredLetterIds: ['alif'], numbersLevel: 'level-10' },
      '3P': { masteredLetterIds: ['qaf', 'kaf'], numbersLevel: 'level-20' },
    },
  };
  const storageC = createMemoryStorage({ [PROGRESS_STORAGE_KEY_V2]: JSON.stringify(v2On3p) });
  const { result: caseC } = captureConsoleLogs(() => renderCase(storageC, unavailable3pManager));
  assert(caseC.html.includes('1P|1P'), `Expected fallback 1P|1P, got ${caseC.html}`);
  assert(
    caseC.observed.progressLevel === '1P' && caseC.observed.curriculumLevel === '1P',
    'Both fell back to 1P'
  );
  assert(caseC.observed.storedLevel === '3P', 'Stored preference 3P preserved');
  assert(caseC.observed.letters === 'alif', 'Fallback displays 1P bucket safely');
});

runTest('12D.2 Explicit resetProgress writes clean v2 so reload NEVER resurrects historical v1', () => {
  const historicalV1 = JSON.stringify({
    stars: 77,
    totalEarnedStars: 99,
    streak: 8,
    masteredLetterIds: ['alif', 'ba', 'ta', 'tha', 'jim'],
    unlockedStickerIds: ['stk_fennec', 'stk_lion'],
    activeCompanionId: 'stk_lion',
    gamesPlayed: 22,
    soundEnabled: false,
    numbersLevel: 'level-20',
  });
  const storage = createMemoryStorage({
    [PROGRESS_STORAGE_KEY_V1]: historicalV1,
    alif_audio_mode_v1: 'gemini-live',
  });

  // Step 1: initial launch migrates v1 -> v2
  const first = loadOrMigrateProgress(storage, curriculumManager);
  assert(first.status === 'migrated-from-v1', 'Initial migration succeeded');
  assert(first.stored.stars === 77, 'Initial stars migrated');

  // Step 2: explicit reset writes clean valid v2 (never deletes v2, never clears localStorage, never deletes v1)
  const cleanV2 = createResetStoredProgressV2();
  const saveRes = saveStoredProgressV2(cleanV2, storage);
  assert(saveRes.ok === true, 'Clean v2 reset saved');

  // Step 3: reload after reset MUST load clean v2 and NEVER re-import v1!
  const afterReload = loadOrMigrateProgress(storage, curriculumManager);
  assert(afterReload.status === 'loaded-v2', `Expected loaded-v2 after reset, got ${afterReload.status}`);
  assert(afterReload.stored.stars === 6, 'Reset stars must stay at 6, not resurrected to 77');
  assertDeepEqual(
    afterReload.stored.byLevel['1P']?.masteredLetterIds,
    ['alif'],
    'Reset letters must stay at ["alif"], not resurrected from v1'
  );
  assert(
    afterReload.stored.byLevel['1P']?.numbersLevel === DEFAULT_NUMBER_LEVEL,
    'Reset numbersLevel must stay at level-10'
  );
  assert(
    storage.getItem(PROGRESS_STORAGE_KEY_V1) === historicalV1,
    'Historical v1 backup remains intact'
  );
  assert(
    storage.getItem('alif_audio_mode_v1') === 'gemini-live',
    'Unrelated audio key preserved during reset'
  );
});

runTest('12D.3 Zero network requests (fetch) during load, migration, save, and provider render', () => {
  const origFetch = globalThis.fetch;
  let fetchCalls = 0;
  globalThis.fetch = ((..._args: unknown[]) => {
    fetchCalls += 1;
    throw new Error('Network call forbidden in progress/curriculum layer');
  }) as typeof fetch;

  try {
    const storage = createMemoryStorage({
      [PROGRESS_STORAGE_KEY_V1]: JSON.stringify({
        stars: 10,
        masteredLetterIds: ['alif', 'ba'],
        numbersLevel: 'level-20',
      }),
    });
    const loaded = loadOrMigrateProgress(storage, curriculumManager);
    saveStoredProgressV2(loaded.stored, storage);
    renderToStaticMarkup(
      React.createElement(ProgressProvider, {
        storage,
        children: React.createElement(CurriculumProvider, {
          levelId: '1P',
          children: React.createElement('span', null, 'ok'),
        }),
      })
    );
    assert(fetchCalls === 0, `Expected 0 fetch calls, got ${fetchCalls}`);
  } finally {
    globalThis.fetch = origFetch;
  }
});

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------
const passed = results.filter((r) => r.passed).length;
const failed = results.filter((r) => !r.passed).length;

console.log(`\nRésultat : ${passed}/${results.length} tests réussis, ${failed} échec(s).`);

if (failed > 0) {
  process.exit(1);
}

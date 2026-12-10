/**
 * Automated verification suite for ALIF-CURRICULUM-SCHEMA-01:
 * ApplicationConfig, LanguageConfig, program/discipline identity, real runtime
 * capability checks, 3-scope validation, legacy 1P compatibility, and pre-build failure.
 *
 * Covers all Section 15 mandatory checks with zero network requests and zero extra dependencies.
 * Run with: npx tsx scripts/test-curriculum-schema.ts
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import raw1pCurriculum from '../src/curriculum/levels/1p/curriculum.json';
import {
  DEFAULT_APPLICATION_CONFIG_SOURCE,
  DEFAULT_ARABIC_LANGUAGE_CONFIG_SOURCE,
  IMPLEMENTED_ENGINE_CAPABILITIES,
  IMPLEMENTED_LANGUAGE_IDS,
  validateApplicationConfig,
  validateConfigurationStack,
  validateLanguageConfig,
} from '../src/curriculum/configValidator';
import { validateCurriculum } from '../src/curriculum/curriculumValidator';
import { CURRICULUM_SCHEMA_VERSION, KNOWN_ACTIVITY_IDS } from '../src/curriculum/types';

const ROOT_DIR = path.resolve(process.cwd());
const workspaceFileExists = (relPath: string) => fs.existsSync(path.resolve(ROOT_DIR, relPath));

// Block all network requests to guarantee 100% offline execution
let fetchCalls = 0;
const originalFetch = globalThis.fetch;
(globalThis as unknown as { fetch: typeof fetch }).fetch = (async () => {
  fetchCalls += 1;
  throw new Error('Unexpected network fetch during ALIF-CURRICULUM-SCHEMA-01 test suite');
}) as typeof fetch;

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

console.log('\n=== ALIF-CURRICULUM-SCHEMA-01 — Suite de qualification des fondations contractuelles ===\n');

test('1. Production ApplicationConfig (Alif ar/fr/1P) passes structural, coherence, and compatibility checks', () => {
  const res = validateApplicationConfig(DEFAULT_APPLICATION_CONFIG_SOURCE, {
    fileExists: workspaceFileExists,
  });
  assert(res.valid, `ApplicationConfig must be valid: ${res.issues.map((i) => i.message).join('; ')}`);
  assertEqual(res.data.appId, 'alif', 'appId must be alif');
  assertEqual(res.data.name, 'Alif', 'name must be Alif');
  assertEqual(res.data.targetLanguageId, 'ar', 'targetLanguageId must be ar');
  assertEqual(res.data.uiLanguageId, 'fr', 'uiLanguageId must be fr');
  assertEqual(res.data.instructionLanguageId, 'fr', 'instructionLanguageId must be fr');
  assertEqual(res.data.translationLanguageId, 'fr', 'translationLanguageId must be fr');
  assertEqual(res.data.defaultSchoolLevelId, '1P', 'defaultSchoolLevelId must be 1P');
  assertEqual(res.data.menuConfigRef, undefined, 'Must not point to a non-existent menus.json');
});

test('2. Production Arabic LanguageConfig passes all checks and matches real implemented capabilities', () => {
  const res = validateLanguageConfig(DEFAULT_ARABIC_LANGUAGE_CONFIG_SOURCE, {
    fileExists: workspaceFileExists,
  });
  assert(res.valid, `Arabic LanguageConfig must be valid: ${res.issues.map((i) => i.message).join('; ')}`);
  assertEqual(res.data.id, 'ar', 'language id must be ar');
  assertEqual(res.data.bcp47, 'ar', 'bcp47 must be ar');
  assertEqual(res.data.script, 'Arab', 'script must be Arab');
  assertEqual(res.data.readingDirection, 'rtl', 'readingDirection must be rtl');
  assertEqual(res.data.writingDirection, 'rtl', 'writingDirection must be rtl');
  assertEqual(res.data.typography.fontClass, 'font-arabic', 'fontClass must be font-arabic');
  assertEqual(res.data.audio.ttsLocale, 'ar-SA', 'ttsLocale must be ar-SA');
  assertEqual(res.data.audio.speechRecognitionLocale, 'ar-SA', 'ASR locale must be ar-SA');
  assertEqual(res.data.audio.defaultVoice, 'Kore', 'defaultVoice must be Kore');

  // Verify unimplemented future capabilities stay strictly false
  assertEqual(res.data.capabilities.letterCase, false, 'letterCase must remain false');
  assertEqual(res.data.capabilities.multiStrokeTracing, false, 'multiStrokeTracing must remain false');
  assertEqual(IMPLEMENTED_ENGINE_CAPABILITIES.letterCase, false, 'engine letterCase must be false');
  assertEqual(IMPLEMENTED_ENGINE_CAPABILITIES.multiStrokeTracing, false, 'engine multiStrokeTracing must be false');
  assertEqual(Array.from(IMPLEMENTED_LANGUAGE_IDS).join(','), 'ar', 'Only ar is implemented today');
});

test('3. Historical 1P curriculum (both current additive & stripped legacy shapes) remains 100% valid', () => {
  const currentRes = validateCurriculum(raw1pCurriculum);
  assert(currentRes.valid, `Current 1P must be valid: ${currentRes.issues.map((i) => i.message).join('; ')}`);
  assertEqual(currentRes.curriculum.schemaVersion, CURRICULUM_SCHEMA_VERSION, 'schemaVersion stays 1');
  assertEqual(currentRes.curriculum.metadata.id, '1P', 'level id stays 1P');
  assertEqual(currentRes.curriculum.metadata.programId, 'alif-1p', 'programId is alif-1p');
  assertEqual(currentRes.curriculum.metadata.defaultDisciplineId, 'arabic-language', 'defaultDisciplineId set');
  assertEqual(currentRes.curriculum.disciplines?.length, 1, '1P declares only the single Arabic discipline');
  assertEqual(currentRes.curriculum.activities.length, KNOWN_ACTIVITY_IDS.length, 'All 11 activities preserved');

  // Verify all difficulties & rewards remain preserved
  const numbersAct = currentRes.curriculum.activities.find((a) => a.id === 'numbers')!;
  assertEqual(numbersAct.difficulties.length, 2, 'Numbers difficulties preserved');
  assertEqual(numbersAct.rewardStars, 1, 'Numbers rewardStars preserved');

  // Verify legacy 1P shape WITHOUT programId / defaultDisciplineId / disciplines STILL passes cleanly
  const legacy1p = cloneJson(raw1pCurriculum) as Record<string, unknown>;
  const legacyMeta = legacy1p.metadata as Record<string, unknown>;
  delete legacyMeta.programId;
  delete legacyMeta.defaultDisciplineId;
  delete legacy1p.disciplines;
  const legacyRes = validateCurriculum(legacy1p);
  assert(legacyRes.valid, 'Legacy 1P JSON without additive fields must stay 100% valid');

  // Full production stack passes cleanly
  const stackRes = validateConfigurationStack({
    application: DEFAULT_APPLICATION_CONFIG_SOURCE,
    language: DEFAULT_ARABIC_LANGUAGE_CONFIG_SOURCE,
    curricula: [currentRes.curriculum],
    options: { fileExists: workspaceFileExists },
  });
  assert(stackRes.valid, `Production config stack must pass: ${stackRes.issues.map((i) => i.message).join('; ')}`);
});

test('4. Rejects unsupported schema version, missing identifiers, invalid direction, and missing file references', () => {
  const badAppVersion = cloneJson(DEFAULT_APPLICATION_CONFIG_SOURCE) as Record<string, unknown>;
  badAppVersion.schemaVersion = 99;
  badAppVersion.appId = '';
  badAppVersion.languageConfigRef = 'src/curriculum/languages/ar/does-not-exist.json';
  badAppVersion.menuConfigRef = 'src/config/menus.json';

  const appRes = validateApplicationConfig(badAppVersion, { fileExists: workspaceFileExists });
  assertEqual(appRes.valid, false, 'Invalid application config must be rejected');
  const appCodes = appRes.issues.map((i) => i.code);
  assert(appCodes.includes('UNSUPPORTED_SCHEMA_VERSION'), 'Must flag UNSUPPORTED_SCHEMA_VERSION');
  assert(appCodes.includes('MISSING_IDENTIFIER'), 'Must flag MISSING_IDENTIFIER');
  assert(appCodes.includes('MISSING_REFERENCE_FILE'), 'Must flag MISSING_REFERENCE_FILE');

  const badLang = cloneJson(DEFAULT_ARABIC_LANGUAGE_CONFIG_SOURCE) as Record<string, unknown>;
  badLang.schemaVersion = 2;
  badLang.readingDirection = 'top-to-bottom';
  badLang.writingDirection = 'up';
  (badLang.resources as Record<string, unknown>).lexicalCatalogRef = 'src/data/nonexistent.json';

  const langRes = validateLanguageConfig(badLang, { fileExists: workspaceFileExists });
  assertEqual(langRes.valid, false, 'Invalid language config must be rejected');
  const langCodes = langRes.issues.map((i) => i.code);
  assert(langCodes.includes('UNSUPPORTED_SCHEMA_VERSION'), 'Must flag language UNSUPPORTED_SCHEMA_VERSION');
  assert(langCodes.includes('INVALID_DIRECTION'), 'Must flag INVALID_DIRECTION');
  assert(langCodes.includes('MISSING_REFERENCE_FILE'), 'Must flag missing language resource reference');
});

test('5. Rejects active unsupported language and unimplemented capabilities while allowing non-active representation', () => {
  // Technical negative fixture for an unimplemented language ('xx')
  const unimplementedApp = cloneJson(DEFAULT_APPLICATION_CONFIG_SOURCE) as Record<string, unknown>;
  unimplementedApp.targetLanguageId = 'en';
  const appRes = validateApplicationConfig(unimplementedApp);
  assertEqual(appRes.valid, false, 'Activating unimplemented language in ApplicationConfig must fail');
  assert(
    appRes.issues.some((i) => i.scope === 'compatibility' && i.code === 'UNSUPPORTED_LANGUAGE'),
    'Must emit compatibility UNSUPPORTED_LANGUAGE'
  );

  // Structural representation of another language works ONLY when requireImplementedLanguage=false
  // AND only if it does NOT claim unimplemented engine capabilities
  const reprLang = cloneJson(DEFAULT_ARABIC_LANGUAGE_CONFIG_SOURCE) as Record<string, unknown>;
  reprLang.id = 'xx';
  reprLang.bcp47 = 'xx';
  reprLang.script = 'Latn';
  reprLang.readingDirection = 'ltr';
  reprLang.writingDirection = 'ltr';
  reprLang.characteristics = {
    hasContextualForms: false,
    hasDiacritics: false,
    hasLetterCase: true,
    preserveDiacriticsInIdentity: false,
  };
  reprLang.capabilities = {
    contextualForms: false,
    shortVowelDiacritics: false,
    letterCase: false,
    singleStrokeTracing: true,
    multiStrokeTracing: false,
    vocalPronunciationEvaluation: false,
    dynamicEnrichment: false,
  };

  const activeUnimpl = validateLanguageConfig(reprLang, { requireImplementedLanguage: true });
  assertEqual(activeUnimpl.valid, false, 'Active unimplemented language must be rejected');
  assert(
    activeUnimpl.issues.some((i) => i.code === 'UNSUPPORTED_LANGUAGE'),
    'Must reject unimplemented language when active'
  );

  const nonActiveRepr = validateLanguageConfig(reprLang, { requireImplementedLanguage: false });
  assert(nonActiveRepr.valid, 'Non-active future language contract representation must validate structurally');

  // Claiming unimplemented capabilities (`multiStrokeTracing: true` or `letterCase: true`) must ALWAYS fail
  const overclaimingLang = cloneJson(DEFAULT_ARABIC_LANGUAGE_CONFIG_SOURCE) as Record<string, unknown>;
  (overclaimingLang.capabilities as Record<string, unknown>).multiStrokeTracing = true;
  (overclaimingLang.characteristics as Record<string, unknown>).hasLetterCase = true;
  (overclaimingLang.capabilities as Record<string, unknown>).letterCase = true;

  const capRes = validateLanguageConfig(overclaimingLang);
  assertEqual(capRes.valid, false, 'Declaring unimplemented capability true must fail');
  const capIssues = capRes.issues.filter(
    (i) => i.scope === 'compatibility' && i.code === 'UNSUPPORTED_CAPABILITY'
  );
  assertEqual(capIssues.length, 2, 'Must flag both multiStrokeTracing and letterCase as UNSUPPORTED_CAPABILITY');
});

test('6. Program identity supports multi-discipline school-level structure and rejects collisions/mismatches', () => {
  // Multi-discipline technical fixture (not published) verifying programId != single discipline
  const multiDisc = cloneJson(raw1pCurriculum) as Record<string, unknown>;
  (multiDisc.metadata as Record<string, unknown>).programId = 'school-level-1p';
  multiDisc.disciplines = [
    {
      id: 'arabic-language',
      labelFr: 'Langue arabe',
      kind: 'language',
      languageId: 'ar',
      enabled: true,
      activityIds: ['alphabet', 'letter-hunt', 'word-builder', 'calligraphy', 'vocal'],
    },
    {
      id: 'early-numeracy',
      labelFr: 'Numération',
      kind: 'general',
      enabled: true,
      activityIds: ['numbers'],
    },
  ];
  const multiRes = validateCurriculum(multiDisc);
  assert(multiRes.valid, `Multi-discipline school-level program must validate: ${multiRes.issues.map((i) => i.message).join('; ')}`);

  // Duplicate programId across curricula must be rejected by stack validator
  const curr1 = validateCurriculum(raw1pCurriculum);
  assert(curr1.valid, '1P valid');
  const dupCurrRaw = cloneJson(raw1pCurriculum) as Record<string, unknown>;
  (dupCurrRaw.metadata as Record<string, unknown>).id = '2P';
  (dupCurrRaw.metadata as Record<string, unknown>).code = '2P';
  // Same programId 'alif-1p' -> collision!
  const dupCurr = validateCurriculum(dupCurrRaw);
  assert(dupCurr.valid, '2P technical fixture valid individually');

  const collisionStack = validateConfigurationStack({
    application: DEFAULT_APPLICATION_CONFIG_SOURCE,
    language: DEFAULT_ARABIC_LANGUAGE_CONFIG_SOURCE,
    curricula: [curr1.curriculum!, dupCurr.curriculum!],
  });
  assertEqual(collisionStack.valid, false, 'Duplicate programId must fail stack validation');
  assert(
    collisionStack.issues.some((i) => i.code === 'DUPLICATE_IDENTIFIER'),
    'Must emit DUPLICATE_IDENTIFIER on programId collision'
  );

  // App/language coherence mismatch & unavailable default program
  const mismatchApp = cloneJson(DEFAULT_APPLICATION_CONFIG_SOURCE) as Record<string, unknown>;
  mismatchApp.defaultSchoolLevelId = '2P';
  const unavailStack = validateConfigurationStack({
    application: mismatchApp,
    language: DEFAULT_ARABIC_LANGUAGE_CONFIG_SOURCE,
    curricula: [curr1.curriculum!],
  });
  assertEqual(unavailStack.valid, false, 'Unavailable default program must fail stack validation');
  assert(
    unavailStack.issues.some((i) => i.code === 'UNAVAILABLE_DEFAULT_PROGRAM'),
    'Must emit UNAVAILABLE_DEFAULT_PROGRAM'
  );

  // Duplicate discipline IDs & unknown activity reference
  const badDisc = cloneJson(raw1pCurriculum) as Record<string, unknown>;
  badDisc.disciplines = [
    { id: 'd1', labelFr: 'A', kind: 'general', enabled: true, activityIds: ['alphabet'] },
    { id: 'd1', labelFr: 'B', kind: 'general', enabled: true, activityIds: ['numbers'] },
  ];
  const badDiscRes = validateCurriculum(badDisc);
  assertEqual(badDiscRes.valid, false, 'Duplicate discipline ID must fail');
  assert(
    badDiscRes.issues.some((i) => i.code === 'DUPLICATE_DISCIPLINE_ID'),
    'Must emit DUPLICATE_DISCIPLINE_ID'
  );
});

test('7. Pre-build CLI fails explicitly on temporary invalid fixture and passes cleanly once removed', () => {
  const tmpFixturePath = path.join(os.tmpdir(), `alif-schema01-invalid-${Date.now()}.json`);
  const invalidLangFixture = cloneJson(DEFAULT_ARABIC_LANGUAGE_CONFIG_SOURCE) as Record<string, unknown>;
  (invalidLangFixture.capabilities as Record<string, unknown>).multiStrokeTracing = true;

  fs.writeFileSync(tmpFixturePath, JSON.stringify(invalidLangFixture, null, 2), 'utf8');
  let failedAsExpected = false;
  let stderrOutput = '';
  try {
    execFileSync('npx', ['tsx', 'scripts/verify-curriculum.ts', '--lang-fixture', tmpFixturePath], {
      cwd: ROOT_DIR,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (err) {
    failedAsExpected = true;
    stderrOutput = (err as { stderr?: string }).stderr ?? '';
  } finally {
    if (fs.existsSync(tmpFixturePath)) {
      fs.unlinkSync(tmpFixturePath);
    }
  }

  assert(!fs.existsSync(tmpFixturePath), 'Temporary invalid fixture must be deleted');
  assert(failedAsExpected, 'verify-curriculum CLI MUST exit non-zero on invalid language fixture');
  assert(
    stderrOutput.includes('UNSUPPORTED_CAPABILITY'),
    `CLI diagnostic must mention UNSUPPORTED_CAPABILITY (got: ${stderrOutput})`
  );

  // Normal CLI run succeeds cleanly after fixture removal
  const okOutput = execFileSync('npx', ['tsx', 'scripts/verify-curriculum.ts'], {
    cwd: ROOT_DIR,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  assert(okOutput.includes('[AlifCurriculum][verify] OK'), 'Normal pre-build verification must succeed');
  assertEqual(fetchCalls, 0, 'Zero network requests must occur during schema test suite');
});

// Restore fetch
(globalThis as unknown as { fetch: typeof fetch }).fetch = originalFetch;

const passedCount = results.filter((r) => r.passed).length;
const failedCount = results.length - passedCount;
console.log(`\nRésumé ALIF-CURRICULUM-SCHEMA-01 : ${passedCount}/${results.length} tests réussis`);
if (failedCount > 0) {
  console.error(`${failedCount} test(s) en échec.`);
  process.exit(1);
}

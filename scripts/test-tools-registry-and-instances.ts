/**
 * Automated Qualification Suite for ALIF-TOOLS-01 — Tool Registry & Instance Contract.
 *
 * Covers all 20 scenarios verifying:
 *  - 9-tool central registry completeness & consistency
 *  - 100% backward compatibility of unmodified 1p/curriculum.json & 2p/curriculum.json
 *  - Pure in-memory normalization of the 11 historical ActivityId values
 *  - Multi-instance declaration, validation, and strict isolation per activityId
 *  - Rejection of invalid toolId, unsupported mode, duplicate instance IDs, and missing instances
 *  - kind:'activity' theme/CTA targets & cross-references
 *  - Pre-build CLI validation (--levels-dir) with multi-instance & invalid fixtures
 *  - Zero network calls and zero modifications to 1P/2P JSONs or UI views
 *
 * Run with: npx tsx scripts/test-tools-registry-and-instances.ts
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import raw1pCurriculum from '../src/curriculum/levels/1p/curriculum.json';
import raw2pCurriculum from '../src/curriculum/levels/2p/curriculum.json';
import multiInstanceFixture from './fixtures/multi-instance-curriculum.fixture.json';
import {
  DEFAULT_CURRICULUM_SOURCES,
  createCurriculumManager,
} from '../src/curriculum/curriculumRegistry';
import { validateCurriculum } from '../src/curriculum/curriculumValidator';
import {
  getTargetRequiredActivityId,
  resolveCurriculumNavEntries,
  resolveHomePresentation,
} from '../src/curriculum/navigationConfig';
import {
  resolveNumbersInstanceConfig,
  validateNumbersActivityConfig,
} from '../src/curriculum/numbersConfig';
import {
  IMPLEMENTED_TOOL_IDS,
  KNOWN_TOOL_IDS,
  LEGACY_ACTIVITY_MAP,
  TOOL_DEFINITIONS,
  TOOL_REGISTRY,
  getLegacyActivityIdForToolMode,
  getSupportedToolModes,
  isLegacyActivityId,
  isToolId,
  isToolImplemented,
  isToolModeSupported,
  normalizeActivityConfig,
  normalizeActivityToolBinding,
} from '../src/curriculum/toolRegistry';
import {
  resolveAlphabetOrderConfig,
  resolveCalligraphyConfig,
  resolveDrawMissingLetterConfig,
  resolveLetterHuntConfig,
  resolveMemoryConfig,
  resolveToolInstanceConfig,
  resolveTreasureChestConfig,
  resolveWordBuilderConfig,
  validateActivityCurriculumConfig,
  validateCurriculumActivitiesCompatibility,
  type ResolvedLetterHuntConfig,
  type ResolvedMemoryConfig,
  type ResolvedTreasureChestConfig,
  type ResolvedWordBuilderConfig,
} from '../src/curriculum/activityConfig';
import { resolveCurriculumResources } from '../src/curriculum/curriculumResourceLoader';
import { type AudioManifest } from '../src/utils/audioInventory';
import { KNOWN_ACTIVITY_IDS, type ValidatedCurriculum } from '../src/curriculum/types';

const ROOT_DIR = path.resolve(process.cwd());
const BASE_AUDIO_MANIFEST = JSON.parse(
  fs.readFileSync(path.resolve(ROOT_DIR, 'public/audio/manifest.json'), 'utf8')
) as AudioManifest;

// Strictly guarantee zero network calls during execution
let fetchCallCount = 0;
const originalFetch = globalThis.fetch;
globalThis.fetch = (async () => {
  fetchCallCount += 1;
  throw new Error('Unexpected network fetch during offline ALIF-TOOLS-01 test suite!');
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

function runVerifyCli(args: string[]): { ok: boolean; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync(
      'npx',
      ['tsx', path.join(ROOT_DIR, 'scripts/verify-curriculum.ts'), ...args],
      { cwd: ROOT_DIR, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
    );
    return { ok: true, stdout, stderr: '' };
  } catch (err: unknown) {
    const e = err as { stdout?: Buffer | string; stderr?: Buffer | string };
    return {
      ok: false,
      stdout: e.stdout ? String(e.stdout) : '',
      stderr: e.stderr ? String(e.stderr) : '',
    };
  }
}

function withTempLevelsDir(fn: (tmpDir: string) => void): void {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'alif-tools-01-'));
  try {
    fn(tmpDir);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function writeLevelFile(dir: string, levelFolder: string, payload: unknown): void {
  const sub = path.join(dir, levelFolder);
  fs.mkdirSync(sub, { recursive: true });
  fs.writeFileSync(path.join(sub, 'curriculum.json'), JSON.stringify(payload, null, 2), 'utf8');
}

console.log('\n=== ALIF-TOOLS-01 — Suite de qualification du registre des outils & contrat d’instance ===\n');

// -----------------------------------------------------------------------------
// 1. Registry completeness & consistency
// -----------------------------------------------------------------------------
test('1. 9-tool registry completeness, modes, capabilities, and unique legacy mapping', () => {
  assertEqual(KNOWN_TOOL_IDS.length, 9, 'Must define exactly 9 pedagogical tools');
  assertEqual(TOOL_DEFINITIONS.length, 9, 'TOOL_DEFINITIONS must contain 9 entries');
  assertEqual(IMPLEMENTED_TOOL_IDS.size, 9, 'All 9 core tools must be marked implemented');

  const mappedLegacy = new Set<string>();
  for (const toolId of KNOWN_TOOL_IDS) {
    const def = TOOL_REGISTRY[toolId];
    assert(def, `Missing definition for ${toolId}`);
    assert(isToolId(toolId), `isToolId("${toolId}") must be true`);
    assert(isToolImplemented(toolId), `isToolImplemented("${toolId}") must be true`);
    assert(def.modes.length >= 1, `Tool ${toolId} must declare >= 1 mode`);
    assert(
      isToolModeSupported(toolId, def.defaultMode),
      `defaultMode "${def.defaultMode}" must be listed in ${toolId}.modes`
    );
    assert(
      def.capabilities.supportsMultipleInstances,
      `Tool ${toolId} must declare supportsMultipleInstances=true`
    );
    for (const legacyId of def.legacyActivityIds) {
      assert(!mappedLegacy.has(legacyId), `Duplicate legacyId "${legacyId}" in TOOL_REGISTRY`);
      mappedLegacy.add(legacyId);
    }
  }
  assertEqual(mappedLegacy.size, 11, 'All 11 legacy ActivityIds must map across the 9 tools');
  assertEqual(Object.keys(LEGACY_ACTIVITY_MAP).length, 11, 'LEGACY_ACTIVITY_MAP must contain 11 entries');
  assertEqual(isToolId('reading-cloze'), false, 'Unimplemented future tool must not be in KNOWN_TOOL_IDS');
  assertEqual(getSupportedToolModes('pair-matching').join(','), 'memory-flip,drag-and-drop', 'pair-matching modes');
  assertEqual(getSupportedToolModes('writing-slate').join(','), 'isolated-trace,word-gap-trace', 'writing-slate modes');
  assertEqual(getSupportedToolModes('qcm-recognition').join(','), 'default,syllables-and-forms', 'qcm-recognition modes');
});

// -----------------------------------------------------------------------------
// 2. 100% compatibility of unmodified 1p & 2p
// -----------------------------------------------------------------------------
test('2. Unmodified 1p & 2p curricula validate and bind 100% cleanly without JSON edits', () => {
  assertEqual(
    Object.keys(DEFAULT_CURRICULUM_SOURCES).join(','),
    '1P,2P',
    'Production auto-discovery must remain strictly 1P and 2P'
  );
  const v1p = validateCurriculum(raw1pCurriculum);
  const v2p = validateCurriculum(raw2pCurriculum);
  assert(v1p.valid && v1p.curriculum, '1P curriculum must remain valid');
  assert(v2p.valid && v2p.curriculum, '2P curriculum must remain valid');

  const res1p = resolveCurriculumResources(v1p.curriculum, BASE_AUDIO_MANIFEST);
  const res2p = resolveCurriculumResources(v2p.curriculum, BASE_AUDIO_MANIFEST);
  const c1p = validateCurriculumActivitiesCompatibility(v1p.curriculum, res1p.lexicalCatalog, {
    resources: res1p,
  });
  const c2p = validateCurriculumActivitiesCompatibility(v2p.curriculum, res2p.lexicalCatalog, {
    resources: res2p,
  });
  assert(c1p.valid, `1P compatibility issues: ${c1p.issues.map((i) => i.code).join(',')}`);
  assert(c2p.valid, `2P compatibility issues: ${c2p.issues.map((i) => i.code).join(',')}`);
});

// -----------------------------------------------------------------------------
// 3. Pure in-memory normalization of all 11 historical IDs
// -----------------------------------------------------------------------------
test('3. Pure in-memory normalization maps all 11 historical ActivityIds without mutating inputs', () => {
  for (const legacyId of KNOWN_ACTIVITY_IDS) {
    assert(isLegacyActivityId(legacyId), `Expected legacy id: ${legacyId}`);
    const input = Object.freeze({ id: legacyId });
    const res = normalizeActivityToolBinding(input);
    assert(res.valid, `Binding for ${legacyId} must succeed`);
    assertEqual(res.bindingSource, 'legacy-id', `Binding source for ${legacyId}`);
    assertEqual(res.toolId, LEGACY_ACTIVITY_MAP[legacyId].toolId, `Mapped toolId for ${legacyId}`);
    assertEqual(res.mode, LEGACY_ACTIVITY_MAP[legacyId].mode, `Mapped mode for ${legacyId}`);
    assertEqual(
      getLegacyActivityIdForToolMode(res.toolId, res.mode),
      legacyId,
      `Reverse mapping for (${res.toolId}, ${res.mode})`
    );
  }

  // 2P letter-hunt legacy id + params.focusMode="syllables-and-forms" resolves mode in memory
  const v2p = validateCurriculum(raw2pCurriculum);
  assert(v2p.valid);
  const act2pHunt = v2p.curriculum.activities.find((a) => a.id === 'letter-hunt')!;
  const beforeJson = JSON.stringify(act2pHunt);
  const normalized2pHunt = normalizeActivityConfig(act2pHunt);
  assertEqual(normalized2pHunt.resolvedToolId, 'qcm-recognition', '2P letter-hunt toolId');
  assertEqual(normalized2pHunt.resolvedMode, 'syllables-and-forms', '2P letter-hunt mode from focusMode');
  assertEqual(normalized2pHunt.bindingSource, 'legacy-id', '2P letter-hunt bindingSource');
  assertEqual(JSON.stringify(act2pHunt), beforeJson, 'Input activity must not be mutated');
});

// -----------------------------------------------------------------------------
// 4. Rejection of unknown toolId
// -----------------------------------------------------------------------------
test('4. Rejects unknown toolId explicitly with UNKNOWN_TOOL_ID', () => {
  const bad = cloneJson(raw1pCurriculum);
  (bad.activities as Array<Record<string, unknown>>).push({
    id: 'future-cloze',
    toolId: 'reading-cloze',
    mode: 'default',
    enabled: true,
    labelFr: 'Lecture à trous',
    difficulties: [],
  });
  const res = validateCurriculum(bad);
  assert(!res.valid, 'Unknown toolId must fail validation');
  assert(
    res.issues.some((i) => i.code === 'UNKNOWN_TOOL_ID' && i.path.endsWith('.toolId')),
    'Must emit UNKNOWN_TOOL_ID on .toolId'
  );
});

// -----------------------------------------------------------------------------
// 5. Rejection of unsupported mode + incompatible legacy binding
// -----------------------------------------------------------------------------
test('5. Rejects unsupported mode (UNSUPPORTED_TOOL_MODE) & incompatible legacy binding (INCOMPATIBLE_TOOL_BINDING)', () => {
  const badMode = cloneJson(raw1pCurriculum);
  (badMode.activities as Array<Record<string, unknown>>).push({
    id: 'vocal-sentences',
    toolId: 'pronunciation-studio',
    mode: 'sentence-dictation',
    enabled: true,
    labelFr: 'Phrases orales',
    difficulties: [],
  });
  const resMode = validateCurriculum(badMode);
  assert(!resMode.valid, 'Unsupported tool mode must fail');
  assert(
    resMode.issues.some((i) => i.code === 'UNSUPPORTED_TOOL_MODE' && i.path.endsWith('.mode')),
    'Must emit UNSUPPORTED_TOOL_MODE'
  );

  const badLegacyBind = cloneJson(raw1pCurriculum);
  const numAct = (badLegacyBind.activities as Array<Record<string, unknown>>).find((a) => a.id === 'numbers')!;
  numAct.toolId = 'writing-slate';
  const resBind = validateCurriculum(badLegacyBind);
  assert(!resBind.valid, 'Mismatched legacy id + toolId must fail');
  assert(
    resBind.issues.some((i) => i.code === 'INCOMPATIBLE_TOOL_BINDING'),
    'Must emit INCOMPATIBLE_TOOL_BINDING'
  );
});

// -----------------------------------------------------------------------------
// 6. Rejection of non-legacy activity.id without toolId
// -----------------------------------------------------------------------------
test('6. Rejects custom activity.id without explicit toolId (INVALID_ACTIVITY_ID)', () => {
  const missingTool = cloneJson(raw1pCurriculum);
  (missingTool.activities as Array<Record<string, unknown>>).push({
    id: 'numbers-intermediate',
    enabled: true,
    labelFr: 'Nombres sans toolId',
    difficulties: [],
  });
  const res = validateCurriculum(missingTool);
  assert(!res.valid, 'Custom id without toolId must fail');
  assert(
    res.issues.some((i) => i.code === 'INVALID_ACTIVITY_ID'),
    'Must preserve INVALID_ACTIVITY_ID error code'
  );
});

// -----------------------------------------------------------------------------
// 7. Acceptance of multiple instances sharing the same toolId
// -----------------------------------------------------------------------------
test('7. Multi-instance fixture passes validateCurriculum & validateCurriculumActivitiesCompatibility', () => {
  const validated = validateCurriculum(multiInstanceFixture);
  assert(
    validated.valid && validated.curriculum,
    `Fixture validation failed: ${!validated.valid ? validated.issues.map((i) => `${i.code}@${i.path}:${i.message}`).join('; ') : ''}`
  );
  const compat = validateCurriculumActivitiesCompatibility(validated.curriculum);
  assert(
    compat.valid,
    `Fixture compatibility failed: ${compat.issues.map((i) => `${i.activityId}:${i.code}:${i.message}`).join('; ')}`
  );
  const numInstances = validated.curriculum.activities.filter((a) => a.toolId === 'number-explorer');
  assertEqual(numInstances.length, 3, 'Fixture must contain 3 number-explorer instances');
});

// -----------------------------------------------------------------------------
// 8. Rejection of duplicate instance IDs
// -----------------------------------------------------------------------------
test('8. Rejects duplicate custom activity instance IDs (DUPLICATE_ACTIVITY_ID)', () => {
  const dup = cloneJson(multiInstanceFixture);
  (dup.activities as Array<Record<string, unknown>>).push(
    cloneJson((dup.activities as Array<Record<string, unknown>>).find((a) => a.id === 'numbers-beginner')!)
  );
  const res = validateCurriculum(dup);
  assert(!res.valid, 'Duplicate custom instance id must fail');
  assert(
    res.issues.some((i) => i.code === 'DUPLICATE_ACTIVITY_ID' && i.message.includes('numbers-beginner')),
    'Must emit DUPLICATE_ACTIVITY_ID for custom instance id'
  );
});

// -----------------------------------------------------------------------------
// 9. Independent resolution of 3 number-explorer instances
// -----------------------------------------------------------------------------
test('9. Resolves 3 distinct number-explorer instances independently (0..20, 20..50, 50..100)', () => {
  const validated = validateCurriculum(multiInstanceFixture);
  assert(validated.valid && validated.curriculum);
  const curr = validated.curriculum;

  const beg = resolveNumbersInstanceConfig(curr, 'numbers-beginner');
  const mid = resolveNumbersInstanceConfig(curr, 'numbers-intermediate');
  const adv = resolveNumbersInstanceConfig(curr, 'numbers-advanced');

  assert(beg.ok && mid.ok && adv.ok, 'All 3 number-explorer instances must resolve cleanly');

  assertEqual(beg.config.activityId, 'numbers-beginner', 'beg activityId');
  assertEqual(beg.config.labelFr, 'Nombres Débutant (0 à 20)', 'beg labelFr');
  assertEqual(beg.config.difficulties[0].min, 0, 'beg min');
  assertEqual(beg.config.difficulties[0].max, 20, 'beg max');
  assertEqual(beg.config.difficulties[0].choicesCount, 3, 'beg choicesCount');
  assertEqual(beg.config.difficulties[0].rewardStars, 1, 'beg rewardStars');
  assertEqual(beg.config.continuousCycles, true, 'beg continuousCycles');

  assertEqual(mid.config.activityId, 'numbers-intermediate', 'mid activityId');
  assertEqual(mid.config.labelFr, 'Nombres Intermédiaire (20 à 50)', 'mid labelFr');
  assertEqual(mid.config.difficulties[0].min, 20, 'mid min');
  assertEqual(mid.config.difficulties[0].max, 50, 'mid max');
  assertEqual(mid.config.difficulties[0].choicesCount, 4, 'mid choicesCount');
  assertEqual(mid.config.difficulties[0].rewardStars, 2, 'mid rewardStars');
  assertEqual(mid.config.continuousCycles, false, 'mid continuousCycles');

  assertEqual(adv.config.activityId, 'numbers-advanced', 'adv activityId');
  assertEqual(adv.config.labelFr, 'Nombres Avancé (50 à 100)', 'adv labelFr');
  assertEqual(adv.config.difficulties[0].min, 50, 'adv min');
  assertEqual(adv.config.difficulties[0].max, 100, 'adv max');
  assertEqual(adv.config.difficulties[0].choicesCount, 4, 'adv choicesCount');
  assertEqual(adv.config.difficulties[0].rewardStars, 3, 'adv rewardStars');
  assertEqual(adv.config.continuousCycles, true, 'adv continuousCycles');

  assert(
    beg.config.configSignature !== mid.config.configSignature &&
      mid.config.configSignature !== adv.config.configSignature,
    'Each number-explorer instance must yield a distinct configSignature'
  );
});

// -----------------------------------------------------------------------------
// 10. Multi-instance qcm-recognition (default vs syllables-and-forms)
// -----------------------------------------------------------------------------
test('10. Resolves two qcm-recognition instances with distinct modes and parameters', () => {
  const validated = validateCurriculum(multiInstanceFixture);
  assert(validated.valid && validated.curriculum);
  const curr = validated.curriculum;

  const r1 = resolveToolInstanceConfig(curr, 'qcm-letters');
  const r2 = resolveToolInstanceConfig(curr, 'qcm-syllables');
  assert(r1.ok && r2.ok, 'Both qcm-recognition instances must resolve');
  assertEqual(r1.mode, 'default', 'qcm-letters mode');
  assertEqual(r2.mode, 'syllables-and-forms', 'qcm-syllables mode');

  const c1 = r1.config as ResolvedLetterHuntConfig;
  const c2 = r2.config as ResolvedLetterHuntConfig;
  assertEqual(c1.choicesCount, 3, 'qcm-letters choicesCount');
  assertEqual(c2.choicesCount, 5, 'qcm-syllables choicesCount');
  assertEqual(c1.focusMode, 'default', 'qcm-letters focusMode');
  assertEqual(c2.focusMode, 'syllables-and-forms', 'qcm-syllables focusMode');
  assertEqual(c1.preferConfusableDistractors, false, 'qcm-letters confusable distractors');
  assertEqual(c2.preferConfusableDistractors, true, 'qcm-syllables confusable distractors');
  assertEqual(resolveLetterHuntConfig(curr, 'qcm-syllables').questionsPerSession, 10, 'direct helper instance support');
});

// -----------------------------------------------------------------------------
// 11. Multi-instance pair-matching (memory-flip vs drag-and-drop preserved separate)
// -----------------------------------------------------------------------------
test('11. Resolves pair-matching instances across memory-flip & drag-and-drop without engine merge', () => {
  const validated = validateCurriculum(multiInstanceFixture);
  assert(validated.valid && validated.curriculum);
  const curr = validated.curriculum;

  const mem = resolveToolInstanceConfig(curr, 'memo-pairs');
  const chest = resolveToolInstanceConfig(curr, 'treasure-pairs');
  assert(mem.ok && chest.ok, 'Both pair-matching modes must resolve');
  assertEqual(mem.toolId, 'pair-matching', 'memo-pairs toolId');
  assertEqual(mem.mode, 'memory-flip', 'memo-pairs mode');
  assertEqual(chest.toolId, 'pair-matching', 'treasure-pairs toolId');
  assertEqual(chest.mode, 'drag-and-drop', 'treasure-pairs mode');

  const memCfg = mem.config as ResolvedMemoryConfig;
  const chestCfg = chest.config as ResolvedTreasureChestConfig;
  assertEqual(memCfg.pairsCount, 4, 'memo-pairs pairsCount');
  assertEqual(chestCfg.difficulties.length, 2, 'treasure-pairs difficulties');
  assertEqual(resolveMemoryConfig(curr, undefined, 'memo-pairs').fastRewardStars, 5, 'direct memory resolver');
  assertEqual(resolveTreasureChestConfig(curr, undefined, 'treasure-pairs').rewardStarsMax, 8, 'direct treasure resolver');
});

// -----------------------------------------------------------------------------
// 12. Multi-instance writing-slate & mode-specific param guard
// -----------------------------------------------------------------------------
test('12. Resolves writing-slate modes independently & rejects allowedSlateIds on isolated-trace', () => {
  const validated = validateCurriculum(multiInstanceFixture);
  assert(validated.valid && validated.curriculum);
  const curr = validated.curriculum;

  const iso = resolveToolInstanceConfig(curr, 'slate-isolated');
  const gap = resolveToolInstanceConfig(curr, 'slate-gap');
  assert(iso.ok && gap.ok, 'Both writing-slate modes must resolve');
  assertEqual(iso.mode, 'isolated-trace', 'slate-isolated mode');
  assertEqual(gap.mode, 'word-gap-trace', 'slate-gap mode');
  assertEqual(resolveCalligraphyConfig(curr, 'slate-isolated').letters.length, 4, 'isolated-trace allowedLetterIds');
  assertEqual(resolveDrawMissingLetterConfig(curr, undefined, 'slate-gap').rewardStars, 4, 'word-gap-trace rewardStars');

  const badIso = validateActivityCurriculumConfig({
    id: 'slate-bad-param',
    toolId: 'writing-slate',
    mode: 'isolated-trace',
    enabled: true,
    labelFr: 'Ardoise invalide',
    difficulties: [],
    params: {
      allowedLetterIds: 'alif,ba',
      allowedSlateIds: 'slate_alif_01',
    },
  });
  assert(!badIso.valid, 'isolated-trace must reject allowedSlateIds');
  assert(
    badIso.issues.some((i) => i.code === 'INCOMPATIBLE_TOOL_PARAMS'),
    'Must emit INCOMPATIBLE_TOOL_PARAMS when allowedSlateIds is passed to isolated-trace'
  );
});

// -----------------------------------------------------------------------------
// 13. Multi-instance tile-assembly & sequence-ordering
// -----------------------------------------------------------------------------
test('13. Resolves multiple tile-assembly & sequence-ordering instances cleanly', () => {
  const validated = validateCurriculum(multiInstanceFixture);
  assert(validated.valid && validated.curriculum);
  const curr = validated.curriculum;

  const w1 = resolveToolInstanceConfig(curr, 'words-easy');
  const w2 = resolveToolInstanceConfig(curr, 'words-challenge');
  assert(w1.ok && w2.ok, 'Both tile-assembly instances must resolve');
  assertEqual((w1.config as ResolvedWordBuilderConfig).maxWordLetters, 4, 'words-easy maxWordLetters');
  assertEqual((w2.config as ResolvedWordBuilderConfig).maxWordLetters, 6, 'words-challenge maxWordLetters');
  assertEqual(resolveWordBuilderConfig(curr, undefined, 'words-challenge').difficulties[0].distractorCount, 4, 'words-challenge distractors');

  const o1 = resolveAlphabetOrderConfig(curr, 'order-basic');
  const o2 = resolveAlphabetOrderConfig(curr, 'order-custom');
  assertEqual(o1.difficulties[0].letters.length, 7, 'order-basic range 1..7 count');
  assertEqual(o2.difficulties[0].letters.length, 5, 'order-custom explicit letterIds count');
});

// -----------------------------------------------------------------------------
// 14. Strict rejection on nonexistent activityId (zero silent fallback)
// -----------------------------------------------------------------------------
test('14. Strict instance resolvers reject nonexistent activityId without silent fallback', () => {
  const validated = validateCurriculum(multiInstanceFixture);
  assert(validated.valid && validated.curriculum);
  const curr = validated.curriculum;

  const gen = resolveToolInstanceConfig(curr, 'does-not-exist');
  assert(!gen.ok && gen.code === 'INSTANCE_NOT_FOUND', 'resolveToolInstanceConfig must return INSTANCE_NOT_FOUND');

  const num = resolveNumbersInstanceConfig(curr, 'numbers-nonexistent');
  assert(!num.ok && num.code === 'INSTANCE_NOT_FOUND', 'resolveNumbersInstanceConfig must return INSTANCE_NOT_FOUND');
});

// -----------------------------------------------------------------------------
// 15. Strict rejection on tool mismatch (zero silent fallback)
// -----------------------------------------------------------------------------
test('15. Strict instance resolvers reject tool mismatch without falling back to another instance', () => {
  const validated = validateCurriculum(multiInstanceFixture);
  assert(validated.valid && validated.curriculum);
  const curr = validated.curriculum;

  const num = resolveNumbersInstanceConfig(curr, 'qcm-letters');
  assert(!num.ok && num.code === 'TOOL_MISMATCH', 'resolveNumbersInstanceConfig on qcm-letters must return TOOL_MISMATCH');
  assertEqual(num.actualToolId, 'qcm-recognition', 'TOOL_MISMATCH must report actualToolId');

  const gen = resolveToolInstanceConfig(curr, 'numbers-beginner', { expectedToolId: 'writing-slate' });
  assert(!gen.ok && gen.code === 'TOOL_MISMATCH', 'resolveToolInstanceConfig expectedToolId mismatch');
});

// -----------------------------------------------------------------------------
// 16. kind: 'activity' targets in themes & homePresentation
// -----------------------------------------------------------------------------
test('16. Validates kind:"activity" targets and rejects undeclared activityId / difficultyId', () => {
  const validated = validateCurriculum(multiInstanceFixture);
  assert(validated.valid && validated.curriculum);
  const curr = validated.curriculum;

  const navEntries = resolveCurriculumNavEntries(curr, 28, 'home');
  assertEqual(navEntries.length, 3, 'All 3 home themes in fixture must resolve');
  assertEqual(navEntries[0].kind, 'activity', 'Theme 0 kind');
  assertEqual(navEntries[0].targetActivityId, 'numbers-beginner', 'Theme 0 targetActivityId');
  assertEqual(navEntries[0].targetDifficultyId, 'range-0-20', 'Theme 0 targetDifficultyId');
  assertEqual(
    getTargetRequiredActivityId(curr.themes![1].target),
    'numbers-intermediate',
    'getTargetRequiredActivityId returns custom activityId'
  );
  const hero = resolveHomePresentation(curr);
  assert(hero.primaryCtaAvailable && hero.secondaryCtaAvailable, 'Activity CTAs must be available');

  // Missing target activityId
  const badTarget = cloneJson(multiInstanceFixture);
  badTarget.themes[0].target.activityId = 'missing-numbers-slot';
  const badTargetRes = validateCurriculum(badTarget);
  assert(!badTargetRes.valid, 'Undeclared target.activityId must fail');
  assert(
    badTargetRes.issues.some((i) => i.code === 'UNKNOWN_TARGET_ACTIVITY'),
    'Must emit UNKNOWN_TARGET_ACTIVITY'
  );

  // Missing target difficultyId
  const badDiffTarget = cloneJson(multiInstanceFixture);
  badDiffTarget.themes[0].target.difficultyId = 'nonexistent-range';
  const badDiffRes = validateCurriculum(badDiffTarget);
  assert(!badDiffRes.valid, 'Undeclared target.difficultyId must fail');
  assert(
    badDiffRes.issues.some((i) => i.code === 'UNKNOWN_DEFAULT_DIFFICULTY'),
    'Must emit UNKNOWN_DEFAULT_DIFFICULTY for invalid target difficultyId'
  );
});

// -----------------------------------------------------------------------------
// 17. Cross-reference validation for disciplines, themes, competencies
// -----------------------------------------------------------------------------
test('17. Validates custom instance IDs across disciplines, themes, and competencies & rejects undeclared refs', () => {
  const badRef = cloneJson(multiInstanceFixture);
  badRef.disciplines[0].activityIds.push('undeclared-instance');
  badRef.themes[0].activityIds.push('undeclared-theme-instance');
  const res = validateCurriculum(badRef);
  assert(!res.valid, 'Undeclared instance references must fail');
  const codes = new Set(res.issues.map((i) => i.code));
  assert(codes.has('DISCIPLINE_ACTIVITY_MISMATCH'), 'Must emit DISCIPLINE_ACTIVITY_MISMATCH');
  assert(codes.has('THEME_ACTIVITY_MISMATCH'), 'Must emit THEME_ACTIVITY_MISMATCH');
});

// -----------------------------------------------------------------------------
// 18. curriculumManager tool & instance query methods
// -----------------------------------------------------------------------------
test('18. curriculumManager exposes getActivitiesByTool & getActivityToolBinding for custom instances', () => {
  const manager = createCurriculumManager({
    '1P': raw1pCurriculum,
    '3P': multiInstanceFixture,
  });

  const threePNumbers = manager.getActivitiesByTool('number-explorer', '3P');
  assertEqual(threePNumbers.length, 3, '3P has 3 number-explorer instances');
  assertEqual(
    threePNumbers.map((a) => a.id).join(','),
    'numbers-beginner,numbers-intermediate,numbers-advanced',
    'Ordered number-explorer instances'
  );

  const binding = manager.getActivityToolBinding('qcm-syllables', '3P');
  assert(binding, 'Binding must resolve for custom instance');
  assertEqual(binding.toolId, 'qcm-recognition', 'qcm-syllables toolId');
  assertEqual(binding.mode, 'syllables-and-forms', 'qcm-syllables mode');

  const onePPairs = manager.getActivitiesByTool('pair-matching', '1P');
  assertEqual(onePPairs.map((a) => a.id).join(','), 'memory,treasure-chest', '1P pair-matching legacy instances');
});

// -----------------------------------------------------------------------------
// 19. Pre-build CLI (--levels-dir) with multi-instance & invalid bounds
// -----------------------------------------------------------------------------
test('19. Pre-build verify-curriculum CLI passes on valid multi-instance dir & blocks invalid tool/bounds', () => {
  withTempLevelsDir((tmpDir) => {
    writeLevelFile(tmpDir, '1p', raw1pCurriculum);
    writeLevelFile(tmpDir, '3p', multiInstanceFixture);

    const okCli = runVerifyCli(['--levels-dir', tmpDir]);
    assert(okCli.ok, `Expected CLI PASS on multi-instance fixture, got stderr:\n${okCli.stderr}`);
    assert(okCli.stdout.includes('[1P, 3P]'), `Expected [1P, 3P] in CLI output: ${okCli.stdout}`);

    // Now break bounds on numbers-advanced (max: 150 > 100)
    const badNum = cloneJson(multiInstanceFixture);
    const adv = badNum.activities.find((a) => a.id === 'numbers-advanced')!;
    (adv.difficulties[0].params as Record<string, unknown>).max = 150;
    writeLevelFile(tmpDir, '3p', badNum);

    const failBounds = runVerifyCli(['--levels-dir', tmpDir]);
    assert(!failBounds.ok, 'CLI must block invalid bounds on custom number-explorer instance');
    assert(
      failBounds.stderr.includes('ENGINE_RANGE_UNSUPPORTED') &&
        failBounds.stderr.includes('numbers-advanced'),
      `Expected ENGINE_RANGE_UNSUPPORTED for numbers-advanced in stderr:\n${failBounds.stderr}`
    );
  });
});

// -----------------------------------------------------------------------------
// 20. Zero network calls & zero unintended modifications
// -----------------------------------------------------------------------------
test('20. Zero network calls performed & 1P/2P curricula untouched', () => {
  assertEqual(fetchCallCount, 0, 'Must perform zero network calls');
  const p1Check = validateCurriculum(raw1pCurriculum);
  const p2Check = validateCurriculum(raw2pCurriculum);
  assert(p1Check.valid && p2Check.valid, '1P and 2P remain valid');
  assertEqual(p1Check.curriculum.activities.length, 11, '1P still has 11 activities');
  assertEqual(p2Check.curriculum.activities.length, 11, '2P still has 11 activities');
  assert(
    !p1Check.curriculum.activities.some((a) => 'toolId' in a) &&
      !p2Check.curriculum.activities.some((a) => 'toolId' in a),
    '1P and 2P JSONs remain free of forced toolId migrations'
  );
  // Ensure resolveToolInstanceConfig accepts ValidatedCurriculum cleanly on 1P legacy ID
  const legacyRes = resolveToolInstanceConfig(p1Check.curriculum as ValidatedCurriculum, 'numbers');
  assert(legacyRes.ok && legacyRes.toolId === 'number-explorer', '1P numbers resolves via generic resolver');
});

globalThis.fetch = originalFetch;

const passed = results.filter((r) => r.passed).length;
const failed = results.length - passed;
console.log(`\nRésumé ALIF-TOOLS-01 : ${passed}/${results.length} scénario(s) validé(s).`);

if (failed > 0) {
  process.exit(1);
}

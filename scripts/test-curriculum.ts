/**
 * Automated verification suite for ALIF-CURRICULUM-02 & ALIF-CURRICULUM-02-FIX.
 * Reuses existing `tsx` runtime with zero additional npm dependencies.
 *
 * Run with: npx tsx scripts/test-curriculum.ts
 */

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import raw1pCurriculum from '../src/curriculum/levels/1p/curriculum.json';
import {
  CurriculumProvider,
  useCurriculum,
} from '../src/curriculum/CurriculumContext';
import {
  DEFAULT_SCHOOL_LEVEL_ID,
  createCurriculumManager,
  curriculumManager,
} from '../src/curriculum/curriculumRegistry';
import {
  isSchoolLevelId,
  validateCurriculum,
} from '../src/curriculum/curriculumValidator';
import {
  CURRICULUM_SCHEMA_VERSION,
  KNOWN_ACTIVITY_IDS,
  KNOWN_SCHOOL_LEVEL_IDS,
} from '../src/curriculum/types';

let passed = 0;
let failed = 0;

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

function assertEqual<T>(actual: T, expected: T, message: string): void {
  if (actual !== expected) {
    throw new Error(
      `Assertion failed: ${message} (expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)})`
    );
  }
}

function captureConsoleDiagnostics(fn: () => void): {
  warns: string[];
  errors: string[];
} {
  const warns: string[] = [];
  const errors: string[] = [];
  const origWarn = console.warn;
  const origError = console.error;
  console.warn = (...args: unknown[]) => {
    warns.push(args.map((a) => String(a)).join(' '));
  };
  console.error = (...args: unknown[]) => {
    errors.push(args.map((a) => String(a)).join(' '));
  };
  try {
    fn();
  } finally {
    console.warn = origWarn;
    console.error = origError;
  }
  return { warns, errors };
}

function runTest(name: string, fn: () => void): void {
  try {
    fn();
    passed += 1;
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`  [FAIL] ${name}`);
    console.error(`         ${err instanceof Error ? err.message : String(err)}`);
  }
}

console.log('=== ALIF-CURRICULUM-02-FIX Verification Suite ===');

// Guard against any accidental network fetch during curriculum loading/resolution
const originalFetch = globalThis.fetch;
let fetchCallCount = 0;
globalThis.fetch = (() => {
  fetchCallCount += 1;
  throw new Error('Unexpected network request during local curriculum execution');
}) as typeof fetch;

try {
  runTest('1. Real 1P JSON curriculum passes validation cleanly', () => {
    const res = validateCurriculum(raw1pCurriculum);
    assert(res.valid, '1P curriculum JSON must be valid');
    assertEqual(res.issues.length, 0, 'valid 1P curriculum must have 0 issues');
    assertEqual(res.curriculum.schemaVersion, CURRICULUM_SCHEMA_VERSION, 'schemaVersion must be 1');
    assertEqual(res.curriculum.metadata.id, '1P', 'metadata.id must be 1P');
    assertEqual(res.curriculum.metadata.status, 'active', 'metadata.status must be active');
    assertEqual(
      res.curriculum.activities.length,
      KNOWN_ACTIVITY_IDS.length,
      '1P curriculum must declare all 11 activities'
    );
  });

  runTest('2. Default curriculumManager resolves 1P, 2P and any additional valid active programs', () => {
    assertEqual(curriculumManager.getDefaultLevelId(), '1P', 'default level must be 1P');
    assert(curriculumManager.hasCurriculum('1P'), '1P must be available');
    assert(curriculumManager.hasCurriculum('2P'), '2P must be available');
    const entries = curriculumManager.listCurricula();
    assertEqual(entries[0].levelId, '1P', 'first registered entry must be 1P');
    assertEqual(entries[0].valid, true, 'registered 1P entry must be valid');
    assertEqual(entries[0].status, 'active', 'registered 1P status must be active');
    assertEqual(entries[1].levelId, '2P', 'second registered entry must be 2P');
    assertEqual(entries[1].valid, true, 'registered 2P entry must be valid');
    assertEqual(entries[1].status, 'active', 'registered 2P status must be active');

    const activeList = curriculumManager.getActiveCurricula();
    assertEqual(activeList.length, entries.filter((entry) => entry.valid && entry.status === 'active').length,
      'only valid active entries can be activated');
    for (const entry of entries) {
      assertEqual(curriculumManager.hasCurriculum(entry.levelId), entry.valid && entry.status === 'active',
        `${entry.levelId}: availability matches discovery`);
    }

    const resolution = curriculumManager.resolveCurriculum('1P');
    assertEqual(resolution.usedFallback, false, '1P resolution must not use fallback');
    assertEqual(resolution.resolvedLevelId, '1P', 'resolvedLevelId must be 1P');
    assertEqual(resolution.issues.length, 0, 'resolved 1P must have 0 issues');

    const resolution2p = curriculumManager.resolveCurriculum('2P');
    assertEqual(resolution2p.usedFallback, false, '2P resolution must not use fallback');
    assertEqual(resolution2p.resolvedLevelId, '2P', 'resolvedLevelId must be 2P');
    assertEqual(resolution2p.issues.length, 0, 'resolved 2P must have 0 issues');
  });

  runTest('3. Strict 1P parity across all 11 activities', () => {
    const meta = curriculumManager.getMetadata();
    assertEqual(meta.code, '1P', 'metadata.code must be 1P');
    assertEqual(meta.labelFr, 'Primaire 1P', 'metadata.labelFr mismatch');
    assertEqual(curriculumManager.getEnabledActivities().length, 11, '11 enabled activities');

    // alphabet
    const alphabet = curriculumManager.getActivityConfig('alphabet');
    assert(alphabet !== null, 'alphabet exists');
    assertEqual(alphabet.difficulties.length, 0, 'alphabet has no internal difficulties');
    assertEqual(alphabet.rewardStars, undefined, 'alphabet has no invented direct rewardStars');
    assertEqual(alphabet.usesDynamicEnrichment, true, 'alphabet triggers dynamic enrichment');

    // numbers
    const numbers = curriculumManager.getActivityConfig('numbers');
    assert(numbers !== null, 'numbers exists');
    assertEqual(numbers.defaultDifficultyId, 'level-10', 'numbers default is level-10');
    assertEqual(numbers.rewardStars, 1, 'numbers awards 1 star per correct answer');
    assertEqual(
      numbers.questionsPerSession,
      undefined,
      'numbers uses continuous cycles (no fixed questionsPerSession)'
    );
    assertEqual(numbers.params?.continuousCycles, true, 'numbers continuousCycles flag');
    assertEqual(numbers.usesDynamicEnrichment, false, 'numbers has no dynamic enrichment');
    assertEqual(numbers.difficulties.length, 2, 'numbers has 2 difficulties');
    assertEqual(curriculumManager.getActivityDifficulty('numbers')?.id, 'level-10', 'default diff');
    assertEqual(curriculumManager.getActivityDifficulty('numbers', 'level-10')?.params?.max, 10, '0..10');
    assertEqual(curriculumManager.getActivityDifficulty('numbers', 'level-20')?.params?.max, 20, '0..20');
    assertEqual(curriculumManager.getActivityDifficulty('numbers', 'level-10')?.params?.choicesCount, 3, '3 choices');

    // draw-animals & vocal
    const drawAnimals = curriculumManager.getActivityConfig('draw-animals');
    assertEqual(drawAnimals?.rewardStars, 2, 'draw-animals awards 2 stars');
    assertEqual(drawAnimals?.usesDynamicEnrichment, true, 'draw-animals uses dynamic enrichment');

    const vocal = curriculumManager.getActivityConfig('vocal');
    assertEqual(vocal?.rewardStars, 2, 'vocal awards 2 stars');
    assertEqual(vocal?.usesDynamicEnrichment, false, 'vocal is not vocabulary dynamic enrichment');

    // letter-hunt
    const letterHunt = curriculumManager.getActivityConfig('letter-hunt');
    assertEqual(letterHunt?.questionsPerSession, 8, 'letter-hunt has 8 rounds');
    assertEqual(letterHunt?.rewardStars, 2, 'letter-hunt base reward is 2 stars');
    assertEqual(letterHunt?.params?.choicesCount, 4, 'letter-hunt has 4 choices');
    assertEqual(letterHunt?.params?.retryRewardStars, 1, 'letter-hunt retry reward is 1 star');
    assertEqual(letterHunt?.params?.highScoreBonusStars, 3, 'letter-hunt high bonus is 3 stars');
    assertEqual(letterHunt?.params?.standardBonusStars, 1, 'letter-hunt standard bonus is 1 star');

    // word-builder
    const wordBuilder = curriculumManager.getActivityConfig('word-builder');
    assertEqual(wordBuilder?.labelFr, 'Mots Mêlés', 'word-builder UI label is Mots Mêlés');
    assertEqual(wordBuilder?.questionsPerSession, 6, 'word-builder has 6 words per round');
    assertEqual(wordBuilder?.rewardStars, 3, 'word-builder awards 3 stars per word');
    assertEqual(wordBuilder?.params?.minWordLetters, 3, 'word-builder min 3 letters');
    assertEqual(wordBuilder?.params?.maxWordLetters, 5, 'word-builder max 5 letters');
    assertEqual(wordBuilder?.params?.completionBonusStars, 2, 'word-builder bonus 2 stars');
    assertEqual(wordBuilder?.defaultDifficultyId, 'discovery', 'word-builder default without distractors');
    assertEqual(wordBuilder?.difficulties.length, 2, 'word-builder has 2 difficulties');
    assertEqual(
      curriculumManager.getActivityDifficulty('word-builder', 'explorer')?.params?.distractorCount,
      2,
      'explorer adds 2 distractors'
    );

    // calligraphy & draw-missing-letter
    const calligraphy = curriculumManager.getActivityConfig('calligraphy');
    assertEqual(calligraphy?.labelFr, 'Ardoise Magique', 'calligraphy UI label');
    assertEqual(calligraphy?.rewardStars, 3, 'calligraphy awards 3 stars');
    assertEqual(calligraphy?.difficulties.length, 0, 'calligraphy has no artificial difficulty');

    const slate = curriculumManager.getActivityConfig('draw-missing-letter');
    assertEqual(slate?.labelFr, 'Ardoise des Mots', 'slate label');
    assertEqual(slate?.rewardStars, 3, 'slate awards 3 stars');
    assertEqual(slate?.usesDynamicEnrichment, true, 'slate uses dynamic enrichment');

    // memory
    const memory = curriculumManager.getActivityConfig('memory');
    assertEqual(memory?.labelFr, 'Mémo Images', 'memory UI label is Mémo Images');
    assertEqual(memory?.difficulties.length, 0, 'memory has no fake 3/4/6 difficulties');
    assertEqual(memory?.params?.pairsCount, 6, 'memory has 6 fixed pairs');
    assertEqual(memory?.params?.fastMovesThreshold, 10, 'memory fast threshold <= 10');
    assertEqual(memory?.params?.fastRewardStars, 6, 'memory fast reward 6 stars');
    assertEqual(memory?.params?.standardRewardStars, 4, 'memory standard reward 4 stars');
    assertEqual(memory?.usesDynamicEnrichment, false, 'memory does not actively trigger enrichment');
    assertEqual(memory?.consumesDynamicCache, true, 'memory reads cached dynamic words in Online mode');

    // alphabet-order
    const alphaOrder = curriculumManager.getActivityConfig('alphabet-order');
    assertEqual(alphaOrder?.labelFr, 'Tableau Alphabet', 'alphabet-order UI label');
    assertEqual(alphaOrder?.defaultDifficultyId, 'all', 'alphabet-order default is all');
    assertEqual(alphaOrder?.difficulties.length, 5, 'alphabet-order has 5 ranges (all, g1-g4)');
    assertEqual(curriculumManager.getActivityDifficulty('alphabet-order', 'all')?.params?.rewardStars, 12, 'all = 12 stars');
    assertEqual(curriculumManager.getActivityDifficulty('alphabet-order', 'g1')?.params?.rewardStars, 5, 'g1 = 5 stars');
    assertEqual(curriculumManager.getActivityDifficulty('alphabet-order', 'g4')?.params?.endOrder, 28, 'g4 ends at 28');

    // treasure-chest
    const treasure = curriculumManager.getActivityConfig('treasure-chest');
    assertEqual(treasure?.defaultDifficultyId, 'medium', 'treasure default is medium');
    assertEqual(treasure?.difficulties.length, 3, 'treasure has 3 difficulties');
    assertEqual(
      curriculumManager.getActivityDifficulty('treasure-chest', 'medium')?.shortLabel,
      'Intermédiaire',
      'treasure medium label is Intermédiaire'
    );
    assertEqual(treasure?.params?.rewardStarsMin, 1, 'treasure min reward 1');
    assertEqual(treasure?.params?.rewardStarsMax, 10, 'treasure max reward 10');
  });

  runTest('4. Recognizes all 8 Geneva primary school level IDs (1P to 8P)', () => {
    assertEqual(KNOWN_SCHOOL_LEVEL_IDS.length, 8, '8 Geneva primary levels expected');
    for (const id of ['1P', '2P', '3P', '4P', '5P', '6P', '7P', '8P']) {
      assert(isSchoolLevelId(id), `${id} must be recognized as valid SchoolLevelId`);
    }
    for (const invalid of ['0P', '9P', '10P', 'CP', '']) {
      assert(!isSchoolLevelId(invalid), `${invalid} must be rejected`);
    }

    // Validate 7P & 8P coming-soon definitions structurally
    for (const lvl of ['7P', '8P'] as const) {
      const candidate = {
        ...raw1pCurriculum,
        metadata: {
          ...raw1pCurriculum.metadata,
          id: lvl,
          code: lvl,
          labelFr: `Primaire ${lvl}`,
          status: 'coming-soon',
        },
      };
      const res = validateCurriculum(candidate);
      assert(res.valid, `${lvl} structural validation must succeed`);
    }
  });

  runTest('5. Rejects non-object and structurally invalid curriculum payloads', () => {
    const nullRes = validateCurriculum(null);
    assertEqual(nullRes.valid, false, 'null must be rejected');
    assertEqual(nullRes.issues[0].code, 'INVALID_ROOT', 'null produces INVALID_ROOT');

    const emptyRes = validateCurriculum({});
    assertEqual(emptyRes.valid, false, 'empty object must be rejected');
    assert(
      emptyRes.issues.some((i) => i.code === 'UNSUPPORTED_SCHEMA_VERSION'),
      'missing schemaVersion flagged'
    );
    assert(
      emptyRes.issues.some((i) => i.code === 'INVALID_METADATA'),
      'missing metadata flagged'
    );
    assert(
      emptyRes.issues.some((i) => i.code === 'INVALID_ACTIVITIES'),
      'missing activities flagged'
    );
  });

  runTest('6. Rejects unsupported schemaVersion explicitly', () => {
    const futureSchema = {
      ...raw1pCurriculum,
      schemaVersion: 99,
    };
    const res = validateCurriculum(futureSchema);
    assertEqual(res.valid, false, 'unsupported schemaVersion must fail validation');
    assert(
      res.issues.some((i) => i.code === 'UNSUPPORTED_SCHEMA_VERSION'),
      'must emit UNSUPPORTED_SCHEMA_VERSION'
    );
  });

  runTest('7. Rejects invalid activity ID, duplicate IDs, bad params, and unknown defaultDifficultyId', () => {
    const badActivities = {
      ...raw1pCurriculum,
      activities: [
        {
          id: 'non-existent-game',
          enabled: true,
          labelFr: 'Inconnu',
          difficulties: [],
        },
        {
          id: 'numbers',
          enabled: true,
          labelFr: 'Les chiffres',
          defaultDifficultyId: 'level-999',
          consumesDynamicCache: 'yes',
          params: { nested: { invalid: true } },
          difficulties: [
            { id: 'level-10', labelFr: '0 à 10' },
            { id: 'level-10', labelFr: 'Doublon' },
          ],
        },
        {
          id: 'numbers',
          enabled: true,
          labelFr: 'Doublon activité',
          difficulties: [],
        },
      ],
    };
    const res = validateCurriculum(badActivities);
    assertEqual(res.valid, false, 'invalid activities payload must fail');
    const codes = new Set(res.issues.map((i) => i.code));
    assert(codes.has('INVALID_ACTIVITY_ID'), 'must flag INVALID_ACTIVITY_ID');
    assert(codes.has('DUPLICATE_DIFFICULTY_ID'), 'must flag DUPLICATE_DIFFICULTY_ID');
    assert(codes.has('UNKNOWN_DEFAULT_DIFFICULTY'), 'must flag UNKNOWN_DEFAULT_DIFFICULTY');
    assert(codes.has('DUPLICATE_ACTIVITY_ID'), 'must flag DUPLICATE_ACTIVITY_ID');
    assert(codes.has('INVALID_ACTIVITIES'), 'must flag invalid params/consumesDynamicCache');
  });

  runTest('8. Rejects active curriculum with zero enabled activities', () => {
    const disabledAll = {
      ...raw1pCurriculum,
      activities: raw1pCurriculum.activities.map((a) => ({ ...a, enabled: false })),
    };
    const res = validateCurriculum(disabledAll);
    assertEqual(res.valid, false, 'active curriculum with 0 enabled activities must fail');
    assert(
      res.issues.some((i) => i.code === 'INVALID_ACTIVITIES'),
      'must emit INVALID_ACTIVITIES'
    );
  });

  runTest('9. Unknown level ID falls back safely to 1P with explicit [AlifCurriculum] diagnostic', () => {
    const diag = captureConsoleDiagnostics(() => {
      const resUnknown = curriculumManager.resolveCurriculum('9P');
      assertEqual(resUnknown.usedFallback, true, 'unknown level must use fallback');
      assertEqual(resUnknown.fallbackReason, 'UNKNOWN_LEVEL', 'fallbackReason must be UNKNOWN_LEVEL');
      assertEqual(resUnknown.resolvedLevelId, DEFAULT_SCHOOL_LEVEL_ID, 'must resolve safely to 1P');

      const isolatedManager = createCurriculumManager({ '1P': raw1pCurriculum });
      const resUnregistered3p = isolatedManager.resolveCurriculum('3P');
      assertEqual(resUnregistered3p.usedFallback, true, 'unregistered 3P must use fallback');
      assertEqual(resUnregistered3p.fallbackReason, 'UNKNOWN_LEVEL', 'unregistered 3P reason');
      assertEqual(resUnregistered3p.resolvedLevelId, '1P', 'unregistered 3P resolves to 1P');
    });

    assert(diag.warns.length >= 2, 'must emit warnings on unknown level fallback');
    assert(
      diag.warns.every((w) => w.includes('[AlifCurriculum]') && w.includes('UNKNOWN_LEVEL')),
      'warnings must include [AlifCurriculum] prefix and fallback reason'
    );
  });

  runTest('10. Unavailable (coming-soon / disabled) or invalid level cannot be activated and logs diagnostics', () => {
    const diag = captureConsoleDiagnostics(() => {
      const customManager = createCurriculumManager({
        '1P': raw1pCurriculum,
        '2P': {
          ...raw1pCurriculum,
          metadata: {
            ...raw1pCurriculum.metadata,
            id: '2P',
            code: '2P',
            labelFr: 'Primaire 2P',
            status: 'coming-soon',
          },
        },
        '8P': {
          ...raw1pCurriculum,
          schemaVersion: 2,
          metadata: {
            ...raw1pCurriculum.metadata,
            id: '8P',
            code: '8P',
          },
        },
      });

      assertEqual(customManager.hasCurriculum('2P'), false, 'coming-soon 2P is not selectable');
      const res2p = customManager.resolveCurriculum('2P');
      assertEqual(res2p.usedFallback, true, 'coming-soon 2P falls back');
      assertEqual(res2p.fallbackReason, 'UNAVAILABLE_LEVEL', 'coming-soon reason');
      assertEqual(res2p.resolvedLevelId, '1P', 'coming-soon resolves to 1P');

      assertEqual(customManager.hasCurriculum('8P'), false, 'invalid 8P is not selectable');
      const res8p = customManager.resolveCurriculum('8P');
      assertEqual(res8p.usedFallback, true, 'invalid schema 8P falls back');
      assertEqual(res8p.fallbackReason, 'INVALID_CURRICULUM', 'invalid 8P reason');
      assert(
        res8p.issues.some((i) => i.code === 'UNSUPPORTED_SCHEMA_VERSION'),
        'invalid 8P exposes UNSUPPORTED_SCHEMA_VERSION'
      );
      assertEqual(res8p.resolvedLevelId, '1P', 'invalid 8P resolves safely to 1P');
    });

    assert(
      diag.errors.some(
        (e) => e.includes('[AlifCurriculum]') && e.includes('UNSUPPORTED_SCHEMA_VERSION')
      ),
      'invalid curriculum must emit explicit [AlifCurriculum] error diagnostic'
    );
    assert(
      diag.warns.some((w) => w.includes('[AlifCurriculum]') && w.includes('UNAVAILABLE_LEVEL')),
      'unavailable curriculum must emit explicit [AlifCurriculum] warning diagnostic'
    );
  });

  runTest('11. Corrupted 1P activates minimal structural emergency shell (0 duplicated activities) with explicit diagnostics', () => {
    const diag = captureConsoleDiagnostics(() => {
      const brokenManager = createCurriculumManager({
        '1P': { schemaVersion: 999, broken: true },
      });
      const res = brokenManager.resolveCurriculum('1P');
      assertEqual(res.usedFallback, true, 'corrupted 1P triggers emergency fallback');
      assertEqual(res.fallbackReason, 'INVALID_CURRICULUM', 'corrupted 1P reason');
      assertEqual(res.resolvedLevelId, '1P', 'emergency fallback level is 1P');
      assertEqual(
        res.curriculum.activities.length,
        0,
        'emergency fallback must NOT duplicate 1P pedagogical activities'
      );

      const missingNumbers = brokenManager.getActivityConfig('numbers');
      assertEqual(
        missingNumbers,
        null,
        'getActivityConfig returns null explicitly in emergency fallback'
      );
    });

    assert(
      diag.errors.some((e) => e.includes('[AlifCurriculum]') && e.includes('INVALID_CURRICULUM')),
      'corrupted 1P must log explicit [AlifCurriculum] error'
    );
    assert(
      diag.errors.some(
        (e) => e.includes('[AlifCurriculum]') && e.includes('numbers')
      ),
      'unresolvable activity in emergency fallback must emit explicit [AlifCurriculum] error'
    );
  });

  runTest('12. CurriculumProvider & useCurriculum render cleanly with zero network requests', () => {
    const Probe: React.FC = () => {
      const ctx = useCurriculum();
      const numbers = ctx.getActivityConfig('numbers');
      const defDiff = ctx.getActivityDifficulty('numbers');
      const treasureDiff = ctx.getActivityDifficulty('treasure-chest');
      return React.createElement(
        'div',
        null,
        `${ctx.activeLevelId}|${ctx.metadata.labelFr}|${ctx.getEnabledActivities().length}|${numbers?.id}|${defDiff?.id}|${treasureDiff?.id}`
      );
    };

    const html = renderToStaticMarkup(
      React.createElement(CurriculumProvider, null, React.createElement(Probe))
    );
    assertEqual(
      html,
      '<div>1P|Primaire 1P|11|numbers|level-10|medium</div>',
      'CurriculumProvider context output mismatch'
    );
    assertEqual(fetchCallCount, 0, 'zero network requests allowed during curriculum lifecycle');
  });
} finally {
  globalThis.fetch = originalFetch;
}

console.log(`\nSummary: ${passed} passed, ${failed} failed (network requests: ${fetchCallCount})`);
if (failed > 0) {
  throw new Error(`${failed} curriculum test(s) failed.`);
}

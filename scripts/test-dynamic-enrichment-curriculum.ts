import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

// Guarantee 100% offline execution (0 real network calls)
let unexpectedFetchCalls = 0;
globalThis.fetch = (async () => {
  unexpectedFetchCalls += 1;
  throw new Error('Unexpected network fetch during dynamic enrichment offline qualification');
}) as typeof fetch;

import { ARABIC_LETTERS } from '../src/data/arabicCurriculum';
import { curriculumManager } from '../src/curriculum/curriculumRegistry';
import { resolveCurriculumResources } from '../src/curriculum/curriculumResourceLoader';
import { mergeAudioManifests } from '../src/utils/audioCatalog';
import {
  buildCurriculumEnrichmentContext,
  filterWordEntriesByAllowedLexicalIds,
  getCurriculumSlateOccurrencesForLetter,
  resolveDrawMissingLetterConfig,
  resolveMemoryConfig,
  resolveTreasureChestConfig,
  resolveWordBuilderConfig,
} from '../src/curriculum/activityConfig';
import {
  getAllVerifiedLocalWords,
  getLocalMp3WordsForLetter,
  type AlifWordEntry,
} from '../src/utils/alifWordBank';
import { setAudioMode } from '../src/utils/audioModeConfig';
import {
  clearDynamicCache,
  getDynamicCacheStats,
  putCachedDynamicAudio,
  putCachedDynamicSvg,
  putCachedDynamicWord,
} from '../src/utils/dynamicCacheService';
import {
  configureDynamicEnrichment,
  pauseAndAbortEnrichment,
  refreshCurriculumResources,
  requestLetterEnrichment,
  resetEnrichmentQueue,
  resumeEnrichment,
  setDynamicEnrichmentTestHooks,
  waitForEnrichmentIdle,
  type CurriculumEnrichmentContext,
} from '../src/utils/dynamicEnrichmentService';
import { buildDynamicWordBatchPrompt } from '../src/utils/firebaseAiService';
import {
  buildSessionWordDeckWithCache,
  clearSessionSeenWords,
  fetchNextPedagogicalWord,
} from '../src/utils/pedagogicalContentService';
import { getUnifiedLexicalCatalog } from '../src/utils/staticResourceService';
import { resolveWordAudio, resolveWordVisual } from '../src/utils/resourceResolverService';
import { resolveCurriculumRefreshCandidates } from '../src/curriculum/curriculumRefresh';
import { buildTreasureDeck } from '../src/utils/treasureGameEngine';

let passed = 0;
let failed = 0;

async function runTest(name: string, fn: () => Promise<void> | void): Promise<void> {
  try {
    await fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`  FAIL  ${name}`);
    console.error(`        ${err instanceof Error ? err.message : String(err)}`);
  }
}

const VALID_OUTLINE = {
  paths: ['M 40 160 Q 105 80 170 160 Z'],
  circles: [{ cx: 105, cy: 135, r: 18 }],
  ellipses: [],
};

// Deterministic valid WAV-sized dummy payload (>= 64 bytes) for offline cache tests ONLY
const DUMMY_AUDIO_BASE64 = Buffer.alloc(128, 0x41).toString('base64');

const BA_LETTER = ARABIC_LETTERS.find((l) => l.id === 'ba')!;
const KAF_LETTER = ARABIC_LETTERS.find((l) => l.id === 'kaf')!;
const MIM_LETTER = ARABIC_LETTERS.find((l) => l.id === 'mim')!;

// Brand-new Arabic words intentionally ABSENT from static banks & 2P allowlists:
// 1. Complete compatible 5-letter word with ب (بَرْمِيلٌ = tonneau, 5 base letters ب ر م ي ل)
const NEW_COMPLETE_BA_WORD = 'بَرْمِيلٌ';
const NEW_COMPLETE_BA_FR = 'Tonneau';
// 2. Complete compatible 5-letter word with م (مِسْطَرَةٌ = règle, 5 base letters م س ط ر ة)
const NEW_COMPLETE_MIM_WORD = 'مِسْطَرَةٌ';
const NEW_COMPLETE_MIM_FR = 'Règle';
// 3. Incompatible too-long word (9 base letters > maxWordLetters=6)
const TOO_LONG_BA_WORD = 'بُرْتُقَالِيَّاتٌ';
// 4. Incompatible too-short word (2 base letters < minWordLetters=3)
const TOO_SHORT_BA_WORD = 'بَرٌّ';
// 5. Incompatible mismatched letter (stored under ba, contains no ب)
const WRONG_LETTER_WORD = 'قَلَمٌ';
// 6. Incomplete word: SVG only, missing Kore audio
const MISSING_AUDIO_BA_WORD = 'بُوصَلَةٌ';
// 7. Incomplete word: Kore audio only, missing SVG
const MISSING_SVG_BA_WORD = 'بِطَاقَةٌ';

async function resetAllTestState(): Promise<void> {
  setDynamicEnrichmentTestHooks(null);
  resetEnrichmentQueue('test-reset');
  clearSessionSeenWords();
  setAudioMode('mp3');
  await clearDynamicCache({ clearServerCache: false, reason: 'test-reset' });
}

async function seedCompleteDynamicWord(
  letterId: string,
  arabicWord: string,
  french: string
): Promise<void> {
  const w = await putCachedDynamicWord({ letterId, arabicWord, french });
  assert.ok(w, `putCachedDynamicWord should store ${arabicWord}`);
  const svg = await putCachedDynamicSvg({ arabicWord, french, outline: VALID_OUTLINE });
  assert.ok(svg, `putCachedDynamicSvg should store SVG for ${arabicWord}`);
  const audio = await putCachedDynamicAudio({
    arabicWord,
    audioBase64: DUMMY_AUDIO_BASE64,
    mimeType: 'audio/wav',
    voice: 'Kore',
  });
  assert.ok(audio, `putCachedDynamicAudio should store Kore audio for ${arabicWord}`);
}

async function main(): Promise<void> {
  console.log('\n=== Dynamic Enrichment & Curriculum Compatibility Qualification ===');

  const curricula = curriculumManager.getActiveCurricula();
  const c1p = curricula.find((c) => c.metadata.id === '1P');
  const c2p = curricula.find((c) => c.metadata.id === '2P');
  assert.ok(c1p && c2p, 'Both 1P and 2P curricula must be registered');

  const ROOT_DIR = path.resolve(process.cwd());
  const baseManifest = JSON.parse(fs.readFileSync(path.resolve(ROOT_DIR, 'public/audio/manifest.json'), 'utf8'));
  const p1Manifest = JSON.parse(fs.readFileSync(path.resolve(ROOT_DIR, 'public/audio/p1-manifest.json'), 'utf8'));
  const mergedManifest = mergeAudioManifests(baseManifest, [p1Manifest]);
  const res2p = resolveCurriculumResources(c2p, mergedManifest);

  const wb2p = resolveWordBuilderConfig(c2p, res2p);
  const mem2p = resolveMemoryConfig(c2p, res2p);
  const tr2p = resolveTreasureChestConfig(c2p, res2p);
  const slate2p = resolveDrawMissingLetterConfig(c2p, res2p);
  const catalog = getUnifiedLexicalCatalog(null);
  const allStatic = getAllVerifiedLocalWords(null);

  const wb2pStaticBaseline = filterWordEntriesByAllowedLexicalIds(
    allStatic,
    wb2p.allowedLexicalIds,
    catalog
  );
  const mem2pStaticBaseline = filterWordEntriesByAllowedLexicalIds(
    allStatic,
    mem2p.allowedLexicalIds,
    catalog
  );
  const tr2pStaticBaseline = filterWordEntriesByAllowedLexicalIds(
    allStatic,
    tr2p.allowedLexicalIds,
    catalog
  );

  // Confirm test fixtures really have static allowlists in 2P and our new word is NOT in them
  assert.ok(wb2p.allowedLexicalIds && wb2p.allowedLexicalIds.length > 0);
  assert.ok(mem2p.allowedLexicalIds && mem2p.allowedLexicalIds.length > 0);
  assert.ok(tr2p.allowedLexicalIds && tr2p.allowedLexicalIds.length > 0);
  assert.ok(slate2p.allowedSlateIds && slate2p.allowedSlateIds.length > 0);
  assert.ok(!wb2pStaticBaseline.some((w) => w.arabicWord === NEW_COMPLETE_BA_WORD));
  assert.ok(!mem2pStaticBaseline.some((w) => w.arabicWord === NEW_COMPLETE_BA_WORD));
  assert.ok(!tr2pStaticBaseline.some((w) => w.arabicWord === NEW_COMPLETE_BA_WORD));

  // --------------------------------------------------------------------------
  // 1. Newly generated complete dynamic word ABSENT from 2P static allowlists
  //    IS selectable in Online mode & strictly excluded in Local (mp3) mode
  // --------------------------------------------------------------------------
  await runTest(
    '1a. WordBuilder 2P (allowedLexicalIds): selects new complete dynamic word in Online mode and excludes it in Local mp3 mode',
    async () => {
      await resetAllTestState();
      await seedCompleteDynamicWord(BA_LETTER.id, NEW_COMPLETE_BA_WORD, NEW_COMPLETE_BA_FR);

      // Local mode: 100% static curated baseline, NEVER returns dynamic word
      const localDeck = await buildSessionWordDeckWithCache({
        scope: 'wb-2p-local',
        count: wb2p.questionsPerSession,
        manifest: null,
        mode: 'mp3',
        minLetters: wb2p.minWordLetters,
        maxLetters: wb2p.maxWordLetters,
        staticPoolOverride: wb2pStaticBaseline,
        consumeDynamicCache: wb2p.consumesDynamicCache,
      });
      assert.equal(localDeck.length, wb2p.questionsPerSession);
      assert.ok(
        !localDeck.some((w) => w.arabicWord === NEW_COMPLETE_BA_WORD),
        'Local mp3 mode must NEVER return dynamic cached words'
      );
      const staticKeys = new Set(wb2pStaticBaseline.map((w) => w.arabicWord));
      assert.ok(
        localDeck.every((w) => staticKeys.has(w.arabicWord)),
        'Local mp3 deck must come exclusively from 2P static baseline'
      );

      // Online mode: complete compatible dynamic word absent from allowedLexicalIds IS selected
      setAudioMode('gemini-live');
      const onlineDeck = await buildSessionWordDeckWithCache({
        scope: 'wb-2p-online',
        count: wb2p.questionsPerSession,
        manifest: null,
        mode: 'gemini-live',
        minLetters: wb2p.minWordLetters,
        maxLetters: wb2p.maxWordLetters,
        staticPoolOverride: wb2pStaticBaseline,
        consumeDynamicCache: wb2p.consumesDynamicCache,
      });
      assert.equal(onlineDeck.length, wb2p.questionsPerSession);
      assert.ok(
        onlineDeck.some((w) => w.arabicWord === NEW_COMPLETE_BA_WORD),
        'Online WordBuilder 2P deck must include compatible complete dynamic cached word'
      );

      // Refresh via fetchNextPedagogicalWord also selects it in Online mode
      clearSessionSeenWords('wb-2p-refresh');
      const refreshRes = await fetchNextPedagogicalWord({
        scope: 'wb-2p-refresh',
        letter: BA_LETTER,
        manifest: null,
        currentArabicWord: null,
        purpose: 'builder',
        minBaseLetters: wb2p.minWordLetters,
        maxBaseLetters: wb2p.maxWordLetters,
        staticPoolOverride: wb2pStaticBaseline,
        consumeDynamicCache: wb2p.consumesDynamicCache,
        enableEnrichment: false,
        mode: 'gemini-live',
      });
      assert.equal(refreshRes.word?.arabicWord, NEW_COMPLETE_BA_WORD);
      assert.equal(refreshRes.wordSource, 'cache');
      assert.equal(refreshRes.visualSource, 'cache');
      assert.equal(refreshRes.audioSource, 'cache');
    }
  );

  await runTest(
    '1b. MemoryPairs 2P (allowedLexicalIds, usesDynamicEnrichment=false, consumesDynamicCache=true): consumes complete dynamic cache in Online mode without generating',
    async () => {
      await resetAllTestState();
      await seedCompleteDynamicWord(MIM_LETTER.id, NEW_COMPLETE_MIM_WORD, NEW_COMPLETE_MIM_FR);
      assert.equal(mem2p.usesDynamicEnrichment, false);
      assert.equal(mem2p.consumesDynamicCache, true);

      let batchCalls = 0;
      setDynamicEnrichmentTestHooks({
        isBackendReady: () => true,
        isTextServiceAvailable: () => true,
        isAudioServiceAvailable: () => true,
        generateWordBatch: async () => {
          batchCalls += 1;
          return { words: [], rejectedCount: 0, modelUsed: 'test', durationMs: 1 };
        },
      });

      // Local mode excludes dynamic cache
      const localDeck = await buildSessionWordDeckWithCache({
        scope: 'mem-2p-local',
        count: mem2p.pairsCount,
        manifest: null,
        mode: 'mp3',
        uniqueVisuals: true,
        staticPoolOverride: mem2pStaticBaseline,
        consumeDynamicCache: mem2p.consumesDynamicCache,
      });
      assert.ok(!localDeck.some((w) => w.arabicWord === NEW_COMPLETE_MIM_WORD));

      // Online mode consumes complete dynamic cache with zero enrichment calls
      setAudioMode('gemini-live');
      const onlineDeck = await buildSessionWordDeckWithCache({
        scope: 'mem-2p-online',
        count: mem2p.pairsCount,
        manifest: null,
        mode: 'gemini-live',
        uniqueVisuals: true,
        staticPoolOverride: mem2pStaticBaseline,
        consumeDynamicCache: mem2p.consumesDynamicCache,
      });
      assert.equal(onlineDeck.length, mem2p.pairsCount);
      assert.ok(
        onlineDeck.some((w) => w.arabicWord === NEW_COMPLETE_MIM_WORD),
        'Online MemoryPairs 2P must select complete cached dynamic word absent from allowedLexicalIds'
      );
      assert.equal(batchCalls, 0, 'MemoryPairs must never trigger new AI generation');
    }
  );

  await runTest(
    '1c. TreasureChest 2P (allowedLexicalIds): mixes complete dynamic cached words in Online mode and stays 100% static in Local mp3 mode',
    async () => {
      await resetAllTestState();
      await seedCompleteDynamicWord(BA_LETTER.id, NEW_COMPLETE_BA_WORD, NEW_COMPLETE_BA_FR);

      const localDeck = await buildTreasureDeck({
        difficulty: 'challenge',
        count: 8,
        manifest: null,
        mode: 'mp3',
        allowedEntries: tr2pStaticBaseline,
        enableEnrichment: false,
        consumeDynamicCache: tr2p.consumesDynamicCache,
      });
      assert.equal(localDeck.length, 8);
      assert.ok(!localDeck.some((c) => c.entry.arabicWord === NEW_COMPLETE_BA_WORD));

      setAudioMode('gemini-live');
      const onlineDeck = await buildTreasureDeck({
        difficulty: 'challenge',
        count: 8,
        manifest: null,
        mode: 'gemini-live',
        allowedEntries: tr2pStaticBaseline,
        enableEnrichment: false,
        consumeDynamicCache: tr2p.consumesDynamicCache,
      });
      assert.equal(onlineDeck.length, 8);
      assert.ok(
        onlineDeck.some((c) => c.entry.arabicWord === NEW_COMPLETE_BA_WORD),
        'Online TreasureChest 2P must include complete cached dynamic word absent from allowedLexicalIds'
      );
    }
  );

  await runTest(
    '1d. DrawMissingLetter 2P (allowedSlateIds): selects complete dynamic cached word in Online mode and keeps curated static baseline in Local mp3 mode',
    async () => {
      await resetAllTestState();
      await seedCompleteDynamicWord(BA_LETTER.id, NEW_COMPLETE_BA_WORD, NEW_COMPLETE_BA_FR);

      const slateOccs = getCurriculumSlateOccurrencesForLetter(
        BA_LETTER.id,
        slate2p.allowedSlateIds,
        catalog
      );
      const localBa = getLocalMp3WordsForLetter(BA_LETTER, null);
      const slateStaticBaseline: AlifWordEntry[] = slateOccs.map((occ) => {
        const existing = localBa.find((w) => w.arabicWord === occ.arabicText);
        if (existing) return existing;
        return {
          id: occ.id,
          arabicWord: occ.arabicText,
          french: occ.translationFr ?? occ.arabicText,
          visual: occ.visualRef?.visual ?? { type: 'story', id: BA_LETTER.illustrationId },
          letterId: BA_LETTER.id,
          source: 'mp3',
        };
      });
      assert.ok(slateStaticBaseline.length >= 2);

      // Local mode: strictly curated 2P slate words
      const localPick = await fetchNextPedagogicalWord({
        scope: 'slate-2p-local',
        letter: BA_LETTER,
        manifest: null,
        currentArabicWord: slateStaticBaseline[0].arabicWord,
        purpose: 'slate',
        staticPoolOverride: slateStaticBaseline,
        consumeDynamicCache: slate2p.consumesDynamicCache,
        enableEnrichment: false,
        mode: 'mp3',
      });
      assert.ok(localPick.word);
      assert.ok(slateStaticBaseline.some((s) => s.arabicWord === localPick.word!.arabicWord));

      // Online mode: selects newly generated complete dynamic word absent from allowedSlateIds
      setAudioMode('gemini-live');
      const onlinePick = await fetchNextPedagogicalWord({
        scope: 'slate-2p-online',
        letter: BA_LETTER,
        manifest: null,
        currentArabicWord: slateStaticBaseline[0].arabicWord,
        purpose: 'slate',
        staticPoolOverride: slateStaticBaseline,
        consumeDynamicCache: slate2p.consumesDynamicCache,
        enableEnrichment: false,
        mode: 'gemini-live',
      });
      assert.equal(onlinePick.word?.arabicWord, NEW_COMPLETE_BA_WORD);
      assert.equal(onlinePick.wordSource, 'cache');
    }
  );

  // --------------------------------------------------------------------------
  // 2. Pedagogically incompatible dynamic content IS rejected
  // --------------------------------------------------------------------------
  await runTest(
    '2. Incompatible dynamic words (out of length bounds, disallowed letter, or wrong letter) are rejected',
    async () => {
      await resetAllTestState();
      await seedCompleteDynamicWord(BA_LETTER.id, TOO_LONG_BA_WORD, 'Trop long');
      await seedCompleteDynamicWord(BA_LETTER.id, TOO_SHORT_BA_WORD, 'Trop court');
      await seedCompleteDynamicWord(BA_LETTER.id, WRONG_LETTER_WORD, 'Mauvaise lettre');
      await seedCompleteDynamicWord(KAF_LETTER.id, 'كُرَّاسَةٌ', 'Cahier'); // kaf not in ['ba', 'mim']

      setAudioMode('gemini-live');

      // 2a. WordBuilder bounds (3..6) reject 2-letter, 9-letter, wrong-letter, and disallowed-letter words
      const deck = await buildSessionWordDeckWithCache({
        scope: 'compat-wb',
        count: 6,
        manifest: null,
        mode: 'gemini-live',
        minLetters: 3,
        maxLetters: 6,
        allowedLetterIds: ['ba', 'mim'],
        staticPoolOverride: wb2pStaticBaseline,
        consumeDynamicCache: true,
      });
      for (const forbidden of [TOO_LONG_BA_WORD, TOO_SHORT_BA_WORD, WRONG_LETTER_WORD, 'كُرَّاسَةٌ']) {
        assert.ok(
          !deck.some((w) => w.arabicWord === forbidden),
          `Incompatible dynamic word ${forbidden} must be rejected from deck`
        );
      }

      // 2b. fetchNextPedagogicalWord rejects out-of-bounds and wrong-letter dynamic entries
      const fetched = await fetchNextPedagogicalWord({
        scope: 'compat-fetch',
        letter: BA_LETTER,
        manifest: null,
        currentArabicWord: null,
        purpose: 'builder',
        minBaseLetters: 3,
        maxBaseLetters: 6,
        allowedLetterIds: ['ba', 'mim'],
        staticPoolOverride: wb2pStaticBaseline,
        consumeDynamicCache: true,
        enableEnrichment: false,
        mode: 'gemini-live',
      });
      assert.equal(fetched.completeSelectableCount, 0);
      assert.equal(fetched.wordSource, 'static');

      // 2c. TreasureChest rejects disallowed letter dynamic entry and mismatched-letter entry
      const treasureDeck = await buildTreasureDeck({
        difficulty: 'consolidation',
        count: 6,
        manifest: null,
        mode: 'gemini-live',
        allowedEntries: tr2pStaticBaseline,
        allowedLetterIds: ['mim'],
        enableEnrichment: false,
        consumeDynamicCache: true,
      });
      assert.ok(!treasureDeck.some((c) => c.entry.arabicWord === 'كُرَّاسَةٌ'));
      assert.ok(!treasureDeck.some((c) => c.entry.arabicWord === WRONG_LETTER_WORD));
    }
  );

  // --------------------------------------------------------------------------
  // 3. Incomplete dynamic content (missing SVG or missing Kore audio) is NEVER proposed
  // --------------------------------------------------------------------------
  await runTest(
    '3. Incomplete dynamic words (missing SVG or missing Kore audio) are NEVER proposed in multi-resource activities',
    async () => {
      await resetAllTestState();

      // Word with SVG only (NO Kore audio)
      await putCachedDynamicWord({
        letterId: BA_LETTER.id,
        arabicWord: MISSING_AUDIO_BA_WORD,
        french: 'Boussole',
      });
      await putCachedDynamicSvg({
        arabicWord: MISSING_AUDIO_BA_WORD,
        french: 'Boussole',
        outline: VALID_OUTLINE,
      });

      // Word with Kore audio only (NO SVG)
      await putCachedDynamicWord({
        letterId: BA_LETTER.id,
        arabicWord: MISSING_SVG_BA_WORD,
        french: 'Carte',
      });
      await putCachedDynamicAudio({
        arabicWord: MISSING_SVG_BA_WORD,
        audioBase64: DUMMY_AUDIO_BASE64,
        mimeType: 'audio/wav',
        voice: 'Kore',
      });

      setAudioMode('gemini-live');

      for (const purpose of ['vocabulary', 'drawing', 'slate', 'builder'] as const) {
        const res = await fetchNextPedagogicalWord({
          scope: `incomplete-${purpose}`,
          letter: BA_LETTER,
          manifest: null,
          currentArabicWord: null,
          purpose,
          maxBaseLetters: 6,
          consumeDynamicCache: true,
          enableEnrichment: false,
          mode: 'gemini-live',
        });
        assert.equal(res.completeSelectableCount, 0, `${purpose}: 0 complete dynamic entries`);
        assert.equal(res.partialEnrichingCount, 2, `${purpose}: both partials counted & excluded`);
        assert.notEqual(res.word?.arabicWord, MISSING_AUDIO_BA_WORD);
        assert.notEqual(res.word?.arabicWord, MISSING_SVG_BA_WORD);
        assert.equal(res.wordSource, 'static');
      }

      const deck = await buildSessionWordDeckWithCache({
        scope: 'incomplete-deck',
        count: 8,
        manifest: null,
        mode: 'gemini-live',
        staticPoolOverride: mem2pStaticBaseline,
        consumeDynamicCache: true,
      });
      assert.ok(!deck.some((w) => w.arabicWord === MISSING_AUDIO_BA_WORD));
      assert.ok(!deck.some((w) => w.arabicWord === MISSING_SVG_BA_WORD));

      const treasure = await buildTreasureDeck({
        difficulty: 'challenge',
        count: 8,
        manifest: null,
        mode: 'gemini-live',
        allowedEntries: tr2pStaticBaseline,
        enableEnrichment: false,
        consumeDynamicCache: true,
      });
      assert.ok(!treasure.some((c) => c.entry.arabicWord === MISSING_AUDIO_BA_WORD));
      assert.ok(!treasure.some((c) => c.entry.arabicWord === MISSING_SVG_BA_WORD));
    }
  );

  // --------------------------------------------------------------------------
  // 4. Switching school level (1P <-> 2P) preserves the persistent dynamic cache
  // --------------------------------------------------------------------------
  await runTest(
    '4. Switching school level (1P <-> 2P) preserves alif_dynamic_cache_v1 intact and shares entries across levels',
    async () => {
      await resetAllTestState();
      await seedCompleteDynamicWord(BA_LETTER.id, NEW_COMPLETE_BA_WORD, NEW_COMPLETE_BA_FR);

      const statsBefore = await getDynamicCacheStats();
      assert.equal(statsBefore.wordCount, 1);
      assert.equal(statsBefore.svgCount, 1);
      assert.equal(statsBefore.audioCount, 1);

      // Exact lifecycle hooks executed by ProgressContext on school level change (1P -> 2P -> 1P)
      resetEnrichmentQueue('school-level-switch');
      clearSessionSeenWords();

      const statsAfter2p = await getDynamicCacheStats();
      assert.equal(statsAfter2p.wordCount, 1, 'Dynamic words must persist across 1P -> 2P switch');
      assert.equal(statsAfter2p.svgCount, 1, 'Dynamic SVGs must persist across 1P -> 2P switch');
      assert.equal(statsAfter2p.audioCount, 1, 'Dynamic Kore audios must persist across 1P -> 2P switch');

      setAudioMode('gemini-live');
      const pickedIn2p = await fetchNextPedagogicalWord({
        scope: 'level-switch-2p',
        letter: BA_LETTER,
        manifest: null,
        currentArabicWord: null,
        purpose: 'vocabulary',
        staticPoolOverride: wb2pStaticBaseline,
        enableEnrichment: false,
        mode: 'gemini-live',
      });
      assert.equal(pickedIn2p.word?.arabicWord, NEW_COMPLETE_BA_WORD);

      // Switch back 2P -> 1P
      resetEnrichmentQueue('school-level-switch');
      clearSessionSeenWords();

      const pickedIn1p = await fetchNextPedagogicalWord({
        scope: 'level-switch-1p',
        letter: BA_LETTER,
        manifest: null,
        currentArabicWord: null,
        purpose: 'vocabulary',
        enableEnrichment: false,
        mode: 'gemini-live',
      });
      assert.equal(pickedIn1p.word?.arabicWord, NEW_COMPLETE_BA_WORD);
    }
  );

  // --------------------------------------------------------------------------
  // 5. Active curriculum and enabled themes influence AI generation requests
  //    (and deferred themes famille/couleurs/corps remain inactive)
  // --------------------------------------------------------------------------
  await runTest(
    '5. Active curriculum metadata & enabled themes propagate to Gemini batch requests while deferred themes remain inactive',
    async () => {
      await resetAllTestState();

      const ctx1p = buildCurriculumEnrichmentContext(c1p);
      const ctx2p = buildCurriculumEnrichmentContext(c2p, {
        minWordLetters: wb2p.minWordLetters,
        maxWordLetters: wb2p.maxWordLetters,
      });

      assert.equal(ctx1p.levelCode, '1P');
      assert.equal(ctx2p.levelCode, '2P');
      assert.equal(ctx2p.ageRangeFr, '5 – 6 ans');
      assert.equal(ctx2p.minWordLetters, 3);
      assert.equal(ctx2p.maxWordLetters, 6);
      assert.ok((ctx2p.themeHints?.length ?? 0) > 0);

      const prompt2p = buildDynamicWordBatchPrompt({
        letter: BA_LETTER,
        count: 6,
        excludeWords: ['بَيْتٌ'],
        curriculumContext: ctx2p,
      });
      assert.ok(prompt2p.includes('Contexte pédagogique actif : 2P'));
      assert.ok(prompt2p.includes('5 – 6 ans'));
      assert.ok(prompt2p.includes('entre 3 et 6 lettres de base arabes'));

      // 2P active themes include everyday words and thematic vocabulary
      const enabledThemeText = (c2p.themes ?? [])
        .filter((t) => t.enabled)
        .map((t) => `${t.id} ${t.titleFr} ${t.descriptionFr}`.toLowerCase())
        .join(' ');
      assert.ok(enabledThemeText.includes('quotidien') || enabledThemeText.includes('vocabulaire'));
      const deferredComp = (c2p.competencies ?? []).find(
        (c) => c.id === 'comp-2p-lexicon-family-colors-body-offline'
      );
      assert.ok(deferredComp && deferredComp.implemented === true);

      // Verify requestLetterEnrichment actually delivers curriculumContext to the generator hook
      let capturedContext: CurriculumEnrichmentContext | undefined;
      configureDynamicEnrichment({ letterBatchCooldownMs: 0, batchSize: 1 });
      setDynamicEnrichmentTestHooks({
        isBackendReady: () => true,
        isTextServiceAvailable: () => true,
        isAudioServiceAvailable: () => false,
        generateWordBatch: async ({ curriculumContext }) => {
          capturedContext = curriculumContext;
          return {
            words: [],
            rejectedCount: 0,
            modelUsed: 'test-offline-hook',
            durationMs: 1,
          };
        },
      });

      setAudioMode('gemini-live');
      requestLetterEnrichment(BA_LETTER, null, {
        forceBatch: true,
        curriculumContext: ctx2p,
      });

      // Wait briefly for microtask queue pump
      for (let i = 0; i < 20 && !capturedContext; i += 1) {
        await new Promise((r) => setTimeout(r, 15));
      }
      assert.ok(capturedContext, 'requestLetterEnrichment must pass curriculumContext to batch generator');
      assert.equal(capturedContext.levelCode, '2P');
      assert.equal(capturedContext.maxWordLetters, 6);
    }
  );

  // --------------------------------------------------------------------------
  // 6. Anti-repetition & 1P historical behavior preservation
  // --------------------------------------------------------------------------
  await runTest(
    '6. Unified anti-repetition across dynamic + curated static pool and 100% 1P historical parity',
    async () => {
      await resetAllTestState();
      await seedCompleteDynamicWord(BA_LETTER.id, NEW_COMPLETE_BA_WORD, NEW_COMPLETE_BA_FR);

      const slateOccs = getCurriculumSlateOccurrencesForLetter(
        BA_LETTER.id,
        slate2p.allowedSlateIds,
        catalog
      );
      const localBa = getLocalMp3WordsForLetter(BA_LETTER, null);
      const curatedPool: AlifWordEntry[] = slateOccs.slice(0, 2).map((occ) => {
        const existing = localBa.find((w) => w.arabicWord === occ.arabicText);
        if (existing) return existing;
        return {
          id: occ.id,
          arabicWord: occ.arabicText,
          french: occ.translationFr ?? occ.arabicText,
          visual: occ.visualRef?.visual ?? { type: 'story', id: BA_LETTER.illustrationId },
          letterId: BA_LETTER.id,
          source: 'mp3',
        };
      });
      assert.equal(curatedPool.length, 2);

      // Total combined pool = 1 dynamic + 2 static = 3 distinct words
      setAudioMode('gemini-live');
      const seenWords: string[] = [];
      let current: string | null = null;
      for (let i = 0; i < 3; i += 1) {
        const res = await fetchNextPedagogicalWord({
          scope: 'anti-rep-cycle',
          letter: BA_LETTER,
          manifest: null,
          currentArabicWord: current,
          purpose: 'slate',
          staticPoolOverride: curatedPool,
          enableEnrichment: false,
          mode: 'gemini-live',
        });
        assert.ok(res.word, `Pick #${i + 1} must succeed`);
        seenWords.push(res.word.arabicWord);
        current = res.word.arabicWord;
      }
      assert.equal(
        new Set(seenWords).size,
        3,
        `All 3 distinct words (1 dynamic + 2 static) must appear before repeating; got ${seenWords.join(', ')}`
      );
      assert.equal(seenWords[0], NEW_COMPLETE_BA_WORD, 'Unseen dynamic word is prioritized once per cycle');

      // 4th pick resets cycle cleanly without back-to-back repeat
      const pick4 = await fetchNextPedagogicalWord({
        scope: 'anti-rep-cycle',
        letter: BA_LETTER,
        manifest: null,
        currentArabicWord: current,
        purpose: 'slate',
        staticPoolOverride: curatedPool,
        enableEnrichment: false,
        mode: 'gemini-live',
      });
      assert.equal(pick4.cycleReset, true);
      assert.notEqual(pick4.word?.arabicWord, current);

      // 1P historical behavior: unrestricted pools (allowedLexicalIds === null) work in both modes
      const wb1p = resolveWordBuilderConfig(c1p);
      assert.equal(wb1p.allowedLexicalIds, null);
      assert.equal(wb1p.minWordLetters, 3);
      assert.equal(wb1p.maxWordLetters, 5);
      const deck1pOnline = await buildSessionWordDeckWithCache({
        scope: 'wb-1p-online',
        count: wb1p.questionsPerSession,
        manifest: null,
        mode: 'gemini-live',
        minLetters: wb1p.minWordLetters,
        maxLetters: wb1p.maxWordLetters,
      });
      assert.equal(deck1pOnline.length, wb1p.questionsPerSession);
      assert.ok(deck1pOnline.some((w) => w.arabicWord === NEW_COMPLETE_BA_WORD));
    }
  );

  await runTest('Direct resolution uses cached media in Live offline and static only in Local', async () => {
    await resetAllTestState();
    await putCachedDynamicAudio({
      arabicWord: NEW_COMPLETE_BA_WORD, audioBase64: DUMMY_AUDIO_BASE64,
      mimeType: 'audio/wav', voice: 'Kore',
    });
    await putCachedDynamicSvg({
      arabicWord: NEW_COMPLETE_BA_WORD, french: NEW_COMPLETE_BA_FR, outline: VALID_OUTLINE,
    });
    const params = {
      arabicWord: NEW_COMPLETE_BA_WORD, french: NEW_COMPLETE_BA_FR,
      fallbackIllustrationId: 'lion' as const,
    };
    assert.equal((await resolveWordAudio({ ...params, manifest: null, mode: 'mp3' })), null);
    assert.equal((await resolveWordVisual({ ...params, mode: 'mp3' })).origin, 'static-fallback');
    assert.equal((await resolveWordAudio({ ...params, manifest: null, mode: 'gemini-live' }))?.origin, 'cache');
    assert.equal((await resolveWordVisual({ ...params, mode: 'gemini-live' })).origin, 'cache');
  });

  await runTest('Proactive refresh is scoped, bounded, interruptible and skips sufficient pools', async () => {
    await resetAllTestState();
    assert.deepEqual(resolveCurriculumRefreshCandidates(c2p, res2p), [], 'The shipped annual plan enriches on activity demand');
    const refreshEnabled = { ...c2p, enrichmentPolicy: { ...c2p.enrichmentPolicy, sessionRefreshLetters: 1 } };
    const candidates = resolveCurriculumRefreshCandidates(refreshEnabled, res2p);
    assert.ok(candidates.length > 1);
    assert.ok(candidates.every(({ curriculumContext }) => curriculumContext.levelCode === '2P'));
    const ba = candidates.find(({ letter }) => letter.id === BA_LETTER.id);
    assert.ok(ba);
    configureDynamicEnrichment({ minDynamicWordsTarget: 1, letterBatchCooldownMs: 0 });
    let calls = 0;
    let started!: () => void;
    const firstCall = new Promise<void>((resolve) => { started = resolve; });
    setDynamicEnrichmentTestHooks({
      isBackendReady: () => true, isTextServiceAvailable: () => true, isAudioServiceAvailable: () => false,
      generateWordBatch: async ({ curriculumContext, signal }) => {
        assert.equal(curriculumContext?.levelId, '2P');
        calls += 1;
        if (calls === 1) {
          started();
          await new Promise<void>((resolve) => signal.addEventListener('abort', () => resolve(), { once: true }));
        }
        return { words: [], rejectedCount: 0, modelUsed: 'mock', durationMs: 1 };
      },
    });
    const selected = new Set<string>();
    const { signal } = new AbortController();
    await refreshCurriculumResources([ba], null, 1, selected, signal);
    assert.equal(selected.size, 0, 'Local schedules no enrichments');
    setAudioMode('gemini-live');
    await seedCompleteDynamicWord(BA_LETTER.id, NEW_COMPLETE_BA_WORD, NEW_COMPLETE_BA_FR);
    await refreshCurriculumResources([ba], null, 1, selected, signal);
    assert.equal(selected.size, 0, 'A sufficiently varied pool is skipped');
    const others = candidates.filter(({ letter }) => letter.id !== BA_LETTER.id);
    await refreshCurriculumResources(others, null, 1, selected, signal);
    await Promise.race([firstCall, new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error('The refresh did not start')), 750).unref();
    })]);
    assert.equal(selected.size, 1);
    pauseAndAbortEnrichment();
    resumeEnrichment();
    await waitForEnrichmentIdle();
    assert.equal(calls, 2, 'Reconnect resumes the interrupted task once');
    await refreshCurriculumResources(others, null, 0, selected, signal);
    assert.equal(calls, 2, 'The program limit prevents a second pool in this activation');
  });

  await resetAllTestState();
  assert.equal(unexpectedFetchCalls, 0, 'Test suite must execute with 0 real network calls');

  console.log(`\nSummary: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) {
    process.exit(1);
  }
}

void main();

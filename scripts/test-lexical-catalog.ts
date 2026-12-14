/**
 * Automated verification suite for the unified common lexical catalog (ALIF-CURRICULUM-06).
 *
 * Covers Sections 20A–20E (36 checks):
 * - 20A: Exact inventory & lossless source coverage (243 occurrences, 122 vocalized entries, 28/75/120/12/8)
 * - 20B: Stable lexical IDs, lookups, vocalized variant preservation (خُرُوف vs خَرُوف), optional fields
 * - 20C: AudioCatalog resolution, voice variants, multi-visual preservation, drawing models, missing resources
 * - 20D: Letter/activity associations, historical set reconstruction, initial/medial/final/multi occurrences, level independence
 * - 20E: Memoization, existing services non-regression, zero network/IndexedDB/AI/new deps, Fire 7 Kids perf
 *
 * Usage:
 *   npx tsx scripts/test-lexical-catalog.ts
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ARABIC_LETTERS,
  TREASURE_STICKERS,
  WORD_CHALLENGES,
} from '../src/data/arabicCurriculum';
import {
  ANIMAL_DRAWING_BANK,
  ANIMAL_SHAPES,
} from '../src/data/animalDrawingBank';
import { SLATE_WORDS_BANK } from '../src/data/wordSlateBank';
import { type AudioManifest, normalizeAudioText } from '../src/utils/audioInventory';
import { createAudioCatalog } from '../src/utils/audioCatalog';
import {
  buildLexicalId,
  createLexicalCatalog,
  isValidStaticVisual,
} from '../src/utils/lexicalCatalog';
import {
  findStaticAudioForWord,
  findStaticVisualForWord,
  getAllStaticWords,
  getStaticResourceSummary,
  getUnifiedLexicalCatalog,
  getUnifiedStaticAudioCatalog,
} from '../src/utils/staticResourceService';

const ROOT_DIR = process.cwd();
const MANIFEST_PATH = path.resolve(ROOT_DIR, 'public/audio/manifest.json');
const PACKAGE_JSON_PATH = path.resolve(ROOT_DIR, 'package.json');

const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8')) as AudioManifest;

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

// Block network requests globally to guarantee 100% offline/read-only behavior
const originalFetch = globalThis.fetch;
let fetchCallCount = 0;
globalThis.fetch = (() => {
  fetchCallCount += 1;
  throw new Error('Network call forbidden inside LexicalCatalog!');
}) as typeof fetch;

const initStartMs = performance.now();
const audioCatalog = createAudioCatalog(manifest);
const catalog = createLexicalCatalog(audioCatalog);
const initDurationMs = performance.now() - initStartMs;

console.log('Running Alif Unified Lexical Catalog test suite (ALIF-CURRICULUM-06)...');

// ============================================================================
// 20A — Inventaire exact et couverture complète des sources
// ============================================================================

test('20A.1 Exact inventory: 122 distinct vocalized entries, 121 unvocalized, 243 occurrences', () => {
  assert.equal(catalog.size, 122);
  assert.equal(catalog.occurrenceCount, 243);
  assert.equal(catalog.stats.distinctVocalizedEntries, 122);
  assert.equal(catalog.stats.distinctUnvocalizedForms, 121);
  assert.equal(catalog.stats.distinctNormalizedForms, 121);
  assert.equal(catalog.stats.totalOccurrences, 243);
  assert.equal(catalog.getAll().length, 122);
  assert.equal(catalog.getAllOccurrences().length, 243);
});

test('20A.2 Covers all 28 ARABIC_LETTERS example words without loss', () => {
  const sets = catalog.reconstructHistoricalSets();
  assert.equal(sets.alphabetExamples.length, 28);
  for (const letter of ARABIC_LETTERS) {
    const occ = catalog.getOccurrenceByHistoricalId(`ARABIC_LETTERS.${letter.id}.exampleWord`);
    assert.ok(occ, `Missing alphabet example for ${letter.id}`);
    assert.equal(occ.arabicText, normalizeAudioText(letter.exampleWord));
    assert.equal(occ.translationFr, letter.exampleFr);
    assert.equal(occ.translit, letter.exampleTranslit);
    assert.equal(occ.chapter, letter.chapter);
    assert.equal(occ.order, letter.order);
    assert.equal(occ.visualRef?.token, `story:${letter.illustrationId}`);
  }
});

test('20A.3 Covers all 75 ANIMAL_DRAWING_BANK models without loss', () => {
  const sets = catalog.reconstructHistoricalSets();
  assert.equal(sets.animalDrawingModels.length, 75);
  for (const animal of ANIMAL_DRAWING_BANK) {
    const occ = catalog.getOccurrenceByHistoricalId(animal.id);
    assert.ok(occ, `Missing animal drawing template ${animal.id}`);
    assert.equal(occ.arabicText, normalizeAudioText(animal.arabicWord));
    assert.equal(occ.letterId, animal.letterId);
    assert.equal(occ.startsWithLetter, animal.startsWithLetter);
    assert.equal(occ.visualRef?.token, `animal:${animal.shape}`);
    assert.equal(occ.visualRef?.drawingShapeKey, animal.shape);
  }
});

test('20A.4 Covers all 120 SLATE_WORDS_BANK entries with beforeGap & afterGap', () => {
  const sets = catalog.reconstructHistoricalSets();
  assert.equal(sets.slateWords.length, 120);
  for (const slate of SLATE_WORDS_BANK) {
    const occ = catalog.getOccurrenceByHistoricalId(slate.id);
    assert.ok(occ, `Missing slate word ${slate.id}`);
    assert.equal(occ.arabicText, normalizeAudioText(slate.arabicWord));
    assert.equal(occ.letterId, slate.letterId);
    assert.equal(occ.beforeGap, slate.beforeGap);
    assert.equal(occ.afterGap, slate.afterGap);
    assert.equal(occ.visualRef?.token, `story:${slate.illustrationId}`);
  }
});

test('20A.5 Covers all 12 WORD_CHALLENGES with letters, category & difficulty', () => {
  const sets = catalog.reconstructHistoricalSets();
  assert.equal(sets.wordChallenges.length, 12);
  for (const challenge of WORD_CHALLENGES) {
    const occ = catalog.getOccurrenceByHistoricalId(challenge.id);
    assert.ok(occ, `Missing word challenge ${challenge.id}`);
    assert.equal(occ.arabicText, normalizeAudioText(challenge.arabicWord));
    assert.deepEqual(occ.challengeLetters, challenge.letters);
    assert.equal(occ.category, challenge.category);
    assert.equal(occ.difficulty, challenge.difficulty);
  }
});

test('20A.6 Covers all 8 TREASURE_STICKERS with costStars, category & title', () => {
  const sets = catalog.reconstructHistoricalSets();
  assert.equal(sets.treasureStickers.length, 8);
  for (const sticker of TREASURE_STICKERS) {
    const occ = catalog.getOccurrenceByHistoricalId(sticker.id);
    assert.ok(occ, `Missing treasure sticker ${sticker.id}`);
    assert.equal(occ.arabicText, normalizeAudioText(sticker.arabicTitle));
    assert.equal(occ.costStars, sticker.costStars);
    assert.equal(occ.category, sticker.category);
    assert.equal(occ.translationFr, sticker.title);
    assert.equal(occ.descriptionFr, sticker.description);
  }
});

test('20A.7 Preserves all 243 unique historical IDs and reverse lookup to lexical entry', () => {
  const seen = new Set<string>();
  for (const occ of catalog.getAllOccurrences()) {
    assert.ok(!seen.has(occ.id), `Duplicate historical ID: ${occ.id}`);
    seen.add(occ.id);
    const entry = catalog.getByHistoricalId(occ.id);
    assert.ok(entry, `Reverse lookup failed for historical ID ${occ.id}`);
    assert.equal(entry.id, occ.lexicalId);
    assert.ok(entry.historicalIds.includes(occ.id));
  }
  assert.equal(seen.size, 243);
});

test('20A.8 Computes letter-word associations for all 28 Arabic letters (408 total pairs)', () => {
  assert.equal(catalog.stats.totalLetterAssociations, 408);
  assert.equal(catalog.getAllLetterAssociations().length, 408);
  for (const letter of ARABIC_LETTERS) {
    const assocs = catalog.getAssociationsForLetter(letter.id);
    assert.ok(assocs.length >= 5, `Letter ${letter.id} should have >= 5 associated words`);
  }
});

// ============================================================================
// 20B — Identités lexicales, variantes vocalisées et champs optionnels
// ============================================================================

test('20B.9 Lexical IDs are stable, unique, deterministic, and manifest-independent', () => {
  const catalogWithoutManifest = createLexicalCatalog(null);
  assert.equal(catalogWithoutManifest.size, catalog.size);
  const idSet = new Set<string>();
  for (const entry of catalog.getAll()) {
    assert.match(entry.id, /^lex_[a-z0-9]+_[0-9a-f]{8}$/);
    assert.ok(!idSet.has(entry.id), `Duplicate lexical ID ${entry.id}`);
    idSet.add(entry.id);
    assert.equal(entry.id, buildLexicalId(entry.arabicText));
    const withoutManifestEntry = catalogWithoutManifest.getById(entry.id);
    assert.ok(withoutManifestEntry);
    assert.equal(withoutManifestEntry.arabicText, entry.arabicText);
  }
});

test('20B.10 Direct lookup by lexical ID and safe null on unknown/empty input', () => {
  const asadId = buildLexicalId('أَسَد');
  const asad = catalog.getById(asadId);
  assert.ok(asad);
  assert.equal(asad.arabicText, 'أَسَد');
  assert.equal(catalog.getById(''), null);
  assert.equal(catalog.getById('lex_unknown_00000000'), null);
});

test('20B.11 Exact lookup by vocalized Arabic text distinguishes خُرُوف from خَرُوف', () => {
  const damma = catalog.getByVocalizedText('خُرُوف');
  const fatha = catalog.getByVocalizedText('خَرُوف');
  assert.ok(damma, 'Expected entry for خُرُوف');
  assert.ok(fatha, 'Expected entry for خَرُوف');
  assert.notEqual(damma.id, fatha.id);
  assert.equal(damma.arabicText, 'خُرُوف');
  assert.equal(fatha.arabicText, 'خَرُوف');
  assert.equal(catalog.getByVocalizedText('خروف'), null);
});

test('20B.12 Normalized lookup returns all matching vocalized entries without merging', () => {
  const sheepMatches = catalog.findByNormalizedText('خروف');
  assert.equal(sheepMatches.length, 2);
  const forms = new Set(sheepMatches.map((e) => e.arabicText));
  assert.ok(forms.has('خُرُوف'));
  assert.ok(forms.has('خَرُوف'));

  const lionMatches = catalog.findByNormalizedText('اسد');
  assert.equal(lionMatches.length, 1);
  assert.equal(lionMatches[0].arabicText, 'أَسَد');
});

test('20B.13 Strict non-destructive preservation of خُرُوف and خَرُوف with bidirectional findVariants', () => {
  const damma = catalog.getByVocalizedText('خُرُوف')!;
  const fatha = catalog.getByVocalizedText('خَرُوف')!;

  assert.deepEqual(damma.historicalIds, ['ARABIC_LETTERS.kha.exampleWord', 'sw_kha_1']);
  assert.deepEqual(fatha.historicalIds, ['an_kha_1', 'an_waw_3']);

  const fromDammaId = catalog.findVariants(damma.id);
  const fromFathaText = catalog.findVariants('خَرُوف');
  const fromUnvocalized = catalog.findVariants('خروف');
  assert.equal(fromDammaId.length, 2);
  assert.equal(fromFathaText.length, 2);
  assert.equal(fromUnvocalized.length, 2);
});

test('20B.14 Zero destructive merge & full preservation of multi-translation nuances (16 words)', () => {
  assert.equal(catalog.stats.entriesWithMultipleTranslations, 16);
  const dik = catalog.getByVocalizedText('دِيك')!;
  assert.deepEqual(dik.translationsFr, ['Oiseau / Coq', 'Coq', 'Oiseau']);
  const asad = catalog.getByVocalizedText('أَسَد')!;
  assert.deepEqual(asad.translationsFr, ['Lion', 'Lionceau Courageux']);
  const qamar = catalog.getByVocalizedText('قَمَر')!;
  assert.deepEqual(qamar.translationsFr, ['Lune', 'Croissant de Qamar']);

  for (const occ of catalog.getAllOccurrences()) {
    const entry = catalog.getById(occ.lexicalId)!;
    assert.equal(entry.arabicText, occ.arabicText);
  }
});

test('20B.15 Supports custom lexical entry without French translation cleanly', () => {
  const customCatalog = createLexicalCatalog(audioCatalog, {
    includeDefaultBanks: false,
    extraEntries: [
      {
        id: 'custom_no_fr',
        arabicText: 'مَدْرَسَة',
        visual: { type: 'story', id: 'house' },
      },
    ],
  });
  const entry = customCatalog.getByVocalizedText('مَدْرَسَة');
  assert.ok(entry);
  assert.equal(entry.translationFr, undefined);
  assert.deepEqual(entry.translationsFr, []);
  const validation = customCatalog.validate({
    requireAudioWhenManifestLoaded: false,
    requireHistoricalReconstruction: false,
  });
  assert.equal(validation.valid, true);
  assert.ok(
    validation.historicalAnomalies.some((a) => a.code === 'ENTRY_WITHOUT_TRANSLATION')
  );
});

test('20B.16 Supports custom lexical entry without illustration cleanly', () => {
  const customCatalog = createLexicalCatalog(audioCatalog, {
    includeDefaultBanks: false,
    extraEntries: [
      {
        id: 'custom_no_visual',
        arabicText: 'نُور',
        translationFr: 'Lumière',
      },
    ],
  });
  const entry = customCatalog.getByVocalizedText('نُور');
  assert.ok(entry);
  const bundle = customCatalog.getResourcesForEntry(entry.id);
  assert.ok(bundle);
  assert.equal(bundle.hasVisual, false);
  assert.equal(bundle.missingVisual, true);
  assert.deepEqual(bundle.visuals, []);
  const validation = customCatalog.validate({
    requireAudioWhenManifestLoaded: false,
    requireHistoricalReconstruction: false,
  });
  assert.equal(validation.valid, true);
  assert.ok(validation.historicalAnomalies.some((a) => a.code === 'ENTRY_WITHOUT_VISUAL'));
});

// ============================================================================
// 20C — Ressources audio et visuelles associées
// ============================================================================

test('20C.17 Resolves AudioCatalog resources for 122/122 static lexical entries', () => {
  assert.equal(catalog.stats.entriesWithAudio, 122);
  assert.equal(catalog.stats.entriesMissingAudio, 0);
  for (const entry of catalog.getAll()) {
    const bundle = catalog.getResourcesForEntry(entry.id);
    assert.ok(bundle);
    assert.equal(bundle.hasAudio, true, `Missing audio for ${entry.arabicText}`);
    assert.equal(bundle.missingAudio, false);
    assert.equal(bundle.audioResources.length, 1);
    assert.equal(bundle.audioResources[0].id, entry.audioResourceIds[0]);
    assert.equal(bundle.audioResources[0].text, entry.arabicText);
  }
});

test('20C.18 Preserves distinct recordings (Kore and Piper) for خُرُوف and خَرُوف', () => {
  const dammaBundle = catalog.getResourcesForEntry('خُرُوف')!;
  const fathaBundle = catalog.getResourcesForEntry('خَرُوف')!;

  assert.equal(dammaBundle.audioResources[0].voiceId, 'Kore');
  assert.equal(fathaBundle.audioResources[0].voiceId, 'ar_JO-clartts-medium');
  assert.notEqual(dammaBundle.audioResources[0].path, fathaBundle.audioResources[0].path);

  // Both variants exposed cleanly via audioVariants without merging
  assert.equal(dammaBundle.audioVariants.length, 2);
  assert.equal(fathaBundle.audioVariants.length, 2);
  const voices = new Set(dammaBundle.audioVariants.map((r) => r.voiceId));
  assert.ok(voices.has('Kore'));
  assert.ok(voices.has('ar_JO-clartts-medium'));
});

test('20C.19 Preserves all distinct visual representations per word without merging', () => {
  assert.equal(catalog.stats.entriesWithMultipleVisuals, 45);

  const asadTokens = catalog.getVisualsForEntry('أَسَد').map((v) => v.token);
  assert.deepEqual(asadTokens, ['story:lion', 'animal:lion']);

  const filTokens = catalog.getVisualsForEntry('فِيل').map((v) => v.token);
  assert.deepEqual(filTokens, ['animal:elephant', 'story:camel']);

  const asalTokens = catalog.getVisualsForEntry('عَسَل').map((v) => v.token);
  assert.deepEqual(asalTokens, ['story:star', 'pictogram:honey']);

  const babTokens = catalog.getVisualsForEntry('بَاب').map((v) => v.token);
  assert.deepEqual(babTokens, ['story:house', 'pictogram:door']);

  // خُرُوف and خَرُوف keep their own distinct historical visuals uncontaminated
  assert.deepEqual(
    catalog.getVisualsForEntry('خُرُوف').map((v) => v.token),
    ['story:mountain']
  );
  assert.deepEqual(
    catalog.getVisualsForEntry('خَرُوف').map((v) => v.token),
    ['animal:sheep']
  );
});

test('20C.20 Preserves all 75 drawing models & all 44 AnimalShapeKey dotted outlines', () => {
  const models = catalog.reconstructHistoricalSets().animalDrawingModels;
  assert.equal(models.length, 75);
  const shapeSet = new Set<string>();
  for (const model of models) {
    assert.ok(model.visualRef?.drawingShapeKey);
    assert.equal(model.visualRef.hasDottedOutline, true);
    shapeSet.add(model.visualRef.drawingShapeKey);
  }
  assert.equal(shapeSet.size, Object.keys(ANIMAL_SHAPES).length);
  assert.equal(shapeSet.size, 44);

  // Every visual in the catalog is valid and has a dotted outline
  for (const entry of catalog.getAll()) {
    for (const v of catalog.getVisualsForEntry(entry.id)) {
      assert.equal(isValidStaticVisual(v.visual), true);
      assert.equal(v.hasDottedOutline, true);
    }
  }
});

test('20C.21 Handles missing audio resource explicitly without fallback synthesis or crash', () => {
  const customCatalog = createLexicalCatalog(audioCatalog, {
    includeDefaultBanks: false,
    extraEntries: [
      {
        id: 'custom_no_audio',
        arabicText: 'شَجَرَة_اختبار',
        translationFr: 'Test sans audio',
        visual: { type: 'story', id: 'tree' },
      },
    ],
  });
  const entry = customCatalog.getByHistoricalId('custom_no_audio')!;
  assert.deepEqual(entry.audioResourceIds, []);
  const bundle = customCatalog.getResourcesForEntry(entry.id)!;
  assert.equal(bundle.hasAudio, false);
  assert.equal(bundle.missingAudio, true);
  assert.deepEqual(bundle.audioResources, []);
});

test('20C.22 Validator succeeds with 0 blocking issues and reports historical anomalies separately', () => {
  const validation = catalog.validate({
    requireAudioWhenManifestLoaded: true,
    requireHistoricalReconstruction: true,
  });
  assert.equal(validation.valid, true);
  assert.equal(validation.blockingIssues.length, 0);
  assert.equal(validation.checkedEntries, 122);
  assert.equal(validation.checkedOccurrences, 243);

  const codes = new Set(validation.historicalAnomalies.map((a) => a.code));
  assert.ok(codes.has('VOCALIZATION_VARIANT_PAIR'));
  assert.ok(codes.has('TRANSLATION_VARIATION_ACROSS_BANKS'));
  assert.ok(codes.has('VISUAL_VARIATION_ACROSS_BANKS'));
  assert.ok(codes.has('LEGACY_WORDBANK_VARIANT_COLLAPSE'));
});

test('20C.23 Zero physical file creation/duplication (manifest & static assets untouched)', () => {
  assert.equal(audioCatalog.stats.manifestEntriesCount, 284);
  assert.equal(audioCatalog.size, 305);
  const summary = getStaticResourceSummary(manifest);
  assert.equal(summary.staticSvgs, 89);
  assert.equal(summary.staticAudioFiles, 284);
});

// ============================================================================
// 20D — Associations pédagogiques & indépendance du niveau scolaire
// ============================================================================

test('20D.24 Letter association queries support position, startsWithLetter, sourceBank & activity filters', () => {
  const baInitial = catalog.getAssociationsForLetter('ba', { position: 'initial' });
  assert.ok(baInitial.length > 0);
  assert.ok(baInitial.every((a) => a.positions.includes('initial') && a.startsWithLetter));

  const baFinal = catalog.getAssociationsForLetter('ba', { position: 'final' });
  assert.ok(baFinal.length > 0);
  assert.ok(baFinal.every((a) => a.positions.includes('final')));

  const baAnimals = catalog.getAssociationsForLetter('ba', { activityId: 'draw-animals' });
  assert.ok(baAnimals.length > 0);

  const khaExample = catalog.getAssociationsForLetter('kha', {
    sourceBank: 'alphabet-example',
  });
  assert.equal(khaExample.length, 1);
  assert.equal(khaExample[0].arabicText, 'خُرُوف');
});

test('20D.25 Activity queries return exact occurrences and distinct entries for all 5 source activities', () => {
  assert.equal(catalog.getOccurrencesForActivity('alphabet').length, 28);
  assert.equal(catalog.getEntriesForActivity('alphabet').length, 28);

  assert.equal(catalog.getOccurrencesForActivity('draw-animals').length, 75);
  assert.equal(catalog.getEntriesForActivity('draw-animals').length, 54);

  assert.equal(catalog.getOccurrencesForActivity('draw-missing-letter').length, 120);
  assert.equal(catalog.getEntriesForActivity('draw-missing-letter').length, 86);

  assert.equal(catalog.getOccurrencesForActivity('word-builder').length, 12);
  assert.equal(catalog.getEntriesForActivity('word-builder').length, 12);

  assert.equal(catalog.getOccurrencesForActivity('treasure-chest').length, 8);
  assert.equal(catalog.getEntriesForActivity('treasure-chest').length, 8);
});

test('20D.26 Multiple pedagogical associations preserved for shared words (أَسَد & قَمَر)', () => {
  const asadOccs = catalog.getOccurrencesForEntry('أَسَد');
  assert.equal(asadOccs.length, 7);
  const asadBanks = new Set(asadOccs.map((o) => o.sourceBank));
  assert.equal(asadBanks.size, 5);

  const qamarOccs = catalog.getOccurrencesForEntry('قَمَر');
  assert.equal(qamarOccs.length, 6);
  const qamarBanks = new Set(qamarOccs.map((o) => o.sourceBank));
  assert.equal(qamarBanks.size, 4);
});

test('20D.27 Reconstructs historical sets identically (total = 28+75+120+12+8 = 243)', () => {
  const sets = catalog.reconstructHistoricalSets();
  const total =
    sets.alphabetExamples.length +
    sets.animalDrawingModels.length +
    sets.slateWords.length +
    sets.wordChallenges.length +
    sets.treasureStickers.length;
  assert.equal(total, 243);
  const wMalik = sets.wordChallenges.find((c) => c.id === 'w_malik');
  assert.deepEqual(wMalik?.challengeLetters, ['م', 'ل', 'ك']);
});

test('20D.28 Preserves initial, medial, final, and multi-occurrence letter positions in words', () => {
  const baMulti = catalog.getAssociationsForLetter('ba', { multipleOccurrencesOnly: true });
  const bab = baMulti.find((a) => a.arabicText === 'بَاب');
  assert.ok(bab, 'Expected بَاب in multi-occurrence associations for ba');
  assert.deepEqual(bab.occurrenceIndices, [0, 2]);
  assert.deepEqual(bab.positions, ['initial', 'final']);

  const dalMulti = catalog.getAssociationsForLetter('dal', { multipleOccurrencesOnly: true });
  const hudhud = dalMulti.find((a) => a.arabicText === 'هُدْهُد');
  assert.ok(hudhud, 'Expected هُدْهُد in multi-occurrence associations for dal');
  assert.deepEqual(hudhud.occurrenceIndices, [1, 3]);
  assert.deepEqual(hudhud.positions, ['medial', 'final']);

  const alifMulti = catalog.getAssociationsForLetter('alif', { multipleOccurrencesOnly: true });
  const ananas = alifMulti.find((a) => a.arabicText === 'أَنَانَاس');
  assert.ok(ananas, 'Expected أَنَانَاس in multi-occurrence associations for alif');
  assert.deepEqual(ananas.occurrenceIndices, [0, 2, 4]);
  assert.deepEqual(ananas.positions, ['initial', 'medial']);

  const lamMulti = catalog.getAssociationsForLetter('lam', { multipleOccurrencesOnly: true });
  const laqlaq = lamMulti.find((a) => a.arabicText === 'لَقْلَق');
  assert.ok(laqlaq, 'Expected لَقْلَق in multi-occurrence associations for lam');
  assert.deepEqual(laqlaq.occurrenceIndices, [0, 2]);
});

test('20D.29 Lexical entries carry zero schoolLevelId coupling', () => {
  for (const entry of catalog.getAll()) {
    assert.equal('schoolLevelId' in entry, false);
    assert.equal('level' in entry, false);
  }
  for (const occ of catalog.getAllOccurrences()) {
    assert.equal('schoolLevelId' in occ, false);
  }
});

// ============================================================================
// 20E — Non-régression, isolation et performance Amazon Fire 7 Kids
// ============================================================================

test('20E.30 getUnifiedLexicalCatalog memoizes per manifest reference and null', () => {
  const a1 = getUnifiedLexicalCatalog(manifest);
  const a2 = getUnifiedLexicalCatalog(manifest);
  assert.equal(a1, a2);
  assert.equal(a1.size, 122);

  const n1 = getUnifiedLexicalCatalog(null);
  const n2 = getUnifiedLexicalCatalog(null);
  assert.equal(n1, n2);
  assert.notEqual(n1, a1);
  assert.equal(n1.size, 122);
});

test('20E.31 Existing staticResourceService & audioCatalog public APIs remain non-regressed', () => {
  const legacyWords = getAllStaticWords(manifest);
  assert.equal(legacyWords.length, 121);
  const visual = findStaticVisualForWord('عَسَل');
  assert.equal(visual?.token, 'pictogram:honey');
  const audioMatch = findStaticAudioForWord('خُرُوف', manifest);
  assert.equal(audioMatch?.entry.voice, 'Kore');
  const unifiedAudio = getUnifiedStaticAudioCatalog(manifest);
  assert.equal(unifiedAudio.size, 305);
});

test('20E.32 Zero network requests executed during catalog build, queries, and validation', () => {
  assert.equal(fetchCallCount, 0);
});

test('20E.33 Zero IndexedDB / localStorage / dynamic cache touch (runs in pure Node without DOM)', () => {
  assert.equal(typeof (globalThis as { indexedDB?: unknown }).indexedDB, 'undefined');
  assert.equal(typeof (globalThis as { localStorage?: unknown }).localStorage, 'undefined');
});

test('20E.34 Zero new npm dependencies added in package.json', () => {
  const pkg = JSON.parse(fs.readFileSync(PACKAGE_JSON_PATH, 'utf8')) as {
    dependencies: Record<string, string>;
    devDependencies: Record<string, string>;
  };
  assert.equal(Object.keys(pkg.dependencies).length, 13);
  assert.equal(Object.keys(pkg.devDependencies).length, 12);
});

test('20E.35 Lexical catalog module does not import Firebase, AI SDK, ProgressContext, or activity views', () => {
  const src = fs.readFileSync(path.resolve(ROOT_DIR, 'src/utils/lexicalCatalog.ts'), 'utf8');
  const importLines = src
    .split('\n')
    .filter((line) => /^\s*import\b|\bfrom\s+['"]/.test(line))
    .join('\n');
  assert.equal(
    /firebase|@google\/genai|ProgressContext|indexedDB|alif_dynamic_cache|components\//i.test(
      importLines
    ),
    false
  );
  assert.equal(/\bindexedDB\b|\blocalStorage\b|\bfetch\s*\(/i.test(src.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')), false);
});

test('20E.36 Initialization speed & memory footprint stay lightweight for Amazon Fire 7 Kids', () => {
  assert.ok(
    initDurationMs < 250,
    `Catalog initialization took ${initDurationMs.toFixed(2)}ms (expected < 250ms)`
  );
  const approxJsonBytes = Buffer.byteLength(
    JSON.stringify({
      entries: catalog.getAll(),
      occurrences: catalog.getAllOccurrences(),
      letterAssociations: catalog.getAllLetterAssociations(),
    }),
    'utf8'
  );
  // Keep serialized data footprint well under 512 KB
  assert.ok(
    approxJsonBytes < 512 * 1024,
    `Lexical catalog footprint too large: ${approxJsonBytes} bytes`
  );
  console.log(
    `        [Perf] init=${initDurationMs.toFixed(2)}ms · approxSerializedFootprint=${(
      approxJsonBytes / 1024
    ).toFixed(1)} KB`
  );
});

// Restore fetch
globalThis.fetch = originalFetch;

console.log(`\nResult: ${passed}/${passed + failed} tests passed.`);
if (failed > 0) {
  process.exit(1);
}

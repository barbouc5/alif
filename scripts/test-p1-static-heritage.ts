/**
 * ALIF-CURRICULUM-11 — Automated qualification suite for Lot P1 static heritage.
 *
 * Verifies:
 * 1. Canonical letter ID alignment (ta_emph / dha_emph) in code and docs
 * 2. Historical integrity: 284 manifest entries + 21 numbers = 305 AudioCatalog, 122 LexicalCatalog, 120 Slate
 * 3. Lot P1 schema, ID uniqueness, deterministic buildLexicalId, zero collisions with historical catalogs
 * 4. Zero unnecessary media duplication (48 shared lexical refs + 7 shared slate refs + reused pictogram:water)
 * 5. Complete 28/28 letter medial/final coverage when combining historical slate + Lot P1 slate
 * 6. Real SVG validity on disk (40/40 bespoke SVGs in public/visuals/shared/ + zero unsafe markup)
 * 7. Real Kore MP3 validity on disk (every produced MP3 in p1-manifest.json passes header, size & ffprobe checks;
 *    zero fake/stub MP3s for any pending entries)
 * 8. Additive integration into single logical LexicalCatalog (122 + 41 = 163) without mutating 1P defaults.
 *
 * Run with: npx tsx scripts/test-p1-static-heritage.ts
 */

import fs from 'node:fs';
import path from 'node:path';
import { type AudioManifest } from '../src/utils/audioInventory';
import { createAudioCatalog } from '../src/utils/audioCatalog';
import { createLexicalCatalog } from '../src/utils/lexicalCatalog';
import { ARABIC_LETTERS } from '../src/data/arabicCurriculum';
import {
  P1_LEXICAL_PACK,
  P1_SLATE_PACK,
  P1_VISUAL_PACK,
  type P1AudioManifestLike,
  createLexicalCatalogWithP1,
  isValidSafeSvgMarkup,
  validateP1StaticHeritage,
} from '../src/curriculum/p1StaticHeritage';
import { isValidMp3File, probeAudioMetrics } from './audioTtsShared';

const ROOT_DIR = process.cwd();
const PUBLIC_DIR = path.resolve(ROOT_DIR, 'public');
const AUDIO_DIR = path.resolve(PUBLIC_DIR, 'audio');
const VISUALS_DIR = path.resolve(PUBLIC_DIR, 'visuals');
const MANIFEST_PATH = path.resolve(AUDIO_DIR, 'manifest.json');
const P1_MANIFEST_PATH = path.resolve(AUDIO_DIR, 'p1-manifest.json');
const SCHEMA_DOC_PATH = path.resolve(ROOT_DIR, 'docs/CURRICULUM_JSON_SCHEMA.md');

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

function collectRelativeFiles(dir: string, ext: string, acc: Set<string> = new Set()): Set<string> {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectRelativeFiles(abs, ext, acc);
    } else if (entry.isFile() && entry.name.endsWith(ext)) {
      acc.add(path.relative(PUBLIC_DIR, abs).split(path.sep).join('/'));
    }
  }
  return acc;
}

function main(): void {
  console.log('=== ALIF-CURRICULUM-11 — Qualification du patrimoine statique 2P (Lot P1) ===\n');

  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8')) as AudioManifest;
  const p1Manifest = fs.existsSync(P1_MANIFEST_PATH)
    ? (JSON.parse(fs.readFileSync(P1_MANIFEST_PATH, 'utf8')) as P1AudioManifestLike)
    : null;

  const audioCatalog = createAudioCatalog(manifest);
  const lexicalCatalog = createLexicalCatalog(audioCatalog);
  const diskMp3Paths = collectRelativeFiles(AUDIO_DIR, '.mp3');
  const diskSvgPaths = collectRelativeFiles(VISUALS_DIR, '.svg');

  runTest('1. Cohérence documentaire des identifiants canoniques ta_emph / dha_emph', () => {
    const letterIds = new Set(ARABIC_LETTERS.map((l) => l.id));
    assert(letterIds.has('ta_emph'), 'ARABIC_LETTERS must contain ta_emph');
    assert(letterIds.has('dha_emph'), 'ARABIC_LETTERS must contain dha_emph');
    assert(!letterIds.has('ta_emphatic'), 'ta_emphatic must not exist in ARABIC_LETTERS');
    assert(!letterIds.has('dha_emphatic'), 'dha_emphatic must not exist in ARABIC_LETTERS');

    const schemaDoc = fs.readFileSync(SCHEMA_DOC_PATH, 'utf8');
    assert(!schemaDoc.includes('ta_emphatic'), 'CURRICULUM_JSON_SCHEMA.md must not contain ta_emphatic');
    assert(!schemaDoc.includes('dha_emphatic'), 'CURRICULUM_JSON_SCHEMA.md must not contain dha_emphatic');
    assert(schemaDoc.includes('`ta_emph`') && schemaDoc.includes('`dha_emph`'), 'CURRICULUM_JSON_SCHEMA.md must list ta_emph and dha_emph');
  });

  runTest('2. Intégrité historique préservée (284 manifest + 21 nombres = 305 audio, 122 lexique, >= 326 MP3)', () => {
    assert(audioCatalog.stats.manifestEntriesCount === 284, '284 historical manifest entries');
    assert(audioCatalog.stats.numbersEntriesCount === 21, '21 numeric audios indexed without duplication');
    assert(audioCatalog.size === 305, '305 active historical AudioCatalog entries');
    assert(lexicalCatalog.size === 122, '122 historical LexicalCatalog entries');
    assert(diskMp3Paths.size >= 326, `At least 326 historical MP3 files intact on disk (found ${diskMp3Paths.size})`);
  });

  runTest('3. Validation complète du patrimoine statique Lot P1 (identifiants, collisions, mutualisation, ardoise)', () => {
    const validation = validateP1StaticHeritage({
      audioCatalog,
      lexicalCatalog,
      p1AudioManifest: p1Manifest,
      existingDiskAudioPaths: diskMp3Paths,
      existingDiskSvgPaths: diskSvgPaths,
      requireAllP1AudioProduced: false,
    });
    assert(
      validation.valid,
      `Expected valid P1 heritage, got issues:\n${validation.issues.map((i) => `  - [${i.code}] ${i.subjectId}: ${i.message}`).join('\n')}`
    );
    assert(validation.summary.newLexicalEntries === 41, 'Expected 41 new P1 lexical entries');
    assert(validation.summary.reusedSharedLexicalEntries === 48, 'Expected 48 reused shared lexical IDs');
    assert(validation.summary.newSlateItems === 14, 'Expected 14 new contextual slate items');
    assert(validation.summary.slateReusedSharedCount === 7, 'Expected 7 slate items reusing historical shared media');
    assert(validation.summary.slateNewMediaCount === 7, 'Expected 7 slate items referencing P1 shared lexical entries');
    assert(validation.summary.newSvgVisuals === 40, 'Expected 40 bespoke SVG visuals');
    assert(validation.summary.reusedExistingVisuals === 1, 'Expected 1 reused existing pictogram (water)');
    assert(validation.summary.combinedLexicalCatalogSize === 163, 'Combined common LexicalCatalog = 122 + 41 = 163');
    assert(
      validation.summary.combinedLettersWithMedialOrFinalSlate === 28,
      `Expected 28/28 letters covered in medial/final slate, got ${validation.summary.combinedLettersWithMedialOrFinalSlate}`
    );
  });

  runTest('4. Intégration additive au LexicalCatalog unique (163 entrées) sans altérer le socle 1P (122 entrées)', () => {
    const combined = createLexicalCatalogWithP1(audioCatalog);
    assert(combined.size === 163, `Expected 163 combined entries, got ${combined.size}`);
    assert(lexicalCatalog.size === 122, 'Default 1P LexicalCatalog remains strictly 122 entries');

    // Verify all 41 P1 entries resolve by exact ID and exact vocalized Arabic text
    for (const entry of P1_LEXICAL_PACK.entries) {
      const byId = combined.getById(entry.id);
      const byText = combined.getByVocalizedText(entry.arabicText);
      assert(byId !== null && byText !== null, `Missing P1 entry ${entry.id} in combined catalog`);
      assert(byId.id === byText.id, `ID/text mismatch for ${entry.id}`);
    }
  });

  runTest('5. Validité physique des 40 fichiers SVG sur disque (synchronisés, sûrs, légers)', () => {
    assert(P1_VISUAL_PACK.visuals.length === 40, 'Expected 40 SVG specs');
    let totalBytes = 0;
    for (const vis of P1_VISUAL_PACK.visuals) {
      const absSvg = path.resolve(PUBLIC_DIR, vis.svgPath);
      assert(fs.existsSync(absSvg), `Missing physical SVG: ${vis.svgPath}`);
      const content = fs.readFileSync(absSvg, 'utf8').trim();
      assert(content === vis.svgMarkup.trim(), `Disk SVG out of sync with visual-pack-p1.json: ${vis.id}`);
      assert(isValidSafeSvgMarkup(content), `Invalid or unsafe SVG markup: ${vis.id}`);
      totalBytes += Buffer.byteLength(content, 'utf8');
    }
    assert(totalBytes > 10_000 && totalBytes < 100_000, `Unexpected SVG bundle size: ${totalBytes} B`);
  });

  runTest('6. Validité physique réelle des MP3 Kore produits (en-tête MPEG/ID3 + ffprobe + zéro faux fichier)', () => {
    assert(p1Manifest !== null, 'public/audio/p1-manifest.json must exist');
    const manifestEntries = Object.values(p1Manifest.entries);
    assert(manifestEntries.length > 0, 'Expected produced real Kore MP3s in p1-manifest.json');

    let producedCount = 0;
    let pendingCount = 0;
    for (const entry of P1_LEXICAL_PACK.entries) {
      const absMp3 = path.resolve(PUBLIC_DIR, entry.audioPath);
      const declared = p1Manifest.entries[entry.audioKey];
      if (declared) {
        producedCount += 1;
        assert(declared.voice === 'Kore', `Expected Kore voice for ${entry.audioId}`);
        assert(declared.path === entry.audioPath, `Path mismatch for ${entry.audioId}`);
        const mp3Check = isValidMp3File(absMp3, 1200);
        assert(mp3Check.ok, `Invalid produced MP3 for ${entry.audioId}: ${mp3Check.reason}`);
        const metrics = probeAudioMetrics(absMp3);
        assert(
          metrics.durationSec !== null && metrics.durationSec >= 0.25 && metrics.durationSec <= 4.0,
          `Unexpected MP3 duration for ${entry.audioId}: ${metrics.durationSec}`
        );
        assert(
          metrics.meanVolumeDb !== null && metrics.meanVolumeDb >= -26 && metrics.meanVolumeDb <= -12,
          `Unexpected MP3 loudness for ${entry.audioId}: ${metrics.meanVolumeDb} dB`
        );
      } else {
        pendingCount += 1;
        assert(
          !fs.existsSync(absMp3),
          `Unindexed/fake MP3 detected on disk for pending entry ${entry.audioId}: ${entry.audioPath}`
        );
      }
    }

    const physicalP1Count = P1_LEXICAL_PACK.entries.filter(entry => diskMp3Paths.has(entry.audioPath)).length;
    assert(physicalP1Count === producedCount,
      `Expected ${producedCount} declared P1 MP3s on disk, got ${physicalP1Count}`);
    console.log(
      `         (MP3 Kore vérifiés par ffprobe : ${producedCount}/41 produits, ${pendingCount}/41 en attente de quota local)`
    );
  });

  runTest('7. Couverture thématique hors ligne Lot P1 (famille, couleurs, corps, école, quotidien/temps, ardoise)', () => {
    const byTheme = P1_LEXICAL_PACK.eligibility.byTheme;
    assert((byTheme.family?.length ?? 0) === 9, 'Family theme = 8 new + 1 reused (9)');
    assert((byTheme.colors?.length ?? 0) === 8, 'Colors theme = 8 new');
    assert((byTheme.body?.length ?? 0) === 10, 'Body theme = 8 new + 2 reused (10)');
    assert((byTheme.school?.length ?? 0) === 15, 'School theme = 7 new + 8 reused (15)');
    assert((byTheme.dailyLifeAndTime?.length ?? 0) === 17, 'Daily life & time = 8 new + 9 reused (17)');
    assert(P1_SLATE_PACK.items.length === 14, '14 contextual medial/final slate items');
  });

  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;
  console.log(`\nRésultat : ${passed}/${results.length} tests réussis, ${failed} échec(s).`);
  if (failed > 0) {
    process.exit(1);
  }
}

main();

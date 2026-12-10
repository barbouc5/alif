/**
 * Pre-build unified common lexical catalog verification CLI (ALIF-CURRICULUM-06).
 *
 * Strictly read-only, zero network calls, zero extra dependencies:
 * - Loads `public/audio/manifest.json` and builds `AudioCatalog` + `LexicalCatalog`
 * - Validates unique stable lexical IDs, distinct vocalized identities, lossless
 *   reconstruction of all 5 historical sets (28/75/120/12/8 = 243 occurrences),
 *   valid static visual references, and AudioCatalog cross-references
 * - Verifies preservation of distinct vocalized variants (`خُرُوف` vs `خَرُوف`)
 * - Reports pre-existing historical anomalies separately without failing the build.
 *
 * Usage:
 *   npm run verify:lexical-catalog
 */

import fs from 'node:fs';
import path from 'node:path';
import { type AudioManifest } from '../src/utils/audioInventory';
import { createAudioCatalog } from '../src/utils/audioCatalog';
import { createLexicalCatalog } from '../src/utils/lexicalCatalog';

const ROOT_DIR = process.cwd();
const MANIFEST_PATH = path.resolve(ROOT_DIR, 'public/audio/manifest.json');

function main(): void {
  if (!fs.existsSync(MANIFEST_PATH)) {
    console.error(`[AlifLexicalCatalog][verify] ÉCHEC : manifeste introuvable (${MANIFEST_PATH}).`);
    process.exit(1);
  }

  let manifest: AudioManifest;
  try {
    manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8')) as AudioManifest;
  } catch (err) {
    console.error(
      `[AlifLexicalCatalog][verify] ÉCHEC : manifeste JSON illisible : ${
        err instanceof Error ? err.message : String(err)
      }`
    );
    process.exit(1);
  }

  const audioCatalog = createAudioCatalog(manifest);
  const lexicalCatalog = createLexicalCatalog(audioCatalog);
  const validation = lexicalCatalog.validate({
    requireAudioWhenManifestLoaded: true,
    requireHistoricalReconstruction: true,
  });

  if (validation.blockingIssues.length > 0) {
    for (const issue of validation.blockingIssues) {
      console.error(
        `[AlifLexicalCatalog][verify] subject="${issue.subjectId}" · ${issue.code} : ${issue.message}`
      );
    }
    console.error(
      `[AlifLexicalCatalog][verify] ÉCHEC : ${validation.blockingIssues.length} anomalie(s) bloquante(s).`
    );
    process.exit(1);
  }

  // Group non-blocking historical anomalies by code for a concise, transparent report
  const anomalyCounts: Record<string, number> = {};
  for (const anomaly of validation.historicalAnomalies) {
    anomalyCounts[anomaly.code] = (anomalyCounts[anomaly.code] ?? 0) + 1;
  }

  const s = lexicalCatalog.stats;
  console.log(
    `[AlifLexicalCatalog][verify] OK : ${s.distinctVocalizedEntries} entrées vocalisées distinctes ` +
      `(${s.distinctUnvocalizedForms} formes sans voyelles, ${s.totalOccurrences} occurrences historiques : ` +
      `${s.bySourceBank['alphabet-example']}/${s.bySourceBank['animal-drawing']}/${s.bySourceBank['word-slate']}/${s.bySourceBank['word-challenge']}/${s.bySourceBank['treasure-sticker']}, ` +
      `${s.totalLetterAssociations} associations lettre-mot, ` +
      `audio=${s.entriesWithAudio}/${s.distinctVocalizedEntries}, ` +
      `visuels=${s.entriesWithVisual}/${s.distinctVocalizedEntries}).`
  );

  if (validation.historicalAnomalies.length > 0) {
    const summary = Object.entries(anomalyCounts)
      .map(([code, count]) => `${code}=${count}`)
      .join(', ');
    console.log(
      `[AlifLexicalCatalog][verify] INFO anomalies historiques préexistantes (non bloquantes) : ${summary}.`
    );
  }
}

main();

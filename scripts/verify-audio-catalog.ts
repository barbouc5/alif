/**
 * Pre-build unified static audio catalog verification CLI (ALIF-CURRICULUM-04).
 *
 * Strictly read-only, zero network calls, zero extra dependencies:
 * - Loads `public/audio/manifest.json`
 * - Builds the unified catalog (`createAudioCatalog`: manifest + 21 embedded numbers)
 * - Validates unique IDs/keys/paths, safe relative paths, 21 numbers 0..20, and physical MP3 files on disk
 * - Verifies preservation of distinct linguistic variants (e.g. خُرُوف vs خَرُوف)
 * - Explicitly allows `voiceProvenance: "unknown"` (e.g. numbers MP3s) without error.
 *
 * Usage:
 *   npm run verify:audio-catalog
 */

import fs from 'node:fs';
import path from 'node:path';
import { type AudioManifest } from '../src/utils/audioInventory';
import { createAudioCatalog } from '../src/utils/audioCatalog';

const ROOT_DIR = process.cwd();
const PUBLIC_DIR = path.resolve(ROOT_DIR, 'public');
const AUDIO_DIR = path.resolve(PUBLIC_DIR, 'audio');
const MANIFEST_PATH = path.resolve(AUDIO_DIR, 'manifest.json');

function collectDiskMp3RelativePaths(dir: string, acc: Set<string> = new Set()): Set<string> {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectDiskMp3RelativePaths(abs, acc);
    } else if (entry.isFile() && entry.name.endsWith('.mp3')) {
      const rel = path.relative(PUBLIC_DIR, abs).split(path.sep).join('/');
      acc.add(rel);
    }
  }
  return acc;
}

function main(): void {
  if (!fs.existsSync(MANIFEST_PATH)) {
    console.error(`[AlifAudioCatalog][verify] ÉCHEC : manifeste introuvable (${MANIFEST_PATH}).`);
    process.exit(1);
  }

  let manifest: AudioManifest;
  try {
    manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8')) as AudioManifest;
  } catch (err) {
    console.error(
      `[AlifAudioCatalog][verify] ÉCHEC : manifeste JSON illisible : ${
        err instanceof Error ? err.message : String(err)
      }`
    );
    process.exit(1);
  }

  const diskMp3Paths = collectDiskMp3RelativePaths(AUDIO_DIR);
  const catalog = createAudioCatalog(manifest);
  const validation = catalog.validate({
    existingPaths: diskMp3Paths,
    requireNumbersCatalog: true,
  });

  let errorCount = validation.issues.length;
  for (const issue of validation.issues) {
    console.error(
      `[AlifAudioCatalog][verify] id="${issue.resourceId}" · ${issue.code} : ${issue.message}`
    );
  }

  // Verify every declared file is physically non-empty
  for (const resource of catalog.getAll()) {
    const absPath = path.resolve(PUBLIC_DIR, resource.path);
    if (fs.existsSync(absPath)) {
      const stat = fs.statSync(absPath);
      if (stat.size <= 0) {
        errorCount += 1;
        console.error(
          `[AlifAudioCatalog][verify] id="${resource.id}" · EMPTY_FILE : Fichier MP3 vide (${resource.path}).`
        );
      }
    }
  }

  // Verify distinct linguistic variants remain preserved (خُرُوف vs خَرُوف)
  const kharoufVariants = catalog.findVariants('خروف');
  const hasDamma = kharoufVariants.some((v) => v.text === 'خُرُوف');
  const hasFatha = kharoufVariants.some((v) => v.text === 'خَرُوف');
  if (!hasDamma || !hasFatha) {
    errorCount += 1;
    console.error(
      `[AlifAudioCatalog][verify] VARIANT_LOSS : Les variantes distinctes خُرُوف et خَرُوف doivent rester préservées.`
    );
  }

  if (errorCount > 0) {
    console.error(`[AlifAudioCatalog][verify] ÉCHEC : ${errorCount} anomalie(s) détectée(s).`);
    process.exit(1);
  }

  const activePathSet = new Set(catalog.getAll().map((r) => r.path));
  const historicalUnreferencedCount = Array.from(diskMp3Paths).filter(
    (p) => !activePathSet.has(p)
  ).length;

  console.log(
    `[AlifAudioCatalog][verify] OK : ${catalog.size} ressources actives validées ` +
      `(${catalog.stats.manifestEntriesCount} manifeste + ${catalog.stats.numbersEntriesCount} nombres ; ` +
      `voix : Kore=${catalog.stats.byVoice['Kore'] ?? 0}, ` +
      `Sana=${catalog.stats.byVoice['ar-JO-SanaNeural'] ?? 0}, ` +
      `Yvette=${catalog.stats.byVoice['fr-FR-YvetteNeural'] ?? 0}, ` +
      `inconnue=${catalog.stats.unknownVoiceCount} ; ` +
      `disque=${diskMp3Paths.size} MP3 dont ${historicalUnreferencedCount} historiques conservés).`
  );
}

main();

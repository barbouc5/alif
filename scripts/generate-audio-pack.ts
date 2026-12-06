import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { EdgeTTS } from 'node-edge-tts';
import {
  AudioInventoryItem,
  AudioManifest,
  AudioManifestEntry,
  buildPedagogicalAudioInventory,
} from '../src/utils/audioInventory';

interface VoiceConfig {
  voice: string;
  lang: string;
  rate: string;
  pitch: string;
  volume: string;
  outputFormat: string;
}

interface GeneratorConfig {
  outputDir: string;
  manifestFile: string;
  voices: {
    ar: VoiceConfig;
    fr: VoiceConfig;
  };
  generation: {
    concurrency: number;
    retries: number;
    retryDelayMs: number;
    timeoutMs: number;
    minValidBytes: number;
  };
}

interface EdgeVoiceMeta {
  ShortName?: string;
  Gender?: string;
  Locale?: string;
}

const ROOT_DIR = process.cwd();
const CONFIG_PATH = path.resolve(ROOT_DIR, 'audio-generator/config.json');

const BING_VOICES_URL =
  'https://speech.platform.bing.com/consumer/speech/synthesize/readaloud/voices/list?trustedclienttoken=6A5AA1D4EAFF4E9FB37E23D68491D6F4';

function loadConfig(): GeneratorConfig {
  const raw = fs.readFileSync(CONFIG_PATH, 'utf8');
  return JSON.parse(raw) as GeneratorConfig;
}

function computeFingerprint(item: AudioInventoryItem, voiceCfg: VoiceConfig): string {
  const payload = JSON.stringify({
    text: item.text,
    lang: item.lang,
    type: item.type,
    voice: voiceCfg.voice,
    rate: voiceCfg.rate,
    pitch: voiceCfg.pitch,
    volume: voiceCfg.volume,
    outputFormat: voiceCfg.outputFormat,
  });
  return crypto.createHash('sha256').update(payload, 'utf8').digest('hex').slice(0, 16);
}

function isValidMp3File(filePath: string, minValidBytes: number): { ok: boolean; bytes: number; reason?: string } {
  if (!fs.existsSync(filePath)) {
    return { ok: false, bytes: 0, reason: 'missing' };
  }
  const stat = fs.statSync(filePath);
  if (!stat.isFile() || stat.size < minValidBytes) {
    return { ok: false, bytes: stat.size, reason: `too_small (${stat.size} B)` };
  }
  const fd = fs.openSync(filePath, 'r');
  try {
    const header = Buffer.alloc(10);
    fs.readSync(fd, header, 0, 10, 0);
    const hasId3 = header[0] === 0x49 && header[1] === 0x44 && header[2] === 0x33; // "ID3"
    const hasMpegSync = header[0] === 0xff && (header[1] & 0xe0) === 0xe0;
    if (!hasId3 && !hasMpegSync) {
      return {
        ok: false,
        bytes: stat.size,
        reason: `invalid_mp3_header (${header.subarray(0, 4).toString('hex')})`,
      };
    }
    return { ok: true, bytes: stat.size };
  } finally {
    fs.closeSync(fd);
  }
}

async function verifyRequiredVoices(requiredVoices: string[]): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(BING_VOICES_URL, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0',
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} lors de la vérification du catalogue des voix Edge-TTS.`);
    }
    const voices = (await res.json()) as EdgeVoiceMeta[];
    const available = new Set(voices.map((v) => v.ShortName).filter(Boolean));
    for (const v of requiredVoices) {
      if (!available.has(v)) {
        throw new Error(
          `Voix Edge-TTS requise introuvable dans le catalogue officiel : "${v}". Aucune voix de remplacement ne sera utilisée.`
        );
      }
    }
  } finally {
    clearTimeout(timer);
  }
}

async function synthesizeWithRetry(
  text: string,
  destPath: string,
  voiceCfg: VoiceConfig,
  genCfg: GeneratorConfig['generation']
): Promise<number> {
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  const tmpPath = `${destPath}.tmp`;

  let lastError: unknown = null;
  for (let attempt = 1; attempt <= genCfg.retries; attempt++) {
    try {
      if (fs.existsSync(tmpPath)) {
        fs.unlinkSync(tmpPath);
      }
      const tts = new EdgeTTS({
        voice: voiceCfg.voice,
        lang: voiceCfg.lang,
        outputFormat: voiceCfg.outputFormat,
        rate: voiceCfg.rate,
        pitch: voiceCfg.pitch,
        volume: voiceCfg.volume,
        timeout: genCfg.timeoutMs,
      });
      await tts.ttsPromise(text, tmpPath);

      const check = isValidMp3File(tmpPath, genCfg.minValidBytes);
      if (!check.ok) {
        throw new Error(`MP3 invalide généré (${check.reason})`);
      }

      fs.renameSync(tmpPath, destPath);
      return check.bytes;
    } catch (err) {
      lastError = err;
      if (fs.existsSync(tmpPath)) {
        try {
          fs.unlinkSync(tmpPath);
        } catch {
          // Ignore cleanup error
        }
      }
      if (attempt < genCfg.retries) {
        await new Promise((r) => setTimeout(r, genCfg.retryDelayMs * attempt));
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

function walkMp3Files(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkMp3Files(full));
    } else if (entry.isFile() && entry.name.endsWith('.mp3')) {
      results.push(full);
    }
  }
  return results;
}

function readExistingManifest(manifestPath: string): AudioManifest | null {
  if (!fs.existsSync(manifestPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as AudioManifest;
  } catch {
    return null;
  }
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const checkOnly = args.has('--check') || args.has('--verify');
  const forceAll = args.has('--force');
  const cleanOrphans = args.has('--clean-orphans');

  const config = loadConfig();
  const outputAbsDir = path.resolve(ROOT_DIR, config.outputDir);
  const publicRootAbs = path.resolve(ROOT_DIR, 'public');
  const manifestAbsPath = path.resolve(ROOT_DIR, config.manifestFile);

  const inventory = buildPedagogicalAudioInventory();
  const existingManifest = readExistingManifest(manifestAbsPath);

  console.log('=== Alif Audio Pack — Inventaire pédagogique ===');
  console.log(`Total d'entrées uniques : ${inventory.length}`);
  console.log(`Voix AR : ${config.voices.ar.voice} (débit ${config.voices.ar.rate})`);
  console.log(`Voix FR : ${config.voices.fr.voice} (débit ${config.voices.fr.rate})`);

  if (checkOnly) {
    let missingFiles = 0;
    let outdated = 0;
    let invalid = 0;
    let totalBytes = 0;
    const expectedFiles = new Set<string>();

    for (const item of inventory) {
      const voiceCfg = config.voices[item.lang];
      const expectedHash = computeFingerprint(item, voiceCfg);
      const entry = existingManifest?.entries?.[item.key];
      if (!entry) {
        missingFiles++;
        console.error(`[MANQUANT DANS MANIFEST] ${item.key} (${item.labelFr})`);
        continue;
      }
      const absFile = path.resolve(publicRootAbs, entry.file);
      expectedFiles.add(absFile);
      if (entry.hash !== expectedHash || entry.voice !== voiceCfg.voice) {
        outdated++;
        console.error(`[OBSOLÈTE] ${item.key} -> ${entry.file}`);
        continue;
      }
      const check = isValidMp3File(absFile, config.generation.minValidBytes);
      if (!check.ok) {
        invalid++;
        console.error(`[FICHIER INVALIDE] ${entry.file} : ${check.reason}`);
      } else {
        totalBytes += check.bytes;
      }
    }

    const diskMp3s = walkMp3Files(outputAbsDir);
    const orphans = diskMp3s.filter((f) => !expectedFiles.has(f));

    console.log('\n=== Bilan de vérification ===');
    console.log(`Total attendu     : ${inventory.length}`);
    console.log(`Manquants         : ${missingFiles}`);
    console.log(`Obsolètes         : ${outdated}`);
    console.log(`Fichiers invalides: ${invalid}`);
    console.log(`Fichiers orphelins: ${orphans.length}`);
    console.log(`Taille totale     : ${(totalBytes / 1024 / 1024).toFixed(2)} Mo (${totalBytes} octets)`);

    if (missingFiles > 0 || outdated > 0 || invalid > 0) {
      process.exitCode = 1;
    }
    return;
  }

  console.log('\nVérification des voix Edge-TTS officielles...');
  await verifyRequiredVoices([config.voices.ar.voice, config.voices.fr.voice]);
  console.log('Voix vérifiées avec succès.');

  const nextEntries: Record<string, AudioManifestEntry> = {};
  const toGenerate: Array<{
    item: AudioInventoryItem;
    voiceCfg: VoiceConfig;
    hash: string;
    relFile: string;
    absFile: string;
  }> = [];

  let skippedCount = 0;

  for (const item of inventory) {
    const voiceCfg = config.voices[item.lang];
    const hash = computeFingerprint(item, voiceCfg);
    const fileName = `${item.id}_${hash.slice(0, 8)}.mp3`;
    const relFile = path.posix.join('audio', item.subDir, fileName);
    const absFile = path.resolve(publicRootAbs, relFile);

    const prev = existingManifest?.entries?.[item.key];
    const check = isValidMp3File(absFile, config.generation.minValidBytes);

    if (
      !forceAll &&
      prev &&
      prev.hash === hash &&
      prev.voice === voiceCfg.voice &&
      prev.file === relFile &&
      check.ok
    ) {
      skippedCount++;
      nextEntries[item.key] = {
        ...prev,
        bytes: check.bytes,
      };
    } else {
      toGenerate.push({ item, voiceCfg, hash, relFile, absFile });
    }
  }

  console.log(`\nDéjà à jour (ignorés) : ${skippedCount}`);
  console.log(`À générer / mettre à jour : ${toGenerate.length}\n`);

  let generatedCount = 0;
  let failedCount = 0;
  let cursor = 0;

  const worker = async () => {
    while (cursor < toGenerate.length) {
      const idx = cursor++;
      const task = toGenerate[idx];
      try {
        const bytes = await synthesizeWithRetry(
          task.item.text,
          task.absFile,
          task.voiceCfg,
          config.generation
        );
        nextEntries[task.item.key] = {
          id: task.item.id,
          key: task.item.key,
          lang: task.item.lang,
          type: task.item.type,
          text: task.item.text,
          voice: task.voiceCfg.voice,
          file: task.relFile,
          hash: task.hash,
          bytes,
        };
        generatedCount++;
        console.log(
          `[${generatedCount + failedCount}/${toGenerate.length}] OK  ${task.relFile} (${bytes} B)`
        );
      } catch (err) {
        failedCount++;
        const msg = err instanceof Error ? err.message : String(err);
        console.error(
          `[${generatedCount + failedCount}/${toGenerate.length}] ERR ${task.item.key}: ${msg}`
        );
      }
    }
  };

  if (toGenerate.length > 0) {
    const workerCount = Math.min(config.generation.concurrency, toGenerate.length);
    await Promise.all(Array.from({ length: workerCount }, () => worker()));
  }

  // Clean or report orphaned MP3s
  const referencedAbsFiles = new Set(
    Object.values(nextEntries).map((e) => path.resolve(publicRootAbs, e.file))
  );
  const allDiskMp3s = walkMp3Files(outputAbsDir);
  const orphanFiles = allDiskMp3s.filter((f) => !referencedAbsFiles.has(f));

  if (cleanOrphans && orphanFiles.length > 0) {
    for (const orphan of orphanFiles) {
      fs.unlinkSync(orphan);
    }
    console.log(`Orphelins supprimés : ${orphanFiles.length}`);
  }

  const orderedEntries: Record<string, AudioManifestEntry> = {};
  for (const item of inventory) {
    if (nextEntries[item.key]) {
      orderedEntries[item.key] = nextEntries[item.key];
    }
  }

  const values = Object.values(orderedEntries);
  const totalBytes = values.reduce((sum, e) => sum + e.bytes, 0);

  const manifest: AudioManifest = {
    version: 1,
    generatedAt: new Date().toISOString(),
    voices: config.voices,
    stats: {
      total: values.length,
      arLetters: values.filter((e) => e.lang === 'ar' && e.type === 'letter').length,
      arVowels: values.filter((e) => e.lang === 'ar' && e.type === 'vowel').length,
      arWords: values.filter((e) => e.lang === 'ar' && e.type === 'word').length,
      frInstructions: values.filter((e) => e.lang === 'fr' && e.type === 'instruction').length,
      frEncouragements: values.filter((e) => e.lang === 'fr' && e.type === 'encouragement').length,
      totalBytes,
    },
    entries: orderedEntries,
  };

  fs.mkdirSync(path.dirname(manifestAbsPath), { recursive: true });
  fs.writeFileSync(manifestAbsPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

  console.log('\n=== Rapport final de génération ===');
  console.log(`Total attendu         : ${inventory.length}`);
  console.log(`Générés maintenant    : ${generatedCount}`);
  console.log(`Déjà valides (ignorés): ${skippedCount}`);
  console.log(`Échecs                : ${failedCount}`);
  console.log(`Présents dans manifest: ${values.length}`);
  console.log(`Orphelins sur disque  : ${cleanOrphans ? 0 : orphanFiles.length}`);
  console.log(`Taille totale du pack : ${(totalBytes / 1024 / 1024).toFixed(2)} Mo (${totalBytes} octets)`);

  if (failedCount > 0 || values.length !== inventory.length) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('Erreur fatale générateur audio :', err);
  process.exit(1);
});

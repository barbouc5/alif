import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { EdgeTTS } from 'node-edge-tts';
import {
  AudioInventoryItem,
  AudioManifest,
  AudioManifestEntry,
  buildPedagogicalAudioInventory,
  resolveManifestEntryPath,
} from '../src/utils/audioInventory';
import {
  ArabicPromptCategory,
  GEMINI_DEFAULT_MODELS,
  GEMINI_PROMPT_VERSION,
  hasFfmpegToolchain,
  isNonRetryableAuthError,
  isValidMp3File,
  optimizeAudioWithFfmpeg,
  synthesizeGeminiWav,
} from './audioTtsShared';

interface VoiceConfig {
  engine?: 'gemini-tts' | 'edge-tts';
  model?: string;
  fallbackModels?: string[];
  voice: string;
  lang: string;
  rate: string;
  pitch: string;
  volume: string;
  outputFormat: string;
  processing?: string;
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
    requestDelayMs?: number;
    retries: number;
    retryDelayMs: number;
    quotaRetryDelayMs?: number;
    timeoutMs: number;
    minValidBytes: number;
  };
}

interface EdgeVoiceMeta {
  ShortName?: string;
}

interface PendingTask {
  item: AudioInventoryItem;
  voiceCfg: VoiceConfig;
  engine: 'gemini-tts' | 'edge-tts';
  hash: string;
  relFile: string;
  absFile: string;
}

const ROOT_DIR = process.cwd();
const CONFIG_PATH = path.resolve(ROOT_DIR, 'audio-generator/config.json');

const BING_VOICES_URL =
  'https://speech.platform.bing.com/consumer/speech/synthesize/readaloud/voices/list?trustedclienttoken=6A5AA1D4EAFF4E9FB37E23D68491D6F4';

function loadConfig(): GeneratorConfig {
  const raw = fs.readFileSync(CONFIG_PATH, 'utf8');
  return JSON.parse(raw) as GeneratorConfig;
}

function getEngine(voiceCfg: VoiceConfig): 'gemini-tts' | 'edge-tts' {
  return voiceCfg.engine === 'gemini-tts' ? 'gemini-tts' : 'edge-tts';
}

function computeFingerprint(item: AudioInventoryItem, voiceCfg: VoiceConfig): string {
  const engine = getEngine(voiceCfg);
  if (engine === 'edge-tts') {
    // Preserve exact legacy fingerprint format so untouched fr-FR-YvetteNeural files remain valid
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

  const payload = JSON.stringify({
    text: item.text,
    lang: item.lang,
    type: item.type,
    engine,
    model: voiceCfg.model || GEMINI_DEFAULT_MODELS[0],
    voice: voiceCfg.voice,
    rate: voiceCfg.rate,
    pitch: voiceCfg.pitch,
    volume: voiceCfg.volume,
    outputFormat: voiceCfg.outputFormat,
    processing: voiceCfg.processing || '',
    promptVersion: GEMINI_PROMPT_VERSION,
  });
  return crypto.createHash('sha256').update(payload, 'utf8').digest('hex').slice(0, 16);
}

function isCompatibleAudioEntry(
  item: AudioInventoryItem,
  voiceCfg: VoiceConfig,
  entry: AudioManifestEntry
): boolean {
  if (
    entry.voice !== voiceCfg.voice ||
    entry.text !== item.text ||
    entry.lang !== item.lang ||
    entry.type !== item.type
  ) {
    return false;
  }

  const models = getEngine(voiceCfg) === 'gemini-tts'
    ? Array.from(new Set([
        voiceCfg.model || GEMINI_DEFAULT_MODELS[0],
        ...GEMINI_DEFAULT_MODELS,
        'gemini-3.1-flash-tts-preview',
        'gemini-2.5-pro-preview-tts',
        'gemini-2.5-flash-preview-tts',
      ]))
    : [voiceCfg.model];

  return models.some((model) => {
    const hash = computeFingerprint(item, {
      ...voiceCfg,
      model,
    });

    const relFile = path.posix.join(
      'audio',
      item.subDir,
      `${item.id}_${hash.slice(0, 8)}.mp3`
    );

    return entry.hash === hash && entry.file === relFile;
  });
}

async function verifyRequiredEdgeVoices(requiredVoices: string[]): Promise<void> {
  if (requiredVoices.length === 0) return;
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
      throw new Error(`HTTP ${res.status} lors de la vérification du catalogue Edge-TTS.`);
    }
    const voices = (await res.json()) as EdgeVoiceMeta[];
    const available = new Set(voices.map((v) => v.ShortName).filter(Boolean));
    for (const v of requiredVoices) {
      if (!available.has(v)) {
        throw new Error(
          `Voix Edge-TTS requise introuvable : "${v}". Aucune voix de remplacement ne sera utilisée.`
        );
      }
    }
  } finally {
    clearTimeout(timer);
  }
}

async function synthesizeEdgeWithRetry(
  text: string,
  destPath: string,
  voiceCfg: VoiceConfig,
  genCfg: GeneratorConfig['generation']
): Promise<number> {
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  const tmpPath = `${destPath}.tmp.${process.pid}`;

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
        throw new Error(`MP3 Edge-TTS invalide (${check.reason})`);
      }

      fs.renameSync(tmpPath, destPath);
      return check.bytes;
    } catch (err) {
      lastError = err;
      if (fs.existsSync(tmpPath)) {
        try { fs.unlinkSync(tmpPath); } catch { /* ignore */ }
      }
      if (attempt < genCfg.retries) {
        await new Promise((r) => setTimeout(r, genCfg.retryDelayMs * attempt));
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

async function synthesizeGeminiKoreItem(
  task: PendingTask,
  genCfg: GeneratorConfig['generation']
): Promise<{ bytes: number; modelUsed: string }> {
  const destDir = path.dirname(task.absFile);
  fs.mkdirSync(destDir, { recursive: true });

  const tmpWav = `${task.absFile}.raw.${process.pid}.wav`;
  const tmpMp3 = `${task.absFile}.tmp.${process.pid}.mp3`;
  const category: ArabicPromptCategory =
    task.item.type === 'letter' || task.item.type === 'vowel' || task.item.type === 'word'
      ? task.item.type
      : 'word';

  const configuredModels = [
    task.voiceCfg.model || GEMINI_DEFAULT_MODELS[0],
    ...(task.voiceCfg.fallbackModels || [GEMINI_DEFAULT_MODELS[1]]),
  ].filter((m, i, arr) => Boolean(m) && arr.indexOf(m) === i);

  try {
    const { modelUsed } = await synthesizeGeminiWav({
      text: task.item.text,
      category,
      destWavPath: tmpWav,
      models: configuredModels,
      voiceName: task.voiceCfg.voice,
      retries: genCfg.retries,
      retryDelayMs: genCfg.retryDelayMs,
      quotaRetryDelayMs: genCfg.quotaRetryDelayMs ?? 12000,
      timeoutMs: genCfg.timeoutMs,
    });

    optimizeAudioWithFfmpeg(tmpWav, tmpMp3);

    const check = isValidMp3File(tmpMp3, genCfg.minValidBytes);
    if (!check.ok) {
      throw new Error(`MP3 Gemini Kore post-traité invalide (${check.reason})`);
    }

    fs.renameSync(tmpMp3, task.absFile);
    return { bytes: check.bytes, modelUsed };
  } finally {
    if (fs.existsSync(tmpWav)) {
      try { fs.unlinkSync(tmpWav); } catch { /* ignore */ }
    }
    if (fs.existsSync(tmpMp3)) {
      try { fs.unlinkSync(tmpMp3); } catch { /* ignore */ }
    }
  }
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

function writeManifestAtomic(
  manifestAbsPath: string,
  inventory: AudioInventoryItem[],
  entriesByKey: Record<string, AudioManifestEntry>,
  config: GeneratorConfig
): { total: number; totalBytes: number } {
  const orderedEntries: Record<string, AudioManifestEntry> = {};
  for (const item of inventory) {
    if (entriesByKey[item.key]) {
      orderedEntries[item.key] = entriesByKey[item.key];
    }
  }

  const values = Object.values(orderedEntries);
  const totalBytes = values.reduce((sum, e) => sum + (e.bytes ?? 0), 0);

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
  const tmpManifest = `${manifestAbsPath}.tmp.${process.pid}`;
  fs.writeFileSync(tmpManifest, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  fs.renameSync(tmpManifest, manifestAbsPath);

  return { total: values.length, totalBytes };
}

function printCheckReport(
  inventory: AudioInventoryItem[],
  existingManifest: AudioManifest | null,
  config: GeneratorConfig,
  outputAbsDir: string,
  publicRootAbs: string
): boolean {
  let missingFiles = 0;
  let outdated = 0;
  let invalid = 0;
  let validArKore = 0;
  let validFr = 0;
  let totalBytes = 0;
  const expectedFiles = new Set<string>();

  for (const item of inventory) {
    const voiceCfg = config.voices[item.lang];
    const expectedHash = computeFingerprint(item, voiceCfg);
    const expectedRel = path.posix.join('audio', item.subDir, `${item.id}_${expectedHash.slice(0, 8)}.mp3`);
    const entry = existingManifest?.entries?.[item.key];
    if (!entry) {
      missingFiles++;
      console.error(`[MANQUANT] ${item.key} (${item.labelFr})`);
      continue;
    }

    const entryPath = resolveManifestEntryPath(entry);
    if (!entryPath) {
      invalid++;
      console.error(`[INVALIDE] ${item.key} : chemin audio manquant`);
      continue;
    }

    const absFile = path.resolve(publicRootAbs, entryPath);
    expectedFiles.add(absFile);

    if (!isCompatibleAudioEntry(item, voiceCfg, entry)) {
      outdated++;
      console.error(
        `[OBSOLÈTE] ${item.key} (actuel: ${entry.voice}, attendu: ${voiceCfg.voice})`
      );
      continue;
    }

    const check = isValidMp3File(absFile, config.generation.minValidBytes);
    if (!check.ok) {
      invalid++;
      console.error(`[INVALIDE] ${entryPath} : ${check.reason}`);
    } else {
      totalBytes += check.bytes;
      if (item.lang === 'ar') validArKore++;
      else validFr++;
    }
  }

  const diskMp3s = walkMp3Files(outputAbsDir);
  const orphans = diskMp3s.filter((f) => !expectedFiles.has(f));

  const arTotal = inventory.filter((i) => i.lang === 'ar').length;
  const frTotal = inventory.filter((i) => i.lang === 'fr').length;

  console.log('\n=== Bilan de vérification du pack audio ===');
  console.log(`Total attendu          : ${inventory.length} (${arTotal} AR + ${frTotal} FR)`);
  console.log(`AR conformes (Kore)    : ${validArKore}/${arTotal}`);
  console.log(`FR conformes (Yvette)  : ${validFr}/${frTotal}`);
  console.log(`Manquants              : ${missingFiles}`);
  console.log(`Obsolètes (à migrer)   : ${outdated}`);
  console.log(`Fichiers invalides     : ${invalid}`);
  console.log(`Fichiers orphelins     : ${orphans.length}`);
  console.log(`Taille des valides     : ${(totalBytes / 1024 / 1024).toFixed(2)} Mo (${totalBytes} octets)`);

  return missingFiles === 0 && outdated === 0 && invalid === 0;
}

async function main() {
  const rawArgs = process.argv.slice(2);
  const args = new Set(rawArgs);
  const checkOnly = args.has('--check') || args.has('--verify');
  const dryRun = args.has('--dry-run');
  const forceAll = args.has('--force');
  const cleanOrphans = args.has('--clean-orphans');
  const onlyArg = rawArgs.find((a) => a.startsWith('--only='));
  const onlyLang = onlyArg ? onlyArg.slice('--only='.length).trim() : null;

  if (onlyLang && onlyLang !== 'ar' && onlyLang !== 'fr') {
    throw new Error(`Option --only invalide ("${onlyLang}"). Valeurs autorisées : ar, fr.`);
  }

  const config = loadConfig();
  const outputAbsDir = path.resolve(ROOT_DIR, config.outputDir);
  const publicRootAbs = path.resolve(ROOT_DIR, 'public');
  const manifestAbsPath = path.resolve(ROOT_DIR, config.manifestFile);

  const inventory = buildPedagogicalAudioInventory();
  const existingManifest = readExistingManifest(manifestAbsPath);

  console.log('=== Alif Audio Pack — Générateur de production ===');
  console.log(`Total d'entrées uniques : ${inventory.length}`);
  console.log(
    `Voix AR : ${getEngine(config.voices.ar)} / ${config.voices.ar.voice} (${config.voices.ar.model || GEMINI_DEFAULT_MODELS[0]})`
  );
  console.log(
    `Voix FR : ${getEngine(config.voices.fr)} / ${config.voices.fr.voice} (débit ${config.voices.fr.rate})`
  );

  if (checkOnly) {
    const ok = printCheckReport(inventory, existingManifest, config, outputAbsDir, publicRootAbs);
    if (!ok) process.exitCode = 1;
    return;
  }

  const nextEntries: Record<string, AudioManifestEntry> = {};
  const toGenerate: PendingTask[] = [];
  let skippedFromManifest = 0;
  let resumedFromDisk = 0;

  for (const item of inventory) {
    const voiceCfg = config.voices[item.lang];
    const engine = getEngine(voiceCfg);
    const hash = computeFingerprint(item, voiceCfg);
    const fileName = `${item.id}_${hash.slice(0, 8)}.mp3`;
    const relFile = path.posix.join('audio', item.subDir, fileName);
    const absFile = path.resolve(publicRootAbs, relFile);

    const prev = existingManifest?.entries?.[item.key];
    const targetCheck = isValidMp3File(absFile, config.generation.minValidBytes);

    // Keep previous valid entry intact in case item is skipped by --only or fails during generation
    if (prev) {
      const prevRelPath = resolveManifestEntryPath(prev);
      if (prevRelPath) {
        const prevAbs = path.resolve(publicRootAbs, prevRelPath);
        const prevCheck = isValidMp3File(prevAbs, config.generation.minValidBytes);
        if (prevCheck.ok) {
          nextEntries[item.key] = { ...prev, bytes: prevCheck.bytes };
        }
      }
    }

    if (onlyLang && item.lang !== onlyLang) {
      continue;
    }

    if (!forceAll && prev && isCompatibleAudioEntry(item, voiceCfg, prev) && nextEntries[item.key]) {
      skippedFromManifest++;
      nextEntries[item.key] = { ...nextEntries[item.key] };
      continue;
    }

    // Resume support: exact target file with current fingerprint hash already exists & is valid on disk
    if (!forceAll && targetCheck.ok) {
      resumedFromDisk++;
      nextEntries[item.key] = {
        id: item.id,
        key: item.key,
        lang: item.lang,
        type: item.type,
        text: item.text,
        voice: voiceCfg.voice,
        file: relFile,
        hash,
        bytes: targetCheck.bytes,
      };
      continue;
    }

    toGenerate.push({ item, voiceCfg, engine, hash, relFile, absFile });
  }

  const arQueued = toGenerate.filter((t) => t.item.lang === 'ar');
  const frQueued = toGenerate.filter((t) => t.item.lang === 'fr');

  console.log(`\nDéjà conformes (ignorés)  : ${skippedFromManifest}`);
  if (resumedFromDisk > 0) {
    console.log(`Repris depuis le disque   : ${resumedFromDisk}`);
  }
  console.log(`À générer maintenant      : ${toGenerate.length} (${arQueued.length} AR + ${frQueued.length} FR)`);

  if (dryRun) {
    const arLetters = arQueued.filter((t) => t.item.type === 'letter').length;
    const arVowels = arQueued.filter((t) => t.item.type === 'vowel').length;
    const arWords = arQueued.filter((t) => t.item.type === 'word').length;
    const totalChars = arQueued.reduce((s, t) => s + t.item.text.length, 0);
    console.log('\n=== Estimation à blanc (--dry-run) ===');
    console.log(`AR à générer (Gemini Kore): ${arQueued.length} (${arLetters} lettres, ${arVowels} voyelles, ${arWords} mots)`);
    console.log(`FR à générer (Edge-TTS)   : ${frQueued.length} (conservés si 0)`);
    console.log(`Caractères arabes cumulés : ${totalChars}`);
    console.log(`Requêtes API Gemini       : ${arQueued.length} appels unitaires`);
    console.log(`Estimation consommation   : ~14 000 tokens texte + ~14 000–25 000 tokens audio (< 0,25 $ sur Flash Lite TTS)`);
    return;
  }

  if (toGenerate.some((t) => t.engine === 'gemini-tts')) {
    if (!process.env.GEMINI_API_KEY?.trim()) {
      console.error('\nErreur : GEMINI_API_KEY est absente. Définissez $env:GEMINI_API_KEY avant de lancer la génération.');
      process.exit(1);
    }
    if (!hasFfmpegToolchain()) {
      console.error('\nErreur : ffmpeg et ffprobe sont requis dans le PATH pour post-traiter et encoder Gemini Kore en MP3.');
      process.exit(1);
    }
  }

  if (toGenerate.some((t) => t.engine === 'edge-tts')) {
    const edgeVoicesNeeded = Array.from(
      new Set(toGenerate.filter((t) => t.engine === 'edge-tts').map((t) => t.voiceCfg.voice))
    );
    console.log('\nVérification du catalogue Edge-TTS...');
    await verifyRequiredEdgeVoices(edgeVoicesNeeded);
  }

  let interrupted = false;
  const onSigint = () => {
    interrupted = true;
    console.warn('\nInterruption détectée (Ctrl+C) : sauvegarde de l’avancement dans manifest.json...');
    writeManifestAtomic(manifestAbsPath, inventory, nextEntries, config);
    process.exit(130);
  };
  process.on('SIGINT', onSigint);

  const startedAt = Date.now();
  let generatedCount = 0;
  let failedCount = 0;
  let fatalAuthError: string | null = null;
  let cursor = 0;
  const requestDelayMs = config.generation.requestDelayMs ?? 0;

  const worker = async () => {
    while (!interrupted && !fatalAuthError) {
      const idx = cursor++;
      if (idx >= toGenerate.length) break;
      const task = toGenerate[idx];

      try {
        let bytes = 0;
        let modelTag = '';
        if (task.engine === 'gemini-tts') {
          const res = await synthesizeGeminiKoreItem(task, config.generation);
          bytes = res.bytes;
          modelTag = ` [${res.modelUsed}]`;
        } else {
          bytes = await synthesizeEdgeWithRetry(
            task.item.text,
            task.absFile,
            task.voiceCfg,
            config.generation
          );
        }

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
          `[${generatedCount + failedCount}/${toGenerate.length}] OK  ${task.relFile} (${bytes} B)${modelTag}`
        );

        // Incremental checkpoint flush every 10 newly generated files
        if (generatedCount % 10 === 0) {
          writeManifestAtomic(manifestAbsPath, inventory, nextEntries, config);
        }
      } catch (err) {
        failedCount++;
        const msg = err instanceof Error ? err.message : String(err);
        console.error(
          `[${generatedCount + failedCount}/${toGenerate.length}] ERR ${task.item.key}: ${msg}`
        );
        if (isNonRetryableAuthError(err)) {
          fatalAuthError = msg;
          break;
        }
      }

      if (requestDelayMs > 0 && cursor < toGenerate.length) {
        await new Promise((r) => setTimeout(r, requestDelayMs));
      }
    }
  };

  if (toGenerate.length > 0) {
    const workerCount = Math.min(config.generation.concurrency, toGenerate.length);
    await Promise.all(Array.from({ length: workerCount }, () => worker()));
  }

  process.removeListener('SIGINT', onSigint);

  // Flush final manifest (preserving valid fallback entries for any failed items)
  const { total, totalBytes } = writeManifestAtomic(
    manifestAbsPath,
    inventory,
    nextEntries,
    config
  );

  // Clean orphaned old MP3s only when pack is complete (failedCount === 0 and no --only filter)
  const referencedAbsFiles = new Set(
    Object.values(nextEntries)
      .map((e) => resolveManifestEntryPath(e))
      .filter((p): p is string => Boolean(p))
      .map((p) => path.resolve(publicRootAbs, p))
  );
  const allDiskMp3s = walkMp3Files(outputAbsDir);
  const orphanFiles = allDiskMp3s.filter((f) => !referencedAbsFiles.has(f));

  let removedOrphans = 0;
  if (cleanOrphans && failedCount === 0 && !onlyLang && orphanFiles.length > 0) {
    for (const orphan of orphanFiles) {
      fs.unlinkSync(orphan);
      removedOrphans++;
    }
  }

  const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
  const arKoreCount = Object.values(nextEntries).filter(
    (e) => e.lang === 'ar' && e.voice === config.voices.ar.voice
  ).length;
  const frCount = Object.values(nextEntries).filter(
    (e) => e.lang === 'fr' && e.voice === config.voices.fr.voice
  ).length;

  console.log('\n=== Rapport final de génération ===');
  console.log(`Durée d'exécution       : ${elapsedSec} s`);
  console.log(`Total attendu           : ${inventory.length}`);
  console.log(`AR Gemini Kore prêts    : ${arKoreCount}/${inventory.filter((i) => i.lang === 'ar').length}`);
  console.log(`FR Edge Yvette conservés: ${frCount}/${inventory.filter((i) => i.lang === 'fr').length}`);
  console.log(`Générés maintenant      : ${generatedCount}`);
  console.log(`Déjà valides (ignorés)  : ${skippedFromManifest}`);
  console.log(`Repris depuis disque    : ${resumedFromDisk}`);
  console.log(`Échecs                  : ${failedCount}`);
  console.log(`Présents dans manifest  : ${total}`);
  console.log(`Orphelins supprimés     : ${removedOrphans} (restants sur disque : ${orphanFiles.length - removedOrphans})`);
  console.log(`Taille totale du pack   : ${(totalBytes / 1024 / 1024).toFixed(2)} Mo (${totalBytes} octets)`);

  if (fatalAuthError) {
    console.error(`\nArrêt anticipé (erreur d'authentification Gemini) : ${fatalAuthError}`);
  } else if (failedCount > 0) {
    console.error(
      `\nCertains fichiers ont échoué. Relancez "npm run generate:audio" pour reprendre uniquement les ${failedCount} restants.`
    );
  }

  if (failedCount > 0 || total !== inventory.length) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('Erreur fatale générateur audio :', err);
  process.exit(1);
});

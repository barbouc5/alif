/**
 * ALIF-CURRICULUM-11 — Lot P1 Kore MP3 generator (resumable, atomic, zero overwrite of historical MP3s).
 *
 * Uses the exact same Gemini TTS (Kore) + FFmpeg processing pipeline (`scripts/audioTtsShared.ts`)
 * as the existing Alif audio pack, writing new shared MP3 files into `public/audio/ar/words/`
 * and recording validated metadata in `public/audio/p1-manifest.json` (leaving historical
 * `public/audio/manifest.json` strictly untouched so 1P SHA-256 parity remains 100% intact).
 *
 * Usage:
 *   GEMINI_API_KEY=... npx tsx scripts/generate-p1-audio-pack.ts
 *   npx tsx scripts/generate-p1-audio-pack.ts --check
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  GEMINI_VOICE_NAME,
  hasFfmpegToolchain,
  isNonRetryableAuthError,
  isQuotaOrRateLimitError,
  isValidMp3File,
  optimizeAudioWithFfmpeg,
  probeAudioMetrics,
  synthesizeGeminiWav,
} from './audioTtsShared';

interface P1LexicalEntry {
  id: string;
  slug: string;
  arabicText: string;
  translit: string;
  translationFr: string;
  audioId: string;
  audioKey: string;
  audioPath: string;
}

interface P1LexicalPack {
  schemaVersion: number;
  packId: string;
  languageId: string;
  lot: string;
  entries: P1LexicalEntry[];
}

export interface P1AudioManifestEntry {
  id: string;
  key: string;
  lexicalId: string;
  lang: 'ar';
  type: 'word';
  text: string;
  translationFr: string;
  voice: string;
  model: string;
  path: string;
  bytes: number;
  durationSec: number | null;
  leadingSilenceSec: number | null;
  meanVolumeDb: number | null;
  maxVolumeDb: number | null;
  generatedAt: string;
}

export interface P1AudioManifest {
  version: number;
  lot: 'P1';
  languageId: 'ar';
  voice: string;
  format: string;
  processing: string;
  generatedAt: string;
  entries: Record<string, P1AudioManifestEntry>;
}

const ROOT_DIR = process.cwd();
const PACK_PATH = path.resolve(ROOT_DIR, 'src/curriculum/resources/ar/lexical-pack-p1.json');
const HISTORICAL_MANIFEST_PATH = path.resolve(ROOT_DIR, 'public/audio/manifest.json');
const P1_MANIFEST_PATH = path.resolve(ROOT_DIR, 'public/audio/p1-manifest.json');
const PUBLIC_DIR = path.resolve(ROOT_DIR, 'public');
const TMP_WAV_DIR = path.resolve(ROOT_DIR, '.tmp-p1-wav');
const MIN_VALID_BYTES = 1200;
const REQUEST_DELAY_MS = Number.parseInt(process.env.P1_TTS_DELAY_MS || '400', 10);

function readHistoricalPaths(): Set<string> {
  const raw = JSON.parse(fs.readFileSync(HISTORICAL_MANIFEST_PATH, 'utf8')) as {
    entries: Record<string, { path: string }>;
  };
  return new Set(Object.values(raw.entries).map((e) => e.path));
}

function loadExistingP1Manifest(): P1AudioManifest {
  if (fs.existsSync(P1_MANIFEST_PATH)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(P1_MANIFEST_PATH, 'utf8')) as P1AudioManifest;
      if (parsed && parsed.entries && typeof parsed.entries === 'object') {
        return parsed;
      }
    } catch {
      // Rebuild cleanly if malformed
    }
  }
  return {
    version: 1,
    lot: 'P1',
    languageId: 'ar',
    voice: GEMINI_VOICE_NAME,
    format: 'mp3-24khz-128kbps-mono',
    processing: 'ffmpeg-rms-trim-52dB-pad-25-60ms-norm-19.5dB',
    generatedAt: new Date().toISOString(),
    entries: {},
  };
}

function writeP1ManifestAtomic(manifest: P1AudioManifest): void {
  manifest.generatedAt = new Date().toISOString();
  const tmp = `${P1_MANIFEST_PATH}.tmp.${process.pid}`;
  fs.writeFileSync(tmp, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  fs.renameSync(tmp, P1_MANIFEST_PATH);
}

async function main(): Promise<void> {
  const checkOnly = process.argv.includes('--check');
  const pack = JSON.parse(fs.readFileSync(PACK_PATH, 'utf8')) as P1LexicalPack;
  const historicalPaths = readHistoricalPaths();
  const p1Manifest = loadExistingP1Manifest();

  // Safety guard: never allow any P1 path to collide with a historical MP3 path
  for (const entry of pack.entries) {
    if (historicalPaths.has(entry.audioPath)) {
      throw new Error(
        `COLLISION INTERDITE : ${entry.audioPath} existe déjà dans le manifeste historique !`
      );
    }
  }

  let alreadyValid = 0;
  let missing = 0;
  for (const entry of pack.entries) {
    const absMp3 = path.resolve(PUBLIC_DIR, entry.audioPath);
    const v = isValidMp3File(absMp3, MIN_VALID_BYTES);
    if (v.ok && p1Manifest.entries[entry.audioKey]?.path === entry.audioPath) {
      alreadyValid += 1;
    } else {
      missing += 1;
    }
  }

  if (checkOnly) {
    console.log(
      `[P1-Audio][check] ${alreadyValid}/${pack.entries.length} MP3 Kore valides (${missing} manquant(s)).`
    );
    process.exit(missing === 0 ? 0 : 1);
  }

  if (!hasFfmpegToolchain()) {
    throw new Error('ffmpeg / ffprobe requis pour le traitement audio Kore.');
  }
  if (!process.env.GEMINI_API_KEY?.trim()) {
    throw new Error('GEMINI_API_KEY absente de l’environnement.');
  }

  const limitArg = process.argv.find((a) => a.startsWith('--limit='));
  const limit = limitArg ? Math.max(1, Number.parseInt(limitArg.slice('--limit='.length), 10) || pack.entries.length) : pack.entries.length;
  const concArg = process.argv.find((a) => a.startsWith('--concurrency='));
  const concurrency = concArg ? Math.min(4, Math.max(1, Number.parseInt(concArg.slice('--concurrency='.length), 10) || 1)) : 2;

  const pendingEntries = pack.entries
    .filter((entry) => {
      const absMp3 = path.resolve(PUBLIC_DIR, entry.audioPath);
      const existingCheck = isValidMp3File(absMp3, MIN_VALID_BYTES);
      return !(existingCheck.ok && p1Manifest.entries[entry.audioKey]?.path === entry.audioPath);
    })
    .slice(0, limit);

  console.log(
    `[P1-Audio] Démarrage génération Kore (${pack.entries.length} mots ; ${alreadyValid} déjà valides, ${pendingEntries.length} dans ce lot, concurrency=${concurrency})...`
  );

  let produced = 0;
  let failed = 0;
  let stopEarly = false;

  try {
    fs.mkdirSync(TMP_WAV_DIR, { recursive: true });

    for (let i = 0; i < pendingEntries.length && !stopEarly; i += concurrency) {
      const batch = pendingEntries.slice(i, i + concurrency);
      await Promise.all(
        batch.map(async (entry) => {
          if (stopEarly) return;
          const absMp3 = path.resolve(PUBLIC_DIR, entry.audioPath);
          const wavPath = path.join(TMP_WAV_DIR, `${entry.audioId}.wav`);
          try {
            const synth = await synthesizeGeminiWav({
              text: entry.arabicText,
              category: 'word',
              destWavPath: wavPath,
              models: ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'],
              voiceName: GEMINI_VOICE_NAME,
              retries: 3,
              retryDelayMs: 1500,
              quotaRetryDelayMs: 8000,
              timeoutMs: 20000,
            });

            optimizeAudioWithFfmpeg(wavPath, absMp3);
            const mp3Check = isValidMp3File(absMp3, MIN_VALID_BYTES);
            if (!mp3Check.ok) {
              throw new Error(`MP3 invalide après encodage FFmpeg : ${mp3Check.reason}`);
            }
            const metrics = probeAudioMetrics(absMp3);

            p1Manifest.entries[entry.audioKey] = {
              id: entry.audioId,
              key: entry.audioKey,
              lexicalId: entry.id,
              lang: 'ar',
              type: 'word',
              text: entry.arabicText,
              translationFr: entry.translationFr,
              voice: GEMINI_VOICE_NAME,
              model: synth.modelUsed,
              path: entry.audioPath,
              bytes: mp3Check.bytes,
              durationSec: metrics.durationSec,
              leadingSilenceSec: metrics.leadingSilenceSec,
              meanVolumeDb: metrics.meanVolumeDb,
              maxVolumeDb: metrics.maxVolumeDb,
              generatedAt: new Date().toISOString(),
            };
            writeP1ManifestAtomic(p1Manifest);
            produced += 1;
            console.log(
              `  [${produced + alreadyValid}/${pack.entries.length}] OK ${entry.audioId} (${entry.arabicText} · ${entry.translationFr}) — ${mp3Check.bytes} B, ${metrics.durationSec ?? '?'}s, ${metrics.meanVolumeDb ?? '?'} dB [${synth.modelUsed}]`
            );
          } catch (err) {
            failed += 1;
            const msg = err instanceof Error ? err.message : String(err);
            console.error(`  [ERR] ${entry.audioId} (${entry.arabicText}) : ${msg.slice(0, 240)}`);
            if (isNonRetryableAuthError(err) || isQuotaOrRateLimitError(err)) {
              stopEarly = true;
            }
          } finally {
            if (fs.existsSync(wavPath)) {
              try { fs.unlinkSync(wavPath); } catch { /* ignore */ }
            }
          }
        })
      );

      if (!stopEarly && i + concurrency < pendingEntries.length && REQUEST_DELAY_MS > 0) {
        await new Promise((r) => setTimeout(r, REQUEST_DELAY_MS));
      }
    }
  } finally {
    if (fs.existsSync(TMP_WAV_DIR)) {
      try { fs.rmSync(TMP_WAV_DIR, { recursive: true, force: true }); } catch { /* ignore */ }
    }
  }

  const finalValid = pack.entries.filter((e) =>
    isValidMp3File(path.resolve(PUBLIC_DIR, e.audioPath), MIN_VALID_BYTES).ok
  ).length;
  console.log(
    `[P1-Audio] Terminé : ${finalValid}/${pack.entries.length} MP3 Kore valides (nouveaux=${produced}, déjà présents=${alreadyValid}, échecs=${failed}).`
  );
  if (failed > 0 || (limit >= pack.entries.length && finalValid < pack.entries.length)) {
    process.exit(1);
  }
}

void main();

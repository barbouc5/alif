import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { GoogleGenAI } from '@google/genai';
import {
  AudioInventoryItem,
  buildPedagogicalAudioInventory,
} from '../src/utils/audioInventory';
import {
  ensureWavBuffer,
  GEMINI_DEFAULT_MODELS,
  GEMINI_PROMPT_VERSION,
  GEMINI_VOICE_NAME,
  hasFfmpegToolchain,
  isQuotaOrRateLimitError,
  isValidMp3File,
} from './audioTtsShared';

const ROOT_DIR = process.cwd();
const CONFIG_PATH = path.resolve(ROOT_DIR, 'audio-generator/config.json');
const EXPORT_DIR = path.resolve(ROOT_DIR, 'public/audio-export');

export interface SegmentRecord {
  order: number;
  lotNumber: number;
  orderInLot: number;
  id: string;
  key: string;
  text: string;
  category: 'letter' | 'vowel' | 'word';
  expectedFileName: string;
  destinationPath: string;
  startSec: number | null;
  endSec: number | null;
  durationSec: number | null;
}

export interface LotInventoryFile {
  lotNumber: number;
  totalLots: number;
  lotHash: string;
  generatedAt: string;
  modelUsed: string;
  voiceUsed: string;
  mp3File: string;
  downloadUrl: string;
  bytes: number;
  totalDurationSec: number;
  expectedItemCount: number;
  detectedSegmentCount: number;
  timestampsMeasuredAndAligned: boolean;
  formatVerified: {
    codec: string | null;
    sampleRateHz: number | null;
    channels: number | null;
    bitrateKbps: number | null;
  };
  items: SegmentRecord[];
  rawDetectedSegments?: Array<{ startSec: number; endSec: number; durationSec: number }>;
}

export interface LotStatusSummary {
  lotNumber: number;
  status: 'generated' | 'reused' | 'failed' | 'pending';
  itemCount: number;
  orderRange: [number, number];
  modelUsed: string | null;
  mp3DownloadUrl: string | null;
  jsonDownloadUrl: string | null;
  bytes: number | null;
  durationSec: number | null;
  detectedSegmentCount: number | null;
  error: string | null;
}

export interface BatchGenerationReport {
  generatedAt: string;
  success: boolean;
  partial: boolean;
  modelUsed: string | null;
  modelsAttempted: string[];
  voiceUsed: string;
  apiRequestsMade: number;
  maxItemsPerRequest: number;
  batchCount: number;
  completedBatches: number;
  reusedBatches: number;
  expectedItemCount: number;
  completedItemCount: number;
  detectedSegmentCount: number;
  totalDurationSec: number | null;
  fileBytes: number | null;
  formatVerified: {
    codec: string | null;
    sampleRateHz: number | null;
    channels: number | null;
    bitrateKbps: number | null;
  };
  lots: LotStatusSummary[];
  anomalies: string[];
  missingItems: Array<{ order: number; id: string; text: string }>;
  error: string | null;
  files: {
    mp3: string | null;
    segmentsJson: string | null;
    reportJson: string | null;
    zip: string | null;
    lotMp3s: string[];
    lotJsons: string[];
  };
}

interface ProdArVoiceConfig {
  engine?: string;
  model?: string;
  voice: string;
  rate: string;
  pitch: string;
  volume: string;
  outputFormat: string;
  processing?: string;
}

function loadArVoiceConfig(): ProdArVoiceConfig {
  const cfg = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8')) as {
    voices: { ar: ProdArVoiceConfig };
  };
  return cfg.voices.ar;
}

function computeExpectedArFilename(item: AudioInventoryItem, arCfg: ProdArVoiceConfig): {
  fileName: string;
  destPath: string;
} {
  const payload = JSON.stringify({
    text: item.text,
    lang: item.lang,
    type: item.type,
    engine: arCfg.engine || 'gemini-tts',
    model: arCfg.model || GEMINI_DEFAULT_MODELS[0],
    voice: arCfg.voice,
    rate: arCfg.rate,
    pitch: arCfg.pitch,
    volume: arCfg.volume,
    outputFormat: arCfg.outputFormat,
    processing: arCfg.processing || '',
    promptVersion: GEMINI_PROMPT_VERSION,
  });
  const hash = crypto.createHash('sha256').update(payload, 'utf8').digest('hex').slice(0, 16);
  const fileName = `${item.id}_${hash.slice(0, 8)}.mp3`;
  const destPath = path.posix.join('public/audio', item.subDir, fileName);
  return { fileName, destPath };
}

function computeLotHash(items: AudioInventoryItem[]): string {
  const payload = JSON.stringify({
    voice: GEMINI_VOICE_NAME,
    promptVersion: GEMINI_PROMPT_VERSION,
    items: items.map((i) => ({ id: i.id, type: i.type, text: i.text })),
  });
  return crypto.createHash('sha256').update(payload, 'utf8').digest('hex').slice(0, 16);
}

function getArabicInventory(): AudioInventoryItem[] {
  return buildPedagogicalAudioInventory().filter((item) => item.lang === 'ar');
}

function createTtsClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not set in server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function probeGeminiTtsModels(): Promise<{
  hasApiKey: boolean;
  ffmpegAvailable: boolean;
  arabicInventoryCount: number;
  results: Array<{
    model: string;
    ok: boolean;
    wavBytes?: number;
    error?: string;
  }>;
}> {
  const hasApiKey = Boolean(process.env.GEMINI_API_KEY?.trim());
  const ffmpegAvailable = hasFfmpegToolchain();
  const arabicInventoryCount = getArabicInventory().length;
  const results: Array<{
    model: string;
    ok: boolean;
    wavBytes?: number;
    error?: string;
  }> = [];

  if (!hasApiKey) {
    return { hasApiKey, ffmpegAvailable, arabicInventoryCount, results };
  }

  const ttsAi = createTtsClient();
  for (const model of GEMINI_DEFAULT_MODELS) {
    try {
      const response = await ttsAi.models.generateContent({
        model,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: 'أَلِف',
                speechMetadata: {
                  style:
                    'Warm, cheerful native Modern Standard Arabic (Al-Fusha) female teacher for a 5-year-old child. Pronounce only this Arabic letter name slowly and clearly in pure classical Arabic.',
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: GEMINI_VOICE_NAME },
            },
          },
        },
      });
      const b64 = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!b64) {
        results.push({ model, ok: false, error: 'Empty inlineData audio response' });
      } else {
        const wav = ensureWavBuffer(Buffer.from(b64, 'base64'));
        results.push({ model, ok: wav.byteLength > 44, wavBytes: wav.byteLength });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      results.push({ model, ok: false, error: msg });
    }
  }

  return { hasApiKey, ffmpegAvailable, arabicInventoryCount, results };
}

function buildBatchStylePrompt(categoryHint: 'mixed' | 'letter' | 'vowel' | 'word'): string {
  const categoryRule =
    categoryHint === 'letter'
      ? 'Each item is an Arabic letter name. Pronounce each full letter name clearly.'
      : categoryHint === 'vowel'
      ? 'Each item is a single Arabic syllable with a short vowel (fatha [a], kasra [i], or damma [u]). Pronounce ONLY the short syllable with its exact vowel, never the full letter name.'
      : categoryHint === 'word'
      ? 'Each item is a Modern Standard Arabic word with exact diacritics. Pronounce each word clearly and naturally.'
      : 'Pronounce letter names as full letter names, single-vowel syllables strictly as short syllables (never letter names), and words with exact diacritics.';

  return [
    'Warm, cheerful, natural native Modern Standard Arabic (Al-Fusha) female teacher speaking clearly to a 5-year-old child.',
    categoryRule,
    'Read every Arabic line strictly in the exact order provided, pronouncing each item exactly once.',
    'Insert a clean, completely silent pause of approximately 2 full seconds between consecutive items.',
    'NEVER merge two consecutive items. NEVER skip any item. NEVER speak numbers, separators, labels, introductions, transitions, comments, French, or English.',
    'Zero music, zero background noise, pure Modern Standard Arabic only.',
  ].join(' ');
}

function detectSpeechSegments(filePath: string): {
  totalDurationSec: number;
  segments: Array<{ startSec: number; endSec: number; durationSec: number }>;
  codec: string | null;
  sampleRateHz: number | null;
  channels: number | null;
  bitrateKbps: number | null;
} {
  const probeRaw = execFileSync(
    'ffprobe',
    [
      '-v',
      'error',
      '-show_entries',
      'format=duration,bit_rate:stream=codec_name,sample_rate,channels',
      '-of',
      'json',
      filePath,
    ],
    { encoding: 'utf8' }
  );
  const probeJson = JSON.parse(probeRaw) as {
    format?: { duration?: string; bit_rate?: string };
    streams?: Array<{ codec_name?: string; sample_rate?: string; channels?: number }>;
  };

  const totalDurationSec = Number.parseFloat(probeJson.format?.duration || '0') || 0;
  const bitrateKbps = probeJson.format?.bit_rate
    ? Math.round(Number.parseInt(probeJson.format.bit_rate, 10) / 1000)
    : null;
  const stream = probeJson.streams?.[0];

  const silRes = spawnSync(
    'ffmpeg',
    [
      '-hide_banner',
      '-i',
      filePath,
      '-af',
      'silencedetect=noise=-42dB:d=0.48',
      '-f',
      'null',
      '-',
    ],
    { encoding: 'utf8' }
  );
  const log = `${silRes.stdout || ''}\n${silRes.stderr || ''}`;

  const silences: Array<{ start: number; end: number }> = [];
  let pendingStart: number | null = null;
  for (const line of log.split(/\r?\n/)) {
    const startMatch = line.match(/silence_start:\s*([\d.]+)/);
    if (startMatch) {
      pendingStart = Number.parseFloat(startMatch[1]);
      continue;
    }
    const endMatch = line.match(/silence_end:\s*([\d.]+)/);
    if (endMatch) {
      const end = Number.parseFloat(endMatch[1]);
      silences.push({ start: pendingStart ?? 0, end });
      pendingStart = null;
    }
  }
  if (pendingStart !== null) {
    silences.push({ start: pendingStart, end: totalDurationSec });
  }

  const segments: Array<{ startSec: number; endSec: number; durationSec: number }> = [];
  let cursor = 0;
  for (const s of silences) {
    if (s.start - cursor >= 0.08) {
      segments.push({
        startSec: Number(cursor.toFixed(3)),
        endSec: Number(s.start.toFixed(3)),
        durationSec: Number((s.start - cursor).toFixed(3)),
      });
    }
    cursor = Math.max(cursor, s.end);
  }
  if (totalDurationSec - cursor >= 0.08) {
    segments.push({
      startSec: Number(cursor.toFixed(3)),
      endSec: Number(totalDurationSec.toFixed(3)),
      durationSec: Number((totalDurationSec - cursor).toFixed(3)),
    });
  }

  return {
    totalDurationSec: Number(totalDurationSec.toFixed(3)),
    segments,
    codec: stream?.codec_name || null,
    sampleRateHz: stream?.sample_rate ? Number.parseInt(stream.sample_rate, 10) : null,
    channels: typeof stream?.channels === 'number' ? stream.channels : null,
    bitrateKbps,
  };
}

function encodeNormalizedMp3PreservingPauses(inputPaths: string[], outMp3Path: string): void {
  fs.mkdirSync(path.dirname(outMp3Path), { recursive: true });
  const tmpConcatWav = `${outMp3Path}.concat.${process.pid}.wav`;
  const tmpSilenceWav = `${outMp3Path}.sil2s.${process.pid}.wav`;
  const tmpListFile = `${outMp3Path}.list.${process.pid}.txt`;
  const tmpMp3 = `${outMp3Path}.enc.${process.pid}.mp3`;
  const tmpConverted: string[] = [];

  try {
    if (inputPaths.length === 1 && inputPaths[0].endsWith('.wav')) {
      fs.copyFileSync(inputPaths[0], tmpConcatWav);
    } else {
      // Decode each input to uniform 24kHz mono WAV before concatenating with exact 2.0s silence between lots
      const normalizedWavs: string[] = [];
      for (let i = 0; i < inputPaths.length; i++) {
        const w = `${outMp3Path}.in${i}.${process.pid}.wav`;
        execFileSync(
          'ffmpeg',
          ['-y', '-hide_banner', '-loglevel', 'error', '-i', inputPaths[i], '-ar', '24000', '-ac', '1', w],
          { stdio: 'pipe' }
        );
        normalizedWavs.push(w);
        tmpConverted.push(w);
      }

      execFileSync(
        'ffmpeg',
        [
          '-y',
          '-hide_banner',
          '-loglevel',
          'error',
          '-f',
          'lavfi',
          '-i',
          'anullsrc=r=24000:cl=mono',
          '-t',
          '2.0',
          '-ar',
          '24000',
          '-ac',
          '1',
          tmpSilenceWav,
        ],
        { stdio: 'pipe' }
      );

      const listLines: string[] = [];
      normalizedWavs.forEach((wp, idx) => {
        const escaped = wp.replace(/'/g, "'\\''");
        listLines.push(`file '${escaped}'`);
        if (idx < normalizedWavs.length - 1) {
          const escSil = tmpSilenceWav.replace(/'/g, "'\\''");
          listLines.push(`file '${escSil}'`);
        }
      });
      fs.writeFileSync(tmpListFile, listLines.join('\n') + '\n', 'utf8');

      execFileSync(
        'ffmpeg',
        [
          '-y',
          '-hide_banner',
          '-loglevel',
          'error',
          '-f',
          'concat',
          '-safe',
          '0',
          '-i',
          tmpListFile,
          '-ar',
          '24000',
          '-ac',
          '1',
          tmpConcatWav,
        ],
        { stdio: 'pipe' }
      );
    }

    // Peak-safe volume normalization without removing silent pauses needed for FFmpeg cutting
    const probe = spawnSync(
      'ffmpeg',
      ['-hide_banner', '-i', tmpConcatWav, '-af', 'volumedetect', '-f', 'null', '-'],
      { encoding: 'utf8' }
    );
    const probeLog = `${probe.stdout || ''}\n${probe.stderr || ''}`;
    const maxMatch = probeLog.match(/max_volume:\s*(-?[\d.]+)\s*dB/);
    const maxDb = maxMatch ? Number.parseFloat(maxMatch[1]) : -6;
    const gainDb = Number(Math.min(12, Math.max(-6, -1.5 - maxDb)).toFixed(2));

    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-hide_banner',
        '-loglevel',
        'error',
        '-i',
        tmpConcatWav,
        '-af',
        `volume=${gainDb}dB,alimiter=limit=0.8414:attack=3:release=50:level=disabled`,
        '-ar',
        '24000',
        '-ac',
        '1',
        '-c:a',
        'libmp3lame',
        '-b:a',
        '128k',
        tmpMp3,
      ],
      { stdio: 'pipe' }
    );

    fs.renameSync(tmpMp3, outMp3Path);
  } finally {
    for (const f of [tmpConcatWav, tmpSilenceWav, tmpListFile, tmpMp3, ...tmpConverted]) {
      if (fs.existsSync(f)) {
        try { fs.unlinkSync(f); } catch { /* ignore */ }
      }
    }
  }
}

function tryLoadValidatedExistingLot(
  lotMp3Path: string,
  lotJsonPath: string,
  expectedLotHash: string,
  expectedCount: number
): LotInventoryFile | null {
  if (!fs.existsSync(lotMp3Path) || !fs.existsSync(lotJsonPath)) return null;
  const mp3Check = isValidMp3File(lotMp3Path, 2048);
  if (!mp3Check.ok) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(lotJsonPath, 'utf8')) as LotInventoryFile;
    if (
      parsed.lotHash !== expectedLotHash ||
      parsed.expectedItemCount !== expectedCount ||
      parsed.voiceUsed !== GEMINI_VOICE_NAME ||
      parsed.formatVerified?.codec !== 'mp3' ||
      !Number.isFinite(parsed.totalDurationSec) ||
      parsed.totalDurationSec < 1
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function createZipArchive(zipPath: string, filePaths: string[]): boolean {
  const existing = filePaths.filter((f) => fs.existsSync(f));
  if (existing.length === 0) return false;
  const pyRes = spawnSync(
    'python3',
    [
      '-c',
      `import zipfile, os
z = zipfile.ZipFile(${JSON.stringify(zipPath)}, "w", zipfile.ZIP_DEFLATED)
for f in ${JSON.stringify(existing)}:
    z.write(f, os.path.basename(f))
z.close()`,
    ],
    { encoding: 'utf8' }
  );
  return pyRes.status === 0 && fs.existsSync(zipPath);
}

export async function generateGroupedKorePack(options?: {
  maxItemsPerRequest?: number;
  preferredModel?: string;
}): Promise<BatchGenerationReport> {
  const inventory = getArabicInventory();
  const arCfg = loadArVoiceConfig();
  const maxItemsPerRequest = Math.min(234, Math.max(1, options?.maxItemsPerRequest ?? 40));
  const modelsToTry = options?.preferredModel
    ? [options.preferredModel]
    : [...GEMINI_DEFAULT_MODELS];

  const anomalies: string[] = [];
  const modelsAttempted: string[] = [];
  let apiRequestsMade = 0;
  let modelUsed: string | null = null;
  let quotaExhaustedError: string | null = null;

  if (!hasFfmpegToolchain()) {
    throw new Error('ffmpeg/ffprobe introuvable dans le PATH.');
  }

  const ttsAi = createTtsClient();

  const chunks: Array<{
    lotNumber: number;
    startOrder: number;
    categoryHint: 'mixed' | 'letter' | 'vowel' | 'word';
    items: AudioInventoryItem[];
    lotHash: string;
  }> = [];

  for (let i = 0; i < inventory.length; i += maxItemsPerRequest) {
    const slice = inventory.slice(i, i + maxItemsPerRequest);
    const types = new Set(slice.map((s) => s.type));
    const hint =
      types.size === 1 && (slice[0].type === 'letter' || slice[0].type === 'vowel' || slice[0].type === 'word')
        ? slice[0].type
        : 'mixed';
    chunks.push({
      lotNumber: chunks.length + 1,
      startOrder: i + 1,
      categoryHint: hint,
      items: slice,
      lotHash: computeLotHash(slice),
    });
  }

  const lotSummaries: LotStatusSummary[] = [];
  const completedLotMp3Paths: string[] = [];
  const completedLotJsonPaths: string[] = [];
  const completedLotMp3Urls: string[] = [];
  const completedLotJsonUrls: string[] = [];
  let reusedBatches = 0;
  let completedItemCount = 0;

  for (const chunk of chunks) {
    const lotTag = String(chunk.lotNumber).padStart(2, '0');
    const lotMp3Name = `alif-ar-kore-lot-${lotTag}.mp3`;
    const lotJsonName = `alif-ar-kore-lot-${lotTag}.json`;
    const lotMp3Path = path.join(EXPORT_DIR, lotMp3Name);
    const lotJsonPath = path.join(EXPORT_DIR, lotJsonName);
    const lotMp3Url = `/audio-export/${lotMp3Name}`;
    const lotJsonUrl = `/audio-export/${lotJsonName}`;
    const orderRange: [number, number] = [
      chunk.startOrder,
      chunk.startOrder + chunk.items.length - 1,
    ];

    // 1. Resume check: never regenerate a technically validated lot already on disk
    const existingLot = tryLoadValidatedExistingLot(
      lotMp3Path,
      lotJsonPath,
      chunk.lotHash,
      chunk.items.length
    );
    if (existingLot) {
      reusedBatches++;
      completedItemCount += chunk.items.length;
      if (!modelUsed) modelUsed = existingLot.modelUsed;
      completedLotMp3Paths.push(lotMp3Path);
      completedLotJsonPaths.push(lotJsonPath);
      completedLotMp3Urls.push(lotMp3Url);
      completedLotJsonUrls.push(lotJsonUrl);
      lotSummaries.push({
        lotNumber: chunk.lotNumber,
        status: 'reused',
        itemCount: chunk.items.length,
        orderRange,
        modelUsed: existingLot.modelUsed,
        mp3DownloadUrl: lotMp3Url,
        jsonDownloadUrl: lotJsonUrl,
        bytes: existingLot.bytes,
        durationSec: existingLot.totalDurationSec,
        detectedSegmentCount: existingLot.detectedSegmentCount,
        error: null,
      });
      continue;
    }

    // Stop immediately if quota was already exhausted on a previous lot
    if (quotaExhaustedError) {
      lotSummaries.push({
        lotNumber: chunk.lotNumber,
        status: 'pending',
        itemCount: chunk.items.length,
        orderRange,
        modelUsed: null,
        mp3DownloadUrl: null,
        jsonDownloadUrl: null,
        bytes: null,
        durationSec: null,
        detectedSegmentCount: null,
        error: 'Non tenté : quota quotidien Gemini épuisé.',
      });
      continue;
    }

    // 2. Real Gemini Kore synthesis for this lot
    const textBody = chunk.items.map((item) => item.text).join('\n\n');
    const stylePrompt = buildBatchStylePrompt(chunk.categoryHint);
    const tmpLotWav = path.join(EXPORT_DIR, `.lot_${lotTag}_${process.pid}.wav`);

    let lotModel: string | null = null;
    let lastErr: unknown = null;
    let allModelsQuotaExhausted = true;

    for (const model of modelsToTry) {
      if (!modelsAttempted.includes(model)) modelsAttempted.push(model);
      apiRequestsMade++;
      try {
        const response = await ttsAi.models.generateContent({
          model,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: textBody,
                  speechMetadata: { style: stylePrompt },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: GEMINI_VOICE_NAME },
              },
            },
          },
        });

        const b64 = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        if (!b64) {
          throw new Error(`Modèle ${model} : audio vide.`);
        }
        const wavBuf = ensureWavBuffer(Buffer.from(b64, 'base64'));
        if (wavBuf.byteLength <= 44) {
          throw new Error(`Modèle ${model} : PCM vide.`);
        }
        fs.mkdirSync(EXPORT_DIR, { recursive: true });
        fs.writeFileSync(tmpLotWav, wavBuf);
        lotModel = model;
        allModelsQuotaExhausted = false;
        break;
      } catch (err) {
        lastErr = err;
        if (!isQuotaOrRateLimitError(err)) {
          allModelsQuotaExhausted = false;
        }
      }
    }

    if (!lotModel) {
      if (fs.existsSync(tmpLotWav)) {
        try { fs.unlinkSync(tmpLotWav); } catch { /* ignore */ }
      }
      const errMsg = lastErr instanceof Error ? lastErr.message : String(lastErr);
      if (allModelsQuotaExhausted) {
        quotaExhaustedError = errMsg;
      }
      anomalies.push(`Lot ${chunk.lotNumber}/${chunks.length} en échec : ${errMsg}`);
      lotSummaries.push({
        lotNumber: chunk.lotNumber,
        status: 'failed',
        itemCount: chunk.items.length,
        orderRange,
        modelUsed: null,
        mp3DownloadUrl: null,
        jsonDownloadUrl: null,
        bytes: null,
        durationSec: null,
        detectedSegmentCount: null,
        error: errMsg,
      });
      continue;
    }

    // 3. Immediately encode, validate, and persist this lot MP3 + ordered JSON
    try {
      encodeNormalizedMp3PreservingPauses([tmpLotWav], lotMp3Path);
      const mp3Check = isValidMp3File(lotMp3Path, 2048);
      if (!mp3Check.ok) {
        throw new Error(`MP3 lot ${lotTag} invalide (${mp3Check.reason})`);
      }

      const analysis = detectSpeechSegments(lotMp3Path);
      if (analysis.codec !== 'mp3') {
        throw new Error(`Codec inattendu pour lot ${lotTag} : ${analysis.codec}`);
      }

      const exactLotMatch = analysis.segments.length === chunk.items.length;
      if (!exactLotMatch) {
        anomalies.push(
          `Lot ${lotTag} : ${analysis.segments.length} segments détectés contre ${chunk.items.length} éléments attendus.`
        );
      }

      const lotRecords: SegmentRecord[] = chunk.items.map((item, idx) => {
        const { fileName, destPath } = computeExpectedArFilename(item, arCfg);
        const measured = exactLotMatch ? analysis.segments[idx] : null;
        return {
          order: chunk.startOrder + idx,
          lotNumber: chunk.lotNumber,
          orderInLot: idx + 1,
          id: item.id,
          key: item.key,
          text: item.text,
          category: item.type as 'letter' | 'vowel' | 'word',
          expectedFileName: fileName,
          destinationPath: destPath,
          startSec: measured ? measured.startSec : null,
          endSec: measured ? measured.endSec : null,
          durationSec: measured ? measured.durationSec : null,
        };
      });

      const lotFilePayload: LotInventoryFile = {
        lotNumber: chunk.lotNumber,
        totalLots: chunks.length,
        lotHash: chunk.lotHash,
        generatedAt: new Date().toISOString(),
        modelUsed: lotModel,
        voiceUsed: GEMINI_VOICE_NAME,
        mp3File: lotMp3Name,
        downloadUrl: lotMp3Url,
        bytes: mp3Check.bytes,
        totalDurationSec: analysis.totalDurationSec,
        expectedItemCount: chunk.items.length,
        detectedSegmentCount: analysis.segments.length,
        timestampsMeasuredAndAligned: exactLotMatch,
        formatVerified: {
          codec: analysis.codec,
          sampleRateHz: analysis.sampleRateHz,
          channels: analysis.channels,
          bitrateKbps: analysis.bitrateKbps,
        },
        items: lotRecords,
        rawDetectedSegments: exactLotMatch ? undefined : analysis.segments,
      };

      fs.writeFileSync(lotJsonPath, JSON.stringify(lotFilePayload, null, 2) + '\n', 'utf8');

      modelUsed = lotModel;
      completedItemCount += chunk.items.length;
      completedLotMp3Paths.push(lotMp3Path);
      completedLotJsonPaths.push(lotJsonPath);
      completedLotMp3Urls.push(lotMp3Url);
      completedLotJsonUrls.push(lotJsonUrl);
      lotSummaries.push({
        lotNumber: chunk.lotNumber,
        status: 'generated',
        itemCount: chunk.items.length,
        orderRange,
        modelUsed: lotModel,
        mp3DownloadUrl: lotMp3Url,
        jsonDownloadUrl: lotJsonUrl,
        bytes: mp3Check.bytes,
        durationSec: analysis.totalDurationSec,
        detectedSegmentCount: analysis.segments.length,
        error: null,
      });
    } finally {
      if (fs.existsSync(tmpLotWav)) {
        try { fs.unlinkSync(tmpLotWav); } catch { /* ignore */ }
      }
    }
  }

  const allCompleted = completedLotMp3Paths.length === chunks.length;
  const anyCompleted = completedLotMp3Paths.length > 0;

  // If zero lots succeeded, do NOT create empty/fake output files
  if (!anyCompleted) {
    return {
      generatedAt: new Date().toISOString(),
      success: false,
      partial: false,
      modelUsed: null,
      modelsAttempted,
      voiceUsed: GEMINI_VOICE_NAME,
      apiRequestsMade,
      maxItemsPerRequest,
      batchCount: chunks.length,
      completedBatches: 0,
      reusedBatches: 0,
      expectedItemCount: inventory.length,
      completedItemCount: 0,
      detectedSegmentCount: 0,
      totalDurationSec: null,
      fileBytes: null,
      formatVerified: { codec: null, sampleRateHz: null, channels: null, bitrateKbps: null },
      lots: lotSummaries,
      anomalies,
      missingItems: inventory.map((item, idx) => ({
        order: idx + 1,
        id: item.id,
        text: item.text,
      })),
      error: quotaExhaustedError || anomalies[0] || 'Aucun lot audio généré.',
      files: {
        mp3: null,
        segmentsJson: null,
        reportJson: null,
        zip: null,
        lotMp3s: [],
        lotJsons: [],
      },
    };
  }

  // Assemble final MP3 if all lots are ready, and always write report + ZIP of completed lots
  const reportPath = path.join(EXPORT_DIR, 'alif-ar-kore-generation-report.json');
  const mp3Path = path.join(EXPORT_DIR, 'alif-ar-kore-complete.mp3');
  const segmentsPath = path.join(EXPORT_DIR, 'alif-ar-kore-segments.json');
  const zipPath = path.join(EXPORT_DIR, 'alif-ar-kore-complete.zip');

  let finalMp3Url: string | null = null;
  let finalSegmentsUrl: string | null = null;
  let totalDurationSec: number | null = null;
  let fileBytes: number | null = null;
  let detectedSegmentCount = 0;
  let formatVerified: BatchGenerationReport['formatVerified'] = {
    codec: null,
    sampleRateHz: null,
    channels: null,
    bitrateKbps: null,
  };

  if (allCompleted) {
    encodeNormalizedMp3PreservingPauses(completedLotMp3Paths, mp3Path);
    const finalCheck = isValidMp3File(mp3Path, 2048);
    if (!finalCheck.ok) {
      throw new Error(`MP3 final assemblé invalide (${finalCheck.reason})`);
    }
    const finalAnalysis = detectSpeechSegments(mp3Path);
    totalDurationSec = finalAnalysis.totalDurationSec;
    fileBytes = finalCheck.bytes;
    detectedSegmentCount = finalAnalysis.segments.length;
    formatVerified = {
      codec: finalAnalysis.codec,
      sampleRateHz: finalAnalysis.sampleRateHz,
      channels: finalAnalysis.channels,
      bitrateKbps: finalAnalysis.bitrateKbps,
    };

    const exactAllMatch = finalAnalysis.segments.length === inventory.length;
    if (!exactAllMatch) {
      anomalies.push(
        `MP3 final assemblé : ${finalAnalysis.segments.length} segments détectés contre ${inventory.length} attendus.`
      );
    }

    const segmentRecords: SegmentRecord[] = inventory.map((item, idx) => {
      const { fileName, destPath } = computeExpectedArFilename(item, arCfg);
      const lotNumber = Math.floor(idx / maxItemsPerRequest) + 1;
      const orderInLot = (idx % maxItemsPerRequest) + 1;
      const measured = exactAllMatch ? finalAnalysis.segments[idx] : null;
      return {
        order: idx + 1,
        lotNumber,
        orderInLot,
        id: item.id,
        key: item.key,
        text: item.text,
        category: item.type as 'letter' | 'vowel' | 'word',
        expectedFileName: fileName,
        destinationPath: destPath,
        startSec: measured ? measured.startSec : null,
        endSec: measured ? measured.endSec : null,
        durationSec: measured ? measured.durationSec : null,
      };
    });

    fs.writeFileSync(
      segmentsPath,
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          voice: GEMINI_VOICE_NAME,
          modelUsed,
          totalExpected: inventory.length,
          detectedSegments: finalAnalysis.segments.length,
          timestampsMeasuredAndAligned: exactAllMatch,
          items: segmentRecords,
          rawDetectedSegments: exactAllMatch ? undefined : finalAnalysis.segments,
        },
        null,
        2
      ) + '\n',
      'utf8'
    );

    finalMp3Url = '/audio-export/alif-ar-kore-complete.mp3';
    finalSegmentsUrl = '/audio-export/alif-ar-kore-segments.json';
  } else {
    detectedSegmentCount = lotSummaries.reduce(
      (sum, l) => sum + (l.detectedSegmentCount || 0),
      0
    );
  }

  const completedLotNumbers = new Set(
    lotSummaries.filter((l) => l.status === 'generated' || l.status === 'reused').map((l) => l.lotNumber)
  );
  const missingItems = chunks
    .filter((c) => !completedLotNumbers.has(c.lotNumber))
    .flatMap((c) =>
      c.items.map((item, idx) => ({
        order: c.startOrder + idx,
        id: item.id,
        text: item.text,
      }))
    );

  const report: BatchGenerationReport = {
    generatedAt: new Date().toISOString(),
    success: allCompleted,
    partial: !allCompleted && anyCompleted,
    modelUsed,
    modelsAttempted,
    voiceUsed: GEMINI_VOICE_NAME,
    apiRequestsMade,
    maxItemsPerRequest,
    batchCount: chunks.length,
    completedBatches: completedLotMp3Paths.length,
    reusedBatches,
    expectedItemCount: inventory.length,
    completedItemCount,
    detectedSegmentCount,
    totalDurationSec,
    fileBytes,
    formatVerified,
    lots: lotSummaries,
    anomalies,
    missingItems,
    error: allCompleted ? null : quotaExhaustedError || anomalies[0] || null,
    files: {
      mp3: finalMp3Url,
      segmentsJson: finalSegmentsUrl,
      reportJson: '/audio-export/alif-ar-kore-generation-report.json',
      zip: null,
      lotMp3s: completedLotMp3Urls,
      lotJsons: completedLotJsonUrls,
    },
  };

  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n', 'utf8');

  const filesForZip = [
    ...(allCompleted ? [mp3Path, segmentsPath] : []),
    reportPath,
    ...completedLotMp3Paths,
    ...completedLotJsonPaths,
  ];
  if (createZipArchive(zipPath, filesForZip)) {
    report.files.zip = '/audio-export/alif-ar-kore-complete.zip';
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
  }

  return report;
}

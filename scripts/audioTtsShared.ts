import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { GoogleGenAI } from '@google/genai';

export type ArabicPromptCategory = 'letter' | 'vowel' | 'word' | 'sentence';

export const GEMINI_VOICE_NAME = 'Kore';
export const GEMINI_DEFAULT_MODELS = [
  'gemini-3.8-flash-lite-tts',
  'gemini-3.8-flash-tts',
] as const;
export const GEMINI_PROMPT_VERSION = 'live-fusha-v1';

let ffmpegChecked: boolean | null = null;

/**
 * Cross-platform check (Windows/Linux/macOS) for ffmpeg + ffprobe availability.
 */
export function hasFfmpegToolchain(): boolean {
  if (ffmpegChecked !== null) return ffmpegChecked;
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    execFileSync('ffprobe', ['-version'], { stdio: 'ignore' });
    ffmpegChecked = true;
  } catch {
    ffmpegChecked = false;
  }
  return ffmpegChecked;
}

export function buildGeminiArabicStylePrompt(category: ArabicPromptCategory): string {
  switch (category) {
    case 'letter':
      return 'Warm, cheerful native Modern Standard Arabic (Al-Fusha) female teacher for a 5-year-old child. Pronounce only this Arabic letter name slowly, naturally, and clearly in pure classical Arabic with exact articulation, zero dialect, zero French or English words, and zero added commentary.';
    case 'vowel':
      return 'Warm, cheerful native Modern Standard Arabic (Al-Fusha) female teacher for a 5-year-old child. Pronounce only this single Arabic syllable with its exact short vowel (fatha, kasra, or damma) clearly and slowly in pure classical Arabic, with zero dialect, zero French or English words, and no extra syllables.';
    case 'word':
      return 'Warm, cheerful native Modern Standard Arabic (Al-Fusha) female teacher for a 5-year-old child. Pronounce only this Arabic word clearly and naturally in pure Modern Standard Arabic with exact diacritics, zero dialect, and zero French or English words.';
    case 'sentence':
      return 'Warm, gentle, encouraging native Modern Standard Arabic (Al-Fusha) female teacher speaking naturally to a 5-year-old child. Read strictly in pure Modern Standard Arabic with exact diacritics and zero French or English words.';
  }
}

export function ensureWavBuffer(raw: Buffer): Buffer {
  if (raw.byteLength >= 4 && raw.subarray(0, 4).toString('ascii') === 'RIFF') {
    return raw;
  }
  const header = Buffer.alloc(44);
  const dataSize = raw.byteLength;
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(24000, 24);
  header.writeUInt32LE(24000 * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(dataSize, 40);
  return Buffer.concat([header, raw]);
}

export function isValidMp3File(
  filePath: string,
  minValidBytes: number
): { ok: boolean; bytes: number; reason?: string } {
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

/**
 * Light FFmpeg processing validated in the POC:
 * - trims dead digital silence (-52 dB RMS) with 25 ms pre-pad and 60 ms tail so short Arabic phonemes are untouched
 * - normalizes RMS mean volume cleanly to -19.5 dB with -1.5 dBFS safety limiter (no compressor distortion)
 * - writes atomically via temp file before renaming to outputMp3Path
 */
export function optimizeAudioWithFfmpeg(inputPath: string, outputMp3Path: string): void {
  if (!hasFfmpegToolchain()) {
    throw new Error('ffmpeg/ffprobe introuvable dans le PATH.');
  }
  fs.mkdirSync(path.dirname(outputMp3Path), { recursive: true });

  const tmpTrimmedWav = `${outputMp3Path}.trim.${process.pid}.wav`;
  const tmpMp3 = `${outputMp3Path}.enc.${process.pid}.mp3`;
  try {
    const trimChain = [
      'silenceremove=start_periods=1:start_duration=0:start_threshold=-52dB:detection=rms',
      'areverse',
      'silenceremove=start_periods=1:start_duration=0:start_threshold=-52dB:detection=rms',
      'areverse',
      'adelay=25|25',
      'apad=pad_dur=0.06',
    ].join(',');

    execFileSync(
      'ffmpeg',
      ['-y', '-hide_banner', '-loglevel', 'error', '-i', inputPath, '-af', trimChain, '-ar', '24000', '-ac', '1', tmpTrimmedWav],
      { stdio: 'pipe' }
    );

    const probe = spawnSync('ffmpeg', ['-hide_banner', '-i', tmpTrimmedWav, '-af', 'volumedetect', '-f', 'null', '-'], {
      encoding: 'utf8',
    });
    const probeLog = `${probe.stdout || ''}\n${probe.stderr || ''}`;
    const meanMatch = probeLog.match(/mean_volume:\s*(-?[\d.]+)\s*dB/);
    const maxMatch = probeLog.match(/max_volume:\s*(-?[\d.]+)\s*dB/);
    const meanDb = meanMatch ? Number.parseFloat(meanMatch[1]) : -24;
    const maxDb = maxMatch ? Number.parseFloat(maxMatch[1]) : -6;

    const desiredMeanGain = Math.min(20, Math.max(-8, -19.5 - meanDb));
    const safePeakCapGain = -1.5 - maxDb + 1.5;
    const finalGainDb = Number(Math.min(desiredMeanGain, safePeakCapGain).toFixed(2));

    const normChain = [
      `volume=${finalGainDb}dB`,
      'alimiter=limit=0.8414:attack=3:release=50:level=disabled',
    ].join(',');

    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-hide_banner',
        '-loglevel',
        'error',
        '-i',
        tmpTrimmedWav,
        '-af',
        normChain,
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

    fs.renameSync(tmpMp3, outputMp3Path);
  } finally {
    if (fs.existsSync(tmpTrimmedWav)) {
      try { fs.unlinkSync(tmpTrimmedWav); } catch { /* ignore */ }
    }
    if (fs.existsSync(tmpMp3)) {
      try { fs.unlinkSync(tmpMp3); } catch { /* ignore */ }
    }
  }
}

export function probeAudioMetrics(filePath: string): {
  durationSec: number | null;
  leadingSilenceSec: number | null;
  meanVolumeDb: number | null;
  maxVolumeDb: number | null;
} {
  if (!hasFfmpegToolchain() || !fs.existsSync(filePath)) {
    return { durationSec: null, leadingSilenceSec: null, meanVolumeDb: null, maxVolumeDb: null };
  }
  let durationSec: number | null = null;
  let leadingSilenceSec: number | null = null;
  let meanVolumeDb: number | null = null;
  let maxVolumeDb: number | null = null;

  try {
    const out = execFileSync(
      'ffprobe',
      ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath],
      { encoding: 'utf8' }
    ).trim();
    const parsed = Number.parseFloat(out);
    if (Number.isFinite(parsed)) durationSec = Number(parsed.toFixed(3));
  } catch {
    // Ignore
  }

  try {
    const res = spawnSync(
      'ffmpeg',
      ['-hide_banner', '-i', filePath, '-af', 'silencedetect=n=-45dB:d=0.02,volumedetect', '-f', 'null', '-'],
      { encoding: 'utf8' }
    );
    const log = `${res.stdout || ''}\n${res.stderr || ''}`;
    const firstSilence = log.match(/silence_start:\s*([\d.]+)\s*\n[\s\S]*?silence_end:\s*([\d.]+)/);
    if (firstSilence && Number.parseFloat(firstSilence[1]) <= 0.035) {
      leadingSilenceSec = Number(Number.parseFloat(firstSilence[2]).toFixed(3));
    } else {
      leadingSilenceSec = 0;
    }
    const meanMatch = log.match(/mean_volume:\s*(-?[\d.]+)\s*dB/);
    if (meanMatch) meanVolumeDb = Number(Number.parseFloat(meanMatch[1]).toFixed(1));
    const maxMatch = log.match(/max_volume:\s*(-?[\d.]+)\s*dB/);
    if (maxMatch) maxVolumeDb = Number(Number.parseFloat(maxMatch[1]).toFixed(1));
  } catch {
    // Ignore
  }

  return { durationSec, leadingSilenceSec, meanVolumeDb, maxVolumeDb };
}

export function isQuotaOrRateLimitError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('rate limit') ||
    msg.includes('quota')
  );
}

export function isNonRetryableAuthError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes('api_key_invalid') ||
    msg.includes('api key not valid') ||
    msg.includes('permission_denied') ||
    msg.includes('401') ||
    msg.includes('403')
  );
}

let sharedGeminiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY absente de l’environnement.');
  }
  if (!sharedGeminiClient) {
    sharedGeminiClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return sharedGeminiClient;
}

export interface GeminiSynthesizeOptions {
  text: string;
  category: ArabicPromptCategory;
  destWavPath: string;
  models?: string[];
  voiceName?: string;
  retries?: number;
  retryDelayMs?: number;
  quotaRetryDelayMs?: number;
  timeoutMs?: number;
}

export async function synthesizeGeminiWav(
  opts: GeminiSynthesizeOptions
): Promise<{ modelUsed: string; wavBytes: number }> {
  const ttsAi = getGeminiClient();
  const envModel = process.env.GEMINI_TTS_MODEL?.trim();
  const modelsToTry = envModel
    ? [envModel]
    : opts.models && opts.models.length > 0
    ? opts.models
    : [...GEMINI_DEFAULT_MODELS];
  const voiceName = opts.voiceName || GEMINI_VOICE_NAME;
  const maxRetries = Math.max(1, opts.retries ?? 4);
  const baseDelayMs = opts.retryDelayMs ?? 1500;
  const quotaDelayMs = opts.quotaRetryDelayMs ?? 12000;
  const timeoutMs = opts.timeoutMs ?? 25000;

  let lastError: unknown = null;

  for (const model of modelsToTry) {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await ttsAi.models.generateContent({
          model,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  ...(model.startsWith('gemini-3.8-')
                    ? {
                        text: opts.text,
                        speechMetadata: {
                          style: buildGeminiArabicStylePrompt(opts.category),
                        },
                      }
                    : {
                        text: `${buildGeminiArabicStylePrompt(opts.category)}\n\n${opts.text}`,
                      }),
                },
              ],
            },
          ],
          config: {
            abortSignal: controller.signal,
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
          },
        });

        const base64Audio =
          response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        if (!base64Audio) {
          throw new Error(`Gemini TTS (${model}) a renvoyé un flux audio vide.`);
        }

        const wavBuf = ensureWavBuffer(Buffer.from(base64Audio, 'base64'));
        if (wavBuf.byteLength <= 44) {
          throw new Error(`Gemini TTS (${model}) a renvoyé un PCM vide.`);
        }

        fs.mkdirSync(path.dirname(opts.destWavPath), { recursive: true });
        fs.writeFileSync(opts.destWavPath, wavBuf);
        return { modelUsed: model, wavBytes: wavBuf.byteLength };
      } catch (err) {
        lastError = err;
        if (isNonRetryableAuthError(err)) {
          throw err;
        }
        if (attempt < maxRetries) {
          const waitMs = isQuotaOrRateLimitError(err)
            ? quotaDelayMs * attempt
            : baseDelayMs * attempt;
          await new Promise((r) => setTimeout(r, waitMs));
        }
      } finally {
        clearTimeout(timer);
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

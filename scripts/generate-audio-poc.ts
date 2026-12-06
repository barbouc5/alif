import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { EdgeTTS } from 'node-edge-tts';
import { GoogleGenAI } from '@google/genai';
import { buildArabicAudioKey, AudioManifest } from '../src/utils/audioInventory';

export type PocEngineId =
  | 'edge-current'
  | 'edge-sana-clean'
  | 'edge-zariyah'
  | 'edge-amany'
  | 'gemini-tts'
  | 'google-cloud-tts'
  | 'azure-tts'
  | 'elevenlabs';

export interface PocTestItem {
  id: string;
  category: 'letter' | 'vowel' | 'word' | 'sentence';
  text: string;
  labelFr: string;
  focusFr: string;
}

export interface PocEngineMeta {
  id: PocEngineId;
  label: string;
  provider: string;
  voice: string;
  paramsLabel: string;
  requiresEnv: string[];
  status: 'ready' | 'partial' | 'missing_api_key' | 'error';
  noteFr: string;
}

export interface PocSampleEntry {
  itemId: string;
  engineId: PocEngineId;
  file: string;
  bytes: number;
  durationSec: number | null;
  leadingSilenceSec: number | null;
  meanVolumeDb: number | null;
  maxVolumeDb: number | null;
  format: string;
}

export interface PocManifest {
  generatedAt: string;
  items: PocTestItem[];
  engines: PocEngineMeta[];
  samples: Record<string, PocSampleEntry>;
}

export const POC_ITEMS: PocTestItem[] = [
  { id: 'alif', category: 'letter', text: 'أَلِف', labelFr: 'Alif (nom)', focusFr: 'Attaque hamza + voyelle courte' },
  { id: 'ba', category: 'letter', text: 'بَاء', labelFr: 'Ba (nom)', focusFr: 'Distinction nom vs syllabe + alif long' },
  { id: 'ayn', category: 'letter', text: 'عَيْن', labelFr: 'Ayn (nom)', focusFr: 'Consonne pharyngale ع' },
  { id: 'dad', category: 'letter', text: 'ضَاد', labelFr: 'Dad (nom)', focusFr: 'Emphatique ض + prolongation' },
  { id: 'qaf', category: 'letter', text: 'قَاف', labelFr: 'Qaf (nom)', focusFr: 'Uvulaire ق profonde' },
  { id: 'ba_fatha', category: 'vowel', text: 'بَ', labelFr: 'Ba + Fatha [a]', focusFr: 'Voyelle courte [a] sans pause' },
  { id: 'ba_kasra', category: 'vowel', text: 'بِ', labelFr: 'Ba + Kasra [i]', focusFr: 'Voyelle courte [i] distincte' },
  { id: 'ba_damma', category: 'vowel', text: 'بُ', labelFr: 'Ba + Damma [ou]', focusFr: 'Voyelle courte [ou] distincte' },
  { id: 'asad', category: 'word', text: 'أَسَد', labelFr: 'Lion (Asad)', focusFr: 'Mot court 3 lettres + voyelles' },
  { id: 'shams', category: 'word', text: 'شَمْس', labelFr: 'Soleil (Shams)', focusFr: 'Sifflante ش + soukoun مْ' },
  { id: 'kitab', category: 'word', text: 'كِتَاب', labelFr: 'Livre (Kitab)', focusFr: 'Kasra + médiane longue' },
  { id: 'qamar', category: 'word', text: 'قَمَر', labelFr: 'Lune (Qamar)', focusFr: 'Uvulaire ق + fluidité' },
  {
    id: 'sent_ba',
    category: 'sentence',
    text: 'أَحْسَنْتَ يَا بَطَلُ، حَرْفُ الْبَاءِ فِي كَلِمَةِ بَطَّة.',
    labelFr: 'Phrase 1 (encouragement)',
    focusFr: 'Fluidité, intonation chaleureuse, الفصحى',
  },
  {
    id: 'sent_alpha',
    category: 'sentence',
    text: 'هَيَّا نَقْرَأُ مَعًا: أَلِفْ، بَاءْ، تَاءْ، ثَاءْ!',
    labelFr: 'Phrase 2 (séquence)',
    focusFr: 'Rythme naturel et articulation des 4 lettres',
  },
];

const ROOT_DIR = process.cwd();
const POC_OUT_DIR = path.resolve(ROOT_DIR, 'public/audio-poc');
const MAIN_MANIFEST_PATH = path.resolve(ROOT_DIR, 'public/audio/manifest.json');
const POC_MANIFEST_PATH = path.resolve(POC_OUT_DIR, 'poc-manifest.json');

function hasBinary(cmd: string): boolean {
  try {
    execFileSync('which', [cmd], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

const FFMPEG_AVAILABLE = hasBinary('ffmpeg') && hasBinary('ffprobe');

function probeAudio(filePath: string): {
  durationSec: number | null;
  leadingSilenceSec: number | null;
  meanVolumeDb: number | null;
  maxVolumeDb: number | null;
} {
  if (!FFMPEG_AVAILABLE || !fs.existsSync(filePath)) {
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

  // Run via shell-free stderr capture using spawnSync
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

/**
 * Light post-processing with ffmpeg:
 * 1) trims only dead digital silence (-52 dB RMS) at start/end while preserving 25 ms pre-pad and 60 ms tail
 *    so soft Arabic fricatives and final plosives are never cut.
 * 2) measures RMS mean_volume & peak max_volume (avoids loudnorm's 3s short-clip instability).
 * 3) applies clean linear gain to -19.5 dB mean + gentle -1.5 dBFS safety limiter (no compressor distortion).
 * 4) encodes 24 kHz mono 128 kbps MP3.
 */
function optimizeAudioWithFfmpeg(inputPath: string, outputMp3Path: string): void {
  fs.mkdirSync(path.dirname(outputMp3Path), { recursive: true });
  if (!FFMPEG_AVAILABLE) {
    fs.copyFileSync(inputPath, outputMp3Path);
    return;
  }

  const tmpTrimmedWav = `${outputMp3Path}.trim.wav`;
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

    // Linear gain targeting -19.5 dB mean; cap peak cleanly around -1.5 dBFS (up to 1.5 dB soft limiting max)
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
        outputMp3Path,
      ],
      { stdio: 'pipe' }
    );
  } finally {
    if (fs.existsSync(tmpTrimmedWav)) {
      fs.unlinkSync(tmpTrimmedWav);
    }
  }
}

async function synthesizeEdge(voice: string, lang: string, rate: string, text: string, destRaw: string): Promise<void> {
  fs.mkdirSync(path.dirname(destRaw), { recursive: true });
  let lastErr: unknown = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const tts = new EdgeTTS({
        voice,
        lang,
        rate,
        outputFormat: 'audio-24khz-48kbitrate-mono-mp3',
        timeout: 15000,
      });
      await tts.ttsPromise(text, destRaw);
      if (fs.existsSync(destRaw) && fs.statSync(destRaw).size > 256) return;
      throw new Error('Empty Edge-TTS output');
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 700 * attempt));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

function buildGeminiStylePrompt(item: PocTestItem): string {
  switch (item.category) {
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

function ensureWavBuffer(raw: Buffer): Buffer {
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

let cachedGeminiTtsClient: GoogleGenAI | null = null;
function getGeminiTtsClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY missing');
  if (!cachedGeminiTtsClient) {
    cachedGeminiTtsClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedGeminiTtsClient;
}

async function synthesizeGemini(item: PocTestItem, destWav: string): Promise<void> {
  const ttsAi = getGeminiTtsClient();
  const preferredModel = process.env.GEMINI_TTS_MODEL?.trim();
  const modelsToTry = preferredModel
    ? [preferredModel]
    : ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'];

  let lastErr: unknown = null;
  for (const model of modelsToTry) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const response = await ttsAi.models.generateContent({
          model,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: item.text,
                  speechMetadata: { style: buildGeminiStylePrompt(item) },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: 'Kore' },
              },
            },
          },
        });
        const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        if (!base64Audio) {
          throw new Error(`Gemini TTS (${model}) returned empty audio`);
        }
        const wavBuf = ensureWavBuffer(Buffer.from(base64Audio, 'base64'));
        if (wavBuf.byteLength <= 44) {
          throw new Error(`Gemini TTS (${model}) returned empty PCM payload`);
        }
        fs.mkdirSync(path.dirname(destWav), { recursive: true });
        fs.writeFileSync(destWav, wavBuf);
        return;
      } catch (err) {
        lastErr = err;
        await new Promise((r) => setTimeout(r, 800 * attempt));
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

async function synthesizeGoogleCloud(item: PocTestItem, destMp3: string): Promise<void> {
  const apiKey = process.env.GOOGLE_TTS_API_KEY;
  if (!apiKey) throw new Error('GOOGLE_TTS_API_KEY missing');
  const voiceName = process.env.GOOGLE_TTS_VOICE || 'ar-XA-Wavenet-A';
  const res = await fetch(`https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      input: { text: item.text },
      voice: { languageCode: 'ar-XA', name: voiceName },
      audioConfig: {
        audioEncoding: 'MP3',
        speakingRate: item.category === 'sentence' ? 0.92 : 0.88,
        sampleRateHertz: 24000,
      },
    }),
  });
  if (!res.ok) {
    throw new Error(`Google Cloud TTS HTTP ${res.status}: ${await res.text()}`);
  }
  const data = (await res.json()) as { audioContent?: string };
  if (!data.audioContent) throw new Error('Google Cloud TTS returned empty audioContent');
  fs.mkdirSync(path.dirname(destMp3), { recursive: true });
  fs.writeFileSync(destMp3, Buffer.from(data.audioContent, 'base64'));
}

async function synthesizeAzure(item: PocTestItem, destMp3: string): Promise<void> {
  const key = process.env.AZURE_SPEECH_KEY;
  const region = process.env.AZURE_SPEECH_REGION;
  if (!key || !region) throw new Error('AZURE_SPEECH_KEY or AZURE_SPEECH_REGION missing');
  const voice = process.env.AZURE_ARABIC_VOICE || 'ar-SA-ZariyahNeural';
  const rate = item.category === 'sentence' ? '-8%' : '-12%';
  const ssml = `<speak version='1.0' xml:lang='ar-SA'><voice name='${voice}'><prosody rate='${rate}'>${item.text}</prosody></voice></speak>`;
  const res = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: 'POST',
    headers: {
      'Ocp-Apim-Subscription-Key': key,
      'Content-Type': 'application/ssml+xml',
      'X-Microsoft-OutputFormat': 'audio-24khz-96kbitrate-mono-mp3',
    },
    body: ssml,
  });
  if (!res.ok) {
    throw new Error(`Azure TTS HTTP ${res.status}: ${await res.text()}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  fs.mkdirSync(path.dirname(destMp3), { recursive: true });
  fs.writeFileSync(destMp3, buf);
}

async function synthesizeElevenLabs(item: PocTestItem, destMp3: string): Promise<void> {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) throw new Error('ELEVENLABS_API_KEY missing');
  // Rachel / Aria / Arabic-capable multilingual voice can be overridden with ELEVENLABS_VOICE_ID
  const voiceId = process.env.ELEVENLABS_VOICE_ID || 'EXAVITQu4vr4xnSDxMaL';
  const res = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
    {
      method: 'POST',
      headers: {
        'xi-api-key': key,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        text: item.text,
        model_id: 'eleven_multilingual_v2',
        voice_settings: {
          stability: 0.72,
          similarity_boost: 0.75,
          style: 0.15,
          speed: 0.9,
        },
      }),
    }
  );
  if (!res.ok) {
    throw new Error(`ElevenLabs HTTP ${res.status}: ${await res.text()}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  fs.mkdirSync(path.dirname(destMp3), { recursive: true });
  fs.writeFileSync(destMp3, buf);
}

async function main() {
  const rawArgs = process.argv.slice(2);
  const args = new Set(rawArgs);
  const forceAll = args.has('--force');
  const engineFlag = rawArgs.find((a) => a.startsWith('--engine='));
  const selectedEngines = engineFlag
    ? new Set(
        engineFlag
          .slice('--engine='.length)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      )
    : null;
  const shouldGenerate = (engineId: PocEngineId) =>
    !selectedEngines || selectedEngines.has(engineId);

  fs.mkdirSync(POC_OUT_DIR, { recursive: true });
  const mainManifest: AudioManifest | null = fs.existsSync(MAIN_MANIFEST_PATH)
    ? (JSON.parse(fs.readFileSync(MAIN_MANIFEST_PATH, 'utf8')) as AudioManifest)
    : null;

  const samples: Record<string, PocSampleEntry> = {};
  const engines: PocEngineMeta[] = [];

  const registerSample = (itemId: string, engineId: PocEngineId, relFile: string, absFile: string) => {
    const stat = fs.statSync(absFile);
    const metrics = probeAudio(absFile);
    samples[`${engineId}:${itemId}`] = {
      itemId,
      engineId,
      file: relFile,
      bytes: stat.size,
      durationSec: metrics.durationSec,
      leadingSilenceSec: metrics.leadingSilenceSec,
      meanVolumeDb: metrics.meanVolumeDb,
      maxVolumeDb: metrics.maxVolumeDb,
      format: 'mp3',
    };
  };

  // 1. Edge Current (ar-JO-SanaNeural brut 48k — baseline)
  {
    const engineId: PocEngineId = 'edge-current';
    let count = 0;
    for (const item of POC_ITEMS) {
      const relFile = path.posix.join('audio-poc', engineId, `${item.id}.mp3`);
      const absFile = path.resolve(ROOT_DIR, 'public', relFile);
      if (shouldGenerate(engineId) && (forceAll || !fs.existsSync(absFile))) {
        const key =
          item.category === 'letter' || item.category === 'vowel' || item.category === 'word'
            ? buildArabicAudioKey(item.category, item.text)
            : null;
        const existing = key ? mainManifest?.entries?.[key] : undefined;
        const existingAbs = existing ? path.resolve(ROOT_DIR, 'public', existing.file) : null;
        if (existingAbs && fs.existsSync(existingAbs)) {
          fs.mkdirSync(path.dirname(absFile), { recursive: true });
          fs.copyFileSync(existingAbs, absFile);
        } else {
          await synthesizeEdge('ar-JO-SanaNeural', 'ar-JO', '-10%', item.text, absFile);
        }
      }
      if (fs.existsSync(absFile)) {
        registerSample(item.id, engineId, relFile, absFile);
        count++;
      }
    }
    engines.push({
      id: engineId,
      label: 'Actuel (Edge Sana brut)',
      provider: 'Edge-TTS',
      voice: 'ar-JO-SanaNeural',
      paramsLabel: 'rate -10% · 48 kbps brut (sans rognage/normalisation)',
      requiresEnv: [],
      status: count === POC_ITEMS.length ? 'ready' : 'partial',
      noteFr: 'Référence actuelle dans le pack de production (silences 170–190 ms au début, volume faible sur les voyelles).',
    });
  }

  // 2. Edge Sana Clean (same voice + ffmpeg silence trim & -19.5 dB RMS norm + 128k MP3)
  {
    const engineId: PocEngineId = 'edge-sana-clean';
    let count = 0;
    for (const item of POC_ITEMS) {
      const relFile = path.posix.join('audio-poc', engineId, `${item.id}.mp3`);
      const absFile = path.resolve(ROOT_DIR, 'public', relFile);
      const srcFile = path.resolve(ROOT_DIR, 'public/audio-poc/edge-current', `${item.id}.mp3`);
      if (shouldGenerate(engineId) && (forceAll || !fs.existsSync(absFile)) && fs.existsSync(srcFile)) {
        optimizeAudioWithFfmpeg(srcFile, absFile);
      }
      if (fs.existsSync(absFile)) {
        registerSample(item.id, engineId, relFile, absFile);
        count++;
      }
    }
    engines.push({
      id: engineId,
      label: 'Edge Sana optimisé (FFmpeg)',
      provider: 'Edge-TTS + FFmpeg',
      voice: 'ar-JO-SanaNeural',
      paramsLabel: 'rate -10% · trim doux (-52 dB) + -19.5 dB RMS · 128 kbps',
      requiresEnv: [],
      status: count === POC_ITEMS.length ? 'ready' : 'partial',
      noteFr: 'Permet d’isoler sur tablette le gain pur dû au rognage léger des silences et à l’homogénéisation du volume.',
    });
  }

  // 3 & 4. Alternative MSA Edge-TTS Voices (ar-SA-ZariyahNeural, ar-SY-AmanyNeural) + FFmpeg optimization
  const altEdgeConfigs: Array<{
    id: PocEngineId;
    label: string;
    voice: string;
    lang: string;
    noteFr: string;
  }> = [
    {
      id: 'edge-zariyah',
      label: 'Edge Zariyah (Fusha ar-SA)',
      voice: 'ar-SA-ZariyahNeural',
      lang: 'ar-SA',
      noteFr: 'Voix féminine arabe saoudienne reconnue pour l’arabe standard moderne (الفصحى) posé, rognée et normalisée.',
    },
    {
      id: 'edge-amany',
      label: 'Edge Amany (Fusha ar-SY)',
      voice: 'ar-SY-AmanyNeural',
      lang: 'ar-SY',
      noteFr: 'Voix féminine très articulée sur les consonnes pharyngales et emphatiques, rognée et normalisée.',
    },
  ];

  for (const cfg of altEdgeConfigs) {
    let count = 0;
    let errMsg = '';
    for (const item of POC_ITEMS) {
      const relFile = path.posix.join('audio-poc', cfg.id, `${item.id}.mp3`);
      const absFile = path.resolve(ROOT_DIR, 'public', relFile);
      if (shouldGenerate(cfg.id) && (forceAll || !fs.existsSync(absFile))) {
        const tmpRaw = `${absFile}.raw.mp3`;
        try {
          const rate = item.category === 'sentence' ? '-8%' : '-12%';
          await synthesizeEdge(cfg.voice, cfg.lang, rate, item.text, tmpRaw);
          optimizeAudioWithFfmpeg(tmpRaw, absFile);
          if (fs.existsSync(tmpRaw)) fs.unlinkSync(tmpRaw);
        } catch (err) {
          errMsg = err instanceof Error ? err.message : String(err);
          if (fs.existsSync(tmpRaw)) fs.unlinkSync(tmpRaw);
        }
      }
      if (fs.existsSync(absFile)) {
        registerSample(item.id, cfg.id, relFile, absFile);
        count++;
      }
    }
    engines.push({
      id: cfg.id,
      label: cfg.label,
      provider: 'Edge-TTS + FFmpeg',
      voice: cfg.voice,
      paramsLabel: 'rate -12%/-8% · trim doux (-52 dB) + -19.5 dB RMS · 128 kbps',
      requiresEnv: [],
      status: count === POC_ITEMS.length ? 'ready' : count > 0 ? 'partial' : 'error',
      noteFr: errMsg ? `${cfg.noteFr} (Erreur : ${errMsg})` : cfg.noteFr,
    });
  }

  // 5..8. API-key gated high-quality cloud generators (no fake files if key absent!)
  const cloudEngines: Array<{
    id: PocEngineId;
    label: string;
    provider: string;
    voice: string;
    paramsLabel: string;
    requiresEnv: string[];
    isReadyEnv: () => boolean;
    synth: (item: PocTestItem, tmpFile: string) => Promise<void>;
    ext: string;
    noteFr: string;
  }> = [
    {
      id: 'gemini-tts',
      label: 'Gemini TTS Kore (Réf. Live)',
      provider: 'Google Gemini TTS (v1beta)',
      voice: 'Kore (gemini-3.8-flash-lite-tts / gemini-3.8-flash-tts)',
      paramsLabel: 'prompt Live Fusha enfant · WAV 24k -> trim doux (-52 dB) + -19.5 dB RMS · MP3 128 kbps',
      requiresEnv: ['GEMINI_API_KEY'],
      isReadyEnv: () => Boolean(process.env.GEMINI_API_KEY),
      synth: synthesizeGemini,
      ext: '.wav',
      noteFr: 'Moteur et voix Kore identiques à l’ancienne version Live (الفصحى pure pour enfant), compilés en MP3 statiques 100 % hors ligne.',
    },
    {
      id: 'google-cloud-tts',
      label: 'Google Cloud TTS (ar-XA)',
      provider: 'Google Cloud Text-to-Speech',
      voice: process.env.GOOGLE_TTS_VOICE || 'ar-XA-Wavenet-A',
      paramsLabel: 'speakingRate 0.88/0.92 · trim doux + -19.5 dB RMS · MP3 128 kbps',
      requiresEnv: ['GOOGLE_TTS_API_KEY'],
      isReadyEnv: () => Boolean(process.env.GOOGLE_TTS_API_KEY),
      synth: synthesizeGoogleCloud,
      ext: '.mp3',
      noteFr: 'Voix arabe standard officielle Google Cloud (WaveNet / Chirp 3 HD), très stable pour la pédagogie.',
    },
    {
      id: 'azure-tts',
      label: 'Azure Neural TTS (SSML)',
      provider: 'Microsoft Azure Speech',
      voice: process.env.AZURE_ARABIC_VOICE || 'ar-SA-ZariyahNeural',
      paramsLabel: 'SSML rate -12% · 24kHz-96k -> trim doux + -19.5 dB RMS · MP3 128 kbps',
      requiresEnv: ['AZURE_SPEECH_KEY', 'AZURE_SPEECH_REGION'],
      isReadyEnv: () => Boolean(process.env.AZURE_SPEECH_KEY && process.env.AZURE_SPEECH_REGION),
      synth: synthesizeAzure,
      ext: '.mp3',
      noteFr: 'API officielle Azure avec SSML complet et droits commerciaux explicites.',
    },
    {
      id: 'elevenlabs',
      label: 'ElevenLabs Multilingual v2',
      provider: 'ElevenLabs API',
      voice: process.env.ELEVENLABS_VOICE_ID || 'Multilingual v2',
      paramsLabel: 'stability 0.72 · speed 0.9 · 44.1kHz -> trim doux + -19.5 dB RMS · MP3 128 kbps',
      requiresEnv: ['ELEVENLABS_API_KEY'],
      isReadyEnv: () => Boolean(process.env.ELEVENLABS_API_KEY),
      synth: synthesizeElevenLabs,
      ext: '.mp3',
      noteFr: 'Synthèse très expressive et naturelle (attention à bien vérifier les diacritiques sur syllabes isolées).',
    },
  ];

  for (const ce of cloudEngines) {
    let count = 0;
    let errMsg = '';
    const hasKeys = ce.isReadyEnv();

    for (const item of POC_ITEMS) {
      const relFile = path.posix.join('audio-poc', ce.id, `${item.id}.mp3`);
      const absFile = path.resolve(ROOT_DIR, 'public', relFile);
      if (shouldGenerate(ce.id) && (forceAll || !fs.existsSync(absFile)) && hasKeys) {
        const tmpRaw = `${absFile}.raw${ce.ext}`;
        try {
          await ce.synth(item, tmpRaw);
          optimizeAudioWithFfmpeg(tmpRaw, absFile);
          if (fs.existsSync(tmpRaw)) fs.unlinkSync(tmpRaw);
        } catch (err) {
          errMsg = err instanceof Error ? err.message : String(err);
          if (fs.existsSync(tmpRaw)) fs.unlinkSync(tmpRaw);
        }
      }
      if (fs.existsSync(absFile)) {
        registerSample(item.id, ce.id, relFile, absFile);
        count++;
      }
    }

    engines.push({
      id: ce.id,
      label: ce.label,
      provider: ce.provider,
      voice: ce.voice,
      paramsLabel: ce.paramsLabel,
      requiresEnv: ce.requiresEnv,
      status:
        count === POC_ITEMS.length
          ? 'ready'
          : count > 0
          ? 'partial'
          : !hasKeys
          ? 'missing_api_key'
          : 'error',
      noteFr: !hasKeys
        ? `${ce.noteFr} Non généré ici : variable(s) ${ce.requiresEnv.join(' + ')} absente(s).`
        : errMsg
        ? `${ce.noteFr} (Erreur : ${errMsg})`
        : ce.noteFr,
    });
  }

  const pocManifest: PocManifest = {
    generatedAt: new Date().toISOString(),
    items: POC_ITEMS,
    engines,
    samples,
  };

  fs.writeFileSync(POC_MANIFEST_PATH, JSON.stringify(pocManifest, null, 2) + '\n', 'utf8');

  console.log('\n=== Bilan génération POC comparatif ===');
  for (const e of engines) {
    const engineSamples = Object.values(samples).filter((s) => s.engineId === e.id);
    console.log(`- ${e.id.padEnd(16)} [${e.status.padEnd(15)}] ${engineSamples.length}/${POC_ITEMS.length} fichiers`);
  }
}

main().catch((err) => {
  console.error('Erreur POC audio:', err);
  process.exit(1);
});

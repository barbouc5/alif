import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  clearClientServerDynamicCache,
  closeAllActiveAlifLiveSessions,
  generateDynamicAlifAudio,
  generateDynamicAlifLiveWord,
  generateDynamicAlifSvg,
  getAlifLiveHealth,
  selectDynamicAlifWord,
} from './scripts/alifLiveService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// speechMetadata and speechConfig require apiVersion: "v1beta"
const ttsAi = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const evalAi = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const MAX_CACHE_ENTRIES = 350;
const ttsCache = new Map<string, Buffer>();
const DISK_CACHE_DIR = path.join(os.tmpdir(), 'alif_compagnie_tts_cache');
try {
  fs.mkdirSync(DISK_CACHE_DIR, { recursive: true });
} catch {
  // Ignore disk cache dir creation errors
}

function cacheFilePath(key: string): string {
  const hash = crypto.createHash('sha1').update(key).digest('hex');
  return path.join(DISK_CACHE_DIR, `${hash}.wav`);
}

function getCachedAudio(key: string): Buffer | undefined {
  const existing = ttsCache.get(key);
  if (existing) {
    ttsCache.delete(key);
    ttsCache.set(key, existing);
    return existing;
  }

  try {
    const filePath = cacheFilePath(key);
    if (fs.existsSync(filePath)) {
      const buf = fs.readFileSync(filePath);
      if (buf.byteLength > 44) {
        setCachedAudio(key, buf, false);
        return buf;
      }
    }
  } catch {
    // Ignore disk read errors
  }

  return undefined;
}

function setCachedAudio(key: string, audio: Buffer, writeDisk = true): void {
  if (ttsCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = ttsCache.keys().next().value;
    if (oldestKey) ttsCache.delete(oldestKey);
  }
  ttsCache.set(key, audio);

  if (writeDisk) {
    try {
      fs.writeFileSync(cacheFilePath(key), audio);
    } catch {
      // Ignore disk write errors
    }
  }
}

const ARABIC_CHAR_REGEX = /[\u0600-\u06FF]/;
let quotaCooldownUntil = 0;

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('quota');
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
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // PCM format
  header.writeUInt16LE(1, 22); // Mono
  header.writeUInt32LE(24000, 24); // 24kHz sample rate
  header.writeUInt32LE(24000 * 2, 28); // Byte rate
  header.writeUInt16LE(2, 32); // Block align
  header.writeUInt16LE(16, 34); // Bits per sample
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(dataSize, 40);
  return Buffer.concat([header, raw]);
}

async function generateTtsWithModel(
  model: string,
  text: string,
  stylePrompt: string
): Promise<Buffer | null> {
  if (!ttsAi) return null;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 9500);

  try {
    const response = await ttsAi.models.generateContent({
      model,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text,
              speechMetadata: {
                style: stylePrompt,
              },
            },
          ],
        },
      ],
      config: {
        abortSignal: controller.signal,
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: 'Kore' },
          },
        },
      },
    });

    const base64Audio =
      response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) return null;
    return ensureWavBuffer(Buffer.from(base64Audio, 'base64'));
  } finally {
    clearTimeout(timeoutId);
  }
}

async function handleTtsRequest(
  rawText: unknown,
  styleKind: unknown,
  res: Response
): Promise<void> {
  if (typeof rawText !== 'string') {
    res.status(400).json({ error: 'Le texte arabe est requis.' });
    return;
  }

  const text = rawText.trim();
  if (text.length === 0 || text.length > 120 || !ARABIC_CHAR_REGEX.test(text)) {
    res.status(400).json({ error: 'Texte arabe invalide.' });
    return;
  }

  const validKind =
    styleKind === 'letter' || styleKind === 'vowel' || styleKind === 'word'
      ? styleKind
      : 'word';

  const cacheKey = `${validKind}:${text}`;
  const cached = getCachedAudio(cacheKey);
  if (cached) {
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Cache-Control', 'public, max-age=604800');
    res.send(cached);
    return;
  }

  if (!ttsAi) {
    res.status(503).json({
      error: 'Clé GEMINI_API_KEY absente sur le serveur.',
    });
    return;
  }

  if (Date.now() < quotaCooldownUntil) {
    res.status(429).json({
      error: 'Quota vocal temporairement atteint.',
    });
    return;
  }

  const stylePrompt =
    validKind === 'letter'
      ? 'Warm, cheerful native Modern Standard Arabic teacher for children. Pronounce only this Arabic letter name slowly and clearly in pure Arabic.'
      : validKind === 'vowel'
      ? 'Warm, cheerful native Modern Standard Arabic teacher for children. Pronounce only this single Arabic syllable with its exact short vowel clearly and slowly in pure Arabic.'
      : 'Warm, cheerful native Modern Standard Arabic teacher for children. Pronounce only this Arabic word clearly and naturally in pure Modern Standard Arabic.';

  const modelsToTry = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'];
  let lastError: unknown = null;

  for (const model of modelsToTry) {
    try {
      const wavBuffer = await generateTtsWithModel(model, text, stylePrompt);
      if (wavBuffer && wavBuffer.byteLength > 44) {
        setCachedAudio(cacheKey, wavBuffer);
        res.setHeader('Content-Type', 'audio/wav');
        res.setHeader('Cache-Control', 'public, max-age=604800');
        res.send(wavBuffer);
        return;
      }
    } catch (err) {
      lastError = err;
      if (!isQuotaError(err)) {
        break;
      }
    }
  }

  if (isQuotaError(lastError)) {
    quotaCooldownUntil = Date.now() + 15_000;
    res.status(429).json({
      error: 'Quota vocal temporairement atteint.',
    });
    return;
  }

  const msg = lastError instanceof Error ? lastError.message : String(lastError || 'unknown');
  console.error('Erreur TTS Gemini:', msg);
  res.status(502).json({
    error: 'Impossible de générer la prononciation arabe.',
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/tts', async (req: Request, res: Response) => {
    await handleTtsRequest(req.query.text, req.query.style, res);
  });

  app.post('/api/tts', async (req: Request, res: Response) => {
    await handleTtsRequest(req.body?.text, req.body?.style, res);
  });

  // Alif dynamic resource services (word selection, SVG outline, Kore audio, scoped cache clear)
  app.get('/api/alif-live/health', (_req: Request, res: Response) => {
    res.json(getAlifLiveHealth());
  });

  app.post('/api/alif-live/close', (req: Request, res: Response) => {
    const clientId = req.header('x-alif-client-id');
    res.json(closeAllActiveAlifLiveSessions(clientId || undefined));
  });

  app.post('/api/alif-live/cache/clear', (req: Request, res: Response) => {
    const clientId = req.header('x-alif-client-id');
    res.json(clearClientServerDynamicCache(clientId));
  });

  app.post('/api/alif-live/select-word', async (req: Request, res: Response) => {
    try {
      const result = await selectDynamicAlifWord({
        letterId: req.body?.letterId,
        excludeWords: req.body?.excludeWords,
        purpose: req.body?.purpose,
        maxBaseLetters: req.body?.maxBaseLetters,
      });
      res.json(result);
    } catch (err) {
      const status =
        typeof (err as { statusCode?: unknown })?.statusCode === 'number'
          ? ((err as { statusCode: number }).statusCode)
          : 502;
      const message =
        err instanceof Error ? err.message : 'Service Gemini Live indisponible.';
      console.error('[AlifLive:select-word]', status, message);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/alif-live/svg', async (req: Request, res: Response) => {
    try {
      const result = await generateDynamicAlifSvg({
        arabicWord: req.body?.arabicWord,
        french: req.body?.french,
        clientId: req.header('x-alif-client-id'),
      });
      res.json(result);
    } catch (err) {
      const status =
        typeof (err as { statusCode?: unknown })?.statusCode === 'number'
          ? ((err as { statusCode: number }).statusCode)
          : 502;
      const message =
        err instanceof Error ? err.message : 'Génération SVG indisponible.';
      console.error('[AlifLive:svg]', status, message);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/alif-live/audio', async (req: Request, res: Response) => {
    try {
      const result = await generateDynamicAlifAudio({
        arabicWord: req.body?.arabicWord,
        clientId: req.header('x-alif-client-id'),
      });
      res.json(result);
    } catch (err) {
      const status =
        typeof (err as { statusCode?: unknown })?.statusCode === 'number'
          ? ((err as { statusCode: number }).statusCode)
          : 502;
      const message =
        err instanceof Error ? err.message : 'Synthèse Kore Live indisponible.';
      console.error('[AlifLive:audio]', status, message);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/alif-live/word', async (req: Request, res: Response) => {
    try {
      const result = await generateDynamicAlifLiveWord({
        letterId: req.body?.letterId,
        excludeWords: req.body?.excludeWords,
        purpose: req.body?.purpose,
        maxBaseLetters: req.body?.maxBaseLetters,
        skipCache: req.body?.skipCache === true,
        clientId: req.header('x-alif-client-id'),
      });
      res.json(result);
    } catch (err) {
      const status =
        typeof (err as { statusCode?: unknown })?.statusCode === 'number'
          ? ((err as { statusCode: number }).statusCode)
          : 502;
      const message =
        err instanceof Error ? err.message : 'Service Gemini Live indisponible.';
      console.error('[AlifLive]', status, message);
      res.status(status).json({ error: message });
    }
  });

  if (!isProd) {
    app.get('/api/dev/probe-kore', async (_req: Request, res: Response) => {
      try {
        const { probeGeminiTtsModels } = await import('./scripts/batchKoreGenerator.ts');
        const result = await probeGeminiTtsModels();
        res.json(result);
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
      }
    });

    app.post('/api/dev/generate-kore-batch', async (req: Request, res: Response) => {
      try {
        const { generateGroupedKorePack } = await import('./scripts/batchKoreGenerator.ts');
        const maxItemsPerRequest =
          typeof req.body?.maxItemsPerRequest === 'number'
            ? req.body.maxItemsPerRequest
            : undefined;
        const preferredModel =
          typeof req.body?.preferredModel === 'string'
            ? req.body.preferredModel
            : undefined;
        const report = await generateGroupedKorePack({
          maxItemsPerRequest,
          preferredModel,
        });
        res.status(report.success ? 200 : 502).json(report);
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
      }
    });
  }

  // In-memory transient pronunciation evaluator (audio is never stored on disk)
  app.post('/api/evaluate-pronunciation', async (req: Request, res: Response) => {
    const { audioBase64, mimeType, letter, arabicName, nameFr, phonetic } = req.body || {};

    if (
      typeof audioBase64 !== 'string' ||
      audioBase64.length < 32 ||
      audioBase64.length > 3_500_000 ||
      typeof letter !== 'string' ||
      typeof arabicName !== 'string' ||
      typeof nameFr !== 'string'
    ) {
      res.status(400).json({ error: 'Données audio ou lettre invalides.' });
      return;
    }

    if (!evalAi) {
      res.status(503).json({ error: 'Service d’analyse vocale indisponible.' });
      return;
    }

    const safeMime =
      typeof mimeType === 'string' && /^audio\/[a-z0-9.+-]+/i.test(mimeType)
        ? mimeType.split(';')[0].trim()
        : 'audio/webm';

    try {
      const prompt = [
        `Tu es un professeur bienveillant de langue arabe pour enfants.`,
        `Écoute attentivement l'enregistrement audio d'un élève (souvent une voix d'enfant).`,
        `La lettre arabe attendue est : "${letter}" (nom arabe : "${arabicName}", nom français : "${nameFr}", son : "[${phonetic || ''}]").`,
        `L'élève peut prononcer le nom complet de la lettre (ex: "${arabicName}") ou bien son son isolé (ex: "${phonetic || nameFr}").`,
        `Règles d'évaluation strictes et justes :`,
        `- Réponds status = "uncertain" si l'audio ne contient que du silence, un souffle, un bruit de fond ou un son trop bref/incompréhensible pour juger.`,
        `- Réponds status = "correct" si l'élève prononce la lettre attendue de façon reconnaissable (sois tolérant sur l'accent ou l'articulation d'un jeune enfant tant que c'est bien cette lettre).`,
        `- Réponds status = "incorrect" si l'élève prononce clairement une autre lettre ou un autre mot.`,
        `- Ne conserve aucune donnée et réponds uniquement en JSON français simple pour un enfant.`,
      ].join('\n');

      const evalModels = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'] as const;
      let lastEvalError: unknown = null;

      for (const model of evalModels) {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 11000);

        try {
          const response = await evalAi.models.generateContent({
            model,
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    inlineData: {
                      mimeType: safeMime,
                      data: audioBase64,
                    },
                  },
                  { text: prompt },
                ],
              },
            ],
            config: {
              abortSignal: controller.signal,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  status: {
                    type: Type.STRING,
                    description: 'Exactement "correct", "incorrect", ou "uncertain".',
                  },
                  heardSummary: {
                    type: Type.STRING,
                    description: 'Courte phrase bienveillante en français résumant ce qui a été entendu.',
                  },
                  tipFr: {
                    type: Type.STRING,
                    description: 'Court conseil simple pour aider l’enfant si besoin.',
                  },
                },
                required: ['status', 'heardSummary', 'tipFr'],
              },
            },
          });

          const raw = (response.text ?? '{}').trim();
          const parsed = JSON.parse(raw) as {
            status?: string;
            heardSummary?: string;
            tipFr?: string;
          };

          const normalizedStatus =
            parsed.status === 'correct' || parsed.status === 'incorrect' || parsed.status === 'uncertain'
              ? parsed.status
              : 'uncertain';

          res.json({
            status: normalizedStatus,
            heardSummary:
              typeof parsed.heardSummary === 'string' && parsed.heardSummary.trim()
                ? parsed.heardSummary.trim()
                : '',
            tipFr:
              typeof parsed.tipFr === 'string' && parsed.tipFr.trim()
                ? parsed.tipFr.trim()
                : '',
            modelUsed: model,
          });
          return;
        } catch (modelErr) {
          lastEvalError = modelErr;
          if (isQuotaError(modelErr)) {
            break;
          }
        } finally {
          clearTimeout(timeoutId);
        }
      }

      throw lastEvalError;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err || 'unknown');
      if (isQuotaError(err)) {
        res.status(429).json({ error: 'Limite temporaire d’analyse vocale atteinte.' });
        return;
      }
      console.error('Erreur analyse vocale:', msg);
      res.status(502).json({ error: 'Impossible d’analyser l’audio pour le moment.' });
    }
  });

  const audioExportDir = path.resolve(__dirname, 'public/audio-export');
  app.use('/audio-export', express.static(audioExportDir));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build introuvable.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Serveur Alif & MBA prêt sur http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Échec du démarrage du serveur:', err);
  process.exit(1);
});

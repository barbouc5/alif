import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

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
  const timeoutId = setTimeout(() => controller.abort(), 5500);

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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16kb' }));

  app.post('/api/tts', async (req, res) => {
    const rawText = req.body?.text;
    const styleKind = req.body?.style;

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
      res.setHeader('Cache-Control', 'public, max-age=86400');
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
          res.setHeader('Cache-Control', 'public, max-age=86400');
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
      quotaCooldownUntil = Date.now() + 30_000;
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
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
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
    console.log(`Serveur Alif & Compagnie prêt sur http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Échec du démarrage du serveur:', err);
  process.exit(1);
});

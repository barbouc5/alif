import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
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

const MAX_CACHE_ENTRIES = 250;
const ttsCache = new Map<string, Buffer>();

function getCachedAudio(key: string): Buffer | undefined {
  const existing = ttsCache.get(key);
  if (!existing) return undefined;
  // Refresh LRU order
  ttsCache.delete(key);
  ttsCache.set(key, existing);
  return existing;
}

function setCachedAudio(key: string, audio: Buffer): void {
  if (ttsCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = ttsCache.keys().next().value;
    if (oldestKey) ttsCache.delete(oldestKey);
  }
  ttsCache.set(key, audio);
}

const ARABIC_CHAR_REGEX = /[\u0600-\u06FF]/;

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

    const stylePrompt =
      validKind === 'letter'
        ? 'Warm, cheerful native Modern Standard Arabic teacher for children. Pronounce only this Arabic letter name slowly and clearly in pure Arabic.'
        : validKind === 'vowel'
        ? 'Warm, cheerful native Modern Standard Arabic teacher for children. Pronounce only this single Arabic syllable with its exact short vowel clearly and slowly in pure Arabic.'
        : 'Warm, cheerful native Modern Standard Arabic teacher for children. Pronounce only this Arabic word clearly and naturally in pure Modern Standard Arabic.';

    try {
      const response = await ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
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

      if (!base64Audio) {
        res.status(502).json({ error: 'Aucune donnée audio renvoyée par le service vocal.' });
        return;
      }

      const wavBuffer = Buffer.from(base64Audio, 'base64');
      setCachedAudio(cacheKey, wavBuffer);

      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(wavBuffer);
    } catch (err) {
      console.error('Erreur TTS Gemini:', err);
      res.status(502).json({ error: 'Impossible de générer la prononciation arabe.' });
    }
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

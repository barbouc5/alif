import fs from 'node:fs';
import { GoogleGenAI, Modality, ThinkingLevel, Type } from '@google/genai';
import { ARABIC_LETTERS, ArabicLetter } from '../src/data/arabicCurriculum';
import {
  ALLOWED_ANIMAL_SHAPES,
  ALLOWED_PICTOGRAM_IDS,
  ALLOWED_STORY_IDS,
  AlifVisualKind,
  getLocalMp3WordsForLetter,
  normalizeArabicKey,
  parseVisualToken,
  validateDynamicArabicWord,
} from '../src/utils/alifWordBank';

const LIVE_MODEL = 'gemini-4-live';
const WORD_MODEL = 'gemini-4-hydrogen';
const LIVE_VOICE = 'Kore';
const LIVE_TIMEOUT_MS = 11_000;
const WORD_TIMEOUT_MS = 5_000;
const MAX_SERVER_CACHE = 48;

export interface LiveWordResponse {
  arabicWord: string;
  french: string;
  visual: AlifVisualKind;
  audioBase64: string;
  mimeType: 'audio/wav';
  audioByteLength: number;
  model: string;
  voice: string;
  cached: boolean;
  latencyMs: number;
  textMs: number;
  liveAudioMs: number;
}

interface CachedServerLiveWord {
  key: string;
  letterId: string;
  normalizedArabic: string;
  arabicWord: string;
  french: string;
  visual: AlifVisualKind;
  wavBuffer: Buffer;
}

interface ActiveLiveHandle {
  abort: () => void;
}

const serverLiveCache = new Map<string, CachedServerLiveWord>();
const activeLiveHandles = new Set<ActiveLiveHandle>();
let liveCooldownUntil = 0;

function resolveServerApiKey(): string | null {
  const direct = process.env.GEMINI_API_KEY?.trim();
  if (direct) return direct;

  const keyFile = process.env.GEMINI_API_KEY_FILE?.trim();
  if (keyFile) {
    try {
      const fromFile = fs.readFileSync(keyFile, 'utf8').trim();
      if (fromFile) return fromFile;
    } catch {
      // Ignore unreadable optional key file
    }
  }
  return null;
}

const SERVER_API_KEY = resolveServerApiKey();

// Dedicated module-scope Live client (apiVersion: "v1beta" required for Live API)
const liveAi = SERVER_API_KEY
  ? new GoogleGenAI({
      apiKey: SERVER_API_KEY,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const wordAi = SERVER_API_KEY
  ? new GoogleGenAI({
      apiKey: SERVER_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

function isQuotaOrRateError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('quota');
}

function wrapPcm24kAsWav(pcmChunks: Buffer[]): Buffer {
  const raw = Buffer.concat(pcmChunks);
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

function findCachedWord(
  letterId: string,
  excludeNormalized: Set<string>
): CachedServerLiveWord | null {
  const candidates: CachedServerLiveWord[] = [];
  for (const item of serverLiveCache.values()) {
    if (item.letterId === letterId && !excludeNormalized.has(item.normalizedArabic)) {
      candidates.push(item);
    }
  }
  if (candidates.length === 0) return null;
  const picked = candidates[Math.floor(Math.random() * candidates.length)];
  // Refresh LRU recency
  serverLiveCache.delete(picked.key);
  serverLiveCache.set(picked.key, picked);
  return picked;
}

function storeCachedWord(entry: CachedServerLiveWord): void {
  if (serverLiveCache.has(entry.key)) {
    serverLiveCache.delete(entry.key);
  }
  while (serverLiveCache.size >= MAX_SERVER_CACHE) {
    const oldestKey = serverLiveCache.keys().next().value;
    if (!oldestKey) break;
    serverLiveCache.delete(oldestKey);
  }
  serverLiveCache.set(entry.key, entry);
}

const ALLOWED_VISUAL_TOKENS_LIST = [
  ...ALLOWED_STORY_IDS.map((id) => `story:${id}`),
  ...ALLOWED_PICTOGRAM_IDS.map((id) => `pictogram:${id}`),
  ...ALLOWED_ANIMAL_SHAPES.map((id) => `animal:${id}`),
];

const WORD_MODELS = [WORD_MODEL, 'gemini-3.8-flash-lite'] as const;

async function generateValidatedWordCandidate(
  letter: ArabicLetter,
  excludeWords: string[],
  excludeNormalized: Set<string>
): Promise<{ arabicWord: string; french: string; visual: AlifVisualKind }> {
  if (!wordAi) {
    throw new Error('Clé GEMINI_API_KEY absente sur le serveur.');
  }

  const avoidSample = excludeWords.slice(-24).join('، ');
  let lastReason = 'Réponse vide';

  for (const modelName of WORD_MODELS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), WORD_TIMEOUT_MS);

    try {
      const prompt = [
        `Tu es un enseignant d'arabe standard moderne (الفصحى) pour enfants de 5 à 8 ans.`,
        `Propose UN SEUL nom commun arabe simple, concret, positif et familier pour un enfant, contenant obligatoirement la lettre "${letter.letter}" (${letter.nameFr}) au début, au milieu ou à la fin du mot.`,
        `Contraintes strictes :`,
        `- Un seul mot en arabe standard moderne (sans article ال, sans espace, sans ponctuation, sans chiffres).`,
        `- Entièrement vocalisé avec ses voyelles courtes (harakat : فَتْحَة، كَسْرَة، ضَمَّة، سُكُون، شَدَّة).`,
        `- Choisis un mot qui correspond à l'une des illustrations locales disponibles ci-dessous pour que l'image soit parfaitement cohérente avec le mot.`,
        avoidSample ? `- NE propose AUCUN de ces mots déjà vus : ${avoidSample}.` : '',
        `Illustrations locales autorisées (visualToken) : ${ALLOWED_VISUAL_TOKENS_LIST.join(', ')}.`,
      ]
        .filter(Boolean)
        .join('\n');

      const config: Record<string, unknown> = {
        abortSignal: controller.signal,
        temperature: 0.9,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            arabicWord: {
              type: Type.STRING,
              description:
                'Un seul nom commun arabe simple entièrement vocalisé (avec harakat) contenant la lettre cible.',
            },
            french: {
              type: Type.STRING,
              description: 'Traduction française courte (1 à 2 mots, ex: Maison, Canard, Lait).',
            },
            visualToken: {
              type: Type.STRING,
              description: 'Identifiant exact choisi dans la liste des illustrations locales autorisées.',
            },
          },
          required: ['arabicWord', 'french', 'visualToken'],
        },
      };

      if (modelName === WORD_MODEL) {
        config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
      }

      const response = await wordAi.models.generateContent({
        model: modelName,
        contents: prompt,
        config,
      });

      const raw = (response.text ?? '{}').trim();
      const parsed = JSON.parse(raw) as {
        arabicWord?: unknown;
        french?: unknown;
        visualToken?: unknown;
      };

      const validation = validateDynamicArabicWord(
        parsed.arabicWord,
        parsed.french,
        letter.letter,
        excludeNormalized
      );

      if (validation.valid) {
        return {
          arabicWord: validation.arabicWord,
          french: validation.french,
          visual: parseVisualToken(parsed.visualToken, letter.illustrationId),
        };
      }

      lastReason = validation.reason;
    } catch (err) {
      lastReason = err instanceof Error ? err.message : String(err);
    } finally {
      clearTimeout(timer);
    }
  }

  // Resilient fallback if text models hit temporary 503 high demand:
  // pick an unseen validated Arabic word from our local bank and still pronounce it via Gemini Live Kore!
  const localCandidates = getLocalMp3WordsForLetter(letter, null).filter(
    (w) => !excludeNormalized.has(normalizeArabicKey(w.arabicWord))
  );
  if (localCandidates.length > 0) {
    const picked = localCandidates[Math.floor(Math.random() * localCandidates.length)];
    return {
      arabicWord: picked.arabicWord,
      french: picked.french,
      visual: picked.visual,
    };
  }

  throw new Error(`Validation du mot dynamique échouée (${lastReason}).`);
}

/**
 * Pronounces one exact validated Modern Standard Arabic word using real Gemini Live (`gemini-4-live`)
 * with voice `Kore` (24 kHz PCM audio wrapped into WAV).
 * Always closes the Live session cleanly in `finally` or immediately on abort.
 */
async function synthesizeWordWithGeminiLiveKore(arabicWord: string): Promise<Buffer> {
  if (!liveAi) {
    throw new Error('Client Gemini Live indisponible.');
  }

  return new Promise<Buffer>((resolve, reject) => {
    const pcmChunks: Buffer[] = [];
    let settled = false;
    let sessionRef: { close?: () => void } | null = null;

    const cleanup = () => {
      clearTimeout(timer);
      activeLiveHandles.delete(handle);
      if (sessionRef) {
        try {
          sessionRef.close?.();
        } catch {
          // Ignore double-close errors
        }
        sessionRef = null;
      }
    };

    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    const succeed = () => {
      if (settled) return;
      settled = true;
      cleanup();
      const totalPcmBytes = pcmChunks.reduce((acc, c) => acc + c.byteLength, 0);
      if (totalPcmBytes < 3200) {
        reject(new Error('Audio Gemini Live vide ou trop court.'));
        return;
      }
      resolve(wrapPcm24kAsWav(pcmChunks));
    };

    const handle: ActiveLiveHandle = {
      abort: () => fail(new Error('Session Gemini Live interrompue.')),
    };
    activeLiveHandles.add(handle);

    const timer = setTimeout(() => {
      fail(new Error('Délai dépassé pour Gemini Live.'));
    }, LIVE_TIMEOUT_MS);

    liveAi.live
      .connect({
        model: LIVE_MODEL,
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: LIVE_VOICE },
            },
          },
          systemInstruction: {
            parts: [
              {
                text:
                  'You are Kore, a warm, gentle native Modern Standard Arabic (Fusha) teacher for children aged 5 to 8. Pronounce ONLY the single vocalized Arabic word sent by the user, once, slowly and clearly in pure Modern Standard Arabic. Never speak French or English, and never add greetings or extra words.',
              },
            ],
          },
        },
        callbacks: {
          onopen: () => {
            // Session open; sendClientContent is invoked once connect() resolves with session
          },
          onmessage: (message) => {
            if (settled) return;
            const parts = message.serverContent?.modelTurn?.parts;
            if (Array.isArray(parts)) {
              for (const part of parts) {
                const data = part.inlineData?.data;
                if (typeof data === 'string' && data.length > 0) {
                  pcmChunks.push(Buffer.from(data, 'base64'));
                }
              }
            }
            if (message.serverContent?.turnComplete || message.serverContent?.generationComplete) {
              succeed();
            }
          },
          onerror: (event) => {
            const detail =
              event && typeof event === 'object' && 'message' in event
                ? String((event as { message?: unknown }).message)
                : 'Erreur WebSocket Gemini Live';
            fail(new Error(detail));
          },
          onclose: () => {
            if (!settled) {
              const totalPcmBytes = pcmChunks.reduce((acc, c) => acc + c.byteLength, 0);
              if (totalPcmBytes >= 3200) {
                succeed();
              } else {
                fail(new Error('Connexion Gemini Live fermée avant la fin de l’audio.'));
              }
            }
          },
        },
      })
      .then((session) => {
        if (settled) {
          try {
            session.close();
          } catch {
            // Ignore
          }
          return;
        }
        sessionRef = session;
        session.sendClientContent({
          turns: [
            {
              role: 'user',
              parts: [
                {
                  text: `انطقي هذه الكلمة العربية الفصحى فقط مرة واحدة بوضوح: ${arabicWord}`,
                },
              ],
            },
          ],
          turnComplete: true,
        });
      })
      .catch((err) => {
        fail(err instanceof Error ? err : new Error(String(err)));
      });
  });
}

export function getAlifLiveHealth(): {
  configured: boolean;
  model: string;
  voice: string;
  cooldownActive: boolean;
  cachedWords: number;
  activeSessions: number;
} {
  return {
    configured: Boolean(liveAi && wordAi),
    model: LIVE_MODEL,
    voice: LIVE_VOICE,
    cooldownActive: Date.now() < liveCooldownUntil,
    cachedWords: serverLiveCache.size,
    activeSessions: activeLiveHandles.size,
  };
}

export function closeAllActiveAlifLiveSessions(): { closed: number } {
  const handles = Array.from(activeLiveHandles);
  for (const h of handles) {
    h.abort();
  }
  return { closed: handles.length };
}

export async function generateDynamicAlifLiveWord(params: {
  letterId: unknown;
  excludeWords?: unknown;
  skipCache?: boolean;
}): Promise<LiveWordResponse> {
  const startedAt = Date.now();

  if (typeof params.letterId !== 'string') {
    const err = new Error('Identifiant de lettre invalide.');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }

  const cleanLetterId = params.letterId.trim();
  const letter = ARABIC_LETTERS.find((l) => l.id === cleanLetterId);
  if (!letter) {
    const err = new Error('Lettre arabe inconnue.');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }

  const excludeWords: string[] = Array.isArray(params.excludeWords)
    ? params.excludeWords
        .filter((w): w is string => typeof w === 'string' && w.trim().length > 0 && w.length <= 40)
        .slice(0, 60)
    : [];

  const excludeNormalized = new Set<string>(excludeWords.map((w) => normalizeArabicKey(w)));

  // 1. Check bounded server cache first (reduces latency & API quota)
  if (!params.skipCache) {
    const cached = findCachedWord(letter.id, excludeNormalized);
    if (cached) {
      return {
        arabicWord: cached.arabicWord,
        french: cached.french,
        visual: cached.visual,
        audioBase64: cached.wavBuffer.toString('base64'),
        mimeType: 'audio/wav',
        audioByteLength: cached.wavBuffer.byteLength,
        model: LIVE_MODEL,
        voice: LIVE_VOICE,
        cached: true,
        latencyMs: Math.max(1, Date.now() - startedAt),
        textMs: 0,
        liveAudioMs: 0,
      };
    }
  }

  if (!liveAi || !wordAi) {
    const err = new Error('Clé GEMINI_API_KEY absente sur le serveur.');
    (err as Error & { statusCode?: number }).statusCode = 503;
    throw err;
  }

  if (Date.now() < liveCooldownUntil) {
    const err = new Error('Service Gemini Live temporairement en pause.');
    (err as Error & { statusCode?: number }).statusCode = 429;
    throw err;
  }

  try {
    const textStart = Date.now();
    const candidate = await generateValidatedWordCandidate(letter, excludeWords, excludeNormalized);
    const textMs = Date.now() - textStart;

    const audioStart = Date.now();
    const wavBuffer = await synthesizeWordWithGeminiLiveKore(candidate.arabicWord);
    const liveAudioMs = Date.now() - audioStart;

    const normalizedArabic = normalizeArabicKey(candidate.arabicWord);
    storeCachedWord({
      key: `${letter.id}:${normalizedArabic}`,
      letterId: letter.id,
      normalizedArabic,
      arabicWord: candidate.arabicWord,
      french: candidate.french,
      visual: candidate.visual,
      wavBuffer,
    });

    return {
      arabicWord: candidate.arabicWord,
      french: candidate.french,
      visual: candidate.visual,
      audioBase64: wavBuffer.toString('base64'),
      mimeType: 'audio/wav',
      audioByteLength: wavBuffer.byteLength,
      model: LIVE_MODEL,
      voice: LIVE_VOICE,
      cached: false,
      latencyMs: Date.now() - startedAt,
      textMs,
      liveAudioMs,
    };
  } catch (err) {
    if (isQuotaOrRateError(err)) {
      liveCooldownUntil = Date.now() + 20_000;
      const quotaErr = new Error('Quota Gemini Live temporairement atteint.');
      (quotaErr as Error & { statusCode?: number }).statusCode = 429;
      throw quotaErr;
    }
    throw err;
  }
}

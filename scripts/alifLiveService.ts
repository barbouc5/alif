import fs from 'node:fs';
import { GoogleGenAI, Modality, ThinkingLevel, Type } from '@google/genai';
import { ARABIC_LETTERS, type ArabicLetter } from '../src/data/arabicCurriculum.ts';
import {
  ALLOWED_ANIMAL_SHAPES,
  ALLOWED_PICTOGRAM_IDS,
  ALLOWED_STORY_IDS,
  type AlifVisualKind,
  extractBaseArabicLetters,
  getLocalMp3WordsForLetter,
  normalizeArabicKey,
  parseVisualToken,
  validateDynamicArabicWord,
} from '../src/utils/alifWordBank.ts';
import {
  type DottedOutlineGeometry,
  sanitizeDynamicOutline,
} from '../src/utils/drawingOutlineShapes.ts';
import { normalizeAudioText } from '../src/utils/audioInventory.ts';

const LIVE_MODEL = 'gemini-4-live';
const WORD_MODEL = 'gemini-4-hydrogen';
const WORD_MODELS = [WORD_MODEL, 'gemini-3.1-flash-lite'] as const;
const LIVE_VOICE = 'Kore';
const LIVE_TIMEOUT_MS = 12_000;
const WORD_TIMEOUT_MS = 9_000;
const SVG_TIMEOUT_MS = 14_000;

const MAX_CLIENTS_TRACKED = 64;
const MAX_WORDS_PER_CLIENT = 48;
const MAX_SVGS_PER_CLIENT = 48;
const MAX_AUDIOS_PER_CLIENT = 36;

export type LiveWordPurpose = 'vocabulary' | 'drawing' | 'slate' | 'builder';

export interface SelectedDynamicWordResponse {
  arabicWord: string;
  french: string;
  suggestedVisualToken: string;
  visual: AlifVisualKind;
  hasExactStaticVisual: boolean;
  latencyMs: number;
}

export interface DynamicSvgResponse {
  arabicWord: string;
  french: string;
  outline: DottedOutlineGeometry;
  cached: boolean;
  latencyMs: number;
}

export interface DynamicAudioResponse {
  arabicWord: string;
  audioBase64: string;
  mimeType: 'audio/wav';
  audioByteLength: number;
  model: string;
  voice: string;
  cached: boolean;
  latencyMs: number;
}

export interface LiveWordResponse {
  arabicWord: string;
  french: string;
  visual: AlifVisualKind;
  customOutline?: DottedOutlineGeometry;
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
  customOutline?: DottedOutlineGeometry;
  wavBuffer: Buffer;
}

interface ClientRuntimeCache {
  words: Map<string, CachedServerLiveWord>;
  svgs: Map<string, DottedOutlineGeometry>;
  audios: Map<string, Buffer>;
}

interface ActiveLiveHandle {
  clientId: string;
  abort: () => void;
}

// Per-installation isolated in-memory runtime caches (NEVER written to static directories)
const runtimeCacheByClient = new Map<string, ClientRuntimeCache>();
const activeLiveHandles = new Set<ActiveLiveHandle>();
const inFlightSvgByKey = new Map<string, Promise<DottedOutlineGeometry>>();
const inFlightAudioByKey = new Map<string, Promise<Buffer>>();
let liveCooldownUntil = 0;

function sanitizeClientId(raw: unknown): string {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (/^[a-zA-Z0-9_-]{8,64}$/.test(trimmed)) {
      return trimmed;
    }
  }
  return 'default_client';
}

function getClientCache(clientId: string): ClientRuntimeCache {
  const safeId = sanitizeClientId(clientId);
  let bucket = runtimeCacheByClient.get(safeId);
  if (bucket) {
    // Refresh LRU order across clients
    runtimeCacheByClient.delete(safeId);
    runtimeCacheByClient.set(safeId, bucket);
    return bucket;
  }
  while (runtimeCacheByClient.size >= MAX_CLIENTS_TRACKED) {
    const oldestClient = runtimeCacheByClient.keys().next().value;
    if (!oldestClient) break;
    runtimeCacheByClient.delete(oldestClient);
  }
  bucket = {
    words: new Map(),
    svgs: new Map(),
    audios: new Map(),
  };
  runtimeCacheByClient.set(safeId, bucket);
  return bucket;
}

function lruPut<T>(map: Map<string, T>, key: string, value: T, maxSize: number): void {
  if (map.has(key)) {
    map.delete(key);
  }
  while (map.size >= maxSize) {
    const oldest = map.keys().next().value;
    if (!oldest) break;
    map.delete(oldest);
  }
  map.set(key, value);
}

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

const ALLOWED_VISUAL_TOKENS_LIST = [
  ...ALLOWED_STORY_IDS.map((id) => `story:${id}`),
  ...ALLOWED_PICTOGRAM_IDS.map((id) => `pictogram:${id}`),
  ...ALLOWED_ANIMAL_SHAPES.map((id) => `animal:${id}`),
];
const ALLOWED_VISUAL_TOKENS_SET = new Set<string>(ALLOWED_VISUAL_TOKENS_LIST);

function parseLetterInput(letterId: unknown): ArabicLetter {
  if (typeof letterId !== 'string') {
    const err = new Error('Identifiant de lettre invalide.');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }
  const letter = ARABIC_LETTERS.find((l) => l.id === letterId.trim());
  if (!letter) {
    const err = new Error('Lettre arabe inconnue.');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }
  return letter;
}

function parsePurpose(raw: unknown): LiveWordPurpose {
  if (raw === 'drawing' || raw === 'slate' || raw === 'builder') return raw;
  return 'vocabulary';
}

function parseMaxBaseLetters(raw: unknown): number | undefined {
  if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 3 && raw <= 10) {
    return raw;
  }
  return undefined;
}

function parseExcludeWords(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((w): w is string => typeof w === 'string' && w.trim().length > 0 && w.length <= 40)
    .slice(0, 60);
}

/**
 * Selects a concrete Arabic word for a letter WITHOUT restricting vocabulary to static
 * illustrations or static MP3s. Indicates `visualToken` if an exact built-in static icon matches,
 * otherwise `"custom"` so the client's resource resolver can check local cache / generate SVG.
 */
async function generateValidatedWordOnly(
  letter: ArabicLetter,
  excludeWords: string[],
  excludeNormalized: Set<string>,
  purpose: LiveWordPurpose,
  maxBaseLetters?: number
): Promise<{
  arabicWord: string;
  french: string;
  suggestedVisualToken: string;
  visual: AlifVisualKind;
  hasExactStaticVisual: boolean;
}> {
  if (!wordAi) {
    throw new Error('Clé GEMINI_API_KEY absente sur le serveur.');
  }

  const avoidSample = excludeWords.slice(-28).join('، ');
  let lastReason = 'Réponse vide';

  const purposeInstruction =
    purpose === 'drawing'
      ? `Choisis un objet concret, un fruit, un véhicule, un jouet, un animal ou un élément de la nature très simple et reconnaissable à dessiner par un enfant de 5 à 8 ans.`
      : purpose === 'builder'
      ? `Choisis un mot court de 3 à ${maxBaseLetters ?? 5} lettres arabes de base, concret et simple à recomposer lettre par lettre.`
      : purpose === 'slate'
      ? `Choisis un mot concret simple et courant (3 à 6 lettres) où la lettre "${letter.letter}" est bien reconnaissable.`
      : `Choisis un nom commun concret, varié, positif et familier pour un enfant de 5 à 8 ans.`;

  for (const modelName of WORD_MODELS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), WORD_TIMEOUT_MS);

    try {
      const prompt = [
        `Tu es un enseignant d'arabe standard moderne (الفصحى) pour enfants de 5 à 8 ans.`,
        `Propose UN SEUL nom commun arabe concret contenant obligatoirement la lettre "${letter.letter}" (${letter.nameFr}) au début, au milieu ou à la fin du mot.`,
        purposeInstruction,
        `Contraintes strictes :`,
        `- Un seul mot en arabe standard moderne (sans article ال, sans espace, sans ponctuation, sans chiffres).`,
        `- Entièrement vocalisé avec ses voyelles courtes (harakat : فَتْحَة، كَسْرَة، ضَمَّة، سُكُون، شَدَّة).`,
        `- Ne te limite PAS aux illustrations locales : privilégie la variété et propose librement de nouveaux mots concrets du quotidien (fruits, véhicules, objets, nature, métiers, jouets, animaux...).`,
        `- Si le mot choisi correspond EXACTEMENT à l'un des identifiants locaux listés ci-dessous, mets cet identifiant dans visualToken. Sinon mets "custom".`,
        avoidSample ? `- NE propose AUCUN de ces mots déjà vus : ${avoidSample}.` : '',
        `Illustrations locales disponibles : ${ALLOWED_VISUAL_TOKENS_LIST.join(', ')}.`,
      ]
        .filter(Boolean)
        .join('\n');

      const config: Record<string, unknown> = {
        abortSignal: controller.signal,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            arabicWord: {
              type: Type.STRING,
              description:
                'Un seul nom commun arabe concret entièrement vocalisé (avec harakat) contenant la lettre cible.',
            },
            french: {
              type: Type.STRING,
              description: 'Traduction française courte (1 à 2 mots, ex: Pastèque, Fusée, Ballon).',
            },
            visualToken: {
              type: Type.STRING,
              description:
                'Identifiant exact de la liste locale si correspondance exacte, sinon "custom".',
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
        if (typeof maxBaseLetters === 'number') {
          const baseLen = extractBaseArabicLetters(validation.arabicWord).length;
          if (baseLen < 3 || baseLen > maxBaseLetters) {
            lastReason = 'Longueur hors limite';
            continue;
          }
        }

        const rawToken = typeof parsed.visualToken === 'string' ? parsed.visualToken.trim() : '';
        const hasExactStaticVisual = ALLOWED_VISUAL_TOKENS_SET.has(rawToken);
        return {
          arabicWord: validation.arabicWord,
          french: validation.french,
          suggestedVisualToken: hasExactStaticVisual ? rawToken : 'custom',
          visual: parseVisualToken(parsed.visualToken, letter.illustrationId),
          hasExactStaticVisual,
        };
      }

      lastReason = validation.reason;
    } catch (err) {
      lastReason = err instanceof Error ? err.message : String(err);
    } finally {
      clearTimeout(timer);
    }
  }

  // Resilient fallback if text models hit temporary 503/429 high demand
  const localCandidates = getLocalMp3WordsForLetter(letter, null).filter((w) => {
    if (excludeNormalized.has(normalizeArabicKey(w.arabicWord))) return false;
    if (typeof maxBaseLetters === 'number') {
      const len = extractBaseArabicLetters(w.arabicWord).length;
      if (len < 3 || len > maxBaseLetters) return false;
    }
    return true;
  });
  if (localCandidates.length > 0) {
    const picked = localCandidates[Math.floor(Math.random() * localCandidates.length)];
    const token = `${picked.visual.type}:${picked.visual.id}`;
    return {
      arabicWord: picked.arabicWord,
      french: picked.french,
      suggestedVisualToken: token,
      visual: picked.visual,
      hasExactStaticVisual: ALLOWED_VISUAL_TOKENS_SET.has(token),
    };
  }

  throw new Error(`Validation du mot dynamique échouée (${lastReason}).`);
}

/**
 * Generates ONLY a lightweight, XSS-safe vector SVG outline geometry (`paths`, `circles`, `ellipses`)
 * for a single concrete Arabic/French word in `viewBox="0 0 210 297"`.
 */
async function generateSvgOutlineWithGemini(
  arabicWord: string,
  french: string
): Promise<DottedOutlineGeometry> {
  if (!wordAi) {
    throw new Error('Clé GEMINI_API_KEY absente sur le serveur.');
  }

  let lastReason = 'Contour SVG invalide';

  for (let i = 0; i < WORD_MODELS.length; i += 1) {
    const modelName = WORD_MODELS[i];
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), SVG_TIMEOUT_MS);

    try {
      const prompt = [
        `Tu es un illustrateur jeunesse minimaliste pour enfants de 5 à 8 ans.`,
        `Crée un dessin vectoriel TRÈS SIMPLE et immédiatement reconnaissable pour le mot "${french}" (arabe : "${arabicWord}").`,
        `Règles strictes :`,
        `- Le dessin est composé de 3 à 8 formes géométriques propres, style coloriage/pointillés pour enfant.`,
        `- Coordonnées obligatoires dans le cadre viewBox 0 0 210 297, bien centré entre x=35..175 et y=65..245.`,
        `- Commandes SVG path autorisées UNIQUEMENT : M, L, H, V, C, S, Q, T, A, Z et nombres.`,
        `- Aucun texte, aucune balise HTML/SVG, aucun script, aucun lien externe.`,
      ].join('\n');

      const config: Record<string, unknown> = {
        abortSignal: controller.signal,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            paths: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '2 à 7 chemins SVG simples (M, L, Q, C, Z) dans x:35..175, y:65..245.',
            },
            circles: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  cx: { type: Type.NUMBER },
                  cy: { type: Type.NUMBER },
                  r: { type: Type.NUMBER },
                },
                required: ['cx', 'cy', 'r'],
              },
            },
            ellipses: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  cx: { type: Type.NUMBER },
                  cy: { type: Type.NUMBER },
                  rx: { type: Type.NUMBER },
                  ry: { type: Type.NUMBER },
                },
                required: ['cx', 'cy', 'rx', 'ry'],
              },
            },
          },
          required: ['paths'],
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

      const parsed = JSON.parse((response.text ?? '{}').trim());
      const sanitized = sanitizeDynamicOutline(parsed);
      if (sanitized) {
        return sanitized;
      }
      lastReason = 'Géométrie SVG rejetée par la validation sécuritaire';
    } catch (err) {
      lastReason = err instanceof Error ? err.message : String(err);
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error(`Génération du contour SVG échouée (${lastReason}).`);
}

/**
 * Pronounces one exact validated Modern Standard Arabic word using real Gemini Live (`gemini-4-live`)
 * with voice `Kore` (24 kHz PCM audio wrapped into WAV).
 * Always closes the Live session cleanly in `finally` or immediately on abort.
 */
async function synthesizeWordWithGeminiLiveKore(
  arabicWord: string,
  clientId: string
): Promise<Buffer> {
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
      clientId,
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
          onopen: () => {},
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

// --- Public Service Endpoints ---

export function getAlifLiveHealth(): {
  configured: boolean;
  model: string;
  voice: string;
  cooldownActive: boolean;
  cachedWords: number;
  activeSessions: number;
} {
  let cachedWords = 0;
  for (const bucket of runtimeCacheByClient.values()) {
    cachedWords += bucket.words.size + bucket.audios.size;
  }
  return {
    configured: Boolean(liveAi && wordAi),
    model: LIVE_MODEL,
    voice: LIVE_VOICE,
    cooldownActive: Date.now() < liveCooldownUntil,
    cachedWords,
    activeSessions: activeLiveHandles.size,
  };
}

export function closeAllActiveAlifLiveSessions(clientId?: string): { closed: number } {
  const safeClient = clientId ? sanitizeClientId(clientId) : null;
  const handles = Array.from(activeLiveHandles).filter(
    (h) => !safeClient || h.clientId === safeClient
  );
  for (const h of handles) {
    h.abort();
  }
  return { closed: handles.length };
}

/**
 * Clears ONLY the runtime dynamic cache belonging to the requesting installation (`clientId`).
 * Never affects other installations and never touches any static build-time file.
 */
export function clearClientServerDynamicCache(clientId: unknown): {
  clearedWords: number;
  clearedSvgs: number;
  clearedAudios: number;
  closedSessions: number;
} {
  const safeId = sanitizeClientId(clientId);
  const { closed } = closeAllActiveAlifLiveSessions(safeId);
  const bucket = runtimeCacheByClient.get(safeId);
  if (!bucket) {
    return { clearedWords: 0, clearedSvgs: 0, clearedAudios: 0, closedSessions: closed };
  }
  const counts = {
    clearedWords: bucket.words.size,
    clearedSvgs: bucket.svgs.size,
    clearedAudios: bucket.audios.size,
    closedSessions: closed,
  };
  bucket.words.clear();
  bucket.svgs.clear();
  bucket.audios.clear();
  runtimeCacheByClient.delete(safeId);
  return counts;
}

/**
 * Endpoint 1: Word-only random dynamic selection (unrestricted vocabulary).
 * Allows the client to resolve SVG and Audio locally first (Static -> Cache -> Generate).
 */
export async function selectDynamicAlifWord(params: {
  letterId: unknown;
  excludeWords?: unknown;
  purpose?: unknown;
  maxBaseLetters?: unknown;
}): Promise<SelectedDynamicWordResponse> {
  const startedAt = Date.now();
  const letter = parseLetterInput(params.letterId);
  const purpose = parsePurpose(params.purpose);
  const maxBaseLetters = parseMaxBaseLetters(params.maxBaseLetters);
  const excludeWords = parseExcludeWords(params.excludeWords);
  const excludeNormalized = new Set<string>(excludeWords.map((w) => normalizeArabicKey(w)));

  if (!wordAi) {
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
    const candidate = await generateValidatedWordOnly(
      letter,
      excludeWords,
      excludeNormalized,
      purpose,
      maxBaseLetters
    );
    return {
      ...candidate,
      latencyMs: Date.now() - startedAt,
    };
  } catch (err) {
    if (isQuotaOrRateError(err)) {
      liveCooldownUntil = Date.now() + 20_000;
      const quotaErr = new Error('Quota Gemini temporairement atteint.');
      (quotaErr as Error & { statusCode?: number }).statusCode = 429;
      throw quotaErr;
    }
    throw err;
  }
}

/**
 * Endpoint 2: On-the-fly sanitized SVG outline generation for a single word.
 */
export async function generateDynamicAlifSvg(params: {
  arabicWord: unknown;
  french: unknown;
  clientId?: unknown;
}): Promise<DynamicSvgResponse> {
  const startedAt = Date.now();
  if (typeof params.arabicWord !== 'string' || typeof params.french !== 'string') {
    const err = new Error('Paramètres mot arabe et traduction requis.');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }
  const cleanAr = normalizeAudioText(params.arabicWord);
  const cleanFr = params.french.trim();
  const normKey = normalizeArabicKey(cleanAr);
  if (!normKey || cleanAr.length > 40 || cleanFr.length < 1 || cleanFr.length > 40) {
    const err = new Error('Mot invalide pour génération SVG.');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }

  const safeClient = sanitizeClientId(params.clientId);
  const bucket = getClientCache(safeClient);
  const cached = bucket.svgs.get(normKey);
  if (cached) {
    lruPut(bucket.svgs, normKey, cached, MAX_SVGS_PER_CLIENT);
    return {
      arabicWord: cleanAr,
      french: cleanFr,
      outline: cached,
      cached: true,
      latencyMs: Math.max(1, Date.now() - startedAt),
    };
  }

  if (!wordAi) {
    const err = new Error('Clé GEMINI_API_KEY absente sur le serveur.');
    (err as Error & { statusCode?: number }).statusCode = 503;
    throw err;
  }

  const dedupKey = `svg:${normKey}`;
  let promise = inFlightSvgByKey.get(dedupKey);
  if (!promise) {
    promise = generateSvgOutlineWithGemini(cleanAr, cleanFr).finally(() => {
      inFlightSvgByKey.delete(dedupKey);
    });
    inFlightSvgByKey.set(dedupKey, promise);
  }

  try {
    const outline = await promise;
    lruPut(bucket.svgs, normKey, outline, MAX_SVGS_PER_CLIENT);
    return {
      arabicWord: cleanAr,
      french: cleanFr,
      outline,
      cached: false,
      latencyMs: Date.now() - startedAt,
    };
  } catch (err) {
    if (isQuotaOrRateError(err)) {
      liveCooldownUntil = Date.now() + 20_000;
      const quotaErr = new Error('Quota Gemini temporairement atteint.');
      (quotaErr as Error & { statusCode?: number }).statusCode = 429;
      throw quotaErr;
    }
    throw err;
  }
}

/**
 * Endpoint 3: On-the-fly Gemini Live Kore audio generation for a single validated Arabic word.
 */
export async function generateDynamicAlifAudio(params: {
  arabicWord: unknown;
  clientId?: unknown;
}): Promise<DynamicAudioResponse> {
  const startedAt = Date.now();
  if (typeof params.arabicWord !== 'string') {
    const err = new Error('Mot arabe requis.');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }
  const cleanAr = normalizeAudioText(params.arabicWord);
  if (
    !cleanAr ||
    cleanAr.length > 40 ||
    !/^[\u0621-\u064A\u064B-\u065F\u0670]+$/.test(cleanAr)
  ) {
    const err = new Error('Mot arabe invalide pour la synthèse vocale.');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }

  const safeClient = sanitizeClientId(params.clientId);
  const bucket = getClientCache(safeClient);
  const audioKey = `ar:word:${cleanAr}`;
  const cached = bucket.audios.get(audioKey);
  if (cached && cached.byteLength > 44) {
    lruPut(bucket.audios, audioKey, cached, MAX_AUDIOS_PER_CLIENT);
    return {
      arabicWord: cleanAr,
      audioBase64: cached.toString('base64'),
      mimeType: 'audio/wav',
      audioByteLength: cached.byteLength,
      model: LIVE_MODEL,
      voice: LIVE_VOICE,
      cached: true,
      latencyMs: Math.max(1, Date.now() - startedAt),
    };
  }

  if (!liveAi) {
    const err = new Error('Clé GEMINI_API_KEY absente sur le serveur.');
    (err as Error & { statusCode?: number }).statusCode = 503;
    throw err;
  }

  if (Date.now() < liveCooldownUntil) {
    const err = new Error('Service Gemini Live temporairement en pause.');
    (err as Error & { statusCode?: number }).statusCode = 429;
    throw err;
  }

  let promise = inFlightAudioByKey.get(audioKey);
  if (!promise) {
    promise = synthesizeWordWithGeminiLiveKore(cleanAr, safeClient).finally(() => {
      inFlightAudioByKey.delete(audioKey);
    });
    inFlightAudioByKey.set(audioKey, promise);
  }

  try {
    const wavBuffer = await promise;
    lruPut(bucket.audios, audioKey, wavBuffer, MAX_AUDIOS_PER_CLIENT);
    return {
      arabicWord: cleanAr,
      audioBase64: wavBuffer.toString('base64'),
      mimeType: 'audio/wav',
      audioByteLength: wavBuffer.byteLength,
      model: LIVE_MODEL,
      voice: LIVE_VOICE,
      cached: false,
      latencyMs: Date.now() - startedAt,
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

/**
 * Backward-compatible combined endpoint (`/api/alif-live/word`):
 * Selects a word and generates missing SVG/audio in one call.
 */
export async function generateDynamicAlifLiveWord(params: {
  letterId: unknown;
  excludeWords?: unknown;
  purpose?: unknown;
  maxBaseLetters?: unknown;
  skipCache?: boolean;
  clientId?: unknown;
}): Promise<LiveWordResponse> {
  const startedAt = Date.now();
  const letter = parseLetterInput(params.letterId);
  const purpose = parsePurpose(params.purpose);
  const maxBaseLetters = parseMaxBaseLetters(params.maxBaseLetters);
  const excludeWords = parseExcludeWords(params.excludeWords);
  const excludeNormalized = new Set<string>(excludeWords.map((w) => normalizeArabicKey(w)));
  const safeClient = sanitizeClientId(params.clientId);
  const bucket = getClientCache(safeClient);

  if (!params.skipCache) {
    for (const item of bucket.words.values()) {
      if (item.letterId !== letter.id || excludeNormalized.has(item.normalizedArabic)) continue;
      if (typeof maxBaseLetters === 'number') {
        const len = extractBaseArabicLetters(item.arabicWord).length;
        if (len < 3 || len > maxBaseLetters) continue;
      }
      lruPut(bucket.words, item.key, item, MAX_WORDS_PER_CLIENT);
      return {
        arabicWord: item.arabicWord,
        french: item.french,
        visual: item.visual,
        ...(item.customOutline ? { customOutline: item.customOutline } : {}),
        audioBase64: item.wavBuffer.toString('base64'),
        mimeType: 'audio/wav',
        audioByteLength: item.wavBuffer.byteLength,
        model: LIVE_MODEL,
        voice: LIVE_VOICE,
        cached: true,
        latencyMs: Math.max(1, Date.now() - startedAt),
        textMs: 0,
        liveAudioMs: 0,
      };
    }
  }

  const textStart = Date.now();
  const selected = await selectDynamicAlifWord({
    letterId: letter.id,
    excludeWords,
    purpose,
    maxBaseLetters,
  });
  const textMs = Date.now() - textStart;

  const audioStart = Date.now();
  const [svgResp, audioResp] = await Promise.all([
    !selected.hasExactStaticVisual
      ? generateDynamicAlifSvg({
          arabicWord: selected.arabicWord,
          french: selected.french,
          clientId: safeClient,
        }).catch(() => null)
      : Promise.resolve(null),
    generateDynamicAlifAudio({
      arabicWord: selected.arabicWord,
      clientId: safeClient,
    }),
  ]);
  const liveAudioMs = Date.now() - audioStart;

  const wavBuffer = Buffer.from(audioResp.audioBase64, 'base64');
  const normalizedArabic = normalizeArabicKey(selected.arabicWord);
  const key = `${letter.id}:${normalizedArabic}`;
  lruPut(
    bucket.words,
    key,
    {
      key,
      letterId: letter.id,
      normalizedArabic,
      arabicWord: selected.arabicWord,
      french: selected.french,
      visual: selected.visual,
      ...(svgResp?.outline ? { customOutline: svgResp.outline } : {}),
      wavBuffer,
    },
    MAX_WORDS_PER_CLIENT
  );

  return {
    arabicWord: selected.arabicWord,
    french: selected.french,
    visual: selected.visual,
    ...(svgResp?.outline ? { customOutline: svgResp.outline } : {}),
    audioBase64: audioResp.audioBase64,
    mimeType: 'audio/wav',
    audioByteLength: wavBuffer.byteLength,
    model: LIVE_MODEL,
    voice: LIVE_VOICE,
    cached: false,
    latencyMs: Date.now() - startedAt,
    textMs,
    liveAudioMs,
  };
}

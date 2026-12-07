import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import {
  AI,
  GoogleAIBackend,
  LiveSession,
  ResponseModality,
  SchemaType,
  getAI,
  getGenerativeModel,
  getLiveGenerativeModel,
} from 'firebase/ai';
import { ArabicLetter } from '../data/arabicCurriculum';
import {
  ALLOWED_ANIMAL_SHAPES,
  ALLOWED_PICTOGRAM_IDS,
  ALLOWED_STORY_IDS,
  AlifVisualKind,
  extractBaseArabicLetters,
  parseVisualToken,
  validateDynamicArabicWord,
} from './alifWordBank';
import { DottedOutlineGeometry, sanitizeDynamicOutline } from './drawingOutlineShapes';

/**
 * Client-side Firebase AI Logic service (GoogleAIBackend — Gemini Developer API Free Tier).
 *
 * Enables Gemini Live (Kore voice), dynamic Arabic word selection, and dynamic SVG outline
 * generation directly from both the Web app and the standalone Android/Capacitor APK
 * without requiring any custom backend server or embedding a secret GEMINI_API_KEY.
 *
 * Strictly uses only public Firebase Web App config (`VITE_FIREBASE_*`) on a Spark (free)
 * Firebase project. Never transmits personal data or child microphone recordings.
 */

export type FirebaseLiveWordPurpose = 'vocabulary' | 'drawing' | 'slate' | 'builder';

export interface FirebaseSelectedWord {
  arabicWord: string;
  french: string;
  suggestedVisualToken: string;
  visual: AlifVisualKind;
  hasExactStaticVisual: boolean;
}

export interface FirebaseGeneratedAudio {
  audioBase64: string;
  mimeType: string;
  voice: string;
}

interface FirebasePublicConfig {
  apiKey: string;
  authDomain?: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
}

const DEFAULT_TEXT_MODELS = ['gemini-2.5-flash', 'gemini-2.5-flash-lite'] as const;
const DEFAULT_LIVE_AUDIO_MODELS = [
  'gemini-2.5-flash-native-audio-preview-12-2025',
  'gemini-2.5-flash-native-audio-preview-09-2025',
  'gemini-live-2.5-flash-preview',
] as const;
const DEFAULT_TTS_FALLBACK_MODEL = 'gemini-2.5-flash-preview-tts';
const LIVE_VOICE_NAME = 'Kore';

const ALLOWED_VISUAL_TOKENS_LIST: string[] = [
  ...ALLOWED_ANIMAL_SHAPES.map((id) => `animal:${id}`),
  ...ALLOWED_PICTOGRAM_IDS.map((id) => `pictogram:${id}`),
  ...ALLOWED_STORY_IDS.map((id) => `story:${id}`),
];
const ALLOWED_VISUAL_TOKENS_SET = new Set<string>(ALLOWED_VISUAL_TOKENS_LIST);

let cachedAiInstance: AI | null = null;
const activeLiveSessions = new Set<LiveSession>();

function readEnv(key: string): string {
  try {
    const env = (import.meta as unknown as { env?: Record<string, unknown> })?.env;
    const raw = env?.[key];
    return typeof raw === 'string' ? raw.trim() : '';
  } catch {
    return '';
  }
}

function isPlaceholder(value: string): boolean {
  if (!value) return true;
  const lower = value.toLowerCase();
  return (
    lower.startsWith('your_') ||
    lower.startsWith('my_') ||
    lower.includes('placeholder') ||
    lower.includes('replace_me')
  );
}

function getFirebasePublicConfig(): FirebasePublicConfig | null {
  const apiKey = readEnv('VITE_FIREBASE_API_KEY');
  const projectId = readEnv('VITE_FIREBASE_PROJECT_ID');
  const appId = readEnv('VITE_FIREBASE_APP_ID');

  if (isPlaceholder(apiKey) || isPlaceholder(projectId) || isPlaceholder(appId)) {
    return null;
  }

  const authDomain = readEnv('VITE_FIREBASE_AUTH_DOMAIN') || `${projectId}.firebaseapp.com`;
  const storageBucket = readEnv('VITE_FIREBASE_STORAGE_BUCKET') || undefined;
  const messagingSenderId = readEnv('VITE_FIREBASE_MESSAGING_SENDER_ID') || undefined;

  return {
    apiKey,
    authDomain,
    projectId,
    ...(storageBucket ? { storageBucket } : {}),
    ...(messagingSenderId ? { messagingSenderId } : {}),
    appId,
  };
}

export function isFirebaseAiConfigured(): boolean {
  return getFirebasePublicConfig() !== null;
}

function getOrCreateFirebaseAi(): AI {
  if (cachedAiInstance) return cachedAiInstance;

  const config = getFirebasePublicConfig();
  if (!config) {
    throw new Error('Firebase AI Logic non configuré.');
  }

  let app: FirebaseApp;
  const existingApps = getApps();
  if (existingApps.length > 0) {
    app = getApp();
  } else {
    app = initializeApp(config);
  }

  cachedAiInstance = getAI(app, { backend: new GoogleAIBackend() });
  return cachedAiInstance;
}

function getTextModelCandidates(): string[] {
  const custom = readEnv('VITE_FIREBASE_AI_TEXT_MODEL');
  if (custom && !isPlaceholder(custom)) {
    return [custom, ...DEFAULT_TEXT_MODELS.filter((m) => m !== custom)];
  }
  return [...DEFAULT_TEXT_MODELS];
}

function getLiveAudioModelCandidates(): string[] {
  const custom = readEnv('VITE_FIREBASE_AI_LIVE_MODEL');
  if (custom && !isPlaceholder(custom)) {
    return [custom, ...DEFAULT_LIVE_AUDIO_MODELS.filter((m) => m !== custom)];
  }
  return [...DEFAULT_LIVE_AUDIO_MODELS];
}

export function isQuotaOrRateLimitError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return (
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    /quota|rate.?limit/i.test(msg)
  );
}

/**
 * Immediately closes all active client-side Firebase Gemini Live WebSocket sessions.
 */
export function closeAllFirebaseLiveSessions(): void {
  for (const session of Array.from(activeLiveSessions)) {
    activeLiveSessions.delete(session);
    try {
      void session.close().catch(() => {});
    } catch {
      // Ignore already closed session
    }
  }
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  const CHUNK_SIZE = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    const slice = bytes.subarray(i, Math.min(i + CHUNK_SIZE, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function concatUint8Arrays(chunks: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const c of chunks) total += c.byteLength;
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return merged;
}

function writeAscii(view: DataView, offset: number, str: string): void {
  for (let i = 0; i < str.length; i += 1) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

/**
 * Wraps raw 16-bit mono PCM (24 kHz default) into a standard RIFF/WAVE file
 * directly playable in browser & Android WebView `<audio>` elements.
 */
function ensureWavBytes(raw: Uint8Array, sampleRate = 24000): Uint8Array {
  if (
    raw.byteLength >= 4 &&
    raw[0] === 0x52 && // R
    raw[1] === 0x49 && // I
    raw[2] === 0x46 && // F
    raw[3] === 0x46 // F
  ) {
    return raw;
  }

  const dataSize = raw.byteLength;
  const wav = new Uint8Array(44 + dataSize);
  const view = new DataView(wav.buffer);

  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // Byte rate
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // Bits per sample
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  wav.set(raw, 44);
  return wav;
}

function parseSampleRateFromMime(mimeType: string | undefined): number {
  if (!mimeType) return 24000;
  const match = mimeType.match(/rate=(\d{4,6})/i);
  if (match) {
    const parsed = Number(match[1]);
    if (Number.isFinite(parsed) && parsed >= 8000 && parsed <= 48000) {
      return parsed;
    }
  }
  return 24000;
}

function withAbortSignal<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) {
    return Promise.reject(new DOMException('Aborted', 'AbortError'));
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new DOMException('Aborted', 'AbortError'));
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (val) => {
        signal.removeEventListener('abort', onAbort);
        resolve(val);
      },
      (err) => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      }
    );
  });
}

/**
 * Selects a new, child-safe vocalized Modern Standard Arabic word for the target letter
 * using Firebase AI Logic (`GoogleAIBackend`).
 */
export async function selectDynamicWordViaFirebaseAi(params: {
  letter: ArabicLetter;
  excludeWords: string[];
  excludeNormalized: Set<string>;
  purpose: FirebaseLiveWordPurpose;
  maxBaseLetters?: number;
  signal?: AbortSignal;
}): Promise<FirebaseSelectedWord> {
  const { letter, excludeWords, excludeNormalized, purpose, maxBaseLetters, signal } = params;
  const ai = getOrCreateFirebaseAi();
  const avoidSample = excludeWords.slice(-28).join('، ');

  const purposeInstruction =
    purpose === 'drawing'
      ? `Choisis un objet concret, un fruit, un véhicule, un jouet, un animal ou un élément de la nature très simple et reconnaissable à dessiner par un enfant de 5 à 8 ans.`
      : purpose === 'builder'
      ? `Choisis un mot court de 3 à ${maxBaseLetters ?? 5} lettres arabes de base, concret et simple à recomposer lettre par lettre.`
      : purpose === 'slate'
      ? `Choisis un mot concret simple et courant (3 à 6 lettres) où la lettre "${letter.letter}" est bien reconnaissable.`
      : `Choisis un nom commun concret, varié, positif et familier pour un enfant de 5 à 8 ans.`;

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

  let lastErr: unknown = new Error('Réponse vide');

  for (const modelName of getTextModelCandidates()) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    try {
      const model = getGenerativeModel(ai, {
        model: modelName,
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: SchemaType.OBJECT,
            properties: {
              arabicWord: {
                type: SchemaType.STRING,
                description:
                  'Un seul nom commun arabe concret entièrement vocalisé (avec harakat) contenant la lettre cible.',
              },
              french: {
                type: SchemaType.STRING,
                description: 'Traduction française courte (1 à 2 mots, ex: Pastèque, Fusée, Ballon).',
              },
              visualToken: {
                type: SchemaType.STRING,
                description:
                  'Identifiant exact de la liste locale si correspondance exacte, sinon "custom".',
              },
            },
            required: ['arabicWord', 'french', 'visualToken'],
          },
        },
      });

      const result = await withAbortSignal(model.generateContent(prompt), signal);
      const raw = result.response.text().trim();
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

      if (!validation.valid) {
        lastErr = new Error(validation.reason);
        continue;
      }

      if (typeof maxBaseLetters === 'number') {
        const baseLen = extractBaseArabicLetters(validation.arabicWord).length;
        if (baseLen < 3 || baseLen > maxBaseLetters) {
          lastErr = new Error('Longueur de mot hors limite');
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
    } catch (err) {
      lastErr = err;
      if (isQuotaOrRateLimitError(err)) {
        throw err;
      }
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

/**
 * Generates an XSS-safe dotted vector SVG outline (`paths`, `circles`, `ellipses`)
 * in `viewBox="0 0 210 297"` via Firebase AI Logic.
 */
export async function generateDynamicSvgViaFirebaseAi(params: {
  arabicWord: string;
  french: string;
  signal?: AbortSignal;
}): Promise<DottedOutlineGeometry> {
  const { arabicWord, french, signal } = params;
  const ai = getOrCreateFirebaseAi();

  const prompt = [
    `Tu es un illustrateur jeunesse minimaliste pour enfants de 5 à 8 ans.`,
    `Crée un dessin vectoriel TRÈS SIMPLE et immédiatement reconnaissable pour le mot "${french}" (arabe : "${arabicWord}").`,
    `Règles strictes :`,
    `- Le dessin est composé de 3 à 8 formes géométriques propres, style coloriage/pointillés pour enfant.`,
    `- Coordonnées obligatoires dans le cadre viewBox 0 0 210 297, bien centré entre x=35..175 et y=65..245.`,
    `- Commandes SVG path autorisées UNIQUEMENT : M, L, H, V, C, S, Q, T, A, Z et nombres.`,
    `- Aucun texte, aucune balise HTML/SVG, aucun script, aucun lien externe.`,
  ].join('\n');

  let lastErr: unknown = new Error('Contour SVG invalide');

  for (const modelName of getTextModelCandidates()) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    try {
      const model = getGenerativeModel(ai, {
        model: modelName,
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: SchemaType.OBJECT,
            properties: {
              paths: {
                type: SchemaType.ARRAY,
                items: { type: SchemaType.STRING },
                description:
                  '2 à 7 chemins SVG simples (M, L, Q, C, Z) dans x:35..175, y:65..245.',
              },
              circles: {
                type: SchemaType.ARRAY,
                items: {
                  type: SchemaType.OBJECT,
                  properties: {
                    cx: { type: SchemaType.NUMBER },
                    cy: { type: SchemaType.NUMBER },
                    r: { type: SchemaType.NUMBER },
                  },
                  required: ['cx', 'cy', 'r'],
                },
              },
              ellipses: {
                type: SchemaType.ARRAY,
                items: {
                  type: SchemaType.OBJECT,
                  properties: {
                    cx: { type: SchemaType.NUMBER },
                    cy: { type: SchemaType.NUMBER },
                    rx: { type: SchemaType.NUMBER },
                    ry: { type: SchemaType.NUMBER },
                  },
                  required: ['cx', 'cy', 'rx', 'ry'],
                },
              },
            },
            required: ['paths'],
          },
        },
      });

      const result = await withAbortSignal(model.generateContent(prompt), signal);
      const parsed = JSON.parse(result.response.text().trim());
      const sanitized = sanitizeDynamicOutline(parsed);
      if (sanitized) {
        return sanitized;
      }
      lastErr = new Error('Géométrie SVG rejetée par la validation');
    } catch (err) {
      lastErr = err;
      if (isQuotaOrRateLimitError(err)) {
        throw err;
      }
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

async function synthesizeAudioWithLiveModel(
  ai: AI,
  modelName: string,
  arabicWord: string,
  signal?: AbortSignal
): Promise<FirebaseGeneratedAudio | null> {
  const liveModel = getLiveGenerativeModel(ai, {
    model: modelName,
    systemInstruction:
      'You are a warm, cheerful native Modern Standard Arabic teacher for young children. When given a single vocalized Arabic word, pronounce ONLY that exact Arabic word clearly, slowly, and naturally in pure Modern Standard Arabic. Do not add any introduction, explanation, translation, or extra words.',
    generationConfig: {
      responseModalities: [ResponseModality.AUDIO],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: {
            voiceName: LIVE_VOICE_NAME,
          },
        },
      },
    },
  });

  let session: LiveSession | null = null;
  const onAbort = () => {
    if (session) {
      activeLiveSessions.delete(session);
      try {
        void session.close().catch(() => {});
      } catch {
        // Ignore close error
      }
    }
  };

  if (signal) {
    if (signal.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    signal.addEventListener('abort', onAbort, { once: true });
  }

  try {
    session = await withAbortSignal(liveModel.connect(), signal);
    activeLiveSessions.add(session);

    await withAbortSignal(
      session.send(`Prononce uniquement ce mot arabe clairement : ${arabicWord}`, true),
      signal
    );

    const pcmChunks: Uint8Array[] = [];
    let detectedSampleRate = 24000;

    for await (const message of session.receive()) {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      if (message.type === 'serverContent') {
        const parts = message.modelTurn?.parts ?? [];
        for (const part of parts) {
          const inlineData = (
            part as { inlineData?: { data?: string; mimeType?: string } }
          ).inlineData;
          if (inlineData?.data) {
            detectedSampleRate = parseSampleRateFromMime(inlineData.mimeType);
            pcmChunks.push(base64ToUint8Array(inlineData.data));
          }
        }
        if (message.turnComplete) {
          break;
        }
      }
    }

    if (pcmChunks.length === 0) {
      return null;
    }

    const rawBytes = concatUint8Arrays(pcmChunks);
    if (rawBytes.byteLength < 400) {
      return null;
    }

    const wavBytes = ensureWavBytes(rawBytes, detectedSampleRate);
    return {
      audioBase64: uint8ArrayToBase64(wavBytes),
      mimeType: 'audio/wav',
      voice: LIVE_VOICE_NAME,
    };
  } finally {
    if (signal) {
      signal.removeEventListener('abort', onAbort);
    }
    if (session) {
      activeLiveSessions.delete(session);
      try {
        await session.close();
      } catch {
        // Ignore close errors
      }
    }
  }
}

async function synthesizeAudioWithTtsFallback(
  ai: AI,
  arabicWord: string,
  signal?: AbortSignal
): Promise<FirebaseGeneratedAudio | null> {
  const ttsModel = getGenerativeModel(ai, {
    model: DEFAULT_TTS_FALLBACK_MODEL,
    generationConfig: {
      responseModalities: [ResponseModality.AUDIO],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: {
            voiceName: LIVE_VOICE_NAME,
          },
        },
      },
    },
  });

  const result = await withAbortSignal(
    ttsModel.generateContent(
      `Warm, cheerful native Modern Standard Arabic teacher for children. Pronounce only this Arabic word clearly and naturally in pure Modern Standard Arabic: ${arabicWord}`
    ),
    signal
  );

  const parts = result.response.candidates?.[0]?.content?.parts ?? [];
  for (const part of parts) {
    const inlineData = (
      part as { inlineData?: { data?: string; mimeType?: string } }
    ).inlineData;
    if (inlineData?.data) {
      const sampleRate = parseSampleRateFromMime(inlineData.mimeType);
      const rawBytes = base64ToUint8Array(inlineData.data);
      if (rawBytes.byteLength < 400) continue;
      const wavBytes = ensureWavBytes(rawBytes, sampleRate);
      return {
        audioBase64: uint8ArrayToBase64(wavBytes),
        mimeType: 'audio/wav',
        voice: LIVE_VOICE_NAME,
      };
    }
  }

  return null;
}

/**
 * Generates pronunciation audio (Kore voice, WAV base64) via Firebase AI Logic
 * using Gemini Live API first, with automatic fallback to Gemini TTS model.
 */
export async function generateDynamicAudioViaFirebaseAi(params: {
  arabicWord: string;
  signal?: AbortSignal;
}): Promise<FirebaseGeneratedAudio | null> {
  const { arabicWord, signal } = params;
  const ai = getOrCreateFirebaseAi();
  let lastErr: unknown = null;

  for (const modelName of getLiveAudioModelCandidates()) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    try {
      const audio = await synthesizeAudioWithLiveModel(ai, modelName, arabicWord, signal);
      if (audio) return audio;
    } catch (err) {
      lastErr = err;
      if (isQuotaOrRateLimitError(err)) {
        throw err;
      }
    }
  }

  // Secondary fallback via generateContent AUDIO (TTS) if Live WebSocket is blocked on a network
  if (!signal?.aborted) {
    try {
      const ttsAudio = await synthesizeAudioWithTtsFallback(ai, arabicWord, signal);
      if (ttsAudio) return ttsAudio;
    } catch (err) {
      lastErr = err;
      if (isQuotaOrRateLimitError(err)) {
        throw err;
      }
    }
  }

  if (lastErr) {
    throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
  }
  return null;
}

/**
 * Verifies that Firebase AI Logic is configured and can initialize its client without
 * consuming a Free Tier API request.
 */
export function verifyFirebaseAiReady(): boolean {
  if (!isFirebaseAiConfigured()) return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  try {
    getOrCreateFirebaseAi();
    return true;
  } catch {
    return false;
  }
}

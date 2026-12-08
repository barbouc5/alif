import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import {
  AppCheck,
  CustomProvider,
  ReCaptchaEnterpriseProvider,
  ReCaptchaV3Provider,
  getToken as getAppCheckToken,
  initializeAppCheck,
} from 'firebase/app-check';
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
 * Client-side Firebase AI Logic service (GoogleAIBackend — Gemini Developer API Spark Free Tier)
 * with explicit Firebase App Check integration.
 *
 * Initialization order (mandatory):
 *   1. `initializeApp(publicWebConfig)`
 *   2. `initializeAppCheck(app, ...)` (before any Firebase AI Logic service is instantiated)
 *   3. `getAI(app, { backend: new GoogleAIBackend() })`
 *
 * Security & privacy guarantees:
 *   - Strictly uses public Firebase Web App config (`VITE_FIREBASE_*`) on Spark free tier.
 *   - Never embeds any permanent App Check debug token in source code, versioned files, or APKs.
 *   - Never prints API keys, reCAPTCHA secrets, or App Check token strings in diagnostic logs.
 *   - Never transmits personal data or child microphone recordings.
 */

export type FirebaseLiveWordPurpose = 'vocabulary' | 'drawing' | 'slate' | 'builder';

export type FirebaseErrorCategory =
  | 'auth'
  | 'quota'
  | 'model-unavailable'
  | 'network'
  | 'aborted'
  | 'unknown';

export type AppCheckMode =
  | 'unconfigured'
  | 'debug-only'
  | 'debug+recaptcha-v3'
  | 'debug+recaptcha-enterprise'
  | 'recaptcha-v3'
  | 'recaptcha-enterprise';

export type FirebaseDiagStage =
  | 'firebase-init'
  | 'appcheck-init'
  | 'appcheck-token'
  | 'gemini-text'
  | 'gemini-live-connect'
  | 'gemini-live-audio'
  | 'error-auth'
  | 'error-quota'
  | 'error-model'
  | 'error-network'
  | 'offline-fallback';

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

export interface FirebaseReadinessReport {
  ready: boolean;
  reason: string | null;
  category?: FirebaseErrorCategory;
  appCheckMode: AppCheckMode;
  appCheckTokenReady: boolean;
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
  'gemini-3.1-flash-live-preview',
  'gemini-live-2.5-flash-preview',
] as const;
const DEFAULT_TTS_FALLBACK_MODEL = 'gemini-2.5-flash-preview-tts';
const LIVE_VOICE_NAME = 'Kore';
const APPCHECK_TOKEN_TIMEOUT_MS = 5000;

const ALLOWED_VISUAL_TOKENS_LIST: string[] = [
  ...ALLOWED_ANIMAL_SHAPES.map((id) => `animal:${id}`),
  ...ALLOWED_PICTOGRAM_IDS.map((id) => `pictogram:${id}`),
  ...ALLOWED_STORY_IDS.map((id) => `story:${id}`),
];
const ALLOWED_VISUAL_TOKENS_SET = new Set<string>(ALLOWED_VISUAL_TOKENS_LIST);

let cachedFirebaseApp: FirebaseApp | null = null;
let cachedAppCheckInstance: AppCheck | null = null;
let cachedAppCheckMode: AppCheckMode = 'unconfigured';
let appCheckInitAttempted = false;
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

/**
 * Strips any potential API keys, JWTs, or UUID-like tokens before writing diagnostic logs.
 */
function sanitizeLogMessage(input: unknown): string {
  const raw = input instanceof Error ? input.message : String(input ?? '');
  return raw
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED_KEY]')
    .replace(/eyJ[0-9A-Za-z\-_]+\.[0-9A-Za-z\-_]+\.[0-9A-Za-z\-_]+/g, '[REDACTED_JWT]')
    .replace(
      /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi,
      '[REDACTED_TOKEN]'
    )
    .replace(/(key|token)=([^&\s]+)/gi, '$1=[REDACTED]');
}

function logFirebaseDiag(
  stage: FirebaseDiagStage,
  level: 'info' | 'warn' | 'error',
  message: string,
  meta?: Record<string, string | number | boolean | undefined>
): void {
  const prefix = `[AlifFirebase][${stage}] ${message}`;
  const cleanMeta = meta
    ? Object.fromEntries(
        Object.entries(meta).filter(([, value]) => value !== undefined)
      )
    : undefined;

  if (level === 'error') {
    if (cleanMeta && Object.keys(cleanMeta).length > 0) {
      console.error(prefix, cleanMeta);
    } else {
      console.error(prefix);
    }
    return;
  }

  if (level === 'warn') {
    if (cleanMeta && Object.keys(cleanMeta).length > 0) {
      console.warn(prefix, cleanMeta);
    } else {
      console.warn(prefix);
    }
    return;
  }

  if (cleanMeta && Object.keys(cleanMeta).length > 0) {
    console.info(prefix, cleanMeta);
  } else {
    console.info(prefix);
  }
}

export function logOfflineFallback(
  context: string,
  reason: string,
  category?: FirebaseErrorCategory
): void {
  logFirebaseDiag('offline-fallback', 'warn', `Basculement vers les MP3 hors ligne (${context})`, {
    reason,
    category,
  });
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

export function isAppCheckDebugModeRequested(): boolean {
  return readEnv('VITE_FIREBASE_APPCHECK_DEBUG').toLowerCase() === 'true';
}

export function getAppCheckMode(): AppCheckMode {
  return cachedAppCheckMode;
}

function getCurrentOriginForDiag(): string {
  try {
    if (typeof window !== 'undefined' && window.location?.origin) {
      return window.location.origin;
    }
  } catch {
    // Ignore restricted environments
  }
  return 'unknown';
}

function ensureFirebaseApp(): FirebaseApp {
  if (cachedFirebaseApp) return cachedFirebaseApp;

  const config = getFirebasePublicConfig();
  if (!config) {
    throw new Error('Firebase AI Logic non configuré.');
  }

  const existingApps = getApps();
  if (existingApps.length > 0) {
    cachedFirebaseApp = getApp();
    logFirebaseDiag('firebase-init', 'info', 'Instance Firebase existante réutilisée', {
      projectId: config.projectId,
      origin: getCurrentOriginForDiag(),
    });
  } else {
    cachedFirebaseApp = initializeApp(config);
    logFirebaseDiag('firebase-init', 'info', 'Application Firebase initialisée', {
      projectId: config.projectId,
      origin: getCurrentOriginForDiag(),
    });
  }

  return cachedFirebaseApp;
}

/**
 * Initializes Firebase App Check strictly BEFORE `getAI(...)` and any Firebase AI Logic request.
 *
 * - Production Web: `ReCaptchaEnterpriseProvider` or `ReCaptchaV3Provider` using site keys from
 *   `VITE_FIREBASE_APPCHECK_RECAPTCHA_ENTERPRISE_SITE_KEY` / `VITE_FIREBASE_APPCHECK_RECAPTCHA_SITE_KEY`.
 * - Private qualification tests (PC, Redmi, Amazon Fire 7 Kids): explicit opt-in via
 *   `VITE_FIREBASE_APPCHECK_DEBUG=true`, which sets `globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN = true`
 *   so Firebase generates a device-local UUID at runtime (never embedded in sources or APKs).
 */
function ensureFirebaseAppCheck(app: FirebaseApp): AppCheck | null {
  if (appCheckInitAttempted) {
    return cachedAppCheckInstance;
  }
  appCheckInitAttempted = true;

  const debugRequested = isAppCheckDebugModeRequested();
  const rawEnterpriseKey = readEnv('VITE_FIREBASE_APPCHECK_RECAPTCHA_ENTERPRISE_SITE_KEY');
  const rawV3Key = readEnv('VITE_FIREBASE_APPCHECK_RECAPTCHA_SITE_KEY');
  const enterpriseKey = isPlaceholder(rawEnterpriseKey) ? '' : rawEnterpriseKey;
  const v3Key = isPlaceholder(rawV3Key) ? '' : rawV3Key;
  const origin = getCurrentOriginForDiag();

  if (debugRequested) {
    const globalScope = globalThis as Record<string, unknown>;
    if (globalScope.FIREBASE_APPCHECK_DEBUG_TOKEN !== true) {
      globalScope.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    }
    logFirebaseDiag(
      'appcheck-init',
      'warn',
      'Mode débogage App Check explicitement activé pour tests privés (ne pas activer dans un APK de production). Le SDK Firebase affichera un UUID local à enregistrer dans la console Firebase.',
      { origin }
    );
  }

  let provider:
    | ReCaptchaEnterpriseProvider
    | ReCaptchaV3Provider
    | CustomProvider
    | null = null;
  let mode: AppCheckMode = 'unconfigured';

  if (enterpriseKey) {
    provider = new ReCaptchaEnterpriseProvider(enterpriseKey);
    mode = debugRequested ? 'debug+recaptcha-enterprise' : 'recaptcha-enterprise';
  } else if (v3Key) {
    provider = new ReCaptchaV3Provider(v3Key);
    mode = debugRequested ? 'debug+recaptcha-v3' : 'recaptcha-v3';
  } else if (debugRequested) {
    // In debug-only mode (no reCAPTCHA site key yet), use a silent CustomProvider stub so
    // `provider.initialize(app)` does not inject an invalid reCAPTCHA script into the WebView.
    // Firebase's internal `isDebugMode()` branch intercepts `getToken()` and uses the debug token.
    provider = new CustomProvider({
      getToken: async () => {
        throw new Error(
          'Mode débogage App Check actif : enregistrez le jeton de débogage dans la console Firebase.'
        );
      },
    });
    mode = 'debug-only';
  }

  cachedAppCheckMode = mode;

  if (!provider) {
    logFirebaseDiag(
      'appcheck-init',
      'warn',
      'App Check non configuré (aucune clé reCAPTCHA et mode débogage inactif). Si App Check est appliqué sur le projet Firebase, les appels Firebase AI Logic seront refusés.',
      { mode, origin }
    );
    cachedAppCheckInstance = null;
    return null;
  }

  try {
    cachedAppCheckInstance = initializeAppCheck(app, {
      provider,
      isTokenAutoRefreshEnabled: true,
    });
    logFirebaseDiag('appcheck-init', 'info', 'Firebase App Check initialisé avant Firebase AI Logic', {
      mode,
      autoRefresh: true,
      origin,
    });
    return cachedAppCheckInstance;
  } catch (err) {
    logFirebaseDiag(
      'appcheck-init',
      'error',
      `Échec initialisation App Check : ${sanitizeLogMessage(err)}`,
      { mode, origin }
    );
    cachedAppCheckInstance = null;
    return null;
  }
}

function getOrCreateFirebaseAi(): AI {
  if (cachedAiInstance) return cachedAiInstance;

  const app = ensureFirebaseApp();
  // Mandatory: initialize App Check strictly before instantiating `getAI(...)`
  ensureFirebaseAppCheck(app);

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

export function classifyFirebaseError(err: unknown): FirebaseErrorCategory {
  if (err instanceof DOMException && err.name === 'AbortError') {
    return 'aborted';
  }

  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : '';
  const msg = `${code} ${err instanceof Error ? err.message : String(err ?? '')}`;
  const lower = msg.toLowerCase();

  if (lower.includes('aborterror') || lower === 'aborted') {
    return 'aborted';
  }

  if (
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    /quota|rate.?limit|too many requests|throttl/i.test(msg)
  ) {
    return 'quota';
  }

  if (
    msg.includes('401') ||
    msg.includes('403') ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('UNAUTHENTICATED') ||
    /app.?check|appcheck|recaptcha|attestation|forbidden|unauthorized|api key not valid|api_key_invalid|handshake failed|1008/i.test(
      msg
    )
  ) {
    return 'auth';
  }

  if (
    msg.includes('404') ||
    msg.includes('NOT_FOUND') ||
    /model.*not found|is not found|not supported for|unsupported model|deprecated/i.test(msg)
  ) {
    return 'model-unavailable';
  }

  if (
    /failed to fetch|networkerror|network request failed|err_internet_disconnected|offline|websocket|econnrefused|enotfound|fetch-network-error|fetch_error|timeout/i.test(
      msg
    )
  ) {
    return 'network';
  }

  return 'unknown';
}

export function isQuotaOrRateLimitError(err: unknown): boolean {
  return classifyFirebaseError(err) === 'quota';
}

export function isAuthOrAppCheckError(err: unknown): boolean {
  return classifyFirebaseError(err) === 'auth';
}

export function getFallbackReasonForError(err: unknown, timedOut = false): string {
  const category = classifyFirebaseError(err);
  switch (category) {
    case 'auth':
      return 'Autorisation Firebase / App Check refusée';
    case 'quota':
      return 'Quota gratuit atteint — mode local actif';
    case 'model-unavailable':
      return 'Modèle Gemini indisponible';
    case 'network':
      return 'Erreur réseau';
    default:
      return timedOut ? 'Délai dépassé' : 'Service Live indisponible';
  }
}

function logClassifiedError(
  context: string,
  err: unknown,
  meta?: Record<string, string | number | boolean | undefined>
): FirebaseErrorCategory {
  const category = classifyFirebaseError(err);
  if (category === 'aborted') return category;

  const cleanMsg = sanitizeLogMessage(err);
  const stage: FirebaseDiagStage =
    category === 'auth'
      ? 'error-auth'
      : category === 'quota'
      ? 'error-quota'
      : category === 'model-unavailable'
      ? 'error-model'
      : 'error-network';

  logFirebaseDiag(stage, 'warn', `${context} : ${cleanMsg}`, {
    category,
    ...meta,
  });
  return category;
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} (timeout ${timeoutMs}ms)`));
    }, timeoutMs);

    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

/**
 * Explicitly verifies that Firebase App Check can obtain a valid token (from memory/IndexedDB
 * cache or via exchange with Firebase App Check backend). Never logs the token value.
 */
async function ensureAppCheckTokenReady(
  forceRefresh = false
): Promise<{
  ok: boolean;
  configured: boolean;
  category?: FirebaseErrorCategory;
  reason?: string;
}> {
  const app = ensureFirebaseApp();
  const appCheck = ensureFirebaseAppCheck(app);

  if (!appCheck) {
    logFirebaseDiag(
      'appcheck-token',
      'warn',
      'Impossible d’obtenir un jeton App Check : fournisseur non configuré',
      { mode: cachedAppCheckMode }
    );
    return {
      ok: false,
      configured: false,
      category: 'auth',
      reason: 'App Check non configuré',
    };
  }

  try {
    const tokenResult = await withTimeout(
      getAppCheckToken(appCheck, forceRefresh),
      APPCHECK_TOKEN_TIMEOUT_MS,
      'Obtention jeton App Check'
    );
    const hasToken = typeof tokenResult?.token === 'string' && tokenResult.token.length > 0;
    if (!hasToken) {
      logFirebaseDiag('appcheck-token', 'warn', 'Jeton App Check vide retourné par le SDK', {
        mode: cachedAppCheckMode,
        tokenPresent: false,
      });
      return {
        ok: false,
        configured: true,
        category: 'auth',
        reason: 'Jeton App Check vide',
      };
    }

    logFirebaseDiag('appcheck-token', 'info', 'Jeton App Check obtenu', {
      mode: cachedAppCheckMode,
      tokenPresent: true,
    });
    return { ok: true, configured: true };
  } catch (err) {
    const category = logClassifiedError('Échec obtention jeton App Check', err, {
      mode: cachedAppCheckMode,
    });
    return {
      ok: false,
      configured: true,
      category: category === 'unknown' ? 'auth' : category,
      reason:
        category === 'network'
          ? 'Erreur réseau App Check'
          : 'Jeton App Check refusé (appareil non enregistré)',
    };
  }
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
 * using Firebase AI Logic (`GoogleAIBackend` + App Check).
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

  const tokenCheck = await withAbortSignal(ensureAppCheckTokenReady(false), signal);
  if (tokenCheck.configured && !tokenCheck.ok) {
    throw new Error(tokenCheck.reason || 'App Check token unavailable');
  }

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
      logFirebaseDiag('gemini-text', 'info', 'Sélection dynamique de mot via Firebase AI Logic', {
        model: modelName,
        purpose,
        letterId: letter.id,
      });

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
      const category = logClassifiedError('Échec sélection de mot', err, {
        model: modelName,
        purpose,
      });
      if (category === 'quota' || category === 'auth' || category === 'aborted') {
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

  const tokenCheck = await withAbortSignal(ensureAppCheckTokenReady(false), signal);
  if (tokenCheck.configured && !tokenCheck.ok) {
    throw new Error(tokenCheck.reason || 'App Check token unavailable');
  }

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
      logFirebaseDiag('gemini-text', 'info', 'Génération contour SVG via Firebase AI Logic', {
        model: modelName,
      });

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
      const category = logClassifiedError('Échec génération contour SVG', err, {
        model: modelName,
      });
      if (category === 'quota' || category === 'auth' || category === 'aborted') {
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
  logFirebaseDiag('gemini-live-connect', 'info', 'Connexion Gemini Live (WebSocket)', {
    model: modelName,
    voice: LIVE_VOICE_NAME,
    transport: 'websocket',
  });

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

    logFirebaseDiag('gemini-live-connect', 'info', 'Session Gemini Live ouverte', {
      model: modelName,
      voice: LIVE_VOICE_NAME,
    });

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
      logFirebaseDiag('gemini-live-audio', 'warn', 'Aucun segment audio reçu de Gemini Live', {
        model: modelName,
      });
      return null;
    }

    const rawBytes = concatUint8Arrays(pcmChunks);
    if (rawBytes.byteLength < 400) {
      logFirebaseDiag('gemini-live-audio', 'warn', 'Audio Gemini Live trop court pour lecture', {
        model: modelName,
        rawBytes: rawBytes.byteLength,
      });
      return null;
    }

    const wavBytes = ensureWavBytes(rawBytes, detectedSampleRate);
    logFirebaseDiag('gemini-live-audio', 'info', 'Audio reçu via Gemini Live', {
      model: modelName,
      voice: LIVE_VOICE_NAME,
      rawBytes: rawBytes.byteLength,
      wavBytes: wavBytes.byteLength,
      sampleRate: detectedSampleRate,
    });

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
  logFirebaseDiag(
    'gemini-live-connect',
    'info',
    'Synthèse audio Kore via HTTPS generateContent (avec en-tête X-Firebase-AppCheck)',
    {
      model: DEFAULT_TTS_FALLBACK_MODEL,
      voice: LIVE_VOICE_NAME,
      transport: 'https-tts',
    }
  );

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
      logFirebaseDiag('gemini-live-audio', 'info', 'Audio Kore reçu via HTTPS TTS', {
        model: DEFAULT_TTS_FALLBACK_MODEL,
        voice: LIVE_VOICE_NAME,
        rawBytes: rawBytes.byteLength,
        wavBytes: wavBytes.byteLength,
        sampleRate,
      });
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
 * using Gemini Live API first, with automatic fallback to HTTPS Gemini TTS model
 * (which attaches `X-Firebase-AppCheck` headers even when browser WebSockets cannot).
 */
export async function generateDynamicAudioViaFirebaseAi(params: {
  arabicWord: string;
  signal?: AbortSignal;
}): Promise<FirebaseGeneratedAudio | null> {
  const { arabicWord, signal } = params;
  const ai = getOrCreateFirebaseAi();

  const tokenCheck = await withAbortSignal(ensureAppCheckTokenReady(false), signal);
  if (tokenCheck.configured && !tokenCheck.ok) {
    throw new Error(tokenCheck.reason || 'App Check token unavailable');
  }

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
      const category = logClassifiedError('Échec connexion/audio Gemini Live', err, {
        model: modelName,
        transport: 'websocket',
      });
      if (category === 'quota' || category === 'aborted') {
        throw err;
      }
      // Note: `@firebase/ai` WebSocket handshake in browsers does not send `X-Firebase-AppCheck`
      // custom headers. If auth/handshake fails on WebSocket, stop retrying other Live WebSocket
      // models and try the HTTPS `generateContent` Kore audio path (which DOES send App Check).
      if (category === 'auth') {
        break;
      }
    }
  }

  // Secondary HTTPS path via generateContent AUDIO (Kore voice) carrying `X-Firebase-AppCheck`
  if (!signal?.aborted) {
    try {
      const ttsAudio = await synthesizeAudioWithTtsFallback(ai, arabicWord, signal);
      if (ttsAudio) return ttsAudio;
    } catch (err) {
      lastErr = err;
      logClassifiedError('Échec synthèse audio HTTPS TTS', err, {
        model: DEFAULT_TTS_FALLBACK_MODEL,
        transport: 'https-tts',
      });
      const category = classifyFirebaseError(err);
      if (category === 'quota' || category === 'auth' || category === 'aborted') {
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
 * Synchronous lightweight check that Firebase AI Logic config is present and initialized.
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

/**
 * Full async readiness check: initializes Firebase App, initializes Firebase App Check
 * before `getAI(...)`, and verifies that an App Check token can be obtained without
 * consuming a Gemini API quota call.
 */
export async function verifyFirebaseAiAndAppCheckReady(): Promise<FirebaseReadinessReport> {
  if (!isFirebaseAiConfigured()) {
    return {
      ready: false,
      reason: 'Firebase AI Logic non configuré',
      appCheckMode: 'unconfigured',
      appCheckTokenReady: false,
    };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ready: false,
      reason: 'Appareil hors connexion',
      category: 'network',
      appCheckMode: cachedAppCheckMode,
      appCheckTokenReady: false,
    };
  }

  try {
    getOrCreateFirebaseAi();
  } catch (err) {
    const category = logClassifiedError('Échec initialisation Firebase AI Logic', err);
    return {
      ready: false,
      reason: getFallbackReasonForError(err),
      category,
      appCheckMode: cachedAppCheckMode,
      appCheckTokenReady: false,
    };
  }

  const tokenStatus = await ensureAppCheckTokenReady(false);
  if (!tokenStatus.ok) {
    logOfflineFallback(
      'vérification App Check',
      tokenStatus.reason || 'App Check non prêt',
      tokenStatus.category
    );
    return {
      ready: false,
      reason: tokenStatus.reason || 'App Check non autorisé',
      category: tokenStatus.category,
      appCheckMode: cachedAppCheckMode,
      appCheckTokenReady: false,
    };
  }

  return {
    ready: true,
    reason: null,
    appCheckMode: cachedAppCheckMode,
    appCheckTokenReady: true,
  };
}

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
  InlineDataPart,
  LiveSession,
  ResponseModality,
  SchemaType,
  SingleRequestOptions,
  TextPart,
  getAI,
  getGenerativeModel,
  getLiveGenerativeModel,
} from 'firebase/ai';
import { arabicLanguageAdapter } from '../curriculum/languages/ar/arabicLanguageAdapter';
import type { VocalTarget } from '../curriculum/languages/linguisticAdapter';
import { ArabicLetter } from '../data/arabicCurriculum';
import {
  ALLOWED_ANIMAL_SHAPES,
  ALLOWED_PICTOGRAM_IDS,
  ALLOWED_STORY_IDS,
  AlifVisualKind,
  extractBaseArabicLetters,
  normalizeArabicKey,
  parseVisualToken,
  validateDynamicArabicWord,
} from './alifWordBank';
import { DottedOutlineGeometry, sanitizeDynamicOutline } from './drawingOutlineShapes';

/**
 * Compatibility guard for Android 9 / Amazon Fire OS 7 WebViews (Chromium < 116):
 * `@firebase/ai@3.1.0` invokes `AbortSignal.any(...)` internally inside `makeRequest`.
 * Providing a tiny spec-compliant fallback ensures real HTTP `fetch()` cancellation
 * works cleanly on both modern Android (Redmi) and Fire 7 Kids.
 */
function ensureAbortSignalAnySupport(): void {
  if (
    typeof AbortSignal === 'undefined' ||
    typeof AbortController === 'undefined' ||
    typeof (AbortSignal as unknown as { any?: unknown }).any === 'function'
  ) {
    return;
  }

  (AbortSignal as unknown as { any: (signals: AbortSignal[]) => AbortSignal }).any = (
    signals: AbortSignal[]
  ): AbortSignal => {
    const controller = new AbortController();
    for (const sig of signals) {
      if (sig.aborted) {
        controller.abort((sig as { reason?: unknown }).reason);
        return controller.signal;
      }
    }
    const cleanups: Array<() => void> = [];
    const onAbort = (sig: AbortSignal) => () => {
      for (const fn of cleanups) fn();
      cleanups.length = 0;
      if (!controller.signal.aborted) {
        controller.abort((sig as { reason?: unknown }).reason);
      }
    };
    for (const sig of signals) {
      const listener = onAbort(sig);
      sig.addEventListener('abort', listener, { once: true });
      cleanups.push(() => sig.removeEventListener('abort', listener));
    }
    return controller.signal;
  };
}

ensureAbortSignalAnySupport();

/**
 * Client-side Firebase AI Logic service (GoogleAIBackend — Gemini Developer API Spark Free Tier)
 * with explicit Firebase App Check integration, real HTTP AbortSignal cancellation,
 * independent per-service circuit breakers, batch word generation, and structured JSON logs.
 *
 * Initialization order (mandatory):
 *   1. `initializeApp(publicWebConfig)`
 *   2. `initializeAppCheck(app, ...)` (strictly before `getAI(...)`)
 *   3. `getAI(app, { backend: new GoogleAIBackend() })`
 *
 * Security & privacy guarantees:
 *   - Spark Free Tier only — never switches to paid models automatically.
 *   - Never embeds any permanent App Check debug token in source code, versioned files, or APKs.
 *   - Never prints API keys, reCAPTCHA secrets, or App Check token strings in diagnostic logs.
 *   - Never transmits personal data or child microphone recordings.
 */

export type FirebaseLiveWordPurpose = 'vocabulary' | 'drawing' | 'slate' | 'builder';

export interface CurriculumEnrichmentContext {
  readonly languageId?: string;
  readonly levelId?: string;
  readonly levelCode?: string;
  readonly ageRangeFr?: string;
  readonly activityId?: string;
  readonly difficultyId?: string;
  readonly themeHints?: readonly string[];
  readonly targetThemes?: readonly string[];
  readonly excludedDomains?: readonly string[];
  readonly preferredWordClasses?: readonly string[];
  readonly minWordLetters?: number;
  readonly maxWordLetters?: number;
  readonly requireDiacritics?: boolean;
}

export type FirebaseErrorCategory =
  | 'auth'
  | 'quota-daily'
  | 'quota-rate'
  | 'model-unavailable'
  | 'live-handshake-incompatible'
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

export type EffectiveContentSource =
  | 'static'
  | 'cache'
  | 'gemini-text'
  | 'gemini-live'
  | 'gemini-tts-https';

export type FirebaseDiagStage =
  | 'firebase-init'
  | 'appcheck-init'
  | 'appcheck-token'
  | 'request-start'
  | 'request-ok'
  | 'request-cancelled'
  | 'content-source'
  | 'enrichment'
  | 'cache-init'
  | 'cache-mode'
  | 'cache-migrate'
  | 'cache-limit'
  | 'cache-clear'
  | 'gemini-text'
  | 'gemini-live-connect'
  | 'gemini-live-audio'
  | 'vocal-eval'
  | 'error-auth'
  | 'error-quota'
  | 'error-model'
  | 'error-network'
  | 'recovery'
  | 'offline-fallback';

export type PerServiceHealthStatus =
  | 'available'
  | 'cooldown'
  | 'daily-quota'
  | 'auth-blocked'
  | 'incompatible'
  | 'unavailable'
  | 'unconfigured';

export interface ServiceHealthEntry {
  status: PerServiceHealthStatus;
  model?: string;
  reason?: string;
  retryAt?: number | null;
}

export interface FirebaseServiceDiagnostics {
  configured: boolean;
  appCheckMode: AppCheckMode;
  requests: {
    succeeded: number;
    failed: number;
    cancelled: number;
  };
  services: {
    appCheck: ServiceHealthEntry;
    geminiText: ServiceHealthEntry;
    geminiVocal: ServiceHealthEntry;
    geminiLiveWs: ServiceHealthEntry;
    geminiTtsHttps: ServiceHealthEntry;
  };
}

export type FirebaseVocalErrorKind =
  | 'quota-daily'
  | 'quota-rate'
  | 'auth'
  | 'format-incompatible'
  | 'model-unavailable'
  | 'network'
  | 'aborted'
  | 'unconfigured'
  | 'unknown';

export type VocalQuotaState = 'available' | 'cooldown' | 'daily-quota' | 'rate-limit';

export interface FirebaseVocalEvaluationResult {
  status: 'correct' | 'incorrect' | 'uncertain';
  heardSummary: string;
  tipFr: string;
  modelUsed: string;
  service: 'firebase-ai';
}

export class FirebaseVocalEvaluationError extends Error {
  readonly kind: FirebaseVocalErrorKind;
  readonly modelUsed: string;
  readonly errorCode?: string;
  readonly statusCode?: number;
  readonly quotaState: VocalQuotaState;
  readonly retryAt?: number | null;

  constructor(params: {
    message: string;
    kind: FirebaseVocalErrorKind;
    modelUsed: string;
    errorCode?: string;
    statusCode?: number;
    quotaState: VocalQuotaState;
    retryAt?: number | null;
  }) {
    super(params.message);
    this.name = 'FirebaseVocalEvaluationError';
    this.kind = params.kind;
    this.modelUsed = params.modelUsed;
    this.errorCode = params.errorCode;
    this.statusCode = params.statusCode;
    this.quotaState = params.quotaState;
    this.retryAt = params.retryAt ?? null;
  }
}

export interface FirebaseSelectedWord {
  arabicWord: string;
  french: string;
  suggestedVisualToken: string;
  visual: AlifVisualKind;
  hasExactStaticVisual: boolean;
  modelUsed: string;
  source: 'gemini-text';
}

export interface FirebaseBatchWordCandidate {
  arabicWord: string;
  french: string;
}

export interface FirebaseBatchWordResult {
  words: FirebaseBatchWordCandidate[];
  rejectedCount: number;
  modelUsed: string;
  durationMs: number;
}

export interface FirebaseGeneratedAudio {
  audioBase64: string;
  mimeType: string;
  voice: string;
  modelUsed: string;
  source: 'gemini-live' | 'gemini-tts-https';
}

export interface FirebaseErrorDetails {
  category: FirebaseErrorCategory;
  statusCode?: number;
  errorCode?: string;
  cause: string;
}

export interface FirebaseReadinessReport {
  ready: boolean;
  reason: string | null;
  category?: FirebaseErrorCategory;
  appCheckMode: AppCheckMode;
  appCheckTokenReady: boolean;
}

export interface AudioTransportStatus {
  liveWebSocket: 'available' | 'incompatible' | 'cooldown';
  liveWebSocketReason?: string;
  httpsTts: 'available' | 'unavailable' | 'cooldown' | 'daily-quota';
  httpsTtsReason?: string;
  httpsTtsRetryAt?: number | null;
}

interface FirebasePublicConfig {
  apiKey: string;
  authDomain?: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
}

/**
 * Default Free-Tier-compatible text model verified on Android qualification.
 * Legacy `gemini-2.5-flash` and `gemini-2.5-flash-lite` were removed (HTTP 404).
 */
const DEFAULT_TEXT_MODEL = 'gemini-3.5-flash-lite';
const DEFAULT_LIVE_AUDIO_MODELS = [
  'gemini-2.5-flash-native-audio-preview-12-2025',
  'gemini-3.1-flash-live-preview',
] as const;
const DEFAULT_TTS_HTTPS_MODEL = 'gemini-2.5-flash-preview-tts';
const LIVE_VOICE_NAME = 'Kore';
const APPCHECK_TOKEN_TIMEOUT_MS = 5_000;
const TEXT_COOLDOWN_MS = 25_000;
const TRANSPORT_COOLDOWN_MS = 60_000;

export const DEFAULT_WORD_BATCH_SIZE = 6;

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

// Independent per-service operational states (TTS failure NEVER suspends geminiText or geminiVocal!)
let appCheckServiceState: ServiceHealthEntry = { status: 'unconfigured' };
let geminiTextCircuit: ServiceHealthEntry = { status: 'available', model: DEFAULT_TEXT_MODEL };
let geminiVocalCircuit: ServiceHealthEntry = { status: 'available', model: DEFAULT_TEXT_MODEL };
let liveWsCircuit: {
  status: 'available' | 'incompatible' | 'cooldown';
  reason?: string;
  until?: number;
} = { status: 'available' };
let httpsTtsCircuit: {
  status: 'available' | 'unavailable' | 'cooldown' | 'daily-quota';
  reason?: string;
  until?: number;
} = { status: 'available' };

// Session request counters (succeeded, failed, cancelled)
const requestCounters = {
  succeeded: 0,
  failed: 0,
  cancelled: 0,
};

const diagListeners = new Set<() => void>();

function emitDiagnosticsChange(): void {
  for (const listener of diagListeners) {
    try {
      listener();
    } catch {
      // Keep listeners isolated
    }
  }
}

export function subscribeFirebaseDiagnostics(listener: () => void): () => void {
  diagListeners.add(listener);
  return () => {
    diagListeners.delete(listener);
  };
}

function nowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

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

const SENSITIVE_META_KEY_RE = /(api.?key|secret|token|password|auth|credential|jwt)/i;

function sanitizeMetaObject(
  meta: Record<string, string | number | boolean | undefined>
): Record<string, string | number | boolean> {
  const sanitized: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(meta)) {
    if (value === undefined) continue;
    if (SENSITIVE_META_KEY_RE.test(key) && key !== 'tokenPresent' && key !== 'geminiVisualToken') {
      sanitized[key] = '[REDACTED]';
      continue;
    }
    sanitized[key] = typeof value === 'string' ? sanitizeLogMessage(value) : value;
  }
  return sanitized;
}

export function logFirebaseDiag(
  stage: FirebaseDiagStage,
  level: 'info' | 'warn' | 'error',
  message: string,
  meta?: Record<string, string | number | boolean | undefined>
): void {
  const prefix = `[AlifFirebase][${stage}] ${sanitizeLogMessage(message)}`;
  const cleanMeta = meta ? sanitizeMetaObject(meta) : undefined;

  let line = prefix;
  if (cleanMeta && Object.keys(cleanMeta).length > 0) {
    try {
      line = `${prefix} ${JSON.stringify(cleanMeta)}`;
    } catch {
      line = prefix;
    }
  }

  if (level === 'error') {
    console.error(line);
    return;
  }

  if (level === 'warn') {
    console.warn(line);
    return;
  }

  console.info(line);
}

export function logContentResolution(params: {
  context: string;
  contentId?: string;
  wordSource: EffectiveContentSource;
  visualSource: EffectiveContentSource | 'none';
  audioSource: EffectiveContentSource | 'none';
  requiredResources?: string;
  availableResources?: string;
  completeSelectableCount?: number;
  partialEnrichingCount?: number;
  eligiblePoolCount?: number;
  seenInCycleCount?: number;
  cycleReset?: boolean;
  skippedPartialWord?: string;
  skippedPartialReason?: string;
  staticFallbackReason?: string;
  model?: string;
  displayedArabicWord?: string;
  displayedFrench?: string;
  geminiArabicWord?: string;
  usedFallback?: boolean;
}): void {
  logFirebaseDiag('content-source', 'info', `Source effective résolue (${params.context})`, {
    contentId: params.contentId,
    wordSource: params.wordSource,
    visualSource: params.visualSource,
    audioSource: params.audioSource,
    requiredResources: params.requiredResources,
    availableResources: params.availableResources,
    completeSelectableCount: params.completeSelectableCount,
    partialEnrichingCount: params.partialEnrichingCount,
    eligiblePoolCount: params.eligiblePoolCount,
    seenInCycleCount: params.seenInCycleCount,
    cycleReset: params.cycleReset,
    skippedPartialWord: params.skippedPartialWord,
    skippedPartialReason: params.skippedPartialReason,
    staticFallbackReason: params.staticFallbackReason,
    model: params.model,
    displayedArabicWord: params.displayedArabicWord,
    displayedFrench: params.displayedFrench,
    geminiArabicWord: params.geminiArabicWord,
    usedFallback: params.usedFallback,
  });
}

export function logOfflineFallback(
  context: string,
  reason: string,
  category?: FirebaseErrorCategory,
  recoveryCondition?: string,
  retryAt?: number | null
): void {
  logFirebaseDiag('offline-fallback', 'warn', `Repli local (${context})`, {
    reason,
    category,
    recoveryCondition,
    retryAt: retryAt ? new Date(retryAt).toISOString() : undefined,
  });
}

/**
 * Computes the next Gemini Developer API Free Tier daily quota reset timestamp
 * (00:00 Pacific Time — America/Los_Angeles). Falls back safely to UTC+8h midnight
 * if `Intl` timezone lookup is unavailable in older WebViews.
 */
export function computeNextDailyQuotaResetTimestamp(referenceMs = Date.now()): number {
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Los_Angeles',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    const parts = formatter.formatToParts(new Date(referenceMs));
    const getNum = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? '0');
    const hour = getNum('hour');
    const minute = getNum('minute');
    const second = getNum('second');
    const secondsIntoPacificDay = hour * 3600 + minute * 60 + second;
    const remainingSeconds = Math.max(60, 24 * 3600 - secondsIntoPacificDay + 60);
    return referenceMs + remainingSeconds * 1000;
  } catch {
    const now = new Date(referenceMs);
    const nextReset = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 8, 5, 0);
    return nextReset > referenceMs ? nextReset : nextReset + 24 * 3600 * 1000;
  }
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

export function getConfiguredTextModel(): string {
  const custom = readEnv('VITE_FIREBASE_AI_TEXT_MODEL');
  if (custom && !isPlaceholder(custom)) {
    return custom;
  }
  return DEFAULT_TEXT_MODEL;
}

export function getVocalEvaluationModelName(): string {
  const custom = readEnv('VITE_FIREBASE_AI_VOCAL_MODEL');
  if (custom && !isPlaceholder(custom)) {
    return custom;
  }
  return getConfiguredTextModel();
}

export function getHttpsTtsModelName(): string {
  const custom = readEnv('VITE_FIREBASE_AI_TTS_MODEL');
  if (custom && !isPlaceholder(custom)) {
    return custom;
  }
  return DEFAULT_TTS_HTTPS_MODEL;
}

const SUPPORTED_GEMINI_AUDIO_MIMES = new Set<string>([
  'audio/wav',
  'audio/x-wav',
  'audio/webm',
  'audio/ogg',
  'audio/mp3',
  'audio/mpeg',
  'audio/aac',
  'audio/flac',
  'audio/mp4',
]);

/**
 * Strips codec parameters (e.g. `audio/webm;codecs=opus` -> `audio/webm`)
 * and validates the base MIME type against Gemini Developer API audio input formats.
 */
export function normalizeGeminiAudioMimeType(rawMime: string | null | undefined): string | null {
  if (typeof rawMime !== 'string') return null;
  const base = rawMime.split(';')[0].trim().toLowerCase();
  if (!base) return null;
  if (base === 'audio/x-wav') return 'audio/wav';
  return SUPPORTED_GEMINI_AUDIO_MIMES.has(base) ? base : null;
}

function refreshCircuitExpiries(): void {
  const now = Date.now();
  let changed = false;

  if (
    (geminiTextCircuit.status === 'cooldown' ||
      geminiTextCircuit.status === 'daily-quota' ||
      geminiTextCircuit.status === 'auth-blocked') &&
    geminiTextCircuit.retryAt &&
    now >= geminiTextCircuit.retryAt
  ) {
    geminiTextCircuit = { status: 'available', model: getConfiguredTextModel() };
    changed = true;
  }

  if (
    (geminiVocalCircuit.status === 'cooldown' ||
      geminiVocalCircuit.status === 'daily-quota' ||
      geminiVocalCircuit.status === 'auth-blocked') &&
    geminiVocalCircuit.retryAt &&
    now >= geminiVocalCircuit.retryAt
  ) {
    geminiVocalCircuit = { status: 'available', model: getVocalEvaluationModelName() };
    changed = true;
  }

  if (liveWsCircuit.status === 'cooldown' && liveWsCircuit.until && now >= liveWsCircuit.until) {
    liveWsCircuit = { status: 'available' };
    changed = true;
  }

  if (
    (httpsTtsCircuit.status === 'cooldown' || httpsTtsCircuit.status === 'daily-quota') &&
    httpsTtsCircuit.until &&
    now >= httpsTtsCircuit.until
  ) {
    httpsTtsCircuit = { status: 'available' };
    changed = true;
  }

  if (changed) {
    emitDiagnosticsChange();
  }
}

export function getGeminiTextServiceStatus(): ServiceHealthEntry {
  refreshCircuitExpiries();
  return {
    ...geminiTextCircuit,
    model: getConfiguredTextModel(),
  };
}

export function getGeminiVocalServiceStatus(): ServiceHealthEntry {
  refreshCircuitExpiries();
  return {
    ...geminiVocalCircuit,
    model: getVocalEvaluationModelName(),
  };
}

export function getAudioTransportStatus(): AudioTransportStatus {
  refreshCircuitExpiries();
  return {
    liveWebSocket: liveWsCircuit.status,
    liveWebSocketReason: liveWsCircuit.reason,
    httpsTts: httpsTtsCircuit.status,
    httpsTtsReason: httpsTtsCircuit.reason,
    httpsTtsRetryAt: httpsTtsCircuit.until ?? null,
  };
}

export function isAnyDynamicAudioServiceAvailable(): boolean {
  const transport = getAudioTransportStatus();
  return transport.httpsTts === 'available' || transport.liveWebSocket === 'available';
}

export function getFirebaseServiceDiagnostics(): FirebaseServiceDiagnostics {
  refreshCircuitExpiries();
  const configured = isFirebaseAiConfigured();
  return {
    configured,
    appCheckMode: cachedAppCheckMode,
    requests: { ...requestCounters },
    services: {
      appCheck: configured
        ? { ...appCheckServiceState }
        : { status: 'unconfigured', reason: 'Firebase non configuré' },
      geminiText: configured
        ? { ...geminiTextCircuit, model: getConfiguredTextModel() }
        : { status: 'unconfigured', model: getConfiguredTextModel() },
      geminiVocal: configured
        ? { ...geminiVocalCircuit, model: getVocalEvaluationModelName() }
        : { status: 'unconfigured', model: getVocalEvaluationModelName() },
      geminiLiveWs: configured
        ? {
            status: liveWsCircuit.status,
            model: getLiveAudioModelCandidates()[0],
            reason: liveWsCircuit.reason,
            retryAt: liveWsCircuit.until ?? null,
          }
        : { status: 'unconfigured', model: getLiveAudioModelCandidates()[0] },
      geminiTtsHttps: configured
        ? {
            status: httpsTtsCircuit.status,
            model: getHttpsTtsModelName(),
            reason: httpsTtsCircuit.reason,
            retryAt: httpsTtsCircuit.until ?? null,
          }
        : { status: 'unconfigured', model: getHttpsTtsModelName() },
    },
  };
}

export function resetTransientAudioTransportCircuits(): void {
  let changed = false;
  if (geminiTextCircuit.status === 'cooldown') {
    geminiTextCircuit = { status: 'available', model: getConfiguredTextModel() };
    changed = true;
  }
  if (geminiVocalCircuit.status === 'cooldown') {
    geminiVocalCircuit = { status: 'available', model: getVocalEvaluationModelName() };
    changed = true;
  }
  if (liveWsCircuit.status === 'cooldown') {
    liveWsCircuit = { status: 'available' };
    changed = true;
  }
  if (httpsTtsCircuit.status === 'cooldown') {
    httpsTtsCircuit = { status: 'available' };
    changed = true;
  }
  if (changed) {
    emitDiagnosticsChange();
  }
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
      textModel: getConfiguredTextModel(),
    });
  } else {
    cachedFirebaseApp = initializeApp(config);
    logFirebaseDiag('firebase-init', 'info', 'Application Firebase initialisée', {
      projectId: config.projectId,
      origin: getCurrentOriginForDiag(),
      textModel: getConfiguredTextModel(),
    });
  }

  return cachedFirebaseApp;
}

/**
 * Initializes Firebase App Check strictly BEFORE `getAI(...)` and any Firebase AI Logic request.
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
      'Mode débogage App Check explicitement activé pour tests privés (ne pas activer dans un APK de production).',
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
    appCheckServiceState = { status: 'unconfigured', reason: 'Fournisseur non configuré' };
    emitDiagnosticsChange();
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
    appCheckServiceState = { status: 'available', reason: mode };
    emitDiagnosticsChange();
    logFirebaseDiag('appcheck-init', 'info', 'Firebase App Check initialisé avant Firebase AI Logic', {
      mode,
      autoRefresh: true,
      origin,
    });
    return cachedAppCheckInstance;
  } catch (err) {
    appCheckServiceState = { status: 'auth-blocked', reason: sanitizeLogMessage(err) };
    emitDiagnosticsChange();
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

/**
 * Returns ONLY Free-Tier-verified text model candidates (never falls back to retired 2.5-flash 404
 * models and never adds paid-only models).
 */
function getTextModelCandidates(): string[] {
  const custom = readEnv('VITE_FIREBASE_AI_TEXT_MODEL');
  if (custom && !isPlaceholder(custom)) {
    return custom === DEFAULT_TEXT_MODEL ? [DEFAULT_TEXT_MODEL] : [custom, DEFAULT_TEXT_MODEL];
  }
  return [DEFAULT_TEXT_MODEL];
}

function getLiveAudioModelCandidates(): string[] {
  const custom = readEnv('VITE_FIREBASE_AI_LIVE_MODEL');
  if (custom && !isPlaceholder(custom)) {
    return [custom, ...DEFAULT_LIVE_AUDIO_MODELS.filter((m) => m !== custom)];
  }
  return [...DEFAULT_LIVE_AUDIO_MODELS];
}

export function extractFirebaseErrorDetails(err: unknown): FirebaseErrorDetails {
  const cause = sanitizeLogMessage(err);
  if (err instanceof DOMException && err.name === 'AbortError') {
    return { category: 'aborted', errorCode: 'AbortError', cause };
  }

  const rawCode =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code ?? '').trim()
      : '';
  const customStatus =
    typeof err === 'object' && err !== null && 'customErrorData' in err
      ? Number(
          (err as { customErrorData?: { status?: unknown } }).customErrorData?.status ?? NaN
        )
      : NaN;
  const directStatus =
    typeof err === 'object' && err !== null && 'status' in err
      ? Number((err as { status?: unknown }).status ?? NaN)
      : NaN;

  const combined = `${rawCode} ${cause}`;
  const lower = combined.toLowerCase();

  let statusCode: number | undefined;
  if (Number.isFinite(customStatus) && customStatus >= 100) {
    statusCode = customStatus;
  } else if (Number.isFinite(directStatus) && directStatus >= 100) {
    statusCode = directStatus;
  } else {
    const statusMatch = combined.match(/\b(400|401|403|404|408|429|500|502|503|504)\b/);
    if (statusMatch) {
      statusCode = Number(statusMatch[1]);
    }
  }

  const errorCode = rawCode || (statusCode ? `HTTP_${statusCode}` : undefined);

  if (lower.includes('aborterror') || lower.trim() === 'aborted' || lower.includes('the user aborted')) {
    return { category: 'aborted', statusCode, errorCode: errorCode || 'AbortError', cause };
  }

  if (/handshake failed|setupcomplete|websocket.*1008|closed.*1008/i.test(combined)) {
    return {
      category: 'live-handshake-incompatible',
      statusCode,
      errorCode: errorCode || 'AI/websocket-handshake-failed',
      cause,
    };
  }

  if (
    statusCode === 429 ||
    combined.includes('RESOURCE_EXHAUSTED') ||
    /quota|rate.?limit|too many requests|throttl/i.test(combined)
  ) {
    const isDaily =
      /per.?day|daily|rpd|requestsperday|generaterequestsperday|day.?limit/i.test(combined);
    return {
      category: isDaily ? 'quota-daily' : 'quota-rate',
      statusCode: statusCode ?? 429,
      errorCode: errorCode || 'RESOURCE_EXHAUSTED',
      cause,
    };
  }

  if (
    statusCode === 401 ||
    statusCode === 403 ||
    combined.includes('PERMISSION_DENIED') ||
    combined.includes('UNAUTHENTICATED') ||
    /app.?check|appcheck|recaptcha|attestation|forbidden|unauthorized|api key not valid|api_key_invalid|billing/i.test(
      combined
    )
  ) {
    return {
      category: 'auth',
      statusCode,
      errorCode: errorCode || 'PERMISSION_DENIED',
      cause,
    };
  }

  if (
    statusCode === 404 ||
    combined.includes('NOT_FOUND') ||
    /model.*not found|is not found|not supported for|unsupported model|deprecated/i.test(combined)
  ) {
    return {
      category: 'model-unavailable',
      statusCode: statusCode ?? 404,
      errorCode: errorCode || 'NOT_FOUND',
      cause,
    };
  }

  if (
    statusCode === 408 ||
    statusCode === 502 ||
    statusCode === 503 ||
    statusCode === 504 ||
    /failed to fetch|networkerror|network request failed|err_internet_disconnected|offline|websocket|econnrefused|enotfound|fetch-network-error|fetch_error|timeout/i.test(
      combined
    )
  ) {
    return {
      category: 'network',
      statusCode,
      errorCode: errorCode || 'NETWORK_ERROR',
      cause,
    };
  }

  return { category: 'unknown', statusCode, errorCode, cause };
}

export function classifyFirebaseError(err: unknown): FirebaseErrorCategory {
  return extractFirebaseErrorDetails(err).category;
}

export function isQuotaOrRateLimitError(err: unknown): boolean {
  const cat = classifyFirebaseError(err);
  return cat === 'quota-daily' || cat === 'quota-rate';
}

export function isDailyQuotaError(err: unknown): boolean {
  return classifyFirebaseError(err) === 'quota-daily';
}

export function isAuthOrAppCheckError(err: unknown): boolean {
  return classifyFirebaseError(err) === 'auth';
}

export function getFallbackReasonForError(err: unknown, timedOut = false): string {
  const details = extractFirebaseErrorDetails(err);
  switch (details.category) {
    case 'auth':
      return 'Autorisation Firebase / App Check refusée';
    case 'quota-daily':
      return 'Quota journalier gratuit atteint — reprise après réinitialisation';
    case 'quota-rate':
      return 'Limite temporaire de requêtes — reprise automatique imminente';
    case 'live-handshake-incompatible':
      return 'Gemini Live WebSocket incompatible avec App Check';
    case 'model-unavailable':
      return 'Modèle Gemini indisponible (404)';
    case 'network':
      return 'Erreur réseau temporaire';
    default:
      return timedOut ? 'Délai dépassé' : 'Service en ligne temporairement indisponible';
  }
}

function recordGeminiTextServiceError(details: FirebaseErrorDetails, modelName: string): void {
  if (details.category === 'aborted') return;

  if (details.category === 'quota-daily') {
    geminiTextCircuit = {
      status: 'daily-quota',
      model: modelName,
      reason: 'Quota journalier atteint pour Gemini Texte',
      retryAt: computeNextDailyQuotaResetTimestamp(),
    };
  } else if (details.category === 'quota-rate') {
    geminiTextCircuit = {
      status: 'cooldown',
      model: modelName,
      reason: 'Limite de débit temporaire Gemini Texte',
      retryAt: Date.now() + TEXT_COOLDOWN_MS,
    };
  } else if (details.category === 'auth') {
    geminiTextCircuit = {
      status: 'auth-blocked',
      model: modelName,
      reason: 'Autorisation / App Check refusée',
      retryAt: Date.now() + TRANSPORT_COOLDOWN_MS,
    };
  } else if (details.category === 'model-unavailable') {
    geminiTextCircuit = {
      status: 'unavailable',
      model: modelName,
      reason: `Modèle ${modelName} indisponible (404)`,
      retryAt: null,
    };
  } else if (details.category === 'network') {
    geminiTextCircuit = {
      status: 'cooldown',
      model: modelName,
      reason: 'Erreur réseau temporaire',
      retryAt: Date.now() + TEXT_COOLDOWN_MS,
    };
  }
  emitDiagnosticsChange();
}

function recordGeminiTextServiceSuccess(modelName: string): void {
  requestCounters.succeeded += 1;
  geminiTextCircuit = {
    status: 'available',
    model: modelName,
    reason: undefined,
    retryAt: null,
  };
  emitDiagnosticsChange();
}

function logClassifiedRequestError(
  task: string,
  model: string,
  err: unknown,
  durationMs: number,
  extra?: Record<string, string | number | boolean | undefined>,
  includeCause = true
): FirebaseErrorDetails {
  const details = extractFirebaseErrorDetails(err);
  if (details.category === 'aborted') {
    requestCounters.cancelled += 1;
    emitDiagnosticsChange();
    logFirebaseDiag('request-cancelled', 'info', `Requête annulée (${task})`, {
      model,
      durationMs: Math.round(durationMs),
      ...(includeCause ? { cause: details.cause } : {}),
      ...extra,
    });
    return details;
  }

  requestCounters.failed += 1;
  emitDiagnosticsChange();

  const stage: FirebaseDiagStage =
    details.category === 'auth' || details.category === 'live-handshake-incompatible'
      ? 'error-auth'
      : details.category === 'quota-daily' || details.category === 'quota-rate'
      ? 'error-quota'
      : details.category === 'model-unavailable'
      ? 'error-model'
      : 'error-network';

  logFirebaseDiag(stage, 'warn', `Échec ${task}`, {
    model,
    durationMs: Math.round(durationMs),
    statusCode: details.statusCode,
    errorCode: details.errorCode,
    category: details.category,
    ...(includeCause ? { cause: details.cause } : {}),
    ...extra,
  });

  return details;
}

function buildSdkRequestOptions(signal?: AbortSignal, timeoutMs?: number): SingleRequestOptions {
  const opts: SingleRequestOptions = {};
  if (signal) {
    opts.signal = signal;
  }
  if (typeof timeoutMs === 'number' && timeoutMs > 0) {
    opts.timeout = timeoutMs;
  }
  return opts;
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
    appCheckServiceState = { status: 'unconfigured', reason: 'App Check non configuré' };
    emitDiagnosticsChange();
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

  const startedAt = nowMs();
  try {
    const tokenResult = await withTimeout(
      getAppCheckToken(appCheck, forceRefresh),
      APPCHECK_TOKEN_TIMEOUT_MS,
      'Obtention jeton App Check'
    );
    const durationMs = Math.round(nowMs() - startedAt);
    const hasToken = typeof tokenResult?.token === 'string' && tokenResult.token.length > 0;
    if (!hasToken) {
      appCheckServiceState = { status: 'auth-blocked', reason: 'Jeton vide' };
      emitDiagnosticsChange();
      logFirebaseDiag('appcheck-token', 'warn', 'Jeton App Check vide retourné par le SDK', {
        mode: cachedAppCheckMode,
        tokenPresent: false,
        durationMs,
      });
      return {
        ok: false,
        configured: true,
        category: 'auth',
        reason: 'Jeton App Check vide',
      };
    }

    appCheckServiceState = { status: 'available', reason: cachedAppCheckMode };
    emitDiagnosticsChange();
    logFirebaseDiag('appcheck-token', 'info', 'Jeton App Check obtenu', {
      mode: cachedAppCheckMode,
      tokenPresent: true,
      durationMs,
    });
    return { ok: true, configured: true };
  } catch (err) {
    const details = logClassifiedRequestError(
      'obtention jeton App Check',
      'app-check',
      err,
      nowMs() - startedAt,
      { mode: cachedAppCheckMode }
    );
    appCheckServiceState = {
      status: details.category === 'network' ? 'cooldown' : 'auth-blocked',
      reason: details.cause,
    };
    emitDiagnosticsChange();
    return {
      ok: false,
      configured: true,
      category: details.category === 'unknown' ? 'auth' : details.category,
      reason:
        details.category === 'network'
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

function ensureWavBytes(raw: Uint8Array, sampleRate = 24000): Uint8Array {
  if (
    raw.byteLength >= 4 &&
    raw[0] === 0x52 &&
    raw[1] === 0x49 &&
    raw[2] === 0x46 &&
    raw[3] === 0x46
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
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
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
 * Generates a batch of brand-new vocalized Modern Standard Arabic words (default 6)
 * for a single studied letter in ONE Firebase AI Logic call (`gemini-3.5-flash-lite`).
 *
 * - Strictly excludes all words already present in the static and dynamic catalogs.
 * - Does NOT send any static visual token list in the prompt (zero bias toward static catalog).
 * - Propagates `signal` directly into the SDK `SingleRequestOptions` so client cancellation
 *   aborts the underlying HTTP `fetch()`.
 */
export function buildDynamicWordBatchPrompt(params: {
  letter: ArabicLetter;
  count: number;
  excludeWords: string[];
  curriculumContext?: CurriculumEnrichmentContext;
}): string {
  const { letter, count, excludeWords, curriculumContext } = params;
  const avoidSample = excludeWords.slice(-60).join('، ');
  const audienceLabel = curriculumContext?.ageRangeFr?.trim()
    ? `pour enfants de ${curriculumContext.ageRangeFr.trim()}`
    : 'pour enfants de 5 ans';
  const languageTag = curriculumContext?.languageId?.trim() || 'ar';
  const levelDescriptorParts = [
    curriculumContext?.levelCode?.trim() || curriculumContext?.levelId?.trim() || '',
    languageTag ? `langue=${languageTag}` : '',
    curriculumContext?.activityId?.trim() ? `activité=${curriculumContext.activityId.trim()}` : '',
    curriculumContext?.difficultyId?.trim() ? `difficulté=${curriculumContext.difficultyId.trim()}` : '',
  ].filter(Boolean);
  const levelLine =
    levelDescriptorParts.length > 0
      ? `Contexte pédagogique actif : ${levelDescriptorParts.join(' | ')}.`
      : '';
  const mergedThemes = Array.from(
    new Set(
      [...(curriculumContext?.targetThemes ?? []), ...(curriculumContext?.themeHints ?? [])]
        .map((hint) => hint.trim())
        .filter((hint) => hint.length > 0)
    )
  );
  const themeLine =
    mergedThemes.length > 0
      ? `- Privilégie si possible des mots concrets liés aux thèmes actifs du programme : ${mergedThemes.join(', ')}.`
      : '';
  const cleanExcludedDomains = (curriculumContext?.excludedDomains ?? [])
    .map((d) => d.trim())
    .filter((d) => d.length > 0);
  const excludedDomainsLine =
    cleanExcludedDomains.length > 0
      ? `- Évite les domaines hors programme suivants : ${cleanExcludedDomains.join(', ')}.`
      : '';
  const cleanWordClasses = (curriculumContext?.preferredWordClasses ?? [])
    .map((c) => c.trim())
    .filter((c) => c.length > 0);
  const wordClassLine =
    cleanWordClasses.length > 0
      ? `- Catégories lexicales privilégiées : ${cleanWordClasses.join(', ')}.`
      : '';
  const hasLengthHint =
    typeof curriculumContext?.minWordLetters === 'number' ||
    typeof curriculumContext?.maxWordLetters === 'number';
  const lengthLine = hasLengthHint
    ? `- Longueur souhaitée : entre ${curriculumContext?.minWordLetters ?? 3} et ${curriculumContext?.maxWordLetters ?? 6} lettres de base arabes.`
    : '';
  const diacriticsLine =
    curriculumContext?.requireDiacritics === false
      ? `- Orthographe arabe standard claire (vocalisation recommandée).`
      : `- Entièrement vocalisé avec les voyelles courtes (harakat : فَتْحَة، كَسْرَة، ضَمَّة، سُكُون، شَدَّة).`;

  return [
    `Tu es un enseignant d'arabe littéraire (الفصحى) ${audienceLabel}.`,
    levelLine,
    `Propose exactement ${count} noms communs arabes différents, concrets, familiers et positifs contenant obligatoirement la lettre "${letter.letter}" (${letter.nameFr}) au début, au milieu ou à la fin du mot.`,
    `Contraintes strictes pour CHAQUE mot :`,
    `- Un seul mot simple en arabe standard moderne (sans article ال, sans espace, sans ponctuation, sans chiffres).`,
    diacriticsLine,
    `- Objet concret facile à comprendre et à dessiner (fruits, légumes, animaux, nature, maison, jouets, école, vêtements, véhicules, ciel...).`,
    themeLine,
    wordClassLine,
    excludedDomainsLine,
    lengthLine,
    `- Traduction française courte (1 à 2 mots).`,
    avoidSample ? `- N'inclus AUCUN de ces mots déjà existants : ${avoidSample}.` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export async function generateDynamicWordBatchViaFirebaseAi(params: {
  letter: ArabicLetter;
  count?: number;
  excludeWords: string[];
  excludeNormalized: Set<string>;
  curriculumContext?: CurriculumEnrichmentContext;
  signal?: AbortSignal;
  timeoutMs?: number;
}): Promise<FirebaseBatchWordResult> {
  const {
    letter,
    count = DEFAULT_WORD_BATCH_SIZE,
    excludeWords,
    excludeNormalized,
    curriculumContext,
    signal,
    timeoutMs = 22_000,
  } = params;

  const textStatus = getGeminiTextServiceStatus();
  if (textStatus.status !== 'available') {
    throw new Error(textStatus.reason || 'Service Gemini Texte temporairement suspendu');
  }

  const ai = getOrCreateFirebaseAi();
  const tokenCheck = await withAbortSignal(ensureAppCheckTokenReady(false), signal);
  if (tokenCheck.configured && !tokenCheck.ok) {
    throw new Error(tokenCheck.reason || 'App Check token unavailable');
  }

  const prompt = buildDynamicWordBatchPrompt({
    letter,
    count,
    excludeWords,
    curriculumContext,
  });

  let lastErr: unknown = new Error('Réponse vide');

  for (const modelName of getTextModelCandidates()) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    const startedAt = nowMs();
    logFirebaseDiag('request-start', 'info', 'Début génération lot de nouveaux mots', {
      model: modelName,
      source: 'gemini-text',
      letterId: letter.id,
      targetLetter: letter.letter,
      requestedCount: count,
      excludeCount: excludeWords.length,
      promptChars: prompt.length,
    });

    try {
      const model = getGenerativeModel(ai, {
        model: modelName,
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: SchemaType.OBJECT,
            properties: {
              words: {
                type: SchemaType.ARRAY,
                items: {
                  type: SchemaType.OBJECT,
                  properties: {
                    arabicWord: {
                      type: SchemaType.STRING,
                      description:
                        'Un seul nom commun arabe concret entièrement vocalisé contenant la lettre cible.',
                    },
                    french: {
                      type: SchemaType.STRING,
                      description: 'Traduction française courte (1 à 2 mots).',
                    },
                  },
                  required: ['arabicWord', 'french'],
                },
              },
            },
            required: ['words'],
          },
        },
      });

      const result = await withAbortSignal(
        model.generateContent(prompt, buildSdkRequestOptions(signal, timeoutMs)),
        signal
      );

      const durationMs = Math.round(nowMs() - startedAt);
      const raw = result.response.text().trim();
      const parsed = JSON.parse(raw) as {
        words?: Array<{ arabicWord?: unknown; french?: unknown }>;
      };

      const rawList = Array.isArray(parsed.words) ? parsed.words : [];
      const localSeen = new Set<string>(excludeNormalized);
      const accepted: FirebaseBatchWordCandidate[] = [];
      let rejectedCount = 0;

      for (const item of rawList) {
        const validation = validateDynamicArabicWord(
          item?.arabicWord,
          item?.french,
          letter.letter,
          localSeen
        );
        if (!validation.valid) {
          rejectedCount += 1;
          logFirebaseDiag('gemini-text', 'warn', 'Mot du lot rejeté par la validation pédagogique', {
            model: modelName,
            expectedLetter: letter.letter,
            rejectedArabicWord: typeof item?.arabicWord === 'string' ? item.arabicWord : undefined,
            rejectedFrench: typeof item?.french === 'string' ? item.french : undefined,
            reason: validation.reason,
          });
          continue;
        }
        localSeen.add(normalizeArabicKey(validation.arabicWord));
        accepted.push({
          arabicWord: validation.arabicWord,
          french: validation.french,
        });
      }

      recordGeminiTextServiceSuccess(modelName);
      logFirebaseDiag('request-ok', 'info', 'Lot de mots dynamiques généré', {
        model: modelName,
        source: 'gemini-text',
        letterId: letter.id,
        durationMs,
        acceptedCount: accepted.length,
        rejectedCount,
        acceptedWords: accepted.map((w) => `${w.arabicWord} (${w.french})`).join(', '),
      });

      return {
        words: accepted,
        rejectedCount,
        modelUsed: modelName,
        durationMs,
      };
    } catch (err) {
      lastErr = err;
      const details = logClassifiedRequestError(
        'génération lot de mots',
        modelName,
        err,
        nowMs() - startedAt,
        { letterId: letter.id, requestedCount: count }
      );
      recordGeminiTextServiceError(details, modelName);
      if (
        details.category === 'quota-daily' ||
        details.category === 'quota-rate' ||
        details.category === 'auth' ||
        details.category === 'aborted'
      ) {
        throw err;
      }
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

/**
 * Single-word selection helper kept for backward compatibility (uses real AbortSignal and
 * no longer sends the 89 static visual tokens in the prompt).
 */
export async function selectDynamicWordViaFirebaseAi(params: {
  letter: ArabicLetter;
  excludeWords: string[];
  excludeNormalized: Set<string>;
  purpose: FirebaseLiveWordPurpose;
  maxBaseLetters?: number;
  signal?: AbortSignal;
}): Promise<FirebaseSelectedWord> {
  const { letter, excludeWords, excludeNormalized, maxBaseLetters, signal } = params;
  const batch = await generateDynamicWordBatchViaFirebaseAi({
    letter,
    count: 1,
    excludeWords,
    excludeNormalized,
    signal,
    timeoutMs: 12_000,
  });

  const picked = batch.words.find((w) => {
    if (typeof maxBaseLetters !== 'number') return true;
    const baseLen = extractBaseArabicLetters(w.arabicWord).length;
    return baseLen >= 3 && baseLen <= maxBaseLetters;
  });

  if (!picked) {
    throw new Error('Aucun mot valide retourné');
  }

  return {
    arabicWord: picked.arabicWord,
    french: picked.french,
    suggestedVisualToken: 'custom',
    visual: parseVisualToken('custom', letter.illustrationId),
    hasExactStaticVisual: false,
    modelUsed: batch.modelUsed,
    source: 'gemini-text',
  };
}

/**
 * Generates an XSS-safe dotted vector SVG outline (`paths`, `circles`, `ellipses`)
 * in `viewBox="0 0 210 297"` via Firebase AI Logic (default `gemini-3.5-flash-lite`)
 * with real HTTP `AbortSignal` propagation.
 */
export async function generateDynamicSvgViaFirebaseAi(params: {
  arabicWord: string;
  french: string;
  signal?: AbortSignal;
  timeoutMs?: number;
}): Promise<DottedOutlineGeometry> {
  const { arabicWord, french, signal, timeoutMs = 20_000 } = params;

  const textStatus = getGeminiTextServiceStatus();
  if (textStatus.status !== 'available') {
    throw new Error(textStatus.reason || 'Service Gemini Texte temporairement suspendu');
  }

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

    const startedAt = nowMs();
    logFirebaseDiag('request-start', 'info', 'Début génération contour SVG', {
      model: modelName,
      source: 'gemini-text',
      arabicWord,
      french,
    });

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

      const result = await withAbortSignal(
        model.generateContent(prompt, buildSdkRequestOptions(signal, timeoutMs)),
        signal
      );
      const parsed = JSON.parse(result.response.text().trim());
      const sanitized = sanitizeDynamicOutline(parsed);
      if (sanitized) {
        recordGeminiTextServiceSuccess(modelName);
        logFirebaseDiag('request-ok', 'info', 'Contour SVG généré avec succès', {
          model: modelName,
          source: 'gemini-text',
          arabicWord,
          french,
          durationMs: Math.round(nowMs() - startedAt),
          pathCount: sanitized.paths.length,
        });
        return sanitized;
      }
      logFirebaseDiag('gemini-text', 'warn', 'Géométrie SVG rejetée par la validation XSS/cadre', {
        model: modelName,
        arabicWord,
        durationMs: Math.round(nowMs() - startedAt),
      });
      lastErr = new Error('Géométrie SVG rejetée par la validation');
    } catch (err) {
      lastErr = err;
      const details = logClassifiedRequestError(
        'génération contour SVG',
        modelName,
        err,
        nowMs() - startedAt,
        { arabicWord }
      );
      recordGeminiTextServiceError(details, modelName);
      if (
        details.category === 'quota-daily' ||
        details.category === 'quota-rate' ||
        details.category === 'auth' ||
        details.category === 'aborted'
      ) {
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
  const startedAt = nowMs();
  logFirebaseDiag('request-start', 'info', 'Début connexion Gemini Live (WebSocket)', {
    model: modelName,
    source: 'gemini-live',
    voice: LIVE_VOICE_NAME,
    transport: 'websocket',
    arabicWord,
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
      handshakeMs: Math.round(nowMs() - startedAt),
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

    if (pcmChunks.length === 0) return null;
    const rawBytes = concatUint8Arrays(pcmChunks);
    if (rawBytes.byteLength < 400) return null;

    const wavBytes = ensureWavBytes(rawBytes, detectedSampleRate);
    requestCounters.succeeded += 1;
    emitDiagnosticsChange();
    logFirebaseDiag('request-ok', 'info', 'Audio Kore reçu via Gemini Live', {
      model: modelName,
      source: 'gemini-live',
      voice: LIVE_VOICE_NAME,
      arabicWord,
      durationMs: Math.round(nowMs() - startedAt),
      rawBytes: rawBytes.byteLength,
      wavBytes: wavBytes.byteLength,
      sampleRate: detectedSampleRate,
    });

    return {
      audioBase64: uint8ArrayToBase64(wavBytes),
      mimeType: 'audio/wav',
      voice: LIVE_VOICE_NAME,
      modelUsed: modelName,
      source: 'gemini-live',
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

async function synthesizeAudioWithTtsHttps(
  ai: AI,
  arabicWord: string,
  signal?: AbortSignal,
  timeoutMs = 28_000
): Promise<FirebaseGeneratedAudio | null> {
  const ttsModelName = getHttpsTtsModelName();
  const startedAt = nowMs();

  logFirebaseDiag('request-start', 'info', 'Début synthèse audio Kore via Gemini TTS HTTPS', {
    model: ttsModelName,
    source: 'gemini-tts-https',
    voice: LIVE_VOICE_NAME,
    transport: 'https-tts',
    arabicWord,
  });

  const ttsModel = getGenerativeModel(ai, {
    model: ttsModelName,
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
      `Warm, cheerful native Modern Standard Arabic teacher for children. Pronounce only this Arabic word clearly and naturally in pure Modern Standard Arabic: ${arabicWord}`,
      buildSdkRequestOptions(signal, timeoutMs)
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
      requestCounters.succeeded += 1;
      httpsTtsCircuit = { status: 'available' };
      emitDiagnosticsChange();
      logFirebaseDiag('request-ok', 'info', 'Audio Kore reçu via Gemini TTS HTTPS', {
        model: ttsModelName,
        source: 'gemini-tts-https',
        voice: LIVE_VOICE_NAME,
        arabicWord,
        durationMs: Math.round(nowMs() - startedAt),
        rawBytes: rawBytes.byteLength,
        wavBytes: wavBytes.byteLength,
        sampleRate,
      });
      return {
        audioBase64: uint8ArrayToBase64(wavBytes),
        mimeType: 'audio/wav',
        voice: LIVE_VOICE_NAME,
        modelUsed: ttsModelName,
        source: 'gemini-tts-https',
      };
    }
  }

  logFirebaseDiag('gemini-live-audio', 'warn', 'Réponse Gemini TTS HTTPS sans données audio', {
    model: ttsModelName,
    arabicWord,
    durationMs: Math.round(nowMs() - startedAt),
  });
  return null;
}

/**
 * Generates pronunciation audio (Kore voice, WAV base64) via Firebase AI Logic.
 *
 * - Never retries Gemini Live WebSocket once App Check handshake incompatibility is established.
 * - Prioritizes Gemini TTS HTTPS (`gemini-2.5-flash-preview-tts`, voice `Kore`, with `X-Firebase-AppCheck`).
 * - Suspends ONLY the audio service on audio quota/404/failure — NEVER suspends `geminiText`!
 */
export async function generateDynamicAudioViaFirebaseAi(params: {
  arabicWord: string;
  signal?: AbortSignal;
  timeoutMs?: number;
}): Promise<FirebaseGeneratedAudio | null> {
  const { arabicWord, signal, timeoutMs = 28_000 } = params;
  const ai = getOrCreateFirebaseAi();

  const tokenCheck = await withAbortSignal(ensureAppCheckTokenReady(false), signal);
  if (tokenCheck.configured && !tokenCheck.ok) {
    throw new Error(tokenCheck.reason || 'App Check token unavailable');
  }

  const transport = getAudioTransportStatus();

  // 1. Prioritize Gemini TTS HTTPS (sends `X-Firebase-AppCheck` header reliably over HTTPS)
  if (!signal?.aborted && transport.httpsTts === 'available') {
    const ttsModelName = getHttpsTtsModelName();
    const ttsStart = nowMs();
    try {
      const ttsAudio = await synthesizeAudioWithTtsHttps(ai, arabicWord, signal, timeoutMs);
      if (ttsAudio) return ttsAudio;
    } catch (err) {
      const details = logClassifiedRequestError(
        'Gemini TTS HTTPS',
        ttsModelName,
        err,
        nowMs() - ttsStart,
        { transport: 'https-tts', arabicWord }
      );

      if (details.category === 'aborted') {
        throw err;
      }
      if (details.category === 'quota-daily') {
        httpsTtsCircuit = {
          status: 'daily-quota',
          reason: 'Quota journalier TTS HTTPS atteint',
          until: computeNextDailyQuotaResetTimestamp(),
        };
        emitDiagnosticsChange();
        return null;
      }
      if (details.category === 'quota-rate') {
        httpsTtsCircuit = {
          status: 'cooldown',
          reason: 'Limite temporaire TTS HTTPS',
          until: Date.now() + TRANSPORT_COOLDOWN_MS,
        };
        emitDiagnosticsChange();
        return null;
      }
      if (details.category === 'model-unavailable' || details.category === 'auth') {
        httpsTtsCircuit = {
          status: 'unavailable',
          reason: `${details.errorCode || details.category}: ${details.cause}`,
        };
        emitDiagnosticsChange();
        logFirebaseDiag(
          'gemini-live-audio',
          'warn',
          'Gemini TTS HTTPS indisponible — les mots et SVG continuent sans audio.',
          {
            model: ttsModelName,
            statusCode: details.statusCode,
            errorCode: details.errorCode,
          }
        );
      } else {
        httpsTtsCircuit = {
          status: 'cooldown',
          reason: details.cause,
          until: Date.now() + TRANSPORT_COOLDOWN_MS,
        };
        emitDiagnosticsChange();
      }
    }
  }

  // 2. Fallback to Gemini Live WebSocket ONLY if not already established as incompatible
  const updatedTransport = getAudioTransportStatus();
  if (!signal?.aborted && updatedTransport.liveWebSocket === 'available') {
    const liveCandidates = getLiveAudioModelCandidates();
    let allModelsUnavailable = true;

    for (const modelName of liveCandidates) {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      const attemptStart = nowMs();
      try {
        const audio = await synthesizeAudioWithLiveModel(ai, modelName, arabicWord, signal);
        if (audio) return audio;
        allModelsUnavailable = false;
      } catch (err) {
        const details = logClassifiedRequestError(
          'Gemini Live WebSocket',
          modelName,
          err,
          nowMs() - attemptStart,
          { transport: 'websocket', arabicWord }
        );

        if (details.category === 'aborted') {
          throw err;
        }
        if (details.category === 'live-handshake-incompatible' || details.category === 'auth') {
          liveWsCircuit = {
            status: 'incompatible',
            reason:
              'Handshake WebSocket rejeté (App Check appliqué sans en-tête WebSocket dans @firebase/ai@3.1.0)',
          };
          emitDiagnosticsChange();
          logFirebaseDiag(
            'gemini-live-connect',
            'warn',
            'Gemini Live WebSocket désactivé pour la session (incompatibilité App Check établie).',
            { model: modelName, errorCode: details.errorCode }
          );
          allModelsUnavailable = false;
          break;
        }
        if (details.category !== 'model-unavailable') {
          allModelsUnavailable = false;
          liveWsCircuit = {
            status: 'cooldown',
            reason: details.cause,
            until: Date.now() + TRANSPORT_COOLDOWN_MS,
          };
          emitDiagnosticsChange();
          break;
        }
      }
    }

    if (allModelsUnavailable && liveWsCircuit.status === 'available') {
      liveWsCircuit = {
        status: 'incompatible',
        reason: 'Modèles Gemini Live indisponibles (404)',
      };
      emitDiagnosticsChange();
    }
  }

  return null;
}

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
    const details = logClassifiedRequestError('initialisation Firebase AI Logic', 'init', err, 0);
    return {
      ready: false,
      reason: getFallbackReasonForError(err),
      category: details.category,
      appCheckMode: cachedAppCheckMode,
      appCheckTokenReady: false,
    };
  }

  const tokenStatus = await ensureAppCheckTokenReady(false);
  if (!tokenStatus.ok) {
    logOfflineFallback(
      'vérification App Check',
      tokenStatus.reason || 'App Check non prêt',
      tokenStatus.category,
      'Vérifier la configuration App Check / jeton de débogage'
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

function recordGeminiVocalServiceError(
  kind: FirebaseVocalErrorKind,
  modelName: string,
  reason: string
): { quotaState: VocalQuotaState; retryAt: number | null } {
  if (kind === 'aborted' || kind === 'format-incompatible' || kind === 'unconfigured') {
    return { quotaState: 'available', retryAt: null };
  }

  if (kind === 'quota-daily') {
    const retryAt = computeNextDailyQuotaResetTimestamp();
    geminiVocalCircuit = {
      status: 'daily-quota',
      model: modelName,
      reason: 'Quota journalier atteint pour le Test Vocal',
      retryAt,
    };
    emitDiagnosticsChange();
    return { quotaState: 'daily-quota', retryAt };
  }

  if (kind === 'quota-rate') {
    const retryAt = Date.now() + TEXT_COOLDOWN_MS;
    geminiVocalCircuit = {
      status: 'cooldown',
      model: modelName,
      reason: 'Limite temporaire de requêtes atteinte pour le Test Vocal',
      retryAt,
    };
    emitDiagnosticsChange();
    return { quotaState: 'rate-limit', retryAt };
  }

  if (kind === 'auth') {
    const retryAt = Date.now() + TRANSPORT_COOLDOWN_MS;
    geminiVocalCircuit = {
      status: 'auth-blocked',
      model: modelName,
      reason,
      retryAt,
    };
    emitDiagnosticsChange();
    return { quotaState: 'available', retryAt };
  }

  if (kind === 'model-unavailable') {
    geminiVocalCircuit = {
      status: 'unavailable',
      model: modelName,
      reason: `Modèle ${modelName} indisponible (404)`,
      retryAt: null,
    };
    emitDiagnosticsChange();
    return { quotaState: 'available', retryAt: null };
  }

  if (kind === 'network') {
    const retryAt = Date.now() + TEXT_COOLDOWN_MS;
    geminiVocalCircuit = {
      status: 'cooldown',
      model: modelName,
      reason: 'Erreur réseau temporaire',
      retryAt,
    };
    emitDiagnosticsChange();
    return { quotaState: 'cooldown', retryAt };
  }

  return { quotaState: 'available', retryAt: null };
}

function recordGeminiVocalServiceSuccess(modelName: string): void {
  requestCounters.succeeded += 1;
  geminiVocalCircuit = {
    status: 'available',
    model: modelName,
    reason: undefined,
    retryAt: null,
  };
  emitDiagnosticsChange();
}

export function buildVocalPracticePrompt(target: VocalTarget): string {
  return [
    'Tu aides un enfant à s’entraîner à l’oral en arabe standard. Écoute son enregistrement.',
    arabicLanguageAdapter.describeVocalTarget(target),
    'Utilise "correct" si le critère est rempli de façon reconnaissable, même avec un accent ou une hésitation.',
    'Utilise "incorrect" uniquement si une différence par rapport au critère est claire dans l’audio.',
    'Utilise "uncertain" si l’audio est trop bref, bruité, ambigu ou insuffisant pour trancher.',
    'Juge à partir du signal sonore. Une transcription concordante seule ne prouve pas la prononciation.',
    'Retourne seulement le champ JSON status. Ne retourne aucune transcription, citation de la voix ou note chiffrée.',
  ].join('\n');
}

/**
 * Evaluates a short Arabic pronunciation or reading recording via Firebase AI Logic
 * (`GoogleAIBackend`, Spark Free Tier, with Firebase App Check).
 *
 * - Completely independent from `httpsTtsCircuit`: exhausting TTS quota NEVER disables vocal evaluation.
 * - Never retries automatically on quota exhaustion (`quota-daily` or `quota-rate`).
 * - Never logs audio data, transcripts, API keys, or personal data.
 */
export async function evaluatePronunciationViaFirebaseAi(params: {
  audioBase64: string;
  mimeType: string;
  signal?: AbortSignal;
  timeoutMs?: number;
} & ({ target: VocalTarget } | {
  letter: string;
  arabicName: string;
  nameFr: string;
  phonetic?: string;
})): Promise<FirebaseVocalEvaluationResult> {
  const { audioBase64, mimeType, signal, timeoutMs = 15_000 } = params;
  const target = 'target' in params ? params.target : null;
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

  const modelName = getVocalEvaluationModelName();

  if (!isFirebaseAiConfigured()) {
    throw new FirebaseVocalEvaluationError({
      message: 'Firebase AI Logic non configuré.',
      kind: 'unconfigured',
      modelUsed: modelName,
      errorCode: 'FIREBASE_UNCONFIGURED',
      quotaState: 'available',
    });
  }

  const safeMime = normalizeGeminiAudioMimeType(mimeType);
  if (!safeMime) {
    throw new FirebaseVocalEvaluationError({
      message: 'Format audio non pris en charge par Gemini.',
      kind: 'format-incompatible',
      modelUsed: modelName,
      errorCode: 'UNSUPPORTED_AUDIO_MIME',
      quotaState: 'available',
    });
  }

  // Independent circuit check: never blocked by TTS quota, never multiplies calls on vocal quota exhaustion
  const vocalStatus = getGeminiVocalServiceStatus();
  if (vocalStatus.status === 'daily-quota') {
    throw new FirebaseVocalEvaluationError({
      message: vocalStatus.reason || 'Quota journalier atteint pour le Test Vocal.',
      kind: 'quota-daily',
      modelUsed: modelName,
      errorCode: 'VOCAL_DAILY_QUOTA_CIRCUIT',
      quotaState: 'daily-quota',
      retryAt: vocalStatus.retryAt ?? null,
    });
  }
  if (vocalStatus.status === 'cooldown') {
    throw new FirebaseVocalEvaluationError({
      message: vocalStatus.reason || 'Pause temporaire après limite de requêtes.',
      kind: 'quota-rate',
      modelUsed: modelName,
      errorCode: 'VOCAL_COOLDOWN_CIRCUIT',
      quotaState: 'cooldown',
      retryAt: vocalStatus.retryAt ?? null,
    });
  }

  const ai = getOrCreateFirebaseAi();
  const tokenCheck = await withAbortSignal(ensureAppCheckTokenReady(false), signal);
  if (tokenCheck.configured && !tokenCheck.ok) {
    const authKind: FirebaseVocalErrorKind =
      tokenCheck.category === 'network' ? 'network' : 'auth';
    const { quotaState, retryAt } = recordGeminiVocalServiceError(
      authKind,
      modelName,
      tokenCheck.reason || 'App Check refusé'
    );
    throw new FirebaseVocalEvaluationError({
      message: tokenCheck.reason || 'Autorisation App Check indisponible.',
      kind: authKind,
      modelUsed: modelName,
      errorCode: authKind === 'network' ? 'APPCHECK_NETWORK' : 'APPCHECK_DENIED',
      quotaState,
      retryAt,
    });
  }

  const prompt = 'target' in params ? buildVocalPracticePrompt(params.target) : [
    `Tu es un professeur bienveillant de langue arabe pour enfants.`,
    `Écoute attentivement l'enregistrement audio d'un élève (souvent une voix d'enfant).`,
    `La lettre arabe attendue est : "${params.letter}" (nom arabe : "${params.arabicName}", nom français : "${params.nameFr}", son : "[${params.phonetic || ''}]").`,
    `L'élève peut prononcer le nom complet de la lettre (ex: "${params.arabicName}") ou bien son son isolé (ex: "${params.phonetic || params.nameFr}").`,
    `Règles d'évaluation strictes et justes :`,
    `- Réponds status = "uncertain" si l'audio ne contient que du silence, un souffle, un bruit de fond ou un son trop bref/incompréhensible pour juger.`,
    `- Réponds status = "correct" si l'élève prononce la lettre attendue de façon reconnaissable (sois tolérant sur l'accent ou l'articulation d'un jeune enfant tant que c'est bien cette lettre).`,
    `- Réponds status = "incorrect" si l'élève prononce clairement une autre lettre ou un autre mot.`,
    `- Ne conserve aucune donnée et réponds uniquement en JSON français simple pour un enfant.`,
  ].join('\n');

  const audioPart: InlineDataPart = {
    type: 'inlineData',
    inlineData: {
      mimeType: safeMime,
      data: audioBase64,
    },
  };
  const textPart: TextPart = {
    type: 'text',
    text: prompt,
  };

  const startedAt = nowMs();

  try {
    const model = getGenerativeModel(ai, {
      model: modelName,
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: SchemaType.OBJECT,
          properties: {
            status: {
              type: SchemaType.STRING,
              description: 'Exactement "correct", "incorrect", ou "uncertain".',
            },
            ...(!target && {
              heardSummary: {
                type: SchemaType.STRING,
                description: 'Courte phrase bienveillante en français résumant ce qui a été entendu.',
              },
              tipFr: {
                type: SchemaType.STRING,
                description: 'Court conseil simple pour aider l’enfant si besoin.',
              },
            }),
          },
          required: target ? ['status'] : ['status', 'heardSummary', 'tipFr'],
        },
      },
    });

    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const result = await withAbortSignal(
      model.generateContent([audioPart, textPart], buildSdkRequestOptions(signal, timeoutMs)),
      signal
    );

    const raw = (result.response.text() ?? '{}').trim();
    const parsed = JSON.parse(raw) as {
      status?: string;
      heardSummary?: string;
      tipFr?: string;
    };

    const normalizedStatus =
      parsed.status === 'correct' ||
      parsed.status === 'incorrect' ||
      parsed.status === 'uncertain'
        ? parsed.status
        : 'uncertain';

    recordGeminiVocalServiceSuccess(modelName);

    return {
      status: normalizedStatus,
      heardSummary:
        !target && typeof parsed.heardSummary === 'string' && parsed.heardSummary.trim()
          ? parsed.heardSummary.trim()
          : '',
      tipFr:
        !target && typeof parsed.tipFr === 'string' && parsed.tipFr.trim() ? parsed.tipFr.trim() : '',
      modelUsed: modelName,
      service: 'firebase-ai',
    };
  } catch (err) {
    const details = logClassifiedRequestError(
      'évaluation vocale Gemini',
      modelName,
      err,
      nowMs() - startedAt,
      { mimeType: safeMime },
      false
    );

    let kind: FirebaseVocalErrorKind = 'unknown';
    if (details.category === 'aborted') {
      kind = 'aborted';
    } else if (details.category === 'quota-daily') {
      kind = 'quota-daily';
    } else if (details.category === 'quota-rate') {
      kind = 'quota-rate';
    } else if (details.category === 'auth') {
      kind = 'auth';
    } else if (details.category === 'model-unavailable') {
      kind = 'model-unavailable';
    } else if (details.category === 'network') {
      kind = 'network';
    } else if (
      details.statusCode === 400 ||
      /unsupported.*mime|invalid.*audio|invalid_argument|unable to process.*audio|codec/i.test(
        details.cause
      )
    ) {
      kind = 'format-incompatible';
    }

    const { quotaState, retryAt } = recordGeminiVocalServiceError(kind, modelName, 'Erreur d’évaluation vocale');

    throw new FirebaseVocalEvaluationError({
      message: 'L’évaluation vocale a échoué.',
      kind,
      modelUsed: modelName,
      errorCode: details.errorCode,
      statusCode: details.statusCode,
      quotaState,
      retryAt,
    });
  }
}

export { ALLOWED_VISUAL_TOKENS_SET };

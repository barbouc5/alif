import { useEffect, useState } from 'react';
import { ArabicLetter } from '../data/arabicCurriculum';
import { AudioManifest } from './audioInventory';
import { type AlifWordEntry, normalizeArabicKey } from './alifWordBank';
import {
  canAttemptOnlineRequest,
  getAudioConfigSnapshot,
  getAudioMode,
  markLiveAvailable,
  reportAuthFailure,
  reportDailyQuotaExhausted,
  reportTemporaryOnlineFailure,
  subscribeAudioConfig,
} from './audioModeConfig';
import { sanitizeDynamicOutline } from './drawingOutlineShapes';
import {
  enforceDynamicCacheLimits,
  getCacheEpoch,
  getCachedDynamicAudio,
  getCachedDynamicSvg,
  getCachedDynamicWordsForLetter,
  getDynamicCacheLimitState,
  hydrateAllDynamicWords,
  hydrateDynamicWordsForLetter,
  isDynamicCacheLimitReached,
  putCachedDynamicAudio,
  putCachedDynamicSvg,
  putCachedDynamicWord,
  registerGenerationController,
  subscribeDynamicCache,
} from './dynamicCacheService';
import {
  CurriculumEnrichmentContext,
  DEFAULT_WORD_BATCH_SIZE,
  FirebaseBatchWordResult,
  FirebaseGeneratedAudio,
  classifyFirebaseError,
  generateDynamicAudioViaFirebaseAi,
  generateDynamicSvgViaFirebaseAi,
  generateDynamicWordBatchViaFirebaseAi,
  getFallbackReasonForError,
  getFirebaseServiceDiagnostics,
  getGeminiTextServiceStatus,
  isAnyDynamicAudioServiceAvailable,
  isFirebaseAiConfigured,
  logFirebaseDiag,
  subscribeFirebaseDiagnostics,
} from './firebaseAiService';

export type { CurriculumEnrichmentContext };
import {
  findStaticAudioForWord,
  findStaticVisualForWord,
  getAllStaticWords,
  getStaticWordsForLetter,
} from './staticResourceService';

/**
 * Shared Lightweight Background Enrichment Service (ALIF-DYNAMIC-PERFORMANCE-03).
 *
 * Design principles:
 * - Zero UI blocking: all Gemini calls execute asynchronously in the background.
 * - Single shared queue with configurable concurrency (default: 1) and task deduplication.
 * - Enriches ONLY the currently active letter (never all 28 letters simultaneously).
 * - Batch word generation (default: 6 brand-new words per call, centrally configurable),
 *   excluding both static and cached dynamic words, without injecting static visual tokens.
 * - Strict resource independence: validated words, SVGs, and Kore audios are persisted
 *   independently. Audio unavailability/quota NEVER discards words/SVGs and NEVER blocks
 *   or monopolizes the queue for word or SVG tasks.
 * - Real HTTP AbortSignal cancellation on offline switch, backgrounding, app exit, or cache clear.
 */

export interface DynamicEnrichmentConfig {
  batchSize: number;
  maxConcurrency: number;
  maxDynamicWordsPerLetter: number;
  minDynamicWordsTarget: number;
  maxPendingTasks: number;
  wordBatchTimeoutMs: number;
  svgTimeoutMs: number;
  audioTimeoutMs: number;
  letterBatchCooldownMs: number;
  maxTaskAttempts: number;
}

const DEFAULT_ENRICHMENT_CONFIG: DynamicEnrichmentConfig = {
  batchSize: DEFAULT_WORD_BATCH_SIZE, // 6 new words per batch by default
  maxConcurrency: 1,
  maxDynamicWordsPerLetter: 12,
  minDynamicWordsTarget: DEFAULT_WORD_BATCH_SIZE,
  maxPendingTasks: 24,
  wordBatchTimeoutMs: 22_000,
  svgTimeoutMs: 20_000,
  audioTimeoutMs: 28_000,
  letterBatchCooldownMs: 45_000,
  maxTaskAttempts: 2,
};

let enrichmentConfig: DynamicEnrichmentConfig = { ...DEFAULT_ENRICHMENT_CONFIG };

export type EnrichmentTaskType = 'words' | 'svg' | 'audio';

export type EnrichmentStateKind =
  | 'offline'
  | 'active'
  | 'waiting'
  | 'suspended'
  | 'unavailable';

export interface EnrichmentStatusSnapshot {
  state: EnrichmentStateKind;
  label: string;
  detail: string | null;
  queuedTasks: number;
  activeTaskType: EnrichmentTaskType | null;
  activeLetterId: string | null;
  pendingByType: {
    words: number;
    svg: number;
    audio: number;
  };
}

interface WordBatchTask {
  type: 'words';
  key: string;
  letter: ArabicLetter;
  manifest: AudioManifest | null;
  curriculumContext?: CurriculumEnrichmentContext;
  enqueuedAt: number;
}

interface SvgTask {
  type: 'svg';
  key: string;
  letterId: string;
  arabicWord: string;
  french: string;
  enqueuedAt: number;
}

interface AudioTask {
  type: 'audio';
  key: string;
  letterId: string;
  arabicWord: string;
  manifest: AudioManifest | null;
  enqueuedAt: number;
}

type EnrichmentTask = WordBatchTask | SvgTask | AudioTask;

export interface DynamicEnrichmentTestHooks {
  isBackendReady?: () => boolean;
  isTextServiceAvailable?: () => boolean;
  isAudioServiceAvailable?: () => boolean;
  generateWordBatch?: (params: {
    letter: ArabicLetter;
    excludeArabicWords: string[];
    batchSize: number;
    curriculumContext?: CurriculumEnrichmentContext;
    signal: AbortSignal;
  }) => Promise<FirebaseBatchWordResult>;
  generateSvg?: (params: {
    arabicWord: string;
    french: string;
    signal: AbortSignal;
  }) => Promise<unknown>;
  generateAudio?: (params: {
    arabicWord: string;
    signal: AbortSignal;
  }) => Promise<FirebaseGeneratedAudio | null>;
}

let testHooks: DynamicEnrichmentTestHooks | null = null;

// Internal queue & lifecycle state
const pendingQueue: EnrichmentTask[] = [];
const activeTaskKeys = new Set<string>();
const activeControllers = new Set<AbortController>();
const failedAttemptsByKey = new Map<string, number>();
const lastBatchAttemptByLetter = new Map<string, number>();
const statusListeners = new Set<() => void>();

let activeTaskType: EnrichmentTaskType | null = null;
let activeLetterId: string | null = null;
let activeCount = 0;
let pendingInspectionCount = 0;
let pausedByLifecycle = false;
let pumpScheduled = false;
let deferredRetryTimer: ReturnType<typeof setTimeout> | null = null;
let lifecycleListenersBound = false;
let lastObservedCacheEpoch = getCacheEpoch();
let lastAudioServiceAvailable = true;
let activeCurriculumContextKey: string | null = null;
let enrichmentContextEpoch = 0;
let activeCurriculumExtraStaticWords: readonly AlifWordEntry[] = [];

/**
 * Returns the monotonic curriculum-context epoch incremented on every school-level switch.
 * Async callers capture this epoch before starting and discard stale results if it changes.
 */
export function getEnrichmentContextEpoch(): number {
  return enrichmentContextEpoch;
}

/**
 * Updates the active curriculum context for background enrichment:
 * - Keeps active curriculum pack static words in the Gemini exclusion list (zero duplication of 2P/3P+ words).
 * - When the curriculum context key changes (e.g. `1P` -> `2P`), increments `enrichmentContextEpoch` and
 *   aborts/clears queued enrichment tasks belonging to the previous context WITHOUT touching or clearing
 *   the persistent dynamic cache (`alif_dynamic_cache_v1`).
 */
export function notifyCurriculumContextChanged(
  contextKey: string,
  extraStaticWords: readonly AlifWordEntry[] = []
): boolean {
  activeCurriculumExtraStaticWords = extraStaticWords;
  const normalizedKey = contextKey.trim();
  if (!normalizedKey) return false;
  if (activeCurriculumContextKey === null) {
    activeCurriculumContextKey = normalizedKey;
    return false;
  }
  if (activeCurriculumContextKey === normalizedKey) {
    return false;
  }
  activeCurriculumContextKey = normalizedKey;
  enrichmentContextEpoch += 1;
  resetEnrichmentQueue(`curriculum-context-changed:${normalizedKey}`);
  return true;
}

/**
 * Updates only the extra static words excluded from Gemini word batches without resetting the queue.
 */
export function setActiveCurriculumExtraStaticWords(
  extraStaticWords: readonly AlifWordEntry[]
): void {
  activeCurriculumExtraStaticWords = extraStaticWords;
}

export function getDynamicEnrichmentConfig(): DynamicEnrichmentConfig {
  return { ...enrichmentConfig };
}

export function configureDynamicEnrichment(partial: Partial<DynamicEnrichmentConfig>): void {
  enrichmentConfig = {
    ...enrichmentConfig,
    ...partial,
  };
  if (enrichmentConfig.batchSize < 1) enrichmentConfig.batchSize = 1;
  if (enrichmentConfig.maxConcurrency < 1) enrichmentConfig.maxConcurrency = 1;
}

/**
 * Optional deterministic test hooks used solely by automated verification suites.
 * Production builds leave this null and call `firebaseAiService` directly.
 */
export function setDynamicEnrichmentTestHooks(hooks: DynamicEnrichmentTestHooks | null): void {
  testHooks = hooks;
  emitStatusChange();
}

function isBackendConfigured(): boolean {
  if (testHooks?.isBackendReady) return testHooks.isBackendReady();
  return isFirebaseAiConfigured();
}

function canRunTextTask(): boolean {
  if (pausedByLifecycle) return false;
  if (isDynamicCacheLimitReached()) return false;
  if (getAudioMode() !== 'gemini-live') return false;
  if (!isBackendConfigured()) return false;
  const gate = canAttemptOnlineRequest('gemini-live');
  if (!gate.allowed) return false;
  if (testHooks?.isTextServiceAvailable) {
    return testHooks.isTextServiceAvailable();
  }
  return getGeminiTextServiceStatus().status === 'available';
}

function canRunAudioTask(): boolean {
  if (pausedByLifecycle) return false;
  if (isDynamicCacheLimitReached()) return false;
  if (getAudioMode() !== 'gemini-live') return false;
  if (!isBackendConfigured()) return false;
  const gate = canAttemptOnlineRequest('gemini-live');
  if (!gate.allowed) return false;
  if (testHooks?.isAudioServiceAvailable) {
    return testHooks.isAudioServiceAvailable();
  }
  return isAnyDynamicAudioServiceAvailable();
}

function computeStatusSnapshot(): EnrichmentStatusSnapshot {
  const audioSnap = getAudioConfigSnapshot();
  const pendingByType = { words: 0, svg: 0, audio: 0 };
  for (const task of pendingQueue) {
    pendingByType[task.type] += 1;
  }

  if (audioSnap.mode === 'mp3') {
    return {
      state: 'offline',
      label: 'inactif',
      detail: 'Mode local manuel actif',
      queuedTasks: 0,
      activeTaskType: null,
      activeLetterId: null,
      pendingByType,
    };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      state: 'unavailable',
      label: 'indisponible',
      detail: 'Appareil hors connexion',
      queuedTasks: pendingQueue.length,
      activeTaskType: null,
      activeLetterId: null,
      pendingByType,
    };
  }

  if (!isBackendConfigured()) {
    return {
      state: 'unavailable',
      label: 'indisponible',
      detail: 'Firebase AI Logic non configuré',
      queuedTasks: pendingQueue.length,
      activeTaskType: null,
      activeLetterId: null,
      pendingByType,
    };
  }

  const fbDiag = getFirebaseServiceDiagnostics();
  const textStatus = testHooks?.isTextServiceAvailable
    ? testHooks.isTextServiceAvailable()
      ? 'available'
      : 'unavailable'
    : fbDiag.services.geminiText.status;

  if (activeCount > 0) {
    const taskLabel =
      activeTaskType === 'words'
        ? 'Génération de nouveaux mots en arrière-plan'
        : activeTaskType === 'svg'
        ? 'Génération d’illustration SVG en arrière-plan'
        : 'Génération audio Kore en arrière-plan';
    return {
      state: 'active',
      label: 'actif',
      detail: taskLabel,
      queuedTasks: pendingQueue.length,
      activeTaskType,
      activeLetterId,
      pendingByType,
    };
  }

  if (pausedByLifecycle) {
    return {
      state: 'suspended',
      label: 'suspendu',
      detail: 'Enrichissement en pause (application en arrière-plan)',
      queuedTasks: pendingQueue.length,
      activeTaskType: null,
      activeLetterId: null,
      pendingByType,
    };
  }

  const limitState = getDynamicCacheLimitState();
  if (limitState.limitReached) {
    return {
      state: 'suspended',
      label: limitState.physicalQuotaReached
        ? 'espace insuffisant'
        : 'capacité atteinte',
      detail: limitState.physicalQuotaReached
        ? 'Capacité physique du navigateur ou de l’appareil insuffisante — enrichissement en pause sans suppression.'
        : `${limitState.reason || 'Capacité maximale configurée atteinte'} — enrichissement en pause sans suppression. Augmente la capacité ou vide le cache dans les réglages.`,
      queuedTasks: pendingQueue.length,
      activeTaskType: null,
      activeLetterId: null,
      pendingByType,
    };
  }

  if (
    audioSnap.operationalState === 'daily_quota_suspended' ||
    textStatus === 'daily-quota'
  ) {
    return {
      state: 'suspended',
      label: 'suspendu',
      detail: audioSnap.recoveryCondition || 'Quota journalier gratuit atteint',
      queuedTasks: pendingQueue.length,
      activeTaskType: null,
      activeLetterId: null,
      pendingByType,
    };
  }

  if (
    audioSnap.operationalState === 'auth_blocked' ||
    textStatus === 'auth-blocked' ||
    textStatus === 'unavailable'
  ) {
    return {
      state: 'unavailable',
      label: 'indisponible',
      detail: audioSnap.lastFallbackReason || fbDiag.services.geminiText.reason || 'Service Gemini indisponible',
      queuedTasks: pendingQueue.length,
      activeTaskType: null,
      activeLetterId: null,
      pendingByType,
    };
  }

  if (
    audioSnap.operationalState === 'temporary_fallback' ||
    textStatus === 'cooldown'
  ) {
    return {
      state: 'suspended',
      label: 'suspendu',
      detail: audioSnap.recoveryCondition || 'Pause temporaire avant reprise automatique',
      queuedTasks: pendingQueue.length,
      activeTaskType: null,
      activeLetterId: null,
      pendingByType,
    };
  }

  // Note: If audio transport alone is unavailable/suspended while Gemini Text is available,
  // enrichment remains operational (`en attente` / `actif`), NEVER flipped to `Local` or `indisponible`.
  const audioNote =
    !canRunAudioTask() && pendingByType.audio > 0
      ? 'Mots et SVG actifs (audio dynamique temporairement indisponible)'
      : pendingQueue.length > 0
      ? 'Tâches d’enrichissement en file d’attente'
      : 'Prêt à enrichir la lettre active en arrière-plan';

  return {
    state: 'waiting',
    label: 'en attente',
    detail: audioNote,
    queuedTasks: pendingQueue.length,
    activeTaskType: null,
    activeLetterId: null,
    pendingByType,
  };
}

let cachedStatusSnapshot: EnrichmentStatusSnapshot = computeStatusSnapshot();

function emitStatusChange(): void {
  cachedStatusSnapshot = computeStatusSnapshot();
  for (const listener of statusListeners) {
    try {
      listener();
    } catch {
      // Keep listeners isolated
    }
  }
}

export function getEnrichmentStatus(): EnrichmentStatusSnapshot {
  cachedStatusSnapshot = computeStatusSnapshot();
  return cachedStatusSnapshot;
}

export function subscribeEnrichmentStatus(listener: () => void): () => void {
  statusListeners.add(listener);
  return () => {
    statusListeners.delete(listener);
  };
}

export function useEnrichmentStatus(): EnrichmentStatusSnapshot {
  const [snap, setSnap] = useState<EnrichmentStatusSnapshot>(() => getEnrichmentStatus());

  useEffect(() => {
    setSnap(getEnrichmentStatus());
    const unsubStatus = subscribeEnrichmentStatus(() => setSnap(getEnrichmentStatus()));
    const unsubAudio = subscribeAudioConfig(() => setSnap(getEnrichmentStatus()));
    const unsubFb = subscribeFirebaseDiagnostics(() => setSnap(getEnrichmentStatus()));
    const unsubCache = subscribeDynamicCache(() => setSnap(getEnrichmentStatus()));
    return () => {
      unsubStatus();
      unsubAudio();
      unsubFb();
      unsubCache();
    };
  }, []);

  return snap;
}

function clearDeferredRetryTimer(): void {
  if (deferredRetryTimer !== null) {
    clearTimeout(deferredRetryTimer);
    deferredRetryTimer = null;
  }
}

function scheduleDeferredRetry(delayMs: number): void {
  clearDeferredRetryTimer();
  if (pendingQueue.length === 0) return;
  const bounded = Math.max(1_000, Math.min(delayMs, 65_000));
  deferredRetryTimer = setTimeout(() => {
    deferredRetryTimer = null;
    schedulePump();
  }, bounded);
}

function enqueueTask(task: EnrichmentTask): boolean {
  if (activeTaskKeys.has(task.key)) return false;
  if (pendingQueue.some((t) => t.key === task.key)) return false;
  const attempts = failedAttemptsByKey.get(task.key) ?? 0;
  if (attempts >= enrichmentConfig.maxTaskAttempts) return false;

  if (pendingQueue.length >= enrichmentConfig.maxPendingTasks) {
    // Drop oldest audio task first to preserve room for words/SVG, otherwise drop oldest task
    const audioIdx = pendingQueue.findIndex((t) => t.type === 'audio');
    if (audioIdx >= 0) {
      pendingQueue.splice(audioIdx, 1);
    } else if (task.type !== 'audio') {
      pendingQueue.shift();
    } else {
      return false;
    }
  }

  pendingQueue.push(task);
  emitStatusChange();
  schedulePump();
  return true;
}

function pickNextRunnableTaskIndex(): number {
  const textOk = canRunTextTask();
  const audioOk = canRunAudioTask();

  // Priority 1: Finish missing SVGs of already-cached partial words FIRST (only when Gemini Text is available)
  if (textOk) {
    const svgIdx = pendingQueue.findIndex((t) => t.type === 'svg');
    if (svgIdx >= 0) return svgIdx;
  }

  // Priority 2: Finish missing Kore audios of already-cached partial words BEFORE generating another word batch
  // (skipped immediately if audio transport is suspended/quota-exhausted — NEVER blocks SVGs or words!)
  if (audioOk) {
    const audioIdx = pendingQueue.findIndex((t) => t.type === 'audio');
    if (audioIdx >= 0) return audioIdx;
  }

  // Priority 3: Generate a new word batch (runs immediately on cold letters with 0 partial tasks,
  // or after existing partial entries are finalized)
  if (textOk) {
    const wordIdx = pendingQueue.findIndex((t) => t.type === 'words');
    if (wordIdx >= 0) return wordIdx;
  }

  return -1;
}

function schedulePump(): void {
  if (pumpScheduled) return;
  pumpScheduled = true;
  queueMicrotask(() => {
    pumpScheduled = false;
    void pumpQueue();
  });
}

async function pumpQueue(): Promise<void> {
  if (pausedByLifecycle || getAudioMode() !== 'gemini-live') {
    emitStatusChange();
    return;
  }

  while (activeCount < enrichmentConfig.maxConcurrency) {
    const idx = pickNextRunnableTaskIndex();
    if (idx < 0) {
      // If there are still queued tasks waiting on a cooldown/recovery window, schedule a gentle check
      if (pendingQueue.length > 0) {
        const audioSnap = getAudioConfigSnapshot();
        const fbDiag = getFirebaseServiceDiagnostics();
        const nextRetryAt =
          audioSnap.retryAt ||
          fbDiag.services.geminiText.retryAt ||
          fbDiag.services.geminiTtsHttps.retryAt;
        if (nextRetryAt && nextRetryAt > Date.now() && nextRetryAt - Date.now() < 120_000) {
          scheduleDeferredRetry(nextRetryAt - Date.now() + 500);
        }
      }
      break;
    }

    const [task] = pendingQueue.splice(idx, 1);
    activeCount += 1;
    activeTaskKeys.add(task.key);
    activeTaskType = task.type;
    activeLetterId = task.type === 'words' ? task.letter.id : task.letterId;
    emitStatusChange();

    const contextEpoch = enrichmentContextEpoch;
    const cacheEpoch = getCacheEpoch();
    void executeTask(task).then((paused) => {
      activeCount = Math.max(0, activeCount - 1);
      activeTaskKeys.delete(task.key);
      if (activeCount === 0) {
        activeTaskType = null;
        activeLetterId = null;
      }
      if (paused && contextEpoch === enrichmentContextEpoch && cacheEpoch === getCacheEpoch() &&
          getAudioMode() === 'gemini-live') {
        enqueueTask(task);
      }
      emitStatusChange();
      if (pendingQueue.length > 0 && !pausedByLifecycle && getAudioMode() === 'gemini-live') {
        schedulePump();
      }
    });
  }
}

async function executeTask(task: EnrichmentTask): Promise<boolean> {
  const epochAtStart = getCacheEpoch();
  const contextEpochAtStart = enrichmentContextEpoch;
  const controller = new AbortController();
  const unregisterGlobal = registerGenerationController(controller);
  activeControllers.add(controller);

  const timeoutMs =
    task.type === 'words'
      ? enrichmentConfig.wordBatchTimeoutMs
      : task.type === 'svg'
      ? enrichmentConfig.svgTimeoutMs
      : enrichmentConfig.audioTimeoutMs;

  const timer = setTimeout(() => {
    controller.abort();
  }, timeoutMs);

  try {
    if (task.type === 'words') {
      await runWordBatchTask(task, controller.signal, epochAtStart, contextEpochAtStart);
    } else if (task.type === 'svg') {
      await runSvgTask(task, controller.signal, epochAtStart, contextEpochAtStart);
    } else {
      await runAudioTask(task, controller.signal, epochAtStart, contextEpochAtStart);
    }
  } catch (err) {
    const category = classifyFirebaseError(err);
    const aborted = controller.signal.aborted || category === 'aborted';

    if (!aborted) {
      failedAttemptsByKey.set(task.key, (failedAttemptsByKey.get(task.key) ?? 0) + 1);
    }

    // Audio errors NEVER alter global online status or block text/SVG enrichment!
    if (task.type !== 'audio' && !aborted) {
      const reason = getFallbackReasonForError(err);
      if (category === 'quota-daily') {
        reportDailyQuotaExhausted(reason, `enrichment:${task.type}`);
      } else if (category === 'auth') {
        reportAuthFailure(reason, `enrichment:${task.type}`);
      } else if (category === 'quota-rate' || category === 'network') {
        reportTemporaryOnlineFailure(reason, {
          category,
          context: `enrichment:${task.type}`,
        });
      }
    }

    logFirebaseDiag('enrichment', aborted ? 'info' : 'warn', `Tâche ${task.type} interrompue ou échouée`, {
      taskKey: task.key,
      taskType: task.type,
      aborted,
      category,
    });
  } finally {
    clearTimeout(timer);
    activeControllers.delete(controller);
    unregisterGlobal();
  }
  return controller.signal.reason === lifecycleAbortReason;
}

async function runWordBatchTask(
  task: WordBatchTask,
  signal: AbortSignal,
  epochAtStart: number,
  contextEpochAtStart: number
): Promise<void> {
  if (isDynamicCacheLimitReached()) return;
  const { letter, manifest } = task;

  // Build strict exclusion list: ALL static words (historical + active curriculum packs) + cached dynamic words
  const staticForLetter = getStaticWordsForLetter(letter, manifest);
  const allStatic = [...getAllStaticWords(manifest), ...activeCurriculumExtraStaticWords];
  const existingDynamic = await getCachedDynamicWordsForLetter(letter.id);

  if (
    signal.aborted ||
    getCacheEpoch() !== epochAtStart ||
    enrichmentContextEpoch !== contextEpochAtStart ||
    getAudioMode() !== 'gemini-live' ||
    isDynamicCacheLimitReached()
  ) {
    return;
  }

  const remainingCapacity = Math.max(
    0,
    enrichmentConfig.maxDynamicWordsPerLetter - existingDynamic.length
  );
  if (remainingCapacity === 0) return;

  const targetBatchSize = Math.min(enrichmentConfig.batchSize, remainingCapacity);

  const staticNormSet = new Set<string>(
    allStatic.map((w) => normalizeArabicKey(w.arabicWord)).filter(Boolean)
  );
  const dynamicNormSet = new Set<string>(
    existingDynamic.map((w) => w.normalizedArabic).filter(Boolean)
  );
  const excludeArabicWords = Array.from(
    new Set([
      ...staticForLetter.map((w) => w.arabicWord),
      ...activeCurriculumExtraStaticWords.map((w) => w.arabicWord),
      ...existingDynamic.map((w) => w.arabicWord),
    ])
  );

  const excludeNormalized = new Set<string>([...staticNormSet, ...dynamicNormSet]);

  const result = testHooks?.generateWordBatch
    ? await testHooks.generateWordBatch({
        letter,
        excludeArabicWords,
        batchSize: targetBatchSize,
        curriculumContext: task.curriculumContext,
        signal,
      })
    : await generateDynamicWordBatchViaFirebaseAi({
        letter,
        count: targetBatchSize,
        excludeWords: excludeArabicWords,
        excludeNormalized,
        curriculumContext: task.curriculumContext,
        signal,
        timeoutMs: enrichmentConfig.wordBatchTimeoutMs,
      });

  if (
    signal.aborted ||
    getCacheEpoch() !== epochAtStart ||
    enrichmentContextEpoch !== contextEpochAtStart ||
    getAudioMode() !== 'gemini-live'
  ) {
    return;
  }

  markLiveAvailable();

  let savedCount = 0;
  let skippedExisting = 0;

  for (const candidate of result.words) {
    if (
      signal.aborted ||
      getCacheEpoch() !== epochAtStart ||
      enrichmentContextEpoch !== contextEpochAtStart ||
      isDynamicCacheLimitReached()
    ) {
      break;
    }
    const norm = normalizeArabicKey(candidate.arabicWord);
    if (!norm || staticNormSet.has(norm) || dynamicNormSet.has(norm)) {
      skippedExisting += 1;
      continue;
    }

    // Check locally if an exact static visual exists (without sending static tokens to Gemini!)
    const staticVisual = findStaticVisualForWord(candidate.arabicWord);
    const saved = await putCachedDynamicWord({
      letterId: letter.id,
      arabicWord: candidate.arabicWord,
      french: candidate.french,
      visualToken: staticVisual?.token,
      expectedEpoch: epochAtStart,
    });

    if (!saved) continue;
    dynamicNormSet.add(norm);
    savedCount += 1;

    // Independently enqueue ONLY missing SVG and missing audio
    if (!staticVisual) {
      const existingSvg = await getCachedDynamicSvg(saved.arabicWord);
      if (!existingSvg) {
        enqueueTask({
          type: 'svg',
          key: `svg:${norm}`,
          letterId: letter.id,
          arabicWord: saved.arabicWord,
          french: saved.french,
          enqueuedAt: Date.now(),
        });
      }
    }

    const staticAudio = findStaticAudioForWord(saved.arabicWord, manifest);
    if (!staticAudio) {
      const existingAudio = await getCachedDynamicAudio(saved.arabicWord);
      if (!existingAudio) {
        enqueueTask({
          type: 'audio',
          key: `audio:${norm}`,
          letterId: letter.id,
          arabicWord: saved.arabicWord,
          manifest,
          enqueuedAt: Date.now(),
        });
      }
    }
  }

  logFirebaseDiag('enrichment', 'info', 'Lot de nouveaux mots enregistré dans le cache dynamique', {
    letterId: letter.id,
    requestedBatchSize: targetBatchSize,
    receivedValid: result.words.length,
    savedNewWords: savedCount,
    skippedExisting,
    rejectedByValidation: result.rejectedCount,
    model: result.modelUsed,
    durationMs: result.durationMs,
  });
}

async function runSvgTask(
  task: SvgTask,
  signal: AbortSignal,
  epochAtStart: number,
  contextEpochAtStart: number
): Promise<void> {
  if (isDynamicCacheLimitReached()) return;
  // Re-check local static + cache before spending an API call
  if (findStaticVisualForWord(task.arabicWord)) return;
  if (await getCachedDynamicSvg(task.arabicWord)) return;
  if (isDynamicCacheLimitReached()) return;

  const rawOutline = testHooks?.generateSvg
    ? await testHooks.generateSvg({
        arabicWord: task.arabicWord,
        french: task.french,
        signal,
      })
    : await generateDynamicSvgViaFirebaseAi({
        arabicWord: task.arabicWord,
        french: task.french,
        signal,
      });

  if (
    signal.aborted ||
    getCacheEpoch() !== epochAtStart ||
    enrichmentContextEpoch !== contextEpochAtStart ||
    getAudioMode() !== 'gemini-live'
  ) {
    return;
  }

  const safeOutline = sanitizeDynamicOutline(rawOutline);
  if (!safeOutline) {
    failedAttemptsByKey.set(task.key, (failedAttemptsByKey.get(task.key) ?? 0) + 1);
    return;
  }

  await putCachedDynamicSvg({
    arabicWord: task.arabicWord,
    french: task.french,
    outline: safeOutline,
    expectedEpoch: epochAtStart,
  });

  markLiveAvailable();
  logFirebaseDiag('enrichment', 'info', 'SVG dynamique généré et mis en cache', {
    letterId: task.letterId,
    arabicWord: task.arabicWord,
    french: task.french,
  });
}

async function runAudioTask(
  task: AudioTask,
  signal: AbortSignal,
  epochAtStart: number,
  contextEpochAtStart: number
): Promise<void> {
  if (isDynamicCacheLimitReached()) return;
  // Re-check local static + cache before spending an API call
  if (findStaticAudioForWord(task.arabicWord, task.manifest)) return;
  if (await getCachedDynamicAudio(task.arabicWord)) return;
  if (isDynamicCacheLimitReached()) return;

  const generated = testHooks?.generateAudio
    ? await testHooks.generateAudio({
        arabicWord: task.arabicWord,
        signal,
      })
    : await generateDynamicAudioViaFirebaseAi({
        arabicWord: task.arabicWord,
        signal,
      });

  if (
    signal.aborted ||
    getCacheEpoch() !== epochAtStart ||
    enrichmentContextEpoch !== contextEpochAtStart ||
    getAudioMode() !== 'gemini-live'
  ) {
    return;
  }

  if (!generated || typeof generated.audioBase64 !== 'string') {
    // If audio generation was paused due to quota/cooldown suspension, do NOT burn retry attempts:
    // keep the task eligible so partial entries automatically receive Kore audio once quota resets.
    if (canRunAudioTask()) {
      failedAttemptsByKey.set(task.key, (failedAttemptsByKey.get(task.key) ?? 0) + 1);
    } else if (!pendingQueue.some((t) => t.key === task.key)) {
      pendingQueue.push({ ...task, enqueuedAt: Date.now() });
    }
    return;
  }

  const stored = await putCachedDynamicAudio({
    arabicWord: task.arabicWord,
    audioBase64: generated.audioBase64,
    mimeType: generated.mimeType || 'audio/wav',
    voice: generated.voice || 'Kore',
    expectedEpoch: epochAtStart,
  });

  if (stored) {
    logFirebaseDiag('enrichment', 'info', 'Audio Kore dynamique généré et mis en cache', {
      letterId: task.letterId,
      arabicWord: task.arabicWord,
      audioSource: generated.source,
      model: generated.modelUsed,
      bytes: stored.record.byteLength,
    });
  }
}

/**
 * Triggers non-blocking background enrichment for ONLY the currently active letter.
 * Safe to call on every letter selection or word refresh (strictly deduplicated & rate-bounded).
 * Never blocks the caller and never enriches all 28 letters simultaneously.
 */
let lastRequestedLetterContext: {
  letter: ArabicLetter;
  manifest: AudioManifest | null;
  options?: { forceBatch?: boolean; curriculumContext?: CurriculumEnrichmentContext };
} | null = null;
let lastObservedCacheLimitReached = isDynamicCacheLimitReached();
const pendingLetterInspections = new Set<string>();
const lifecycleAbortReason = 'alif-enrichment-paused';

export interface CurriculumRefreshCandidate {
  readonly letter: ArabicLetter;
  readonly curriculumContext: CurriculumEnrichmentContext;
}

/** Runs an inventory only, then hands useful work to the existing bounded queue. */
export async function refreshCurriculumResources(
  candidates: readonly CurriculumRefreshCandidate[],
  manifest: AudioManifest | null,
  remainingLetters: number,
  selected: Set<string>,
  signal: AbortSignal,
): Promise<void> {
  const epoch = enrichmentContextEpoch;
  const permitted = () => !signal.aborted && epoch === enrichmentContextEpoch &&
    getAudioMode() === 'gemini-live' && !pausedByLifecycle &&
    (typeof navigator === 'undefined' || navigator.onLine !== false) &&
    !isDynamicCacheLimitReached() && isBackendConfigured();
  if (!candidates.length || !remainingLetters || !permitted()) return;
  await enforceDynamicCacheLimits();
  if (!permitted()) return;
  const inventory = await hydrateAllDynamicWords(manifest, false);
  if (!permitted()) return;

  const counts = new Map<string, { complete: number; partial: number }>();
  for (const item of inventory) {
    const id = item.record.letterId;
    const count = counts.get(id) ?? { complete: 0, partial: 0 };
    if (item.hasAudio && item.hasExactVisual) count.complete += 1;
    else count.partial += 1;
    counts.set(id, count);
  }
  const needs = candidates
    .filter(({ letter }) => {
      const count = counts.get(letter.id);
      return !selected.has(letter.id) &&
        ((count?.partial ?? 0) > 0 || (count?.complete ?? 0) < enrichmentConfig.minDynamicWordsTarget);
    })
    .sort((a, b) => (counts.get(b.letter.id)?.partial ?? 0) - (counts.get(a.letter.id)?.partial ?? 0)
      || (counts.get(a.letter.id)?.complete ?? 0) - (counts.get(b.letter.id)?.complete ?? 0));
  for (const { letter, curriculumContext } of needs.slice(0, remainingLetters)) {
    selected.add(letter.id);
    requestLetterEnrichment(letter, manifest, { curriculumContext });
  }
}

export function requestLetterEnrichment(
  letter: ArabicLetter,
  manifest: AudioManifest | null,
  options?: { forceBatch?: boolean; curriculumContext?: CurriculumEnrichmentContext }
): void {
  ensureLifecycleListeners();
  lastRequestedLetterContext = { letter, manifest, options };

  if (getAudioMode() !== 'gemini-live') return;
  if (pausedByLifecycle) return;
  if (isDynamicCacheLimitReached()) {
    emitStatusChange();
    return;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  if (!isBackendConfigured()) return;

  const inspectionContextEpoch = enrichmentContextEpoch;
  const inspectionKey = JSON.stringify([inspectionContextEpoch, letter.id, options]);
  if (pendingLetterInspections.has(inspectionKey)) return;
  pendingLetterInspections.add(inspectionKey);
  pendingInspectionCount += 1;
  void (async () => {
    try {
      const hydrated = await hydrateDynamicWordsForLetter(letter, manifest, false);
      if (
        enrichmentContextEpoch !== inspectionContextEpoch ||
        getAudioMode() !== 'gemini-live' ||
        pausedByLifecycle ||
        isDynamicCacheLimitReached()
      ) {
        return;
      }

      // 1. Enqueue missing SVGs & missing audios for already-cached dynamic words of this active letter
      let incompleteVisualCount = 0;
      let incompleteAudioCount = 0;
      for (const item of hydrated) {
        if (!item.hasExactVisual) {
          incompleteVisualCount += 1;
          enqueueTask({
            type: 'svg',
            key: `svg:${item.record.normalizedArabic}`,
            letterId: letter.id,
            arabicWord: item.record.arabicWord,
            french: item.record.french,
            enqueuedAt: Date.now(),
          });
        }
        if (!item.hasAudio) {
          incompleteAudioCount += 1;
          enqueueTask({
            type: 'audio',
            key: `audio:${item.record.normalizedArabic}`,
            letterId: letter.id,
            arabicWord: item.record.arabicWord,
            manifest,
            enqueuedAt: Date.now(),
          });
        }
      }

      // 2. Prioritize finishing partial entries before accumulating extra batches of incomplete words.
      // Still allow batch generation when cold (`hydrated.length === 0`), OR when below target and
      // no runnable completion work is still pending (e.g. if audio is temporarily unavailable, words/SVGs keep progressing).
      const hasRunnablePartials =
        incompleteVisualCount > 0 || (incompleteAudioCount > 0 && canRunAudioTask());
      const now = Date.now();
      const lastAttempt = lastBatchAttemptByLetter.get(letter.id) ?? 0;
      const needsBatch =
        hydrated.length === 0 ||
        (!hasRunnablePartials &&
          (hydrated.length < enrichmentConfig.minDynamicWordsTarget ||
            (Boolean(options?.forceBatch) &&
              hydrated.length < enrichmentConfig.maxDynamicWordsPerLetter)));

      if (
        needsBatch &&
        (options?.forceBatch || now - lastAttempt >= enrichmentConfig.letterBatchCooldownMs)
      ) {
        lastBatchAttemptByLetter.set(letter.id, now);
        enqueueTask({
          type: 'words',
          key: `words:${letter.id}`,
          letter,
          manifest,
          curriculumContext: options?.curriculumContext,
          enqueuedAt: now,
        });
      }

      if (pendingQueue.length > 0) {
        schedulePump();
      }
    } catch {
      // Never propagate background inspection errors into UI interactions
    } finally {
      pendingLetterInspections.delete(inspectionKey);
      pendingInspectionCount = Math.max(0, pendingInspectionCount - 1);
    }
  })();
}

/**
 * Aborts all currently running enrichment requests immediately and pauses the queue.
 * Called on app backgrounding (`visibilitychange`), `pagehide`, `offline`, or app exit.
 */
export function pauseAndAbortEnrichment(reason = 'lifecycle-pause'): number {
  pausedByLifecycle = true;
  clearDeferredRetryTimer();
  const controllers = Array.from(activeControllers);
  activeControllers.clear();
  for (const ctrl of controllers) {
    try {
      ctrl.abort(lifecycleAbortReason);
    } catch {
      // Ignore
    }
  }
  if (controllers.length > 0) {
    logFirebaseDiag('enrichment', 'info', 'Enrichissement mis en pause et requêtes annulées', {
      reason,
      abortedCount: controllers.length,
    });
  }
  emitStatusChange();
  return controllers.length;
}

/**
 * Resumes enrichment when the app returns to foreground or network reconnects.
 */
export function resumeEnrichment(): void {
  if (!pausedByLifecycle) return;
  pausedByLifecycle = false;
  emitStatusChange();
  if (getAudioMode() === 'gemini-live' && pendingQueue.length > 0) {
    schedulePump();
  }
}

/**
 * Completely stops active enrichment and clears queued tasks & attempt history.
 * Called when switching to offline MP3 mode or clearing the dynamic cache.
 */
export function resetEnrichmentQueue(reason = 'reset'): number {
  clearDeferredRetryTimer();
  pendingQueue.length = 0;
  failedAttemptsByKey.clear();
  lastBatchAttemptByLetter.clear();
  pausedByLifecycle = false;

  const controllers = Array.from(activeControllers);
  activeControllers.clear();
  for (const ctrl of controllers) {
    try {
      ctrl.abort();
    } catch {
      // Ignore
    }
  }
  if (controllers.length > 0) {
    logFirebaseDiag('enrichment', 'info', 'File d’enrichissement réinitialisée', {
      reason,
      abortedCount: controllers.length,
    });
  }
  emitStatusChange();
  return controllers.length;
}

/**
 * Utility for automated tests to await completion of all currently queued/active runnable tasks.
 */
export async function waitForEnrichmentIdle(timeoutMs = 5_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const runnable = pickNextRunnableTaskIndex() >= 0;
    if (pendingInspectionCount === 0 && activeCount === 0 && !runnable) {
      return;
    }
    await new Promise((r) => setTimeout(r, 15));
  }
}

function ensureLifecycleListeners(): void {
  if (lifecycleListenersBound) return;
  lifecycleListenersBound = true;

  // React immediately when user switches to manual offline mode ('mp3') or recovers online
  subscribeAudioConfig(() => {
    const snap = getAudioConfigSnapshot();
    if (snap.mode === 'mp3') {
      resetEnrichmentQueue('offline-mode-selected');
    } else if (snap.operationalState === 'online_ready' && pendingQueue.length > 0) {
      pausedByLifecycle = false;
      schedulePump();
    } else {
      emitStatusChange();
    }
  });

  subscribeFirebaseDiagnostics(() => {
    const audioNowAvailable = isAnyDynamicAudioServiceAvailable();
    if (audioNowAvailable && !lastAudioServiceAvailable) {
      for (const key of Array.from(failedAttemptsByKey.keys())) {
        if (key.startsWith('audio:')) {
          failedAttemptsByKey.delete(key);
        }
      }
      if (pendingQueue.length > 0 && getAudioMode() === 'gemini-live' && !pausedByLifecycle) {
        schedulePump();
      }
    }
    lastAudioServiceAvailable = audioNowAvailable;
    emitStatusChange();
  });

  subscribeDynamicCache(() => {
    const nextEpoch = getCacheEpoch();
    if (nextEpoch !== lastObservedCacheEpoch) {
      lastObservedCacheEpoch = nextEpoch;
      lastObservedCacheLimitReached = isDynamicCacheLimitReached();
      resetEnrichmentQueue('cache-cleared');
      return;
    }
    const limitNowReached = isDynamicCacheLimitReached();
    if (lastObservedCacheLimitReached && !limitNowReached) {
      lastObservedCacheLimitReached = false;
      emitStatusChange();
      if (getAudioMode() === 'gemini-live' && !pausedByLifecycle) {
        if (pendingQueue.length > 0) {
          schedulePump();
        } else if (lastRequestedLetterContext) {
          const ctx = lastRequestedLetterContext;
          requestLetterEnrichment(ctx.letter, ctx.manifest, ctx.options);
        }
      }
      return;
    }
    lastObservedCacheLimitReached = limitNowReached;
    emitStatusChange();
  });

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        pauseAndAbortEnrichment('visibility-hidden');
      } else if (document.visibilityState === 'visible') {
        resumeEnrichment();
      }
    });
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', () => {
      pauseAndAbortEnrichment('pagehide');
    });
    window.addEventListener('offline', () => {
      pauseAndAbortEnrichment('network-offline');
    });
    window.addEventListener('online', () => {
      resumeEnrichment();
    });
  }
}

// Bind config & lifecycle listeners immediately on module import
ensureLifecycleListeners();

import { useEffect, useState } from 'react';
import { stopSpeech } from './soundEngine';
import {
  FirebaseErrorCategory,
  closeAllFirebaseLiveSessions,
  computeNextDailyQuotaResetTimestamp,
  isFirebaseAiConfigured,
  logFirebaseDiag,
  logOfflineFallback,
  resetTransientAudioTransportCircuits,
  verifyFirebaseAiAndAppCheckReady,
} from './firebaseAiService';

export type AudioMode = 'mp3' | 'gemini-live';

export type LiveRuntimeStatus =
  | 'mp3_active'
  | 'live_available'
  | 'live_fallback_mp3'
  | 'live_checking';

/**
 * Operational service state strictly decoupled from the user's persistent preference (`mode`).
 * A punctual failure never modifies `mode`; it only transitions `operationalState` and schedules
 * automatic recovery (or suspends until quota reset when daily quota is exhausted).
 */
export type OperationalServiceState =
  | 'offline_manual'
  | 'checking'
  | 'online_ready'
  | 'temporary_fallback'
  | 'daily_quota_suspended'
  | 'auth_blocked';

export interface AudioConfigSnapshot {
  /** Persistent user preference stored in localStorage. NEVER mutated by runtime errors. */
  mode: AudioMode;
  /** Operational status kept backward-compatible with UI indicators. */
  liveStatus: LiveRuntimeStatus;
  /** Fine-grained operational state of the Gemini backend / Firebase AI Logic services. */
  operationalState: OperationalServiceState;
  lastFallbackReason: string | null;
  recoveryCondition: string | null;
  retryAt: number | null;
  consecutiveFailures: number;
  liveBackendConfigured: boolean | null;
}

export interface OnlineAttemptGate {
  allowed: boolean;
  reason?: string;
  recoveryCondition?: string;
  retryAt?: number | null;
}

const STORAGE_KEY = 'alif_audio_mode_v1';
const DAILY_QUOTA_STORAGE_KEY = 'alif_daily_quota_suspended_until_v1';

const BACKOFF_STEPS_MS = [15_000, 30_000, 60_000, 120_000] as const;
const AUTH_RETRY_COOLDOWN_MS = 60_000;

function readStoredMode(): AudioMode {
  if (typeof window === 'undefined') return 'mp3';
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === 'gemini-live') return 'gemini-live';
  } catch {
    // Ignore restricted WebView storage errors
  }
  return 'mp3';
}

function writeStoredMode(mode: AudioMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // Ignore storage quota or private mode errors
  }
}

function readDailyQuotaSuspendedUntil(): number | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(DAILY_QUOTA_STORAGE_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed > Date.now()) {
      return parsed;
    }
    window.localStorage.removeItem(DAILY_QUOTA_STORAGE_KEY);
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function writeDailyQuotaSuspendedUntil(timestamp: number | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (timestamp && timestamp > Date.now()) {
      window.localStorage.setItem(DAILY_QUOTA_STORAGE_KEY, String(timestamp));
    } else {
      window.localStorage.removeItem(DAILY_QUOTA_STORAGE_KEY);
    }
  } catch {
    // Ignore storage write errors
  }
}

function formatLocalResetClock(timestamp: number): string {
  try {
    return new Date(timestamp).toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'demain';
  }
}

let recoveryTimerId: ReturnType<typeof setTimeout> | null = null;
let inFlightAvailabilityCheck: Promise<boolean> | null = null;

function clearRecoveryTimer(): void {
  if (recoveryTimerId !== null) {
    clearTimeout(recoveryTimerId);
    recoveryTimerId = null;
  }
}

let currentState: AudioConfigSnapshot = (() => {
  const initialMode = readStoredMode();
  if (initialMode === 'mp3') {
    return {
      mode: 'mp3',
      liveStatus: 'mp3_active',
      operationalState: 'offline_manual',
      lastFallbackReason: null,
      recoveryCondition: null,
      retryAt: null,
      consecutiveFailures: 0,
      liveBackendConfigured: null,
    };
  }

  const dailyUntil = readDailyQuotaSuspendedUntil();
  if (dailyUntil) {
    return {
      mode: 'gemini-live',
      liveStatus: 'live_fallback_mp3',
      operationalState: 'daily_quota_suspended',
      lastFallbackReason: 'Quota journalier gratuit atteint',
      recoveryCondition: `Reprise automatique après réinitialisation du quota (${formatLocalResetClock(dailyUntil)})`,
      retryAt: dailyUntil,
      consecutiveFailures: 0,
      liveBackendConfigured: true,
    };
  }

  return {
    mode: 'gemini-live',
    liveStatus: 'live_checking',
    operationalState: 'checking',
    lastFallbackReason: null,
    recoveryCondition: null,
    retryAt: null,
    consecutiveFailures: 0,
    liveBackendConfigured: null,
  };
})();

const listeners = new Set<() => void>();

function emitChange(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // Keep notification loop resilient
    }
  }
}

function scheduleAutoRecovery(targetTimestamp: number, label: string): void {
  clearRecoveryTimer();
  if (typeof window === 'undefined') return;
  if (currentState.mode !== 'gemini-live') return;

  const delayMs = Math.max(1_000, targetTimestamp - Date.now());
  // Cap single setTimeout delay to 15 minutes (safe for long daily quota waits)
  const boundedDelay = Math.min(delayMs, 15 * 60 * 1000);

  recoveryTimerId = setTimeout(() => {
    recoveryTimerId = null;
    if (currentState.mode !== 'gemini-live') return;

    if (Date.now() < targetTimestamp) {
      scheduleAutoRecovery(targetTimestamp, label);
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      currentState = {
        ...currentState,
        liveStatus: 'live_fallback_mp3',
        operationalState: 'temporary_fallback',
        lastFallbackReason: 'Appareil hors connexion',
        recoveryCondition: 'Reprise automatique au retour de la connexion',
        retryAt: null,
      };
      emitChange();
      return;
    }

    if (currentState.operationalState === 'daily_quota_suspended') {
      writeDailyQuotaSuspendedUntil(null);
    }

    resetTransientAudioTransportCircuits();

    logFirebaseDiag('recovery', 'info', `Reprise automatique du mode en ligne (${label})`, {
      previousState: currentState.operationalState,
    });

    if (currentState.operationalState === 'auth_blocked') {
      void checkLiveAvailability();
      return;
    }

    currentState = {
      ...currentState,
      liveStatus: 'live_available',
      operationalState: 'online_ready',
      lastFallbackReason: null,
      recoveryCondition: null,
      retryAt: null,
    };
    emitChange();
  }, boundedDelay);
}

// Schedule recovery timer on startup if we booted inside a persisted daily quota suspension
if (currentState.mode === 'gemini-live' && currentState.operationalState === 'daily_quota_suspended' && currentState.retryAt) {
  scheduleAutoRecovery(currentState.retryAt, 'fin de suspension quota journalier');
}

export function resolveLiveApiUrl(endpointPath: string): string {
  const cleanPath = endpointPath.startsWith('/') ? endpointPath : `/${endpointPath}`;
  const rawBase =
    typeof import.meta !== 'undefined' &&
    typeof import.meta.env !== 'undefined' &&
    typeof import.meta.env.VITE_LIVE_API_BASE_URL === 'string'
      ? import.meta.env.VITE_LIVE_API_BASE_URL.trim()
      : '';
  if (!rawBase) return cleanPath;
  return `${rawBase.replace(/\/+$/, '')}${cleanPath}`;
}

export function getAudioConfigSnapshot(): AudioConfigSnapshot {
  return currentState;
}

export function getAudioMode(): AudioMode {
  return currentState.mode;
}

export function subscribeAudioConfig(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Checks whether an online Gemini request is currently allowed, while automatically
 * recovering expired temporary backoffs or expired daily quota suspensions.
 * Strictly returns `{ allowed: false }` when the user manually selected offline mode (`mp3`).
 */
export function canAttemptOnlineRequest(requestedMode?: AudioMode): OnlineAttemptGate {
  const effectivePref = requestedMode ?? currentState.mode;
  if (effectivePref === 'mp3') {
    return { allowed: false };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      allowed: false,
      reason: 'Appareil hors connexion',
      recoveryCondition: 'Reprise automatique au retour de la connexion',
      retryAt: null,
    };
  }

  const now = Date.now();

  if (currentState.operationalState === 'daily_quota_suspended') {
    if (currentState.retryAt && now >= currentState.retryAt) {
      writeDailyQuotaSuspendedUntil(null);
      clearRecoveryTimer();
      logFirebaseDiag(
        'recovery',
        'info',
        'Suspension du quota journalier expirée — reprise automatique autorisée'
      );
      currentState = {
        ...currentState,
        liveStatus: 'live_available',
        operationalState: 'online_ready',
        lastFallbackReason: null,
        recoveryCondition: null,
        retryAt: null,
        consecutiveFailures: 0,
      };
      emitChange();
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: currentState.lastFallbackReason || 'Quota journalier gratuit atteint',
      recoveryCondition:
        currentState.recoveryCondition || 'Reprise automatique après réinitialisation du quota',
      retryAt: currentState.retryAt,
    };
  }

  if (currentState.operationalState === 'temporary_fallback') {
    if (!currentState.retryAt || now >= currentState.retryAt) {
      clearRecoveryTimer();
      logFirebaseDiag(
        'recovery',
        'info',
        'Temporisation écoulée — nouvelle tentative en ligne autorisée'
      );
      currentState = {
        ...currentState,
        liveStatus: 'live_available',
        operationalState: 'online_ready',
        lastFallbackReason: null,
        recoveryCondition: null,
        retryAt: null,
      };
      emitChange();
      return { allowed: true };
    }
    const remainingSec = Math.max(1, Math.ceil((currentState.retryAt - now) / 1000));
    return {
      allowed: false,
      reason: currentState.lastFallbackReason || 'Pause temporaire après erreur ponctuelle',
      recoveryCondition: `Reprise automatique dans ${remainingSec} s`,
      retryAt: currentState.retryAt,
    };
  }

  if (currentState.operationalState === 'auth_blocked') {
    if (currentState.retryAt && now >= currentState.retryAt) {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: currentState.lastFallbackReason || 'Autorisation Firebase / App Check refusée',
      recoveryCondition:
        currentState.recoveryCondition || 'Vérifier l’enregistrement App Check ou réessayer',
      retryAt: currentState.retryAt,
    };
  }

  return { allowed: true };
}

/**
 * Best-effort immediate close of any server-side Gemini Live session.
 * Never throws or blocks the UI.
 */
export function requestCloseLiveSession(): void {
  closeAllFirebaseLiveSessions();
  if (isFirebaseAiConfigured()) return;
  if (typeof window === 'undefined' || typeof fetch !== 'function') return;
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    try {
      const clientId = window.localStorage.getItem('alif_installation_id_v1');
      if (clientId && /^[a-zA-Z0-9_-]{8,64}$/.test(clientId)) {
        headers['X-Alif-Client-Id'] = clientId;
      }
    } catch {
      // Ignore storage read error
    }
    void fetch(resolveLiveApiUrl('/api/alif-live/close'), {
      method: 'POST',
      headers,
      body: '{}',
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Silent cleanup
  }
}

export function setAudioMode(nextMode: AudioMode): void {
  const prevMode = currentState.mode;
  writeStoredMode(nextMode);
  clearRecoveryTimer();

  if (nextMode === 'mp3') {
    // Strictly respect manual offline mode: stop audio, close sessions, zero network calls
    stopSpeech();
    if (prevMode === 'gemini-live') {
      requestCloseLiveSession();
    }
    currentState = {
      ...currentState,
      mode: 'mp3',
      liveStatus: 'mp3_active',
      operationalState: 'offline_manual',
      lastFallbackReason: null,
      recoveryCondition: null,
      retryAt: null,
      consecutiveFailures: 0,
    };
    emitChange();
    return;
  }

  // Explicit user switch to online mode: reset transient backoff and re-verify readiness
  resetTransientAudioTransportCircuits();

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    currentState = {
      ...currentState,
      mode: 'gemini-live',
      liveStatus: 'live_fallback_mp3',
      operationalState: 'temporary_fallback',
      lastFallbackReason: 'Appareil hors connexion',
      recoveryCondition: 'Reprise automatique au retour de la connexion',
      retryAt: null,
      consecutiveFailures: 0,
    };
    emitChange();
    return;
  }

  const dailyUntil = readDailyQuotaSuspendedUntil();
  if (dailyUntil) {
    currentState = {
      ...currentState,
      mode: 'gemini-live',
      liveStatus: 'live_fallback_mp3',
      operationalState: 'daily_quota_suspended',
      lastFallbackReason: 'Quota journalier gratuit atteint',
      recoveryCondition: `Reprise automatique après réinitialisation du quota (${formatLocalResetClock(dailyUntil)})`,
      retryAt: dailyUntil,
      consecutiveFailures: 0,
    };
    scheduleAutoRecovery(dailyUntil, 'fin de suspension quota journalier');
    emitChange();
    return;
  }

  currentState = {
    ...currentState,
    mode: 'gemini-live',
    liveStatus: 'live_checking',
    operationalState: 'checking',
    lastFallbackReason: null,
    recoveryCondition: null,
    retryAt: null,
    consecutiveFailures: 0,
  };
  emitChange();
  void checkLiveAvailability();
}

export function markLiveAvailable(): void {
  if (currentState.mode !== 'gemini-live') return;
  clearRecoveryTimer();
  writeDailyQuotaSuspendedUntil(null);

  if (
    currentState.liveStatus === 'live_available' &&
    currentState.operationalState === 'online_ready' &&
    currentState.lastFallbackReason === null &&
    currentState.consecutiveFailures === 0 &&
    currentState.liveBackendConfigured === true
  ) {
    return;
  }

  currentState = {
    ...currentState,
    liveStatus: 'live_available',
    operationalState: 'online_ready',
    lastFallbackReason: null,
    recoveryCondition: null,
    retryAt: null,
    consecutiveFailures: 0,
    liveBackendConfigured: true,
  };
  emitChange();
}

/**
 * Reports a temporary failure without altering the user's persistent preference (`mode`).
 * Uses progressive backoff (15s → 30s → 60s → 120s) and schedules automatic recovery.
 */
export function reportTemporaryOnlineFailure(
  reason: string,
  options?: {
    category?: FirebaseErrorCategory;
    cooldownMs?: number;
    context?: string;
  }
): void {
  if (currentState.mode !== 'gemini-live') return;

  const nextFailures = currentState.consecutiveFailures + 1;
  const stepIndex = Math.min(nextFailures - 1, BACKOFF_STEPS_MS.length - 1);
  const cooldownMs = options?.cooldownMs ?? BACKOFF_STEPS_MS[stepIndex];
  const retryAt = Date.now() + cooldownMs;
  const delaySec = Math.round(cooldownMs / 1000);
  const recoveryCondition = `Reprise automatique dans ${delaySec} s`;

  logOfflineFallback(
    options?.context || 'audioModeConfig',
    reason,
    options?.category,
    recoveryCondition,
    retryAt
  );
  logFirebaseDiag('recovery', 'warn', 'Transition état opérationnel (enrichissement suspendu temporairement)', {
    persistentUserPreference: currentState.mode,
    previousLiveStatus: currentState.liveStatus,
    nextLiveStatus: 'live_fallback_mp3',
    operationalState: 'temporary_fallback',
    consecutiveFailures: nextFailures,
    cooldownSec: delaySec,
  });

  currentState = {
    ...currentState,
    liveStatus: 'live_fallback_mp3',
    operationalState: 'temporary_fallback',
    lastFallbackReason: reason,
    recoveryCondition,
    retryAt,
    consecutiveFailures: nextFailures,
  };
  scheduleAutoRecovery(retryAt, `temporisation ${delaySec}s`);
  emitChange();
}

/**
 * Suspends online Gemini calls until the next daily Free Tier quota reset without changing
 * the user's persistent preference (`mode`).
 */
export function reportDailyQuotaExhausted(
  reason = 'Quota journalier gratuit atteint',
  context = 'audioModeConfig'
): void {
  if (currentState.mode !== 'gemini-live') return;

  const resetAt = computeNextDailyQuotaResetTimestamp();
  writeDailyQuotaSuspendedUntil(resetAt);
  const recoveryCondition = `Reprise automatique après réinitialisation du quota (${formatLocalResetClock(resetAt)})`;

  logOfflineFallback(context, reason, 'quota-daily', recoveryCondition, resetAt);

  currentState = {
    ...currentState,
    liveStatus: 'live_fallback_mp3',
    operationalState: 'daily_quota_suspended',
    lastFallbackReason: reason,
    recoveryCondition,
    retryAt: resetAt,
    consecutiveFailures: currentState.consecutiveFailures + 1,
  };
  scheduleAutoRecovery(resetAt, 'réinitialisation quota journalier');
  emitChange();
}

/**
 * Reports an App Check / authorization rejection without changing the user's persistent preference.
 */
export function reportAuthFailure(reason: string, context = 'audioModeConfig'): void {
  if (currentState.mode !== 'gemini-live') return;

  const retryAt = Date.now() + AUTH_RETRY_COOLDOWN_MS;
  const recoveryCondition = 'Nouvelle vérification automatique dans 60 s (vérifier App Check)';

  logOfflineFallback(context, reason, 'auth', recoveryCondition, retryAt);

  currentState = {
    ...currentState,
    liveStatus: 'live_fallback_mp3',
    operationalState: 'auth_blocked',
    lastFallbackReason: reason,
    recoveryCondition,
    retryAt,
    consecutiveFailures: currentState.consecutiveFailures + 1,
  };
  scheduleAutoRecovery(retryAt, 'revérification App Check');
  emitChange();
}

/**
 * Backward-compatible helper that maps errors to the appropriate operational state
 * without ever altering the user's persistent preference (`mode`).
 */
export function markLiveFallbackToMp3(
  reason: string,
  category?: FirebaseErrorCategory,
  context?: string
): void {
  if (currentState.mode !== 'gemini-live') return;

  if (category === 'quota-daily') {
    reportDailyQuotaExhausted(reason, context);
    return;
  }
  if (category === 'auth') {
    reportAuthFailure(reason, context);
    return;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    clearRecoveryTimer();
    const recoveryCondition = 'Reprise automatique au retour de la connexion';
    logOfflineFallback(context || 'audioModeConfig', reason, 'network', recoveryCondition);
    currentState = {
      ...currentState,
      liveStatus: 'live_fallback_mp3',
      operationalState: 'temporary_fallback',
      lastFallbackReason: reason,
      recoveryCondition,
      retryAt: null,
    };
    emitChange();
    return;
  }

  reportTemporaryOnlineFailure(reason, { category, context });
}

export async function checkLiveAvailability(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (currentState.mode === 'mp3') {
    return false;
  }

  // Respect an active daily quota suspension without sending unnecessary checks
  const dailyUntil = readDailyQuotaSuspendedUntil();
  if (dailyUntil) {
    currentState = {
      ...currentState,
      liveBackendConfigured: true,
      liveStatus: 'live_fallback_mp3',
      operationalState: 'daily_quota_suspended',
      lastFallbackReason: 'Quota journalier gratuit atteint',
      recoveryCondition: `Reprise automatique après réinitialisation du quota (${formatLocalResetClock(dailyUntil)})`,
      retryAt: dailyUntil,
    };
    scheduleAutoRecovery(dailyUntil, 'fin de suspension quota journalier');
    emitChange();
    return false;
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    markLiveFallbackToMp3('Appareil hors connexion', 'network', 'checkLiveAvailability');
    return false;
  }

  if (inFlightAvailabilityCheck) {
    return inFlightAvailabilityCheck;
  }

  inFlightAvailabilityCheck = (async (): Promise<boolean> => {
    // Serverless path: Firebase AI Logic + App Check (Web & standalone Android APK)
    if (isFirebaseAiConfigured()) {
      const report = await verifyFirebaseAiAndAppCheckReady();
      if (currentState.mode !== 'gemini-live') {
        return false;
      }

      if (report.ready) {
        clearRecoveryTimer();
        currentState = {
          ...currentState,
          liveBackendConfigured: true,
          liveStatus: 'live_available',
          operationalState: 'online_ready',
          lastFallbackReason: null,
          recoveryCondition: null,
          retryAt: null,
          consecutiveFailures: 0,
        };
        emitChange();
        return true;
      }

      currentState = {
        ...currentState,
        liveBackendConfigured: false,
      };

      if (report.category === 'auth') {
        reportAuthFailure(
          report.reason || 'App Check non autorisé',
          'checkLiveAvailability'
        );
      } else {
        reportTemporaryOnlineFailure(
          report.reason || 'Firebase AI Logic / App Check indisponible',
          { category: report.category, context: 'checkLiveAvailability' }
        );
      }
      return false;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);

    try {
      const res = await fetch(resolveLiveApiUrl('/api/alif-live/health'), {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as { configured?: boolean };
      const configured = Boolean(data?.configured);
      if (currentState.mode !== 'gemini-live') return false;

      if (configured) {
        markLiveAvailable();
        return true;
      }

      currentState = { ...currentState, liveBackendConfigured: false };
      reportTemporaryOnlineFailure('Service Live non configuré sur le serveur', {
        context: 'checkLiveAvailability',
      });
      return false;
    } catch {
      if (currentState.mode !== 'gemini-live') return false;
      currentState = { ...currentState, liveBackendConfigured: false };
      reportTemporaryOnlineFailure('Serveur Live inaccessible', {
        category: 'network',
        context: 'checkLiveAvailability',
      });
      return false;
    } finally {
      clearTimeout(timer);
    }
  })().finally(() => {
    inFlightAvailabilityCheck = null;
  });

  return inFlightAvailabilityCheck;
}

export type EffectiveAudioMode = 'offline-mp3' | 'online-live';

/**
 * Computes the actually active audio mode (distinguishing persistent user preference vs
 * current operational runtime state).
 */
export function getEffectiveAudioMode(snapshot: AudioConfigSnapshot): EffectiveAudioMode {
  if (snapshot.mode === 'gemini-live' && snapshot.liveStatus === 'live_available') {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return 'offline-mp3';
    }
    return 'online-live';
  }
  return 'offline-mp3';
}

export function getHomeAudioLabel(snapshot: AudioConfigSnapshot): 'Voix en ligne' | 'Voix hors ligne' {
  return getEffectiveAudioMode(snapshot) === 'online-live'
    ? 'Voix en ligne'
    : 'Voix hors ligne';
}

export function useAudioConfig(): AudioConfigSnapshot {
  const [snapshot, setSnapshot] = useState<AudioConfigSnapshot>(() => getAudioConfigSnapshot());

  useEffect(() => {
    setSnapshot(getAudioConfigSnapshot());
    const unsub = subscribeAudioConfig(() => {
      setSnapshot(getAudioConfigSnapshot());
    });

    const handleOffline = () => {
      if (getAudioMode() === 'gemini-live') {
        markLiveFallbackToMp3('Appareil hors connexion', 'network', 'network-offline');
      }
    };
    const handleOnline = () => {
      if (getAudioMode() === 'gemini-live') {
        logFirebaseDiag('recovery', 'info', 'Connexion réseau rétablie — vérification du mode en ligne');
        void checkLiveAvailability();
      }
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    return () => {
      unsub();
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  return snapshot;
}

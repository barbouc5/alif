import { useEffect, useState } from 'react';
import { stopSpeech } from './soundEngine';
import {
  closeAllFirebaseLiveSessions,
  isFirebaseAiConfigured,
  logOfflineFallback,
  verifyFirebaseAiAndAppCheckReady,
} from './firebaseAiService';

export type AudioMode = 'mp3' | 'gemini-live';

export type LiveRuntimeStatus =
  | 'mp3_active'
  | 'live_available'
  | 'live_fallback_mp3'
  | 'live_checking';

export interface AudioConfigSnapshot {
  mode: AudioMode;
  liveStatus: LiveRuntimeStatus;
  lastFallbackReason: string | null;
  liveBackendConfigured: boolean | null;
}

const STORAGE_KEY = 'alif_audio_mode_v1';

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

let currentState: AudioConfigSnapshot = (() => {
  const initialMode = readStoredMode();
  return {
    mode: initialMode,
    liveStatus: initialMode === 'gemini-live' ? 'live_checking' : 'mp3_active',
    lastFallbackReason: null,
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

  if (nextMode === 'mp3') {
    // Immediately stop audio and tear down any active Live session
    stopSpeech();
    if (prevMode === 'gemini-live') {
      requestCloseLiveSession();
    }
    currentState = {
      ...currentState,
      mode: 'mp3',
      liveStatus: 'mp3_active',
      lastFallbackReason: null,
    };
    emitChange();
    return;
  }

  currentState = {
    ...currentState,
    mode: 'gemini-live',
    liveStatus:
      typeof navigator !== 'undefined' && navigator.onLine === false
        ? 'live_fallback_mp3'
        : 'live_checking',
    lastFallbackReason:
      typeof navigator !== 'undefined' && navigator.onLine === false
        ? 'Hors connexion'
        : null,
  };
  emitChange();
  void checkLiveAvailability();
}

export function markLiveAvailable(): void {
  if (currentState.mode !== 'gemini-live') return;
  if (
    currentState.liveStatus === 'live_available' &&
    currentState.lastFallbackReason === null &&
    currentState.liveBackendConfigured === true
  ) {
    return;
  }
  currentState = {
    ...currentState,
    liveStatus: 'live_available',
    lastFallbackReason: null,
    liveBackendConfigured: true,
  };
  emitChange();
}

export function markLiveFallbackToMp3(reason: string): void {
  if (currentState.mode !== 'gemini-live') return;
  if (currentState.liveStatus !== 'live_fallback_mp3' || currentState.lastFallbackReason !== reason) {
    logOfflineFallback('audioModeConfig', reason);
  }
  currentState = {
    ...currentState,
    liveStatus: 'live_fallback_mp3',
    lastFallbackReason: reason,
  };
  emitChange();
}

export async function checkLiveAvailability(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    if (currentState.mode === 'gemini-live') {
      markLiveFallbackToMp3('Appareil hors connexion');
    }
    return false;
  }

  // Serverless path: Firebase AI Logic + App Check (works identically in Web & standalone Android APK)
  if (isFirebaseAiConfigured()) {
    const report = await verifyFirebaseAiAndAppCheckReady();
    currentState = {
      ...currentState,
      liveBackendConfigured: report.ready,
      liveStatus:
        currentState.mode === 'gemini-live'
          ? report.ready
            ? 'live_available'
            : 'live_fallback_mp3'
          : 'mp3_active',
      lastFallbackReason:
        currentState.mode === 'gemini-live' && !report.ready
          ? report.reason || 'Firebase AI Logic / App Check indisponible'
          : null,
    };
    emitChange();
    return report.ready;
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
    currentState = {
      ...currentState,
      liveBackendConfigured: configured,
      liveStatus:
        currentState.mode === 'gemini-live'
          ? configured
            ? 'live_available'
            : 'live_fallback_mp3'
          : 'mp3_active',
      lastFallbackReason:
        currentState.mode === 'gemini-live' && !configured
          ? 'Service Live non configuré sur le serveur'
          : null,
    };
    emitChange();
    return configured;
  } catch {
    currentState = {
      ...currentState,
      liveBackendConfigured: false,
      liveStatus: currentState.mode === 'gemini-live' ? 'live_fallback_mp3' : 'mp3_active',
      lastFallbackReason:
        currentState.mode === 'gemini-live' ? 'Serveur Live inaccessible' : null,
    };
    emitChange();
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export type EffectiveAudioMode = 'offline-mp3' | 'online-live';

/**
 * Computes the actually active audio mode (distinguishing requested mode vs effective mode).
 * Used across HomeView, Settings, and pedagogical services.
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
        markLiveFallbackToMp3('Appareil hors connexion');
      }
    };
    const handleOnline = () => {
      if (getAudioMode() === 'gemini-live') {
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

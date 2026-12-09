/**
 * Thin Capacitor bridge for the native Android strictly on-device speech plugin (AlifSpeechPlugin).
 *
 * Guarantees:
 * - Zero new npm or Gradle dependencies.
 * - Never invokes cloud recognition or transmits voice recordings.
 * - Cleanly reports capability status on web browsers, Android 7-11, Fire OS, and Android 12+.
 */

export type NativeSpeechCapabilityStatus =
  | 'ready'
  | 'model_download_required'
  | 'model_downloading'
  | 'language_unsupported'
  | 'unsupported_android_version'
  | 'engine_unavailable'
  | 'web_unsupported';

export interface NativeSpeechCapability {
  status: NativeSpeechCapabilityStatus;
  supported: boolean;
  canDownloadModel: boolean;
  apiLevel: number | null;
  locale: string | null;
  installedArabicLocales: string[];
  supportedArabicLocales: string[];
  pendingArabicLocales: string[];
}

export interface NativeSpeechDownloadResult {
  triggered: boolean;
  status: 'completed' | 'scheduled' | 'unsupported' | 'engine_unavailable' | 'error';
  locale?: string;
  androidErrorCode?: number;
  detail?: string;
}

export interface NativeSpeechStartResult {
  started: boolean;
  sessionId?: number;
  locale?: string;
  code?: NativeSpeechErrorCode;
}

export type NativeSpeechErrorCode =
  | 'unsupported_android_version'
  | 'engine_unavailable'
  | 'permission_denied'
  | 'no_match'
  | 'no_speech'
  | 'audio_error'
  | 'recognizer_busy'
  | 'language_not_supported'
  | 'language_unavailable'
  | 'client_error'
  | 'timeout'
  | 'engine_error';

export interface NativeSpeechStateEvent {
  sessionId: number;
  state: 'ready' | 'speech_started' | 'speech_ended';
}

export interface NativeSpeechRmsEvent {
  sessionId: number;
  rmsdB: number;
}

export interface NativeSpeechResultEvent {
  sessionId: number;
  transcripts: string[];
  confidences: number[];
}

export interface NativeSpeechErrorEvent {
  sessionId: number;
  code: NativeSpeechErrorCode;
  androidErrorCode?: number;
}

export interface NativeSpeechDownloadProgressEvent {
  percent: number;
  locale?: string;
}

interface PluginListenerHandle {
  remove: () => Promise<void> | void;
}

interface CapacitorAlifSpeechPlugin {
  checkCapability: () => Promise<NativeSpeechCapability>;
  downloadArabicModel: (options?: { locale?: string }) => Promise<NativeSpeechDownloadResult>;
  startListening: (options: { sessionId: number; locale?: string }) => Promise<NativeSpeechStartResult>;
  stopListening: (options?: { sessionId?: number }) => Promise<void>;
  cancelListening: () => Promise<void>;
  addListener: (
    eventName: string,
    listenerFunc: (data: unknown) => void
  ) => Promise<PluginListenerHandle> | PluginListenerHandle;
}

interface CapacitorWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
    isPluginAvailable?: (name: string) => boolean;
    Plugins?: {
      AlifSpeech?: CapacitorAlifSpeechPlugin;
    };
  };
}

function getAlifSpeechPlugin(): CapacitorAlifSpeechPlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as CapacitorWindow).Capacitor;
  if (!cap?.Plugins?.AlifSpeech) return null;

  const isNative =
    typeof cap.isNativePlatform === 'function'
      ? cap.isNativePlatform()
      : cap.getPlatform?.() === 'android';
  if (!isNative) return null;

  if (typeof cap.isPluginAvailable === 'function') {
    try {
      if (!cap.isPluginAvailable('AlifSpeech')) return null;
    } catch {
      return null;
    }
  }

  return cap.Plugins.AlifSpeech;
}

export function isNativeAlifSpeechAvailable(): boolean {
  return getAlifSpeechPlugin() !== null;
}

export async function checkNativeSpeechCapability(): Promise<NativeSpeechCapability> {
  const plugin = getAlifSpeechPlugin();
  if (!plugin) {
    return {
      status: 'web_unsupported',
      supported: false,
      canDownloadModel: false,
      apiLevel: null,
      locale: null,
      installedArabicLocales: [],
      supportedArabicLocales: [],
      pendingArabicLocales: [],
    };
  }

  try {
    const raw = await plugin.checkCapability();
    return {
      status: raw.status || 'engine_unavailable',
      supported: Boolean(raw.supported),
      canDownloadModel: Boolean(raw.canDownloadModel),
      apiLevel: typeof raw.apiLevel === 'number' ? raw.apiLevel : null,
      locale: typeof raw.locale === 'string' && raw.locale.trim() ? raw.locale.trim() : null,
      installedArabicLocales: Array.isArray(raw.installedArabicLocales)
        ? raw.installedArabicLocales
        : [],
      supportedArabicLocales: Array.isArray(raw.supportedArabicLocales)
        ? raw.supportedArabicLocales
        : [],
      pendingArabicLocales: Array.isArray(raw.pendingArabicLocales)
        ? raw.pendingArabicLocales
        : [],
    };
  } catch {
    return {
      status: 'engine_unavailable',
      supported: false,
      canDownloadModel: false,
      apiLevel: null,
      locale: null,
      installedArabicLocales: [],
      supportedArabicLocales: [],
      pendingArabicLocales: [],
    };
  }
}

export async function downloadNativeArabicSpeechModel(
  locale?: string | null
): Promise<NativeSpeechDownloadResult> {
  const plugin = getAlifSpeechPlugin();
  if (!plugin) {
    return { triggered: false, status: 'unsupported' };
  }
  try {
    return await plugin.downloadArabicModel(locale ? { locale } : {});
  } catch (err) {
    return {
      triggered: false,
      status: 'error',
      detail: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function startNativeSpeechListening(options: {
  sessionId: number;
  locale?: string | null;
}): Promise<NativeSpeechStartResult> {
  const plugin = getAlifSpeechPlugin();
  if (!plugin) {
    return { started: false, code: 'engine_unavailable' };
  }
  try {
    return await plugin.startListening({
      sessionId: options.sessionId,
      locale: options.locale || 'ar-SA',
    });
  } catch {
    return { started: false, code: 'engine_error' };
  }
}

export async function stopNativeSpeechListening(sessionId?: number): Promise<void> {
  const plugin = getAlifSpeechPlugin();
  if (!plugin) return;
  try {
    await plugin.stopListening(typeof sessionId === 'number' ? { sessionId } : {});
  } catch {
    // Ignore stop errors
  }
}

export async function cancelNativeSpeechListening(): Promise<void> {
  const plugin = getAlifSpeechPlugin();
  if (!plugin) return;
  try {
    await plugin.cancelListening();
  } catch {
    // Ignore cancel errors
  }
}

export interface NativeSpeechListenerCallbacks {
  onState?: (event: NativeSpeechStateEvent) => void;
  onRms?: (event: NativeSpeechRmsEvent) => void;
  onResult?: (event: NativeSpeechResultEvent) => void;
  onError?: (event: NativeSpeechErrorEvent) => void;
  onDownloadProgress?: (event: NativeSpeechDownloadProgressEvent) => void;
}

export function attachNativeSpeechListeners(
  callbacks: NativeSpeechListenerCallbacks
): () => void {
  const plugin = getAlifSpeechPlugin();
  if (!plugin) {
    return () => {};
  }

  let disposed = false;
  const handles: PluginListenerHandle[] = [];

  const bind = (eventName: string, handler?: (payload: never) => void) => {
    if (!handler) return;
    try {
      const maybePromise = plugin.addListener(eventName, (data) => {
        if (!disposed) {
          (handler as (payload: unknown) => void)(data);
        }
      });
      Promise.resolve(maybePromise)
        .then((handle) => {
          if (disposed) {
            void Promise.resolve(handle.remove()).catch(() => {});
          } else {
            handles.push(handle);
          }
        })
        .catch(() => {});
    } catch {
      // Ignore listener registration errors
    }
  };

  bind('speechState', callbacks.onState as ((payload: never) => void) | undefined);
  bind('speechRms', callbacks.onRms as ((payload: never) => void) | undefined);
  bind('speechResult', callbacks.onResult as ((payload: never) => void) | undefined);
  bind('speechError', callbacks.onError as ((payload: never) => void) | undefined);
  bind(
    'speechModelDownloadProgress',
    callbacks.onDownloadProgress as ((payload: never) => void) | undefined
  );

  return () => {
    disposed = true;
    const toRemove = handles.splice(0, handles.length);
    for (const handle of toRemove) {
      try {
        void Promise.resolve(handle.remove()).catch(() => {});
      } catch {
        // Ignore cleanup errors
      }
    }
  };
}

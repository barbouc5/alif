/**
 * Thin Capacitor bridge for the native Android strictly on-device speech plugin (AlifSpeechPlugin).
 *
 * Guarantees:
 * - Zero new npm or Gradle dependencies.
 * - Never invokes cloud recognition or transmits voice recordings.
 * - Cleanly reports capability status on web browsers, Android 7-11, Fire OS, and Android 12+.
 * - Supports guided offline Arabic pack download via triggerModelDownload() and official Android voice settings fallback.
 */

export type NativeSpeechCapabilityStatus =
  | 'ready'
  | 'model_download_required'
  | 'model_downloading'
  | 'model_download_pending'
  | 'model_download_failed'
  | 'language_unsupported'
  | 'unsupported_android_version'
  | 'engine_unavailable'
  | 'web_unsupported';

export interface NativeSpeechCapability {
  status: NativeSpeechCapabilityStatus;
  supported: boolean;
  onDeviceEngineAvailable: boolean;
  canDownloadModel: boolean;
  canOpenSettings: boolean;
  apiLevel: number | null;
  androidVersion: string | null;
  locale: string | null;
  recognitionProvider: string | null;
  installedArabicLocales: string[];
  supportedArabicLocales: string[];
  pendingArabicLocales: string[];
  downloadableArabicLocales: string[];
  installedLocalLanguages: string[];
  supportedLocalLanguages: string[];
  downloadableLocalLanguages: string[];
}

export interface NativeSpeechDownloadResult {
  triggered: boolean;
  status:
    | 'completed'
    | 'downloading'
    | 'pending'
    | 'scheduled'
    | 'unsupported'
    | 'engine_unavailable'
    | 'error';
  locale?: string;
  androidErrorCode?: number;
  detail?: string;
}

export interface NativeSpeechSettingsResult {
  opened: boolean;
  target:
    | 'recognition_service_settings'
    | 'voice_input_settings'
    | 'input_method_settings'
    | 'locale_settings'
    | 'android_settings'
    | 'none';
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

export interface NativeSpeechDownloadStateEvent {
  status: 'downloading' | 'pending' | 'completed' | 'failed';
  percent?: number;
  locale?: string;
  androidErrorCode?: number;
  detail?: string;
}

interface PluginListenerHandle {
  remove: () => Promise<void> | void;
}

interface CapacitorAlifSpeechPlugin {
  checkCapability: () => Promise<Partial<NativeSpeechCapability>>;
  downloadArabicModel: (options?: { locale?: string }) => Promise<NativeSpeechDownloadResult>;
  openSpeechSettings?: () => Promise<NativeSpeechSettingsResult>;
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

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
}

function buildEmptyCapability(status: NativeSpeechCapabilityStatus): NativeSpeechCapability {
  return {
    status,
    supported: false,
    onDeviceEngineAvailable: false,
    canDownloadModel: false,
    canOpenSettings: false,
    apiLevel: null,
    androidVersion: null,
    locale: null,
    recognitionProvider: null,
    installedArabicLocales: [],
    supportedArabicLocales: [],
    pendingArabicLocales: [],
    downloadableArabicLocales: [],
    installedLocalLanguages: [],
    supportedLocalLanguages: [],
    downloadableLocalLanguages: [],
  };
}

export function isNativeAlifSpeechAvailable(): boolean {
  return getAlifSpeechPlugin() !== null;
}

export async function checkNativeSpeechCapability(): Promise<NativeSpeechCapability> {
  const plugin = getAlifSpeechPlugin();
  if (!plugin) {
    return buildEmptyCapability('web_unsupported');
  }

  try {
    const raw = await plugin.checkCapability();
    const status = (raw.status || 'engine_unavailable') as NativeSpeechCapabilityStatus;
    const supported = Boolean(raw.supported);
    const onDeviceEngineAvailable =
      typeof raw.onDeviceEngineAvailable === 'boolean'
        ? raw.onDeviceEngineAvailable
        : supported ||
          status === 'model_download_required' ||
          status === 'model_downloading' ||
          status === 'model_download_pending' ||
          status === 'model_download_failed' ||
          status === 'language_unsupported';

    return {
      status,
      supported,
      onDeviceEngineAvailable,
      canDownloadModel: Boolean(raw.canDownloadModel),
      canOpenSettings:
        typeof raw.canOpenSettings === 'boolean'
          ? raw.canOpenSettings
          : status !== 'web_unsupported',
      apiLevel: typeof raw.apiLevel === 'number' ? raw.apiLevel : null,
      androidVersion:
        typeof raw.androidVersion === 'string' && raw.androidVersion.trim()
          ? raw.androidVersion.trim()
          : null,
      locale: typeof raw.locale === 'string' && raw.locale.trim() ? raw.locale.trim() : null,
      recognitionProvider:
        typeof raw.recognitionProvider === 'string' && raw.recognitionProvider.trim()
          ? raw.recognitionProvider.trim()
          : null,
      installedArabicLocales: asStringArray(raw.installedArabicLocales),
      supportedArabicLocales: asStringArray(raw.supportedArabicLocales),
      pendingArabicLocales: asStringArray(raw.pendingArabicLocales),
      downloadableArabicLocales: asStringArray(raw.downloadableArabicLocales),
      installedLocalLanguages: asStringArray(raw.installedLocalLanguages),
      supportedLocalLanguages: asStringArray(raw.supportedLocalLanguages),
      downloadableLocalLanguages: asStringArray(raw.downloadableLocalLanguages),
    };
  } catch {
    return buildEmptyCapability('engine_unavailable');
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

export async function openNativeSpeechSettings(): Promise<NativeSpeechSettingsResult> {
  const plugin = getAlifSpeechPlugin();
  if (!plugin || typeof plugin.openSpeechSettings !== 'function') {
    return { opened: false, target: 'none' };
  }
  try {
    const res = await plugin.openSpeechSettings();
    return {
      opened: Boolean(res?.opened),
      target: res?.target || 'none',
    };
  } catch {
    return { opened: false, target: 'none' };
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
  onDownloadState?: (event: NativeSpeechDownloadStateEvent) => void;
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
  bind(
    'speechModelDownloadState',
    callbacks.onDownloadState as ((payload: never) => void) | undefined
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

import { ARABIC_LETTERS, ArabicLetter } from '../data/arabicCurriculum';
import { AudioManifest, normalizeAudioText } from './audioInventory';
import { AlifVisualKind, AlifWordEntry, normalizeArabicKey } from './alifWordBank';
import {
  AudioMode,
  getAudioMode,
  requestCloseLiveSession,
  resolveLiveApiUrl,
  subscribeAudioConfig,
} from './audioModeConfig';
import { DottedOutlineGeometry, sanitizeDynamicOutline } from './drawingOutlineShapes';
import { logFirebaseDiag } from './firebaseAiService';
import { findStaticAudioForWord, findStaticVisualForWord } from './staticResourceService';

/**
 * Persistent Runtime Cache Service for dynamically generated pedagogical resources.
 *
 * Physical & logical separation guarantee:
 * - Uses its own dedicated IndexedDB database (`alif_dynamic_cache_v1`) containing ONLY
 *   runtime-generated dynamic words, dynamic SVG outlines, and dynamic Kore audios.
 * - NEVER writes to or deletes static build-time assets (`public/audio/*`, static SVGs, manifest).
 * - NEVER touches user preferences (`alif_audio_mode_v1`), child progression (`ProgressContext`),
 *   or child drawings.
 * - NEVER silently deletes already-generated content on mode switch, init, migration, or storage
 *   limit reached (instead suspends new background enrichment and informs the user).
 * - Cancels in-flight generations and increments a generation epoch ONLY on explicit manual clear
 *   so no stale write can repopulate the cache after user-confirmed cleanup.
 */

const DB_NAME = 'alif_dynamic_cache_v1';
const DB_VERSION = 1;
const STORE_WORDS = 'words';
const STORE_SVGS = 'svgs';
const STORE_AUDIOS = 'audios';

const INSTALLATION_ID_KEY = 'alif_installation_id_v1';
export const MAX_BYTES_STORAGE_KEY = 'alif_dynamic_cache_max_bytes_v1';
export const DEFAULT_DYNAMIC_CACHE_MAX_BYTES = 100 * 1024 * 1024; // 100 Mo par défaut

export interface DynamicCacheCapacityPreset {
  readonly label: string;
  readonly bytes: number;
}

export const DYNAMIC_CACHE_CAPACITY_PRESETS: readonly DynamicCacheCapacityPreset[] = [
  { label: '50 Mo', bytes: 50 * 1024 * 1024 },
  { label: '100 Mo', bytes: 100 * 1024 * 1024 },
  { label: '250 Mo', bytes: 250 * 1024 * 1024 },
  { label: '500 Mo', bytes: 500 * 1024 * 1024 },
  { label: '1 Go', bytes: 1024 * 1024 * 1024 },
];

export interface DynamicCacheConfig {
  maxTotalBytes: number;
  maxMemoryObjectUrls: number;
}

export interface BrowserStorageEstimate {
  supported: boolean;
  usageBytes: number | null;
  quotaBytes: number | null;
}

export interface DynamicCacheTestHooks {
  onBeforePut?: (storeName: string, recordId: string) => void;
}

function readPersistedMaxTotalBytes(): number {
  if (typeof window === 'undefined' || !window.localStorage) {
    return DEFAULT_DYNAMIC_CACHE_MAX_BYTES;
  }
  try {
    const raw = window.localStorage.getItem(MAX_BYTES_STORAGE_KEY);
    if (!raw) return DEFAULT_DYNAMIC_CACHE_MAX_BYTES;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return DEFAULT_DYNAMIC_CACHE_MAX_BYTES;
    }
    return Math.round(parsed);
  } catch {
    return DEFAULT_DYNAMIC_CACHE_MAX_BYTES;
  }
}

function writePersistedMaxTotalBytes(bytes: number): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(MAX_BYTES_STORAGE_KEY, String(Math.round(bytes)));
  } catch {
    // Ignore storage write errors
  }
}

const DEFAULT_CACHE_CONFIG: DynamicCacheConfig = {
  maxTotalBytes: DEFAULT_DYNAMIC_CACHE_MAX_BYTES,
  maxMemoryObjectUrls: 24, // Strict RAM ceiling for active audio Blob ObjectURLs
};

let cacheConfig: DynamicCacheConfig = {
  ...DEFAULT_CACHE_CONFIG,
  maxTotalBytes: readPersistedMaxTotalBytes(),
};

export interface DynamicWordRecord {
  id: string; // Stable ID: word:<letterId>:<normalizedArabic>
  letterId: string;
  normalizedArabic: string;
  arabicWord: string;
  french: string;
  visualToken?: string;
  createdAt: number;
  lastUsedAt: number;
  byteLength: number;
}

export interface DynamicSvgRecord {
  id: string; // Stable ID: svg:<normalizedArabic>
  normalizedArabic: string;
  french: string;
  outline: DottedOutlineGeometry;
  createdAt: number;
  lastUsedAt: number;
  byteLength: number;
}

export interface DynamicAudioRecord {
  id: string; // Stable ID: audio:ar:word:<exactNormalizedVocalizedText>
  normalizedArabic: string;
  arabicWord: string;
  voice: string;
  mimeType: string;
  data: ArrayBuffer;
  createdAt: number;
  lastUsedAt: number;
  byteLength: number;
}

export interface DynamicCacheLimitState {
  limitReached: boolean;
  configuredLimitReached: boolean;
  physicalQuotaReached: boolean;
  reason: string | null;
  totalBytes: number;
  maxTotalBytes: number;
  wordCount: number;
  svgCount: number;
  audioCount: number;
}

export interface DynamicCacheStats {
  wordCount: number;
  svgCount: number;
  audioCount: number;
  totalBytes: number;
  maxTotalBytes: number;
  persistentBackend: 'indexeddb' | 'memory';
  storagePersisted: boolean | null;
  limitReached: boolean;
  configuredLimitReached: boolean;
  physicalQuotaReached: boolean;
  limitReason: string | null;
}

export type RequiredResourceKind = 'word' | 'visual' | 'audio';

export type MissingResourceReason =
  | 'missing_visual_and_audio'
  | 'missing_visual'
  | 'missing_audio'
  | null;

export interface DynamicWordResourceState {
  contentId: string;
  record: DynamicWordRecord;
  hasExactVisual: boolean;
  visualSource: 'static' | 'cache' | 'none';
  hasAudio: boolean;
  audioSource: 'static' | 'cache' | 'none';
  isComplete: boolean;
  availableResources: RequiredResourceKind[];
  missingReason: MissingResourceReason;
  visual: AlifVisualKind;
  customOutline?: DottedOutlineGeometry;
  audioUrl?: string;
  audioByteLength?: number;
  canonicalArabicWord: string;
  entry: AlifWordEntry;
}

export interface DynamicCacheDetailedStats extends DynamicCacheStats {
  completeWordCount: number;
  partialWordCount: number;
  eligibleWordCount: number;
  usableWithoutAudioCount: number;
  pendingVisualCount: number;
  pendingAudioCount: number;
}

export interface CachedAudioHandle {
  record: DynamicAudioRecord;
  objectUrl: string;
}

// Monotonic epoch incremented ONLY on explicit user-confirmed clear
let cacheEpoch = 1;
const activeGenerationControllers = new Set<AbortController>();
const statsListeners = new Set<() => void>();

// Bounded in-memory LRU pool of ObjectURLs for audio playback (protects 1 GB RAM on Fire 7 Kids)
const memoryAudioUrlPool = new Map<string, string>();

// Fallback in-memory stores used automatically ONLY when IndexedDB is unavailable (Node tests, restricted WebView)
const memoryWords = new Map<string, DynamicWordRecord>();
const memorySvgs = new Map<string, DynamicSvgRecord>();
const memoryAudios = new Map<string, DynamicAudioRecord>();

let dbPromise: Promise<IDBDatabase | null> | null = null;
let activeDbInstance: IDBDatabase | null = null;
let usingIndexedDb = false;
let storagePersisted: boolean | null = null;
let persistenceRequested = false;
let startupSnapshotLogged = false;
let modeObserverBound = false;
let lastObservedAudioMode: AudioMode = getAudioMode();

let cacheLimitState: DynamicCacheLimitState = {
  limitReached: false,
  configuredLimitReached: false,
  physicalQuotaReached: false,
  reason: null,
  totalBytes: 0,
  maxTotalBytes: cacheConfig.maxTotalBytes,
  wordCount: 0,
  svgCount: 0,
  audioCount: 0,
};
let blockedAtMaxTotalBytes: number | null = null;
let blockedLimitReason: string | null = null;
let physicalQuotaReached = false;
let cacheTestHooks: DynamicCacheTestHooks | null = null;

export function setDynamicCacheTestHooks(hooks: DynamicCacheTestHooks | null): void {
  cacheTestHooks = hooks;
}

export function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; code?: number; message?: string };
  if (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED') {
    return true;
  }
  if (e.code === 22 || e.code === 1014) {
    return true;
  }
  if (typeof e.message === 'string' && /quota/i.test(e.message)) {
    return true;
  }
  return false;
}

function emitCacheChange(): void {
  for (const listener of statsListeners) {
    try {
      listener();
    } catch {
      // Keep listeners isolated
    }
  }
}

export function subscribeDynamicCache(listener: () => void): () => void {
  statsListeners.add(listener);
  return () => {
    statsListeners.delete(listener);
  };
}

export function getDynamicCacheConfig(): DynamicCacheConfig {
  return { ...cacheConfig };
}

export function getDynamicCacheMaxBytes(): number {
  return cacheConfig.maxTotalBytes;
}

export function configureDynamicCache(partial: Partial<DynamicCacheConfig>): void {
  cacheConfig = {
    ...cacheConfig,
    ...partial,
  };
  if (!Number.isFinite(cacheConfig.maxTotalBytes) || cacheConfig.maxTotalBytes <= 0) {
    cacheConfig.maxTotalBytes = DEFAULT_DYNAMIC_CACHE_MAX_BYTES;
  }
  if (
    blockedAtMaxTotalBytes !== null &&
    cacheConfig.maxTotalBytes > blockedAtMaxTotalBytes
  ) {
    blockedAtMaxTotalBytes = null;
    blockedLimitReason = null;
  }
  const configuredLimitReached =
    cacheLimitState.totalBytes >= cacheConfig.maxTotalBytes ||
    (blockedAtMaxTotalBytes !== null &&
      cacheConfig.maxTotalBytes <= blockedAtMaxTotalBytes &&
      cacheLimitState.totalBytes > 0);
  const limitReached = physicalQuotaReached || configuredLimitReached;
  const reason = physicalQuotaReached
    ? 'Capacité physique du navigateur ou de l’appareil insuffisante'
    : configuredLimitReached
    ? blockedLimitReason || 'Capacité maximale configurée atteinte'
    : null;
  cacheLimitState = {
    ...cacheLimitState,
    limitReached,
    configuredLimitReached,
    physicalQuotaReached,
    reason,
    maxTotalBytes: cacheConfig.maxTotalBytes,
  };
  emitCacheChange();
}

export async function setDynamicCacheMaxBytes(nextBytes: number): Promise<DynamicCacheLimitState> {
  if (!Number.isFinite(nextBytes) || nextBytes <= 0) {
    return getDynamicCacheLimitState();
  }
  const normalizedBytes = Math.round(nextBytes);
  writePersistedMaxTotalBytes(normalizedBytes);
  const previousMax = cacheConfig.maxTotalBytes;
  cacheConfig = {
    ...cacheConfig,
    maxTotalBytes: normalizedBytes,
  };
  if (
    normalizedBytes > previousMax ||
    (blockedAtMaxTotalBytes !== null && normalizedBytes > blockedAtMaxTotalBytes)
  ) {
    blockedAtMaxTotalBytes = null;
    blockedLimitReason = null;
  }
  const db = await openCacheDb();
  const state = await refreshDynamicCacheLimitState(db);
  emitCacheChange();
  return state;
}

export async function estimateBrowserStorageCapacity(): Promise<BrowserStorageEstimate> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.storage ||
    typeof navigator.storage.estimate !== 'function'
  ) {
    return { supported: false, usageBytes: null, quotaBytes: null };
  }
  try {
    const est = await navigator.storage.estimate();
    return {
      supported: true,
      usageBytes: typeof est.usage === 'number' && Number.isFinite(est.usage) ? est.usage : null,
      quotaBytes: typeof est.quota === 'number' && Number.isFinite(est.quota) ? est.quota : null,
    };
  } catch {
    return { supported: false, usageBytes: null, quotaBytes: null };
  }
}

export function getDynamicCacheLimitState(): DynamicCacheLimitState {
  return { ...cacheLimitState };
}

export function isDynamicCacheLimitReached(): boolean {
  return cacheLimitState.limitReached;
}

export function getCacheEpoch(): number {
  return cacheEpoch;
}

export function registerGenerationController(controller: AbortController): () => void {
  activeGenerationControllers.add(controller);
  return () => {
    activeGenerationControllers.delete(controller);
  };
}

export function abortAllDynamicGenerations(): number {
  const list = Array.from(activeGenerationControllers);
  activeGenerationControllers.clear();
  for (const ctrl of list) {
    try {
      ctrl.abort();
    } catch {
      // Ignore already-aborted controllers
    }
  }
  return list.length;
}

/**
 * Generates or reads an opaque random installation identifier used solely to scope
 * server-side dynamic cache clearing to this device without affecting other installations.
 */
export function getOrCreateInstallationId(): string {
  if (typeof window === 'undefined') return 'server-local';
  try {
    const existing = window.localStorage.getItem(INSTALLATION_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const randomPart =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '')
        : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 14)}`;
    const nextId = `alif_${randomPart.slice(0, 32)}`;
    window.localStorage.setItem(INSTALLATION_ID_KEY, nextId);
    return nextId;
  } catch {
    return 'alif_ephemeral';
  }
}

// Stable deterministic resource keys
export function buildDynamicWordId(letterId: string, arabicWord: string): string {
  return `word:${letterId.trim()}:${normalizeArabicKey(arabicWord)}`;
}

export function buildDynamicSvgId(arabicWord: string): string {
  return `svg:${normalizeArabicKey(arabicWord)}`;
}

export function buildDynamicAudioId(arabicWord: string): string {
  return `audio:ar:word:${normalizeAudioText(arabicWord)}`;
}

function getCurrentOriginSafe(): string {
  try {
    if (typeof window !== 'undefined' && window.location?.origin) {
      return window.location.origin;
    }
  } catch {
    // Ignore restricted environments
  }
  return 'unknown';
}

/**
 * Best-effort request for persistent WebView/browser storage via `navigator.storage.persist()`.
 * Never throws or fails when unsupported (e.g., older Android WebView / Fire 7 Kids / Node).
 * Treated strictly as an OS hint, never as an absolute guarantee against manual OS wipes.
 */
export async function requestPersistentCacheStorage(): Promise<boolean | null> {
  if (persistenceRequested) return storagePersisted;
  persistenceRequested = true;

  try {
    const storageApi =
      typeof navigator !== 'undefined'
        ? (navigator as unknown as {
            storage?: {
              persisted?: () => Promise<boolean>;
              persist?: () => Promise<boolean>;
            };
          }).storage
        : undefined;

    if (!storageApi) {
      storagePersisted = null;
      return null;
    }

    if (typeof storageApi.persisted === 'function') {
      const already = await storageApi.persisted();
      if (already) {
        storagePersisted = true;
        return true;
      }
    }

    if (typeof storageApi.persist === 'function') {
      storagePersisted = Boolean(await storageApi.persist());
      return storagePersisted;
    }

    storagePersisted = null;
    return null;
  } catch {
    storagePersisted = null;
    return null;
  }
}

/**
 * Safely creates missing object stores and indexes during IndexedDB schema upgrades
 * WITHOUT EVER dropping or clearing existing records.
 */
export function applyDynamicCacheSchemaUpgrade(
  db: IDBDatabase,
  oldVersion: number,
  newVersion: number | null
): void {
  const existingBefore = Array.from(db.objectStoreNames);

  if (!db.objectStoreNames.contains(STORE_WORDS)) {
    const wordStore = db.createObjectStore(STORE_WORDS, { keyPath: 'id' });
    wordStore.createIndex('letterId', 'letterId', { unique: false });
    wordStore.createIndex('lastUsedAt', 'lastUsedAt', { unique: false });
  }
  if (!db.objectStoreNames.contains(STORE_SVGS)) {
    const svgStore = db.createObjectStore(STORE_SVGS, { keyPath: 'id' });
    svgStore.createIndex('lastUsedAt', 'lastUsedAt', { unique: false });
  }
  if (!db.objectStoreNames.contains(STORE_AUDIOS)) {
    const audioStore = db.createObjectStore(STORE_AUDIOS, { keyPath: 'id' });
    audioStore.createIndex('normalizedArabic', 'normalizedArabic', { unique: false });
    audioStore.createIndex('lastUsedAt', 'lastUsedAt', { unique: false });
  }

  if (oldVersion > 0) {
    logFirebaseDiag('cache-migrate', 'info', 'Migration non destructive du schéma du cache dynamique', {
      dbName: DB_NAME,
      oldVersion,
      newVersion: newVersion ?? DB_VERSION,
      preservedStores: existingBefore.join(','),
    });
  }
}

function bindModeTransitionDiagnostics(): void {
  if (modeObserverBound) return;
  modeObserverBound = true;
  lastObservedAudioMode = getAudioMode();

  subscribeAudioConfig(() => {
    const nextMode = getAudioMode();
    if (nextMode === lastObservedAudioMode) return;
    const prevMode = lastObservedAudioMode;
    lastObservedAudioMode = nextMode;

    void getDynamicCacheStats()
      .then((stats) => {
        logFirebaseDiag('cache-mode', 'info', 'Changement de mode — cache dynamique conservé intact', {
          previousMode: prevMode,
          nextMode,
          wordCount: stats.wordCount,
          svgCount: stats.svgCount,
          audioCount: stats.audioCount,
          totalBytes: stats.totalBytes,
          backend: stats.persistentBackend,
          limitReached: stats.limitReached,
        });
      })
      .catch(() => {
        // Keep diagnostic observer silent on failure
      });
  });
}

function logStartupCacheSnapshotOnce(db: IDBDatabase | null): void {
  if (startupSnapshotLogged) return;
  startupSnapshotLogged = true;

  void (async () => {
    const persisted = await requestPersistentCacheStorage();
    try {
      const words = db ? await idbGetAll<DynamicWordRecord>(db, STORE_WORDS) : Array.from(memoryWords.values());
      const svgs = db ? await idbGetAll<DynamicSvgRecord>(db, STORE_SVGS) : Array.from(memorySvgs.values());
      const audios = db ? await idbGetAll<DynamicAudioRecord>(db, STORE_AUDIOS) : Array.from(memoryAudios.values());
      const totalBytes =
        words.reduce((s, x) => s + x.byteLength, 0) +
        svgs.reduce((s, x) => s + x.byteLength, 0) +
        audios.reduce((s, x) => s + x.byteLength, 0);

      logFirebaseDiag('cache-init', 'info', 'Cache dynamique initialisé et hydraté', {
        dbName: DB_NAME,
        dbVersion: DB_VERSION,
        backend: db && usingIndexedDb ? 'indexeddb' : 'memory',
        origin: getCurrentOriginSafe(),
        storagePersisted: persisted === null ? 'unsupported' : persisted,
        wordCount: words.length,
        svgCount: svgs.length,
        audioCount: audios.length,
        totalBytes,
        activeMode: getAudioMode(),
      });
    } catch {
      // Never propagate startup diagnostic logging failure
    }
  })();
}

function openCacheDb(): Promise<IDBDatabase | null> {
  bindModeTransitionDiagnostics();

  if (dbPromise) return dbPromise;
  if (typeof indexedDB === 'undefined') {
    usingIndexedDb = false;
    activeDbInstance = null;
    logStartupCacheSnapshotOnce(null);
    return Promise.resolve(null);
  }

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (event) => {
        const db = req.result;
        const oldVersion =
          typeof (event as IDBVersionChangeEvent)?.oldVersion === 'number'
            ? (event as IDBVersionChangeEvent).oldVersion
            : 0;
        const newVersion =
          typeof (event as IDBVersionChangeEvent)?.newVersion === 'number'
            ? (event as IDBVersionChangeEvent).newVersion
            : DB_VERSION;
        applyDynamicCacheSchemaUpgrade(db, oldVersion, newVersion);
      };
      req.onsuccess = () => {
        const db = req.result;
        activeDbInstance = db;
        usingIndexedDb = true;

        db.onversionchange = () => {
          try {
            db.close();
          } catch {
            // Ignore close error
          }
          if (activeDbInstance === db) {
            activeDbInstance = null;
            dbPromise = null;
          }
        };
        db.onclose = () => {
          if (activeDbInstance === db) {
            activeDbInstance = null;
            dbPromise = null;
          }
        };

        logStartupCacheSnapshotOnce(db);
        resolve(db);
      };
      req.onerror = () => {
        // NEVER cache a transient open failure forever — reset dbPromise so the next call retries!
        usingIndexedDb = false;
        activeDbInstance = null;
        dbPromise = null;
        logFirebaseDiag('cache-init', 'warn', 'Échec transitoire d’ouverture IndexedDB — nouvelle tentative au prochain accès', {
          dbName: DB_NAME,
          origin: getCurrentOriginSafe(),
          errorName: req.error?.name,
        });
        resolve(null);
      };
      req.onblocked = () => {
        // NEVER cache a blocked open forever — reset dbPromise so the next call retries!
        usingIndexedDb = false;
        activeDbInstance = null;
        dbPromise = null;
        logFirebaseDiag('cache-init', 'warn', 'Ouverture IndexedDB bloquée temporairement — nouvelle tentative au prochain accès', {
          dbName: DB_NAME,
          origin: getCurrentOriginSafe(),
        });
        resolve(null);
      };
    } catch (err) {
      usingIndexedDb = false;
      activeDbInstance = null;
      dbPromise = null;
      logFirebaseDiag('cache-init', 'warn', 'Exception à l’ouverture IndexedDB — repli mémoire temporaire', {
        dbName: DB_NAME,
        origin: getCurrentOriginSafe(),
        error: err instanceof Error ? err.message : String(err),
      });
      resolve(null);
    }
  });

  return dbPromise;
}

/**
 * Simulates an app restart for automated persistence tests by closing the live DB handle
 * and revoking volatile RAM ObjectURLs WITHOUT deleting any persistent IndexedDB records.
 */
export function resetDynamicCacheConnectionForTests(): void {
  if (activeDbInstance) {
    try {
      activeDbInstance.close();
    } catch {
      // Ignore close error
    }
    activeDbInstance = null;
  }
  dbPromise = null;
  usingIndexedDb = false;
  startupSnapshotLogged = false;
  persistenceRequested = false;
  storagePersisted = null;
  revokeAllAudioObjectUrls();
}

function idbGet<T>(db: IDBDatabase, storeName: string, key: string): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

function idbGetAll<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve((req.result as T[]) || []);
    req.onerror = () => reject(req.error);
  });
}

function idbPut<T>(db: IDBDatabase, storeName: string, value: T): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IndexedDB write failed'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB write aborted'));
  });
}

function idbDelete(db: IDBDatabase, storeName: string, key: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function idbClearStores(db: IDBDatabase, storeNames: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeNames, 'readwrite');
    for (const name of storeNames) {
      tx.objectStore(name).clear();
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function utf8ByteSize(obj: unknown): number {
  try {
    const json = JSON.stringify(obj);
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(json).byteLength;
    }
    return json.length * 2;
  } catch {
    return 128;
  }
}

function getOrCreateObjectUrl(audioId: string, data: ArrayBuffer, mimeType: string): string {
  const existing = memoryAudioUrlPool.get(audioId);
  if (existing) {
    memoryAudioUrlPool.delete(audioId);
    memoryAudioUrlPool.set(audioId, existing);
    return existing;
  }

  while (memoryAudioUrlPool.size >= cacheConfig.maxMemoryObjectUrls) {
    const oldestKey = memoryAudioUrlPool.keys().next().value;
    if (!oldestKey) break;
    const oldUrl = memoryAudioUrlPool.get(oldestKey);
    if (oldUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(oldUrl);
    }
    memoryAudioUrlPool.delete(oldestKey);
  }

  if (typeof Blob === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return `memory://${encodeURIComponent(audioId)}`;
  }

  const blob = new Blob([data], { type: mimeType || 'audio/wav' });
  const objectUrl = URL.createObjectURL(blob);
  memoryAudioUrlPool.set(audioId, objectUrl);
  return objectUrl;
}

function revokeAllAudioObjectUrls(): void {
  if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
    for (const url of memoryAudioUrlPool.values()) {
      if (url.startsWith('blob:')) {
        URL.revokeObjectURL(url);
      }
    }
  }
  memoryAudioUrlPool.clear();
}

export function decodeBase64ToArrayBuffer(base64: string): ArrayBuffer | null {
  try {
    if (typeof atob === 'function') {
      const binaryStr = atob(base64);
      const len = binaryStr.length;
      if (len < 64) return null;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i += 1) {
        bytes[i] = binaryStr.charCodeAt(i);
      }
      return bytes.buffer;
    }
    // Node fallback for automated qualification tests
    const nodeBuffer = (globalThis as unknown as { Buffer?: typeof Buffer }).Buffer;
    if (nodeBuffer) {
      const buf = nodeBuffer.from(base64, 'base64');
      if (buf.byteLength < 64) return null;
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    }
    return null;
  } catch {
    return null;
  }
}

// --- Dynamic Words Store ---

export async function getCachedDynamicWordsForLetter(letterId: string): Promise<DynamicWordRecord[]> {
  const db = await openCacheDb();
  const all = db ? await idbGetAll<DynamicWordRecord>(db, STORE_WORDS) : Array.from(memoryWords.values());
  return all
    .filter((w) => w.letterId === letterId)
    .sort((a, b) => b.lastUsedAt - a.lastUsedAt);
}

export async function getAllCachedDynamicWords(): Promise<DynamicWordRecord[]> {
  const db = await openCacheDb();
  const all = db ? await idbGetAll<DynamicWordRecord>(db, STORE_WORDS) : Array.from(memoryWords.values());
  return all.sort((a, b) => b.lastUsedAt - a.lastUsedAt);
}

export async function putCachedDynamicWord(params: {
  letterId: string;
  arabicWord: string;
  french: string;
  visualToken?: string;
  expectedEpoch?: number;
}): Promise<DynamicWordRecord | null> {
  if (typeof params.expectedEpoch === 'number' && params.expectedEpoch !== cacheEpoch) {
    return null;
  }
  const now = Date.now();
  const normalizedArabic = normalizeArabicKey(params.arabicWord);
  if (!normalizedArabic) return null;

  const id = buildDynamicWordId(params.letterId, params.arabicWord);
  const record: DynamicWordRecord = {
    id,
    letterId: params.letterId,
    normalizedArabic,
    arabicWord: normalizeAudioText(params.arabicWord),
    french: params.french.trim(),
    ...(params.visualToken ? { visualToken: params.visualToken } : {}),
    createdAt: now,
    lastUsedAt: now,
    byteLength: 0,
  };
  record.byteLength = utf8ByteSize(record);

  const db = await openCacheDb();
  if (typeof params.expectedEpoch === 'number' && params.expectedEpoch !== cacheEpoch) {
    return null;
  }

  const allowed = await checkStorageLimitBeforeWrite(db, STORE_WORDS, record.id, record.byteLength);
  if (!allowed) {
    return null;
  }

  try {
    cacheTestHooks?.onBeforePut?.(STORE_WORDS, record.id);
    if (db) {
      await idbPut(db, STORE_WORDS, record);
    } else {
      memoryWords.set(record.id, record);
    }
  } catch (err) {
    if (isQuotaExceededError(err)) {
      await handlePhysicalQuotaExceeded(db, STORE_WORDS, record.byteLength);
      return null;
    }
    throw err;
  }
  await refreshDynamicCacheLimitState(db);
  emitCacheChange();
  return record;
}

// --- Dynamic SVGs Store ---

export async function getCachedDynamicSvg(arabicWord: string): Promise<DynamicSvgRecord | null> {
  const id = buildDynamicSvgId(arabicWord);
  const db = await openCacheDb();
  const raw = db ? await idbGet<DynamicSvgRecord>(db, STORE_SVGS, id) : memorySvgs.get(id);
  if (!raw) return null;

  // Re-validate SVG geometry on read for defense in depth
  const safeOutline = sanitizeDynamicOutline(raw.outline);
  if (!safeOutline) {
    if (db) {
      await idbDelete(db, STORE_SVGS, id).catch(() => {});
    } else {
      memorySvgs.delete(id);
    }
    return null;
  }

  const updated: DynamicSvgRecord = {
    ...raw,
    outline: safeOutline,
    lastUsedAt: Date.now(),
  };
  if (db) {
    void idbPut(db, STORE_SVGS, updated).catch(() => {});
  } else {
    memorySvgs.set(id, updated);
  }
  return updated;
}

export async function putCachedDynamicSvg(params: {
  arabicWord: string;
  french: string;
  outline: unknown;
  expectedEpoch?: number;
}): Promise<DynamicSvgRecord | null> {
  if (typeof params.expectedEpoch === 'number' && params.expectedEpoch !== cacheEpoch) {
    return null;
  }
  const safeOutline = sanitizeDynamicOutline(params.outline);
  if (!safeOutline) return null;

  const normalizedArabic = normalizeArabicKey(params.arabicWord);
  if (!normalizedArabic) return null;

  const now = Date.now();
  const id = buildDynamicSvgId(params.arabicWord);
  const record: DynamicSvgRecord = {
    id,
    normalizedArabic,
    french: params.french.trim(),
    outline: safeOutline,
    createdAt: now,
    lastUsedAt: now,
    byteLength: 0,
  };
  record.byteLength = utf8ByteSize(record);

  const db = await openCacheDb();
  if (typeof params.expectedEpoch === 'number' && params.expectedEpoch !== cacheEpoch) {
    return null;
  }

  const allowed = await checkStorageLimitBeforeWrite(db, STORE_SVGS, id, record.byteLength);
  if (!allowed) {
    return null;
  }

  try {
    cacheTestHooks?.onBeforePut?.(STORE_SVGS, id);
    if (db) {
      await idbPut(db, STORE_SVGS, record);
    } else {
      memorySvgs.set(id, record);
    }
  } catch (err) {
    if (isQuotaExceededError(err)) {
      await handlePhysicalQuotaExceeded(db, STORE_SVGS, record.byteLength);
      return null;
    }
    throw err;
  }
  await refreshDynamicCacheLimitState(db);
  emitCacheChange();
  return record;
}

// --- Dynamic Audios Store ---

export async function getCachedDynamicAudio(arabicWord: string): Promise<CachedAudioHandle | null> {
  const id = buildDynamicAudioId(arabicWord);
  const db = await openCacheDb();
  let found = db ? await idbGet<DynamicAudioRecord>(db, STORE_AUDIOS, id) : memoryAudios.get(id);

  // Also check normalized Arabic match without trailing tanwin if exact key missed
  if (!found) {
    const targetNoTail = normalizeAudioText(arabicWord).replace(/[\u064B-\u0650]+$/, '');
    const allAudios = db
      ? await idbGetAll<DynamicAudioRecord>(db, STORE_AUDIOS)
      : Array.from(memoryAudios.values());
    found = allAudios.find(
      (a) => normalizeAudioText(a.arabicWord).replace(/[\u064B-\u0650]+$/, '') === targetNoTail
    );
  }

  if (!found || !found.data || found.data.byteLength < 64) {
    return null;
  }

  const updated: DynamicAudioRecord = {
    ...found,
    lastUsedAt: Date.now(),
  };
  if (db) {
    void idbPut(db, STORE_AUDIOS, updated).catch(() => {});
  } else {
    memoryAudios.set(found.id, updated);
  }

  const objectUrl = getOrCreateObjectUrl(found.id, found.data, found.mimeType);
  return { record: updated, objectUrl };
}

export async function putCachedDynamicAudio(params: {
  arabicWord: string;
  audioBase64?: string;
  audioBuffer?: ArrayBuffer;
  mimeType?: string;
  voice?: string;
  expectedEpoch?: number;
}): Promise<CachedAudioHandle | null> {
  if (typeof params.expectedEpoch === 'number' && params.expectedEpoch !== cacheEpoch) {
    return null;
  }

  const buffer =
    params.audioBuffer ??
    (typeof params.audioBase64 === 'string'
      ? decodeBase64ToArrayBuffer(params.audioBase64)
      : null);

  if (!buffer || buffer.byteLength < 64) {
    return null;
  }

  const cleanWord = normalizeAudioText(params.arabicWord);
  const normalizedArabic = normalizeArabicKey(cleanWord);
  if (!cleanWord || !normalizedArabic) return null;

  const id = buildDynamicAudioId(cleanWord);
  const now = Date.now();
  const mimeType = params.mimeType || 'audio/wav';
  const record: DynamicAudioRecord = {
    id,
    normalizedArabic,
    arabicWord: cleanWord,
    voice: params.voice || 'Kore',
    mimeType,
    data: buffer,
    createdAt: now,
    lastUsedAt: now,
    byteLength: buffer.byteLength,
  };

  const db = await openCacheDb();
  if (typeof params.expectedEpoch === 'number' && params.expectedEpoch !== cacheEpoch) {
    return null;
  }

  const allowed = await checkStorageLimitBeforeWrite(db, STORE_AUDIOS, id, record.byteLength);
  if (!allowed) {
    return null;
  }

  try {
    cacheTestHooks?.onBeforePut?.(STORE_AUDIOS, id);
    if (db) {
      await idbPut(db, STORE_AUDIOS, record);
    } else {
      memoryAudios.set(id, record);
    }
  } catch (err) {
    if (isQuotaExceededError(err)) {
      await handlePhysicalQuotaExceeded(db, STORE_AUDIOS, record.byteLength);
      return null;
    }
    throw err;
  }

  // Refresh ObjectURL if it existed for this ID
  const prevUrl = memoryAudioUrlPool.get(id);
  if (prevUrl && prevUrl.startsWith('blob:') && typeof URL !== 'undefined') {
    URL.revokeObjectURL(prevUrl);
    memoryAudioUrlPool.delete(id);
  }

  await refreshDynamicCacheLimitState(db);
  emitCacheChange();
  const objectUrl = getOrCreateObjectUrl(id, buffer, mimeType);
  return { record, objectUrl };
}

// --- Non-Destructive Storage Limit Protection (ZERO silent deletion of generated content) ---

async function readAllStoreCountsAndBytes(db: IDBDatabase | null): Promise<{
  words: DynamicWordRecord[];
  svgs: DynamicSvgRecord[];
  audios: DynamicAudioRecord[];
  totalBytes: number;
}> {
  const words = db
    ? await idbGetAll<DynamicWordRecord>(db, STORE_WORDS)
    : Array.from(memoryWords.values());
  const svgs = db
    ? await idbGetAll<DynamicSvgRecord>(db, STORE_SVGS)
    : Array.from(memorySvgs.values());
  const audios = db
    ? await idbGetAll<DynamicAudioRecord>(db, STORE_AUDIOS)
    : Array.from(memoryAudios.values());

  const totalBytes =
    words.reduce((s, x) => s + x.byteLength, 0) +
    svgs.reduce((s, x) => s + x.byteLength, 0) +
    audios.reduce((s, x) => s + x.byteLength, 0);

  return { words, svgs, audios, totalBytes };
}

async function handlePhysicalQuotaExceeded(
  db: IDBDatabase | null,
  storeName: typeof STORE_WORDS | typeof STORE_SVGS | typeof STORE_AUDIOS,
  incomingBytes: number
): Promise<void> {
  physicalQuotaReached = true;
  const state = await refreshDynamicCacheLimitState(db);
  logFirebaseDiag(
    'cache-limit',
    'warn',
    'Quota physique navigateur atteint (QuotaExceededError) — enrichissement suspendu sans suppression',
    {
      store: storeName,
      totalBytes: state.totalBytes,
      incomingBytes,
      maxTotalBytes: state.maxTotalBytes,
      wordCount: state.wordCount,
      svgCount: state.svgCount,
      audioCount: state.audioCount,
    }
  );
  emitCacheChange();
}

async function checkStorageLimitBeforeWrite(
  db: IDBDatabase | null,
  storeName: typeof STORE_WORDS | typeof STORE_SVGS | typeof STORE_AUDIOS,
  recordId: string,
  incomingBytes: number
): Promise<boolean> {
  const { words, svgs, audios, totalBytes } = await readAllStoreCountsAndBytes(db);

  if (physicalQuotaReached) {
    await refreshDynamicCacheLimitState(db);
    emitCacheChange();
    return false;
  }

  const existing =
    storeName === STORE_WORDS
      ? words.find((w) => w.id === recordId)
      : storeName === STORE_SVGS
      ? svgs.find((s) => s.id === recordId)
      : audios.find((a) => a.id === recordId);

  const projectedBytes = totalBytes - (existing?.byteLength ?? 0) + incomingBytes;

  if (projectedBytes > cacheConfig.maxTotalBytes) {
    const limitReason = 'Capacité maximale configurée atteinte';
    blockedAtMaxTotalBytes = cacheConfig.maxTotalBytes;
    blockedLimitReason = limitReason;
    cacheLimitState = {
      limitReached: true,
      configuredLimitReached: true,
      physicalQuotaReached,
      reason: limitReason,
      totalBytes,
      maxTotalBytes: cacheConfig.maxTotalBytes,
      wordCount: words.length,
      svgCount: svgs.length,
      audioCount: audios.length,
    };
    logFirebaseDiag(
      'cache-limit',
      'warn',
      'Capacité maximale configurée du cache dynamique atteinte — enrichissement suspendu sans suppression silencieuse',
      {
        store: storeName,
        reason: limitReason,
        totalBytes,
        incomingBytes,
        maxTotalBytes: cacheConfig.maxTotalBytes,
        wordCount: words.length,
        svgCount: svgs.length,
        audioCount: audios.length,
      }
    );
    emitCacheChange();
    return false;
  }

  return true;
}

async function refreshDynamicCacheLimitState(db: IDBDatabase | null): Promise<DynamicCacheLimitState> {
  const { words, svgs, audios, totalBytes } = await readAllStoreCountsAndBytes(db);

  const configuredLimitReached =
    totalBytes >= cacheConfig.maxTotalBytes ||
    (blockedAtMaxTotalBytes !== null &&
      cacheConfig.maxTotalBytes <= blockedAtMaxTotalBytes &&
      totalBytes > 0);

  let reason: string | null = null;
  if (physicalQuotaReached) {
    reason = 'Capacité physique du navigateur ou de l’appareil insuffisante';
  } else if (configuredLimitReached) {
    reason = blockedLimitReason || 'Capacité maximale configurée atteinte';
  }

  cacheLimitState = {
    limitReached: physicalQuotaReached || configuredLimitReached,
    configuredLimitReached,
    physicalQuotaReached,
    reason,
    totalBytes,
    maxTotalBytes: cacheConfig.maxTotalBytes,
    wordCount: words.length,
    svgCount: svgs.length,
    audioCount: audios.length,
  };

  return cacheLimitState;
}

/**
 * Non-destructive storage limit audit (ALIF-DYNAMIC-SELECTION-05):
 * NEVER deletes previously generated words, SVGs, or audios silently.
 * Updates `cacheLimitState` so background enrichment suspends cleanly and Settings notifies the user.
 */
export async function enforceDynamicCacheLimits(): Promise<void> {
  const db = await openCacheDb();
  const state = await refreshDynamicCacheLimitState(db);
  if (state.limitReached) {
    logFirebaseDiag('cache-limit', 'warn', 'Audit limite cache dynamique — plafond atteint, aucune donnée supprimée', {
      reason: state.reason ?? undefined,
      totalBytes: state.totalBytes,
      maxTotalBytes: state.maxTotalBytes,
      wordCount: state.wordCount,
      svgCount: state.svgCount,
      audioCount: state.audioCount,
    });
    emitCacheChange();
  }
}

export async function getAllCachedDynamicSvgs(): Promise<DynamicSvgRecord[]> {
  const db = await openCacheDb();
  const all = db
    ? await idbGetAll<DynamicSvgRecord>(db, STORE_SVGS)
    : Array.from(memorySvgs.values());
  return all.sort((a, b) => b.lastUsedAt - a.lastUsedAt);
}

export async function getAllCachedDynamicAudios(): Promise<DynamicAudioRecord[]> {
  const db = await openCacheDb();
  const all = db
    ? await idbGetAll<DynamicAudioRecord>(db, STORE_AUDIOS)
    : Array.from(memoryAudios.values());
  return all.sort((a, b) => b.lastUsedAt - a.lastUsedAt);
}

function stripTrailingCaseEnding(text: string): string {
  return normalizeAudioText(text).replace(/[\u064B-\u0650]+$/, '');
}

function hydrateWordRecordFromMaps(
  record: DynamicWordRecord,
  letter: ArabicLetter,
  manifest: AudioManifest | null,
  svgById: Map<string, DynamicSvgRecord>,
  audioById: Map<string, DynamicAudioRecord>,
  audioByNoTail: Map<string, DynamicAudioRecord>
): DynamicWordResourceState {
  const fallbackVisual: AlifVisualKind = { type: 'story', id: letter.illustrationId };

  // 1. Visual resolution (strictly exact match: static catalog -> cached dynamic SVG -> none)
  let visual: AlifVisualKind = fallbackVisual;
  let customOutline: DottedOutlineGeometry | undefined;
  let visualSource: 'static' | 'cache' | 'none' = 'none';
  let hasExactVisual = false;

  const staticVisual = findStaticVisualForWord(record.arabicWord, record.visualToken);
  if (staticVisual) {
    visual = staticVisual.visual;
    visualSource = 'static';
    hasExactVisual = true;
  } else {
    const svgRec = svgById.get(buildDynamicSvgId(record.arabicWord));
    if (svgRec) {
      const safeOutline = sanitizeDynamicOutline(svgRec.outline);
      if (safeOutline) {
        customOutline = safeOutline;
        visualSource = 'cache';
        hasExactVisual = true;
      }
    }
  }

  // 2. Audio resolution (strictly exact match: static MP3 -> cached dynamic Kore audio -> none)
  let audioSource: 'static' | 'cache' | 'none' = 'none';
  let hasAudio = false;
  let audioUrl: string | undefined;
  let audioByteLength: number | undefined;
  let canonicalArabicWord = record.arabicWord;

  const staticAudio = findStaticAudioForWord(record.arabicWord, manifest);
  if (staticAudio) {
    audioSource = 'static';
    hasAudio = true;
    canonicalArabicWord = staticAudio.canonicalWordText;
    audioByteLength = staticAudio.entry.bytes;
  } else {
    const exactId = buildDynamicAudioId(record.arabicWord);
    const dynamicAudio =
      audioById.get(exactId) || audioByNoTail.get(stripTrailingCaseEnding(record.arabicWord));
    if (dynamicAudio && dynamicAudio.data && dynamicAudio.data.byteLength >= 64) {
      audioSource = 'cache';
      hasAudio = true;
      canonicalArabicWord = dynamicAudio.arabicWord;
      audioByteLength = dynamicAudio.byteLength;
      audioUrl = getOrCreateObjectUrl(dynamicAudio.id, dynamicAudio.data, dynamicAudio.mimeType);
    }
  }

  const isComplete = hasExactVisual && hasAudio;
  const contentId = `dyn:${letter.id}:${record.normalizedArabic}`;
  const availableResources: RequiredResourceKind[] = ['word'];
  if (hasExactVisual) availableResources.push('visual');
  if (hasAudio) availableResources.push('audio');

  const missingReason: MissingResourceReason =
    !hasExactVisual && !hasAudio
      ? 'missing_visual_and_audio'
      : !hasExactVisual
      ? 'missing_visual'
      : !hasAudio
      ? 'missing_audio'
      : null;

  const entry: AlifWordEntry = {
    id: contentId,
    arabicWord: canonicalArabicWord,
    french: record.french,
    visual,
    ...(customOutline ? { customOutline } : {}),
    source: audioSource === 'static' ? 'mp3' : 'gemini-live',
    ...(audioUrl ? { audioUrl } : {}),
    ...(audioByteLength ? { audioByteLength } : {}),
    hasAudio,
    hasExactVisual,
  };

  return {
    contentId,
    record,
    hasExactVisual,
    visualSource,
    hasAudio,
    audioSource,
    isComplete,
    availableResources,
    missingReason,
    visual,
    ...(customOutline ? { customOutline } : {}),
    ...(audioUrl ? { audioUrl } : {}),
    ...(audioByteLength ? { audioByteLength } : {}),
    canonicalArabicWord,
    entry,
  };
}

/**
 * Checks whether a hydrated dynamic word satisfies ALL resources required by an activity.
 */
export function meetsActivityRequirements(
  item: DynamicWordResourceState,
  required: readonly RequiredResourceKind[]
): boolean {
  for (const kind of required) {
    if (kind === 'word') {
      if (!item.entry.arabicWord.trim() || !item.entry.french.trim()) return false;
    } else if (kind === 'visual') {
      if (!item.hasExactVisual || item.visualSource === 'none') return false;
    } else if (kind === 'audio') {
      if (!item.hasAudio || item.audioSource === 'none') return false;
    }
  }
  return true;
}

/**
 * Returns the exact diagnostic reason why a cached dynamic word is temporarily excluded
 * for a given set of required activity resources, or `null` when eligible.
 */
export function getMissingReasonForRequirements(
  item: DynamicWordResourceState,
  required: readonly RequiredResourceKind[]
): MissingResourceReason {
  const needsVisual = required.includes('visual') && (!item.hasExactVisual || item.visualSource === 'none');
  const needsAudio = required.includes('audio') && (!item.hasAudio || item.audioSource === 'none');
  if (needsVisual && needsAudio) return 'missing_visual_and_audio';
  if (needsVisual) return 'missing_visual';
  if (needsAudio) return 'missing_audio';
  return null;
}

/**
 * Hydrates all cached dynamic words for a single letter using ONLY local static + IndexedDB data
 * (0 network calls). Preserves partial states (validated word with or without SVG / audio).
 */
export async function hydrateDynamicWordsForLetter(
  letter: ArabicLetter,
  manifest: AudioManifest | null
): Promise<DynamicWordResourceState[]> {
  const [words, svgs, audios] = await Promise.all([
    getCachedDynamicWordsForLetter(letter.id),
    getAllCachedDynamicSvgs(),
    getAllCachedDynamicAudios(),
  ]);

  if (words.length === 0) return [];

  const svgById = new Map<string, DynamicSvgRecord>(svgs.map((s) => [s.id, s]));
  const audioById = new Map<string, DynamicAudioRecord>(audios.map((a) => [a.id, a]));
  const audioByNoTail = new Map<string, DynamicAudioRecord>();
  for (const a of audios) {
    const k = stripTrailingCaseEnding(a.arabicWord);
    if (k && !audioByNoTail.has(k)) {
      audioByNoTail.set(k, a);
    }
  }

  return words.map((record) =>
    hydrateWordRecordFromMaps(record, letter, manifest, svgById, audioById, audioByNoTail)
  );
}

/**
 * Hydrates all cached dynamic words across all letters using ONLY local data (0 network calls).
 */
export async function hydrateAllDynamicWords(
  manifest: AudioManifest | null
): Promise<DynamicWordResourceState[]> {
  const [words, svgs, audios] = await Promise.all([
    getAllCachedDynamicWords(),
    getAllCachedDynamicSvgs(),
    getAllCachedDynamicAudios(),
  ]);

  if (words.length === 0) return [];

  const letterById = new Map<string, ArabicLetter>(ARABIC_LETTERS.map((l) => [l.id, l]));
  const svgById = new Map<string, DynamicSvgRecord>(svgs.map((s) => [s.id, s]));
  const audioById = new Map<string, DynamicAudioRecord>(audios.map((a) => [a.id, a]));
  const audioByNoTail = new Map<string, DynamicAudioRecord>();
  for (const a of audios) {
    const k = stripTrailingCaseEnding(a.arabicWord);
    if (k && !audioByNoTail.has(k)) {
      audioByNoTail.set(k, a);
    }
  }

  return words.map((record) => {
    const letter = letterById.get(record.letterId) || ARABIC_LETTERS[0];
    return hydrateWordRecordFromMaps(record, letter, manifest, svgById, audioById, audioByNoTail);
  });
}

/**
 * Fast local-only audio lookup used to seamlessly enable the pronunciation button of an already
 * displayed word the instant its Kore audio arrives in the background cache.
 */
export async function lookupDynamicOrStaticAudioForWord(
  arabicWord: string,
  manifest: AudioManifest | null
): Promise<{
  source: 'mp3' | 'gemini-live';
  canonicalArabicWord: string;
  audioUrl?: string;
  audioByteLength?: number;
} | null> {
  const staticAudio = findStaticAudioForWord(arabicWord, manifest);
  if (staticAudio) {
    return {
      source: 'mp3',
      canonicalArabicWord: staticAudio.canonicalWordText,
      audioByteLength: staticAudio.entry.bytes,
    };
  }
  const dynamicAudio = await getCachedDynamicAudio(arabicWord);
  if (dynamicAudio) {
    return {
      source: 'gemini-live',
      canonicalArabicWord: dynamicAudio.record.arabicWord,
      audioUrl: dynamicAudio.objectUrl,
      audioByteLength: dynamicAudio.record.byteLength,
    };
  }
  return null;
}

// --- Statistics & Safe Deletion ---

export async function getDynamicCacheStats(): Promise<DynamicCacheStats> {
  const db = await openCacheDb();
  const limitState = await refreshDynamicCacheLimitState(db);

  return {
    wordCount: limitState.wordCount,
    svgCount: limitState.svgCount,
    audioCount: limitState.audioCount,
    totalBytes: limitState.totalBytes,
    maxTotalBytes: cacheConfig.maxTotalBytes,
    persistentBackend: db && usingIndexedDb ? 'indexeddb' : 'memory',
    storagePersisted,
    limitReached: limitState.limitReached,
    configuredLimitReached: limitState.configuredLimitReached,
    physicalQuotaReached: limitState.physicalQuotaReached,
    limitReason: limitState.reason,
  };
}

export async function getDynamicCacheDetailedStats(
  manifest: AudioManifest | null,
  activeMode: AudioMode = getAudioMode()
): Promise<DynamicCacheDetailedStats> {
  const [baseStats, hydrated] = await Promise.all([
    getDynamicCacheStats(),
    hydrateAllDynamicWords(manifest),
  ]);

  let completeWordCount = 0;
  let usableWithoutAudioCount = 0;
  let pendingVisualCount = 0;
  let pendingAudioCount = 0;

  for (const item of hydrated) {
    if (item.isComplete) completeWordCount += 1;
    if (!item.hasAudio) {
      usableWithoutAudioCount += 1;
      pendingAudioCount += 1;
    }
    if (!item.hasExactVisual) {
      pendingVisualCount += 1;
    }
  }

  const partialWordCount = Math.max(0, baseStats.wordCount - completeWordCount);
  const eligibleWordCount = activeMode === 'gemini-live' ? completeWordCount : 0;

  return {
    ...baseStats,
    completeWordCount,
    partialWordCount,
    eligibleWordCount,
    usableWithoutAudioCount,
    pendingVisualCount,
    pendingAudioCount,
  };
}

/**
 * Safely deletes ONLY dynamically generated runtime resources (words, SVGs, audios).
 * MUST ONLY be invoked on explicit user-confirmed manual action (or automated test cleanup).
 * - Immediately aborts any in-flight generation and increments `cacheEpoch` so no stale
 *   response can repopulate the cache.
 * - Logs the deletion with its explicit cause and pre-clear counts.
 * - Never touches static build-time assets, manifest, preferences, progress, or drawings.
 * - Optionally clears this installation's isolated server-side runtime cache without affecting
 *   other installations.
 */
export async function clearDynamicCache(options?: {
  clearServerCache?: boolean;
  reason?: string;
}): Promise<{
  abortedGenerations: number;
  serverCleared: boolean;
}> {
  const reason = options?.reason || 'manual-user-clear';
  const dbBefore = await openCacheDb();
  const beforeCounts = await readAllStoreCountsAndBytes(dbBefore);

  logFirebaseDiag('cache-clear', 'warn', 'Suppression explicite du cache dynamique demandée', {
    reason,
    previousWordCount: beforeCounts.words.length,
    previousSvgCount: beforeCounts.svgs.length,
    previousAudioCount: beforeCounts.audios.length,
    previousTotalBytes: beforeCounts.totalBytes,
  });

  cacheEpoch += 1;
  const abortedGenerations = abortAllDynamicGenerations();
  requestCloseLiveSession();
  revokeAllAudioObjectUrls();

  memoryWords.clear();
  memorySvgs.clear();
  memoryAudios.clear();

  if (dbBefore) {
    await idbClearStores(dbBefore, [STORE_WORDS, STORE_SVGS, STORE_AUDIOS]);
  }

  blockedAtMaxTotalBytes = null;
  blockedLimitReason = null;
  physicalQuotaReached = false;
  cacheLimitState = {
    limitReached: false,
    configuredLimitReached: false,
    physicalQuotaReached: false,
    reason: null,
    totalBytes: 0,
    maxTotalBytes: cacheConfig.maxTotalBytes,
    wordCount: 0,
    svgCount: 0,
    audioCount: 0,
  };

  let serverCleared = false;
  if (
    options?.clearServerCache !== false &&
    typeof fetch === 'function' &&
    (typeof navigator === 'undefined' || navigator.onLine !== false)
  ) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      try {
        const res = await fetch(resolveLiveApiUrl('/api/alif-live/cache/clear'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Alif-Client-Id': getOrCreateInstallationId(),
          },
          body: '{}',
          signal: controller.signal,
        });
        serverCleared = res.ok;
      } finally {
        clearTimeout(timer);
      }
    } catch {
      serverCleared = false;
    }
  }

  emitCacheChange();
  return { abortedGenerations, serverCleared };
}

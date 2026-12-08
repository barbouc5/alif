import { ARABIC_LETTERS, ArabicLetter } from '../data/arabicCurriculum';
import { AudioManifest, normalizeAudioText } from './audioInventory';
import { AlifVisualKind, AlifWordEntry, normalizeArabicKey } from './alifWordBank';
import { requestCloseLiveSession, resolveLiveApiUrl } from './audioModeConfig';
import { DottedOutlineGeometry, sanitizeDynamicOutline } from './drawingOutlineShapes';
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
 * - Enforces configurable size limits and LRU eviction (adapted to Amazon Fire 7 Kids / 1 GB RAM).
 * - Cancels in-flight generations and increments a generation epoch on clear so no stale write
 *   can repopulate the cache after cleanup.
 */

const DB_NAME = 'alif_dynamic_cache_v1';
const DB_VERSION = 1;
const STORE_WORDS = 'words';
const STORE_SVGS = 'svgs';
const STORE_AUDIOS = 'audios';

const INSTALLATION_ID_KEY = 'alif_installation_id_v1';

export interface DynamicCacheConfig {
  maxTotalBytes: number;
  maxWords: number;
  maxSvgs: number;
  maxAudios: number;
  maxMemoryObjectUrls: number;
}

const DEFAULT_CACHE_CONFIG: DynamicCacheConfig = {
  maxTotalBytes: 12 * 1024 * 1024, // 12 MB persistent storage ceiling (safe on Fire 7 Kids)
  maxWords: 120,
  maxSvgs: 120,
  maxAudios: 80,
  maxMemoryObjectUrls: 24, // Strict RAM ceiling for active audio Blob ObjectURLs
};

let cacheConfig: DynamicCacheConfig = { ...DEFAULT_CACHE_CONFIG };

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

export interface DynamicCacheStats {
  wordCount: number;
  svgCount: number;
  audioCount: number;
  totalBytes: number;
  maxTotalBytes: number;
  persistentBackend: 'indexeddb' | 'memory';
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
  usableWithoutAudioCount: number;
  pendingVisualCount: number;
  pendingAudioCount: number;
}

export interface CachedAudioHandle {
  record: DynamicAudioRecord;
  objectUrl: string;
}

// Monotonic epoch incremented on clear to discard any stale in-flight writes
let cacheEpoch = 1;
const activeGenerationControllers = new Set<AbortController>();
const statsListeners = new Set<() => void>();

// Bounded in-memory LRU pool of ObjectURLs for audio playback (protects 1 GB RAM on Fire 7 Kids)
const memoryAudioUrlPool = new Map<string, string>();

// Fallback in-memory stores used automatically if IndexedDB is unavailable (Node tests, restricted WebView)
const memoryWords = new Map<string, DynamicWordRecord>();
const memorySvgs = new Map<string, DynamicSvgRecord>();
const memoryAudios = new Map<string, DynamicAudioRecord>();

let dbPromise: Promise<IDBDatabase | null> | null = null;
let usingIndexedDb = false;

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

export function configureDynamicCache(partial: Partial<DynamicCacheConfig>): void {
  cacheConfig = {
    ...cacheConfig,
    ...partial,
  };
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

function openCacheDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  if (typeof indexedDB === 'undefined') {
    usingIndexedDb = false;
    dbPromise = Promise.resolve(null);
    return dbPromise;
  }

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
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
      };
      req.onsuccess = () => {
        usingIndexedDb = true;
        resolve(req.result);
      };
      req.onerror = () => {
        usingIndexedDb = false;
        resolve(null);
      };
      req.onblocked = () => {
        usingIndexedDb = false;
        resolve(null);
      };
    } catch {
      usingIndexedDb = false;
      resolve(null);
    }
  });

  return dbPromise;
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
    tx.onerror = () => reject(tx.error);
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
  if (db) {
    await idbPut(db, STORE_WORDS, record);
  } else {
    memoryWords.set(record.id, record);
  }
  await enforceDynamicCacheLimits();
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
  if (db) {
    await idbPut(db, STORE_SVGS, record);
  } else {
    memorySvgs.set(id, record);
  }
  await enforceDynamicCacheLimits();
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
  if (db) {
    await idbPut(db, STORE_AUDIOS, record);
  } else {
    memoryAudios.set(id, record);
  }

  // Refresh ObjectURL if it existed for this ID
  const prevUrl = memoryAudioUrlPool.get(id);
  if (prevUrl && prevUrl.startsWith('blob:') && typeof URL !== 'undefined') {
    URL.revokeObjectURL(prevUrl);
    memoryAudioUrlPool.delete(id);
  }

  await enforceDynamicCacheLimits();
  emitCacheChange();
  const objectUrl = getOrCreateObjectUrl(id, buffer, mimeType);
  return { record, objectUrl };
}

// --- LRU Eviction (strictly limited to dynamic cache, NEVER touches static resources) ---

export async function enforceDynamicCacheLimits(): Promise<void> {
  const db = await openCacheDb();
  const words = db ? await idbGetAll<DynamicWordRecord>(db, STORE_WORDS) : Array.from(memoryWords.values());
  const svgs = db ? await idbGetAll<DynamicSvgRecord>(db, STORE_SVGS) : Array.from(memorySvgs.values());
  const audios = db ? await idbGetAll<DynamicAudioRecord>(db, STORE_AUDIOS) : Array.from(memoryAudios.values());

  const removeItem = async (store: string, id: string) => {
    if (store === STORE_AUDIOS) {
      const url = memoryAudioUrlPool.get(id);
      if (url && url.startsWith('blob:') && typeof URL !== 'undefined') {
        URL.revokeObjectURL(url);
      }
      memoryAudioUrlPool.delete(id);
    }
    if (db) {
      await idbDelete(db, store, id);
    } else if (store === STORE_WORDS) {
      memoryWords.delete(id);
    } else if (store === STORE_SVGS) {
      memorySvgs.delete(id);
    } else if (store === STORE_AUDIOS) {
      memoryAudios.delete(id);
    }
  };

  // 1. Per-store count caps (oldest lastUsedAt first)
  if (words.length > cacheConfig.maxWords) {
    words.sort((a, b) => a.lastUsedAt - b.lastUsedAt);
    const excess = words.splice(0, words.length - cacheConfig.maxWords);
    for (const item of excess) await removeItem(STORE_WORDS, item.id);
  }
  if (svgs.length > cacheConfig.maxSvgs) {
    svgs.sort((a, b) => a.lastUsedAt - b.lastUsedAt);
    const excess = svgs.splice(0, svgs.length - cacheConfig.maxSvgs);
    for (const item of excess) await removeItem(STORE_SVGS, item.id);
  }
  if (audios.length > cacheConfig.maxAudios) {
    audios.sort((a, b) => a.lastUsedAt - b.lastUsedAt);
    const excess = audios.splice(0, audios.length - cacheConfig.maxAudios);
    for (const item of excess) await removeItem(STORE_AUDIOS, item.id);
  }

  // 2. Total byte cap (evict oldest entries globally across dynamic stores)
  let totalBytes =
    words.reduce((s, x) => s + x.byteLength, 0) +
    svgs.reduce((s, x) => s + x.byteLength, 0) +
    audios.reduce((s, x) => s + x.byteLength, 0);

  if (totalBytes > cacheConfig.maxTotalBytes) {
    const combined: Array<{ store: string; id: string; lastUsedAt: number; byteLength: number }> = [
      ...audios.map((a) => ({
        store: STORE_AUDIOS,
        id: a.id,
        lastUsedAt: a.lastUsedAt,
        byteLength: a.byteLength,
      })),
      ...svgs.map((s) => ({
        store: STORE_SVGS,
        id: s.id,
        lastUsedAt: s.lastUsedAt,
        byteLength: s.byteLength,
      })),
      ...words.map((w) => ({
        store: STORE_WORDS,
        id: w.id,
        lastUsedAt: w.lastUsedAt,
        byteLength: w.byteLength,
      })),
    ].sort((a, b) => a.lastUsedAt - b.lastUsedAt);

    for (const entry of combined) {
      if (totalBytes <= cacheConfig.maxTotalBytes) break;
      await removeItem(entry.store, entry.id);
      totalBytes -= entry.byteLength;
    }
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
  const words = db ? await idbGetAll<DynamicWordRecord>(db, STORE_WORDS) : Array.from(memoryWords.values());
  const svgs = db ? await idbGetAll<DynamicSvgRecord>(db, STORE_SVGS) : Array.from(memorySvgs.values());
  const audios = db ? await idbGetAll<DynamicAudioRecord>(db, STORE_AUDIOS) : Array.from(memoryAudios.values());

  const totalBytes =
    words.reduce((s, x) => s + x.byteLength, 0) +
    svgs.reduce((s, x) => s + x.byteLength, 0) +
    audios.reduce((s, x) => s + x.byteLength, 0);

  return {
    wordCount: words.length,
    svgCount: svgs.length,
    audioCount: audios.length,
    totalBytes,
    maxTotalBytes: cacheConfig.maxTotalBytes,
    persistentBackend: db && usingIndexedDb ? 'indexeddb' : 'memory',
  };
}

export async function getDynamicCacheDetailedStats(
  manifest: AudioManifest | null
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

  return {
    ...baseStats,
    completeWordCount,
    usableWithoutAudioCount,
    pendingVisualCount,
    pendingAudioCount,
  };
}

/**
 * Safely deletes ONLY dynamically generated runtime resources (words, SVGs, audios).
 * - Immediately aborts any in-flight generation and increments `cacheEpoch` so no stale
 *   response can repopulate the cache.
 * - Never touches static build-time assets, manifest, preferences, progress, or drawings.
 * - Optionally clears this installation's isolated server-side runtime cache without affecting
 *   other installations.
 */
export async function clearDynamicCache(options?: {
  clearServerCache?: boolean;
}): Promise<{
  abortedGenerations: number;
  serverCleared: boolean;
}> {
  cacheEpoch += 1;
  const abortedGenerations = abortAllDynamicGenerations();
  requestCloseLiveSession();
  revokeAllAudioObjectUrls();

  memoryWords.clear();
  memorySvgs.clear();
  memoryAudios.clear();

  const db = await openCacheDb();
  if (db) {
    await idbClearStores(db, [STORE_WORDS, STORE_SVGS, STORE_AUDIOS]);
  }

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

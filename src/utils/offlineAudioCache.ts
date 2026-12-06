import {
  ARABIC_LETTERS,
  TREASURE_STICKERS,
  WORD_CHALLENGES,
} from '../data/arabicCurriculum';
import { SLATE_WORDS_BANK } from '../data/wordSlateBank';
import { ANIMAL_DRAWING_BANK } from '../data/animalDrawingBank';

export type CachedSpeechStyle = 'letter' | 'vowel' | 'word';

export interface AudioPackEntry {
  key: string;
  text: string;
  style: CachedSpeechStyle;
}

export interface OfflinePackProgress {
  total: number;
  cached: number;
  failed: number;
  inProgress: boolean;
  rateLimited?: boolean;
}

const DB_NAME = 'alif_offline_audio_v1';
const DB_VERSION = 1;
const STORE_NAME = 'wav_clips';
const CACHE_STORAGE_NAME = 'alif-audio-wav-v1';
const CACHE_KEY_PREFIX = '/__alif_audio_cache__/';
export const AUDIO_CACHE_UPDATED_EVENT = 'alif-audio-cache-updated';

interface StoredClip {
  key: string;
  buffer: ArrayBuffer;
  updatedAt: number;
}

const fallbackMemoryStore = new Map<string, ArrayBuffer>();
let dbPromise: Promise<IDBDatabase | null> | null = null;

function notifyCacheUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(AUDIO_CACHE_UPDATED_EVENT));
  }
}

export function buildTtsRequestUrl(text: string, style: CachedSpeechStyle): string {
  const params = new URLSearchParams({
    style,
    text: text.trim(),
  });
  return `/api/tts?${params.toString()}`;
}

function makeCacheStorageRequestUrl(key: string): string {
  return `${CACHE_KEY_PREFIX}${encodeURIComponent(key)}`;
}

function openAudioDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'key' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
      request.onblocked = () => resolve(null);
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });

  return dbPromise;
}

async function getFromCacheStorage(key: string): Promise<ArrayBuffer | null> {
  if (typeof window === 'undefined' || !('caches' in window)) return null;
  try {
    const cache = await window.caches.open(CACHE_STORAGE_NAME);
    const match = await cache.match(makeCacheStorageRequestUrl(key));
    if (!match || !match.ok) return null;
    const buf = await match.arrayBuffer();
    return buf.byteLength > 44 ? buf : null;
  } catch {
    return null;
  }
}

async function putInCacheStorage(key: string, buffer: ArrayBuffer): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const cache = await window.caches.open(CACHE_STORAGE_NAME);
    const res = new Response(buffer.slice(0), {
      status: 200,
      headers: {
        'Content-Type': 'audio/wav',
        'X-Alif-Audio-Key': encodeURIComponent(key),
      },
    });
    await cache.put(makeCacheStorageRequestUrl(key), res);
  } catch {
    // Ignore Cache API quota/security errors on restricted WebViews
  }
}

async function getKeysFromCacheStorage(): Promise<string[]> {
  if (typeof window === 'undefined' || !('caches' in window)) return [];
  try {
    const cache = await window.caches.open(CACHE_STORAGE_NAME);
    const requests = await cache.keys();
    const out: string[] = [];
    for (const req of requests) {
      const idx = req.url.indexOf(CACHE_KEY_PREFIX);
      if (idx !== -1) {
        const encoded = req.url.slice(idx + CACHE_KEY_PREFIX.length);
        try {
          out.push(decodeURIComponent(encoded));
        } catch {
          // Ignore malformed key
        }
      }
    }
    return out;
  } catch {
    return [];
  }
}

export function makeAudioCacheKey(text: string, style: CachedSpeechStyle): string {
  return `${style}:${text.trim()}`;
}

export function hasMemoryCachedWav(key: string): boolean {
  return fallbackMemoryStore.has(key);
}

export async function getCachedWav(key: string): Promise<ArrayBuffer | null> {
  const mem = fallbackMemoryStore.get(key);
  if (mem && mem.byteLength > 44) {
    return mem.slice(0);
  }

  // 1. Try IndexedDB
  const db = await openAudioDb();
  if (db) {
    const idbBuffer = await new Promise<ArrayBuffer | null>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(key);
        req.onsuccess = () => {
          const record = req.result as StoredClip | undefined;
          if (record?.buffer && record.buffer.byteLength > 44) {
            resolve(record.buffer.slice(0));
          } else {
            resolve(null);
          }
        };
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });

    if (idbBuffer) {
      fallbackMemoryStore.set(key, idbBuffer.slice(0));
      return idbBuffer;
    }
  }

  // 2. Fallback to Browser Cache API mirror (reliable across PWA & Fire/Android WebViews)
  const cacheApiBuffer = await getFromCacheStorage(key);
  if (cacheApiBuffer) {
    fallbackMemoryStore.set(key, cacheApiBuffer.slice(0));
    return cacheApiBuffer;
  }

  return null;
}

export async function putCachedWav(key: string, buffer: ArrayBuffer): Promise<void> {
  if (!buffer || buffer.byteLength <= 44) return;
  const copy = buffer.slice(0);
  fallbackMemoryStore.set(key, copy);

  const idbTask = (async () => {
    const db = await openAudioDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const record: StoredClip = {
          key,
          buffer: copy.slice(0),
          updatedAt: Date.now(),
        };
        const req = store.put(record);
        req.onsuccess = () => resolve();
        req.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  })();

  const cacheApiTask = putInCacheStorage(key, copy);

  await Promise.allSettled([idbTask, cacheApiTask]);
  notifyCacheUpdated();
}

export async function getCachedKeySet(): Promise<Set<string>> {
  const keys = new Set<string>(fallbackMemoryStore.keys());

  const [idbKeys, cacheKeys] = await Promise.all([
    (async () => {
      const db = await openAudioDb();
      if (!db) return [] as string[];
      return new Promise<string[]>((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, 'readonly');
          const store = tx.objectStore(STORE_NAME);
          const req = store.getAllKeys();
          req.onsuccess = () => {
            const result = req.result as Array<IDBValidKey>;
            resolve(result.filter((k): k is string => typeof k === 'string'));
          };
          req.onerror = () => resolve([]);
        } catch {
          resolve([]);
        }
      });
    })(),
    getKeysFromCacheStorage(),
  ]);

  for (const k of idbKeys) keys.add(k);
  for (const k of cacheKeys) keys.add(k);
  return keys;
}

export function getFullAudioPackEntries(): AudioPackEntry[] {
  const seen = new Set<string>();
  const entries: AudioPackEntry[] = [];

  const pushEntry = (text: string, style: CachedSpeechStyle) => {
    const clean = text.trim();
    if (!clean) return;
    const key = makeAudioCacheKey(clean, style);
    if (seen.has(key)) return;
    seen.add(key);
    entries.push({ key, text: clean, style });
  };

  // 1. All 28 letter names
  for (const item of ARABIC_LETTERS) {
    pushEntry(item.arabicName, 'letter');
  }

  // 2. All example words, word challenges, and treasure titles
  for (const item of ARABIC_LETTERS) {
    pushEntry(item.exampleWord, 'word');
  }
  for (const word of WORD_CHALLENGES) {
    pushEntry(word.arabicWord, 'word');
  }
  for (const sticker of TREASURE_STICKERS) {
    pushEntry(sticker.arabicTitle, 'word');
  }
  for (const slateWord of SLATE_WORDS_BANK) {
    pushEntry(slateWord.arabicWord, 'word');
  }
  for (const animal of ANIMAL_DRAWING_BANK) {
    pushEntry(animal.arabicWord, 'word');
  }

  // 3. All short vowel syllables (fatha, kasra, damma)
  for (const item of ARABIC_LETTERS) {
    pushEntry(item.vowels.fatha, 'vowel');
    pushEntry(item.vowels.kasra, 'vowel');
    pushEntry(item.vowels.damma, 'vowel');
  }

  return entries;
}

export async function getOfflineAudioStatus(): Promise<{ total: number; cached: number }> {
  const entries = getFullAudioPackEntries();
  const cachedSet = await getCachedKeySet();
  let cached = 0;
  for (const entry of entries) {
    if (cachedSet.has(entry.key)) cached += 1;
  }
  return { total: entries.length, cached };
}

interface ClipFetchResult {
  buffer: ArrayBuffer | null;
  rateLimited: boolean;
}

async function fetchSingleClipWithRetry(
  entry: AudioPackEntry,
  signal?: AbortSignal
): Promise<ClipFetchResult> {
  const url = buildTtsRequestUrl(entry.text, entry.style);

  for (let attempt = 0; attempt < 2; attempt++) {
    if (signal?.aborted) return { buffer: null, rateLimited: false };

    const timeoutController = new AbortController();
    const timer = window.setTimeout(() => timeoutController.abort(), 12_000);
    const onExternalAbort = () => timeoutController.abort();
    signal?.addEventListener('abort', onExternalAbort, { once: true });

    try {
      const res = await fetch(url, {
        method: 'GET',
        signal: timeoutController.signal,
      });
      if (res.status === 429) {
        return { buffer: null, rateLimited: true };
      }
      if (res.ok) {
        const buf = await res.arrayBuffer();
        if (buf.byteLength > 44) {
          return { buffer: buf, rateLimited: false };
        }
      }
    } catch {
      if (signal?.aborted) return { buffer: null, rateLimited: false };
    } finally {
      window.clearTimeout(timer);
      signal?.removeEventListener('abort', onExternalAbort);
    }

    if (attempt === 0) {
      await new Promise((r) => setTimeout(r, 450));
    }
  }
  return { buffer: null, rateLimited: false };
}

export async function downloadOfflineAudioPack(options: {
  onProgress?: (stats: OfflinePackProgress) => void;
  signal?: AbortSignal;
}): Promise<OfflinePackProgress> {
  const entries = getFullAudioPackEntries();
  const cachedSet = await getCachedKeySet();
  const missing = entries.filter((e) => !cachedSet.has(e.key));

  let cached = entries.length - missing.length;
  let failed = 0;
  let rateLimited = false;
  const total = entries.length;

  options.onProgress?.({
    total,
    cached,
    failed,
    inProgress: missing.length > 0,
    rateLimited: false,
  });

  if (missing.length === 0) {
    return { total, cached, failed: 0, inProgress: false, rateLimited: false };
  }

  for (let i = 0; i < missing.length; i++) {
    if (options.signal?.aborted) break;
    const entry = missing[i];
    if (!entry) break;

    const { buffer, rateLimited: hitLimit } = await fetchSingleClipWithRetry(
      entry,
      options.signal
    );
    if (options.signal?.aborted) break;

    if (hitLimit) {
      rateLimited = true;
      failed += 1;
      break;
    }

    if (buffer) {
      await putCachedWav(entry.key, buffer);
      cached += 1;
    } else {
      failed += 1;
    }

    options.onProgress?.({
      total,
      cached,
      failed,
      inProgress: true,
      rateLimited: false,
    });

    if (i < missing.length - 1 && !options.signal?.aborted) {
      await new Promise((r) => setTimeout(r, 400));
    }
  }

  const finalStats: OfflinePackProgress = {
    total,
    cached,
    failed,
    inProgress: false,
    rateLimited,
  };
  options.onProgress?.(finalStats);
  return finalStats;
}

import type { CurriculumManager } from '../curriculum/curriculumRegistry';
import type { SchoolLevelId } from '../curriculum/types';
import {
  applySetSchoolLevel,
  getBrowserStorageAdapter,
  loadOrMigrateProgress,
  saveStoredProgressV2,
  type StorageAdapter,
} from './progressStorage';

export type LevelCheckpoint = { levelId: SchoolLevelId; resetId?: string };

/**
 * Bounded timeout for cold-start IndexedDB checkpoint recovery.
 * 750 ms gives slow Fire HD 8 eMMC enough headroom to open LevelDB on cold boot
 * while preventing an indefinite white screen when IndexedDB stalls or blocks.
 */
export const NATIVE_CHECKPOINT_RESTORE_TIMEOUT_MS = 750;
export const NATIVE_CHECKPOINT_WRITE_TIMEOUT_MS = 2500;

export type SchoolLevelRestoreStatus =
  | 'restored'
  | 'noop'
  | 'timeout'
  | 'unavailable'
  | 'error'
  | 'cancelled';

export interface SchoolLevelRestoreResult {
  readonly status: SchoolLevelRestoreStatus;
  readonly levelId?: SchoolLevelId;
  readonly durationMs: number;
  readonly error?: unknown;
}

export interface CheckpointTransactionOptions {
  readonly timeoutMs?: number;
  readonly idbFactory?: IDBFactory | null;
}

export interface RestoreNativeSchoolLevelOptions extends CheckpointTransactionOptions {
  readonly storage?: StorageAdapter | null;
  /**
   * Synchronous guard checked right before persisting recovered state.
   * Prevents a late IndexedDB resolution from overwriting user level changes after mount.
   */
  readonly shouldApply?: () => boolean;
}

const CHECKPOINT_DB_NAME = 'alif-native-school-preference';
const CHECKPOINT_DB_VERSION = 1;
const CHECKPOINT_STORE_NAME = 'preference';
const CHECKPOINT_ACTIVE_KEY = 'active';

export class CheckpointTimeoutError extends Error {
  readonly timeoutMs: number;
  constructor(timeoutMs: number) {
    super(`School preference IndexedDB operation timed out after ${timeoutMs}ms`);
    this.name = 'CheckpointTimeoutError';
    this.timeoutMs = timeoutMs;
  }
}

export class CheckpointUnavailableError extends Error {
  constructor(message = 'IndexedDB is unavailable in this environment') {
    super(message);
    this.name = 'CheckpointUnavailableError';
  }
}

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function resolveIndexedDbFactory(override?: IDBFactory | null): IDBFactory | null {
  if (override !== undefined) return override;
  try {
    if (typeof globalThis !== 'undefined' && 'indexedDB' in globalThis && globalThis.indexedDB) {
      return globalThis.indexedDB;
    }
  } catch {
    // Accessing indexedDB can throw SecurityError in restricted WebView contexts.
  }
  return null;
}

function safeCloseDatabase(database: IDBDatabase | null): void {
  if (!database) return;
  try {
    database.close();
  } catch {
    // Ignore close errors on already-closed or failing WebView connections.
  }
}

function safeAbortTransaction(transaction: IDBTransaction | null): void {
  if (!transaction) return;
  try {
    transaction.abort();
  } catch {
    // Ignore InvalidStateError when the transaction has already finished.
  }
}

function openPreferenceTransaction(
  database: IDBDatabase,
  mode: IDBTransactionMode,
): IDBTransaction {
  // Never request strict durability on readonly reads: it provides no persistence benefit
  // and can stall or fail on older Android WebViews.
  if (mode === 'readonly') {
    return database.transaction(CHECKPOINT_STORE_NAME, 'readonly');
  }
  try {
    return database.transaction(CHECKPOINT_STORE_NAME, mode, { durability: 'strict' });
  } catch (error) {
    if (error instanceof TypeError) {
      return database.transaction(CHECKPOINT_STORE_NAME, mode);
    }
    throw error;
  }
}

export function usesNativeSchoolLevelCheckpoint() {
  if (typeof window === 'undefined') return false;
  const native = window as Window & {
    Capacitor?: { isNativePlatform?: () => boolean };
    AlifNative?: object;
  };
  return Boolean(native.Capacitor?.isNativePlatform?.() || native.AlifNative);
}

// Android may acknowledge a localStorage write before its background disk commit.
// Commit only the school preference here before reporting a level change.
export async function checkpointTransaction<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
  options: CheckpointTransactionOptions = {},
): Promise<T> {
  const idb = resolveIndexedDbFactory(options.idbFactory);
  if (!idb || typeof idb.open !== 'function') {
    throw new CheckpointUnavailableError();
  }

  const timeoutMs =
    typeof options.timeoutMs === 'number' && Number.isFinite(options.timeoutMs) && options.timeoutMs > 0
      ? options.timeoutMs
      : mode === 'readonly'
        ? NATIVE_CHECKPOINT_RESTORE_TIMEOUT_MS
        : NATIVE_CHECKPOINT_WRITE_TIMEOUT_MS;

  return await new Promise<T>((resolve, reject) => {
    let settled = false;
    let activeDb: IDBDatabase | null = null;
    let activeTx: IDBTransaction | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      const dbToClose = activeDb;
      activeDb = null;
      activeTx = null;
      safeCloseDatabase(dbToClose);
    };

    const settleResolve = (value: T) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(value);
    };

    const settleReject = (error: unknown) => {
      if (settled) return;
      settled = true;
      const txToAbort = activeTx;
      activeTx = null;
      safeAbortTransaction(txToAbort);
      cleanup();
      reject(error instanceof Error ? error : new Error(String(error ?? 'IndexedDB error')));
    };

    timer = setTimeout(() => {
      settleReject(new CheckpointTimeoutError(timeoutMs));
    }, timeoutMs);

    let openRequest: IDBOpenDBRequest;
    try {
      openRequest = idb.open(CHECKPOINT_DB_NAME, CHECKPOINT_DB_VERSION);
    } catch (syncError) {
      settleReject(syncError);
      return;
    }

    openRequest.onupgradeneeded = () => {
      const upgradingDb = openRequest.result;
      if (settled) {
        safeAbortTransaction(openRequest.transaction);
        safeCloseDatabase(upgradingDb);
        return;
      }
      try {
        if (!upgradingDb.objectStoreNames.contains(CHECKPOINT_STORE_NAME)) {
          upgradingDb.createObjectStore(CHECKPOINT_STORE_NAME);
        }
      } catch (upgradeError) {
        safeAbortTransaction(openRequest.transaction);
        safeCloseDatabase(upgradingDb);
        settleReject(upgradeError);
      }
    };

    openRequest.onerror = () => {
      settleReject(openRequest.error ?? new Error('Failed to open school preference IndexedDB'));
    };

    openRequest.onblocked = () => {
      settleReject(new Error('School preference upgrade is blocked'));
    };

    openRequest.onsuccess = () => {
      const database = openRequest.result;
      // If the timeout or an error already settled this call, immediately close the late handle.
      if (settled) {
        safeCloseDatabase(database);
        return;
      }
      activeDb = database;
      database.onversionchange = () => {
        safeCloseDatabase(database);
      };

      try {
        const transaction = openPreferenceTransaction(database, mode);
        activeTx = transaction;
        const store = transaction.objectStore(CHECKPOINT_STORE_NAME);
        const request = action(store);

        let requestResult: T | undefined;
        let hasRequestResult = false;

        request.onsuccess = () => {
          requestResult = request.result;
          hasRequestResult = true;
        };
        request.onerror = () => {
          settleReject(request.error ?? transaction.error ?? new Error('IndexedDB request failed'));
        };
        transaction.oncomplete = () => {
          if (settled) return;
          settleResolve((hasRequestResult ? requestResult : request.result) as T);
        };
        transaction.onerror = () => {
          settleReject(transaction.error ?? request.error ?? new Error('IndexedDB transaction failed'));
        };
        transaction.onabort = () => {
          settleReject(transaction.error ?? request.error ?? new Error('IndexedDB transaction aborted'));
        };
      } catch (txError) {
        settleReject(txError);
      }
    };
  });
}

export async function checkpointSchoolLevel(
  levelId: SchoolLevelId,
  resetId?: string,
  options: CheckpointTransactionOptions = {},
) {
  await checkpointTransaction(
    'readwrite',
    (store) => store.put({ levelId, resetId }, CHECKPOINT_ACTIVE_KEY),
    options,
  );
}

export function recoverSchoolLevel(
  checkpoint: LevelCheckpoint | undefined,
  manager: CurriculumManager,
  storage: StorageAdapter | null = getBrowserStorageAdapter(),
): boolean {
  if (!checkpoint) return false;
  const current = loadOrMigrateProgress(storage, manager, false);
  if (current.preserveStorageOnMount || current.stored.resetId !== checkpoint.resetId) return false;
  const selection = applySetSchoolLevel(current.stored, checkpoint.levelId, manager);
  if (selection.accepted && selection.next !== current.stored) {
    const saved = saveStoredProgressV2(selection.next, storage);
    return saved.ok;
  }
  return false;
}

export async function restoreNativeSchoolLevel(
  manager: CurriculumManager,
  options: RestoreNativeSchoolLevelOptions = {},
): Promise<SchoolLevelRestoreResult> {
  const startedAt = nowMs();
  const shouldApply = options.shouldApply ?? (() => true);

  if (!shouldApply()) {
    return { status: 'cancelled', durationMs: Math.round(nowMs() - startedAt) };
  }

  try {
    const checkpoint = await checkpointTransaction<LevelCheckpoint | undefined>(
      'readonly',
      (store) => store.get(CHECKPOINT_ACTIVE_KEY),
      {
        timeoutMs: options.timeoutMs ?? NATIVE_CHECKPOINT_RESTORE_TIMEOUT_MS,
        idbFactory: options.idbFactory,
      },
    );

    const durationMs = Math.round(nowMs() - startedAt);
    // Double-check synchronous cancellation right before touching localStorage so a late
    // completion can never overwrite a level selected by the user after mount.
    if (!shouldApply()) {
      return { status: 'cancelled', durationMs };
    }

    const storage = options.storage === undefined ? getBrowserStorageAdapter() : options.storage;
    const applied = recoverSchoolLevel(checkpoint, manager, storage);
    return applied
      ? { status: 'restored', levelId: checkpoint?.levelId, durationMs }
      : { status: 'noop', durationMs };
  } catch (error) {
    const durationMs = Math.round(nowMs() - startedAt);
    if (error instanceof CheckpointTimeoutError) {
      return { status: 'timeout', durationMs, error };
    }
    if (error instanceof CheckpointUnavailableError) {
      return { status: 'unavailable', durationMs, error };
    }
    return { status: 'error', durationMs, error };
  }
}


import type { CurriculumManager } from '../curriculum/curriculumRegistry';
import type { SchoolLevelId } from '../curriculum/types';
import {
  applySetSchoolLevel, getBrowserStorageAdapter, loadOrMigrateProgress, saveStoredProgressV2,
  type StorageAdapter,
} from './progressStorage';

type LevelCheckpoint = { levelId: SchoolLevelId; resetId?: string };

export function usesNativeSchoolLevelCheckpoint() {
  if (typeof window === 'undefined') return false;
  const native = window as Window & { Capacitor?: { isNativePlatform?: () => boolean }; AlifNative?: object };
  return Boolean(native.Capacitor?.isNativePlatform?.() || native.AlifNative);
}

// Android may acknowledge a localStorage write before its background disk commit.
// Commit only the school preference here before reporting a level change.
async function checkpointTransaction<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('alif-native-school-preference', 1);
    request.onupgradeneeded = () => { request.result.createObjectStore('preference'); };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('School preference upgrade is blocked'));
    request.onsuccess = () => resolve(request.result);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction('preference', mode, { durability: 'strict' });
      const request = action(transaction.objectStore('preference'));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error ?? request.error);
    });
  } finally {
    database.close();
  }
}

export async function checkpointSchoolLevel(levelId: SchoolLevelId, resetId?: string) {
  await checkpointTransaction('readwrite', store => store.put({ levelId, resetId }, 'active'));
}

export function recoverSchoolLevel(
  checkpoint: LevelCheckpoint | undefined,
  manager: CurriculumManager,
  storage: StorageAdapter | null = getBrowserStorageAdapter(),
) {
  if (!checkpoint) return;
  const current = loadOrMigrateProgress(storage, manager, false);
  if (current.preserveStorageOnMount || current.stored.resetId !== checkpoint.resetId) return;
  const selection = applySetSchoolLevel(current.stored, checkpoint.levelId, manager);
  if (selection.accepted && selection.next !== current.stored) saveStoredProgressV2(selection.next, storage);
}

export async function restoreNativeSchoolLevel(manager: CurriculumManager) {
  const checkpoint = await checkpointTransaction<LevelCheckpoint | undefined>('readonly', store => store.get('active'));
  recoverSchoolLevel(checkpoint, manager);
}

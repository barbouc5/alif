import type { CurriculumManager } from '../curriculum/curriculumRegistry';
import {
  loadOrMigrateProgress, saveStoredProgressV2, type ProgressLoadStatus,
  type StorageAdapter, type StoredProgressV2,
} from './progressStorage';

export const PROGRESS_LOCK = 'alif/progression/v2';
type Update = (current: StoredProgressV2) => StoredProgressV2;
type Exclusive = (write: () => void) => Promise<void>;
type Mutation = { owner?: string; update: Update; reset?: boolean };

export function createProgressSession(
  storage: () => StorageAdapter | null,
  manager: CurriculumManager,
  exclusive: Exclusive,
) {
  const initial = loadOrMigrateProgress(storage(), manager, false);
  let snapshot = { stored: initial.stored, status: initial.status, unsaved: initial.preserveStorageOnMount };
  let pending: Mutation[] = [];
  let running: Promise<boolean> | null = null;
  let initialized = false;
  const listeners = new Set<() => void>();

  function publish(stored: StoredProgressV2, status: ProgressLoadStatus, unsaved: boolean) {
    snapshot = { stored, status, unsaved };
    listeners.forEach((listener) => listener());
  }

  async function persist() {
    let committed = false;
    try {
      await exclusive(() => {
        const target = storage();
        const latest = loadOrMigrateProgress(target, manager, false);
        const reset = pending.some((operation) => operation.reset);
        if (latest.preserveStorageOnMount && (!reset || latest.status === 'error-storage-read' || !target)) {
          publish(snapshot.stored, latest.status, true);
          return;
        }
        let stored = latest.stored;
        for (const operation of pending) {
          if (operation.reset || operation.owner === stored.resetId) stored = operation.update(stored);
        }
        if (stored !== latest.stored || (!initialized && latest.status === 'fresh-install')) {
          if (!saveStoredProgressV2(stored, target).ok) {
            publish(stored, latest.status, true);
            return;
          }
        } else if (latest.status === 'migrated-from-v1') {
          const migrated = loadOrMigrateProgress(target, manager);
          if (migrated.preserveStorageOnMount) {
            publish(stored, migrated.status, true);
            return;
          }
        }
        initialized = true;
        committed = true;
        pending = [];
        publish(stored, 'loaded-v2', false);
      });
    } catch {
      publish(snapshot.stored, snapshot.status, true);
    }
    return committed;
  }

  function flush(): Promise<boolean> {
    if (running) return running;
    running = (async () => {
      try {
        let committed: boolean;
        do {
          committed = await persist();
        } while (committed && pending.length > 0);
        return committed;
      } finally {
        running = null;
      }
    })();
    return running;
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    flush,
    update(operation: Mutation) {
      if (!operation.reset && operation.owner !== snapshot.stored.resetId) return;
      const stored = operation.update(snapshot.stored);
      if (stored === snapshot.stored) return;
      if (operation.reset) pending = [];
      pending.push(operation);
      publish(stored, snapshot.status, snapshot.unsaved);
      void flush();
    },
  };
}

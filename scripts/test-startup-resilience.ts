/**
 * Automated verification suite for ALIF-PERF-IMPL-01A:
 * Bounded IndexedDB startup checkpoint restoration, degraded/concurrency edge cases,
 * single-mount bootstrap orchestration, startup instrumentation, and React ErrorBoundary recovery.
 *
 * Run with: npx tsx scripts/test-startup-resilience.ts
 */

import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { curriculumManager } from '../src/curriculum/curriculumRegistry';
import {
  PROGRESS_STORAGE_KEY_V2,
  type StorageAdapter,
  applyAwardStars,
  applyMarkLetterMastered,
  applySetSchoolLevel,
  createDefaultStoredProgressV2,
  loadOrMigrateProgress,
  saveStoredProgressV2,
} from '../src/context/progressStorage';
import {
  CheckpointTimeoutError,
  type LevelCheckpoint,
  checkpointSchoolLevel,
  restoreNativeSchoolLevel,
} from '../src/context/schoolLevelCheckpoint';
import {
  getBootDiagnosticsSnapshot,
  markFirstUsefulContent,
  resetBootDiagnosticsForTest,
  runGuardedStartup,
} from '../src/utils/startupBoot';
import {
  AppErrorBoundary,
  resolveFallbackUiLocale,
} from '../src/components/ui/AppErrorBoundary';

interface TestResult {
  name: string;
  passed: boolean;
  error?: string;
}

const results: TestResult[] = [];

async function test(name: string, fn: () => void | Promise<void>): Promise<void> {
  resetBootDiagnosticsForTest();
  try {
    await fn();
    results.push({ name, passed: true });
    console.log(`  ✓ ${name}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    results.push({ name, passed: false, error: msg });
    console.error(`  ✗ ${name}\n    → ${msg}`);
  }
}

function createMemoryStorage(initial: Record<string, string> = {}): StorageAdapter & {
  dump(): Record<string, string>;
  writeCount: number;
} {
  const map = new Map<string, string>(Object.entries(initial));
  const adapter = {
    writeCount: 0,
    getItem(key: string): string | null {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string): void {
      adapter.writeCount += 1;
      map.set(key, value);
    },
    removeItem(key: string): void {
      map.delete(key);
    },
    dump(): Record<string, string> {
      return Object.fromEntries(map.entries());
    },
  };
  return adapter;
}

interface FakeIdbControl {
  readonly idbFactory: IDBFactory;
  readonly stats: {
    openCalls: number;
    closeCount: number;
    abortCount: number;
    transactionCalls: Array<{ name: string; mode: IDBTransactionMode; options?: unknown }>;
    storedValue: LevelCheckpoint | undefined;
  };
  triggerOpenSuccess?: () => void;
  triggerTxComplete?: () => void;
}

function createFakeIdb(config: {
  initialValue?: LevelCheckpoint;
  openBehavior?:
    | 'success'
    | 'error'
    | 'blocked'
    | 'sync-throw'
    | 'hang'
    | 'manual-open';
  txBehavior?:
    | 'complete'
    | 'tx-error'
    | 'tx-abort'
    | 'req-error'
    | 'sync-throw'
    | 'hang'
    | 'manual-complete';
  rejectTransactionOptions?: boolean;
}): FakeIdbControl {
  const stats = {
    openCalls: 0,
    closeCount: 0,
    abortCount: 0,
    transactionCalls: [] as Array<{ name: string; mode: IDBTransactionMode; options?: unknown }>,
    storedValue: config.initialValue,
  };

  const control: FakeIdbControl = {
    stats,
    idbFactory: {
      open(): IDBOpenDBRequest {
        stats.openCalls += 1;
        if (config.openBehavior === 'sync-throw') {
          throw new Error('SecurityError: IDB open blocked synchronously');
        }

        const openReq: Record<string, unknown> = {
          result: null,
          error: null,
          transaction: null,
          onupgradeneeded: null,
          onsuccess: null,
          onerror: null,
          onblocked: null,
        };

        const db: Record<string, unknown> = {
          objectStoreNames: {
            contains: () => true,
          },
          close() {
            stats.closeCount += 1;
          },
          createObjectStore() {
            return {};
          },
          transaction(name: string, mode: IDBTransactionMode, options?: unknown) {
            stats.transactionCalls.push({ name, mode, options });
            if (config.rejectTransactionOptions && options !== undefined) {
              throw new TypeError('Unsupported transaction options');
            }
            if (config.txBehavior === 'sync-throw') {
              throw new Error('InvalidStateError: transaction failed synchronously');
            }

            const tx: Record<string, unknown> = {
              error: null,
              oncomplete: null,
              onerror: null,
              onabort: null,
              abort() {
                stats.abortCount += 1;
              },
              objectStore() {
                return {
                  get() {
                    const req: Record<string, unknown> = {
                      result: undefined,
                      error: null,
                      onsuccess: null,
                      onerror: null,
                    };
                    const finishTx = () => {
                      const txMode = config.txBehavior ?? 'complete';
                      if (txMode === 'hang') return;
                      if (txMode === 'req-error') {
                        req.error = new Error('Simulated IDBRequest error');
                        (req.onerror as (() => void) | null)?.();
                        return;
                      }
                      if (txMode === 'tx-error') {
                        tx.error = new Error('Simulated IDBTransaction error');
                        (tx.onerror as (() => void) | null)?.();
                        return;
                      }
                      if (txMode === 'tx-abort') {
                        tx.error = new Error('Simulated IDBTransaction abort');
                        (tx.onabort as (() => void) | null)?.();
                        return;
                      }
                      req.result = stats.storedValue;
                      (req.onsuccess as (() => void) | null)?.();
                      (tx.oncomplete as (() => void) | null)?.();
                    };

                    if (config.txBehavior === 'manual-complete') {
                      control.triggerTxComplete = () => {
                        req.result = stats.storedValue;
                        (req.onsuccess as (() => void) | null)?.();
                        (tx.oncomplete as (() => void) | null)?.();
                      };
                    } else {
                      queueMicrotask(finishTx);
                    }
                    return req;
                  },
                  put(val: LevelCheckpoint) {
                    const req: Record<string, unknown> = {
                      result: undefined,
                      error: null,
                      onsuccess: null,
                      onerror: null,
                    };
                    queueMicrotask(() => {
                      const txMode = config.txBehavior ?? 'complete';
                      if (txMode === 'hang') return;
                      if (txMode === 'tx-error') {
                        tx.error = new Error('Write failed');
                        (tx.onerror as (() => void) | null)?.();
                        return;
                      }
                      stats.storedValue = val;
                      (req.onsuccess as (() => void) | null)?.();
                      (tx.oncomplete as (() => void) | null)?.();
                    });
                    return req;
                  },
                };
              },
            };
            return tx;
          },
        };

        const fireOpen = () => {
          const mode = config.openBehavior ?? 'success';
          if (mode === 'hang') return;
          if (mode === 'error') {
            openReq.error = new Error('Simulated IDB open error');
            (openReq.onerror as (() => void) | null)?.();
            return;
          }
          if (mode === 'blocked') {
            (openReq.onblocked as (() => void) | null)?.();
            return;
          }
          openReq.result = db;
          (openReq.onsuccess as (() => void) | null)?.();
        };

        if (config.openBehavior === 'manual-open') {
          control.triggerOpenSuccess = () => {
            openReq.result = db;
            (openReq.onsuccess as (() => void) | null)?.();
          };
        } else {
          queueMicrotask(fireOpen);
        }

        return openReq as unknown as IDBOpenDBRequest;
      },
    } as unknown as IDBFactory,
  };

  return control;
}

async function run(): Promise<void> {
  console.log('\n=== ALIF-PERF-IMPL-01A — Suite de qualification du démarrage sécurisé ===\n');

  // -------------------------------------------------------------------------
  // 1. Restauration normale
  // -------------------------------------------------------------------------
  await test('1.1 Normal restore recovers valid checkpoint, preserves all user data, omits strict durability on readonly, closes DB, mounts once', async () => {
    let base = createDefaultStoredProgressV2('1P');
    base = applyAwardStars(base, 24);
    base = applyMarkLetterMastered(base, 'ba', '1P').next;
    const stored = { ...base, resetId: 'gen-1', soundEnabled: false, uiLocaleId: 'en' };
    const storage = createMemoryStorage({
      [PROGRESS_STORAGE_KEY_V2]: JSON.stringify(stored),
    });

    const fakeIdb = createFakeIdb({
      initialValue: { levelId: '6P', resetId: 'gen-1' },
    });

    let mountCalls = 0;
    const boot = await runGuardedStartup({
      usesCheckpoint: () => true,
      restoreCheckpoint: ({ shouldApply }) =>
        restoreNativeSchoolLevel(curriculumManager, {
          idbFactory: fakeIdb.idbFactory,
          storage,
          timeoutMs: 200,
          shouldApply,
        }),
      mount: () => {
        mountCalls += 1;
      },
    });

    assert.equal(boot.checkpointStatus, 'restored');
    assert.equal(boot.mountCount, 1);
    assert.equal(mountCalls, 1);
    assert.equal(fakeIdb.stats.closeCount, 1, 'Database handle must be closed after restore');
    assert.equal(fakeIdb.stats.transactionCalls.length, 1);
    assert.equal(fakeIdb.stats.transactionCalls[0].mode, 'readonly');
    assert.equal(
      fakeIdb.stats.transactionCalls[0].options,
      undefined,
      'Readonly restore must NOT pass { durability: "strict" }',
    );

    const reloaded = loadOrMigrateProgress(storage, curriculumManager, false);
    assert.equal(reloaded.activeSchoolLevelId, '6P');
    assert.equal(reloaded.stored.stars, stored.stars, 'Stars preserved');
    assert.equal(reloaded.stored.soundEnabled, false, 'Audio preference preserved');
    assert.equal(reloaded.stored.uiLocaleId, 'en', 'Locale preference preserved');
    assert.deepEqual(reloaded.stored.byLevel['1P']?.masteredLetterIds, ['alif', 'ba']);

    const snap = getBootDiagnosticsSnapshot();
    assert.equal(snap.mounted, true);
    assert.equal(snap.checkpointStatus, 'restored');
    assert.ok(snap.marks['alif:boot:start'] !== undefined);
    assert.ok(snap.marks['alif:boot:checkpoint:start'] !== undefined);
    assert.ok(snap.marks['alif:boot:checkpoint:end'] !== undefined);
    assert.ok(snap.marks['alif:boot:react-mount'] !== undefined);
  });

  await test('1.2 Write checkpoint preserves strict durability and falls back cleanly if WebView rejects options arg', async () => {
    const strictIdb = createFakeIdb({});
    await checkpointSchoolLevel('4P', 'gen-2', { idbFactory: strictIdb.idbFactory, timeoutMs: 200 });
    assert.equal(strictIdb.stats.closeCount, 1);
    assert.deepEqual(strictIdb.stats.storedValue, { levelId: '4P', resetId: 'gen-2' });
    assert.deepEqual(strictIdb.stats.transactionCalls[0].options, { durability: 'strict' });

    const legacyIdb = createFakeIdb({ rejectTransactionOptions: true });
    await checkpointSchoolLevel('5P', 'gen-3', { idbFactory: legacyIdb.idbFactory, timeoutMs: 200 });
    assert.equal(legacyIdb.stats.closeCount, 1);
    assert.deepEqual(legacyIdb.stats.storedValue, { levelId: '5P', resetId: 'gen-3' });
    assert.equal(legacyIdb.stats.transactionCalls.length, 2);
    assert.equal(legacyIdb.stats.transactionCalls[1].options, undefined);
  });

  // -------------------------------------------------------------------------
  // 2. Restauration dégradée
  // -------------------------------------------------------------------------
  await test('2.1 IndexedDB unavailable falls back cleanly without blocking mount or altering storage', async () => {
    const initialJson = JSON.stringify(createDefaultStoredProgressV2('2P'));
    const storage = createMemoryStorage({ [PROGRESS_STORAGE_KEY_V2]: initialJson });
    let mountCalls = 0;

    const boot = await runGuardedStartup({
      usesCheckpoint: () => true,
      restoreCheckpoint: ({ shouldApply }) =>
        restoreNativeSchoolLevel(curriculumManager, {
          idbFactory: null,
          storage,
          timeoutMs: 100,
          shouldApply,
        }),
      mount: () => {
        mountCalls += 1;
      },
    });

    assert.equal(boot.checkpointStatus, 'unavailable');
    assert.equal(mountCalls, 1);
    assert.equal(storage.getItem(PROGRESS_STORAGE_KEY_V2), initialJson);
    assert.equal(storage.writeCount, 0);
    assert.ok(getBootDiagnosticsSnapshot().marks['alif:boot:checkpoint:error'] !== undefined);
  });

  for (const scenario of [
    { label: '2.2 open blocked (onblocked)', openBehavior: 'blocked' as const, txBehavior: 'complete' as const },
    { label: '2.3 open error (onerror)', openBehavior: 'error' as const, txBehavior: 'complete' as const },
    { label: '2.4 open synchronous exception', openBehavior: 'sync-throw' as const, txBehavior: 'complete' as const },
    { label: '2.5 transaction synchronous exception', openBehavior: 'success' as const, txBehavior: 'sync-throw' as const },
    { label: '2.6 transaction error (transaction.onerror)', openBehavior: 'success' as const, txBehavior: 'tx-error' as const },
    { label: '2.7 transaction aborted (transaction.onabort)', openBehavior: 'success' as const, txBehavior: 'tx-abort' as const },
    { label: '2.8 request error (request.onerror)', openBehavior: 'success' as const, txBehavior: 'req-error' as const },
  ]) {
    await test(`${scenario.label} degrades cleanly, mounts once, closes DB if opened, preserves storage`, async () => {
      const initialJson = JSON.stringify(createDefaultStoredProgressV2('3P'));
      const storage = createMemoryStorage({ [PROGRESS_STORAGE_KEY_V2]: initialJson });
      const fakeIdb = createFakeIdb({
        initialValue: { levelId: '7P' },
        openBehavior: scenario.openBehavior,
        txBehavior: scenario.txBehavior,
      });

      let mountCalls = 0;
      const boot = await runGuardedStartup({
        usesCheckpoint: () => true,
        restoreCheckpoint: ({ shouldApply }) =>
          restoreNativeSchoolLevel(curriculumManager, {
            idbFactory: fakeIdb.idbFactory,
            storage,
            timeoutMs: 150,
            shouldApply,
          }),
        mount: () => {
          mountCalls += 1;
        },
      });

      assert.equal(boot.checkpointStatus, 'error');
      assert.equal(mountCalls, 1);
      assert.equal(storage.getItem(PROGRESS_STORAGE_KEY_V2), initialJson);
      assert.equal(storage.writeCount, 0);
      if (scenario.openBehavior === 'success') {
        assert.equal(fakeIdb.stats.closeCount, 1, 'Opened DB handle must be closed on transaction failure');
      }
    });
  }

  await test('2.9 Hung indexedDB.open() hits bounded timeout and mounts React once without hanging', async () => {
    const initialJson = JSON.stringify(createDefaultStoredProgressV2('1P'));
    const storage = createMemoryStorage({ [PROGRESS_STORAGE_KEY_V2]: initialJson });
    const fakeIdb = createFakeIdb({ openBehavior: 'hang' });

    let mountCalls = 0;
    const t0 = performance.now();
    const boot = await runGuardedStartup({
      usesCheckpoint: () => true,
      restoreCheckpoint: ({ shouldApply }) =>
        restoreNativeSchoolLevel(curriculumManager, {
          idbFactory: fakeIdb.idbFactory,
          storage,
          timeoutMs: 40,
          shouldApply,
        }),
      mount: () => {
        mountCalls += 1;
      },
    });
    const elapsed = performance.now() - t0;

    assert.equal(boot.checkpointStatus, 'timeout');
    assert.equal(mountCalls, 1);
    assert.ok(elapsed < 500, `Timeout must resolve quickly (got ${elapsed.toFixed(1)}ms)`);
    assert.equal(storage.getItem(PROGRESS_STORAGE_KEY_V2), initialJson);
    assert.ok(getBootDiagnosticsSnapshot().marks['alif:boot:checkpoint:timeout'] !== undefined);
  });

  await test('2.10 Hung transaction hits timeout, aborts active transaction, closes DB, mounts once', async () => {
    const fakeIdb = createFakeIdb({ openBehavior: 'success', txBehavior: 'hang' });
    let mountCalls = 0;

    const boot = await runGuardedStartup({
      usesCheckpoint: () => true,
      restoreCheckpoint: ({ shouldApply }) =>
        restoreNativeSchoolLevel(curriculumManager, {
          idbFactory: fakeIdb.idbFactory,
          storage: createMemoryStorage(),
          timeoutMs: 40,
          shouldApply,
        }),
      mount: () => {
        mountCalls += 1;
      },
    });

    assert.equal(boot.checkpointStatus, 'timeout');
    assert.equal(mountCalls, 1);
    assert.equal(fakeIdb.stats.abortCount, 1, 'Active hung transaction must be aborted on timeout');
    assert.equal(fakeIdb.stats.closeCount, 1, 'Opened DB must be closed on timeout');
  });

  await test('2.11 Checkpoint write also enforces bounded timeout so level switches never deadlock', async () => {
    const hungIdb = createFakeIdb({ openBehavior: 'hang' });
    await assert.rejects(
      () => checkpointSchoolLevel('2P', 'r1', { idbFactory: hungIdb.idbFactory, timeoutMs: 35 }),
      (err: unknown) => err instanceof CheckpointTimeoutError,
    );
  });

  // -------------------------------------------------------------------------
  // 3. Concurrence et résolution tardive
  // -------------------------------------------------------------------------
  await test('3.1 Late openRequest.onsuccess after timeout closes DB immediately and NEVER overwrites post-mount level change', async () => {
    const initial = { ...createDefaultStoredProgressV2('1P'), resetId: 'r1' };
    const storage = createMemoryStorage({
      [PROGRESS_STORAGE_KEY_V2]: JSON.stringify(initial),
    });
    const fakeIdb = createFakeIdb({
      initialValue: { levelId: '6P', resetId: 'r1' },
      openBehavior: 'manual-open',
    });

    let mountCalls = 0;
    const boot = await runGuardedStartup({
      usesCheckpoint: () => true,
      restoreCheckpoint: ({ shouldApply }) =>
        restoreNativeSchoolLevel(curriculumManager, {
          idbFactory: fakeIdb.idbFactory,
          storage,
          timeoutMs: 35,
          shouldApply,
        }),
      mount: () => {
        mountCalls += 1;
      },
    });

    assert.equal(boot.checkpointStatus, 'timeout');
    assert.equal(mountCalls, 1);

    // User switches to 2P after app has mounted
    const switched = applySetSchoolLevel(initial, '2P', curriculumManager);
    assert.equal(switched.accepted, true);
    saveStoredProgressV2(switched.next, storage);

    // Now the hung IndexedDB open finally resolves late with old checkpoint 6P
    fakeIdb.triggerOpenSuccess?.();
    await new Promise((r) => setTimeout(r, 20));

    assert.equal(fakeIdb.stats.closeCount, 1, 'Late-opened DB handle must be closed immediately');
    assert.equal(fakeIdb.stats.transactionCalls.length, 0, 'No transaction may start after timeout');
    const afterLate = loadOrMigrateProgress(storage, curriculumManager, false);
    assert.equal(afterLate.activeSchoolLevelId, '2P', 'User selection 2P must NOT be overwritten by late 6P');
    assert.equal(mountCalls, 1, 'React must NOT be mounted a second time');
  });

  await test('3.2 Late transaction completion after timeout NEVER overwrites post-mount user level change', async () => {
    const initial = { ...createDefaultStoredProgressV2('1P'), resetId: 'r2' };
    const storage = createMemoryStorage({
      [PROGRESS_STORAGE_KEY_V2]: JSON.stringify(initial),
    });
    const fakeIdb = createFakeIdb({
      initialValue: { levelId: '8P', resetId: 'r2' },
      openBehavior: 'success',
      txBehavior: 'manual-complete',
    });

    let mountCalls = 0;
    const boot = await runGuardedStartup({
      usesCheckpoint: () => true,
      restoreCheckpoint: ({ shouldApply }) =>
        restoreNativeSchoolLevel(curriculumManager, {
          idbFactory: fakeIdb.idbFactory,
          storage,
          timeoutMs: 35,
          shouldApply,
        }),
      mount: () => {
        mountCalls += 1;
      },
    });

    assert.equal(boot.checkpointStatus, 'timeout');
    assert.equal(mountCalls, 1);

    // User selects 3P after mount
    const switched = applySetSchoolLevel(initial, '3P', curriculumManager);
    saveStoredProgressV2(switched.next, storage);

    // Late transaction completion fires
    fakeIdb.triggerTxComplete?.();
    await new Promise((r) => setTimeout(r, 20));

    const afterLate = loadOrMigrateProgress(storage, curriculumManager, false);
    assert.equal(afterLate.activeSchoolLevelId, '3P', 'User selection 3P must remain intact');
    assert.equal(mountCalls, 1);
  });

  await test('3.3 Native boot-ready contract is optional and invoked at most once when present', async () => {
    // Without window.AlifNative -> no error
    markFirstUsefulContent(true);
    let snap = getBootDiagnosticsSnapshot();
    assert.equal(snap.firstContentMarked, true);
    assert.equal(snap.homeReadyMarked, true);
    assert.equal(snap.nativeNotified, false);

    // With window.AlifNative.notifyBootReady -> called once even if markFirstUsefulContent runs twice
    resetBootDiagnosticsForTest();
    const calls: Array<{ stage: string; elapsedMs: number }> = [];
    const prevWin = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = {
      AlifNative: {
        notifyBootReady: (payload: { stage: string; elapsedMs: number }) => {
          calls.push(payload);
        },
      },
    };
    try {
      markFirstUsefulContent(true);
      markFirstUsefulContent(true);
      snap = getBootDiagnosticsSnapshot();
      assert.equal(snap.nativeNotified, true);
      assert.equal(calls.length, 1);
      assert.equal(calls[0].stage, 'first-content');
    } finally {
      if (prevWin === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        (globalThis as { window?: unknown }).window = prevWin;
      }
    }
  });

  // -------------------------------------------------------------------------
  // 4. Récupération React (AppErrorBoundary)
  // -------------------------------------------------------------------------
  await test('4.1 AppErrorBoundary catches error state, renders FR & EN fallback with reload button, preserves user data', () => {
    // Normal rendering passes children through untouched
    const normalHtml = renderToStaticMarkup(
      React.createElement(AppErrorBoundary, {
        locale: 'fr',
        children: React.createElement('div', null, 'Alif OK'),
      }),
    );
    assert.ok(normalHtml.includes('Alif OK'));
    assert.ok(!normalHtml.includes('data-alif-error-boundary'));

    // Derived state transitions cleanly on render exception
    assert.deepEqual(AppErrorBoundary.getDerivedStateFromError(), { hasError: true });

    // Simulate caught error in FR and verify fallback markup + reload action without clearing storage
    let reloadClicks = 0;
    const savedProgress = JSON.stringify(createDefaultStoredProgressV2('4P'));
    const prevWin = (globalThis as { window?: unknown }).window;
    const memStorage = createMemoryStorage({ [PROGRESS_STORAGE_KEY_V2]: savedProgress });
    (globalThis as { window?: unknown }).window = { localStorage: memStorage };
    try {
      const boundaryFr = new AppErrorBoundary({
        children: React.createElement('div'),
        locale: 'fr',
        onReload: () => {
          reloadClicks += 1;
        },
      });
      boundaryFr.state = AppErrorBoundary.getDerivedStateFromError();
      const frTree = boundaryFr.render() as React.ReactElement;
      const frHtml = renderToStaticMarkup(frTree);
      assert.ok(frHtml.includes('role="alert"'));
      assert.ok(frHtml.includes('Alif a rencontré un problème inattendu'));
      assert.ok(frHtml.includes('Recharger Alif'));

      // Trigger reload handler directly
      (boundaryFr as unknown as { handleReload: () => void }).handleReload();
      assert.equal(reloadClicks, 1, 'Reload button must invoke onReload');
      assert.equal(
        memStorage.getItem(PROGRESS_STORAGE_KEY_V2),
        savedProgress,
        'Reloading must NEVER delete or alter persisted progress',
      );

      // Verify English locale resolution from stored v2 preference
      memStorage.setItem(
        PROGRESS_STORAGE_KEY_V2,
        JSON.stringify({ ...createDefaultStoredProgressV2('4P'), uiLocaleId: 'en' }),
      );
      assert.equal(resolveFallbackUiLocale(), 'en');

      const boundaryEn = new AppErrorBoundary({
        children: React.createElement('div'),
      });
      boundaryEn.state = AppErrorBoundary.getDerivedStateFromError();
      const enHtml = renderToStaticMarkup(boundaryEn.render() as React.ReactElement);
      assert.ok(enHtml.includes('Alif ran into an unexpected problem'));
      assert.ok(enHtml.includes('Reload Alif'));
    } finally {
      if (prevWin === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        (globalThis as { window?: unknown }).window = prevWin;
      }
    }
  });

  const passed = results.filter((r) => r.passed).length;
  const failed = results.length - passed;
  console.log(`\nRésumé ALIF-PERF-IMPL-01A : ${passed}/${results.length} tests réussis`);
  if (failed > 0) {
    console.error(`${failed} test(s) en échec.`);
    process.exit(1);
  }
}

void run();

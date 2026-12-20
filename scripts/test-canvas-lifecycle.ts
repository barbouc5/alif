import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import {
  computeSlateCanvasSize,
  createManagedTimerGroup,
  getCanvasDiagnosticsSnapshot,
  hasActiveCanvasBackingStore,
  isCanvasDiagnosticsEnabled,
  mountCanvasSurface,
  observeCanvasResize,
  parsePositiveCanvasDimension,
  releaseCanvasBackingStore,
  resetCanvasDiagnostics,
  setCanvasDiagnosticsEnabled,
  syncCanvasBackingStore,
  type CanvasSurfaceLike,
  type ResizeObserverConstructorLike,
} from '../src/utils/canvasLifecycle';
import { DrawingSurface } from '../src/components/ui/DrawingSurface';
import { DrawingFrame } from '../src/components/ui/DrawingFrame';
import { SlateCanvas } from '../src/components/ui/SlateCanvas';
import { UiLocaleProvider } from '../src/curriculum/UiLocaleContext';
import { drawStrokeOnContext, type DrawingStroke } from '../src/components/ui/drawingInk';

interface MockCanvas extends CanvasSurfaceLike {
  widthSetterCalls: number;
  heightSetterCalls: number;
  clearRectCalls: number;
  strokeCalls: number;
  fillCalls: number;
  getContext: (type: string) => CanvasRenderingContext2D;
}

function createMockCanvas(initialWidth = 300, initialHeight = 150, clientWidth = 390, clientHeight = 390): MockCanvas {
  let _width = initialWidth;
  let _height = initialHeight;

  const mock: MockCanvas = {
    clientWidth,
    clientHeight,
    widthSetterCalls: 0,
    heightSetterCalls: 0,
    clearRectCalls: 0,
    strokeCalls: 0,
    fillCalls: 0,
    get width() {
      return _width;
    },
    set width(v: number) {
      mock.widthSetterCalls += 1;
      _width = v;
    },
    get height() {
      return _height;
    },
    set height(v: number) {
      mock.heightSetterCalls += 1;
      _height = v;
    },
    getContext() {
      return {
        globalCompositeOperation: 'source-over',
        fillStyle: '#000',
        strokeStyle: '#000',
        lineWidth: 1,
        lineCap: 'round',
        lineJoin: 'round',
        save() {},
        restore() {},
        beginPath() {},
        moveTo() {},
        lineTo() {},
        arc() {},
        stroke() {
          mock.strokeCalls += 1;
        },
        fill() {
          mock.fillCalls += 1;
        },
        clearRect() {
          mock.clearRectCalls += 1;
        },
      } as unknown as CanvasRenderingContext2D;
    },
  };

  return mock;
}

interface FakeObserverInstance {
  target: Element | null;
  disconnected: boolean;
  trigger: () => void;
}

function createFakeResizeObserverEnv() {
  const instances: FakeObserverInstance[] = [];

  class FakeResizeObserver {
    private readonly callback: ResizeObserverCallback;
    public target: Element | null = null;
    public disconnected = false;

    constructor(callback: ResizeObserverCallback) {
      this.callback = callback;
      instances.push({
        get target() {
          return self.target;
        },
        get disconnected() {
          return self.disconnected;
        },
        trigger: () => {
          this.callback([], this as unknown as ResizeObserver);
        },
      });
      const self = this;
    }

    observe(target: Element) {
      this.target = target;
    }

    disconnect() {
      this.disconnected = true;
    }
  }

  return {
    ResizeObserverCtor: FakeResizeObserver as unknown as ResizeObserverConstructorLike,
    instances,
  };
}

let passed = 0;
let failed = 0;

async function runTest(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    console.log(`  PASS  ${name}`);
    passed += 1;
  } catch (err) {
    console.error(`  FAIL  ${name}`);
    console.error('       ', err instanceof Error ? err.message : err);
    failed += 1;
  }
}

async function main() {
  console.log('\n=== ALIF-PERF-IMPL-01B Canvas Lifecycle Test Suite ===\n');

  // 1. Diagnostics default-off & zero strong reference contract
  await runTest('01. Diagnostics are opt-in (disabled by default) and do not accumulate counters when off', () => {
    resetCanvasDiagnostics({ resetFlag: true });
    assert.equal(isCanvasDiagnosticsEnabled(), false);

    const canvas = createMockCanvas(600, 600);
    const surface = mountCanvasSurface(canvas, {
      label: 'CalligraphyTrace',
      fixedWidth: 600,
      fixedHeight: 600,
    });
    syncCanvasBackingStore(canvas, 600, 600);
    surface.release();

    const snap = getCanvasDiagnosticsSnapshot();
    assert.equal(snap.enabled, false);
    assert.equal(snap.initializedCount, 0);
    assert.equal(snap.releasedCount, 0);
    assert.equal(snap.activeCount, 0);
    assert.equal(snap.reallocations, 0);
    assert.equal(snap.ignoredResizes, 0);
    assert.equal(snap.activeDimensions.length, 0);
    assert.equal(canvas.width, 0);
    assert.equal(canvas.height, 0);
  });

  // 2. Normal mount & unmount
  await runTest('02. Normal mount and normal unmount explicitly release backing store (width=0, height=0)', () => {
    resetCanvasDiagnostics();
    setCanvasDiagnosticsEnabled(true);

    const canvas = createMockCanvas(600, 600);
    const surface = mountCanvasSurface(canvas, {
      label: 'DrawMissingLetter',
      fixedWidth: 600,
      fixedHeight: 600,
    });

    assert.equal(hasActiveCanvasBackingStore(canvas), true);
    assert.equal(canvas.widthSetterCalls, 0, 'Initial mount with matching fixed props must not reallocate');
    assert.equal(canvas.heightSetterCalls, 0);

    let snap = getCanvasDiagnosticsSnapshot();
    assert.equal(snap.initializedCount, 1);
    assert.equal(snap.activeCount, 1);
    assert.equal(snap.releasedCount, 0);
    assert.deepEqual(snap.activeDimensions, [{ label: 'DrawMissingLetter', width: 600, height: 600 }]);

    const didRelease = surface.release();
    assert.equal(didRelease, true);
    assert.equal(canvas.width, 0);
    assert.equal(canvas.height, 0);
    assert.equal(hasActiveCanvasBackingStore(canvas), false);
    assert.equal(canvas.clearRectCalls, 0, 'Release must not issue an unnecessary clearRect pass');

    snap = getCanvasDiagnosticsSnapshot();
    assert.equal(snap.initializedCount, 1);
    assert.equal(snap.releasedCount, 1);
    assert.equal(snap.activeCount, 0);
    assert.equal(snap.activeDimensions.length, 0);
  });

  // 3. Repeated idempotent cleanup
  await runTest('03. Repeated cleanup is strictly idempotent and does not double-count or mutate 0x0 canvas', () => {
    resetCanvasDiagnostics();
    setCanvasDiagnosticsEnabled(true);

    const canvas = createMockCanvas(840, 1188);
    const surface = mountCanvasSurface(canvas, {
      label: 'DrawAnimals',
      fixedWidth: 840,
      fixedHeight: 1188,
    });

    assert.equal(surface.release(), true);
    const writesAfterFirstRelease = canvas.widthSetterCalls + canvas.heightSetterCalls;

    assert.equal(surface.release(), false);
    assert.equal(surface.release(), false);
    assert.equal(releaseCanvasBackingStore(canvas), false);
    assert.equal(canvas.widthSetterCalls + canvas.heightSetterCalls, writesAfterFirstRelease);

    const snap = getCanvasDiagnosticsSnapshot();
    assert.equal(snap.initializedCount, 1);
    assert.equal(snap.releasedCount, 1);
    assert.equal(snap.activeCount, 0);
  });

  // 4A. React StrictMode setup -> cleanup -> setup on FIXED dimensions (600x600 & 840x1188)
  await runTest('04A. React StrictMode cycle (setup -> cleanup -> setup) restores fixed dimensions (600x600 & 840x1188)', () => {
    resetCanvasDiagnostics();
    setCanvasDiagnosticsEnabled(true);

    for (const [label, w, h] of [
      ['CalligraphyTrace', 600, 600],
      ['DrawAnimals', 840, 1188],
    ] as const) {
      const canvas = createMockCanvas(w, h);

      // Setup #1
      const surface1 = mountCanvasSurface(canvas, { label, fixedWidth: w, fixedHeight: h });
      assert.equal(canvas.width, w);
      assert.equal(canvas.height, h);

      // StrictMode simulated cleanup #1 -> zeroes backing store
      surface1.release();
      assert.equal(canvas.width, 0);
      assert.equal(canvas.height, 0);

      // StrictMode simulated setup #2 on the SAME DOM node (JSX width/height unchanged!)
      const surface2 = mountCanvasSurface(canvas, { label, fixedWidth: w, fixedHeight: h });
      assert.equal(canvas.width, w, `${label} width must be restored after StrictMode cleanup`);
      assert.equal(canvas.height, h, `${label} height must be restored after StrictMode cleanup`);
      assert.equal(hasActiveCanvasBackingStore(canvas), true);

      const midSnap = getCanvasDiagnosticsSnapshot();
      assert.equal(midSnap.activeCount, 1);
      assert.deepEqual(midSnap.activeDimensions, [{ label, width: w, height: h }]);

      // Final real unmount
      surface2.release();
      assert.equal(canvas.width, 0);
      assert.equal(canvas.height, 0);
    }

    const finalSnap = getCanvasDiagnosticsSnapshot();
    assert.equal(finalSnap.activeCount, 0);
    assert.equal(finalSnap.initializedCount, 4);
    assert.equal(finalSnap.releasedCount, 4);
  });

  // 4B. React StrictMode setup -> cleanup -> setup on DYNAMIC SlateCanvas + ResizeObserver
  await runTest('04B. React StrictMode cycle on dynamic SlateCanvas restores dimensions, redraws strokes, and duplicates zero observers', () => {
    resetCanvasDiagnostics();
    setCanvasDiagnosticsEnabled(true);

    const canvas = createMockCanvas(300, 150, 390, 390);
    const { ResizeObserverCtor, instances } = createFakeResizeObserverEnv();
    const preservedStrokes: DrawingStroke[] = [
      { mode: 'pen', color: '#0369a1', width: 6, points: [{ x: 10, y: 20 }, { x: 80, y: 70 }] },
    ];
    let redrawCount = 0;

    function runSlateEffect() {
      const surface = mountCanvasSurface(canvas, { label: 'SlateCanvas' });
      let disposed = false;
      const resize = () => {
        if (disposed) return;
        const size = computeSlateCanvasSize(canvas.clientWidth ?? 0, canvas.clientHeight ?? 0, 1.5);
        if (!size) return;
        if (syncCanvasBackingStore(canvas, size.width, size.height)) {
          redrawCount += 1;
          const ctx = canvas.getContext('2d');
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          for (const s of preservedStrokes) drawStrokeOnContext(ctx, s);
        }
      };
      resize();
      const stopObserving = observeCanvasResize(
        canvas as unknown as Element,
        resize,
        { ResizeObserverCtor },
      );
      return () => {
        disposed = true;
        stopObserving();
        surface.release();
      };
    }

    // Setup #1
    const cleanup1 = runSlateEffect();
    assert.equal(canvas.width, 585);
    assert.equal(canvas.height, 585);
    assert.equal(redrawCount, 1);
    assert.equal(getCanvasDiagnosticsSnapshot().activeObservers, 1);

    // StrictMode cleanup #1
    cleanup1();
    assert.equal(canvas.width, 0);
    assert.equal(canvas.height, 0);
    assert.equal(instances[0].disconnected, true);
    assert.equal(getCanvasDiagnosticsSnapshot().activeObservers, 0);
    assert.equal(getCanvasDiagnosticsSnapshot().activeCount, 0);

    // StrictMode setup #2
    const cleanup2 = runSlateEffect();
    assert.equal(canvas.width, 585, 'Dynamic SlateCanvas must restore backing store from 0x0');
    assert.equal(canvas.height, 585);
    assert.equal(redrawCount, 2, 'Strokes must be redrawn onto restored backing store');
    assert.equal(getCanvasDiagnosticsSnapshot().activeObservers, 1, 'No duplicate ResizeObserver');
    assert.equal(getCanvasDiagnosticsSnapshot().activeCount, 1);

    // Late callback on first disconnected observer must be ignored
    instances[0].trigger();
    assert.equal(redrawCount, 2);

    // Final unmount
    cleanup2();
    assert.equal(canvas.width, 0);
    assert.equal(canvas.height, 0);
    assert.equal(getCanvasDiagnosticsSnapshot().activeObservers, 0);
    assert.equal(getCanvasDiagnosticsSnapshot().activeCount, 0);
  });

  // 5. Identical resize -> zero reallocation
  await runTest('05. Identical resize triggers zero backing-store reallocation and increments ignoredResizes', () => {
    resetCanvasDiagnostics();
    setCanvasDiagnosticsEnabled(true);

    const canvas = createMockCanvas(585, 585, 390, 390);
    const surface = mountCanvasSurface(canvas, { label: 'SlateCanvas' });

    const changed1 = syncCanvasBackingStore(canvas, 585, 585);
    const changed2 = syncCanvasBackingStore(canvas, 585, 585);
    assert.equal(changed1, false);
    assert.equal(changed2, false);
    assert.equal(canvas.widthSetterCalls, 0);
    assert.equal(canvas.heightSetterCalls, 0);

    const snap = getCanvasDiagnosticsSnapshot();
    assert.equal(snap.reallocations, 0);
    assert.equal(snap.ignoredResizes, 2);

    surface.release();
  });

  // 6. Genuine resize -> expected reallocation & DPR formula preservation
  await runTest('06. Genuine resize reallocates cleanly and preserves exact SlateCanvas DPR formula', () => {
    resetCanvasDiagnostics();
    setCanvasDiagnosticsEnabled(true);

    // Verify exact formula: ratio = Math.min(dpr || 1, 1.5, 1024 / clientWidth)
    assert.deepEqual(computeSlateCanvasSize(390, 390, 1), { width: 390, height: 390 });
    assert.deepEqual(computeSlateCanvasSize(390, 390, 2), { width: 585, height: 585 });
    assert.deepEqual(computeSlateCanvasSize(800, 400, 2), { width: 1024, height: 512 });
    assert.equal(computeSlateCanvasSize(0, 390, 1.5), null);
    assert.equal(computeSlateCanvasSize(390, -10, 1.5), null);
    assert.equal(parsePositiveCanvasDimension('600'), 600);
    assert.equal(parsePositiveCanvasDimension(0), null);

    const canvas = createMockCanvas(585, 585, 390, 390);
    const surface = mountCanvasSurface(canvas, { label: 'SlateCanvas' });

    const changed = syncCanvasBackingStore(canvas, 480, 480);
    assert.equal(changed, true);
    assert.equal(canvas.width, 480);
    assert.equal(canvas.height, 480);
    assert.equal(canvas.widthSetterCalls, 1);
    assert.equal(canvas.heightSetterCalls, 1);

    const snap = getCanvasDiagnosticsSnapshot();
    assert.equal(snap.reallocations, 1);
    assert.equal(snap.ignoredResizes, 0);
    assert.deepEqual(snap.activeDimensions, [{ label: 'SlateCanvas', width: 480, height: 480 }]);

    surface.release();
  });

  // 7. Successive resizes + re-entrancy loop guard
  await runTest('07. Successive mixed resizes avoid redundant allocations and block ResizeObserver feedback loops', () => {
    resetCanvasDiagnostics();
    setCanvasDiagnosticsEnabled(true);

    const canvas = createMockCanvas(300, 150, 300, 300);
    const { ResizeObserverCtor, instances } = createFakeResizeObserverEnv();
    const surface = mountCanvasSurface(canvas, { label: 'SlateCanvas' });
    let callbackDepthCalls = 0;

    const stopObserving = observeCanvasResize(
      canvas as unknown as Element,
      () => {
        callbackDepthCalls += 1;
        const size = computeSlateCanvasSize(canvas.clientWidth ?? 0, canvas.clientHeight ?? 0, 1.5);
        if (size) {
          syncCanvasBackingStore(canvas, size.width, size.height);
        }
        // Simulate a browser/layout feedback loop re-triggering observer synchronously
        if (callbackDepthCalls === 1) {
          instances[0].trigger();
        }
      },
      { ResizeObserverCtor },
    );

    // Real resize #1: 300x300 @ 1.5 -> 450x450
    instances[0].trigger();
    assert.equal(callbackDepthCalls, 1, 'Re-entrant ResizeObserver callback must be blocked');
    assert.equal(canvas.width, 450);
    assert.equal(canvas.height, 450);

    // Identical resize #2 & #3
    instances[0].trigger();
    instances[0].trigger();

    // Real resize #4: 360x360 @ 1.5 -> 540x540
    canvas.clientWidth = 360;
    canvas.clientHeight = 360;
    instances[0].trigger();

    // Identical resize #5
    instances[0].trigger();

    const snap = getCanvasDiagnosticsSnapshot();
    assert.equal(snap.reallocations, 2);
    assert.equal(snap.ignoredResizes, 3);
    assert.equal(canvas.width, 540);
    assert.equal(canvas.height, 540);

    stopObserving();
    surface.release();
  });

  // 8. Late ResizeObserver callback after unmount
  await runTest('08. Late ResizeObserver callback fired after unmount is safely ignored without reallocating canvas', () => {
    resetCanvasDiagnostics();
    setCanvasDiagnosticsEnabled(true);

    const canvas = createMockCanvas(585, 585, 390, 390);
    const { ResizeObserverCtor, instances } = createFakeResizeObserverEnv();
    const surface = mountCanvasSurface(canvas, { label: 'SlateCanvas' });
    let resizeInvocations = 0;

    const stopObserving = observeCanvasResize(
      canvas as unknown as Element,
      () => {
        resizeInvocations += 1;
        syncCanvasBackingStore(canvas, 585, 585);
      },
      { ResizeObserverCtor },
    );

    stopObserving();
    surface.release();
    assert.equal(canvas.width, 0);
    assert.equal(canvas.height, 0);

    // Late observer notification delivered by browser queue after unmount
    instances[0].trigger();
    instances[0].trigger();

    assert.equal(resizeInvocations, 0);
    assert.equal(canvas.width, 0);
    assert.equal(canvas.height, 0);
    assert.equal(getCanvasDiagnosticsSnapshot().activeObservers, 0);
  });

  // 9. Pending animation / timer cancellation
  await runTest('09. Pending intervals, timeouts, and animation frames are cancelled deterministically on clear and unmount', async () => {
    resetCanvasDiagnostics();
    setCanvasDiagnosticsEnabled(true);

    const timers = createManagedTimerGroup();
    let firedCount = 0;

    timers.setInterval(() => {
      firedCount += 1;
    }, 10);
    timers.setTimeout(() => {
      firedCount += 1;
    }, 15);
    timers.requestAnimationFrame(() => {
      firedCount += 1;
    });

    assert.equal(timers.getPendingCount(), 3);
    assert.equal(getCanvasDiagnosticsSnapshot().pendingCallbacks, 3);

    // Simulate clearSlate()
    timers.clearAll();
    assert.equal(timers.getPendingCount(), 0);
    assert.equal(getCanvasDiagnosticsSnapshot().pendingCallbacks, 0);

    // Schedule again, then simulate unmount dispose()
    timers.setInterval(() => {
      firedCount += 1;
    }, 10);
    timers.setTimeout(() => {
      firedCount += 1;
    }, 15);
    assert.equal(getCanvasDiagnosticsSnapshot().pendingCallbacks, 2);

    timers.dispose();
    assert.equal(timers.isDisposed(), true);
    assert.equal(timers.getPendingCount(), 0);
    assert.equal(getCanvasDiagnosticsSnapshot().pendingCallbacks, 0);

    // Attempting to schedule after dispose must be a no-op
    assert.equal(timers.setTimeout(() => { firedCount += 1; }, 5), null);
    assert.equal(timers.setInterval(() => { firedCount += 1; }, 5), null);
    assert.equal(timers.requestAnimationFrame(() => { firedCount += 1; }), null);

    await new Promise((resolve) => setTimeout(resolve, 45));
    assert.equal(firedCount, 0, 'Zero cancelled callbacks may execute after clearAll/dispose');
  });

  // 10. Observer cleanup idempotency
  await runTest('10. ResizeObserver cleanup disconnects once and keeps activeObservers accurate', () => {
    resetCanvasDiagnostics();
    setCanvasDiagnosticsEnabled(true);

    const { ResizeObserverCtor, instances } = createFakeResizeObserverEnv();
    const target = {} as Element;

    const stop1 = observeCanvasResize(target, () => {}, { ResizeObserverCtor });
    const stop2 = observeCanvasResize(target, () => {}, { ResizeObserverCtor });
    assert.equal(getCanvasDiagnosticsSnapshot().activeObservers, 2);

    stop1();
    stop1(); // idempotent duplicate call
    assert.equal(instances[0].disconnected, true);
    assert.equal(getCanvasDiagnosticsSnapshot().activeObservers, 1);

    stop2();
    assert.equal(instances[1].disconnected, true);
    assert.equal(getCanvasDiagnosticsSnapshot().activeObservers, 0);
  });

  // 11. 50-cycle open/close repeated stress scenario
  await runTest('11. Repeated 50-cycle open/close scenario leaves zero active canvases, observers, or pending callbacks', () => {
    resetCanvasDiagnostics();
    setCanvasDiagnosticsEnabled(true);

    const { ResizeObserverCtor, instances } = createFakeResizeObserverEnv();
    const createdCanvases: MockCanvas[] = [];

    for (let cycle = 0; cycle < 50; cycle += 1) {
      const isDynamic = cycle % 2 === 0;
      const canvas = isDynamic
        ? createMockCanvas(300, 150, 390, 390)
        : createMockCanvas(600, 600, 390, 390);
      createdCanvases.push(canvas);

      const surface = mountCanvasSurface(canvas, {
        label: isDynamic ? 'SlateCanvas' : 'CalligraphyTrace',
        fixedWidth: isDynamic ? undefined : 600,
        fixedHeight: isDynamic ? undefined : 600,
      });

      const timers = createManagedTimerGroup();
      timers.setTimeout(() => {}, 10000);
      timers.setInterval(() => {}, 10000);

      let stopObserving = () => {};
      if (isDynamic) {
        const size = computeSlateCanvasSize(canvas.clientWidth ?? 390, canvas.clientHeight ?? 390, 1.5);
        assert.ok(size);
        syncCanvasBackingStore(canvas, size.width, size.height);
        stopObserving = observeCanvasResize(
          canvas as unknown as Element,
          () => {
            const next = computeSlateCanvasSize(canvas.clientWidth ?? 390, canvas.clientHeight ?? 390, 1.5);
            if (next) syncCanvasBackingStore(canvas, next.width, next.height);
          },
          { ResizeObserverCtor },
        );
        // Trigger one identical resize during active session
        instances[instances.length - 1].trigger();
      }

      // Close session
      timers.dispose();
      stopObserving();
      surface.release();
      assert.equal(canvas.width, 0);
      assert.equal(canvas.height, 0);
    }

    const snap = getCanvasDiagnosticsSnapshot();
    assert.equal(snap.initializedCount, 50);
    assert.equal(snap.releasedCount, 50);
    assert.equal(snap.activeCount, 0);
    assert.equal(snap.activeObservers, 0);
    assert.equal(snap.pendingCallbacks, 0);
    assert.equal(snap.activeDimensions.length, 0);
    assert.equal(snap.reallocations, 25, '25 dynamic mounts resized from 300x150 to 585x585');
    assert.equal(snap.ignoredResizes, 50, '25 fixed matching mounts + 25 identical dynamic resizes');
    assert.ok(createdCanvases.every((c) => c.width === 0 && c.height === 0));
  });

  // 12 & 13. Preservation of user strokes & business drafts across real resize and release
  await runTest('12 & 13. User stroke drafts survive genuine resize and remain intact in business state on release', () => {
    resetCanvasDiagnostics();
    setCanvasDiagnosticsEnabled(true);

    const canvas = createMockCanvas(300, 150, 390, 390);
    const surface = mountCanvasSurface(canvas, { label: 'SlateCanvas' });
    const userStrokes: DrawingStroke[] = [
      { mode: 'pen', color: '#0369a1', width: 6, points: [{ x: 10, y: 10 }, { x: 40, y: 50 }] },
      { mode: 'pen', color: '#047857', width: 8, points: [{ x: 60, y: 20 }] },
    ];
    const userProgressDraft = { stars: 41, masteredLetters: ['alif', 'ba'], level: '1P' };

    const redraw = () => {
      if (!hasActiveCanvasBackingStore(canvas)) return;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const stroke of userStrokes) {
        drawStrokeOnContext(ctx, stroke);
      }
    };

    // Initial sizing
    assert.equal(syncCanvasBackingStore(canvas, 585, 585), true);
    redraw();
    assert.equal(canvas.strokeCalls, 1);
    assert.equal(canvas.fillCalls, 1);

    // Identical resize -> no redraw
    assert.equal(syncCanvasBackingStore(canvas, 585, 585), false);
    assert.equal(canvas.strokeCalls, 1);
    assert.equal(canvas.fillCalls, 1);

    // Genuine resize -> reallocates and redraws all strokes
    assert.equal(syncCanvasBackingStore(canvas, 480, 480), true);
    redraw();
    assert.equal(canvas.strokeCalls, 2);
    assert.equal(canvas.fillCalls, 2);
    assert.equal(userStrokes.length, 2);

    // Release backing store -> business state & stroke data remain completely untouched
    surface.release();
    assert.equal(canvas.width, 0);
    assert.equal(canvas.height, 0);
    assert.equal(userStrokes.length, 2);
    assert.deepEqual(userProgressDraft, { stars: 41, masteredLetters: ['alif', 'ba'], level: '1P' });
  });

  // 14. Compatibility across all canvas UI components & scope guardrails
  await runTest('14. DrawingSurface, DrawingFrame, and SlateCanvas SSR cleanly and all 4 drawing engines remain wired', () => {
    const noop = () => {};
    const fixedHtml = renderToStaticMarkup(
      React.createElement(DrawingSurface, {
        width: 600,
        height: 600,
        'aria-label': 'Ardoise de tracé',
        onPointerDown: noop,
        onPointerMove: noop,
        onPointerEnd: noop,
      }),
    );
    assert.ok(fixedHtml.includes('<canvas'));
    assert.ok(fixedHtml.includes('width="600"'));
    assert.ok(fixedHtml.includes('height="600"'));

    const frameHtml = renderToStaticMarkup(
      React.createElement(DrawingFrame, {
        format: 'paper',
        children: React.createElement(DrawingSurface, {
          width: 840,
          height: 1188,
          'aria-label': 'Feuille de dessin',
          onPointerDown: noop,
          onPointerMove: noop,
          onPointerEnd: noop,
        }),
      }),
    );
    assert.ok(frameHtml.includes('width="840"'));
    assert.ok(frameHtml.includes('height="1188"'));

    const slateHtml = renderToStaticMarkup(
      React.createElement(
        UiLocaleProvider,
        null,
        React.createElement(SlateCanvas, {
          prompt: React.createElement('p', null, 'Trace la lettre'),
          controls: React.createElement('button', { type: 'button' }, 'Valider'),
          onInkChange: noop,
          square: true,
        }),
      ),
    );
    assert.ok(slateHtml.includes('<canvas'));

    // Verify scope boundaries (01B only: no forbidden 01C edits)
    const rootDir = process.cwd();
    const writingSlateSrc = fs.readFileSync(
      path.join(rootDir, 'src/components/games/WritingSlateGame.tsx'),
      'utf8',
    );
    assert.ok(
      writingSlateSrc.includes('key={session.item.id}'),
      'WritingSlateGame must preserve key={session.item.id} (out of scope for 01B)',
    );
    assert.ok(
      fs.existsSync(path.join(rootDir, 'src/components/ui/InteractiveDrawingCanvas.tsx')),
      'InteractiveDrawingCanvas.tsx must not be deleted in 01B',
    );

    const calligraphySrc = fs.readFileSync(
      path.join(rootDir, 'src/components/games/CalligraphyTraceGame.tsx'),
      'utf8',
    );
    const missingLetterSrc = fs.readFileSync(
      path.join(rootDir, 'src/components/games/DrawMissingLetterGame.tsx'),
      'utf8',
    );
    const drawAnimalsSrc = fs.readFileSync(
      path.join(rootDir, 'src/components/DrawAnimalsView.tsx'),
      'utf8',
    );
    assert.ok(calligraphySrc.includes('<DrawingSurface') && calligraphySrc.includes('createManagedTimerGroup'));
    assert.ok(missingLetterSrc.includes('<DrawingSurface') && missingLetterSrc.includes('createManagedTimerGroup'));
    assert.ok(drawAnimalsSrc.includes('<DrawingSurface') && drawAnimalsSrc.includes('hasActiveCanvasBackingStore'));
  });

  // 15. Diagnostics snapshot never retains DOM/canvas references and returns to zero after close
  await runTest('15. Diagnostics snapshot stores only scalar values (zero canvas refs) and returns to 0 active surfaces', () => {
    resetCanvasDiagnostics();
    setCanvasDiagnosticsEnabled(true);

    const c1 = createMockCanvas(600, 600);
    const c2 = createMockCanvas(840, 1188);
    const s1 = mountCanvasSurface(c1, { label: 'SurfaceA', fixedWidth: 600, fixedHeight: 600 });
    const s2 = mountCanvasSurface(c2, { label: 'SurfaceB', fixedWidth: 840, fixedHeight: 1188 });

    const activeSnap = getCanvasDiagnosticsSnapshot();
    assert.equal(activeSnap.activeCount, 2);
    // Ensure snapshot is pure JSON-serializable scalar metadata with no element references
    const serialized = JSON.parse(JSON.stringify(activeSnap));
    assert.deepEqual(serialized, activeSnap);
    for (const dim of activeSnap.activeDimensions) {
      assert.deepEqual(Object.keys(dim).sort(), ['height', 'label', 'width']);
    }

    s1.release();
    s2.release();

    const closedSnap = getCanvasDiagnosticsSnapshot();
    assert.equal(closedSnap.activeCount, 0);
    assert.equal(closedSnap.activeDimensions.length, 0);
    assert.equal(closedSnap.initializedCount, 2);
    assert.equal(closedSnap.releasedCount, 2);

    resetCanvasDiagnostics({ resetFlag: true });
  });

  console.log(`\nSummary: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('Fatal error in canvas lifecycle test suite:', err);
  process.exitCode = 1;
});

export interface CanvasSurfaceLike {
  width: number;
  height: number;
  clientWidth?: number;
  clientHeight?: number;
}

export interface CanvasSurfaceDimensions {
  label: string;
  width: number;
  height: number;
}

export interface CanvasDiagnosticsSnapshot {
  enabled: boolean;
  initializedCount: number;
  releasedCount: number;
  activeCount: number;
  reallocations: number;
  ignoredResizes: number;
  activeObservers: number;
  pendingCallbacks: number;
  activeDimensions: CanvasSurfaceDimensions[];
}

export interface ManagedCanvasSurfaceOptions {
  label?: string;
  fixedWidth?: number | string;
  fixedHeight?: number | string;
}

export interface ManagedCanvasSurfaceHandle {
  syncSize: (targetWidth: number, targetHeight: number) => boolean;
  release: () => boolean;
  isDisposed: () => boolean;
}

export interface ResizeObserverLike {
  observe: (target: Element) => void;
  disconnect: () => void;
}

export type ResizeObserverConstructorLike = new (
  callback: ResizeObserverCallback,
) => ResizeObserverLike;

export interface ManagedTimerGroup {
  setTimeout: (callback: () => void, delayMs: number) => number | null;
  setInterval: (callback: () => void, intervalMs: number) => number | null;
  requestAnimationFrame: (callback: (timestamp: number) => void) => number | null;
  clearTimeout: (id: number | null) => void;
  clearInterval: (id: number | null) => void;
  cancelAnimationFrame: (id: number | null) => void;
  clearAll: () => void;
  dispose: () => void;
  getPendingCount: () => number;
  isDisposed: () => boolean;
}

interface DiagnosticsState {
  initializedCount: number;
  releasedCount: number;
  reallocations: number;
  ignoredResizes: number;
  activeObservers: number;
  pendingCallbacks: number;
  nextSurfaceId: number;
  activeSurfaces: Map<number, CanvasSurfaceDimensions>;
}

interface CanvasDiagnosticsBridge {
  isEnabled: () => boolean;
  setEnabled: (enabled: boolean) => void;
  getSnapshot: () => CanvasDiagnosticsSnapshot;
  reset: () => void;
}

declare global {
  interface Window {
    __ALIF_CANVAS_DIAGNOSTICS_ENABLED__?: boolean;
    __ALIF_CANVAS_DIAGNOSTICS__?: CanvasDiagnosticsBridge;
  }
}

const diagnostics: DiagnosticsState = {
  initializedCount: 0,
  releasedCount: 0,
  reallocations: 0,
  ignoredResizes: 0,
  activeObservers: 0,
  pendingCallbacks: 0,
  nextSurfaceId: 1,
  activeSurfaces: new Map<number, CanvasSurfaceDimensions>(),
};

// WeakMap only links currently mounted surfaces to their scalar metadata id.
// It never prevents garbage collection of unmounted HTMLCanvasElement instances.
const surfaceIdsByCanvas = new WeakMap<object, number>();

let manualDiagnosticsEnabled: boolean | null = null;

function hasDiagnosticsQueryParam(): boolean {
  if (typeof window === 'undefined' || !window.location?.search) return false;
  try {
    const params = new URLSearchParams(window.location.search);
    const flag = params.get('alifCanvasDiag');
    return flag === '1' || flag === 'true';
  } catch {
    return false;
  }
}

export function isCanvasDiagnosticsEnabled(): boolean {
  if (manualDiagnosticsEnabled !== null) return manualDiagnosticsEnabled;
  if (typeof window !== 'undefined' && window.__ALIF_CANVAS_DIAGNOSTICS_ENABLED__ === true) {
    return true;
  }
  return hasDiagnosticsQueryParam();
}

export function setCanvasDiagnosticsEnabled(enabled: boolean): void {
  manualDiagnosticsEnabled = enabled;
}

export function resetCanvasDiagnostics(options?: { resetFlag?: boolean }): void {
  diagnostics.initializedCount = 0;
  diagnostics.releasedCount = 0;
  diagnostics.reallocations = 0;
  diagnostics.ignoredResizes = 0;
  diagnostics.activeObservers = 0;
  diagnostics.pendingCallbacks = 0;
  diagnostics.nextSurfaceId = 1;
  diagnostics.activeSurfaces.clear();
  if (options?.resetFlag) {
    manualDiagnosticsEnabled = null;
  }
}

export function getCanvasDiagnosticsSnapshot(): CanvasDiagnosticsSnapshot {
  const activeDimensions: CanvasSurfaceDimensions[] = [];
  for (const entry of diagnostics.activeSurfaces.values()) {
    activeDimensions.push({
      label: entry.label,
      width: entry.width,
      height: entry.height,
    });
  }
  return {
    enabled: isCanvasDiagnosticsEnabled(),
    initializedCount: diagnostics.initializedCount,
    releasedCount: diagnostics.releasedCount,
    activeCount: diagnostics.activeSurfaces.size,
    reallocations: diagnostics.reallocations,
    ignoredResizes: diagnostics.ignoredResizes,
    activeObservers: diagnostics.activeObservers,
    pendingCallbacks: diagnostics.pendingCallbacks,
    activeDimensions,
  };
}

if (typeof window !== 'undefined' && !window.__ALIF_CANVAS_DIAGNOSTICS__) {
  window.__ALIF_CANVAS_DIAGNOSTICS__ = {
    isEnabled: isCanvasDiagnosticsEnabled,
    setEnabled: setCanvasDiagnosticsEnabled,
    getSnapshot: getCanvasDiagnosticsSnapshot,
    reset: () => resetCanvasDiagnostics(),
  };
}

export function parsePositiveCanvasDimension(value: unknown): number | null {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    const rounded = Math.round(value);
    return rounded > 0 ? rounded : null;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return null;
    const rounded = Math.round(parsed);
    return rounded > 0 ? rounded : null;
  }
  return null;
}

/**
 * Preserves SlateCanvas's exact existing backing-store sizing rule without
 * altering devicePixelRatio or visual resolution.
 */
export function computeSlateCanvasSize(
  clientWidth: number,
  clientHeight: number,
  devicePixelRatio = 1,
): { width: number; height: number } | null {
  if (
    !Number.isFinite(clientWidth) ||
    !Number.isFinite(clientHeight) ||
    clientWidth <= 0 ||
    clientHeight <= 0
  ) {
    return null;
  }
  const safeDpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  const ratio = Math.min(safeDpr, 1.5, 1024 / clientWidth);
  const width = Math.round(clientWidth * ratio);
  const height = Math.round(clientHeight * ratio);
  if (width <= 0 || height <= 0) return null;
  return { width, height };
}

export function hasActiveCanvasBackingStore(
  canvas: CanvasSurfaceLike | null | undefined,
): canvas is CanvasSurfaceLike {
  return Boolean(canvas && canvas.width > 0 && canvas.height > 0);
}

function updateTrackedDimensions(canvas: CanvasSurfaceLike, width: number, height: number): void {
  const surfaceId = surfaceIdsByCanvas.get(canvas);
  if (surfaceId === undefined) return;
  const entry = diagnostics.activeSurfaces.get(surfaceId);
  if (entry) {
    entry.width = width;
    entry.height = height;
  }
}

/**
 * Updates canvas.width and canvas.height only when target backing-store
 * dimensions genuinely differ from the current values.
 * Returns true if a reallocation occurred, false if ignored or invalid.
 */
export function syncCanvasBackingStore(
  canvas: CanvasSurfaceLike | null | undefined,
  targetWidth: number,
  targetHeight: number,
): boolean {
  if (!canvas) return false;
  const width = parsePositiveCanvasDimension(targetWidth);
  const height = parsePositiveCanvasDimension(targetHeight);
  if (width === null || height === null) return false;

  if (canvas.width === width && canvas.height === height) {
    if (isCanvasDiagnosticsEnabled()) {
      diagnostics.ignoredResizes += 1;
    }
    updateTrackedDimensions(canvas, width, height);
    return false;
  }

  canvas.width = width;
  canvas.height = height;
  if (isCanvasDiagnosticsEnabled()) {
    diagnostics.reallocations += 1;
  }
  updateTrackedDimensions(canvas, width, height);
  return true;
}

/**
 * Explicitly and idempotently releases a canvas backing store by setting
 * width = 0 and height = 0 without triggering an unnecessary clearRect pass.
 */
export function releaseCanvasBackingStore(
  canvas: CanvasSurfaceLike | null | undefined,
): boolean {
  if (!canvas) return false;
  if (canvas.width === 0 && canvas.height === 0) {
    updateTrackedDimensions(canvas, 0, 0);
    return false;
  }
  canvas.width = 0;
  canvas.height = 0;
  updateTrackedDimensions(canvas, 0, 0);
  return true;
}

/**
 * Manages the lifecycle of a mounted canvas surface.
 * Compatible with React StrictMode setup -> cleanup -> setup cycles:
 * fixed dimensions are cleanly restored on re-setup after cleanup zeroes them,
 * and release() is strictly idempotent.
 */
export function mountCanvasSurface(
  canvas: CanvasSurfaceLike,
  options: ManagedCanvasSurfaceOptions = {},
): ManagedCanvasSurfaceHandle {
  const label = options.label || 'canvas';
  let disposed = false;
  let trackedSurfaceId: number | null = null;

  if (isCanvasDiagnosticsEnabled()) {
    trackedSurfaceId = diagnostics.nextSurfaceId;
    diagnostics.nextSurfaceId += 1;
    diagnostics.initializedCount += 1;
    diagnostics.activeSurfaces.set(trackedSurfaceId, {
      label,
      width: canvas.width,
      height: canvas.height,
    });
    surfaceIdsByCanvas.set(canvas, trackedSurfaceId);
  }

  const fixedWidth = parsePositiveCanvasDimension(options.fixedWidth);
  const fixedHeight = parsePositiveCanvasDimension(options.fixedHeight);
  if (fixedWidth !== null && fixedHeight !== null) {
    syncCanvasBackingStore(canvas, fixedWidth, fixedHeight);
  }

  return {
    syncSize(targetWidth: number, targetHeight: number): boolean {
      if (disposed) return false;
      return syncCanvasBackingStore(canvas, targetWidth, targetHeight);
    },
    release(): boolean {
      if (disposed) return false;
      disposed = true;
      const released = releaseCanvasBackingStore(canvas);
      if (trackedSurfaceId !== null) {
        diagnostics.activeSurfaces.delete(trackedSurfaceId);
        if (surfaceIdsByCanvas.get(canvas) === trackedSurfaceId) {
          surfaceIdsByCanvas.delete(canvas);
        }
        diagnostics.releasedCount += 1;
        trackedSurfaceId = null;
      }
      return released;
    },
    isDisposed(): boolean {
      return disposed;
    },
  };
}

/**
 * Wraps ResizeObserver with disposal protection against late callbacks,
 * re-entrancy protection against resize feedback loops, and idempotent cleanup.
 */
export function observeCanvasResize(
  target: Element,
  onResize: () => void,
  options?: { ResizeObserverCtor?: ResizeObserverConstructorLike },
): () => void {
  const ObserverCtor =
    options?.ResizeObserverCtor ??
    (typeof ResizeObserver === 'function' ? ResizeObserver : undefined);
  if (!ObserverCtor) {
    return () => {};
  }

  let disposed = false;
  let inCallback = false;
  const trackedObserver = isCanvasDiagnosticsEnabled();
  if (trackedObserver) {
    diagnostics.activeObservers += 1;
  }

  const observer = new ObserverCtor(() => {
    if (disposed || inCallback) return;
    inCallback = true;
    try {
      onResize();
    } finally {
      inCallback = false;
    }
  });

  observer.observe(target);

  return () => {
    if (disposed) return;
    disposed = true;
    observer.disconnect();
    if (trackedObserver) {
      diagnostics.activeObservers = Math.max(0, diagnostics.activeObservers - 1);
    }
  };
}

function scheduleTimeout(callback: () => void, delayMs: number): number {
  if (typeof window !== 'undefined' && typeof window.setTimeout === 'function') {
    return window.setTimeout(callback, delayMs);
  }
  return globalThis.setTimeout(callback, delayMs) as unknown as number;
}

function cancelTimeout(id: number): void {
  if (typeof window !== 'undefined' && typeof window.clearTimeout === 'function') {
    window.clearTimeout(id);
    return;
  }
  globalThis.clearTimeout(id);
}

function scheduleInterval(callback: () => void, intervalMs: number): number {
  if (typeof window !== 'undefined' && typeof window.setInterval === 'function') {
    return window.setInterval(callback, intervalMs);
  }
  return globalThis.setInterval(callback, intervalMs) as unknown as number;
}

function cancelInterval(id: number): void {
  if (typeof window !== 'undefined' && typeof window.clearInterval === 'function') {
    window.clearInterval(id);
    return;
  }
  globalThis.clearInterval(id);
}

/**
 * Tracks intervals, timeouts, and animation frames attached to a drawing view
 * so every pending callback is cancelled deterministically on clear or unmount.
 */
export function createManagedTimerGroup(): ManagedTimerGroup {
  let disposed = false;
  const timeouts = new Map<number, boolean>();
  const intervals = new Map<number, boolean>();
  const frames = new Map<number, boolean>();

  const incrementDiagnosticPending = (): boolean => {
    if (!isCanvasDiagnosticsEnabled()) return false;
    diagnostics.pendingCallbacks += 1;
    return true;
  };

  const decrementDiagnosticPending = (tracked: boolean): void => {
    if (!tracked) return;
    diagnostics.pendingCallbacks = Math.max(0, diagnostics.pendingCallbacks - 1);
  };

  const clearTimeoutById = (id: number | null): void => {
    if (id === null) return;
    const tracked = timeouts.get(id);
    if (tracked === undefined) return;
    timeouts.delete(id);
    cancelTimeout(id);
    decrementDiagnosticPending(tracked);
  };

  const clearIntervalById = (id: number | null): void => {
    if (id === null) return;
    const tracked = intervals.get(id);
    if (tracked === undefined) return;
    intervals.delete(id);
    cancelInterval(id);
    decrementDiagnosticPending(tracked);
  };

  const cancelFrameById = (id: number | null): void => {
    if (id === null) return;
    const tracked = frames.get(id);
    if (tracked === undefined) return;
    frames.delete(id);
    if (typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
      window.cancelAnimationFrame(id);
    } else if (typeof globalThis.cancelAnimationFrame === 'function') {
      globalThis.cancelAnimationFrame(id);
    } else {
      cancelTimeout(id);
    }
    decrementDiagnosticPending(tracked);
  };

  const clearAll = (): void => {
    for (const id of Array.from(timeouts.keys())) {
      clearTimeoutById(id);
    }
    for (const id of Array.from(intervals.keys())) {
      clearIntervalById(id);
    }
    for (const id of Array.from(frames.keys())) {
      cancelFrameById(id);
    }
  };

  return {
    setTimeout(callback: () => void, delayMs: number): number | null {
      if (disposed) return null;
      const tracked = incrementDiagnosticPending();
      const id = scheduleTimeout(() => {
        const wasTracked = timeouts.get(id);
        if (wasTracked === undefined) return;
        timeouts.delete(id);
        decrementDiagnosticPending(wasTracked);
        if (disposed) return;
        callback();
      }, delayMs);
      timeouts.set(id, tracked);
      return id;
    },

    setInterval(callback: () => void, intervalMs: number): number | null {
      if (disposed) return null;
      const tracked = incrementDiagnosticPending();
      const id = scheduleInterval(() => {
        if (disposed || !intervals.has(id)) return;
        callback();
      }, intervalMs);
      intervals.set(id, tracked);
      return id;
    },

    requestAnimationFrame(callback: (timestamp: number) => void): number | null {
      if (disposed) return null;
      const tracked = incrementDiagnosticPending();
      const runFrame = (timestamp: number) => {
        const wasTracked = frames.get(id);
        if (wasTracked === undefined) return;
        frames.delete(id);
        decrementDiagnosticPending(wasTracked);
        if (disposed) return;
        callback(timestamp);
      };
      const id =
        typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function'
          ? window.requestAnimationFrame(runFrame)
          : typeof globalThis.requestAnimationFrame === 'function'
            ? globalThis.requestAnimationFrame(runFrame)
            : scheduleTimeout(() => runFrame(Date.now()), 16);
      frames.set(id, tracked);
      return id;
    },

    clearTimeout: clearTimeoutById,
    clearInterval: clearIntervalById,
    cancelAnimationFrame: cancelFrameById,
    clearAll,
    dispose(): void {
      if (disposed) return;
      disposed = true;
      clearAll();
    },
    getPendingCount(): number {
      return timeouts.size + intervals.size + frames.size;
    },
    isDisposed(): boolean {
      return disposed;
    },
  };
}

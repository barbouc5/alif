import type { SchoolLevelRestoreResult, SchoolLevelRestoreStatus } from '../context/schoolLevelCheckpoint';

export type BootStageMark =
  | 'alif:boot:start'
  | 'alif:boot:checkpoint:start'
  | 'alif:boot:checkpoint:end'
  | 'alif:boot:checkpoint:timeout'
  | 'alif:boot:checkpoint:error'
  | 'alif:boot:react-mount'
  | 'alif:boot:preferences:restored'
  | 'alif:boot:level:restored'
  | 'alif:boot:first-content'
  | 'alif:boot:home-ready'
  | 'alif:boot:menus-ready'
  | 'alif:activity:first:start'
  | 'alif:activity:first:ready';

export interface ActivityLoadRecord {
  readonly key: string;
  readonly startMs: number;
  readonly endMs: number;
  readonly durationMs: number;
  readonly status: 'loaded' | 'error';
}

export interface ActivityLoadDiagnostics {
  firstActivity?: ActivityLoadRecord;
  subsequentLoads: ActivityLoadRecord[];
  totalLoads: number;
  errorCount: number;
}

export interface BootDiagnosticsSnapshot {
  readonly marks: Record<string, number>;
  checkpointStatus?: SchoolLevelRestoreStatus | 'skipped';
  checkpointDurationMs?: number;
  mounted: boolean;
  preferencesRestored: boolean;
  levelRestored?: string;
  firstContentMarked: boolean;
  homeReadyMarked: boolean;
  menusReadyMarked: boolean;
  menuItemCount?: number;
  nativeNotified: boolean;
  activities: ActivityLoadDiagnostics;
}

interface AlifBootWindow extends Window {
  __ALIF_BOOT_MOUNTED__?: boolean;
  __ALIF_BOOT_DIAGNOSTICS__?: BootDiagnosticsSnapshot;
  AlifNative?: {
    notifyBootReady?: (payload?: { stage: 'first-content' | 'home-ready'; elapsedMs: number }) => void;
  };
}

const MAX_SUBSEQUENT_ACTIVITY_LOADS = 20;

const diagnostics: BootDiagnosticsSnapshot = {
  marks: {},
  mounted: false,
  preferencesRestored: false,
  firstContentMarked: false,
  homeReadyMarked: false,
  menusReadyMarked: false,
  nativeNotified: false,
  activities: {
    subsequentLoads: [],
    totalLoads: 0,
    errorCount: 0,
  },
};

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? Math.round(performance.now())
    : Date.now();
}

function getBootWindow(): AlifBootWindow | null {
  return typeof window !== 'undefined' ? (window as unknown as AlifBootWindow) : null;
}

function syncDiagnosticsToWindow(): void {
  const win = getBootWindow();
  if (!win) return;
  win.__ALIF_BOOT_DIAGNOSTICS__ = diagnostics;
}

function safeMeasure(name: string, startMark: BootStageMark, endMark: BootStageMark): void {
  try {
    if (
      typeof performance !== 'undefined' &&
      typeof performance.measure === 'function' &&
      diagnostics.marks[startMark] !== undefined &&
      diagnostics.marks[endMark] !== undefined
    ) {
      performance.measure(name, startMark, endMark);
    }
  } catch {
    // Ignore missing marks or restricted performance APIs in tests / older WebViews.
  }
}

export function markBootStage(stage: BootStageMark): number {
  if (diagnostics.marks[stage] === undefined) {
    let existingStart: number | undefined;
    try {
      if (typeof performance !== 'undefined' && typeof performance.getEntriesByName === 'function') {
        const entries = performance.getEntriesByName(stage, 'mark');
        if (entries.length > 0) {
          existingStart = Math.round(entries[0].startTime);
        }
      }
    } catch {
      // Ignore environments without getEntriesByName.
    }

    if (existingStart !== undefined) {
      diagnostics.marks[stage] = existingStart;
    } else {
      diagnostics.marks[stage] = nowMs();
      try {
        if (typeof performance !== 'undefined' && typeof performance.mark === 'function') {
          performance.mark(stage);
        }
      } catch {
        // Ignore environments where Performance.mark is unavailable or restricted.
      }
    }
  }
  syncDiagnosticsToWindow();
  return diagnostics.marks[stage];
}

export function markBootMounted(): void {
  diagnostics.mounted = true;
  const win = getBootWindow();
  if (win) {
    win.__ALIF_BOOT_MOUNTED__ = true;
  }
  markBootStage('alif:boot:react-mount');
}

export function markPreferencesRestored(): void {
  if (diagnostics.preferencesRestored) return;
  diagnostics.preferencesRestored = true;
  markBootStage('alif:boot:preferences:restored');
}

export function markSchoolLevelRestored(levelId: string): void {
  if (diagnostics.levelRestored !== undefined) return;
  diagnostics.levelRestored = levelId;
  markBootStage('alif:boot:level:restored');
}

export function notifyNativeBootReady(stage: 'first-content' | 'home-ready'): boolean {
  const win = getBootWindow();
  if (!win || diagnostics.nativeNotified) return false;
  const callback = win.AlifNative?.notifyBootReady;
  if (typeof callback !== 'function') return false;
  diagnostics.nativeNotified = true;
  syncDiagnosticsToWindow();
  try {
    callback({ stage, elapsedMs: nowMs() });
    return true;
  } catch {
    // Native bridge errors must never disrupt Web startup.
    return false;
  }
}

export function markFirstUsefulContent(isHomeView: boolean): void {
  if (!diagnostics.firstContentMarked) {
    diagnostics.firstContentMarked = true;
    markBootStage('alif:boot:first-content');
    safeMeasure('alif:boot:to-first-content', 'alif:boot:start', 'alif:boot:first-content');
    notifyNativeBootReady('first-content');
  }
  if (isHomeView && !diagnostics.homeReadyMarked) {
    diagnostics.homeReadyMarked = true;
    markBootStage('alif:boot:home-ready');
    safeMeasure('alif:boot:to-home-ready', 'alif:boot:start', 'alif:boot:home-ready');
    notifyNativeBootReady('home-ready');
  }
}

/**
 * Marks effective availability of interactive Home menus once real menu controls
 * are mounted and interactive in the DOM (never solely on a blind rAF).
 */
export function markHomeMenusReady(menuItemCount: number): boolean {
  if (diagnostics.menusReadyMarked) return false;
  if (!Number.isFinite(menuItemCount) || menuItemCount <= 0) return false;
  diagnostics.menusReadyMarked = true;
  diagnostics.menuItemCount = Math.floor(menuItemCount);
  markBootStage('alif:boot:menus-ready');
  safeMeasure('alif:boot:to-menus-ready', 'alif:boot:start', 'alif:boot:menus-ready');
  return true;
}

export function recordActivityLoadStart(activityKey: string): number {
  const startMs = nowMs();
  if (!diagnostics.activities.firstActivity && diagnostics.marks['alif:activity:first:start'] === undefined) {
    markBootStage('alif:activity:first:start');
  }
  syncDiagnosticsToWindow();
  void activityKey;
  return startMs;
}

export function recordActivityLoadEnd(
  activityKey: string,
  startMs: number,
  status: 'loaded' | 'error',
): ActivityLoadRecord {
  const endMs = nowMs();
  const record: ActivityLoadRecord = {
    key: activityKey,
    startMs,
    endMs,
    durationMs: Math.max(0, endMs - startMs),
    status,
  };

  diagnostics.activities.totalLoads += 1;
  if (status === 'error') {
    diagnostics.activities.errorCount += 1;
  }

  if (!diagnostics.activities.firstActivity) {
    diagnostics.activities.firstActivity = record;
    markBootStage('alif:activity:first:ready');
    safeMeasure('alif:activity:first:load', 'alif:activity:first:start', 'alif:activity:first:ready');
  } else {
    diagnostics.activities.subsequentLoads.push(record);
    if (diagnostics.activities.subsequentLoads.length > MAX_SUBSEQUENT_ACTIVITY_LOADS) {
      diagnostics.activities.subsequentLoads.shift();
    }
  }

  syncDiagnosticsToWindow();
  return record;
}

export function getBootDiagnosticsSnapshot(): BootDiagnosticsSnapshot {
  return {
    ...diagnostics,
    marks: { ...diagnostics.marks },
    activities: {
      firstActivity: diagnostics.activities.firstActivity
        ? { ...diagnostics.activities.firstActivity }
        : undefined,
      subsequentLoads: diagnostics.activities.subsequentLoads.map((entry) => ({ ...entry })),
      totalLoads: diagnostics.activities.totalLoads,
      errorCount: diagnostics.activities.errorCount,
    },
  };
}

/**
 * Resets in-memory boot diagnostics (used strictly by automated tests).
 */
export function resetBootDiagnosticsForTest(): void {
  for (const key of Object.keys(diagnostics.marks)) {
    delete diagnostics.marks[key];
  }
  diagnostics.checkpointStatus = undefined;
  diagnostics.checkpointDurationMs = undefined;
  diagnostics.mounted = false;
  diagnostics.preferencesRestored = false;
  diagnostics.levelRestored = undefined;
  diagnostics.firstContentMarked = false;
  diagnostics.homeReadyMarked = false;
  diagnostics.menusReadyMarked = false;
  diagnostics.menuItemCount = undefined;
  diagnostics.nativeNotified = false;
  diagnostics.activities.firstActivity = undefined;
  diagnostics.activities.subsequentLoads = [];
  diagnostics.activities.totalLoads = 0;
  diagnostics.activities.errorCount = 0;
  const win = getBootWindow();
  if (win) {
    delete win.__ALIF_BOOT_MOUNTED__;
    win.__ALIF_BOOT_DIAGNOSTICS__ = diagnostics;
  }
}

export interface GuardedStartupOptions {
  readonly usesCheckpoint: () => boolean;
  readonly restoreCheckpoint: (args: {
    shouldApply: () => boolean;
  }) => Promise<SchoolLevelRestoreResult>;
  readonly mount: () => void;
  readonly onCheckpointWarning?: (message: string, error?: unknown) => void;
}

export interface GuardedStartupResult {
  readonly checkpointStatus: SchoolLevelRestoreStatus | 'skipped';
  readonly mountCount: number;
}

/**
 * Runs the guarded Web bootstrap sequence:
 * - Guarantees `mount()` executes once and only once across normal, degraded, and timeout paths.
 * - Cancels any pending checkpoint application as soon as mounting begins so a late
 *   IndexedDB resolution cannot overwrite user preferences chosen after startup.
 */
export async function runGuardedStartup(
  options: GuardedStartupOptions,
): Promise<GuardedStartupResult> {
  markBootStage('alif:boot:start');

  let mountCount = 0;
  let mountTriggered = false;

  const mountOnce = () => {
    if (mountCount > 0) return;
    mountTriggered = true;
    mountCount += 1;
    markBootMounted();
    options.mount();
  };

  let shouldRunCheckpoint = false;
  try {
    shouldRunCheckpoint = options.usesCheckpoint();
  } catch (error) {
    options.onCheckpointWarning?.('[AlifProgress] Native checkpoint detection failed', error);
  }

  if (!shouldRunCheckpoint) {
    diagnostics.checkpointStatus = 'skipped';
    diagnostics.checkpointDurationMs = 0;
    markBootStage('alif:boot:checkpoint:end');
    mountOnce();
    return { checkpointStatus: 'skipped', mountCount };
  }

  markBootStage('alif:boot:checkpoint:start');
  let status: SchoolLevelRestoreStatus = 'error';

  try {
    const result = await options.restoreCheckpoint({
      shouldApply: () => !mountTriggered,
    });
    status = result.status;
    diagnostics.checkpointStatus = result.status;
    diagnostics.checkpointDurationMs = result.durationMs;

    if (result.status === 'timeout') {
      markBootStage('alif:boot:checkpoint:timeout');
      options.onCheckpointWarning?.(
        `[AlifProgress] Startup school preference restore timed out (${result.durationMs}ms); continuing boot`,
        result.error,
      );
    } else if (result.status === 'error' || result.status === 'unavailable') {
      markBootStage('alif:boot:checkpoint:error');
      options.onCheckpointWarning?.(
        '[AlifProgress] School preference recovery unavailable',
        result.error,
      );
    }
  } catch (error) {
    status = 'error';
    diagnostics.checkpointStatus = 'error';
    markBootStage('alif:boot:checkpoint:error');
    options.onCheckpointWarning?.('[AlifProgress] School preference recovery failed', error);
  } finally {
    markBootStage('alif:boot:checkpoint:end');
    mountOnce();
  }

  return { checkpointStatus: status, mountCount };
}

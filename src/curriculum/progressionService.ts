/**
 * Pedagogical Progression Model, Event Reducer & Honest Competency Evaluator (ALIF-TOOLS-05).
 *
 * Design principles:
 * - Level- and activity-instance-scoped (`byActivity[activityId]`, `byResource[resourceId]`, `byPath[pathId]`).
 * - Completely separate from `dynamicCacheService` (clearing cached AI media NEVER touches progression).
 * - Compact bounded storage (`MAX_TRACKED_RESOURCES_PER_LEVEL = 200`, `MAX_RECENT_DEDUPE_KEYS = 64`)
 *   safe for low-spec Android / Fire 7 Kids `localStorage`.
 * - Honest evaluation:
 *   - Distinguishes participation (`sessionsStarted`), completion (`exercisesCompleted`),
 *     measurable outcomes (`attemptsCount`, `firstTrySuccessCount`, `errorsCount`), and mastery.
 *   - `creative-canvas` & non-measurable tracing NEVER auto-promote to competency mastery.
 *   - Technical errors (`technical: true` from mic/network/quota/offline/format) NEVER count as child errors.
 *   - Annual mastery requires distinct autonomous answers, including an authored transfer item.
 */

import { annualTasks } from './annualPlan';
import type { ToolId } from './toolRegistry';
import type {
  ActivityInstanceId,
  CompetencyMasteryCriteria,
  PedagogicalContentType,
  SchoolLevelId,
  ValidatedCurriculum,
} from './types';

export const MAX_TRACKED_RESOURCES_PER_LEVEL = 200;
export const MAX_RECENT_DEDUPE_KEYS = 64;
const MAX_TRACKED_ANNUAL_TASKS = 256;
const ANNUAL_TASK_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

let sessionNumber = 0;

/** Scope persisted event keys to a mount, including after a full reload. */
export function createPedagogicalSessionId(): string {
  return globalThis.crypto?.randomUUID?.() ??
    `${Date.now().toString(36)}-${++sessionNumber}-${Math.random().toString(36).slice(2)}`;
}

export type PedagogicalEventType =
  | 'activity_started'
  | 'question_presented'
  | 'answer_correct'
  | 'answer_incorrect'
  | 'retry'
  | 'hint_used'
  | 'exercise_completed'
  | 'session_completed'
  | 'session_abandoned'
  | 'path_step_completed'
  | 'annual_task_submitted';

export interface AnnualTaskResponse {
  readonly outcome: 'correct' | 'review' | 'practiced';
  readonly assisted: boolean;
  readonly firstTry: boolean;
}

export interface PedagogicalEvent {
  readonly type: PedagogicalEventType;
  readonly timestamp?: string;
  readonly schoolLevelId?: SchoolLevelId;
  readonly activityId: ActivityInstanceId;
  readonly toolId?: ToolId;
  readonly mode?: string;
  readonly difficultyId?: string;
  readonly competencyIds?: readonly string[];
  readonly pathId?: string;
  readonly stepId?: string;
  /** Canonical level-independent resource ID (e.g. "alif", "syl:alif:fatha", "lex_...", "num:5"). */
  readonly resourceId?: string;
  readonly contentType?: PedagogicalContentType;
  /** True if the child succeeded on their first attempt at this item. */
  readonly firstTry?: boolean;
  /** True when the event comes from a genuinely measurable exercise (false for free drawing / unverified tracing). */
  readonly measurable?: boolean;
  /** True when failure was technical (mic, quota, offline, network, audio format) — NEVER penalized. */
  readonly technical?: boolean;
  readonly score?: number;
  readonly total?: number;
  readonly durationMs?: number;
  /** Optional idempotency token preventing double-counting on duplicate completions. */
  readonly dedupeKey?: string;
  readonly annualResponse?: AnnualTaskResponse;
}

export interface DifficultyPedagogicalStats {
  readonly sessionsCompleted: number;
  readonly exercisesCompleted: number;
  readonly attemptsCount: number;
  readonly firstTrySuccessCount: number;
  readonly errorsCount: number;
  readonly lastUpdatedAt: string;
}

export interface ActivityPedagogicalStats {
  readonly activityId: ActivityInstanceId;
  readonly toolId?: ToolId;
  readonly mode?: string;
  readonly sessionsStarted: number;
  readonly sessionsCompleted: number;
  readonly sessionsAbandoned: number;
  readonly exercisesPresented: number;
  readonly exercisesCompleted: number;
  readonly measurableExercisesCompleted: number;
  readonly attemptsCount: number;
  readonly firstTrySuccessCount: number;
  readonly multiTrySuccessCount: number;
  readonly errorsCount: number;
  readonly hintsUsedCount: number;
  readonly lastDifficultyId?: string;
  readonly lastUpdatedAt: string;
  readonly competencyIds?: readonly string[];
  readonly byDifficulty?: Readonly<Record<string, DifficultyPedagogicalStats>>;
}

export interface ResourcePedagogicalStats {
  readonly resourceId: string;
  readonly contentType?: PedagogicalContentType;
  readonly exposureCount: number;
  readonly exercisesCompleted: number;
  readonly attemptsCount: number;
  readonly firstTrySuccessCount: number;
  readonly errorsCount: number;
  readonly lastSeenAt: string;
  readonly lastOutcome?: 'success' | 'error' | 'practiced';
}

export interface PathProgressState {
  readonly pathId: string;
  readonly startedAt: string;
  readonly lastActivityAt: string;
  readonly completedAt?: string;
  readonly completedStepIds: readonly string[];
  readonly lastStepId?: string;
}

export interface LevelPedagogicalProgress {
  readonly byActivity: Readonly<Record<string, ActivityPedagogicalStats>>;
  readonly byResource: Readonly<Record<string, ResourcePedagogicalStats>>;
  readonly byPath: Readonly<Record<string, PathProgressState>>;
  readonly byAnnualTask?: Readonly<Record<string, AnnualTaskEvidence>>;
  readonly recentDedupeKeys: readonly string[];
  readonly totalEventsRecorded: number;
  readonly lastEventAt?: string;
}

export interface AnnualTaskEvidence {
  readonly attempts: number;
  readonly correct: number;
  readonly correctWithHelp: number;
  readonly correctFirstTry: number;
  readonly participations: number;
}

export function createEmptyLevelPedagogicalProgress(): LevelPedagogicalProgress {
  return {
    byActivity: {},
    byResource: {},
    byPath: {},
    recentDedupeKeys: [],
    totalEventsRecorded: 0,
  };
}

function normalizePositiveCount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : 0;
}

export function sanitizeLevelPedagogicalProgress(raw: unknown): LevelPedagogicalProgress {
  if (!raw || typeof raw !== 'object') {
    return createEmptyLevelPedagogicalProgress();
  }
  const obj = raw as Record<string, unknown>;

  const byActivity: Record<string, ActivityPedagogicalStats> = {};
  if (obj.byActivity && typeof obj.byActivity === 'object') {
    for (const [actId, val] of Object.entries(obj.byActivity as Record<string, unknown>)) {
      if (!val || typeof val !== 'object') continue;
      const a = val as Record<string, unknown>;
      const byDiff: Record<string, DifficultyPedagogicalStats> = {};
      if (a.byDifficulty && typeof a.byDifficulty === 'object') {
        for (const [diffId, dVal] of Object.entries(a.byDifficulty as Record<string, unknown>)) {
          if (!dVal || typeof dVal !== 'object') continue;
          const d = dVal as Record<string, unknown>;
          byDiff[diffId] = {
            sessionsCompleted: normalizePositiveCount(d.sessionsCompleted),
            exercisesCompleted: normalizePositiveCount(d.exercisesCompleted),
            attemptsCount: normalizePositiveCount(d.attemptsCount),
            firstTrySuccessCount: normalizePositiveCount(d.firstTrySuccessCount),
            errorsCount: normalizePositiveCount(d.errorsCount),
            lastUpdatedAt: typeof d.lastUpdatedAt === 'string' ? d.lastUpdatedAt : '',
          };
        }
      }
      byActivity[actId] = {
        activityId: actId,
        ...(typeof a.toolId === 'string' ? { toolId: a.toolId as ToolId } : {}),
        ...(typeof a.mode === 'string' ? { mode: a.mode } : {}),
        sessionsStarted: normalizePositiveCount(a.sessionsStarted),
        sessionsCompleted: normalizePositiveCount(a.sessionsCompleted),
        sessionsAbandoned: normalizePositiveCount(a.sessionsAbandoned),
        exercisesPresented: normalizePositiveCount(a.exercisesPresented),
        exercisesCompleted: normalizePositiveCount(a.exercisesCompleted),
        measurableExercisesCompleted: normalizePositiveCount(a.measurableExercisesCompleted),
        attemptsCount: normalizePositiveCount(a.attemptsCount),
        firstTrySuccessCount: normalizePositiveCount(a.firstTrySuccessCount),
        multiTrySuccessCount: normalizePositiveCount(a.multiTrySuccessCount),
        errorsCount: normalizePositiveCount(a.errorsCount),
        hintsUsedCount: normalizePositiveCount(a.hintsUsedCount),
        ...(typeof a.lastDifficultyId === 'string' ? { lastDifficultyId: a.lastDifficultyId } : {}),
        lastUpdatedAt: typeof a.lastUpdatedAt === 'string' ? a.lastUpdatedAt : '',
        ...(Array.isArray(a.competencyIds)
          ? { competencyIds: a.competencyIds.filter((c): c is string => typeof c === 'string') }
          : {}),
        ...(Object.keys(byDiff).length > 0 ? { byDifficulty: byDiff } : {}),
      };
    }
  }

  const byResource: Record<string, ResourcePedagogicalStats> = {};
  if (obj.byResource && typeof obj.byResource === 'object') {
    const entries = Object.entries(obj.byResource as Record<string, unknown>);
    const validEntries: ResourcePedagogicalStats[] = [];
    for (const [resId, val] of entries) {
      if (!val || typeof val !== 'object') continue;
      const r = val as Record<string, unknown>;
      validEntries.push({
        resourceId: resId,
        ...(typeof r.contentType === 'string'
          ? { contentType: r.contentType as PedagogicalContentType }
          : {}),
        exposureCount: normalizePositiveCount(r.exposureCount),
        exercisesCompleted: normalizePositiveCount(r.exercisesCompleted),
        attemptsCount: normalizePositiveCount(r.attemptsCount),
        firstTrySuccessCount: normalizePositiveCount(r.firstTrySuccessCount),
        errorsCount: normalizePositiveCount(r.errorsCount),
        lastSeenAt: typeof r.lastSeenAt === 'string' ? r.lastSeenAt : '',
        ...(r.lastOutcome === 'success' || r.lastOutcome === 'error' || r.lastOutcome === 'practiced'
          ? { lastOutcome: r.lastOutcome }
          : {}),
      });
    }
    validEntries
      .sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt))
      .slice(0, MAX_TRACKED_RESOURCES_PER_LEVEL)
      .forEach((entry) => {
        byResource[entry.resourceId] = entry;
      });
  }

  const byPath: Record<string, PathProgressState> = {};
  if (obj.byPath && typeof obj.byPath === 'object') {
    for (const [pathId, val] of Object.entries(obj.byPath as Record<string, unknown>)) {
      if (!val || typeof val !== 'object') continue;
      const p = val as Record<string, unknown>;
      byPath[pathId] = {
        pathId,
        startedAt: typeof p.startedAt === 'string' ? p.startedAt : '',
        lastActivityAt: typeof p.lastActivityAt === 'string' ? p.lastActivityAt : '',
        ...(typeof p.completedAt === 'string' ? { completedAt: p.completedAt } : {}),
        completedStepIds: Array.isArray(p.completedStepIds)
          ? Array.from(new Set(p.completedStepIds.filter((s): s is string => typeof s === 'string')))
          : [],
        ...(typeof p.lastStepId === 'string' ? { lastStepId: p.lastStepId } : {}),
      };
    }
  }

  const recentDedupeKeys = Array.isArray(obj.recentDedupeKeys)
    ? obj.recentDedupeKeys
        .filter((k): k is string => typeof k === 'string')
        .slice(-MAX_RECENT_DEDUPE_KEYS)
    : [];
  const byAnnualTask = readAnnualEvidence(obj.byAnnualTask);

  return {
    byActivity,
    byResource,
    byPath,
    ...(byAnnualTask ? { byAnnualTask } : {}),
    recentDedupeKeys,
    totalEventsRecorded: normalizePositiveCount(obj.totalEventsRecorded),
    ...(typeof obj.lastEventAt === 'string' ? { lastEventAt: obj.lastEventAt } : {}),
  };
}

function readAnnualEvidence(raw: unknown): LevelPedagogicalProgress['byAnnualTask'] {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const entries = Object.entries(raw).flatMap(([id, value]) => {
    if (!ANNUAL_TASK_ID.test(id) || !value || typeof value !== 'object') return [];
    const item = value as Partial<AnnualTaskEvidence>;
    const attempts = normalizePositiveCount(item.attempts);
    const correct = Math.min(attempts, normalizePositiveCount(item.correct));
    const participations = normalizePositiveCount(item.participations);
    if (!attempts && !participations) return [];
    return [[id, {
      attempts,
      correct,
      correctWithHelp: Math.min(correct, normalizePositiveCount(item.correctWithHelp)),
      correctFirstTry: Math.min(correct, normalizePositiveCount(item.correctFirstTry)),
      participations,
    }] as const];
  }).slice(-MAX_TRACKED_ANNUAL_TASKS);
  return entries.length ? Object.fromEntries(entries) : undefined;
}

function pruneResourceMap(
  map: Record<string, ResourcePedagogicalStats>
): Record<string, ResourcePedagogicalStats> {
  const keys = Object.keys(map);
  if (keys.length <= MAX_TRACKED_RESOURCES_PER_LEVEL) return map;
  const sorted = keys
    .map((k) => map[k])
    .sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt))
    .slice(0, MAX_TRACKED_RESOURCES_PER_LEVEL);
  const next: Record<string, ResourcePedagogicalStats> = {};
  for (const item of sorted) next[item.resourceId] = item;
  return next;
}

function isNonMeasurableTool(toolId?: ToolId, mode?: string): boolean {
  if (toolId === 'creative-canvas') return true;
  if (toolId === 'writing-slate' && (mode === 'isolated-trace' || mode === 'practice')) return true;
  return false;
}

export function applyPedagogicalEvent(
  current: LevelPedagogicalProgress | undefined,
  event: PedagogicalEvent,
  options?: { readonly pathRequiredStepIds?: readonly string[] }
): LevelPedagogicalProgress {
  const base = current ?? createEmptyLevelPedagogicalProgress();
  const now = event.timestamp ?? new Date().toISOString();

  // Technical errors (mic, network, offline, quota, format) NEVER penalize pedagogical progression
  if (event.technical && event.type === 'answer_incorrect') {
    return base;
  }

  // Idempotency / anti-double-reward protection
  if (event.dedupeKey && base.recentDedupeKeys.includes(event.dedupeKey)) {
    return base;
  }

  const nextDedupeKeys = event.dedupeKey
    ? [...base.recentDedupeKeys, event.dedupeKey].slice(-MAX_RECENT_DEDUPE_KEYS)
    : base.recentDedupeKeys;

  if (event.type === 'annual_task_submitted') {
    const response = event.annualResponse;
    const id = event.activityId;
    if (!event.dedupeKey || event.technical || !response || !ANNUAL_TASK_ID.test(id)) return base;
    const previous = base.byAnnualTask?.[id];
    const correct = response.outcome === 'correct';
    const practiced = response.outcome === 'practiced';
    const evidence: AnnualTaskEvidence = {
      attempts: (previous?.attempts ?? 0) + (practiced ? 0 : 1),
      correct: (previous?.correct ?? 0) + (correct ? 1 : 0),
      correctWithHelp: (previous?.correctWithHelp ?? 0) + (correct && response.assisted ? 1 : 0),
      correctFirstTry: (previous?.correctFirstTry ?? 0) + (correct && response.firstTry ? 1 : 0),
      participations: (previous?.participations ?? 0) + (practiced ? 1 : 0),
    };
    const entries = Object.entries(base.byAnnualTask ?? {}).filter(([key]) => key !== id);
    entries.push([id, evidence]);
    return {
      ...base,
      byAnnualTask: Object.fromEntries(entries.slice(-MAX_TRACKED_ANNUAL_TASKS)),
      recentDedupeKeys: nextDedupeKeys,
      totalEventsRecorded: base.totalEventsRecorded + 1,
      lastEventAt: now,
    };
  }

  const isMeasurable =
    event.measurable !== undefined
      ? event.measurable
      : !isNonMeasurableTool(event.toolId, event.mode);

  const prevAct: ActivityPedagogicalStats = base.byActivity[event.activityId] ?? {
    activityId: event.activityId,
    ...(event.toolId ? { toolId: event.toolId } : {}),
    ...(event.mode ? { mode: event.mode } : {}),
    sessionsStarted: 0,
    sessionsCompleted: 0,
    sessionsAbandoned: 0,
    exercisesPresented: 0,
    exercisesCompleted: 0,
    measurableExercisesCompleted: 0,
    attemptsCount: 0,
    firstTrySuccessCount: 0,
    multiTrySuccessCount: 0,
    errorsCount: 0,
    hintsUsedCount: 0,
    lastUpdatedAt: now,
  };

  let sessionsStarted = prevAct.sessionsStarted;
  let sessionsCompleted = prevAct.sessionsCompleted;
  let sessionsAbandoned = prevAct.sessionsAbandoned;
  let exercisesPresented = prevAct.exercisesPresented;
  let exercisesCompleted = prevAct.exercisesCompleted;
  let measurableExercisesCompleted = prevAct.measurableExercisesCompleted;
  let attemptsCount = prevAct.attemptsCount;
  let firstTrySuccessCount = prevAct.firstTrySuccessCount;
  let multiTrySuccessCount = prevAct.multiTrySuccessCount;
  let errorsCount = prevAct.errorsCount;
  let hintsUsedCount = prevAct.hintsUsedCount;

  // Per-difficulty delta
  let nextByDiff = prevAct.byDifficulty ? { ...prevAct.byDifficulty } : undefined;
  const diffKey = event.difficultyId?.trim();
  const ensureDiff = () => {
    if (!diffKey) return null;
    if (!nextByDiff) nextByDiff = {};
    if (!nextByDiff[diffKey]) {
      nextByDiff[diffKey] = {
        sessionsCompleted: 0,
        exercisesCompleted: 0,
        attemptsCount: 0,
        firstTrySuccessCount: 0,
        errorsCount: 0,
        lastUpdatedAt: now,
      };
    }
    return nextByDiff[diffKey];
  };

  switch (event.type) {
    case 'activity_started':
      sessionsStarted += 1;
      break;
    case 'question_presented':
      exercisesPresented += 1;
      break;
    case 'answer_correct': {
      const firstTry = event.firstTry !== false;
      if (isMeasurable) {
        attemptsCount += 1;
        if (firstTry) firstTrySuccessCount += 1;
        else multiTrySuccessCount += 1;
      }
      const d = ensureDiff();
      if (d && nextByDiff && diffKey && isMeasurable) {
        nextByDiff[diffKey] = {
          ...d,
          attemptsCount: d.attemptsCount + 1,
          firstTrySuccessCount: d.firstTrySuccessCount + (firstTry ? 1 : 0),
          lastUpdatedAt: now,
        };
      }
      break;
    }
    case 'answer_incorrect': {
      if (isMeasurable) {
        attemptsCount += 1;
        errorsCount += 1;
      }
      const d = ensureDiff();
      if (d && nextByDiff && diffKey && isMeasurable) {
        nextByDiff[diffKey] = {
          ...d,
          attemptsCount: d.attemptsCount + 1,
          errorsCount: d.errorsCount + 1,
          lastUpdatedAt: now,
        };
      }
      break;
    }
    case 'retry':
      break;
    case 'hint_used':
      hintsUsedCount += 1;
      break;
    case 'exercise_completed': {
      exercisesCompleted += 1;
      if (isMeasurable) measurableExercisesCompleted += 1;
      const d = ensureDiff();
      if (d && nextByDiff && diffKey) {
        nextByDiff[diffKey] = {
          ...d,
          exercisesCompleted: d.exercisesCompleted + 1,
          lastUpdatedAt: now,
        };
      }
      break;
    }
    case 'session_completed': {
      sessionsCompleted += 1;
      const d = ensureDiff();
      if (d && nextByDiff && diffKey) {
        nextByDiff[diffKey] = {
          ...d,
          sessionsCompleted: d.sessionsCompleted + 1,
          lastUpdatedAt: now,
        };
      }
      break;
    }
    case 'session_abandoned':
      sessionsAbandoned += 1;
      break;
    case 'path_step_completed':
      break;
  }

  const mergedCompIds = event.competencyIds
    ? Array.from(new Set([...(prevAct.competencyIds ?? []), ...event.competencyIds]))
    : prevAct.competencyIds;

  const nextAct: ActivityPedagogicalStats = {
    ...prevAct,
    ...(event.toolId ? { toolId: event.toolId } : {}),
    ...(event.mode ? { mode: event.mode } : {}),
    sessionsStarted,
    sessionsCompleted,
    sessionsAbandoned,
    exercisesPresented,
    exercisesCompleted,
    measurableExercisesCompleted,
    attemptsCount,
    firstTrySuccessCount,
    multiTrySuccessCount,
    errorsCount,
    hintsUsedCount,
    ...(diffKey ? { lastDifficultyId: diffKey } : {}),
    lastUpdatedAt: now,
    ...(mergedCompIds && mergedCompIds.length > 0 ? { competencyIds: mergedCompIds } : {}),
    ...(nextByDiff ? { byDifficulty: nextByDiff } : {}),
  };

  let nextByResource = base.byResource;
  if (event.resourceId && event.resourceId.trim().length > 0) {
    const resId = event.resourceId.trim();
    const prevRes: ResourcePedagogicalStats = base.byResource[resId] ?? {
      resourceId: resId,
      ...(event.contentType ? { contentType: event.contentType } : {}),
      exposureCount: 0,
      exercisesCompleted: 0,
      attemptsCount: 0,
      firstTrySuccessCount: 0,
      errorsCount: 0,
      lastSeenAt: now,
    };

    let exposureCount = prevRes.exposureCount;
    let resCompleted = prevRes.exercisesCompleted;
    let resAttempts = prevRes.attemptsCount;
    let resFirstTry = prevRes.firstTrySuccessCount;
    let resErrors = prevRes.errorsCount;
    let lastOutcome = prevRes.lastOutcome;

    if (event.type === 'question_presented' || event.type === 'activity_started') {
      exposureCount += 1;
    } else if (event.type === 'exercise_completed') {
      resCompleted += 1;
      exposureCount = Math.max(exposureCount, 1);
      if (!isMeasurable && !lastOutcome) lastOutcome = 'practiced';
    } else if (event.type === 'answer_correct') {
      exposureCount = Math.max(exposureCount, 1);
      if (isMeasurable) {
        resAttempts += 1;
        if (event.firstTry !== false) resFirstTry += 1;
        lastOutcome = 'success';
      } else {
        lastOutcome = 'practiced';
      }
    } else if (event.type === 'answer_incorrect' && isMeasurable) {
      exposureCount = Math.max(exposureCount, 1);
      resAttempts += 1;
      resErrors += 1;
      lastOutcome = 'error';
    }

    nextByResource = pruneResourceMap({
      ...base.byResource,
      [resId]: {
        ...prevRes,
        ...(event.contentType ? { contentType: event.contentType } : {}),
        exposureCount,
        exercisesCompleted: resCompleted,
        attemptsCount: resAttempts,
        firstTrySuccessCount: resFirstTry,
        errorsCount: resErrors,
        lastSeenAt: now,
        ...(lastOutcome ? { lastOutcome } : {}),
      },
    });
  }

  let nextByPath = base.byPath;
  if (event.pathId && event.pathId.trim().length > 0) {
    const pathId = event.pathId.trim();
    const prevPath: PathProgressState = base.byPath[pathId] ?? {
      pathId,
      startedAt: now,
      lastActivityAt: now,
      completedStepIds: [],
    };
    const nextCompletedStepIds =
      event.type === 'path_step_completed' && event.stepId
        ? Array.from(new Set([...prevPath.completedStepIds, event.stepId]))
        : prevPath.completedStepIds;

    const reqIds = options?.pathRequiredStepIds;
    const isNowComplete =
      Boolean(reqIds && reqIds.length > 0 && reqIds.every((id) => nextCompletedStepIds.includes(id)));

    nextByPath = {
      ...base.byPath,
      [pathId]: {
        ...prevPath,
        lastActivityAt: now,
        completedStepIds: nextCompletedStepIds,
        ...(event.stepId ? { lastStepId: event.stepId } : {}),
        ...(isNowComplete && !prevPath.completedAt ? { completedAt: now } : {}),
      },
    };
  }

  return {
    ...base,
    byActivity: {
      ...base.byActivity,
      [event.activityId]: nextAct,
    },
    byResource: nextByResource,
    byPath: nextByPath,
    recentDedupeKeys: nextDedupeKeys,
    totalEventsRecorded: base.totalEventsRecorded + 1,
    lastEventAt: now,
  };
}

// ============================================================================
// Honest Competency Progress Evaluation
// ============================================================================

export type CompetencyProgressStatus =
  | 'not_started'
  | 'discovering'
  | 'in_progress'
  | 'to_consolidate'
  | 'mastered'
  | 'not_evaluated';

export interface CompetencyProgressReport {
  readonly competencyId: string;
  readonly labelFr: string;
  readonly objectiveId?: string;
  readonly implemented: boolean;
  readonly status: CompetencyProgressStatus;
  readonly activityIds: readonly string[];
  readonly sessionsStarted: number;
  readonly sessionsCompleted: number;
  readonly exercisesCompleted: number;
  readonly measurableExercisesCompleted: number;
  readonly attemptsCount: number;
  readonly firstTrySuccessCount: number;
  readonly errorsCount: number;
  readonly successRate: number | null;
  readonly firstTryRate: number | null;
  readonly isMeasurable: boolean;
  readonly hasCriteria: boolean;
  readonly criteria?: CompetencyMasteryCriteria;
  readonly reasonFr: string;
}

export function computeCompetencyProgressReport(
  curriculum: ValidatedCurriculum,
  pedagogicalProgress?: LevelPedagogicalProgress | null
): readonly CompetencyProgressReport[] {
  const competencies = curriculum.competencies ?? [];
  const progress = pedagogicalProgress ?? createEmptyLevelPedagogicalProgress();
  const tasksByCompetency = new Map<string, ReturnType<typeof annualTasks>[number][]>();
  if (curriculum.annualPlan) for (const task of annualTasks(curriculum.annualPlan)) {
    const relevant = tasksByCompetency.get(task.competencyId) ?? [];
    relevant.push(task);
    tasksByCompetency.set(task.competencyId, relevant);
  }

  return competencies.map((comp) => {
    let sessionsStarted = 0;
    let sessionsCompleted = 0;
    let exercisesCompleted = 0;
    let measurableExercisesCompleted = 0;
    let attemptsCount = 0;
    let firstTrySuccessCount = 0;
    let multiTrySuccessCount = 0;
    let errorsCount = 0;

    for (const actId of comp.activityIds) {
      const stats = progress.byActivity[actId];
      if (!stats) continue;
      sessionsStarted += stats.sessionsStarted;
      sessionsCompleted += stats.sessionsCompleted;
      exercisesCompleted += stats.exercisesCompleted;
      measurableExercisesCompleted += stats.measurableExercisesCompleted;
      attemptsCount += stats.attemptsCount;
      firstTrySuccessCount += stats.firstTrySuccessCount;
      multiTrySuccessCount += stats.multiTrySuccessCount;
      errorsCount += stats.errorsCount;
    }

    const tasks = tasksByCompetency.get(comp.id);
    let autonomousItems = 0;
    let autonomousTransfer = false;
    let assistedCorrect = 0;
    let annualParticipations = 0;
    for (const task of tasks ?? []) {
      const evidence = progress.byAnnualTask?.[task.id];
      if (!evidence?.attempts && !evidence?.participations) continue;
      annualParticipations += evidence.participations;
      attemptsCount += evidence.attempts;
      errorsCount += evidence.attempts - evidence.correct;
      firstTrySuccessCount += evidence.correctFirstTry;
      multiTrySuccessCount += evidence.correct - evidence.correctFirstTry;
      assistedCorrect += evidence.correctWithHelp;
      if (evidence.correct > evidence.correctWithHelp) {
        autonomousItems += 1;
        if (task.evidenceRole === 'transfer') autonomousTransfer = true;
      }
    }
    const totalCorrect = firstTrySuccessCount + multiTrySuccessCount;
    const successRate = attemptsCount > 0 ? totalCorrect / attemptsCount : null;
    const firstTryRate = attemptsCount > 0 ? firstTrySuccessCount / attemptsCount : null;
    const isMeasurable = attemptsCount > 0;
    const hasCriteria = Boolean(comp.masteryCriteria || tasks?.some((task) => task.evidenceRole === 'transfer'));

    let status: CompetencyProgressStatus;
    let reasonFr: string;

    if (!comp.implemented) {
      status = 'not_evaluated';
      reasonFr = 'Compétence prévue au programme, non encore prise en charge par les outils actifs.';
    } else if (tasks && isMeasurable) {
      status = autonomousItems >= 2 && autonomousTransfer ? 'mastered' : totalCorrect > 0 ? 'in_progress' : 'to_consolidate';
      reasonFr = `${totalCorrect}/${attemptsCount} réponses réussies. ${autonomousItems} tâches annuelles réussies sans aide, ${assistedCorrect} réponses avec aide.`;
      reasonFr += status === 'mastered'
        ? ' Maîtrise confirmée sur une nouvelle situation.'
        : ' Reprendre la compétence sur un autre exemple sans aide.';
    } else if (tasks) {
      status = 'not_evaluated';
      reasonFr = annualParticipations > 0 || exercisesCompleted > 0 || sessionsCompleted > 0
        ? 'Participation enregistrée. Une observation ou une réponse corrigée est encore nécessaire.'
        : 'Aucune preuve évaluée pour cette compétence.';
    } else if (
      sessionsStarted === 0 &&
      sessionsCompleted === 0 &&
      exercisesCompleted === 0 &&
      attemptsCount === 0
    ) {
      status = hasCriteria ? 'not_started' : 'not_evaluated';
      reasonFr = hasCriteria
        ? 'Aucune activité commencée pour cette compétence.'
        : 'Aucune activité enregistrée et critères de maîtrise non définis dans le programme.';
    } else if (!comp.masteryCriteria) {
      // Honest reporting without invented mastery thresholds
      status = 'not_evaluated';
      reasonFr = isMeasurable
        ? `Faits observés uniquement (${totalCorrect}/${attemptsCount} réponses réussies) — aucun seuil de maîtrise déclaré.`
        : `Participation libre observée (${sessionsCompleted || exercisesCompleted} activité(s)) sans évaluation chiffrée.`;
    } else {
      const criteria = comp.masteryCriteria;
      const requiresMeasurable = criteria.requiresMeasurableEvaluation ?? true;

      if (!isMeasurable && requiresMeasurable) {
        status = 'discovering';
        reasonFr =
          'Pratique libre ou tracé guidé observé (sans évaluation chiffrée automatique requise pour la maîtrise).';
      } else {
        const minSessions = criteria.minSessions ?? 1;
        const minExercises = criteria.minExercises ?? 1;
        const minSuccessRate = criteria.minSuccessRate ?? 0.8;
        const minFirstTryRate = criteria.minFirstTryRate ?? 0;

        const meetsSessions = sessionsCompleted >= minSessions;
        const meetsExercises =
          (requiresMeasurable ? measurableExercisesCompleted : exercisesCompleted) >= minExercises;
        const meetsSuccess =
          !requiresMeasurable || (successRate !== null && successRate >= minSuccessRate);
        const meetsFirstTry =
          !requiresMeasurable || (firstTryRate !== null && firstTryRate >= minFirstTryRate);

        if (meetsSessions && meetsExercises && meetsSuccess && meetsFirstTry) {
          status = 'mastered';
          reasonFr =
            successRate !== null
              ? `Critères atteints (${Math.round(successRate * 100)}% de réussite sur ${attemptsCount} essais).`
              : 'Critères d’achèvement atteints.';
        } else if (
          isMeasurable &&
          successRate !== null &&
          successRate < Math.max(0.5, minSuccessRate - 0.15)
        ) {
          status = 'to_consolidate';
          reasonFr = `À consolider (${Math.round(successRate * 100)}% de réussite, objectif ${Math.round(minSuccessRate * 100)}%).`;
        } else {
          status = 'in_progress';
          reasonFr =
            successRate !== null
              ? `En cours (${sessionsCompleted}/${minSessions} séances, ${Math.round(successRate * 100)}% de réussite).`
              : `En cours (${sessionsCompleted}/${minSessions} séances).`;
        }
      }
    }

    return {
      competencyId: comp.id,
      labelFr: comp.labelFr,
      ...(comp.objectiveId ? { objectiveId: comp.objectiveId } : {}),
      implemented: comp.implemented,
      status,
      activityIds: comp.activityIds,
      sessionsStarted,
      sessionsCompleted,
      exercisesCompleted,
      measurableExercisesCompleted,
      attemptsCount,
      firstTrySuccessCount,
      errorsCount,
      successRate,
      firstTryRate,
      isMeasurable,
      hasCriteria,
      ...(comp.masteryCriteria ? { criteria: comp.masteryCriteria } : {}),
      reasonFr,
    };
  });
}

export function getStatusLabelFr(status: CompetencyProgressStatus): string {
  switch (status) {
    case 'not_started':
      return 'Non commencée';
    case 'discovering':
      return 'Découverte';
    case 'in_progress':
      return 'En cours';
    case 'to_consolidate':
      return 'À consolider';
    case 'mastered':
      return 'Maîtrisée';
    case 'not_evaluated':
      return 'Non évaluée';
  }
}

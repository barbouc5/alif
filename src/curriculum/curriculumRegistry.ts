import {
  discoverDefaultCurricula,
  type CurriculumDiscoveryResult,
} from './curriculumDiscovery';
import { isSchoolLevelId, validateCurriculum } from './curriculumValidator';
import { normalizeActivityToolBinding, type ToolId } from './toolRegistry';
import {
  ActivityConfig,
  ActivityDifficultyConfig,
  ActivityInstanceId,
  CURRICULUM_SCHEMA_VERSION,
  CurriculumFallbackReason,
  CurriculumMetadata,
  CurriculumRegistryEntry,
  CurriculumResolutionResult,
  CurriculumStatus,
  CurriculumValidationIssue,
  KNOWN_SCHOOL_LEVEL_IDS,
  SchoolLevelId,
  ValidatedCurriculum,
} from './types';

export const DEFAULT_SCHOOL_LEVEL_ID: SchoolLevelId = '1P';

/**
 * Minimal structural emergency shell used ONLY if the registered 1P JSON curriculum
 * itself fails validation at runtime (prevented in normal builds by `verify:curriculum`).
 *
 * Intentionally declares ZERO pedagogical activities or difficulties so `1p/curriculum.json`
 * remains the sole source of truth with zero duplicated pedagogical data in TypeScript.
 */
const SAFE_FALLBACK_1P_CURRICULUM: ValidatedCurriculum = {
  schemaVersion: CURRICULUM_SCHEMA_VERSION,
  metadata: {
    id: '1P',
    code: '1P',
    labelFr: 'Primaire 1P',
    labelAr: 'السنة الأولى ابتدائي',
    ageRangeFr: '5 – 6 ans',
    descriptionFr: 'Mode secours structurel 1P (configuration JSON invalide ou absente).',
    status: 'active',
  },
  activities: [],
};

export interface CurriculumSourceMap {
  readonly [levelId: string]: unknown;
}

interface InternalRegistryRecord {
  readonly levelId: SchoolLevelId;
  readonly valid: boolean;
  readonly curriculum: ValidatedCurriculum | null;
  readonly issues: readonly CurriculumValidationIssue[];
}

export interface CurriculumManager {
  getDefaultLevelId(): SchoolLevelId;
  listCurricula(): readonly CurriculumRegistryEntry[];
  getActiveCurricula(): readonly ValidatedCurriculum[];
  hasCurriculum(levelId: string): boolean;
  resolveCurriculum(levelId?: string): CurriculumResolutionResult;
  getActiveCurriculum(): ValidatedCurriculum;
  getMetadata(levelId?: string): CurriculumMetadata;
  getActivityConfig(activityId: ActivityInstanceId, levelId?: string): ActivityConfig | null;
  getActivitiesByTool(toolId: ToolId, levelId?: string): readonly ActivityConfig[];
  getActivityToolBinding(
    activityId: ActivityInstanceId,
    levelId?: string
  ): { readonly toolId: ToolId; readonly mode: string } | null;
  getEnabledActivities(levelId?: string): readonly ActivityConfig[];
  getActivityDifficulty(
    activityId: ActivityInstanceId,
    difficultyId?: string,
    levelId?: string
  ): ActivityDifficultyConfig | null;
}

/**
 * Automatically discovered local curriculum JSON files under `src/curriculum/levels/*\/curriculum.json`.
 * - Bundled eagerly by Vite (`import.meta.glob`) in browser builds (zero network requests).
 * - Scanned synchronously from disk in Node/tsx tests and pre-build CLI verification.
 * Adding a new valid `src/curriculum/levels/<level>/curriculum.json` requires ZERO edits to this file.
 */
export const DEFAULT_CURRICULUM_DISCOVERY: CurriculumDiscoveryResult = discoverDefaultCurricula();

if (DEFAULT_CURRICULUM_DISCOVERY.issues.length > 0) {
  for (const issue of DEFAULT_CURRICULUM_DISCOVERY.issues) {
    console.error(
      `[AlifCurriculum][discovery] ${issue.code} (${issue.sourcePath}) : ${issue.message}`
    );
  }
}

export const DEFAULT_CURRICULUM_SOURCES: CurriculumSourceMap =
  DEFAULT_CURRICULUM_DISCOVERY.sources;

function formatIssuesForDiagnostic(issues: readonly CurriculumValidationIssue[]): string {
  if (issues.length === 0) return 'none';
  return issues.map((i) => `${i.code}@${i.path}: ${i.message}`).join(' | ');
}

function logCurriculumDiagnostic(
  level: 'warn' | 'error',
  message: string,
  details?: {
    requestedLevelId?: string;
    resolvedLevelId?: SchoolLevelId;
    fallbackReason?: CurriculumFallbackReason;
    issues?: readonly CurriculumValidationIssue[];
  }
): void {
  const parts = [`[AlifCurriculum] ${message}`];
  if (details?.requestedLevelId !== undefined) {
    parts.push(`requested=${details.requestedLevelId}`);
  }
  if (details?.resolvedLevelId !== undefined) {
    parts.push(`resolved=${details.resolvedLevelId}`);
  }
  if (details?.fallbackReason !== undefined) {
    parts.push(`reason=${details.fallbackReason}`);
  }
  if (details?.issues && details.issues.length > 0) {
    parts.push(`issues=[${formatIssuesForDiagnostic(details.issues)}]`);
  }
  const line = parts.join(' · ');
  if (level === 'error') {
    console.error(line);
  } else {
    console.warn(line);
  }
}

/**
 * Creates a pure, deterministic curriculum manager from local static sources.
 * Validates every registered curriculum upfront, emits explicit `[AlifCurriculum]` diagnostics
 * on any invalid or fallback resolution, and guarantees crash-safe behavior.
 */
export function createCurriculumManager(
  sources: CurriculumSourceMap = DEFAULT_CURRICULUM_SOURCES
): CurriculumManager {
  const records = new Map<SchoolLevelId, InternalRegistryRecord>();

  for (const [rawKey, rawPayload] of Object.entries(sources)) {
    if (!isSchoolLevelId(rawKey)) {
      logCurriculumDiagnostic(
        'error',
        `Clé de registre scolaire inconnue ignorée : "${rawKey}"`
      );
      continue;
    }

    const validation = validateCurriculum(rawPayload);
    if (!validation.valid) {
      records.set(rawKey, {
        levelId: rawKey,
        valid: false,
        curriculum: null,
        issues: validation.issues,
      });
      logCurriculumDiagnostic('error', `Programme pédagogique "${rawKey}" invalide`, {
        requestedLevelId: rawKey,
        fallbackReason: 'INVALID_CURRICULUM',
        issues: validation.issues,
      });
      continue;
    }

    if (validation.curriculum.metadata.id !== rawKey) {
      const mismatchIssues: readonly CurriculumValidationIssue[] = [
        {
          code: 'INVALID_LEVEL_ID',
          path: '$.metadata.id',
          message: `Registry key "${rawKey}" does not match metadata.id "${validation.curriculum.metadata.id}".`,
        },
      ];
      records.set(rawKey, {
        levelId: rawKey,
        valid: false,
        curriculum: null,
        issues: mismatchIssues,
      });
      logCurriculumDiagnostic('error', `Incohérence d'identifiant pour le programme "${rawKey}"`, {
        requestedLevelId: rawKey,
        fallbackReason: 'INVALID_CURRICULUM',
        issues: mismatchIssues,
      });
      continue;
    }

    records.set(rawKey, {
      levelId: rawKey,
      valid: true,
      curriculum: validation.curriculum,
      issues: [],
    });
  }

  function getSafeDefaultCurriculum(): {
    curriculum: ValidatedCurriculum;
    isEmergencyShell: boolean;
  } {
    const defaultRec = records.get(DEFAULT_SCHOOL_LEVEL_ID);
    if (
      defaultRec?.valid &&
      defaultRec.curriculum &&
      defaultRec.curriculum.metadata.status === 'active'
    ) {
      return { curriculum: defaultRec.curriculum, isEmergencyShell: false };
    }
    return { curriculum: SAFE_FALLBACK_1P_CURRICULUM, isEmergencyShell: true };
  }

  function resolveCurriculum(levelId: string = DEFAULT_SCHOOL_LEVEL_ID): CurriculumResolutionResult {
    const { curriculum: fallbackCurriculum, isEmergencyShell } = getSafeDefaultCurriculum();

    if (!isSchoolLevelId(levelId) || !records.has(levelId)) {
      const issues: readonly CurriculumValidationIssue[] = [
        {
          code: 'INVALID_LEVEL_ID',
          path: '$.levelId',
          message: `Requested curriculum "${levelId}" is not registered.`,
        },
      ];
      logCurriculumDiagnostic(
        isEmergencyShell ? 'error' : 'warn',
        isEmergencyShell
          ? 'Programme demandé inconnu et programme 1P invalide : activation du secours structurel minimal (0 activité)'
          : 'Programme demandé inconnu : bascule sur le programme 1P validé',
        {
          requestedLevelId: levelId,
          resolvedLevelId: fallbackCurriculum.metadata.id,
          fallbackReason: 'UNKNOWN_LEVEL',
          issues,
        }
      );
      return {
        requestedLevelId: levelId,
        resolvedLevelId: fallbackCurriculum.metadata.id,
        curriculum: fallbackCurriculum,
        usedFallback: true,
        fallbackReason: 'UNKNOWN_LEVEL',
        issues,
      };
    }

    const record = records.get(levelId)!;

    if (!record.valid || !record.curriculum) {
      logCurriculumDiagnostic(
        'error',
        isEmergencyShell
          ? 'Programme 1P invalide : activation du secours structurel minimal (aucune activité résoluble depuis le JSON)'
          : 'Programme demandé invalide : bascule sur le programme 1P validé',
        {
          requestedLevelId: levelId,
          resolvedLevelId: fallbackCurriculum.metadata.id,
          fallbackReason: 'INVALID_CURRICULUM',
          issues: record.issues,
        }
      );
      return {
        requestedLevelId: levelId,
        resolvedLevelId: fallbackCurriculum.metadata.id,
        curriculum: fallbackCurriculum,
        usedFallback: true,
        fallbackReason: 'INVALID_CURRICULUM',
        issues: record.issues,
      };
    }

    if (record.curriculum.metadata.status !== 'active') {
      const issues: readonly CurriculumValidationIssue[] = [
        {
          code: 'INVALID_STATUS',
          path: '$.metadata.status',
          message: `Curriculum "${levelId}" has status "${record.curriculum.metadata.status}" and is not selectable.`,
        },
      ];
      logCurriculumDiagnostic(
        isEmergencyShell ? 'error' : 'warn',
        'Programme demandé non disponible : bascule sur le programme 1P validé',
        {
          requestedLevelId: levelId,
          resolvedLevelId: fallbackCurriculum.metadata.id,
          fallbackReason: 'UNAVAILABLE_LEVEL',
          issues,
        }
      );
      return {
        requestedLevelId: levelId,
        resolvedLevelId: fallbackCurriculum.metadata.id,
        curriculum: fallbackCurriculum,
        usedFallback: true,
        fallbackReason: 'UNAVAILABLE_LEVEL',
        issues,
      };
    }

    return {
      requestedLevelId: levelId,
      resolvedLevelId: record.curriculum.metadata.id,
      curriculum: record.curriculum,
      usedFallback: false,
      issues: [],
    };
  }

  function getActiveCurriculum(): ValidatedCurriculum {
    return resolveCurriculum(DEFAULT_SCHOOL_LEVEL_ID).curriculum;
  }

  function listCurricula(): readonly CurriculumRegistryEntry[] {
    return Array.from(records.values()).map((rec) => ({
      levelId: rec.levelId,
      valid: rec.valid,
      status: rec.curriculum ? rec.curriculum.metadata.status : 'invalid',
      metadata: rec.curriculum ? rec.curriculum.metadata : null,
      issues: rec.issues,
    }));
  }

  function getActiveCurricula(): readonly ValidatedCurriculum[] {
    const active: ValidatedCurriculum[] = [];
    for (const rec of records.values()) {
      if (rec.valid && rec.curriculum && rec.curriculum.metadata.status === 'active') {
        active.push(rec.curriculum);
      }
    }
    return active;
  }

  function hasCurriculum(levelId: string): boolean {
    if (!isSchoolLevelId(levelId)) return false;
    const rec = records.get(levelId);
    return Boolean(rec?.valid && rec.curriculum && rec.curriculum.metadata.status === 'active');
  }

  function getMetadata(levelId?: string): CurriculumMetadata {
    return resolveCurriculum(levelId).curriculum.metadata;
  }

  function getActivityConfig(
    activityId: ActivityInstanceId,
    levelId?: string
  ): ActivityConfig | null {
    const resolution = resolveCurriculum(levelId);
    const found = resolution.curriculum.activities.find((a) => a.id === activityId) ?? null;
    if (!found && resolution.usedFallback && resolution.curriculum.activities.length === 0) {
      logCurriculumDiagnostic(
        'error',
        `Impossible de résoudre l'activité "${activityId}" : le gestionnaire est en mode secours structurel minimal`,
        {
          requestedLevelId: resolution.requestedLevelId,
          resolvedLevelId: resolution.resolvedLevelId,
          fallbackReason: resolution.fallbackReason,
        }
      );
    }
    return found;
  }

  function getActivitiesByTool(toolId: ToolId, levelId?: string): readonly ActivityConfig[] {
    const curriculum = resolveCurriculum(levelId).curriculum;
    return curriculum.activities.filter((act) => {
      const binding = normalizeActivityToolBinding(act);
      return binding.valid && binding.toolId === toolId;
    });
  }

  function getActivityToolBinding(
    activityId: ActivityInstanceId,
    levelId?: string
  ): { readonly toolId: ToolId; readonly mode: string } | null {
    const act = getActivityConfig(activityId, levelId);
    if (!act) return null;
    const binding = normalizeActivityToolBinding(act);
    return binding.valid ? { toolId: binding.toolId, mode: binding.mode } : null;
  }

  function getEnabledActivities(levelId?: string): readonly ActivityConfig[] {
    const curriculum = resolveCurriculum(levelId).curriculum;
    return curriculum.activities.filter((a) => a.enabled);
  }

  function getActivityDifficulty(
    activityId: ActivityInstanceId,
    difficultyId?: string,
    levelId?: string
  ): ActivityDifficultyConfig | null {
    const activity = getActivityConfig(activityId, levelId);
    if (!activity || activity.difficulties.length === 0) return null;

    if (difficultyId) {
      const exact = activity.difficulties.find((d) => d.id === difficultyId);
      if (exact) return exact;
    }

    if (activity.defaultDifficultyId) {
      const def = activity.difficulties.find((d) => d.id === activity.defaultDifficultyId);
      if (def) return def;
    }

    return activity.difficulties[0] ?? null;
  }

  return {
    getDefaultLevelId: () => DEFAULT_SCHOOL_LEVEL_ID,
    listCurricula,
    getActiveCurricula,
    hasCurriculum,
    resolveCurriculum,
    getActiveCurriculum,
    getMetadata,
    getActivityConfig,
    getActivitiesByTool,
    getActivityToolBinding,
    getEnabledActivities,
    getActivityDifficulty,
  };
}

export interface SchoolLevelOption {
  readonly levelId: SchoolLevelId;
  readonly code: string;
  readonly labelFr: string;
  readonly ageRangeFr: string | null;
  readonly status: CurriculumStatus | 'invalid';
  readonly selectable: boolean;
}

/**
 * Builds the ordered list of all known primary school levels (1P..8P) strictly
 * from the registered curricula entries — zero hardcoded selectable levels.
 * A level becomes selectable automatically as soon as a valid active curriculum
 * is registered for it.
 */
export function buildSchoolLevelOptions(
  entries: readonly CurriculumRegistryEntry[]
): readonly SchoolLevelOption[] {
  const byId = new Map<SchoolLevelId, CurriculumRegistryEntry>();
  for (const entry of entries) {
    byId.set(entry.levelId, entry);
  }

  return KNOWN_SCHOOL_LEVEL_IDS.map((levelId) => {
    const entry = byId.get(levelId);
    if (!entry) {
      return {
        levelId,
        code: levelId,
        labelFr: `Primaire ${levelId}`,
        ageRangeFr: null,
        status: 'coming-soon',
        selectable: false,
      };
    }

    const selectable = Boolean(entry.valid && entry.metadata && entry.status === 'active');
    return {
      levelId,
      code: entry.metadata?.code ?? levelId,
      labelFr: entry.metadata?.labelFr ?? `Primaire ${levelId}`,
      ageRangeFr: entry.metadata?.ageRangeFr ?? null,
      status: entry.valid ? entry.status : 'invalid',
      selectable,
    };
  });
}

/**
 * Default application-wide curriculum manager (1P active, zero network I/O).
 */
export const curriculumManager: CurriculumManager = createCurriculumManager();

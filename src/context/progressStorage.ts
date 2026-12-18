import {
  DEFAULT_NUMBER_LEVEL,
  NumberLevelId,
  isValidNumberLevelId,
} from '../data/arabicNumbersCurriculum';
import {
  CurriculumManager,
  DEFAULT_SCHOOL_LEVEL_ID,
  curriculumManager,
} from '../curriculum/curriculumRegistry';
import { isSchoolLevelId } from '../curriculum/curriculumValidator';
import { MAX_ANNUAL_WRITING_LENGTH } from '../curriculum/annualPlan';
import {
  applyPedagogicalEvent,
  createEmptyLevelPedagogicalProgress,
  sanitizeLevelPedagogicalProgress,
  type LevelPedagogicalProgress,
  type PedagogicalEvent,
} from '../curriculum/progressionService';
import { SchoolLevelId } from '../curriculum/types';
import { readSupervisorPreferences, type SupervisorPreference, type SupervisorPreferences } from './supervisorPreferences';

export const PROGRESS_STORAGE_KEY_V1 = 'alif_compagnie_progress_v1';
export const PROGRESS_STORAGE_KEY_V2 = 'alif_compagnie_progress_v2';
export const PROGRESS_SCHEMA_VERSION = 2 as const;

// Include short-answer drafts without displacing the existing long productions.
const MAX_ANNUAL_WRITING_TASKS = 128;
const ANNUAL_WRITING_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

export interface AnnualWritingVersions {
  readonly draft: string;
  readonly revision?: string;
}

export const DEFAULT_GLOBAL_STARS = 6;
export const DEFAULT_GLOBAL_STREAK = 1;
export const DEFAULT_COMPANION_ID = 'stk_fennec';
export const DEFAULT_1P_MASTERED_LETTERS: readonly string[] = ['alif'];

/**
 * Minimal storage interface allowing deterministic unit tests
 * (including read/write failures, quota errors, and unavailable storage).
 */
export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

/**
 * Difficulty identifier for the Numbers activity inside v2 level progress.
 * Accepts legacy 1P identifiers ('level-10' | 'level-20') as well as future
 * curriculum-declared difficulty IDs without requiring a v3 schema migration.
 */
export type NumbersDifficultyId = NumberLevelId | (string & {});

const SAFE_NUMBERS_DIFFICULTY_ID_RE = /^[a-z0-9][a-z0-9_-]{0,47}$/i;

export function isValidNumbersDifficultyId(value: unknown): value is NumbersDifficultyId {
  return (
    typeof value === 'string' &&
    value.trim() === value &&
    SAFE_NUMBERS_DIFFICULTY_ID_RE.test(value)
  );
}

/**
 * Pedagogical progress scoped to a single school level (e.g. 1P, 2P...).
 */
export interface LevelProgress {
  masteredLetterIds: string[];
  numbersLevel: NumbersDifficultyId;
  pedagogical?: LevelPedagogicalProgress;
  annualLearning?: Readonly<Record<string, { readonly stepId: string; readonly finished?: true }>>;
  annualWriting?: Readonly<Record<string, AnnualWritingVersions>>;
}

/**
 * Versioned v2 persisted progress structure stored under `alif_compagnie_progress_v2`.
 * Separates global preferences/rewards from per-level pedagogical progress.
 */
export interface StoredProgressV2 {
  schemaVersion: typeof PROGRESS_SCHEMA_VERSION;
  resetId?: string;
  schoolLevelId: SchoolLevelId;
  stars: number;
  totalEarnedStars: number;
  streak: number;
  unlockedStickerIds: string[];
  activeCompanionId: string;
  gamesPlayed: number;
  soundEnabled: boolean;
  supervisor?: Partial<SupervisorPreferences>;
  uiLocaleId?: string;
  byLevel: Partial<Record<SchoolLevelId, LevelProgress>>;
  /**
   * Preserves unexpected historical properties found in v1 during non-destructive migration.
   * Never populated unless v1 contained extra keys outside the known v1 schema.
   */
  legacyExtraFields?: Record<string, unknown>;
}

/**
 * Public flattened view consumed by all existing Alif activities and views.
 * `masteredLetterIds` and `numbersLevel` are projected from the active school level.
 */
export interface PlayerProgress {
  schoolLevelId: SchoolLevelId;
  stars: number;
  totalEarnedStars: number;
  streak: number;
  masteredLetterIds: string[];
  unlockedStickerIds: string[];
  activeCompanionId: string;
  gamesPlayed: number;
  soundEnabled: boolean;
  numbersLevel: NumbersDifficultyId;
}

export type ProgressLoadStatus =
  | 'fresh-install'
  | 'loaded-v2'
  | 'migrated-from-v1'
  | 'error-storage-unavailable'
  | 'error-storage-read'
  | 'error-corrupt-v2'
  | 'error-unsupported-schema'
  | 'error-corrupt-v1'
  | 'error-migration-write';

export interface ProgressLoadResult {
  readonly status: ProgressLoadStatus;
  readonly stored: StoredProgressV2;
  readonly activeSchoolLevelId: SchoolLevelId;
  readonly usedLevelFallback: boolean;
  /**
   * When true, startup encountered unreadable/corrupt/unsupported storage or a failed migration write.
   * ProgressProvider MUST NOT overwrite stored keys automatically on mount (zero silent reset).
   */
  readonly preserveStorageOnMount: boolean;
  readonly v1BackupPresent: boolean;
  readonly diagnosticCode?: string;
}

export type StoredProgressV2ValidationResult =
  | { readonly valid: true; readonly data: StoredProgressV2 }
  | {
      readonly valid: false;
      readonly code: 'INVALID_STRUCTURE' | 'UNSUPPORTED_SCHEMA_VERSION';
      readonly reason: string;
    };

export type MigrationV1Result =
  | { readonly ok: true; readonly data: StoredProgressV2 }
  | { readonly ok: false; readonly reason: string };

export interface SaveProgressResult {
  readonly ok: boolean;
  readonly errorCode?: 'STORAGE_UNAVAILABLE' | 'STORAGE_WRITE_ERROR' | 'VALIDATION_ERROR';
}

export interface ActiveSchoolLevelResolution {
  readonly requestedLevelId: SchoolLevelId;
  readonly activeSchoolLevelId: SchoolLevelId;
  readonly usedFallback: boolean;
}

const KNOWN_V1_KEYS = new Set<string>([
  'stars',
  'totalEarnedStars',
  'streak',
  'masteredLetterIds',
  'unlockedStickerIds',
  'activeCompanionId',
  'gamesPlayed',
  'soundEnabled',
  'numbersLevel',
]);

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonNegativeFiniteInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function sanitizeStringList(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') return null;
    const trimmed = item.trim();
    if (trimmed.length === 0) continue;
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      out.push(trimmed);
    }
  }
  return out;
}

function sanitizeLenientStringList(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (trimmed.length === 0) continue;
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      out.push(trimmed);
    }
  }
  return out;
}

/**
 * Structured diagnostic logger for progress storage & migration.
 * Never logs full user payloads or personal lists.
 */
export function logProgressDiagnostic(
  level: 'warn' | 'error',
  code: string,
  message: string,
  details?: Readonly<Record<string, string | number | boolean>>
): void {
  const parts = [`[AlifProgress] [${code}] ${message}`];
  if (details) {
    for (const [k, v] of Object.entries(details)) {
      parts.push(`${k}=${String(v)}`);
    }
  }
  const line = parts.join(' · ');
  if (level === 'error') {
    console.error(line);
  } else {
    console.warn(line);
  }
}

export function getBrowserStorageAdapter(): StorageAdapter | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    return window.localStorage;
  } catch {
    return null;
  }
}

export function createDefaultLevelProgress(
  levelId: SchoolLevelId = DEFAULT_SCHOOL_LEVEL_ID
): LevelProgress {
  return {
    masteredLetterIds:
      levelId === DEFAULT_SCHOOL_LEVEL_ID ? [...DEFAULT_1P_MASTERED_LETTERS] : [],
    numbersLevel: DEFAULT_NUMBER_LEVEL,
  };
}

export function createDefaultStoredProgressV2(
  schoolLevelId: SchoolLevelId = DEFAULT_SCHOOL_LEVEL_ID
): StoredProgressV2 {
  return {
    schemaVersion: PROGRESS_SCHEMA_VERSION,
    schoolLevelId,
    stars: DEFAULT_GLOBAL_STARS,
    totalEarnedStars: DEFAULT_GLOBAL_STARS,
    streak: DEFAULT_GLOBAL_STREAK,
    unlockedStickerIds: [DEFAULT_COMPANION_ID],
    activeCompanionId: DEFAULT_COMPANION_ID,
    gamesPlayed: 0,
    soundEnabled: true,
    byLevel: {
      [schoolLevelId]: createDefaultLevelProgress(schoolLevelId),
    },
  };
}

export function createResetStoredProgressV2(): StoredProgressV2 {
  return createDefaultStoredProgressV2(DEFAULT_SCHOOL_LEVEL_ID);
}

/**
 * Strictly validates a parsed `alif_compagnie_progress_v2` payload.
 * Rejects unsupported schema versions and malformed structures without mutating input.
 */
export function validateStoredProgressV2(raw: unknown): StoredProgressV2ValidationResult {
  if (!isPlainRecord(raw)) {
    return {
      valid: false,
      code: 'INVALID_STRUCTURE',
      reason: 'Root payload must be a JSON object.',
    };
  }

  if (typeof raw.schemaVersion !== 'number' || !Number.isInteger(raw.schemaVersion)) {
    return {
      valid: false,
      code: 'INVALID_STRUCTURE',
      reason: 'Missing or non-integer schemaVersion.',
    };
  }

  if (raw.schemaVersion !== PROGRESS_SCHEMA_VERSION) {
    return {
      valid: false,
      code: 'UNSUPPORTED_SCHEMA_VERSION',
      reason: `Unsupported schemaVersion=${raw.schemaVersion} (expected ${PROGRESS_SCHEMA_VERSION}).`,
    };
  }

  if (typeof raw.schoolLevelId !== 'string' || !isSchoolLevelId(raw.schoolLevelId)) {
    return {
      valid: false,
      code: 'INVALID_STRUCTURE',
      reason: 'Invalid or missing schoolLevelId.',
    };
  }

  if (
    !isNonNegativeFiniteInteger(raw.stars) ||
    !isNonNegativeFiniteInteger(raw.totalEarnedStars) ||
    !isNonNegativeFiniteInteger(raw.streak) ||
    !isNonNegativeFiniteInteger(raw.gamesPlayed)
  ) {
    return {
      valid: false,
      code: 'INVALID_STRUCTURE',
      reason: 'Global numeric counters must be non-negative finite numbers.',
    };
  }

  if (typeof raw.soundEnabled !== 'boolean') {
    return {
      valid: false,
      code: 'INVALID_STRUCTURE',
      reason: 'soundEnabled must be a boolean.',
    };
  }

  const unlockedStickerIds = sanitizeStringList(raw.unlockedStickerIds);
  if (unlockedStickerIds === null) {
    return {
      valid: false,
      code: 'INVALID_STRUCTURE',
      reason: 'unlockedStickerIds must be an array of strings.',
    };
  }

  if (typeof raw.activeCompanionId !== 'string' || raw.activeCompanionId.trim().length === 0) {
    return {
      valid: false,
      code: 'INVALID_STRUCTURE',
      reason: 'activeCompanionId must be a non-empty string.',
    };
  }

  if (!isPlainRecord(raw.byLevel)) {
    return {
      valid: false,
      code: 'INVALID_STRUCTURE',
      reason: 'byLevel must be a plain object keyed by schoolLevelId.',
    };
  }

  const validatedByLevel: Partial<Record<SchoolLevelId, LevelProgress>> = {};
  for (const [levelKey, rawLevelProgress] of Object.entries(raw.byLevel)) {
    if (!isSchoolLevelId(levelKey)) {
      return {
        valid: false,
        code: 'INVALID_STRUCTURE',
        reason: `Unknown schoolLevelId "${levelKey}" inside byLevel.`,
      };
    }
    if (!isPlainRecord(rawLevelProgress)) {
      return {
        valid: false,
        code: 'INVALID_STRUCTURE',
        reason: `byLevel["${levelKey}"] must be a plain object.`,
      };
    }
    const masteredLetterIds = sanitizeStringList(rawLevelProgress.masteredLetterIds);
    if (masteredLetterIds === null) {
      return {
        valid: false,
        code: 'INVALID_STRUCTURE',
        reason: `byLevel["${levelKey}"].masteredLetterIds must be an array of strings.`,
      };
    }
    if (!isValidNumbersDifficultyId(rawLevelProgress.numbersLevel)) {
      return {
        valid: false,
        code: 'INVALID_STRUCTURE',
        reason: `byLevel["${levelKey}"].numbersLevel is invalid.`,
      };
    }
    let pedagogical: LevelPedagogicalProgress | undefined;
    if (rawLevelProgress.pedagogical !== undefined) {
      if (!isPlainRecord(rawLevelProgress.pedagogical)) {
        return {
          valid: false,
          code: 'INVALID_STRUCTURE',
          reason: `byLevel["${levelKey}"].pedagogical must be a plain object when present.`,
        };
      }
      pedagogical = sanitizeLevelPedagogicalProgress(rawLevelProgress.pedagogical);
    }
    const annualLearning = readAnnualLearning(rawLevelProgress.annualLearning);
    const annualWriting = readAnnualWriting(rawLevelProgress.annualWriting);
    validatedByLevel[levelKey] = {
      masteredLetterIds,
      numbersLevel: rawLevelProgress.numbersLevel,
      ...(pedagogical !== undefined ? { pedagogical } : {}),
      ...(annualLearning ? { annualLearning } : {}),
      ...(annualWriting ? { annualWriting } : {}),
    };
  }

  let legacyExtraFields: Record<string, unknown> | undefined;
  if (raw.legacyExtraFields !== undefined) {
    if (!isPlainRecord(raw.legacyExtraFields)) {
      return {
        valid: false,
        code: 'INVALID_STRUCTURE',
        reason: 'legacyExtraFields must be a plain object when present.',
      };
    }
    if (Object.keys(raw.legacyExtraFields).length > 0) {
      legacyExtraFields = { ...raw.legacyExtraFields };
    }
  }

  const validated: StoredProgressV2 = {
    schemaVersion: PROGRESS_SCHEMA_VERSION,
    schoolLevelId: raw.schoolLevelId,
    stars: Math.floor(raw.stars),
    totalEarnedStars: Math.floor(raw.totalEarnedStars),
    streak: Math.floor(raw.streak),
    unlockedStickerIds,
    activeCompanionId: raw.activeCompanionId.trim(),
    gamesPlayed: Math.floor(raw.gamesPlayed),
    soundEnabled: raw.soundEnabled,
    ...(raw.supervisor !== undefined ? { supervisor: readSupervisorPreferences(raw.supervisor) } : {}),
    ...(typeof raw.uiLocaleId === 'string' ? { uiLocaleId: raw.uiLocaleId } : {}),
    byLevel: validatedByLevel,
    ...(legacyExtraFields ? { legacyExtraFields } : {}),
    ...(typeof raw.resetId === 'string' ? { resetId: raw.resetId } : {}),
  };

  return { valid: true, data: validated };
}

/**
 * Pure, deterministic, non-destructive migration from a parsed v1 object to `StoredProgressV2`.
 * - Assigns all v1 pedagogical progress (`masteredLetterIds`, `numbersLevel`) to `byLevel['1P']`.
 * - Preserves all global rewards and preferences, completing missing fields on partial v1 records.
 * - Preserves any unknown historical fields under `legacyExtraFields` without mutating input.
 */
export function migrateProgressV1ToV2(rawV1: unknown): MigrationV1Result {
  if (!isPlainRecord(rawV1)) {
    return {
      ok: false,
      reason: 'v1 payload must be a plain JSON object.',
    };
  }

  const stars = isNonNegativeFiniteInteger(rawV1.stars)
    ? Math.floor(rawV1.stars)
    : DEFAULT_GLOBAL_STARS;

  const totalEarnedStars = isNonNegativeFiniteInteger(rawV1.totalEarnedStars)
    ? Math.floor(rawV1.totalEarnedStars)
    : isNonNegativeFiniteInteger(rawV1.stars)
      ? stars
      : DEFAULT_GLOBAL_STARS;

  const streak = isNonNegativeFiniteInteger(rawV1.streak)
    ? Math.floor(rawV1.streak)
    : DEFAULT_GLOBAL_STREAK;

  const gamesPlayed = isNonNegativeFiniteInteger(rawV1.gamesPlayed)
    ? Math.floor(rawV1.gamesPlayed)
    : 0;

  const soundEnabled = typeof rawV1.soundEnabled === 'boolean' ? rawV1.soundEnabled : true;

  const parsedStickers = sanitizeLenientStringList(rawV1.unlockedStickerIds);
  const unlockedStickerIds =
    parsedStickers !== null
      ? parsedStickers.length > 0
        ? parsedStickers
        : [DEFAULT_COMPANION_ID]
      : [DEFAULT_COMPANION_ID];

  const activeCompanionId =
    typeof rawV1.activeCompanionId === 'string' && rawV1.activeCompanionId.trim().length > 0
      ? rawV1.activeCompanionId.trim()
      : unlockedStickerIds[0] || DEFAULT_COMPANION_ID;

  const parsedMasteredLetters = sanitizeLenientStringList(rawV1.masteredLetterIds);
  const masteredLetterIds =
    parsedMasteredLetters !== null ? parsedMasteredLetters : [...DEFAULT_1P_MASTERED_LETTERS];

  const numbersLevel: NumberLevelId = isValidNumberLevelId(rawV1.numbersLevel)
    ? rawV1.numbersLevel
    : DEFAULT_NUMBER_LEVEL;

  const extraFields: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(rawV1)) {
    if (!KNOWN_V1_KEYS.has(key)) {
      extraFields[key] = value;
    }
  }

  const candidate: StoredProgressV2 = {
    schemaVersion: PROGRESS_SCHEMA_VERSION,
    schoolLevelId: DEFAULT_SCHOOL_LEVEL_ID,
    stars,
    totalEarnedStars,
    streak,
    unlockedStickerIds,
    activeCompanionId,
    gamesPlayed,
    soundEnabled,
    byLevel: {
      [DEFAULT_SCHOOL_LEVEL_ID]: {
        masteredLetterIds,
        numbersLevel,
      },
    },
    ...(Object.keys(extraFields).length > 0 ? { legacyExtraFields: extraFields } : {}),
  };

  const validation = validateStoredProgressV2(candidate);
  if (!validation.valid) {
    return { ok: false, reason: validation.reason };
  }

  return { ok: true, data: validation.data };
}

/**
 * Validates a requested school level against `CurriculumManager` without mutating stored preference.
 * Guarantees ProgressContext and CurriculumContext always use the exact same active level.
 */
export function resolveActiveSchoolLevel(
  requestedLevelId: SchoolLevelId,
  manager: CurriculumManager = curriculumManager
): ActiveSchoolLevelResolution {
  const resolution = manager.resolveCurriculum(requestedLevelId);
  if (resolution.usedFallback) {
    logProgressDiagnostic(
      'warn',
      'LEVEL_FALLBACK',
      'Le niveau scolaire enregistré est indisponible : bascule temporaire sans modifier la préférence stockée',
      {
        requestedLevelId,
        resolvedLevelId: resolution.resolvedLevelId,
      }
    );
  }
  return {
    requestedLevelId,
    activeSchoolLevelId: resolution.resolvedLevelId,
    usedFallback: resolution.usedFallback,
  };
}

/**
 * Safely persists a validated `StoredProgressV2` to `alif_compagnie_progress_v2`.
 * Never touches `alif_compagnie_progress_v1` or any other storage key.
 */
export function saveStoredProgressV2(
  data: StoredProgressV2,
  storage: StorageAdapter | null = getBrowserStorageAdapter()
): SaveProgressResult {
  const validation = validateStoredProgressV2(data);
  if (!validation.valid) {
    logProgressDiagnostic(
      'error',
      'SAVE_VALIDATION_ERROR',
      'Refus d’enregistrer une progression v2 invalide',
      { code: validation.code }
    );
    return { ok: false, errorCode: 'VALIDATION_ERROR' };
  }

  if (!storage) {
    logProgressDiagnostic(
      'warn',
      'STORAGE_UNAVAILABLE',
      'Stockage local indisponible lors de la sauvegarde v2'
    );
    return { ok: false, errorCode: 'STORAGE_UNAVAILABLE' };
  }

  try {
    storage.setItem(PROGRESS_STORAGE_KEY_V2, JSON.stringify(validation.data));
    return { ok: true };
  } catch (err) {
    logProgressDiagnostic(
      'error',
      'STORAGE_WRITE_ERROR',
      'Échec d’écriture de la progression v2 dans le stockage local',
      {
        storageKey: PROGRESS_STORAGE_KEY_V2,
        errorName: err instanceof Error ? err.name : 'UnknownError',
      }
    );
    return { ok: false, errorCode: 'STORAGE_WRITE_ERROR' };
  }
}

/**
 * Startup loading & non-destructive migration pipeline (ordered, deterministic, idempotent):
 * 1. Check storage availability.
 * 2. Check `alif_compagnie_progress_v2`.
 * 3. If v2 exists: parse and strictly validate. Never re-migrate v1 when v2 is valid.
 *    If v2 is corrupt or unsupported schemaVersion: emit diagnostic, keep raw storage untouched.
 * 4. If v2 is absent: check `alif_compagnie_progress_v1`.
 * 5. If v1 is absent: fresh install (clean v2 defaults).
 * 6. If v1 exists: parse, migrate in memory, validate, persist to v2, verify read-back,
 *    and keep v1 intact as historical backup.
 */
export function loadOrMigrateProgress(
  storage: StorageAdapter | null = getBrowserStorageAdapter(),
  manager: CurriculumManager = curriculumManager,
  persistMigration = true,
): ProgressLoadResult {
  const fallbackDefault = createDefaultStoredProgressV2(DEFAULT_SCHOOL_LEVEL_ID);

  if (!storage) {
    logProgressDiagnostic(
      'warn',
      'STORAGE_UNAVAILABLE',
      'Stockage local indisponible : fonctionnement en mémoire uniquement'
    );
    return {
      status: 'error-storage-unavailable',
      stored: fallbackDefault,
      activeSchoolLevelId: DEFAULT_SCHOOL_LEVEL_ID,
      usedLevelFallback: false,
      preserveStorageOnMount: true,
      v1BackupPresent: false,
      diagnosticCode: 'STORAGE_UNAVAILABLE',
    };
  }

  let rawV2: string | null;
  try {
    rawV2 = storage.getItem(PROGRESS_STORAGE_KEY_V2);
  } catch (err) {
    logProgressDiagnostic(
      'error',
      'STORAGE_READ_ERROR',
      'Erreur de lecture de la clé de progression v2',
      {
        storageKey: PROGRESS_STORAGE_KEY_V2,
        errorName: err instanceof Error ? err.name : 'UnknownError',
      }
    );
    return {
      status: 'error-storage-read',
      stored: fallbackDefault,
      activeSchoolLevelId: DEFAULT_SCHOOL_LEVEL_ID,
      usedLevelFallback: false,
      preserveStorageOnMount: true,
      v1BackupPresent: false,
      diagnosticCode: 'STORAGE_READ_ERROR',
    };
  }

  let rawV1: string | null = null;
  let v1ReadFailed = false;
  try {
    rawV1 = storage.getItem(PROGRESS_STORAGE_KEY_V1);
  } catch (err) {
    v1ReadFailed = true;
    if (rawV2 === null) {
      logProgressDiagnostic(
        'error',
        'STORAGE_READ_ERROR',
        'Erreur de lecture de la clé de progression v1',
        {
          storageKey: PROGRESS_STORAGE_KEY_V1,
          errorName: err instanceof Error ? err.name : 'UnknownError',
        }
      );
      return {
        status: 'error-storage-read',
        stored: fallbackDefault,
        activeSchoolLevelId: DEFAULT_SCHOOL_LEVEL_ID,
        usedLevelFallback: false,
        preserveStorageOnMount: true,
        v1BackupPresent: false,
        diagnosticCode: 'STORAGE_READ_ERROR',
      };
    }
  }

  const v1BackupPresent = !v1ReadFailed && rawV1 !== null;

  // Case 1: v2 key is present — load directly, NEVER re-migrate v1.
  if (rawV2 !== null) {
    let parsedV2: unknown;
    try {
      parsedV2 = JSON.parse(rawV2);
    } catch {
      logProgressDiagnostic(
        'error',
        'CORRUPT_V2_JSON',
        'Données v2 illisibles (JSON invalide) : aucune écriture destructive effectuée',
        { storageKey: PROGRESS_STORAGE_KEY_V2 }
      );
      return {
        status: 'error-corrupt-v2',
        stored: fallbackDefault,
        activeSchoolLevelId: DEFAULT_SCHOOL_LEVEL_ID,
        usedLevelFallback: false,
        preserveStorageOnMount: true,
        v1BackupPresent,
        diagnosticCode: 'CORRUPT_V2_JSON',
      };
    }

    const validation = validateStoredProgressV2(parsedV2);
    if (!validation.valid) {
      const isUnsupported = validation.code === 'UNSUPPORTED_SCHEMA_VERSION';
      logProgressDiagnostic(
        'error',
        isUnsupported ? 'UNSUPPORTED_SCHEMA_VERSION' : 'CORRUPT_V2_STRUCTURE',
        isUnsupported
          ? 'Version de schéma de progression non supportée : données conservées intactes'
          : 'Structure de progression v2 invalide : données conservées intactes',
        {
          storageKey: PROGRESS_STORAGE_KEY_V2,
          code: validation.code,
        }
      );
      return {
        status: isUnsupported ? 'error-unsupported-schema' : 'error-corrupt-v2',
        stored: fallbackDefault,
        activeSchoolLevelId: DEFAULT_SCHOOL_LEVEL_ID,
        usedLevelFallback: false,
        preserveStorageOnMount: true,
        v1BackupPresent,
        diagnosticCode: validation.code,
      };
    }

    const levelResolution = resolveActiveSchoolLevel(validation.data.schoolLevelId, manager);
    return {
      status: 'loaded-v2',
      stored: validation.data,
      activeSchoolLevelId: levelResolution.activeSchoolLevelId,
      usedLevelFallback: levelResolution.usedFallback,
      preserveStorageOnMount: false,
      v1BackupPresent,
    };
  }

  // Case 2: v2 absent AND v1 absent — clean fresh install.
  if (rawV1 === null) {
    const levelResolution = resolveActiveSchoolLevel(fallbackDefault.schoolLevelId, manager);
    return {
      status: 'fresh-install',
      stored: fallbackDefault,
      activeSchoolLevelId: levelResolution.activeSchoolLevelId,
      usedLevelFallback: levelResolution.usedFallback,
      preserveStorageOnMount: false,
      v1BackupPresent: false,
    };
  }

  // Case 3: v2 absent AND v1 present — non-destructive migration v1 -> v2.
  let parsedV1: unknown;
  try {
    parsedV1 = JSON.parse(rawV1);
  } catch {
    logProgressDiagnostic(
      'error',
      'CORRUPT_V1_JSON',
      'Données historiques v1 illisibles (JSON invalide) : sauvegarde v1 conservée intacte',
      { storageKey: PROGRESS_STORAGE_KEY_V1 }
    );
    return {
      status: 'error-corrupt-v1',
      stored: fallbackDefault,
      activeSchoolLevelId: DEFAULT_SCHOOL_LEVEL_ID,
      usedLevelFallback: false,
      preserveStorageOnMount: true,
      v1BackupPresent: true,
      diagnosticCode: 'CORRUPT_V1_JSON',
    };
  }

  const migrated = migrateProgressV1ToV2(parsedV1);
  if (!migrated.ok) {
    logProgressDiagnostic(
      'error',
      'CORRUPT_V1_STRUCTURE',
      'Structure historique v1 invalide : sauvegarde v1 conservée intacte',
      { storageKey: PROGRESS_STORAGE_KEY_V1 }
    );
    return {
      status: 'error-corrupt-v1',
      stored: fallbackDefault,
      activeSchoolLevelId: DEFAULT_SCHOOL_LEVEL_ID,
      usedLevelFallback: false,
      preserveStorageOnMount: true,
      v1BackupPresent: true,
      diagnosticCode: 'CORRUPT_V1_STRUCTURE',
    };
  }

  if (!persistMigration) {
    const level = resolveActiveSchoolLevel(migrated.data.schoolLevelId, manager);
    return {
      status: 'migrated-from-v1', stored: migrated.data, activeSchoolLevelId: level.activeSchoolLevelId,
      usedLevelFallback: level.usedFallback, preserveStorageOnMount: false, v1BackupPresent: true,
    };
  }

  // Persist migrated v2 (v1 is NEVER deleted or modified).
  const serializedV2 = JSON.stringify(migrated.data);
  try {
    storage.setItem(PROGRESS_STORAGE_KEY_V2, serializedV2);
  } catch (err) {
    logProgressDiagnostic(
      'error',
      'MIGRATION_WRITE_ERROR',
      'Échec d’écriture de la migration v1 -> v2 : sauvegarde v1 intacte, progression disponible en mémoire',
      {
        storageKey: PROGRESS_STORAGE_KEY_V2,
        errorName: err instanceof Error ? err.name : 'UnknownError',
      }
    );
    const levelResolution = resolveActiveSchoolLevel(migrated.data.schoolLevelId, manager);
    return {
      status: 'error-migration-write',
      stored: migrated.data,
      activeSchoolLevelId: levelResolution.activeSchoolLevelId,
      usedLevelFallback: levelResolution.usedFallback,
      preserveStorageOnMount: true,
      v1BackupPresent: true,
      diagnosticCode: 'MIGRATION_WRITE_ERROR',
    };
  }

  // Read-back verification to guarantee v2 was written and is readable/valid.
  try {
    const readBackRaw = storage.getItem(PROGRESS_STORAGE_KEY_V2);
    if (!readBackRaw) {
      throw new Error('Empty read-back after v2 write');
    }
    const readBackValidation = validateStoredProgressV2(JSON.parse(readBackRaw));
    if (!readBackValidation.valid) {
      throw new Error(`Invalid read-back: ${readBackValidation.code}`);
    }
    const levelResolution = resolveActiveSchoolLevel(
      readBackValidation.data.schoolLevelId,
      manager
    );
    return {
      status: 'migrated-from-v1',
      stored: readBackValidation.data,
      activeSchoolLevelId: levelResolution.activeSchoolLevelId,
      usedLevelFallback: levelResolution.usedFallback,
      preserveStorageOnMount: false,
      v1BackupPresent: true,
    };
  } catch (err) {
    logProgressDiagnostic(
      'error',
      'MIGRATION_VERIFY_ERROR',
      'Vérification après écriture v2 échouée : sauvegarde v1 intacte, progression conservée en mémoire',
      {
        storageKey: PROGRESS_STORAGE_KEY_V2,
        errorName: err instanceof Error ? err.name : 'UnknownError',
      }
    );
    const levelResolution = resolveActiveSchoolLevel(migrated.data.schoolLevelId, manager);
    return {
      status: 'error-migration-write',
      stored: migrated.data,
      activeSchoolLevelId: levelResolution.activeSchoolLevelId,
      usedLevelFallback: levelResolution.usedFallback,
      preserveStorageOnMount: true,
      v1BackupPresent: true,
      diagnosticCode: 'MIGRATION_VERIFY_ERROR',
    };
  }
}

export function getLevelProgress(
  stored: StoredProgressV2,
  levelId: SchoolLevelId
): LevelProgress {
  const existing = stored.byLevel[levelId];
  if (existing) {
    return existing;
  }
  return createDefaultLevelProgress(levelId);
}

/**
 * Projects `StoredProgressV2` onto the backwards-compatible `PlayerProgress` shape
 * consumed by all existing Alif activities and views.
 */
export function projectPlayerProgress(
  stored: StoredProgressV2,
  activeSchoolLevelId: SchoolLevelId
): PlayerProgress {
  const levelProgress = getLevelProgress(stored, activeSchoolLevelId);
  return {
    schoolLevelId: activeSchoolLevelId,
    stars: stored.stars,
    totalEarnedStars: stored.totalEarnedStars,
    streak: stored.streak,
    masteredLetterIds: levelProgress.masteredLetterIds,
    unlockedStickerIds: stored.unlockedStickerIds,
    activeCompanionId: stored.activeCompanionId,
    gamesPlayed: stored.gamesPlayed,
    soundEnabled: stored.soundEnabled,
    numbersLevel: levelProgress.numbersLevel,
  };
}

export function applyAwardStars(stored: StoredProgressV2, amount: number): StoredProgressV2 {
  if (!Number.isFinite(amount) || amount <= 0) return stored;
  const delta = Math.floor(amount);
  if (delta <= 0) return stored;
  return {
    ...stored,
    stars: stored.stars + delta,
    totalEarnedStars: stored.totalEarnedStars + delta,
  };
}

/**
 * Marks a letter mastered exclusively within `targetLevelId`,
 * without touching any other school level's progress.
 */
export function applyMarkLetterMastered(
  stored: StoredProgressV2,
  letterId: string,
  targetLevelId: SchoolLevelId
): { readonly next: StoredProgressV2; readonly changed: boolean } {
  const currentLevel = getLevelProgress(stored, targetLevelId);
  if (currentLevel.masteredLetterIds.includes(letterId)) {
    return { next: stored, changed: false };
  }

  return {
    changed: true,
    next: {
      ...stored,
      stars: stored.stars + 2,
      totalEarnedStars: stored.totalEarnedStars + 2,
      byLevel: {
        ...stored.byLevel,
        [targetLevelId]: {
          ...currentLevel,
          masteredLetterIds: [...currentLevel.masteredLetterIds, letterId],
        },
      },
    },
  };
}

/**
 * Updates `numbersLevel` exclusively within `targetLevelId`,
 * without touching any other school level's progress.
 */
export function applySetNumbersLevel(
  stored: StoredProgressV2,
  numbersLevel: NumbersDifficultyId,
  targetLevelId: SchoolLevelId
): StoredProgressV2 {
  if (!isValidNumbersDifficultyId(numbersLevel)) return stored;
  const currentLevel = getLevelProgress(stored, targetLevelId);
  if (currentLevel.numbersLevel === numbersLevel && stored.byLevel[targetLevelId]) {
    return stored;
  }

  return {
    ...stored,
    byLevel: {
      ...stored.byLevel,
      [targetLevelId]: {
        ...currentLevel,
        numbersLevel,
      },
    },
  };
}

export function applyUnlockSticker(
  stored: StoredProgressV2,
  stickerId: string,
  costStars: number
): { readonly next: StoredProgressV2; readonly unlocked: boolean; readonly alreadyOwned: boolean } {
  if (stored.unlockedStickerIds.includes(stickerId)) {
    return { next: stored, unlocked: true, alreadyOwned: true };
  }
  if (stored.stars < costStars) {
    return { next: stored, unlocked: false, alreadyOwned: false };
  }
  return {
    unlocked: true,
    alreadyOwned: false,
    next: {
      ...stored,
      stars: stored.stars - costStars,
      unlockedStickerIds: [...stored.unlockedStickerIds, stickerId],
      activeCompanionId: stickerId,
    },
  };
}

export function applySetActiveCompanion(
  stored: StoredProgressV2,
  stickerId: string
): { readonly next: StoredProgressV2; readonly changed: boolean } {
  if (!stored.unlockedStickerIds.includes(stickerId)) {
    return { next: stored, changed: false };
  }
  if (stored.activeCompanionId === stickerId) {
    return { next: stored, changed: false };
  }
  return {
    changed: true,
    next: {
      ...stored,
      activeCompanionId: stickerId,
    },
  };
}

export function applyIncrementGamesPlayed(stored: StoredProgressV2): StoredProgressV2 {
  return {
    ...stored,
    gamesPlayed: stored.gamesPlayed + 1,
    streak: stored.streak + (stored.gamesPlayed % 3 === 2 ? 1 : 0),
  };
}

export function applyToggleSound(stored: StoredProgressV2): StoredProgressV2 {
  return {
    ...stored,
    soundEnabled: !stored.soundEnabled,
  };
}

export function applySupervisorPreference(
  stored: StoredProgressV2, key: SupervisorPreference, value: boolean,
): StoredProgressV2 {
  const preferences = readSupervisorPreferences(stored.supervisor);
  if (preferences[key] === value) return stored;
  return { ...stored, supervisor: { ...preferences, [key]: value } };
}

/**
 * Switches the active school level after validating against `CurriculumManager`.
 * - Rejects unknown or inactive levels cleanly without altering stored data.
 * - Preserves all global rewards/preferences and all previously stored `byLevel` entries.
 * - Initializes the target level bucket lazily if not yet present.
 */
export function applySetSchoolLevel(
  stored: StoredProgressV2,
  nextLevelId: string,
  manager: CurriculumManager = curriculumManager
): { readonly next: StoredProgressV2; readonly accepted: boolean } {
  if (!isSchoolLevelId(nextLevelId) || !manager.hasCurriculum(nextLevelId)) {
    logProgressDiagnostic(
      'warn',
      'REJECTED_LEVEL_SWITCH',
      'Changement de niveau scolaire refusé : programme inconnu ou inactif',
      { requestedLevelId: nextLevelId }
    );
    return { next: stored, accepted: false };
  }

  const existingBucket = stored.byLevel[nextLevelId];
  const nextByLevel: Partial<Record<SchoolLevelId, LevelProgress>> = existingBucket
    ? stored.byLevel
    : {
        ...stored.byLevel,
        [nextLevelId]: createDefaultLevelProgress(nextLevelId),
      };

  return {
    accepted: true,
    next: {
      ...stored,
      schoolLevelId: nextLevelId,
      byLevel: nextByLevel,
    },
  };
}

/**
 * Records a pedagogical progression event inside `targetLevelId` exclusively
 * without altering any other school level or global media cache.
 */
export interface PedagogicalEventOptions {
  readonly pathRequiredStepIds?: readonly string[];
  readonly reward?: {
    readonly stars?: number;
    readonly reason?: string;
    readonly masteredLetterId?: string;
    readonly countGame?: boolean;
  };
}

export function applyRecordPedagogicalEvent(
  stored: StoredProgressV2,
  event: PedagogicalEvent,
  targetLevelId?: SchoolLevelId,
  options?: PedagogicalEventOptions
): StoredProgressV2 {
  const effectiveLevelId = targetLevelId ?? event.schoolLevelId ?? stored.schoolLevelId;
  const currentLevel = getLevelProgress(stored, effectiveLevelId);
  const prevPedagogical = currentLevel.pedagogical ?? createEmptyLevelPedagogicalProgress();
  const nextPedagogical = applyPedagogicalEvent(prevPedagogical, event, options);
  if (nextPedagogical === prevPedagogical) {
    return stored;
  }

  let next: StoredProgressV2 = {
    ...stored,
    byLevel: {
      ...stored.byLevel,
      [effectiveLevelId]: {
        ...currentLevel,
        pedagogical: nextPedagogical,
      },
    },
  };
  if (options?.reward) {
    const { stars, masteredLetterId, countGame } = options.reward;
    if (stars !== undefined) next = applyAwardStars(next, stars);
    if (masteredLetterId) next = applyMarkLetterMastered(next, masteredLetterId, effectiveLevelId).next;
    if (countGame) next = applyIncrementGamesPlayed(next);
  }
  return next;
}

export function applyCompletePathStep(
  stored: StoredProgressV2,
  pathId: string,
  stepId: string,
  activityId: string,
  targetLevelId?: SchoolLevelId,
  pathRequiredStepIds?: readonly string[]
): StoredProgressV2 {
  return applyRecordPedagogicalEvent(
    stored,
    {
      type: 'path_step_completed',
      activityId,
      pathId,
      stepId,
      dedupeKey: `path_step:${targetLevelId ?? stored.schoolLevelId}:${pathId}:${stepId}`,
    },
    targetLevelId,
    pathRequiredStepIds ? { pathRequiredStepIds } : undefined
  );
}

function readAnnualWriting(raw: unknown): LevelProgress['annualWriting'] {
  if (!isPlainRecord(raw)) return undefined;
  const entries = Object.entries(raw).filter(([id, versions]) =>
    ANNUAL_WRITING_ID.test(id) && isPlainRecord(versions) && typeof versions.draft === 'string' &&
    (versions.revision === undefined || typeof versions.revision === 'string')
  ).slice(-MAX_ANNUAL_WRITING_TASKS);
  if (!entries.length) return undefined;
  return Object.fromEntries(entries.map(([id, rawVersions]) => {
    const versions = rawVersions as AnnualWritingVersions;
    return [id, {
      draft: versions.draft.slice(0, MAX_ANNUAL_WRITING_LENGTH),
      ...(versions.revision !== undefined ? { revision: versions.revision.slice(0, MAX_ANNUAL_WRITING_LENGTH) } : {}),
    }];
  }));
}

export function applySaveAnnualWriting(
  stored: StoredProgressV2, levelId: SchoolLevelId, taskId: string, versions: AnnualWritingVersions
): StoredProgressV2 {
  if (!ANNUAL_WRITING_ID.test(taskId)) return stored;
  const level = getLevelProgress(stored, levelId);
  const previous = level.annualWriting?.[taskId];
  if (previous?.draft === versions.draft && previous.revision === versions.revision) return stored;
  const entries = Object.entries(level.annualWriting ?? {}).filter(([id]) => id !== taskId);
  entries.push([taskId, versions]);
  return {
    ...stored,
    byLevel: {
      ...stored.byLevel,
      [levelId]: { ...level, annualWriting: readAnnualWriting(Object.fromEntries(entries)) },
    },
  };
}

export function applyResetPathProgress(
  stored: StoredProgressV2,
  pathId: string,
  targetLevelId?: SchoolLevelId
): StoredProgressV2 {
  const effectiveLevelId = targetLevelId ?? stored.schoolLevelId;
  const currentLevel = getLevelProgress(stored, effectiveLevelId);
  if (!currentLevel.pedagogical?.byPath[pathId]) {
    return stored;
  }
  const nextByPath = { ...currentLevel.pedagogical.byPath };
  delete nextByPath[pathId];
  return {
    ...stored,
    byLevel: {
      ...stored.byLevel,
      [effectiveLevelId]: {
        ...currentLevel,
        pedagogical: {
          ...currentLevel.pedagogical,
          byPath: nextByPath,
        },
      },
    },
  };
}


const isAnnualPositionId = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(value);

function readAnnualLearning(raw: unknown): LevelProgress['annualLearning'] {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const entries = Object.entries(raw).filter(([id, value]) => isAnnualPositionId(id) && value &&
    typeof value === 'object' && isAnnualPositionId(value.stepId) &&
    (value.finished === undefined || value.finished === true)).slice(-64);
  return entries.length ? Object.fromEntries(entries.map(([id, value]) =>
    [id, { stepId: value.stepId, ...(value.finished ? { finished: true } : {}) }])) : undefined;
}

export function applySaveAnnualLearning(stored: StoredProgressV2, levelId: SchoolLevelId, lessonId: string, stepId: string, finished: boolean): StoredProgressV2 {
  const level = getLevelProgress(stored, levelId);
  if (!isAnnualPositionId(lessonId) || !isAnnualPositionId(stepId)) return stored;
  const previous = level.annualLearning?.[lessonId];
  if (previous?.finished || (previous?.stepId === stepId && !finished)) return stored;
  const entries = Object.entries(level.annualLearning ?? {}).filter(([id]) => id !== lessonId);
  return { ...stored, byLevel: { ...stored.byLevel, [levelId]: { ...level,
    annualLearning: readAnnualLearning(Object.fromEntries([...entries, [lessonId, { stepId, ...(finished ? { finished: true } : {}) }]])) } } };
}

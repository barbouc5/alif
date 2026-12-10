/**
 * Minimal foundational TypeScript contracts for Alif's multi-level pedagogical curriculum
 * (ALIF-CURRICULUM-02).
 *
 * Intentionally kept small and extensible: lexical, audio, illustration, and tracing
 * entity contracts will be introduced progressively when individual activities migrate.
 */

export const CURRICULUM_SCHEMA_VERSION = 1 as const;

/**
 * Eight Geneva primary school levels (1P to 8P).
 * Only 1P is active in ALIF-CURRICULUM-02-FIX; 2P–8P are structural identifiers only.
 */
export const KNOWN_SCHOOL_LEVEL_IDS = ['1P', '2P', '3P', '4P', '5P', '6P', '7P', '8P'] as const;
export type SchoolLevelId = (typeof KNOWN_SCHOOL_LEVEL_IDS)[number];

export const KNOWN_CURRICULUM_STATUSES = ['active', 'coming-soon', 'disabled'] as const;
export type CurriculumStatus = (typeof KNOWN_CURRICULUM_STATUSES)[number];

export const KNOWN_ACTIVITY_IDS = [
  'alphabet',
  'numbers',
  'draw-animals',
  'vocal',
  'letter-hunt',
  'word-builder',
  'calligraphy',
  'draw-missing-letter',
  'memory',
  'alphabet-order',
  'treasure-chest',
] as const;
export type ActivityId = (typeof KNOWN_ACTIVITY_IDS)[number];

export type ActivityDifficultyParamValue = string | number | boolean;

/**
 * Internal difficulty preset scoped to a single activity (strictly distinct from
 * the global school level).
 */
export interface ActivityDifficultyConfig {
  readonly id: string;
  readonly labelFr: string;
  readonly shortLabel?: string;
  readonly params?: Readonly<Record<string, ActivityDifficultyParamValue>>;
}

/**
 * Per-activity configuration declared inside a school-level curriculum.
 */
export interface ActivityConfig {
  readonly id: ActivityId;
  readonly enabled: boolean;
  readonly labelFr: string;
  readonly labelAr?: string;
  readonly defaultDifficultyId?: string;
  readonly difficulties: readonly ActivityDifficultyConfig[];
  readonly params?: Readonly<Record<string, ActivityDifficultyParamValue>>;
  readonly rewardStars?: number;
  readonly questionsPerSession?: number;
  /** True when the activity actively triggers background Gemini enrichment. */
  readonly usesDynamicEnrichment?: boolean;
  /** True when the activity reads cached dynamic words in Online mode (even without triggering enrichment). */
  readonly consumesDynamicCache?: boolean;
}

/**
 * Descriptive metadata of a school-level curriculum package.
 */
export interface CurriculumMetadata {
  readonly id: SchoolLevelId;
  readonly code: string;
  readonly labelFr: string;
  readonly labelAr: string;
  readonly ageRangeFr: string;
  readonly descriptionFr: string;
  readonly status: CurriculumStatus;
}

/**
 * Raw shape of a versioned curriculum JSON document.
 */
export interface CurriculumDefinition {
  readonly schemaVersion: number;
  readonly metadata: CurriculumMetadata;
  readonly activities: readonly ActivityConfig[];
}

/**
 * Validated, immutable curriculum package guaranteed to match `CURRICULUM_SCHEMA_VERSION`.
 */
export interface ValidatedCurriculum extends CurriculumDefinition {
  readonly schemaVersion: typeof CURRICULUM_SCHEMA_VERSION;
}

export type CurriculumValidationIssueCode =
  | 'INVALID_ROOT'
  | 'UNSUPPORTED_SCHEMA_VERSION'
  | 'INVALID_METADATA'
  | 'INVALID_LEVEL_ID'
  | 'INVALID_STATUS'
  | 'INVALID_ACTIVITIES'
  | 'INVALID_ACTIVITY_ID'
  | 'DUPLICATE_ACTIVITY_ID'
  | 'INVALID_DIFFICULTY'
  | 'DUPLICATE_DIFFICULTY_ID'
  | 'UNKNOWN_DEFAULT_DIFFICULTY';

export interface CurriculumValidationIssue {
  readonly code: CurriculumValidationIssueCode;
  readonly path: string;
  readonly message: string;
}

export type CurriculumValidationResult =
  | {
      readonly valid: true;
      readonly curriculum: ValidatedCurriculum;
      readonly issues: readonly [];
    }
  | {
      readonly valid: false;
      readonly curriculum: null;
      readonly issues: readonly CurriculumValidationIssue[];
    };

export interface CurriculumRegistryEntry {
  readonly levelId: SchoolLevelId;
  readonly valid: boolean;
  readonly status: CurriculumStatus | 'invalid';
  readonly metadata: CurriculumMetadata | null;
  readonly issues: readonly CurriculumValidationIssue[];
}

export type CurriculumFallbackReason =
  | 'UNKNOWN_LEVEL'
  | 'UNAVAILABLE_LEVEL'
  | 'INVALID_CURRICULUM';

export interface CurriculumResolutionResult {
  readonly requestedLevelId: string;
  readonly resolvedLevelId: SchoolLevelId;
  readonly curriculum: ValidatedCurriculum;
  readonly usedFallback: boolean;
  readonly fallbackReason?: CurriculumFallbackReason;
  readonly issues: readonly CurriculumValidationIssue[];
}

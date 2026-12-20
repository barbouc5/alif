/**
 * Minimal foundational TypeScript contracts for Alif's multi-level pedagogical curriculum
 * (ALIF-CURRICULUM-02).
 *
 * Intentionally kept small and extensible: lexical, audio, illustration, and tracing
 * entity contracts will be introduced progressively when individual activities migrate.
 */

import type { ToolId } from './toolRegistry';
import type { AnnualPlan } from './annualPlan';

export const CURRICULUM_SCHEMA_VERSION = 1 as const;
export const APPLICATION_CONFIG_SCHEMA_VERSION = 1 as const;
export const LANGUAGE_CONFIG_SCHEMA_VERSION = 1 as const;

export const KNOWN_TEXT_DIRECTIONS = ['ltr', 'rtl'] as const;
export type TextDirection = (typeof KNOWN_TEXT_DIRECTIONS)[number];

export const KNOWN_DISCIPLINE_KINDS = ['language', 'general'] as const;
export type DisciplineKind = (typeof KNOWN_DISCIPLINE_KINDS)[number];

/**
 * Declarative linguistic capability keys.
 * A language config may declare future capabilities as `false`, but declaring `true`
 * for an unimplemented capability MUST be rejected by compatibility validation.
 */
export const KNOWN_LANGUAGE_CAPABILITY_KEYS = [
  'contextualForms',
  'shortVowelDiacritics',
  'letterCase',
  'singleStrokeTracing',
  'multiStrokeTracing',
  'vocalPronunciationEvaluation',
  'dynamicEnrichment',
] as const;
export type LanguageCapabilityKey = (typeof KNOWN_LANGUAGE_CAPABILITY_KEYS)[number];
export type LanguageCapabilities = Readonly<Record<LanguageCapabilityKey, boolean>>;

/**
 * Intrinsic properties of a natural language / writing system
 * (distinct from engine capabilities actually implemented by the application).
 */
export interface LanguageCharacteristics {
  readonly hasContextualForms: boolean;
  readonly hasDiacritics: boolean;
  readonly hasLetterCase: boolean;
  readonly preserveDiacriticsInIdentity: boolean;
}

export interface LanguageTypographyConfig {
  readonly fontClass: string;
}

export interface LanguageAudioConfig {
  readonly ttsLocale: string;
  readonly speechRecognitionLocale?: string;
  readonly defaultVoice?: string;
  readonly manifestRef: string;
}

/**
 * References to actually existing workspace resources for a language.
 * Optional future catalog fields must NEVER point to non-existent files.
 */
export interface LanguageResourceRefs {
  readonly audioManifestRef: string;
  readonly alphabetSourceRef?: string;
  readonly numbersSourceRef?: string;
  readonly animalDrawingSourceRef?: string;
  readonly wordSlateSourceRef?: string;
  readonly lexicalCatalogRef?: string;
  readonly tracingModelsRef?: string;
}

export interface LanguageConfigDefinition {
  readonly schemaVersion: number;
  readonly id: string;
  readonly bcp47: string;
  readonly labelFr: string;
  readonly nativeName: string;
  readonly script: string;
  readonly readingDirection: TextDirection;
  readonly writingDirection: TextDirection;
  readonly typography: LanguageTypographyConfig;
  readonly audio: LanguageAudioConfig;
  readonly characteristics: LanguageCharacteristics;
  readonly capabilities: LanguageCapabilities;
  readonly resources: LanguageResourceRefs;
}

export interface ValidatedLanguageConfig extends LanguageConfigDefinition {
  readonly schemaVersion: typeof LANGUAGE_CONFIG_SCHEMA_VERSION;
}

/**
 * Minimal build-time application configuration separating taught language,
 * UI language, instruction language, translation language, and default school level.
 */
export interface ApplicationConfigDefinition {
  readonly schemaVersion: number;
  readonly appId: string;
  readonly name: string;
  readonly targetLanguageId: string;
  readonly uiLanguageId: string;
  readonly instructionLanguageId: string;
  readonly translationLanguageId: string;
  readonly defaultSchoolLevelId: SchoolLevelId;
  readonly languageConfigRef: string;
  /** Optional future reference to a menu presentation config (`menus.json`). */
  readonly menuConfigRef?: string;
}

export interface ValidatedApplicationConfig extends ApplicationConfigDefinition {
  readonly schemaVersion: typeof APPLICATION_CONFIG_SCHEMA_VERSION;
}

/**
 * Eight Geneva primary school levels (1P to 8P).
 * Availability comes from each curriculum's status.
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

/**
 * Unique activity instance identifier inside a school-level curriculum JSON.
 * Supports both the 11 historical identifiers (`ActivityId`) and custom kebab-case
 * instance identifiers (e.g. `numbers-beginner`, `numbers-intermediate`).
 */
export type ActivityInstanceId = string;

export type ActivityDifficultyParamValue = string | number | boolean;

/**
 * Discipline entry inside a school-level program.
 * A school-level program may host one or multiple disciplines without coupling
 * the program identity (`programId`) to a single discipline.
 */
export interface DisciplineConfig {
  readonly id: string;
  readonly labelFr: string;
  readonly kind: DisciplineKind;
  readonly languageId?: string;
  readonly enabled: boolean;
  readonly activityIds: readonly ActivityInstanceId[];
}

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

export const KNOWN_PEDAGOGICAL_CONTENT_TYPES = [
  'letter',
  'syllable',
  'word',
  'sentence',
  'number',
  'text',
] as const;
export type PedagogicalContentType = (typeof KNOWN_PEDAGOGICAL_CONTENT_TYPES)[number];

export const KNOWN_PEDAGOGICAL_EXERCISE_TYPES = [
  'guided-trace',
  'isolated-trace',
  'complete',
  'word-gap-trace',
  'guided-trace',
  'complete',
  'syllable-trace',
  'full-word-write',
  'sentence-write',
  'copy',
  'dictation',
  'pronounce-letter',
  'pronounce-syllable',
  'pronounce-word',
  'read-sentence',
] as const;
export type PedagogicalExerciseType = (typeof KNOWN_PEDAGOGICAL_EXERCISE_TYPES)[number];

export interface ResourceSetDynamicPolicy {
  readonly includeDynamic?: boolean;
  readonly consumesDynamicCache?: boolean;
  readonly allowedDomains?: readonly string[];
}

export interface ResourceSetDefinition {
  readonly id: string;
  readonly labelFr: string;
  readonly descriptionFr?: string;
  readonly contentType?: PedagogicalContentType;
  readonly itemIds?: readonly string[];
  readonly categories?: readonly string[];
  readonly letterIds?: readonly string[];
  readonly minWordLetters?: number;
  readonly maxWordLetters?: number;
  readonly requireAudio?: boolean;
  readonly requireVisual?: boolean;
  readonly dynamicPolicy?: ResourceSetDynamicPolicy;
}

export interface LearningPathStepConfig {
  readonly id: string;
  readonly activityId: ActivityInstanceId;
  readonly difficultyId?: string;
  readonly labelFr?: string;
  readonly descriptionFr?: string;
  readonly optional?: boolean;
}

export interface LearningPathConfig {
  readonly id: string;
  readonly labelFr: string;
  readonly descriptionFr?: string;
  readonly enabled: boolean;
  readonly order?: number;
  readonly resourceSetId?: string;
  readonly competencyIds?: readonly string[];
  readonly steps: readonly LearningPathStepConfig[];
}

export interface CompetencyMasteryCriteria {
  readonly minSessions?: number;
  readonly minExercises?: number;
  readonly minSuccessRate?: number;
  readonly minFirstTryRate?: number;
  readonly requiresMeasurableEvaluation?: boolean;
}

/**
 * Per-activity instance configuration declared inside a school-level curriculum.
 *
 * `id` identifies the unique instance within the program; `toolId` and `mode` bind
 * the instance to a registered pedagogical tool (inferred automatically in memory
 * for legacy 11 historical IDs when omitted).
 */
export interface ActivityConfig {
  readonly id: ActivityInstanceId;
  readonly toolId?: ToolId;
  readonly mode?: string;
  readonly enabled: boolean;
  readonly labelFr: string;
  readonly labelAr?: string;
  /** Optional link to a discipline declared in the parent program. */
  readonly disciplineId?: string;
  /** Optional shared pedagogical resource set identifier declared in `curriculum.resourceSets`. */
  readonly resourceSetId?: string;
  /** Optional explicit exercise type (distinguished from contentType, e.g. for slate or vocal). */
  readonly exerciseType?: PedagogicalExerciseType;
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
 * Optional declarative references from a school-level curriculum to shared
 * externalized pedagogical resources (ALIF-CURRICULUM-IMPORT-01).
 * Kept strictly optional for backward compatibility with minimal/legacy fixtures.
 */
export interface CurriculumResourceRefs {
  readonly alphabetRef?: string;
  readonly numbersRef?: string;
  readonly animalDrawingRef?: string;
  readonly wordSlateRef?: string;
  readonly wordChallengesRef?: string;
  readonly treasureStickersRef?: string;
  readonly animalShapesRef?: string;
  readonly audioPhrasesRef?: string;
  readonly audioManifestRef?: string;
  /** Optional level-specific or mutualized lexical pack JSON files (e.g. "src/curriculum/resources/ar/lexical-pack-p1.json"). */
  readonly lexicalPackRefs?: readonly string[];
  /** Optional level-specific or mutualized word-slate pack JSON files. */
  readonly wordSlatePackRefs?: readonly string[];
  /** Optional shared SVG visual pack JSON files. */
  readonly visualPackRefs?: readonly string[];
  /** Optional additional static audio manifest JSON files (e.g. "public/audio/p1-manifest.json"). */
  readonly audioManifestPackRefs?: readonly string[];
  /** Optional JSON sentence pack files (`SentenceResource[]`). */
  readonly sentencePackRefs?: readonly string[];
}

/**
 * Optional declarative AI dynamic enrichment policy declared in a school-level curriculum JSON.
 * Guides contextualized Gemini generation and pedagogical eligibility checks without any level-ID branching.
 */
export interface CurriculumEnrichmentPolicy {
  /** Maximum number of letter pools inspected for proactive enrichment per activation (0–4). */
  readonly sessionRefreshLetters?: number;
  readonly targetThemes?: readonly string[];
  readonly excludedDomains?: readonly string[];
  readonly preferredWordClasses?: readonly string[];
  readonly minWordLetters?: number;
  readonly maxWordLetters?: number;
  readonly requireDiacritics?: boolean;
  readonly requireCompleteMediaForSelection?: boolean;
}

/**
 * Descriptive metadata of a school-level curriculum package.
 */
export interface CurriculumMetadata {
  readonly id: SchoolLevelId;
  /** Stable school-level program identifier independent of any single discipline (e.g. "alif-1p"). */
  readonly programId?: string;
  /** Optional pedagogical program version (e.g. "1.0.0"). */
  readonly version?: string;
  /** Optional taught language identifier for this curriculum (e.g. "ar"). */
  readonly languageId?: string;
  /** Optional school cycle identifier (e.g. "cycle-1"), reserved for PER alignment. */
  readonly cycleId?: string;
  /** Optional default discipline identifier within this school-level program. */
  readonly defaultDisciplineId?: string;
  readonly code: string;
  readonly labelFr: string;
  readonly labelAr: string;
  readonly ageRangeFr: string;
  readonly descriptionFr: string;
  readonly status: CurriculumStatus;
}

export const KNOWN_THEME_ICON_IDS = [
  'home',
  'book-open',
  'numbers-blocks',
  'palette',
  'mic',
  'sparkles',
  'gamepad',
  'pen-tool',
  'puzzle',
  'shuffle',
  'gem',
] as const;
export type ThemeIconId = (typeof KNOWN_THEME_ICON_IDS)[number];

export const KNOWN_THEME_TONES = [
  'slate',
  'sky',
  'amber',
  'emerald',
  'rose',
  'violet',
  'indigo',
] as const;
export type ThemeTone = (typeof KNOWN_THEME_TONES)[number];

export const KNOWN_NAV_SECTION_IDS = [
  'home',
  'games',
  'alphabet',
  'numbers',
  'draw',
  'vocal',
] as const;
export type NavSectionId = (typeof KNOWN_NAV_SECTION_IDS)[number];

export const KNOWN_NAV_GAME_IDS = [
  'letter-hunt',
  'word-builder',
  'calligraphy',
  'memory',
  'alphabet-order',
  'draw-word',
  'treasure-chest',
] as const;
export type NavGameId = (typeof KNOWN_NAV_GAME_IDS)[number];

/**
 * Navigation destination bound to a pedagogical theme or home CTA.
 * Multiple themes may target the same technical engine with different parameters.
 */
export type CurriculumThemeTarget =
  | { readonly kind: 'category'; readonly categoryId: string }
  | {
      readonly kind: 'section';
      readonly section: NavSectionId;
    }
  | {
      readonly kind: 'game';
      readonly gameId: NavGameId;
      readonly chapter?: number | 'all';
    }
  | {
      readonly kind: 'activity';
      readonly activityId: ActivityInstanceId;
      readonly chapter?: number | 'all';
      readonly difficultyId?: string;
    };

/**
 * Pedagogical theme declared inside a school-level curriculum JSON.
 * Categories share a single list on both surfaces. Either visibility flag makes a category visible.
 * The Home utility keeps its own visibility per surface.
 */
export type CurriculumMenuTarget =
  | Exclude<CurriculumThemeTarget, { kind: 'category' }>
  | { readonly kind: 'annual-lesson'; readonly lessonId: string }
  | AnnualCollectionTarget;

export interface AnnualCollectionTarget {
  readonly kind: 'annual-collection';
  readonly entries: readonly {
    readonly lessonId: string;
    readonly stepId?: string;
    readonly titleFr?: string;
    readonly objectiveFr?: string;
    readonly contextIds?: readonly string[];
  }[];
  readonly showContextFilter?: boolean;
}

export interface CurriculumThemeConfig {
  readonly id: string;
  readonly titleFr: string;
  readonly dockLabelFr?: string;
  readonly shortLabelFr?: string;
  readonly descriptionFr: string;
  readonly icon: ThemeIconId;
  readonly tone: ThemeTone;
  readonly order: number;
  readonly activityIds: readonly ActivityInstanceId[];
  readonly enabled: boolean;
  readonly showOnHome: boolean;
  readonly showInNav: boolean;
  /** Optional default activity and launch options. Otherwise the first available member opens. */
  readonly target?: CurriculumMenuTarget;
}

/**
 * Declarative pedagogical objective anchored in a school-level curriculum JSON.
 */
export interface CurriculumObjectiveConfig {
  readonly id: string;
  readonly titleFr: string;
  readonly descriptionFr?: string;
  readonly perReference?: string;
}

/**
 * Declarative child competency linked to real activities (or explicitly marked deferred).
 */
export interface CurriculumCompetencyConfig {
  readonly id: string;
  readonly labelFr: string;
  readonly objectiveId?: string;
  readonly activityIds: readonly ActivityInstanceId[];
  readonly implemented: boolean;
  readonly masteryCriteria?: CompetencyMasteryCriteria;
}

/**
 * Declarative presentation settings for HomeView hero & CTAs.
 * Keeps the single shared HomeView visually consistent across all school levels.
 */
export interface CurriculumHomePresentation {
  readonly heroTitleFr: string;
  readonly heroSubtitleFr?: string;
  readonly primaryCtaLabelFr: string;
  readonly primaryCtaTarget: CurriculumThemeTarget;
  readonly secondaryCtaLabelFr: string;
  readonly secondaryCtaTarget: CurriculumThemeTarget;
}

/**
 * Raw shape of a versioned curriculum JSON document.
 * Strict unified contract shared across 1P, 2P, and future 3P–8P programs.
 */
export interface CurriculumDefinition {
  readonly schemaVersion: number;
  readonly metadata: CurriculumMetadata;
  readonly disciplines?: readonly DisciplineConfig[];
  readonly themeIds?: readonly string[];
  readonly objectiveIds?: readonly string[];
  readonly competencyIds?: readonly string[];
  readonly themes?: readonly CurriculumThemeConfig[];
  readonly objectives?: readonly CurriculumObjectiveConfig[];
  readonly competencies?: readonly CurriculumCompetencyConfig[];
  readonly homePresentation?: CurriculumHomePresentation;
  readonly resourceRefs?: CurriculumResourceRefs;
  readonly enrichmentPolicy?: CurriculumEnrichmentPolicy;
  readonly resourceSets?: readonly ResourceSetDefinition[];
  readonly learningPaths?: readonly LearningPathConfig[];
  readonly annualPlan?: AnnualPlan;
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
  | 'INVALID_DISCIPLINES'
  | 'DUPLICATE_DISCIPLINE_ID'
  | 'INVALID_ACTIVITIES'
  | 'INVALID_ACTIVITY_ID'
  | 'DUPLICATE_ACTIVITY_ID'
  | 'UNKNOWN_TOOL_ID'
  | 'UNSUPPORTED_TOOL_MODE'
  | 'INCOMPATIBLE_TOOL_BINDING'
  | 'UNKNOWN_TARGET_ACTIVITY'
  | 'UNKNOWN_TARGET_ANNUAL_LESSON'
  | 'DISABLED_DEFAULT_ACTIVITY'
  | 'INVALID_DIFFICULTY'
  | 'DUPLICATE_DIFFICULTY_ID'
  | 'UNKNOWN_DEFAULT_DIFFICULTY'
  | 'DISCIPLINE_ACTIVITY_MISMATCH'
  | 'INVALID_RESOURCE_REFS'
  | 'INVALID_THEMES'
  | 'TOO_MANY_MAIN_CATEGORIES'
  | 'UNKNOWN_TARGET_CATEGORY'
  | 'DUPLICATE_THEME_ID'
  | 'THEME_ACTIVITY_MISMATCH'
  | 'INVALID_OBJECTIVES'
  | 'INVALID_COMPETENCIES'
  | 'INVALID_HOME_PRESENTATION'
  | 'INVALID_ENRICHMENT_POLICY'
  | 'INVALID_RESOURCE_SETS'
  | 'DUPLICATE_RESOURCE_SET_ID'
  | 'UNKNOWN_RESOURCE_SET_ID'
  | 'INVALID_LEARNING_PATHS'
  | 'DUPLICATE_LEARNING_PATH_ID'
  | 'INVALID_ANNUAL_PLAN'
  | 'INVALID_EXPLICIT_EXERCISE_TYPE';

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

export type ConfigValidationScope = 'structural' | 'coherence' | 'compatibility';
export type ConfigValidationTarget = 'application' | 'language' | 'curriculum' | 'stack';

export type ConfigValidationIssueCode =
  | 'INVALID_ROOT'
  | 'UNSUPPORTED_SCHEMA_VERSION'
  | 'MISSING_IDENTIFIER'
  | 'INVALID_FIELD'
  | 'INVALID_DIRECTION'
  | 'INVALID_REFERENCE'
  | 'MISSING_REFERENCE_FILE'
  | 'UNAVAILABLE_DEFAULT_PROGRAM'
  | 'UNSUPPORTED_LANGUAGE'
  | 'UNSUPPORTED_CAPABILITY'
  | 'DUPLICATE_IDENTIFIER'
  | 'DISCIPLINE_ACTIVITY_MISMATCH'
  | 'CONFIG_COHERENCE_MISMATCH';

export interface ConfigValidationIssue {
  readonly target: ConfigValidationTarget;
  readonly scope: ConfigValidationScope;
  readonly code: ConfigValidationIssueCode;
  readonly path: string;
  readonly message: string;
}

export type ConfigValidationResult<T> =
  | {
      readonly valid: true;
      readonly data: T;
      readonly issues: readonly [];
    }
  | {
      readonly valid: false;
      readonly data: null;
      readonly issues: readonly ConfigValidationIssue[];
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

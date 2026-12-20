import { ARABIC_LETTERS, type ArabicLetter } from '../data/arabicCurriculum';
import {
  extractBaseArabicLetters,
  getAllVerifiedLocalWords,
  normalizeArabicKey,
  stripArabicDiacritics,
  type AlifVisualKind,
  type AlifWordEntry,
} from '../utils/alifWordBank';
import {
  createLexicalCatalog,
  type LexicalCatalog,
  type LexicalEntry,
  type LexicalOccurrence,
} from '../utils/lexicalCatalog';
import { type CurriculumEnrichmentContext } from '../utils/firebaseAiService';
import {
  type CurriculumResourceBundle,
  type CurriculumSlateWordItem,
  resolveCurriculumResources,
} from './curriculumResourceLoader';
import {
  IMPLEMENTED_TOOL_IDS,
  normalizeActivityToolBinding,
  type ToolId,
} from './toolRegistry';
import {
  resolveNumbersInstanceConfig,
  validateNumbersActivityConfig,
  type ResolvedNumbersActivityConfig,
} from './numbersConfig';
import {
  buildCommonPedagogicalLibrary,
  intersectOptionalIdLists,
  resolveActivityResourceSetId,
  validateActivityResourceCompatibility,
  type PedagogicalResource,
  type ResolvedResourceSet,
} from './pedagogicalResources';
import { VOCAL_CRITERIA, type VocalContentType } from './languages/linguisticAdapter';
import { MIN_VOCAL_RECORDING_MS, MAX_VOCAL_RECORDING_MS } from './vocalDuration';
import { resolvePracticeConfig, resolvePracticeDifficulty, type ResolvedPracticeConfig } from './practiceConfig';
import {
  KNOWN_ACTIVITY_IDS,
  type ActivityConfig,
  type ActivityDifficultyConfig,
  type ActivityDifficultyParamValue,
  type ActivityId,
  type ActivityInstanceId,
  type PedagogicalExerciseType,
  type SchoolLevelId,
  type ValidatedCurriculum,
} from './types';

/**
 * Legacy activity engine identifiers kept for backward compatibility.
 * New tools and modes are registered centrally in `src/curriculum/toolRegistry.ts`.
 */
export const IMPLEMENTED_ACTIVITY_ENGINES: ReadonlySet<ActivityId> = new Set<ActivityId>(
  KNOWN_ACTIVITY_IDS
);

// ============================================================================
// Shared Validation & Difficulty Types (07-A through 07-J + ALIF-TOOLS-01)
// ============================================================================

export type ActivityValidationScope = 'pedagogical' | 'engine';

export type ActivityValidationCode =
  | 'MISSING_ACTIVITY'
  | 'UNKNOWN_TOOL_ID'
  | 'UNSUPPORTED_TOOL_MODE'
  | 'INCOMPATIBLE_TOOL_BINDING'
  | 'INCOMPATIBLE_TOOL_PARAMS'
  | 'UNSUPPORTED_TOOL'
  | 'INCOMPATIBLE_TOOL'
  | 'UNSUPPORTED_MODE'
  | 'EMPTY_LETTERS'
  | 'UNKNOWN_LETTER_ID'
  | 'EMPTY_ANIMAL_MODELS'
  | 'UNKNOWN_ANIMAL_MODEL_ID'
  | 'EMPTY_SLATE_WORDS'
  | 'UNKNOWN_SLATE_WORD_ID'
  | 'UNKNOWN_LEXICAL_ID'
  | 'EMPTY_WORD_POOL'
  | 'INSUFFICIENT_UNIQUE_VISUAL_WORDS'
  | 'EMPTY_DIFFICULTIES'
  | 'UNKNOWN_DEFAULT_DIFFICULTY'
  | 'INVALID_SESSION_COUNT'
  | 'INVALID_CHOICES_COUNT'
  | 'CHOICES_EXCEED_LETTERS'
  | 'CHOICES_EXCEED_RANGE'
  | 'INVALID_BOUNDS'
  | 'ENGINE_CHOICES_UNSUPPORTED'
  | 'INVALID_WORD_LENGTH_BOUNDS'
  | 'ENGINE_WORD_LENGTH_UNSUPPORTED'
  | 'INVALID_DISTRACTOR_COUNT'
  | 'ENGINE_DISTRACTORS_UNSUPPORTED'
  | 'INVALID_PAIRS_COUNT'
  | 'ENGINE_PAIRS_UNSUPPORTED'
  | 'INVALID_LETTER_RANGE'
  | 'ENGINE_RANGE_UNSUPPORTED'
  | 'INVALID_REWARD_STARS'
  | 'INVALID_THRESHOLD'
  | 'MISSING_NUMBER_ASSET'
  | 'MISSING_NUMBER_AUDIO'
  | 'ENGINE_UNSUPPORTED_TARGET_TYPE'
  | 'UNSUPPORTED_ACTIVITY_ENGINE'
  | 'UNKNOWN_RESOURCE_SET_ID'
  | 'INCOMPATIBLE_RESOURCE_CONTENT_TYPE'
  | 'UNSUPPORTED_RESOURCE_FILTER'
  | 'EMPTY_RESOURCE_SET'
  | 'UNSUPPORTED_EXERCISE_TYPE';

export interface ActivityValidationIssue {
  readonly activityId: ActivityInstanceId;
  readonly scope: ActivityValidationScope;
  readonly code: ActivityValidationCode;
  readonly path: string;
  readonly message: string;
}

export interface ActivityConfigValidationResult {
  readonly activityId: ActivityInstanceId;
  readonly toolId?: ToolId;
  readonly mode?: string;
  readonly valid: boolean;
  readonly pedagogicallyValid: boolean;
  readonly engineCompatible: boolean;
  readonly issues: readonly ActivityValidationIssue[];
}

export interface ActiveDifficultyResolution<T extends { readonly id: string }> {
  readonly difficulty: T;
  readonly requestedDifficultyId: string;
  readonly usedDefaultFallback: boolean;
}

// ============================================================================
// Resolved Activity Config Interfaces (10 remaining activities)
// ============================================================================

export interface ResolvedAlphabetConfig {
  readonly activityId: ActivityInstanceId;
  readonly schoolLevelId: SchoolLevelId;
  readonly enabled: boolean;
  readonly labelFr: string;
  readonly labelAr: string;
  readonly descriptionFr?: string;
  readonly resourceSetId?: string;
  readonly letters: readonly ArabicLetter[];
  readonly allowedLetterIds: readonly string[] | null;
  readonly allowedLexicalIds: readonly string[] | null;
  readonly usesDynamicEnrichment: boolean;
  readonly consumesDynamicCache: boolean;
  readonly usedFallback: boolean;
  readonly configSignature: string;
}

export interface ResolvedDrawAnimalsConfig {
  readonly activityId: ActivityInstanceId;
  readonly schoolLevelId: SchoolLevelId;
  readonly enabled: boolean;
  readonly labelFr: string;
  readonly labelAr: string;
  readonly descriptionFr?: string;
  readonly resourceSetId?: string;
  readonly letters: readonly ArabicLetter[];
  readonly allowedLetterIds: readonly string[] | null;
  readonly allowedAnimalIds: readonly string[] | null;
  readonly allowedLexicalIds: readonly string[] | null;
  readonly rewardStars: number;
  readonly usesDynamicEnrichment: boolean;
  readonly consumesDynamicCache: boolean;
  readonly usedFallback: boolean;
  readonly configSignature: string;
}

export type LetterHuntFocusMode = 'default' | 'syllables-and-forms';

export interface ResolvedLetterHuntConfig {
  readonly activityId: ActivityInstanceId;
  readonly schoolLevelId: SchoolLevelId;
  readonly enabled: boolean;
  readonly labelFr: string;
  readonly descriptionFr?: string;
  readonly resourceSetId?: string;
  readonly letters: readonly ArabicLetter[];
  readonly allowedLetterIds: readonly string[] | null;
  readonly allowedLexicalIds: readonly string[] | null;
  readonly questionsPerSession: number;
  readonly choicesCount: number;
  readonly rewardStars: number;
  readonly retryRewardStars: number;
  readonly highScoreThreshold: number;
  readonly highScoreBonusStars: number;
  readonly standardBonusStars: number;
  readonly supportsChapterFilter: boolean;
  readonly focusMode: LetterHuntFocusMode;
  readonly preferConfusableDistractors: boolean;
  readonly usesDynamicEnrichment: boolean;
  readonly consumesDynamicCache: boolean;
  readonly usedFallback: boolean;
  readonly configSignature: string;
}

export interface ResolvedWordBuilderDifficulty {
  readonly id: string;
  readonly labelFr: string;
  readonly shortLabel: string;
  readonly includeDistractors: boolean;
  readonly distractorCount: number;
}

export interface ResolvedWordBuilderConfig {
  readonly activityId: ActivityInstanceId;
  readonly schoolLevelId: SchoolLevelId;
  readonly enabled: boolean;
  readonly labelFr: string;
  readonly descriptionFr?: string;
  readonly resourceSetId?: string;
  readonly letters: readonly ArabicLetter[];
  readonly allowedLetterIds: readonly string[] | null;
  readonly allowedLexicalIds: readonly string[] | null;
  readonly questionsPerSession: number;
  readonly minWordLetters: number;
  readonly maxWordLetters: number;
  readonly rewardStars: number;
  readonly completionBonusStars: number;
  readonly defaultDifficultyId: string;
  readonly difficulties: readonly ResolvedWordBuilderDifficulty[];
  readonly usesDynamicEnrichment: boolean;
  readonly consumesDynamicCache: boolean;
  readonly usedFallback: boolean;
  readonly configSignature: string;
}

export interface ResolvedCalligraphyConfig {
  readonly activityId: ActivityInstanceId;
  readonly schoolLevelId: SchoolLevelId;
  readonly enabled: boolean;
  readonly labelFr: string;
  readonly descriptionFr?: string;
  readonly resourceSetId?: string;
  readonly letters: readonly ArabicLetter[];
  readonly allowedLetterIds: readonly string[] | null;
  readonly rewardStars: number;
  readonly usedFallback: boolean;
  readonly configSignature: string;
}

export interface ResolvedDrawMissingLetterConfig {
  readonly activityId: ActivityInstanceId;
  readonly schoolLevelId: SchoolLevelId;
  readonly enabled: boolean;
  readonly labelFr: string;
  readonly descriptionFr?: string;
  readonly resourceSetId?: string;
  readonly letters: readonly ArabicLetter[];
  readonly allowedLetterIds: readonly string[] | null;
  readonly allowedSlateIds: readonly string[] | null;
  readonly rewardStars: number;
  readonly usesDynamicEnrichment: boolean;
  readonly consumesDynamicCache: boolean;
  readonly usedFallback: boolean;
  readonly configSignature: string;
}

export type WritingSlateContentType = 'letter' | 'syllable' | 'word' | 'sentence';
export type WritingSlateExerciseStyle = 'guided-trace' | 'complete' | 'copy' | 'dictation';

export interface WritingSlateItem {
  readonly id: string;
  readonly contentType: WritingSlateContentType;
  readonly text: string;
  readonly vocalizedText: string;
  readonly translationFr?: string;
  readonly translit?: string;
  readonly audioKeys: readonly string[];
  readonly hasStaticAudio: boolean;
  readonly visual?: AlifVisualKind;
  readonly letter?: ArabicLetter;
  readonly beforeGap?: string;
  readonly afterGap?: string;
  readonly gapText?: string;
  readonly wordCount: number;
  readonly baseLetterCount: number;
}

export interface ResolvedWritingSlateDifficulty {
  readonly id: string;
  readonly labelFr: string;
  readonly shortLabel: string;
  readonly questionsPerSession?: number;
  readonly exerciseType?: WritingSlateExerciseStyle;
  readonly showModel?: boolean;
  readonly showGuide?: boolean;
  readonly minWordLetters?: number;
  readonly maxWordLetters?: number;
  readonly minSentenceWords?: number;
  readonly maxSentenceWords?: number;
}

export interface ResolvedWritingSlateConfig {
  readonly activityId: ActivityInstanceId;
  readonly schoolLevelId: SchoolLevelId;
  readonly enabled: boolean;
  readonly labelFr: string;
  readonly labelAr: string;
  readonly descriptionFr?: string;
  readonly resourceSetId?: string;
  readonly mode: 'isolated-trace' | 'word-gap-trace';
  readonly contentType: WritingSlateContentType;
  readonly exerciseType: WritingSlateExerciseStyle;
  readonly rawExerciseType?: PedagogicalExerciseType;
  readonly questionsPerSession: number;
  readonly rewardStars: number;
  readonly showModel: boolean;
  readonly showGuide: boolean;
  readonly requireAudio: boolean;
  readonly minWordLetters?: number;
  readonly maxWordLetters?: number;
  readonly minSentenceWords?: number;
  readonly maxSentenceWords?: number;
  readonly defaultDifficultyId: string;
  readonly difficulties: readonly ResolvedWritingSlateDifficulty[];
  readonly letters: readonly ArabicLetter[];
  readonly items: readonly WritingSlateItem[];
  readonly allowedLetterIds: readonly string[] | null;
  readonly allowedLexicalIds: readonly string[] | null;
  readonly allowedSlateIds: readonly string[] | null;
  readonly usedFallback: boolean;
  readonly configSignature: string;
}

export interface ResolvedMemoryConfig {
  readonly activityId: ActivityInstanceId;
  readonly schoolLevelId: SchoolLevelId;
  readonly enabled: boolean;
  readonly labelFr: string;
  readonly descriptionFr?: string;
  readonly resourceSetId?: string;
  readonly pairsCount: number;
  readonly fastMovesThreshold: number;
  readonly fastRewardStars: number;
  readonly standardRewardStars: number;
  readonly allowedLexicalIds: readonly string[] | null;
  readonly usesDynamicEnrichment: boolean;
  readonly consumesDynamicCache: boolean;
  readonly usedFallback: boolean;
  readonly configSignature: string;
}

export interface ResolvedAlphabetOrderDifficulty {
  readonly id: string;
  readonly labelFr: string;
  readonly shortLabel: string;
  readonly startOrder: number;
  readonly endOrder: number;
  readonly letters: readonly ArabicLetter[];
  readonly rewardStars: number;
}

export interface ResolvedAlphabetOrderConfig {
  readonly activityId: ActivityInstanceId;
  readonly schoolLevelId: SchoolLevelId;
  readonly enabled: boolean;
  readonly labelFr: string;
  readonly descriptionFr?: string;
  readonly resourceSetId?: string;
  readonly defaultDifficultyId: string;
  readonly difficulties: readonly ResolvedAlphabetOrderDifficulty[];
  readonly usedFallback: boolean;
  readonly configSignature: string;
}

export interface ResolvedTreasureDifficulty {
  readonly id: string;
  readonly labelFr: string;
  readonly shortLabel: string;
  readonly pairsCount: number;
}

export interface ResolvedTreasureChestConfig {
  readonly activityId: ActivityInstanceId;
  readonly schoolLevelId: SchoolLevelId;
  readonly enabled: boolean;
  readonly labelFr: string;
  readonly descriptionFr?: string;
  readonly resourceSetId?: string;
  readonly defaultDifficultyId: string;
  readonly difficulties: readonly ResolvedTreasureDifficulty[];
  readonly rewardStarsMin: number;
  readonly rewardStarsMax: number;
  readonly allowedLexicalIds: readonly string[] | null;
  readonly usesDynamicEnrichment: boolean;
  readonly consumesDynamicCache: boolean;
  readonly usedFallback: boolean;
  readonly configSignature: string;
}

export type VocalTargetType = 'letter' | 'syllable' | 'word' | 'sentence';

export interface ResolvedVocalDifficulty {
  readonly id: string;
  readonly labelFr: string;
  readonly shortLabel: string;
  readonly questionsPerSession?: number;
  readonly maxRecordingMs?: number;
  readonly minWordLetters?: number;
  readonly maxWordLetters?: number;
}

export interface ResolvedVocalConfig {
  readonly activityId: ActivityInstanceId;
  readonly schoolLevelId: SchoolLevelId;
  readonly enabled: boolean;
  readonly labelFr: string;
  readonly labelAr: string;
  readonly descriptionFr?: string;
  readonly resourceSetId?: string;
  readonly mode: string;
  readonly letters: readonly ArabicLetter[];
  readonly allowedLetterIds: readonly string[] | null;
  readonly allowedLexicalIds: readonly string[] | null;
  readonly items: readonly PedagogicalResource[];
  readonly rewardStars: number;
  readonly targetType: VocalTargetType;
  readonly exerciseType: PedagogicalExerciseType;
  readonly questionsPerSession: number;
  readonly maxRecordingMs?: number;
  readonly requireAudio: boolean;
  readonly minWordLetters?: number;
  readonly maxWordLetters?: number;
  readonly defaultDifficultyId: string;
  readonly difficulties: readonly ResolvedVocalDifficulty[];
  readonly usedFallback: boolean;
  readonly configSignature: string;
}

// ============================================================================
// Engine Bounds & Internal Pure Helpers
// ============================================================================

const LETTER_BY_ID: ReadonlyMap<string, ArabicLetter> = new Map(
  ARABIC_LETTERS.map((letter) => [letter.id, letter])
);

const MIN_LETTER_ORDER = 1;
const MAX_LETTER_ORDER = ARABIC_LETTERS.length; // 28
const MAX_LETTER_HUNT_CHOICES = 6;
const MAX_WORD_BUILDER_LENGTH = 10;
const MAX_WORD_BUILDER_DISTRACTORS = 6;
const MAX_MEMORY_PAIRS = 10;
const MAX_TREASURE_PAIRS = 12;

let cachedDefaultLexicalCatalog: LexicalCatalog | null = null;

function getDefaultStaticLexicalCatalog(): LexicalCatalog {
  if (!cachedDefaultLexicalCatalog) {
    cachedDefaultLexicalCatalog = createLexicalCatalog(null);
  }
  return cachedDefaultLexicalCatalog;
}

type ParamsMap = Readonly<Record<string, ActivityDifficultyParamValue>> | undefined;

function readIntParam(params: ParamsMap, key: string): number | undefined {
  if (!params || !(key in params)) return undefined;
  const raw = params[key];
  if (typeof raw !== 'number' || !Number.isInteger(raw)) return Number.NaN;
  return raw;
}

function readBoolParam(params: ParamsMap, key: string): boolean | undefined {
  if (!params || !(key in params)) return undefined;
  const raw = params[key];
  return typeof raw === 'boolean' ? raw : undefined;
}

function readStringParam(params: ParamsMap, key: string): string | undefined {
  if (!params || !(key in params)) return undefined;
  const raw = params[key];
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Parses an optional comma-separated list parameter.
 * Returns `null` when the parameter is absent (unrestricted default).
 * Returns `[]` when explicitly declared as empty/whitespace so validation can reject it.
 */
function parseCsvParam(params: ParamsMap, key: string): string[] | null {
  if (!params || !(key in params)) return null;
  const raw = params[key];
  if (typeof raw !== 'string') return [];
  const tokens = raw
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
  return Array.from(new Set(tokens));
}

function resolveLettersFromIds(
  allowedIds: readonly string[] | null
): { letters: readonly ArabicLetter[]; unknownIds: string[] } {
  if (allowedIds === null) {
    return { letters: ARABIC_LETTERS, unknownIds: [] };
  }
  const letters: ArabicLetter[] = [];
  const unknownIds: string[] = [];
  for (const id of allowedIds) {
    const match = LETTER_BY_ID.get(id);
    if (match) {
      letters.push(match);
    } else {
      unknownIds.push(id);
    }
  }
  return { letters, unknownIds };
}

function resolveLexicalTokens(
  tokens: readonly string[] | null,
  catalog: LexicalCatalog
): { entries: LexicalEntry[]; unknownTokens: string[] } {
  if (tokens === null) {
    return { entries: [], unknownTokens: [] };
  }
  const entries: LexicalEntry[] = [];
  const seenIds = new Set<string>();
  const unknownTokens: string[] = [];

  for (const token of tokens) {
    const entry =
      catalog.getById(token) ??
      catalog.getByHistoricalId(token) ??
      catalog.getByVocalizedText(token);
    if (!entry) {
      unknownTokens.push(token);
      continue;
    }
    if (!seenIds.has(entry.id)) {
      seenIds.add(entry.id);
      entries.push(entry);
    }
  }
  return { entries, unknownTokens };
}

/**
 * Filters verified local `AlifWordEntry` records to a curriculum-declared lexical subset
 * (resolved via `LexicalCatalog` IDs, historical IDs, or exact vocalized Arabic forms).
 * Returns `allEntries` unchanged when `allowedLexicalIds` is `null` (100% 1P parity).
 */
export function filterWordEntriesByAllowedLexicalIds(
  allEntries: readonly AlifWordEntry[],
  allowedLexicalIds: readonly string[] | null,
  catalog: LexicalCatalog = getDefaultStaticLexicalCatalog()
): AlifWordEntry[] {
  if (allowedLexicalIds === null) {
    return [...allEntries];
  }
  const { entries } = resolveLexicalTokens(allowedLexicalIds, catalog);
  if (entries.length === 0) return [];

  const allowedArabic = new Set(entries.map((e) => e.arabicText));
  const allowedNormalized = new Set(entries.map((e) => normalizeArabicKey(e.arabicText)));
  const allowedHistoricalIds = new Set(entries.flatMap((e) => e.historicalIds));

  return allEntries.filter(
    (entry) =>
      allowedArabic.has(entry.arabicWord) ||
      allowedHistoricalIds.has(entry.id) ||
      allowedNormalized.has(normalizeArabicKey(entry.arabicWord))
  );
}

const validationResourcesCache = new WeakMap<ValidatedCurriculum, CurriculumResourceBundle>();

/**
 * Returns a memoized structural CurriculumResourceBundle for config validation & resolvers
 * (zero overhead for curricula without declared packs).
 */
function getStructuralResourcesForCurriculum(
  curriculum: ValidatedCurriculum
): CurriculumResourceBundle {
  const existing = validationResourcesCache.get(curriculum);
  if (existing) return existing;
  const resolved = resolveCurriculumResources(curriculum, null);
  validationResourcesCache.set(curriculum, resolved);
  return resolved;
}

/**
 * Resolves the complete offline static word baseline for an activity given the active
 * `CurriculumResourceBundle` and optional `allowedLexicalIds` (100% data-driven across 1P/2P/3P+).
 */
export function resolveCurriculumStaticWordEntries(
  resources: CurriculumResourceBundle,
  allowedLexicalIds: readonly string[] | null
): AlifWordEntry[] {
  return filterWordEntriesByAllowedLexicalIds(
    resources.completeStaticWords,
    allowedLexicalIds,
    resources.lexicalCatalog
  );
}

function countUniqueVisualEntries(entries: readonly AlifWordEntry[]): number {
  const tokens = new Set<string>();
  for (const entry of entries) {
    tokens.add(`${entry.visual.type}:${entry.visual.id}`);
  }
  return tokens.size;
}

function findActivityForToolInstance(
  curriculum: ValidatedCurriculum | null | undefined,
  toolId: ToolId,
  requiredMode: string | null,
  explicitActivityId?: ActivityInstanceId,
  legacyFallbackId?: ActivityId
): ActivityConfig | null {
  if (!curriculum) return null;

  if (explicitActivityId !== undefined) {
    const exact = curriculum.activities.find((a) => a.id === explicitActivityId) ?? null;
    if (!exact) return null;
    const binding = normalizeActivityToolBinding(exact);
    if (!binding.valid || binding.toolId !== toolId) return null;
    if (requiredMode !== null && binding.mode !== requiredMode) return null;
    return exact;
  }

  if (legacyFallbackId) {
    const legacy = curriculum.activities.find((a) => a.id === legacyFallbackId) ?? null;
    if (legacy) return legacy;
  }

  return (
    curriculum.activities.find((a) => {
      const binding = normalizeActivityToolBinding(a);
      return (
        binding.valid &&
        binding.toolId === toolId &&
        (requiredMode === null || binding.mode === requiredMode)
      );
    }) ?? null
  );
}

export function resolveActiveDifficultyById<T extends { readonly id: string }>(
  difficulties: readonly T[],
  requestedDifficultyId: string,
  defaultDifficultyId: string
): ActiveDifficultyResolution<T> {
  const exact = difficulties.find((d) => d.id === requestedDifficultyId);
  if (exact) {
    return {
      difficulty: exact,
      requestedDifficultyId,
      usedDefaultFallback: false,
    };
  }
  const fallback =
    difficulties.find((d) => d.id === defaultDifficultyId) ?? difficulties[0];
  return {
    difficulty: fallback,
    requestedDifficultyId,
    usedDefaultFallback: true,
  };
}

function buildValidationResult(
  activityId: ActivityInstanceId,
  issues: readonly ActivityValidationIssue[],
  binding?: { readonly toolId: ToolId; readonly mode: string }
): ActivityConfigValidationResult {
  const pedagogicallyValid = !issues.some((i) => i.scope === 'pedagogical');
  const engineCompatible = !issues.some((i) => i.scope === 'engine');
  return {
    activityId,
    ...(binding ? { toolId: binding.toolId, mode: binding.mode } : {}),
    valid: issues.length === 0,
    pedagogicallyValid,
    engineCompatible,
    issues,
  };
}

function checkAllowedLetters(
  activityId: ActivityInstanceId,
  params: ParamsMap,
  minCount: number,
  issues: ActivityValidationIssue[]
): readonly ArabicLetter[] {
  const allowedIds = parseCsvParam(params, 'allowedLetterIds');
  const { letters, unknownIds } = resolveLettersFromIds(allowedIds);
  for (const unknownId of unknownIds) {
    issues.push({
      activityId,
      scope: 'engine',
      code: 'UNKNOWN_LETTER_ID',
      path: `$.activities[${activityId}].params.allowedLetterIds`,
      message: `Identifiant de lettre inconnu : "${unknownId}".`,
    });
  }
  if (allowedIds !== null && letters.length < minCount) {
    issues.push({
      activityId,
      scope: 'pedagogical',
      code: 'EMPTY_LETTERS',
      path: `$.activities[${activityId}].params.allowedLetterIds`,
      message: `L'activité "${activityId}" requiert au moins ${minCount} lettre(s) valide(s) (reçu ${letters.length}).`,
    });
  }
  return letters;
}

function checkNonNegativeInt(
  activityId: ActivityInstanceId,
  value: number,
  path: string,
  label: string,
  issues: ActivityValidationIssue[]
): void {
  if (!Number.isInteger(value) || value < 0) {
    issues.push({
      activityId,
      scope: 'pedagogical',
      code: 'INVALID_REWARD_STARS',
      path,
      message: `${label} doit être un entier >= 0 (reçu ${String(value)}).`,
    });
  }
}

function checkAllowedLexicalTokens(
  activityId: ActivityInstanceId,
  params: ParamsMap,
  catalog: LexicalCatalog,
  issues: ActivityValidationIssue[]
): string[] | null {
  const tokens = parseCsvParam(params, 'allowedLexicalIds');
  if (tokens === null) return null;
  if (tokens.length === 0) {
    issues.push({
      activityId,
      scope: 'pedagogical',
      code: 'EMPTY_WORD_POOL',
      path: `$.activities[${activityId}].params.allowedLexicalIds`,
      message: 'allowedLexicalIds ne peut pas être vide.',
    });
    return tokens;
  }
  const { unknownTokens } = resolveLexicalTokens(tokens, catalog);
  for (const token of unknownTokens) {
    issues.push({
      activityId,
      scope: 'engine',
      code: 'UNKNOWN_LEXICAL_ID',
      path: `$.activities[${activityId}].params.allowedLexicalIds`,
      message: `Référence lexicale inconnue dans LexicalCatalog : "${token}".`,
    });
  }
  return tokens;
}

// ============================================================================
// Per-Activity / Tool Instance Validation (Pedagogical vs Engine Compatibility)
// ============================================================================

function resolveActivityResourceSetContext(
  activity: ActivityConfig,
  curriculum: ValidatedCurriculum | undefined,
  resources: CurriculumResourceBundle | undefined,
  issues?: ActivityValidationIssue[]
): {
  readonly resourceSetId?: string;
  readonly resolvedSet: ResolvedResourceSet | null;
} {
  const rsId = resolveActivityResourceSetId(activity);
  if (!rsId && activity.exerciseType === undefined) {
    return { resolvedSet: null };
  }
  if (!curriculum || !resources) {
    if (rsId && issues) {
      issues.push({
        activityId: activity.id,
        scope: 'pedagogical',
        code: 'UNKNOWN_RESOURCE_SET_ID',
        path: `$.activities[${activity.id}].resourceSetId`,
        message: `Le lot de ressources "${rsId}" nécessite le contexte du curriculum.`,
      });
    }
    return { ...(rsId ? { resourceSetId: rsId } : {}), resolvedSet: null };
  }

  const compat = validateActivityResourceCompatibility(activity, curriculum, resources);
  if (issues) {
    for (const issue of compat.issues) {
      issues.push({
        activityId: activity.id,
        scope: issue.code === 'EMPTY_RESOURCE_SET' ? 'pedagogical' : 'engine',
        code: issue.code,
        path: issue.path,
        message: issue.message,
      });
    }
  }
  return {
    ...(rsId ? { resourceSetId: rsId } : {}),
    resolvedSet: compat.resolvedSet,
  };
}

function validatePracticeActivity(
  activity: ActivityConfig,
  set: ResolvedResourceSet | null,
  resources: CurriculumResourceBundle | undefined,
  issues: ActivityValidationIssue[]
): void {
  const path = '$.activities[' + activity.id + ']';
  const add = (field: string, message: string, code: ActivityValidationCode = 'INCOMPATIBLE_TOOL_PARAMS') => {
    issues.push({ activityId: activity.id, scope: 'engine', code, path: path + field, message });
  };
  if (!activity.exerciseType) add('.exerciseType', 'Indique un type d’exercice.', 'UNSUPPORTED_EXERCISE_TYPE');
  if (!resolveActivityResourceSetId(activity)) add('.resourceSetId', 'Indique un lot de ressources.', 'UNKNOWN_RESOURCE_SET_ID');
  if (activity.difficulties.length === 0) add('.difficulties', 'Indique au moins une difficulté.', 'EMPTY_DIFFICULTIES');
  if (activity.usesDynamicEnrichment || activity.consumesDynamicCache) {
    add('.usesDynamicEnrichment', 'Cet exercice utilise le catalogue statique.');
  }
  for (const difficulty of activity.difficulties) {
    const paramPath = '.difficulties[' + difficulty.id + '].params';
    const params = { ...activity.params, ...difficulty.params };
    const ranges = {
      minLetters: [1, 120], maxLetters: [1, 120], questionsPerSession: [1, 30], rewardStars: [0, Number.MAX_SAFE_INTEGER],
      ...(activity.toolId === 'pronunciation-studio' && { maxRecordingMs: [MIN_VOCAL_RECORDING_MS, MAX_VOCAL_RECORDING_MS] }),
    } as const;
    const values: ParamsMap = { ...params, questionsPerSession: params.questionsPerSession ?? activity.questionsPerSession,
      rewardStars: params.rewardStars ?? activity.rewardStars };
    for (const [key, [min, max]] of Object.entries(ranges)) {
      const value = values[key];
      if (value !== undefined && (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max)) {
        add(paramPath + '.' + key, key + ' doit être un entier entre ' + min + ' et ' + max + '.');
      }
    }
    for (const key of ['showModel', 'showGuide', 'audioEnabled'] as const) {
      if (params[key] !== undefined && typeof params[key] !== 'boolean') add(paramPath + '.' + key, key + ' doit être un booléen.');
    }
    if (activity.toolId === 'pronunciation-studio') {
      const criterion = VOCAL_CRITERIA[set?.definition.contentType as VocalContentType];
      if (set && params.evaluationCriterion !== undefined && params.evaluationCriterion !== criterion) {
        add(paramPath + '.evaluationCriterion', 'Le critère doit correspondre au type de contenu : ' + criterion + '.');
      }
      if (params.instructionFr !== undefined && (typeof params.instructionFr !== 'string' || !params.instructionFr.trim() || params.instructionFr.length > 240)) {
        add(paramPath + '.instructionFr', 'Indique une consigne de 1 à 240 caractères.');
      }
    }
    if (Number(params.minLetters ?? 1) > Number(params.maxLetters ?? 120)) {
      add(paramPath, 'minLetters doit être inférieur ou égal à maxLetters.');
    }
    if (activity.exerciseType === 'dictation' && params.audioEnabled === false) {
      add(paramPath + '.audioEnabled', 'La dictée exige un modèle audio.');
    }
    if (activity.exerciseType === 'copy' && params.showModel === false) {
      add(paramPath + '.showModel', 'La copie exige un modèle visible.');
    }
    if (set && resources) {
      const { items } = resolvePracticeDifficulty(activity, difficulty, set, resources);
      if (items.length === 0) {
        add('.resourceSetId', 'Aucune ressource utilisable pour la difficulté ' + difficulty.id + '.', 'EMPTY_RESOURCE_SET');
      }
      if (activity.exerciseType === 'guided-trace' && params.showModel === false &&
          (params.showGuide === false || items.some((item) => !ARABIC_LETTERS.some((letter) => letter.id === item.id && letter.tracePoints.length > 1)))) {
        add(paramPath + '.showModel', 'Un modèle visuel est requis pour les contenus sans trajectoire.');
      }
    }
  }
}

export function validateActivityCurriculumConfig(
  activity: ActivityConfig | null | undefined,
  catalog: LexicalCatalog = getDefaultStaticLexicalCatalog(),
  resources?: CurriculumResourceBundle,
  curriculum?: ValidatedCurriculum
): ActivityConfigValidationResult {
  if (!activity) {
    return buildValidationResult('alphabet', [
      {
        activityId: 'alphabet',
        scope: 'pedagogical',
        code: 'MISSING_ACTIVITY',
        path: '$.activities',
        message: 'Configuration d’activité absente.',
      },
    ]);
  }

  const issues: ActivityValidationIssue[] = [];
  const id = activity.id;
  const params = activity.params;

  const binding = normalizeActivityToolBinding(activity);
  if (!binding.valid) {
    const code: ActivityValidationCode =
      binding.code === 'MISSING_TOOL_ID' ? 'UNKNOWN_TOOL_ID' : binding.code;
    issues.push({
      activityId: id,
      scope: 'engine',
      code,
      path: `$.activities[${id}]${binding.pathSuffix}`,
      message: binding.message,
    });
    return buildValidationResult(id, issues);
  }

  const { toolId, mode } = binding;
  const effectiveResources =
    resources ?? (curriculum ? getStructuralResourcesForCurriculum(curriculum) : undefined);

  // Number explorer handles its own resourceSet validation cleanly inside numbersConfig.ts
  const { resolvedSet } =
    toolId === 'number-explorer'
      ? { resolvedSet: null }
      : resolveActivityResourceSetContext(activity, curriculum, effectiveResources, issues);

  if (mode === 'practice') {
    validatePracticeActivity(activity, resolvedSet, effectiveResources, issues);
    return buildValidationResult(id, issues, binding);
  }

  const rsLetterIds =
    resolvedSet && resolvedSet.letterIds.length > 0 ? resolvedSet.letterIds : null;
  const rsLexicalIds =
    resolvedSet && resolvedSet.lexicalIds.length > 0 ? resolvedSet.lexicalIds : null;
  const rsSlateIds =
    resolvedSet && resolvedSet.slateIds.length > 0 ? resolvedSet.slateIds : null;
  const rsAnimalIds =
    resolvedSet && resolvedSet.animalModelIds.length > 0 ? resolvedSet.animalModelIds : null;

  const checkEffectiveAllowedLetters = (minCount: number): readonly ArabicLetter[] => {
    const paramLetters = checkAllowedLetters(id, params, minCount, issues);
    if (!rsLetterIds) return paramLetters;
    const paramAllowedIds = parseCsvParam(params, 'allowedLetterIds');
    const mergedIds = intersectOptionalIdLists(paramAllowedIds, rsLetterIds);
    const { letters } = resolveLettersFromIds(mergedIds);
    if (letters.length < minCount) {
      issues.push({
        activityId: id,
        scope: 'pedagogical',
        code: 'EMPTY_LETTERS',
        path: `$.activities[${id}].resourceSetId`,
        message: `Le lot de ressources ne laisse que ${letters.length} lettre(s) éligible(s) pour "${id}" (minimum ${minCount}).`,
      });
    }
    return letters;
  };

  switch (toolId) {
    case 'lexical-explorer': {
      checkEffectiveAllowedLetters(1);
      return buildValidationResult(id, issues, binding);
    }

    case 'creative-canvas': {
      const rewardStars = activity.rewardStars ?? 2;
      checkNonNegativeInt(id, rewardStars, `$.activities[${id}].rewardStars`, 'rewardStars', issues);
      checkEffectiveAllowedLetters(1);
      const allowedAnimalIds = parseCsvParam(params, 'allowedAnimalIds');
      if (allowedAnimalIds !== null) {
        const historicalAnimals = catalog.reconstructHistoricalSets().animalDrawingModels;
        const knownAnimalIds = new Set(historicalAnimals.map((o) => o.id));
        const validIds = allowedAnimalIds.filter((aid) => knownAnimalIds.has(aid));
        for (const aid of allowedAnimalIds) {
          if (!knownAnimalIds.has(aid)) {
            issues.push({
              activityId: id,
              scope: 'engine',
              code: 'UNKNOWN_ANIMAL_MODEL_ID',
              path: `$.activities[${id}].params.allowedAnimalIds`,
              message: `Modèle de dessin animalier inconnu : "${aid}".`,
            });
          }
        }
        const mergedAnimalIds = intersectOptionalIdLists(validIds, rsAnimalIds);
        if (!mergedAnimalIds || mergedAnimalIds.length === 0) {
          issues.push({
            activityId: id,
            scope: 'pedagogical',
            code: 'EMPTY_ANIMAL_MODELS',
            path: `$.activities[${id}].params.allowedAnimalIds`,
            message: 'allowedAnimalIds doit contenir au moins un modèle animalier valide compatible avec le lot.',
          });
        }
      }
      return buildValidationResult(id, issues, binding);
    }

    case 'qcm-recognition': {
      const letters = checkEffectiveAllowedLetters(2);
      const questionsPerSession = activity.questionsPerSession ?? 8;
      if (!Number.isInteger(questionsPerSession) || questionsPerSession < 1) {
        issues.push({
          activityId: id,
          scope: 'pedagogical',
          code: 'INVALID_SESSION_COUNT',
          path: `$.activities[${id}].questionsPerSession`,
          message: `questionsPerSession doit être >= 1 (reçu ${String(questionsPerSession)}).`,
        });
      }
      const choicesCount = readIntParam(params, 'choicesCount') ?? 4;
      if (!Number.isInteger(choicesCount) || choicesCount < 2) {
        issues.push({
          activityId: id,
          scope: 'pedagogical',
          code: 'INVALID_CHOICES_COUNT',
          path: `$.activities[${id}].params.choicesCount`,
          message: `choicesCount doit être un entier >= 2 (reçu ${String(choicesCount)}).`,
        });
      } else {
        if (choicesCount > MAX_LETTER_HUNT_CHOICES) {
          issues.push({
            activityId: id,
            scope: 'engine',
            code: 'ENGINE_CHOICES_UNSUPPORTED',
            path: `$.activities[${id}].params.choicesCount`,
            message: `choicesCount=${choicesCount} dépasse la capacité moteur (${MAX_LETTER_HUNT_CHOICES}).`,
          });
        }
        if (letters.length > 0 && choicesCount > letters.length) {
          issues.push({
            activityId: id,
            scope: 'pedagogical',
            code: 'CHOICES_EXCEED_LETTERS',
            path: `$.activities[${id}].params.choicesCount`,
            message: `choicesCount (${choicesCount}) dépasse le nombre de lettres autorisées (${letters.length}).`,
          });
        }
      }
      checkNonNegativeInt(id, activity.rewardStars ?? 2, `$.activities[${id}].rewardStars`, 'rewardStars', issues);
      checkNonNegativeInt(id, readIntParam(params, 'retryRewardStars') ?? 1, `$.activities[${id}].params.retryRewardStars`, 'retryRewardStars', issues);
      checkNonNegativeInt(id, readIntParam(params, 'highScoreBonusStars') ?? 3, `$.activities[${id}].params.highScoreBonusStars`, 'highScoreBonusStars', issues);
      checkNonNegativeInt(id, readIntParam(params, 'standardBonusStars') ?? 1, `$.activities[${id}].params.standardBonusStars`, 'standardBonusStars', issues);
      const highScoreThreshold = readIntParam(params, 'highScoreThreshold') ?? Math.min(7, questionsPerSession);
      if (!Number.isInteger(highScoreThreshold) || highScoreThreshold < 1 || (Number.isInteger(questionsPerSession) && questionsPerSession >= 1 && highScoreThreshold > questionsPerSession)) {
        issues.push({
          activityId: id,
          scope: 'pedagogical',
          code: 'INVALID_THRESHOLD',
          path: `$.activities[${id}].params.highScoreThreshold`,
          message: `highScoreThreshold (${String(highScoreThreshold)}) doit être compris entre 1 et questionsPerSession (${String(questionsPerSession)}).`,
        });
      }
      const focusMode = readStringParam(params, 'focusMode') ?? mode;
      if (focusMode !== 'default' && focusMode !== 'syllables-and-forms') {
        issues.push({
          activityId: id,
          scope: 'engine',
          code: 'ENGINE_UNSUPPORTED_TARGET_TYPE',
          path: `$.activities[${id}].params.focusMode`,
          message: `focusMode "${focusMode}" non supporté par qcm-recognition (attendu "default" ou "syllables-and-forms").`,
        });
      }
      return buildValidationResult(id, issues, binding);
    }

    case 'tile-assembly': {
      checkEffectiveAllowedLetters(1);
      const paramLexicalIds = checkAllowedLexicalTokens(id, params, catalog, issues);
      const allowedLexicalIds = intersectOptionalIdLists(paramLexicalIds, rsLexicalIds);
      const questionsPerSession = activity.questionsPerSession ?? 6;
      if (!Number.isInteger(questionsPerSession) || questionsPerSession < 1) {
        issues.push({
          activityId: id,
          scope: 'pedagogical',
          code: 'INVALID_SESSION_COUNT',
          path: `$.activities[${id}].questionsPerSession`,
          message: `questionsPerSession doit être >= 1 (reçu ${String(questionsPerSession)}).`,
        });
      }
      const minWordLetters = Math.max(
        readIntParam(params, 'minWordLetters') ?? 3,
        resolvedSet?.definition.minWordLetters ?? 2
      );
      const declaredMaxWordLetters = readIntParam(params, 'maxWordLetters') ?? 5;
      const maxWordLetters = Math.min(
        declaredMaxWordLetters,
        resolvedSet?.definition.maxWordLetters ?? MAX_WORD_BUILDER_LENGTH
      );
      if (!Number.isInteger(minWordLetters) || !Number.isInteger(maxWordLetters) || minWordLetters < 2 || minWordLetters > maxWordLetters) {
        issues.push({
          activityId: id,
          scope: 'pedagogical',
          code: 'INVALID_WORD_LENGTH_BOUNDS',
          path: `$.activities[${id}].params`,
          message: `Bornes minWordLetters..maxWordLetters invalides (${String(minWordLetters)}..${String(maxWordLetters)}).`,
        });
      } else if (declaredMaxWordLetters > MAX_WORD_BUILDER_LENGTH) {
        issues.push({
          activityId: id,
          scope: 'engine',
          code: 'ENGINE_WORD_LENGTH_UNSUPPORTED',
          path: `$.activities[${id}].params.maxWordLetters`,
          message: `maxWordLetters=${declaredMaxWordLetters} dépasse la limite moteur (${MAX_WORD_BUILDER_LENGTH}).`,
        });
      }
      checkNonNegativeInt(id, activity.rewardStars ?? 3, `$.activities[${id}].rewardStars`, 'rewardStars', issues);
      checkNonNegativeInt(id, readIntParam(params, 'completionBonusStars') ?? 2, `$.activities[${id}].params.completionBonusStars`, 'completionBonusStars', issues);

      if (!activity.difficulties || activity.difficulties.length === 0) {
        issues.push({
          activityId: id,
          scope: 'pedagogical',
          code: 'EMPTY_DIFFICULTIES',
          path: `$.activities[${id}].difficulties`,
          message: `${id} doit déclarer au moins une difficulté.`,
        });
      } else {
        if (
          activity.defaultDifficultyId &&
          !activity.difficulties.some((d) => d.id === activity.defaultDifficultyId)
        ) {
          issues.push({
            activityId: id,
            scope: 'pedagogical',
            code: 'UNKNOWN_DEFAULT_DIFFICULTY',
            path: `$.activities[${id}].defaultDifficultyId`,
            message: `defaultDifficultyId "${activity.defaultDifficultyId}" introuvable.`,
          });
        }
        for (const diff of activity.difficulties) {
          const distractorCount = readIntParam(diff.params, 'distractorCount') ?? 0;
          if (!Number.isInteger(distractorCount) || distractorCount < 0) {
            issues.push({
              activityId: id,
              scope: 'pedagogical',
              code: 'INVALID_DISTRACTOR_COUNT',
              path: `$.activities[${id}].difficulties[${diff.id}].params.distractorCount`,
              message: `distractorCount invalide (${String(distractorCount)}).`,
            });
          } else if (distractorCount > MAX_WORD_BUILDER_DISTRACTORS) {
            issues.push({
              activityId: id,
              scope: 'engine',
              code: 'ENGINE_DISTRACTORS_UNSUPPORTED',
              path: `$.activities[${id}].difficulties[${diff.id}].params.distractorCount`,
              message: `distractorCount=${distractorCount} dépasse la capacité moteur (${MAX_WORD_BUILDER_DISTRACTORS}).`,
            });
          }
        }
      }

      if (Number.isInteger(minWordLetters) && Number.isInteger(maxWordLetters) && minWordLetters <= maxWordLetters) {
        const staticPool = effectiveResources ? effectiveResources.completeStaticWords : getAllVerifiedLocalWords(null);
        const candidates = filterWordEntriesByAllowedLexicalIds(
          staticPool,
          allowedLexicalIds,
          catalog
        ).filter((w) => {
          const len = extractBaseArabicLetters(w.arabicWord).length;
          return len >= minWordLetters && len <= maxWordLetters;
        });
        if (candidates.length === 0) {
          issues.push({
            activityId: id,
            scope: 'pedagogical',
            code: 'EMPTY_WORD_POOL',
            path: `$.activities[${id}].params`,
            message: `Aucun mot éligible de ${minWordLetters} à ${maxWordLetters} lettres dans le catalogue lexical configuré.`,
          });
        }
      }
      return buildValidationResult(id, issues, binding);
    }

    case 'writing-slate': {
      checkNonNegativeInt(id, activity.rewardStars ?? 3, `$.activities[${id}].rewardStars`, 'rewardStars', issues);
      if (activity.questionsPerSession !== undefined) {
        if (!Number.isInteger(activity.questionsPerSession) || activity.questionsPerSession < 1 || activity.questionsPerSession > 30) {
          issues.push({
            activityId: id,
            scope: 'pedagogical',
            code: 'INVALID_SESSION_COUNT',
            path: `$.activities[${id}].questionsPerSession`,
            message: `questionsPerSession doit être un entier entre 1 et 30 (reçu ${String(activity.questionsPerSession)}).`,
          });
        }
      }

      const paramContentType = readStringParam(params, 'contentType');
      const rsContentType = resolvedSet?.definition.contentType;
      if (paramContentType && rsContentType && paramContentType !== rsContentType) {
        issues.push({
          activityId: id,
          scope: 'engine',
          code: 'INCOMPATIBLE_TOOL_PARAMS',
          path: `$.activities[${id}].params.contentType`,
          message: `contentType="${paramContentType}" contredit le lot de ressources ("${rsContentType}").`,
        });
      }

      const resolvedContentTypeRaw =
        paramContentType ?? rsContentType ?? (mode === 'word-gap-trace' ? 'word' : 'letter');
      if (
        resolvedContentTypeRaw !== 'letter' &&
        resolvedContentTypeRaw !== 'syllable' &&
        resolvedContentTypeRaw !== 'word' &&
        resolvedContentTypeRaw !== 'sentence'
      ) {
        issues.push({
          activityId: id,
          scope: 'engine',
          code: 'ENGINE_UNSUPPORTED_TARGET_TYPE',
          path: `$.activities[${id}].params.contentType`,
          message: `writing-slate supporte letter, syllable, word et sentence (reçu "${resolvedContentTypeRaw}").`,
        });
      }

      const rawExerciseParam = readStringParam(params, 'exerciseType');
      const effectiveRawExercise = activity.exerciseType ?? rawExerciseParam;
      const normalizedEx = normalizeWritingExerciseStyle(effectiveRawExercise, mode, resolvedContentTypeRaw);
      if (effectiveRawExercise !== undefined && normalizedEx === null) {
        issues.push({
          activityId: id,
          scope: 'engine',
          code: 'UNSUPPORTED_EXERCISE_TYPE',
          path: `$.activities[${id}].exerciseType`,
          message: `Type d'exercice non supporté par writing-slate : "${String(effectiveRawExercise)}".`,
        });
      }

      const allowedSlateIds = parseCsvParam(params, 'allowedSlateIds');
      if (
        mode === 'isolated-trace' &&
        allowedSlateIds !== null &&
        resolvedContentTypeRaw !== 'word' &&
        effectiveRawExercise !== 'complete' &&
        effectiveRawExercise !== 'word-gap-trace'
      ) {
        issues.push({
          activityId: id,
          scope: 'engine',
          code: 'INCOMPATIBLE_TOOL_PARAMS',
          path: `$.activities[${id}].params.allowedSlateIds`,
          message:
            'Le paramètre allowedSlateIds est réservé au mode "word-gap-trace" / contenu mot de writing-slate.',
        });
      }

      if (params && 'allowedLetterIds' in params) {
        checkEffectiveAllowedLetters(1);
      } else if (resolvedContentTypeRaw === 'letter') {
        checkEffectiveAllowedLetters(1);
      }

      const paramLexicalIds = checkAllowedLexicalTokens(id, params, catalog, issues);
      const minWordLetters = readIntParam(params, 'minWordLetters');
      const maxWordLetters = readIntParam(params, 'maxWordLetters');
      if (
        (minWordLetters !== undefined && (!Number.isInteger(minWordLetters) || minWordLetters < 1 || minWordLetters > 12)) ||
        (maxWordLetters !== undefined && (!Number.isInteger(maxWordLetters) || maxWordLetters < 1 || maxWordLetters > 12)) ||
        (minWordLetters !== undefined && maxWordLetters !== undefined && minWordLetters > maxWordLetters)
      ) {
        issues.push({
          activityId: id,
          scope: 'pedagogical',
          code: 'INVALID_WORD_LENGTH_BOUNDS',
          path: `$.activities[${id}].params`,
          message: `Bornes minWordLetters..maxWordLetters invalides (${String(minWordLetters)}..${String(maxWordLetters)}).`,
        });
      }

      const minSentenceWords = readIntParam(params, 'minSentenceWords');
      const maxSentenceWords = readIntParam(params, 'maxSentenceWords');
      if (
        (minSentenceWords !== undefined && (!Number.isInteger(minSentenceWords) || minSentenceWords < 1)) ||
        (maxSentenceWords !== undefined && (!Number.isInteger(maxSentenceWords) || maxSentenceWords < 1)) ||
        (minSentenceWords !== undefined && maxSentenceWords !== undefined && minSentenceWords > maxSentenceWords)
      ) {
        issues.push({
          activityId: id,
          scope: 'pedagogical',
          code: 'INVALID_BOUNDS',
          path: `$.activities[${id}].params`,
          message: `Bornes minSentenceWords..maxSentenceWords invalides (${String(minSentenceWords)}..${String(maxSentenceWords)}).`,
        });
      }

      if (
        activity.defaultDifficultyId &&
        !activity.difficulties.some((d) => d.id === activity.defaultDifficultyId)
      ) {
        issues.push({
          activityId: id,
          scope: 'pedagogical',
          code: 'UNKNOWN_DEFAULT_DIFFICULTY',
          path: `$.activities[${id}].defaultDifficultyId`,
          message: `defaultDifficultyId "${activity.defaultDifficultyId}" introuvable.`,
        });
      }
      for (const diff of activity.difficulties) {
        const q = readIntParam(diff.params, 'questionsPerSession');
        if (q !== undefined && (!Number.isInteger(q) || q < 1 || q > 30)) {
          issues.push({
            activityId: id,
            scope: 'pedagogical',
            code: 'INVALID_SESSION_COUNT',
            path: `$.activities[${id}].difficulties[${diff.id}].params.questionsPerSession`,
            message: `questionsPerSession doit être entre 1 et 30 (reçu ${String(q)}).`,
          });
        }
      }

      const mergedSlateIds = intersectOptionalIdLists(allowedSlateIds, rsSlateIds);
      if (mergedSlateIds !== null && (mode === 'word-gap-trace' || allowedSlateIds !== null)) {
        const historicalSlate = catalog.reconstructHistoricalSets().slateWords;
        const knownSlateIds = effectiveResources
          ? effectiveResources.allDeclaredSlateIds
          : new Set(historicalSlate.map((o) => o.id));
        const validIds = mergedSlateIds.filter((sid) => knownSlateIds.has(sid));
        for (const sid of allowedSlateIds ?? []) {
          if (!knownSlateIds.has(sid)) {
            issues.push({
              activityId: id,
              scope: 'engine',
              code: 'UNKNOWN_SLATE_WORD_ID',
              path: `$.activities[${id}].params.allowedSlateIds`,
              message: `Mot d'ardoise inconnu : "${sid}".`,
            });
          }
        }
        if (validIds.length === 0 && (allowedSlateIds !== null || id === 'draw-missing-letter')) {
          issues.push({
            activityId: id,
            scope: 'pedagogical',
            code: 'EMPTY_SLATE_WORDS',
            path: `$.activities[${id}].params.allowedSlateIds`,
            message: 'Le lot de mots d’ardoise doit contenir au moins un mot valide.',
          });
        }
      }

      if (
        issues.length === 0 &&
        effectiveResources &&
        (resolvedContentTypeRaw === 'letter' ||
          resolvedContentTypeRaw === 'syllable' ||
          resolvedContentTypeRaw === 'word' ||
          resolvedContentTypeRaw === 'sentence')
      ) {
        const items = buildWritingSlateItemsForParams({
          contentType: resolvedContentTypeRaw,
          exerciseStyle: normalizedEx ?? 'copy',
          params,
          resolvedSet,
          resources: effectiveResources,
          languageId: curriculum?.metadata.languageId ?? 'ar',
          allowedLexicalIdsOverride: intersectOptionalIdLists(paramLexicalIds, rsLexicalIds),
        });
        if (items.length === 0) {
          issues.push({
            activityId: id,
            scope: 'pedagogical',
            code: 'EMPTY_RESOURCE_SET',
            path: `$.activities[${id}]`,
            message: `Aucun élément éligible (${resolvedContentTypeRaw}) pour l'instance d'ardoise "${id}".`,
          });
        }
      }
      return buildValidationResult(id, issues, binding);
    }

    case 'pair-matching': {
      const paramLexicalIds = checkAllowedLexicalTokens(id, params, catalog, issues);
      const allowedLexicalIds = intersectOptionalIdLists(paramLexicalIds, rsLexicalIds);
      if (mode === 'memory-flip') {
        const pairsCount = readIntParam(params, 'pairsCount') ?? 6;
        if (!Number.isInteger(pairsCount) || pairsCount < 2) {
          issues.push({
            activityId: id,
            scope: 'pedagogical',
            code: 'INVALID_PAIRS_COUNT',
            path: `$.activities[${id}].params.pairsCount`,
            message: `pairsCount doit être un entier >= 2 (reçu ${String(pairsCount)}).`,
          });
        } else if (pairsCount > MAX_MEMORY_PAIRS) {
          issues.push({
            activityId: id,
            scope: 'engine',
            code: 'ENGINE_PAIRS_UNSUPPORTED',
            path: `$.activities[${id}].params.pairsCount`,
            message: `pairsCount=${pairsCount} dépasse la limite moteur (${MAX_MEMORY_PAIRS}).`,
          });
        }
        const fastMovesThreshold = readIntParam(params, 'fastMovesThreshold') ?? 10;
        if (!Number.isInteger(fastMovesThreshold) || (Number.isInteger(pairsCount) && fastMovesThreshold < pairsCount)) {
          issues.push({
            activityId: id,
            scope: 'pedagogical',
            code: 'INVALID_THRESHOLD',
            path: `$.activities[${id}].params.fastMovesThreshold`,
            message: `fastMovesThreshold (${String(fastMovesThreshold)}) doit être >= pairsCount (${String(pairsCount)}).`,
          });
        }
        checkNonNegativeInt(id, readIntParam(params, 'fastRewardStars') ?? 6, `$.activities[${id}].params.fastRewardStars`, 'fastRewardStars', issues);
        checkNonNegativeInt(id, readIntParam(params, 'standardRewardStars') ?? 4, `$.activities[${id}].params.standardRewardStars`, 'standardRewardStars', issues);

        const staticPool = effectiveResources ? effectiveResources.completeStaticWords : getAllVerifiedLocalWords(null);
        const eligible = filterWordEntriesByAllowedLexicalIds(
          staticPool,
          allowedLexicalIds,
          catalog
        );
        const uniqueVisualCount = countUniqueVisualEntries(eligible);
        if (Number.isInteger(pairsCount) && pairsCount >= 2 && uniqueVisualCount < pairsCount) {
          issues.push({
            activityId: id,
            scope: 'pedagogical',
            code: 'INSUFFICIENT_UNIQUE_VISUAL_WORDS',
            path: `$.activities[${id}].params.pairsCount`,
            message: `Seulement ${uniqueVisualCount} visuel(s) distinct(s) disponibles pour ${pairsCount} paires demandées.`,
          });
        }
        return buildValidationResult(id, issues, binding);
      }

      // mode === 'drag-and-drop'
      const rewardMin = readIntParam(params, 'rewardStarsMin') ?? 1;
      const rewardMax = readIntParam(params, 'rewardStarsMax') ?? 10;
      if (!Number.isInteger(rewardMin) || !Number.isInteger(rewardMax) || rewardMin < 0 || rewardMin > rewardMax) {
        issues.push({
          activityId: id,
          scope: 'pedagogical',
          code: 'INVALID_REWARD_STARS',
          path: `$.activities[${id}].params`,
          message: `Plage rewardStarsMin..rewardStarsMax invalide (${String(rewardMin)}..${String(rewardMax)}).`,
        });
      }
      if (!activity.difficulties || activity.difficulties.length === 0) {
        issues.push({
          activityId: id,
          scope: 'pedagogical',
          code: 'EMPTY_DIFFICULTIES',
          path: `$.activities[${id}].difficulties`,
          message: `${id} (mode drag-and-drop) doit déclarer au moins une difficulté.`,
        });
        return buildValidationResult(id, issues, binding);
      }
      if (
        activity.defaultDifficultyId &&
        !activity.difficulties.some((d) => d.id === activity.defaultDifficultyId)
      ) {
        issues.push({
          activityId: id,
          scope: 'pedagogical',
          code: 'UNKNOWN_DEFAULT_DIFFICULTY',
          path: `$.activities[${id}].defaultDifficultyId`,
          message: `defaultDifficultyId "${activity.defaultDifficultyId}" introuvable.`,
        });
      }
      const staticPool = effectiveResources ? effectiveResources.completeStaticWords : getAllVerifiedLocalWords(null);
      const eligible = filterWordEntriesByAllowedLexicalIds(
        staticPool,
        allowedLexicalIds,
        catalog
      );
      const uniqueVisualCount = countUniqueVisualEntries(eligible);
      for (const diff of activity.difficulties) {
        const diffPath = `$.activities[${id}].difficulties[${diff.id}]`;
        const pairsCount =
          readIntParam(diff.params, 'pairsCount') ??
          readIntParam(diff.params, 'wordsCount');
        if (pairsCount === undefined || !Number.isInteger(pairsCount) || pairsCount < 2) {
          issues.push({
            activityId: id,
            scope: 'pedagogical',
            code: 'INVALID_PAIRS_COUNT',
            path: `${diffPath}.params.pairsCount`,
            message: `pairsCount doit être un entier >= 2 (reçu ${String(pairsCount)}).`,
          });
        } else {
          if (pairsCount > MAX_TREASURE_PAIRS) {
            issues.push({
              activityId: id,
              scope: 'engine',
              code: 'ENGINE_PAIRS_UNSUPPORTED',
              path: `${diffPath}.params.pairsCount`,
              message: `pairsCount=${pairsCount} dépasse la capacité moteur (${MAX_TREASURE_PAIRS}).`,
            });
          }
          if (uniqueVisualCount < pairsCount) {
            issues.push({
              activityId: id,
              scope: 'pedagogical',
              code: 'INSUFFICIENT_UNIQUE_VISUAL_WORDS',
              path: `${diffPath}.params.pairsCount`,
              message: `Seulement ${uniqueVisualCount} visuel(s) distinct(s) disponibles pour ${pairsCount} mots demandés.`,
            });
          }
        }
      }
      return buildValidationResult(id, issues, binding);
    }

    case 'sequence-ordering': {
      if (!activity.difficulties || activity.difficulties.length === 0) {
        issues.push({
          activityId: id,
          scope: 'pedagogical',
          code: 'EMPTY_DIFFICULTIES',
          path: `$.activities[${id}].difficulties`,
          message: `${id} doit déclarer au moins un groupe de lettres.`,
        });
        return buildValidationResult(id, issues, binding);
      }
      if (
        activity.defaultDifficultyId &&
        !activity.difficulties.some((d) => d.id === activity.defaultDifficultyId)
      ) {
        issues.push({
          activityId: id,
          scope: 'pedagogical',
          code: 'UNKNOWN_DEFAULT_DIFFICULTY',
          path: `$.activities[${id}].defaultDifficultyId`,
          message: `defaultDifficultyId "${activity.defaultDifficultyId}" introuvable.`,
        });
      }
      for (const diff of activity.difficulties) {
        const diffPath = `$.activities[${id}].difficulties[${diff.id}]`;
        const explicitLetterIds = parseCsvParam(diff.params, 'letterIds');
        if (rsLetterIds) {
          const group = explicitLetterIds
            ? resolveLettersFromIds(explicitLetterIds).letters
            : ARABIC_LETTERS.filter((letter) =>
              letter.order >= (readIntParam(diff.params, 'startOrder') ?? Infinity) &&
              letter.order <= (readIntParam(diff.params, 'endOrder') ?? -Infinity));
          if (group.filter((letter) => rsLetterIds.includes(letter.id)).length < 2) {
            issues.push({
              activityId: id, scope: 'pedagogical', code: 'INVALID_LETTER_RANGE', path: diffPath,
              message: 'Le lot et la difficulté doivent partager au moins deux lettres.',
            });
          }
        }
        if (explicitLetterIds !== null) {
          const { letters, unknownIds } = resolveLettersFromIds(explicitLetterIds);
          for (const uid of unknownIds) {
            issues.push({
              activityId: id,
              scope: 'engine',
              code: 'UNKNOWN_LETTER_ID',
              path: `${diffPath}.params.letterIds`,
              message: `Identifiant de lettre inconnu : "${uid}".`,
            });
          }
          if (letters.length < 2) {
            issues.push({
              activityId: id,
              scope: 'pedagogical',
              code: 'INVALID_LETTER_RANGE',
              path: `${diffPath}.params.letterIds`,
              message: `Le groupe "${diff.id}" doit contenir au moins 2 lettres valides.`,
            });
          }
        } else {
          const startOrder = readIntParam(diff.params, 'startOrder');
          const endOrder = readIntParam(diff.params, 'endOrder');
          if (
            startOrder === undefined ||
            endOrder === undefined ||
            !Number.isInteger(startOrder) ||
            !Number.isInteger(endOrder) ||
            startOrder >= endOrder
          ) {
            issues.push({
              activityId: id,
              scope: 'pedagogical',
              code: 'INVALID_LETTER_RANGE',
              path: `${diffPath}.params`,
              message: `Plage startOrder..endOrder invalide (${String(startOrder)}..${String(endOrder)}).`,
            });
          } else if (startOrder < MIN_LETTER_ORDER || endOrder > MAX_LETTER_ORDER) {
            issues.push({
              activityId: id,
              scope: 'engine',
              code: 'ENGINE_RANGE_UNSUPPORTED',
              path: `${diffPath}.params`,
              message: `Plage ${startOrder}..${endOrder} hors bornes moteur (${MIN_LETTER_ORDER}..${MAX_LETTER_ORDER}).`,
            });
          }
        }
        checkNonNegativeInt(id, readIntParam(diff.params, 'rewardStars') ?? 5, `${diffPath}.params.rewardStars`, 'rewardStars', issues);
      }
      return buildValidationResult(id, issues, binding);
    }

    case 'pronunciation-studio': {
      checkNonNegativeInt(id, activity.rewardStars ?? 2, `$.activities[${id}].rewardStars`, 'rewardStars', issues);
      if (activity.questionsPerSession !== undefined) {
        if (!Number.isInteger(activity.questionsPerSession) || activity.questionsPerSession < 1 || activity.questionsPerSession > 30) {
          issues.push({
            activityId: id,
            scope: 'pedagogical',
            code: 'INVALID_SESSION_COUNT',
            path: `$.activities[${id}].questionsPerSession`,
            message: `questionsPerSession doit être un entier entre 1 et 30 (reçu ${String(activity.questionsPerSession)}).`,
          });
        }
      }

      const paramTargetType = readStringParam(params, 'targetType');
      const exerciseTargetType =
        activity.exerciseType === 'pronounce-letter'
          ? 'letter'
          : activity.exerciseType === 'pronounce-syllable'
            ? 'syllable'
            : activity.exerciseType === 'pronounce-word'
              ? 'word'
              : activity.exerciseType === 'read-sentence'
                ? 'sentence'
                : undefined;

      if (mode !== 'default' && paramTargetType !== undefined && paramTargetType !== mode) {
        issues.push({
          activityId: id,
          scope: 'engine',
          code: 'ENGINE_UNSUPPORTED_TARGET_TYPE',
          path: `$.activities[${id}].params.targetType`,
          message: `Le mode "${mode}" de pronunciation-studio ne permet pas targetType="${paramTargetType}".`,
        });
      }

      const resolvedTargetTypeRaw =
        paramTargetType ??
        (mode !== 'default' ? mode : undefined) ??
        resolvedSet?.definition.contentType ??
        exerciseTargetType ??
        'letter';

      if (
        resolvedTargetTypeRaw !== 'letter' &&
        resolvedTargetTypeRaw !== 'syllable' &&
        resolvedTargetTypeRaw !== 'word' &&
        resolvedTargetTypeRaw !== 'sentence'
      ) {
        issues.push({
          activityId: id,
          scope: 'engine',
          code: 'ENGINE_UNSUPPORTED_TARGET_TYPE',
          path: `$.activities[${id}].params.targetType`,
          message: `pronunciation-studio supporte letter, syllable, word et sentence (reçu "${resolvedTargetTypeRaw}").`,
        });
      }

      if (
        resolvedSet?.definition.contentType &&
        resolvedSet.definition.contentType !== resolvedTargetTypeRaw
      ) {
        issues.push({
          activityId: id,
          scope: 'engine',
          code: 'INCOMPATIBLE_RESOURCE_CONTENT_TYPE',
          path: `$.activities[${id}].resourceSetId`,
          message: `Le lot "${resolvedSet.definition.id}" (${resolvedSet.definition.contentType}) ne correspond pas à targetType="${resolvedTargetTypeRaw}".`,
        });
      }

      const maxRecordingMs = readIntParam(params, 'maxRecordingMs');
      if (maxRecordingMs !== undefined && (!Number.isInteger(maxRecordingMs) || maxRecordingMs < 1000 || maxRecordingMs > 20000)) {
        issues.push({
          activityId: id,
          scope: 'engine',
          code: 'ENGINE_RANGE_UNSUPPORTED',
          path: `$.activities[${id}].params.maxRecordingMs`,
          message: `maxRecordingMs doit être compris entre 1000 et 20000 ms (reçu ${String(maxRecordingMs)}).`,
        });
      }

      if ((params && 'allowedLetterIds' in params) || resolvedTargetTypeRaw === 'letter') {
        checkEffectiveAllowedLetters(1);
      }

      const paramLexicalIds = checkAllowedLexicalTokens(id, params, catalog, issues);
      const minWordLetters = readIntParam(params, 'minWordLetters');
      const maxWordLetters = readIntParam(params, 'maxWordLetters');
      if (
        (minWordLetters !== undefined && (!Number.isInteger(minWordLetters) || minWordLetters < 1 || minWordLetters > 12)) ||
        (maxWordLetters !== undefined && (!Number.isInteger(maxWordLetters) || maxWordLetters < 1 || maxWordLetters > 12)) ||
        (minWordLetters !== undefined && maxWordLetters !== undefined && minWordLetters > maxWordLetters)
      ) {
        issues.push({
          activityId: id,
          scope: 'pedagogical',
          code: 'INVALID_WORD_LENGTH_BOUNDS',
          path: `$.activities[${id}].params`,
          message: `Bornes minWordLetters..maxWordLetters invalides (${String(minWordLetters)}..${String(maxWordLetters)}).`,
        });
      }

      if (
        activity.defaultDifficultyId &&
        !activity.difficulties.some((d) => d.id === activity.defaultDifficultyId)
      ) {
        issues.push({
          activityId: id,
          scope: 'pedagogical',
          code: 'UNKNOWN_DEFAULT_DIFFICULTY',
          path: `$.activities[${id}].defaultDifficultyId`,
          message: `defaultDifficultyId "${activity.defaultDifficultyId}" introuvable.`,
        });
      }
      for (const diff of activity.difficulties) {
        const q = readIntParam(diff.params, 'questionsPerSession');
        if (q !== undefined && (!Number.isInteger(q) || q < 1 || q > 30)) {
          issues.push({
            activityId: id,
            scope: 'pedagogical',
            code: 'INVALID_SESSION_COUNT',
            path: `$.activities[${id}].difficulties[${diff.id}].params.questionsPerSession`,
            message: `questionsPerSession doit être entre 1 et 30 (reçu ${String(q)}).`,
          });
        }
        const diffRec = readIntParam(diff.params, 'maxRecordingMs');
        if (diffRec !== undefined && (!Number.isInteger(diffRec) || diffRec < 1000 || diffRec > 20000)) {
          issues.push({
            activityId: id,
            scope: 'engine',
            code: 'ENGINE_RANGE_UNSUPPORTED',
            path: `$.activities[${id}].difficulties[${diff.id}].params.maxRecordingMs`,
            message: `maxRecordingMs doit être entre 1000 et 20000 ms (reçu ${String(diffRec)}).`,
          });
        }
      }

      if (
        issues.length === 0 &&
        effectiveResources &&
        (resolvedTargetTypeRaw === 'letter' ||
          resolvedTargetTypeRaw === 'syllable' ||
          resolvedTargetTypeRaw === 'word' ||
          resolvedTargetTypeRaw === 'sentence')
      ) {
        const vocalItems = buildVocalItemsForParams({
          targetType: resolvedTargetTypeRaw,
          params,
          resolvedSet,
          resources: effectiveResources,
          languageId: curriculum?.metadata.languageId ?? 'ar',
          allowedLexicalIdsOverride: intersectOptionalIdLists(paramLexicalIds, rsLexicalIds),
        });
        if (vocalItems.length === 0) {
          issues.push({
            activityId: id,
            scope: 'pedagogical',
            code: 'EMPTY_RESOURCE_SET',
            path: `$.activities[${id}]`,
            message: `Aucun élément éligible (${resolvedTargetTypeRaw}) pour l'instance vocale "${id}".`,
          });
        }
      }
      return buildValidationResult(id, issues, binding);
    }

    case 'number-explorer': {
      const numbersRes = validateNumbersActivityConfig(
        activity,
        undefined,
        curriculum,
        effectiveResources
      );
      for (const issue of numbersRes.issues) {
        issues.push({
          activityId: id,
          scope: issue.scope,
          code: issue.code as ActivityValidationCode,
          path: issue.path,
          message: issue.message,
        });
      }
      return buildValidationResult(id, issues, binding);
    }
  }
}

export function validateCurriculumActivitiesCompatibility(
  curriculum: ValidatedCurriculum,
  catalog?: LexicalCatalog,
  options?: {
    readonly implementedToolIds?: ReadonlySet<ToolId>;
    readonly implementedActivityIds?: ReadonlySet<string>;
    readonly resources?: CurriculumResourceBundle;
  }
): { valid: boolean; issues: readonly ActivityValidationIssue[] } {
  const implementedTools = options?.implementedToolIds ?? IMPLEMENTED_TOOL_IDS;
  const legacyImplemented = options?.implementedActivityIds;
  const resolvedResources = options?.resources ?? getStructuralResourcesForCurriculum(curriculum);
  const effectiveCatalog = catalog ?? resolvedResources.lexicalCatalog;
  const issues: ActivityValidationIssue[] = [];

  for (const activity of curriculum.activities) {
    if (!activity.enabled) continue;
    const binding = normalizeActivityToolBinding(activity);
    if (!binding.valid) {
      const res = validateActivityCurriculumConfig(
        activity,
        effectiveCatalog,
        resolvedResources,
        curriculum
      );
      issues.push(...res.issues);
      continue;
    }

    if (!implementedTools.has(binding.toolId)) {
      issues.push({
        activityId: activity.id,
        scope: 'engine',
        code: 'UNSUPPORTED_TOOL',
        path: `$.activities[${activity.id}].toolId`,
        message: `L'outil "${binding.toolId}" référencé par "${activity.id}" n'est pas implémenté dans cette version d'Alif.`,
      });
      continue;
    }

    if (
      legacyImplemented &&
      !legacyImplemented.has(activity.id) &&
      !legacyImplemented.has(binding.toolId)
    ) {
      issues.push({
        activityId: activity.id,
        scope: 'engine',
        code: 'UNSUPPORTED_ACTIVITY_ENGINE',
        path: `$.activities[${activity.id}]`,
        message: `L'activité activée "${activity.id}" ne dispose d'aucun moteur implémenté dans cette version d'Alif.`,
      });
      continue;
    }

    const res = validateActivityCurriculumConfig(
      activity,
      effectiveCatalog,
      resolvedResources,
      curriculum
    );
    if (!res.valid) {
      issues.push(...res.issues);
    }
  }

  return { valid: issues.length === 0, issues };
}

// ============================================================================
// Pure Runtime Config Resolvers (07-A through 07-J)
// ============================================================================

export function resolveAlphabetConfig(
  curriculum: ValidatedCurriculum,
  activityId?: ActivityInstanceId,
  resources?: CurriculumResourceBundle
): ResolvedAlphabetConfig {
  const act = findActivityForToolInstance(
    curriculum,
    'lexical-explorer',
    'default',
    activityId,
    'alphabet'
  );
  const resBundle = resources ?? getStructuralResourcesForCurriculum(curriculum);
  const valid = act
    ? validateActivityCurriculumConfig(act, resBundle.lexicalCatalog, resBundle, curriculum).valid
    : false;
  const useAct = act && valid ? act : null;
  const rsCtx = useAct ? resolveActivityResourceSetContext(useAct, curriculum, resBundle) : { resolvedSet: null };
  const resolvedSet = rsCtx.resolvedSet;

  const allowedLetterIds = intersectOptionalIdLists(
    useAct ? parseCsvParam(useAct.params, 'allowedLetterIds') : null,
    resolvedSet && resolvedSet.letterIds.length > 0 ? resolvedSet.letterIds : null
  );
  const allowedLexicalIds =
    resolvedSet && resolvedSet.lexicalIds.length > 0 ? resolvedSet.lexicalIds : null;
  const letters = allowedLetterIds
    ? resolveLettersFromIds(allowedLetterIds).letters
    : ARABIC_LETTERS;
  const safeLetters = letters.length > 0 ? letters : ARABIC_LETTERS;

  const labelFr = useAct?.labelFr ?? 'Abécédaire';
  const labelAr = useAct?.labelAr ?? 'الحُرُوف';
  const descriptionFr = readStringParam(useAct?.params, 'descriptionFr');
  const usesDynamicEnrichment =
    (useAct?.usesDynamicEnrichment ?? true) && (resolvedSet?.includeDynamic ?? true);
  const consumesDynamicCache =
    (useAct?.consumesDynamicCache ?? true) && (resolvedSet?.consumesDynamicCache ?? true);
  const sigPrefix = useAct?.id && useAct.id !== 'alphabet' ? useAct.id : 'alphabet';

  return {
    activityId: useAct?.id ?? act?.id ?? activityId ?? 'alphabet',
    schoolLevelId: curriculum.metadata.id,
    enabled: act?.enabled ?? true,
    labelFr,
    labelAr,
    ...(descriptionFr ? { descriptionFr } : {}),
    ...(rsCtx.resourceSetId ? { resourceSetId: rsCtx.resourceSetId } : {}),
    letters: safeLetters,
    allowedLetterIds,
    allowedLexicalIds,
    usesDynamicEnrichment,
    consumesDynamicCache,
    usedFallback: !useAct,
    configSignature: `${curriculum.metadata.id}|${sigPrefix}|${safeLetters.map((l) => l.id).join(',')}|lex=${allowedLexicalIds?.join(',') ?? '*'}|${usesDynamicEnrichment}|${consumesDynamicCache}`,
  };
}

export function resolveDrawAnimalsConfig(
  curriculum: ValidatedCurriculum,
  activityId?: ActivityInstanceId,
  resources?: CurriculumResourceBundle
): ResolvedDrawAnimalsConfig {
  const act = findActivityForToolInstance(
    curriculum,
    'creative-canvas',
    'default',
    activityId,
    'draw-animals'
  );
  const resBundle = resources ?? getStructuralResourcesForCurriculum(curriculum);
  const valid = act
    ? validateActivityCurriculumConfig(act, resBundle.lexicalCatalog, resBundle, curriculum).valid
    : false;
  const useAct = act && valid ? act : null;
  const rsCtx = useAct ? resolveActivityResourceSetContext(useAct, curriculum, resBundle) : { resolvedSet: null };
  const resolvedSet = rsCtx.resolvedSet;

  const allowedLetterIds = intersectOptionalIdLists(
    useAct ? parseCsvParam(useAct.params, 'allowedLetterIds') : null,
    resolvedSet && resolvedSet.letterIds.length > 0 ? resolvedSet.letterIds : null
  );
  const allowedAnimalIds = intersectOptionalIdLists(
    useAct ? parseCsvParam(useAct.params, 'allowedAnimalIds') : null,
    resolvedSet && resolvedSet.animalModelIds.length > 0 ? resolvedSet.animalModelIds : null
  );
  const allowedLexicalIds =
    resolvedSet && resolvedSet.lexicalIds.length > 0 ? resolvedSet.lexicalIds : null;
  const letters = allowedLetterIds
    ? resolveLettersFromIds(allowedLetterIds).letters
    : ARABIC_LETTERS;
  const safeLetters = letters.length > 0 ? letters : ARABIC_LETTERS;

  const labelFr = useAct?.labelFr ?? 'Dessiner les animaux';
  const labelAr = useAct?.labelAr ?? 'الرَّسْم';
  const descriptionFr = readStringParam(useAct?.params, 'descriptionFr');
  const rewardStars = useAct?.rewardStars ?? 2;
  const usesDynamicEnrichment =
    (useAct?.usesDynamicEnrichment ?? true) && (resolvedSet?.includeDynamic ?? true);
  const consumesDynamicCache =
    (useAct?.consumesDynamicCache ?? true) && (resolvedSet?.consumesDynamicCache ?? true);
  const sigPrefix = useAct?.id && useAct.id !== 'draw-animals' ? useAct.id : 'draw-animals';

  return {
    activityId: useAct?.id ?? act?.id ?? activityId ?? 'draw-animals',
    schoolLevelId: curriculum.metadata.id,
    enabled: act?.enabled ?? true,
    labelFr,
    labelAr,
    ...(descriptionFr ? { descriptionFr } : {}),
    ...(rsCtx.resourceSetId ? { resourceSetId: rsCtx.resourceSetId } : {}),
    letters: safeLetters,
    allowedLetterIds,
    allowedAnimalIds,
    allowedLexicalIds,
    rewardStars,
    usesDynamicEnrichment,
    consumesDynamicCache,
    usedFallback: !useAct,
    configSignature: `${curriculum.metadata.id}|${sigPrefix}|${safeLetters.map((l) => l.id).join(',')}|${allowedAnimalIds?.join(',') ?? '*'}|lex=${allowedLexicalIds?.join(',') ?? '*'}|${rewardStars}|${usesDynamicEnrichment}`,
  };
}

export function resolveLetterHuntConfig(
  curriculum: ValidatedCurriculum,
  activityId?: ActivityInstanceId,
  resources?: CurriculumResourceBundle
): ResolvedLetterHuntConfig {
  const act = findActivityForToolInstance(
    curriculum,
    'qcm-recognition',
    null,
    activityId,
    'letter-hunt'
  );
  const resBundle = resources ?? getStructuralResourcesForCurriculum(curriculum);
  const valid = act
    ? validateActivityCurriculumConfig(act, resBundle.lexicalCatalog, resBundle, curriculum).valid
    : false;
  const useAct = act && valid ? act : null;
  const binding = useAct ? normalizeActivityToolBinding(useAct) : null;
  const rsCtx = useAct ? resolveActivityResourceSetContext(useAct, curriculum, resBundle) : { resolvedSet: null };
  const resolvedSet = rsCtx.resolvedSet;

  const allowedLetterIds = intersectOptionalIdLists(
    useAct ? parseCsvParam(useAct.params, 'allowedLetterIds') : null,
    resolvedSet && resolvedSet.letterIds.length > 0 ? resolvedSet.letterIds : null
  );
  const allowedLexicalIds =
    resolvedSet && resolvedSet.lexicalIds.length > 0 ? resolvedSet.lexicalIds : null;
  const letters = allowedLetterIds
    ? resolveLettersFromIds(allowedLetterIds).letters
    : ARABIC_LETTERS;
  const safeLetters = letters.length >= 2 ? letters : ARABIC_LETTERS;

  const questionsPerSession = useAct?.questionsPerSession ?? 8;
  const rawChoicesCount = (useAct ? readIntParam(useAct.params, 'choicesCount') : undefined) ?? 4;
  const choicesCount = Math.max(2, Math.min(rawChoicesCount, safeLetters.length, MAX_LETTER_HUNT_CHOICES));
  const rewardStars = useAct?.rewardStars ?? 2;
  const retryRewardStars = (useAct ? readIntParam(useAct.params, 'retryRewardStars') : undefined) ?? 1;
  const highScoreThreshold = Math.min(
    questionsPerSession,
    (useAct ? readIntParam(useAct.params, 'highScoreThreshold') : undefined) ?? 7
  );
  const highScoreBonusStars = (useAct ? readIntParam(useAct.params, 'highScoreBonusStars') : undefined) ?? 3;
  const standardBonusStars = (useAct ? readIntParam(useAct.params, 'standardBonusStars') : undefined) ?? 1;
  const supportsChapterFilter = (useAct ? readBoolParam(useAct.params, 'supportsChapterFilter') : undefined) ?? true;
  const rawFocusMode = useAct ? readStringParam(useAct.params, 'focusMode') : undefined;
  const focusMode: LetterHuntFocusMode =
    (binding?.valid && binding.mode === 'syllables-and-forms') ||
    rawFocusMode === 'syllables-and-forms'
      ? 'syllables-and-forms'
      : 'default';
  const preferConfusableDistractors =
    (useAct ? readBoolParam(useAct.params, 'preferConfusableDistractors') : undefined) ?? false;
  const usesDynamicEnrichment =
    (useAct?.usesDynamicEnrichment ?? true) && (resolvedSet?.includeDynamic ?? true);
  const consumesDynamicCache =
    (useAct?.consumesDynamicCache ?? true) && (resolvedSet?.consumesDynamicCache ?? true);
  const descriptionFr = readStringParam(useAct?.params, 'descriptionFr');
  const sigPrefix = useAct?.id && useAct.id !== 'letter-hunt' ? useAct.id : 'letter-hunt';

  return {
    activityId: useAct?.id ?? act?.id ?? activityId ?? 'letter-hunt',
    schoolLevelId: curriculum.metadata.id,
    enabled: act?.enabled ?? true,
    labelFr: useAct?.labelFr ?? 'Chasse aux Lettres',
    ...(descriptionFr ? { descriptionFr } : {}),
    ...(rsCtx.resourceSetId ? { resourceSetId: rsCtx.resourceSetId } : {}),
    letters: safeLetters,
    allowedLetterIds,
    allowedLexicalIds,
    questionsPerSession,
    choicesCount,
    rewardStars,
    retryRewardStars,
    highScoreThreshold,
    highScoreBonusStars,
    standardBonusStars,
    supportsChapterFilter,
    focusMode,
    preferConfusableDistractors,
    usesDynamicEnrichment,
    consumesDynamicCache,
    usedFallback: !useAct,
    configSignature: `${curriculum.metadata.id}|${sigPrefix}|${safeLetters.map((l) => l.id).join(',')}|lex=${allowedLexicalIds?.join(',') ?? '*'}|q=${questionsPerSession}|c=${choicesCount}|r=${rewardStars}/${retryRewardStars}|b=${highScoreThreshold}:${highScoreBonusStars}/${standardBonusStars}|f=${supportsChapterFilter}|m=${focusMode}|cf=${preferConfusableDistractors}`,
  };
}

const DEFAULT_WORD_BUILDER_DIFFICULTIES: readonly ResolvedWordBuilderDifficulty[] = [
  {
    id: 'discovery',
    labelFr: 'Mode Découverte',
    shortLabel: 'Découverte',
    includeDistractors: false,
    distractorCount: 0,
  },
  {
    id: 'explorer',
    labelFr: 'Mode Explorateur',
    shortLabel: 'Explorateur',
    includeDistractors: true,
    distractorCount: 2,
  },
];

export function resolveWordBuilderConfig(
  curriculum: ValidatedCurriculum,
  resources?: CurriculumResourceBundle,
  activityId?: ActivityInstanceId
): ResolvedWordBuilderConfig {
  const act = findActivityForToolInstance(
    curriculum,
    'tile-assembly',
    'default',
    activityId,
    'word-builder'
  );
  const resBundle = resources ?? getStructuralResourcesForCurriculum(curriculum);
  const valid = act
    ? validateActivityCurriculumConfig(act, resBundle.lexicalCatalog, resBundle, curriculum).valid
    : false;
  const useAct = act && valid ? act : null;
  const rsCtx = useAct ? resolveActivityResourceSetContext(useAct, curriculum, resBundle) : { resolvedSet: null };
  const resolvedSet = rsCtx.resolvedSet;

  const allowedLetterIds = intersectOptionalIdLists(
    useAct ? parseCsvParam(useAct.params, 'allowedLetterIds') : null,
    resolvedSet && resolvedSet.letterIds.length > 0 ? resolvedSet.letterIds : null
  );
  const allowedLexicalIds = intersectOptionalIdLists(
    useAct ? parseCsvParam(useAct.params, 'allowedLexicalIds') : null,
    resolvedSet && resolvedSet.lexicalIds.length > 0 ? resolvedSet.lexicalIds : null
  );
  const letters = allowedLetterIds
    ? resolveLettersFromIds(allowedLetterIds).letters
    : ARABIC_LETTERS;
  const safeLetters = letters.length > 0 ? letters : ARABIC_LETTERS;

  const difficulties: readonly ResolvedWordBuilderDifficulty[] = useAct
    ? useAct.difficulties.map((d: ActivityDifficultyConfig) => {
        const distractorCount = readIntParam(d.params, 'distractorCount') ?? 0;
        const includeDistractors =
          readBoolParam(d.params, 'includeDistractors') ?? distractorCount > 0;
        return {
          id: d.id,
          labelFr: d.labelFr,
          shortLabel: d.shortLabel ?? d.labelFr,
          includeDistractors,
          distractorCount: includeDistractors ? distractorCount : 0,
        };
      })
    : DEFAULT_WORD_BUILDER_DIFFICULTIES;

  const defaultDifficultyId =
    useAct?.defaultDifficultyId && difficulties.some((d) => d.id === useAct.defaultDifficultyId)
      ? useAct.defaultDifficultyId
      : difficulties[0].id;

  const questionsPerSession = useAct?.questionsPerSession ?? 6;
  const minWordLetters = Math.max(
    (useAct ? readIntParam(useAct.params, 'minWordLetters') : undefined) ?? 3,
    resolvedSet?.definition.minWordLetters ?? 2
  );
  const maxWordLetters = Math.min(
    (useAct ? readIntParam(useAct.params, 'maxWordLetters') : undefined) ?? 5,
    resolvedSet?.definition.maxWordLetters ?? MAX_WORD_BUILDER_LENGTH
  );
  const rewardStars = useAct?.rewardStars ?? 3;
  const completionBonusStars = (useAct ? readIntParam(useAct.params, 'completionBonusStars') : undefined) ?? 2;
  const usesDynamicEnrichment =
    (useAct?.usesDynamicEnrichment ?? true) && (resolvedSet?.includeDynamic ?? true);
  const consumesDynamicCache =
    (useAct?.consumesDynamicCache ?? true) && (resolvedSet?.consumesDynamicCache ?? true);
  const descriptionFr = readStringParam(useAct?.params, 'descriptionFr');
  const sigPrefix = useAct?.id && useAct.id !== 'word-builder' ? useAct.id : 'word-builder';

  return {
    activityId: useAct?.id ?? act?.id ?? activityId ?? 'word-builder',
    schoolLevelId: curriculum.metadata.id,
    enabled: act?.enabled ?? true,
    labelFr: useAct?.labelFr ?? 'Mots Mêlés',
    ...(descriptionFr ? { descriptionFr } : {}),
    ...(rsCtx.resourceSetId ? { resourceSetId: rsCtx.resourceSetId } : {}),
    letters: safeLetters,
    allowedLetterIds,
    allowedLexicalIds,
    questionsPerSession,
    minWordLetters,
    maxWordLetters,
    rewardStars,
    completionBonusStars,
    defaultDifficultyId,
    difficulties,
    usesDynamicEnrichment,
    consumesDynamicCache,
    usedFallback: !useAct,
    configSignature: `${curriculum.metadata.id}|${sigPrefix}|q=${questionsPerSession}|len=${minWordLetters}-${maxWordLetters}|r=${rewardStars}+${completionBonusStars}|def=${defaultDifficultyId}|d=${difficulties.map((d) => `${d.id}:${d.distractorCount}`).join(',')}|lex=${allowedLexicalIds?.join(',') ?? '*'}`,
  };
}

const ARABIC_BASE_CHAR_SET = new Set<string>(ARABIC_LETTERS.map((l) => l.letter));
const ARABIC_LETTER_BY_CHAR = new Map<string, ArabicLetter>(
  ARABIC_LETTERS.map((l) => [l.letter, l])
);

function mapArabicCharToLetter(ch: string): ArabicLetter | undefined {
  const normalized = ch
    .replace(/[أإآ]/g, 'أ')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ت');
  return ARABIC_LETTER_BY_CHAR.get(ch) ?? ARABIC_LETTER_BY_CHAR.get(normalized);
}

function splitArabicClusters(text: string): string[] {
  const clusters: string[] = [];
  for (const ch of text) {
    if (ARABIC_BASE_CHAR_SET.has(ch) || /[أإآىة\u0621-\u064A]/.test(ch)) {
      clusters.push(ch);
    } else if (/[\u064B-\u065F\u0670]/.test(ch) && clusters.length > 0) {
      clusters[clusters.length - 1] += ch;
    } else if (clusters.length > 0) {
      clusters[clusters.length - 1] += ch;
    } else {
      clusters.push(ch);
    }
  }
  return clusters;
}

function buildDynamicGapForWord(
  arabicText: string,
  preferredLetterIds: readonly string[] | null
): {
  readonly beforeGap: string;
  readonly afterGap: string;
  readonly gapText: string;
  readonly letter?: ArabicLetter;
} {
  const clusters = splitArabicClusters(arabicText.trim());
  if (clusters.length === 0) {
    return { beforeGap: '', afterGap: '', gapText: '' };
  }
  const preferredSet = preferredLetterIds ? new Set(preferredLetterIds) : null;
  let targetIdx = -1;
  if (preferredSet && preferredSet.size > 0) {
    targetIdx = clusters.findIndex((c) => {
      const base = stripArabicDiacritics(c)[0] ?? '';
      const letter = mapArabicCharToLetter(base);
      return Boolean(letter && preferredSet.has(letter.id));
    });
  }
  if (targetIdx < 0) {
    targetIdx = clusters.length >= 3 ? Math.floor(clusters.length / 2) : clusters.length - 1;
  }
  const gapCluster = clusters[targetIdx] ?? '';
  const baseChar = stripArabicDiacritics(gapCluster)[0] ?? '';
  const letter = mapArabicCharToLetter(baseChar);
  return {
    beforeGap: clusters.slice(0, targetIdx).join(''),
    afterGap: clusters.slice(targetIdx + 1).join(''),
    gapText: gapCluster,
    ...(letter ? { letter } : {}),
  };
}

function buildDynamicGapForSentence(
  arabicText: string,
  preferredLetterIds: readonly string[] | null
): {
  readonly beforeGap: string;
  readonly afterGap: string;
  readonly gapText: string;
  readonly letter?: ArabicLetter;
} {
  const words = arabicText.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1) {
    return buildDynamicGapForWord(arabicText, preferredLetterIds);
  }
  const preferredSet = preferredLetterIds ? new Set(preferredLetterIds) : null;
  let targetIdx = -1;
  if (preferredSet && preferredSet.size > 0) {
    targetIdx = words.findIndex((w) =>
      extractBaseArabicLetters(w).some((ch) => {
        const l = mapArabicCharToLetter(ch);
        return Boolean(l && preferredSet.has(l.id));
      })
    );
  }
  if (targetIdx < 0) {
    targetIdx = words.length - 1;
  }
  const gapWord = words[targetIdx] ?? '';
  const firstLetter = extractBaseArabicLetters(gapWord)
    .map((ch) => mapArabicCharToLetter(ch))
    .find((l): l is ArabicLetter => Boolean(l));
  return {
    beforeGap: words.slice(0, targetIdx).join(' '),
    afterGap: words.slice(targetIdx + 1).join(' '),
    gapText: gapWord,
    ...(firstLetter ? { letter: firstLetter } : {}),
  };
}

function normalizeWritingExerciseStyle(
  rawExercise: string | undefined,
  mode: string,
  contentType: string
): WritingSlateExerciseStyle | null {
  if (!rawExercise) {
    if (mode === 'word-gap-trace') return 'complete';
    return contentType === 'letter' ? 'guided-trace' : 'copy';
  }
  switch (rawExercise) {
    case 'guided-trace':
    case 'isolated-trace':
    case 'syllable-trace':
      return 'guided-trace';
    case 'complete':
    case 'word-gap-trace':
      return 'complete';
    case 'copy':
    case 'full-word-write':
    case 'sentence-write':
      return 'copy';
    case 'dictation':
      return 'dictation';
    default:
      return null;
  }
}

function countSentenceWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function buildWritingSlateItemsForParams(options: {
  readonly contentType: WritingSlateContentType;
  readonly exerciseStyle: WritingSlateExerciseStyle;
  readonly params: ParamsMap;
  readonly resolvedSet: ResolvedResourceSet | null;
  readonly resources: CurriculumResourceBundle;
  readonly languageId: string;
  readonly allowedLexicalIdsOverride?: readonly string[] | null;
}): WritingSlateItem[] {
  const {
    contentType,
    exerciseStyle,
    params,
    resolvedSet,
    resources,
    languageId,
    allowedLexicalIdsOverride,
  } = options;
  const library = buildCommonPedagogicalLibrary(resources, languageId);
  const allowedLetterIds = intersectOptionalIdLists(
    parseCsvParam(params, 'allowedLetterIds'),
    resolvedSet && resolvedSet.letterIds.length > 0 ? resolvedSet.letterIds : null
  );
  const allowedLexicalIds =
    allowedLexicalIdsOverride !== undefined
      ? allowedLexicalIdsOverride
      : intersectOptionalIdLists(
          parseCsvParam(params, 'allowedLexicalIds'),
          resolvedSet && resolvedSet.lexicalIds.length > 0 ? resolvedSet.lexicalIds : null
        );
  const allowedSlateIds = intersectOptionalIdLists(
    parseCsvParam(params, 'allowedSlateIds'),
    resolvedSet && resolvedSet.slateIds.length > 0 ? resolvedSet.slateIds : null
  );
  const requireAudio =
    readBoolParam(params, 'requireAudio') ?? resolvedSet?.definition.requireAudio ?? false;
  const minWordLetters =
    readIntParam(params, 'minWordLetters') ?? resolvedSet?.definition.minWordLetters;
  const maxWordLetters =
    readIntParam(params, 'maxWordLetters') ?? resolvedSet?.definition.maxWordLetters;
  const minSentenceWords = readIntParam(params, 'minSentenceWords');
  const maxSentenceWords = readIntParam(params, 'maxSentenceWords');

  let basePool: readonly PedagogicalResource[];
  if (resolvedSet) {
    basePool = resolvedSet.items.filter((item) => item.contentType === contentType);
  } else if (contentType === 'letter') {
    basePool = library.letters;
  } else if (contentType === 'syllable') {
    basePool = library.syllables;
  } else if (contentType === 'word') {
    basePool = library.words;
  } else {
    basePool = library.sentences;
  }

  const allowedLetterSet = allowedLetterIds ? new Set(allowedLetterIds) : null;
  const allowedLexSet = allowedLexicalIds ? new Set(allowedLexicalIds) : null;
  const allowedSlateSet = allowedSlateIds ? new Set(allowedSlateIds) : null;

  const filtered = basePool.filter((res) => {
    if (requireAudio && !res.hasStaticAudio) return false;
    if (allowedLetterSet && !res.letterIds.some((lid) => allowedLetterSet.has(lid))) return false;
    if (allowedLexSet && !allowedLexSet.has(res.id)) return false;
    if (allowedSlateSet && (!res.slateItemIds || !res.slateItemIds.some((sid) => allowedSlateSet.has(sid)))) {
      return false;
    }
    if (contentType === 'word') {
      const len = res.baseLetterCount ?? extractBaseArabicLetters(res.text).length;
      if (typeof minWordLetters === 'number' && !Number.isNaN(minWordLetters) && len < minWordLetters) {
        return false;
      }
      if (typeof maxWordLetters === 'number' && !Number.isNaN(maxWordLetters) && len > maxWordLetters) {
        return false;
      }
    }
    if (contentType === 'sentence') {
      const wc = countSentenceWords(res.text);
      if (typeof minSentenceWords === 'number' && !Number.isNaN(minSentenceWords) && wc < minSentenceWords) {
        return false;
      }
      if (typeof maxSentenceWords === 'number' && !Number.isNaN(maxSentenceWords) && wc > maxSentenceWords) {
        return false;
      }
    }
    return true;
  });

  return filtered.map((res): WritingSlateItem => {
    const primaryLetterId = res.letterIds[0];
    const primaryLetter = primaryLetterId ? LETTER_BY_ID.get(primaryLetterId) : undefined;
    const baseLetterCount = res.baseLetterCount ?? extractBaseArabicLetters(res.text).length;
    const wordCount = countSentenceWords(res.text);

    let beforeGap: string | undefined;
    let afterGap: string | undefined;
    let gapText: string | undefined;
    let gapLetter = primaryLetter;

    if (exerciseStyle === 'complete') {
      if (contentType === 'word') {
        const curatedSlateId = res.slateItemIds?.find((sid) =>
          !allowedSlateSet || allowedSlateSet.has(sid)
        );
        const curated = curatedSlateId ? resources.completeSlateById.get(curatedSlateId) : undefined;
        if (curated && (!allowedLetterSet || allowedLetterSet.has(curated.letterId))) {
          beforeGap = curated.beforeGap;
          afterGap = curated.afterGap;
          gapLetter = LETTER_BY_ID.get(curated.letterId) ?? primaryLetter;
          gapText = gapLetter?.letter ?? '';
        } else {
          const gap = buildDynamicGapForWord(res.vocalizedText ?? res.text, allowedLetterIds);
          beforeGap = gap.beforeGap;
          afterGap = gap.afterGap;
          gapText = gap.gapText;
          gapLetter = gap.letter ?? primaryLetter;
        }
      } else if (contentType === 'sentence') {
        const gap = buildDynamicGapForSentence(res.vocalizedText ?? res.text, allowedLetterIds);
        beforeGap = gap.beforeGap;
        afterGap = gap.afterGap;
        gapText = gap.gapText;
        gapLetter = gap.letter ?? primaryLetter;
      } else if (contentType === 'syllable') {
        beforeGap = '';
        afterGap = '';
        gapText = res.vocalizedText ?? res.text;
      }
    }

    return {
      id: res.id,
      contentType,
      text: res.text,
      vocalizedText: res.vocalizedText ?? res.text,
      ...(res.translationFr ? { translationFr: res.translationFr } : {}),
      ...(res.translit ? { translit: res.translit } : {}),
      audioKeys: res.audioKeys,
      hasStaticAudio: res.hasStaticAudio,
      ...(res.visual ? { visual: res.visual } : {}),
      ...(gapLetter ? { letter: gapLetter } : {}),
      ...(beforeGap !== undefined ? { beforeGap } : {}),
      ...(afterGap !== undefined ? { afterGap } : {}),
      ...(gapText !== undefined ? { gapText } : {}),
      wordCount,
      baseLetterCount,
    };
  });
}

function buildVocalItemsForParams(options: {
  readonly targetType: VocalTargetType;
  readonly params: ParamsMap;
  readonly resolvedSet: ResolvedResourceSet | null;
  readonly resources: CurriculumResourceBundle;
  readonly languageId: string;
  readonly allowedLexicalIdsOverride?: readonly string[] | null;
}): PedagogicalResource[] {
  const {
    targetType,
    params,
    resolvedSet,
    resources,
    languageId,
    allowedLexicalIdsOverride,
  } = options;
  const library = buildCommonPedagogicalLibrary(resources, languageId);
  const allowedLetterIds = intersectOptionalIdLists(
    parseCsvParam(params, 'allowedLetterIds'),
    resolvedSet && resolvedSet.letterIds.length > 0 ? resolvedSet.letterIds : null
  );
  const allowedLexicalIds =
    allowedLexicalIdsOverride !== undefined
      ? allowedLexicalIdsOverride
      : intersectOptionalIdLists(
          parseCsvParam(params, 'allowedLexicalIds'),
          resolvedSet && resolvedSet.lexicalIds.length > 0 ? resolvedSet.lexicalIds : null
        );
  const requireAudio =
    readBoolParam(params, 'requireAudio') ?? resolvedSet?.definition.requireAudio ?? false;
  const minWordLetters =
    readIntParam(params, 'minWordLetters') ?? resolvedSet?.definition.minWordLetters;
  const maxWordLetters =
    readIntParam(params, 'maxWordLetters') ?? resolvedSet?.definition.maxWordLetters;

  let basePool: readonly PedagogicalResource[];
  if (resolvedSet) {
    basePool = resolvedSet.items.filter((item) => item.contentType === targetType);
  } else if (targetType === 'letter') {
    basePool = library.letters;
  } else if (targetType === 'syllable') {
    basePool = library.syllables;
  } else if (targetType === 'word') {
    basePool = library.words;
  } else {
    basePool = library.sentences;
  }

  const allowedLetterSet = allowedLetterIds ? new Set(allowedLetterIds) : null;
  const allowedLexSet = allowedLexicalIds ? new Set(allowedLexicalIds) : null;

  return basePool.filter((res) => {
    if (requireAudio && !res.hasStaticAudio) return false;
    if (allowedLetterSet && !res.letterIds.some((lid) => allowedLetterSet.has(lid))) return false;
    if (allowedLexSet && !allowedLexSet.has(res.id)) return false;
    if (targetType === 'word') {
      const len = res.baseLetterCount ?? extractBaseArabicLetters(res.text).length;
      if (typeof minWordLetters === 'number' && !Number.isNaN(minWordLetters) && len < minWordLetters) {
        return false;
      }
      if (typeof maxWordLetters === 'number' && !Number.isNaN(maxWordLetters) && len > maxWordLetters) {
        return false;
      }
    }
    return true;
  });
}

export function resolveCalligraphyConfig(
  curriculum: ValidatedCurriculum,
  activityId?: ActivityInstanceId,
  resources?: CurriculumResourceBundle
): ResolvedCalligraphyConfig {
  const act = findActivityForToolInstance(
    curriculum,
    'writing-slate',
    'isolated-trace',
    activityId,
    'calligraphy'
  );
  const resBundle = resources ?? getStructuralResourcesForCurriculum(curriculum);
  const valid = act
    ? validateActivityCurriculumConfig(act, resBundle.lexicalCatalog, resBundle, curriculum).valid
    : false;
  const useAct = act && valid ? act : null;
  const rsCtx = useAct ? resolveActivityResourceSetContext(useAct, curriculum, resBundle) : { resolvedSet: null };
  const resolvedSet = rsCtx.resolvedSet;

  const allowedLetterIds = intersectOptionalIdLists(
    useAct ? parseCsvParam(useAct.params, 'allowedLetterIds') : null,
    resolvedSet && resolvedSet.letterIds.length > 0 ? resolvedSet.letterIds : null
  );
  const letters = allowedLetterIds
    ? resolveLettersFromIds(allowedLetterIds).letters
    : ARABIC_LETTERS;
  const safeLetters = letters.length > 0 ? letters : ARABIC_LETTERS;
  const rewardStars = useAct?.rewardStars ?? 3;
  const descriptionFr = readStringParam(useAct?.params, 'descriptionFr');
  const sigPrefix = useAct?.id && useAct.id !== 'calligraphy' ? useAct.id : 'calligraphy';

  return {
    activityId: useAct?.id ?? act?.id ?? activityId ?? 'calligraphy',
    schoolLevelId: curriculum.metadata.id,
    enabled: act?.enabled ?? true,
    labelFr: useAct?.labelFr ?? 'Ardoise Magique',
    ...(descriptionFr ? { descriptionFr } : {}),
    ...(rsCtx.resourceSetId ? { resourceSetId: rsCtx.resourceSetId } : {}),
    letters: safeLetters,
    allowedLetterIds,
    rewardStars,
    usedFallback: !useAct,
    configSignature: `${curriculum.metadata.id}|${sigPrefix}|${safeLetters.map((l) => l.id).join(',')}|r=${rewardStars}`,
  };
}

export function resolveDrawMissingLetterConfig(
  curriculum: ValidatedCurriculum,
  resources?: CurriculumResourceBundle,
  activityId?: ActivityInstanceId
): ResolvedDrawMissingLetterConfig {
  const act = findActivityForToolInstance(
    curriculum,
    'writing-slate',
    'word-gap-trace',
    activityId,
    'draw-missing-letter'
  );
  const resBundle = resources ?? getStructuralResourcesForCurriculum(curriculum);
  const valid = act
    ? validateActivityCurriculumConfig(act, resBundle.lexicalCatalog, resBundle, curriculum).valid
    : false;
  const useAct = act && valid ? act : null;
  const rsCtx = useAct ? resolveActivityResourceSetContext(useAct, curriculum, resBundle) : { resolvedSet: null };
  const resolvedSet = rsCtx.resolvedSet;

  const allowedLetterIds = intersectOptionalIdLists(
    useAct ? parseCsvParam(useAct.params, 'allowedLetterIds') : null,
    resolvedSet && resolvedSet.letterIds.length > 0 ? resolvedSet.letterIds : null
  );
  const allowedSlateIds = intersectOptionalIdLists(
    useAct ? parseCsvParam(useAct.params, 'allowedSlateIds') : null,
    resolvedSet && resolvedSet.slateIds.length > 0 ? resolvedSet.slateIds : null
  );
  const letters = allowedLetterIds
    ? resolveLettersFromIds(allowedLetterIds).letters
    : ARABIC_LETTERS;
  const safeLetters = letters.length > 0 ? letters : ARABIC_LETTERS;
  const rewardStars = useAct?.rewardStars ?? 3;
  const usesDynamicEnrichment =
    (useAct?.usesDynamicEnrichment ?? true) && (resolvedSet?.includeDynamic ?? true);
  const consumesDynamicCache =
    (useAct?.consumesDynamicCache ?? true) && (resolvedSet?.consumesDynamicCache ?? true);
  const descriptionFr = readStringParam(useAct?.params, 'descriptionFr');
  const sigPrefix = useAct?.id && useAct.id !== 'draw-missing-letter' ? useAct.id : 'draw-missing-letter';

  return {
    activityId: useAct?.id ?? act?.id ?? activityId ?? 'draw-missing-letter',
    schoolLevelId: curriculum.metadata.id,
    enabled: act?.enabled ?? true,
    labelFr: useAct?.labelFr ?? 'Ardoise des Mots',
    ...(descriptionFr ? { descriptionFr } : {}),
    ...(rsCtx.resourceSetId ? { resourceSetId: rsCtx.resourceSetId } : {}),
    letters: safeLetters,
    allowedLetterIds,
    allowedSlateIds,
    rewardStars,
    usesDynamicEnrichment,
    consumesDynamicCache,
    usedFallback: !useAct,
    configSignature: `${curriculum.metadata.id}|${sigPrefix}|${safeLetters.map((l) => l.id).join(',')}|s=${allowedSlateIds?.join(',') ?? '*'}|r=${rewardStars}|e=${usesDynamicEnrichment}`,
  };
}

export function resolveWritingSlateConfig(
  curriculum: ValidatedCurriculum,
  activityId?: ActivityInstanceId,
  resources?: CurriculumResourceBundle
): ResolvedWritingSlateConfig {
  const act = findActivityForToolInstance(
    curriculum,
    'writing-slate',
    null,
    activityId,
    'calligraphy'
  );
  const resBundle = resources ?? getStructuralResourcesForCurriculum(curriculum);
  const valid = act
    ? validateActivityCurriculumConfig(act, resBundle.lexicalCatalog, resBundle, curriculum).valid
    : false;
  const useAct = act && valid ? act : null;
  const rsCtx = useAct ? resolveActivityResourceSetContext(useAct, curriculum, resBundle) : { resolvedSet: null };
  const resolvedSet = rsCtx.resolvedSet;
  const binding = useAct ? normalizeActivityToolBinding(useAct) : null;
  const mode: 'isolated-trace' | 'word-gap-trace' =
    binding && binding.valid && binding.mode === 'word-gap-trace' ? 'word-gap-trace' : 'isolated-trace';

  const paramContentType = readStringParam(useAct?.params, 'contentType');
  const contentTypeRaw =
    paramContentType ??
    resolvedSet?.definition.contentType ??
    (mode === 'word-gap-trace' ? 'word' : 'letter');
  const contentType: WritingSlateContentType =
    contentTypeRaw === 'syllable' || contentTypeRaw === 'word' || contentTypeRaw === 'sentence'
      ? contentTypeRaw
      : 'letter';

  const rawExerciseType = useAct?.exerciseType ?? (readStringParam(useAct?.params, 'exerciseType') as PedagogicalExerciseType | undefined);
  const exerciseType =
    normalizeWritingExerciseStyle(rawExerciseType, mode, contentType) ??
    (contentType === 'letter' ? 'guided-trace' : 'copy');

  const showModelDefault = exerciseType !== 'dictation';
  const showGuideDefault = exerciseType === 'guided-trace' || exerciseType === 'complete';
  const showModel = readBoolParam(useAct?.params, 'showModel') ?? showModelDefault;
  const showGuide = readBoolParam(useAct?.params, 'showGuide') ?? showGuideDefault;
  const requireAudio =
    readBoolParam(useAct?.params, 'requireAudio') ?? resolvedSet?.definition.requireAudio ?? false;
  const minWordLetters =
    readIntParam(useAct?.params, 'minWordLetters') ?? resolvedSet?.definition.minWordLetters;
  const maxWordLetters =
    readIntParam(useAct?.params, 'maxWordLetters') ?? resolvedSet?.definition.maxWordLetters;
  const minSentenceWords = readIntParam(useAct?.params, 'minSentenceWords');
  const maxSentenceWords = readIntParam(useAct?.params, 'maxSentenceWords');

  const allowedLetterIds = intersectOptionalIdLists(
    useAct ? parseCsvParam(useAct.params, 'allowedLetterIds') : null,
    resolvedSet && resolvedSet.letterIds.length > 0 ? resolvedSet.letterIds : null
  );
  const allowedLexicalIds = intersectOptionalIdLists(
    useAct ? parseCsvParam(useAct.params, 'allowedLexicalIds') : null,
    resolvedSet && resolvedSet.lexicalIds.length > 0 ? resolvedSet.lexicalIds : null
  );
  const allowedSlateIds = intersectOptionalIdLists(
    useAct ? parseCsvParam(useAct.params, 'allowedSlateIds') : null,
    resolvedSet && resolvedSet.slateIds.length > 0 ? resolvedSet.slateIds : null
  );
  const letters = allowedLetterIds
    ? resolveLettersFromIds(allowedLetterIds).letters
    : ARABIC_LETTERS;
  const safeLetters = letters.length > 0 ? letters : ARABIC_LETTERS;

  const questionsPerSession = useAct?.questionsPerSession ?? 5;
  const rewardStars = useAct?.rewardStars ?? 3;
  const descriptionFr = readStringParam(useAct?.params, 'descriptionFr');

  const difficulties: readonly ResolvedWritingSlateDifficulty[] =
    useAct && useAct.difficulties.length > 0
      ? useAct.difficulties.map((d) => {
          const diffEx = normalizeWritingExerciseStyle(
            readStringParam(d.params, 'exerciseType'),
            mode,
            contentType
          );
          return {
            id: d.id,
            labelFr: d.labelFr,
            shortLabel: d.shortLabel ?? d.labelFr,
            ...(readIntParam(d.params, 'questionsPerSession') !== undefined
              ? { questionsPerSession: readIntParam(d.params, 'questionsPerSession') }
              : {}),
            ...(diffEx ? { exerciseType: diffEx } : {}),
            ...(readBoolParam(d.params, 'showModel') !== undefined
              ? { showModel: readBoolParam(d.params, 'showModel') }
              : {}),
            ...(readBoolParam(d.params, 'showGuide') !== undefined
              ? { showGuide: readBoolParam(d.params, 'showGuide') }
              : {}),
            ...(readIntParam(d.params, 'minWordLetters') !== undefined
              ? { minWordLetters: readIntParam(d.params, 'minWordLetters') }
              : {}),
            ...(readIntParam(d.params, 'maxWordLetters') !== undefined
              ? { maxWordLetters: readIntParam(d.params, 'maxWordLetters') }
              : {}),
            ...(readIntParam(d.params, 'minSentenceWords') !== undefined
              ? { minSentenceWords: readIntParam(d.params, 'minSentenceWords') }
              : {}),
            ...(readIntParam(d.params, 'maxSentenceWords') !== undefined
              ? { maxSentenceWords: readIntParam(d.params, 'maxSentenceWords') }
              : {}),
          };
        })
      : [
          {
            id: 'standard',
            labelFr: 'Standard',
            shortLabel: 'Standard',
            questionsPerSession,
            exerciseType,
            showModel,
            showGuide,
          },
        ];

  const defaultDifficultyId =
    useAct?.defaultDifficultyId && difficulties.some((d) => d.id === useAct.defaultDifficultyId)
      ? useAct.defaultDifficultyId
      : difficulties[0].id;

  const items = buildWritingSlateItemsForParams({
    contentType,
    exerciseStyle: exerciseType,
    params: useAct?.params,
    resolvedSet,
    resources: resBundle,
    languageId: curriculum.metadata.languageId ?? 'ar',
    allowedLexicalIdsOverride: allowedLexicalIds,
  });

  const sigPrefix = useAct?.id ?? activityId ?? 'writing-slate';

  return {
    activityId: useAct?.id ?? act?.id ?? activityId ?? 'writing-slate',
    schoolLevelId: curriculum.metadata.id,
    enabled: act?.enabled ?? true,
    labelFr: useAct?.labelFr ?? 'Ardoise d’écriture',
    labelAr: useAct?.labelAr ?? 'الْكِتَابَة',
    ...(descriptionFr ? { descriptionFr } : {}),
    ...(rsCtx.resourceSetId ? { resourceSetId: rsCtx.resourceSetId } : {}),
    mode,
    contentType,
    exerciseType,
    ...(rawExerciseType ? { rawExerciseType } : {}),
    questionsPerSession,
    rewardStars,
    showModel,
    showGuide,
    requireAudio,
    ...(typeof minWordLetters === 'number' ? { minWordLetters } : {}),
    ...(typeof maxWordLetters === 'number' ? { maxWordLetters } : {}),
    ...(typeof minSentenceWords === 'number' ? { minSentenceWords } : {}),
    ...(typeof maxSentenceWords === 'number' ? { maxSentenceWords } : {}),
    defaultDifficultyId,
    difficulties,
    letters: safeLetters,
    items,
    allowedLetterIds,
    allowedLexicalIds,
    allowedSlateIds,
    usedFallback: !useAct,
    configSignature: `${curriculum.metadata.id}|${sigPrefix}|ct=${contentType}|ex=${exerciseType}|q=${questionsPerSession}|n=${items.length}|m=${showModel ? 1 : 0}|g=${showGuide ? 1 : 0}|r=${rewardStars}`,
  };
}

export function resolveMemoryConfig(
  curriculum: ValidatedCurriculum,
  resources?: CurriculumResourceBundle,
  activityId?: ActivityInstanceId
): ResolvedMemoryConfig {
  const act = findActivityForToolInstance(
    curriculum,
    'pair-matching',
    'memory-flip',
    activityId,
    'memory'
  );
  const resBundle = resources ?? getStructuralResourcesForCurriculum(curriculum);
  const valid = act
    ? validateActivityCurriculumConfig(act, resBundle.lexicalCatalog, resBundle, curriculum).valid
    : false;
  const useAct = act && valid ? act : null;
  const rsCtx = useAct ? resolveActivityResourceSetContext(useAct, curriculum, resBundle) : { resolvedSet: null };
  const resolvedSet = rsCtx.resolvedSet;

  const allowedLexicalIds = intersectOptionalIdLists(
    useAct ? parseCsvParam(useAct.params, 'allowedLexicalIds') : null,
    resolvedSet && resolvedSet.lexicalIds.length > 0 ? resolvedSet.lexicalIds : null
  );
  const pairsCount = (useAct ? readIntParam(useAct.params, 'pairsCount') : undefined) ?? 6;
  const fastMovesThreshold = (useAct ? readIntParam(useAct.params, 'fastMovesThreshold') : undefined) ?? 10;
  const fastRewardStars = (useAct ? readIntParam(useAct.params, 'fastRewardStars') : undefined) ?? 6;
  const standardRewardStars = (useAct ? readIntParam(useAct.params, 'standardRewardStars') : undefined) ?? 4;
  const usesDynamicEnrichment =
    (useAct?.usesDynamicEnrichment ?? false) && (resolvedSet?.includeDynamic ?? true);
  const consumesDynamicCache =
    (useAct?.consumesDynamicCache ?? true) && (resolvedSet?.consumesDynamicCache ?? true);
  const descriptionFr = readStringParam(useAct?.params, 'descriptionFr');
  const sigPrefix = useAct?.id && useAct.id !== 'memory' ? useAct.id : 'memory';

  return {
    activityId: useAct?.id ?? act?.id ?? activityId ?? 'memory',
    schoolLevelId: curriculum.metadata.id,
    enabled: act?.enabled ?? true,
    labelFr: useAct?.labelFr ?? 'Mémo Images',
    ...(descriptionFr ? { descriptionFr } : {}),
    ...(rsCtx.resourceSetId ? { resourceSetId: rsCtx.resourceSetId } : {}),
    pairsCount,
    fastMovesThreshold,
    fastRewardStars,
    standardRewardStars,
    allowedLexicalIds,
    usesDynamicEnrichment,
    consumesDynamicCache,
    usedFallback: !useAct,
    configSignature: `${curriculum.metadata.id}|${sigPrefix}|p=${pairsCount}|t=${fastMovesThreshold}|r=${fastRewardStars}/${standardRewardStars}|lex=${allowedLexicalIds?.join(',') ?? '*'}`,
  };
}

const DEFAULT_ALPHABET_ORDER_DIFFICULTIES: readonly ResolvedAlphabetOrderDifficulty[] = [
  { id: 'all', labelFr: "Tout l'alphabet (28)", shortLabel: '1–28', startOrder: 1, endOrder: 28, letters: ARABIC_LETTERS, rewardStars: 12 },
  { id: 'g1', labelFr: '1 à 7 (أ – خ)', shortLabel: '1–7', startOrder: 1, endOrder: 7, letters: ARABIC_LETTERS.slice(0, 7), rewardStars: 5 },
  { id: 'g2', labelFr: '8 à 14 (د – ص)', shortLabel: '8–14', startOrder: 8, endOrder: 14, letters: ARABIC_LETTERS.slice(7, 14), rewardStars: 5 },
  { id: 'g3', labelFr: '15 à 21 (ض – ق)', shortLabel: '15–21', startOrder: 15, endOrder: 21, letters: ARABIC_LETTERS.slice(14, 21), rewardStars: 5 },
  { id: 'g4', labelFr: '22 à 28 (ك – ي)', shortLabel: '22–28', startOrder: 22, endOrder: 28, letters: ARABIC_LETTERS.slice(21, 28), rewardStars: 5 },
];

export function resolveAlphabetOrderConfig(
  curriculum: ValidatedCurriculum,
  activityId?: ActivityInstanceId,
  resources?: CurriculumResourceBundle
): ResolvedAlphabetOrderConfig {
  const act = findActivityForToolInstance(
    curriculum,
    'sequence-ordering',
    'default',
    activityId,
    'alphabet-order'
  );
  const resBundle = resources ?? getStructuralResourcesForCurriculum(curriculum);
  const valid = act
    ? validateActivityCurriculumConfig(act, resBundle.lexicalCatalog, resBundle, curriculum).valid
    : false;
  const useAct = act && valid ? act : null;
  const rsCtx = useAct ? resolveActivityResourceSetContext(useAct, curriculum, resBundle) : { resolvedSet: null };
  const rsLetterIdSet =
    rsCtx.resolvedSet && rsCtx.resolvedSet.letterIds.length > 0
      ? new Set(rsCtx.resolvedSet.letterIds)
      : null;

  const difficulties: readonly ResolvedAlphabetOrderDifficulty[] = useAct
    ? useAct.difficulties.map((d) => {
        const explicitLetterIds = parseCsvParam(d.params, 'letterIds');
        let letters: readonly ArabicLetter[];
        let startOrder: number;
        let endOrder: number;
        if (explicitLetterIds) {
          letters = resolveLettersFromIds(explicitLetterIds).letters;
        } else {
          startOrder = readIntParam(d.params, 'startOrder') ?? 1;
          endOrder = readIntParam(d.params, 'endOrder') ?? 28;
          letters = ARABIC_LETTERS.filter((l) => l.order >= startOrder && l.order <= endOrder);
        }
        if (rsLetterIdSet) {
          const narrowed = letters.filter((l) => rsLetterIdSet.has(l.id));
          if (narrowed.length >= 2) {
            letters = narrowed;
          }
        }
        startOrder = letters[0]?.order ?? 1;
        endOrder = letters[letters.length - 1]?.order ?? letters.length;
        return {
          id: d.id,
          labelFr: d.labelFr,
          shortLabel: d.shortLabel ?? d.labelFr,
          startOrder,
          endOrder,
          letters,
          rewardStars: readIntParam(d.params, 'rewardStars') ?? 5,
        };
      })
    : DEFAULT_ALPHABET_ORDER_DIFFICULTIES;

  const defaultDifficultyId =
    useAct?.defaultDifficultyId && difficulties.some((d) => d.id === useAct.defaultDifficultyId)
      ? useAct.defaultDifficultyId
      : difficulties[0].id;
  const descriptionFr = readStringParam(useAct?.params, 'descriptionFr');
  const sigPrefix = useAct?.id && useAct.id !== 'alphabet-order' ? useAct.id : 'alphabet-order';

  return {
    activityId: useAct?.id ?? act?.id ?? activityId ?? 'alphabet-order',
    schoolLevelId: curriculum.metadata.id,
    enabled: act?.enabled ?? true,
    labelFr: useAct?.labelFr ?? 'Tableau Alphabet',
    ...(descriptionFr ? { descriptionFr } : {}),
    ...(rsCtx.resourceSetId ? { resourceSetId: rsCtx.resourceSetId } : {}),
    defaultDifficultyId,
    difficulties,
    usedFallback: !useAct,
    configSignature: `${curriculum.metadata.id}|${sigPrefix}|def=${defaultDifficultyId}|g=${difficulties.map((g) => `${g.id}:${g.letters.map((l) => l.id).join('.')}:${g.rewardStars}`).join(',')}`,
  };
}

const DEFAULT_TREASURE_DIFFICULTIES: readonly ResolvedTreasureDifficulty[] = [
  { id: 'easy', labelFr: '4 mots', shortLabel: 'Facile', pairsCount: 4 },
  { id: 'medium', labelFr: '6 mots', shortLabel: 'Intermédiaire', pairsCount: 6 },
  { id: 'hard', labelFr: '8 mots', shortLabel: 'Difficile', pairsCount: 8 },
];

export function resolveTreasureChestConfig(
  curriculum: ValidatedCurriculum,
  resources?: CurriculumResourceBundle,
  activityId?: ActivityInstanceId
): ResolvedTreasureChestConfig {
  const act = findActivityForToolInstance(
    curriculum,
    'pair-matching',
    'drag-and-drop',
    activityId,
    'treasure-chest'
  );
  const resBundle = resources ?? getStructuralResourcesForCurriculum(curriculum);
  const valid = act
    ? validateActivityCurriculumConfig(act, resBundle.lexicalCatalog, resBundle, curriculum).valid
    : false;
  const useAct = act && valid ? act : null;
  const rsCtx = useAct ? resolveActivityResourceSetContext(useAct, curriculum, resBundle) : { resolvedSet: null };
  const resolvedSet = rsCtx.resolvedSet;

  const allowedLexicalIds = intersectOptionalIdLists(
    useAct ? parseCsvParam(useAct.params, 'allowedLexicalIds') : null,
    resolvedSet && resolvedSet.lexicalIds.length > 0 ? resolvedSet.lexicalIds : null
  );
  const difficulties: readonly ResolvedTreasureDifficulty[] = useAct
    ? useAct.difficulties.map((d) => ({
        id: d.id,
        labelFr: d.labelFr,
        shortLabel: d.shortLabel ?? d.labelFr,
        pairsCount:
          readIntParam(d.params, 'pairsCount') ??
          readIntParam(d.params, 'wordsCount') ??
          6,
      }))
    : DEFAULT_TREASURE_DIFFICULTIES;

  const defaultDifficultyId =
    useAct?.defaultDifficultyId && difficulties.some((d) => d.id === useAct.defaultDifficultyId)
      ? useAct.defaultDifficultyId
      : difficulties[0].id;

  const rewardStarsMin = (useAct ? readIntParam(useAct.params, 'rewardStarsMin') : undefined) ?? 1;
  const rewardStarsMax = (useAct ? readIntParam(useAct.params, 'rewardStarsMax') : undefined) ?? 10;
  const usesDynamicEnrichment =
    (useAct?.usesDynamicEnrichment ?? true) && (resolvedSet?.includeDynamic ?? true);
  const consumesDynamicCache =
    (useAct?.consumesDynamicCache ?? true) && (resolvedSet?.consumesDynamicCache ?? true);
  const descriptionFr = readStringParam(useAct?.params, 'descriptionFr');
  const sigPrefix = useAct?.id && useAct.id !== 'treasure-chest' ? useAct.id : 'treasure-chest';

  return {
    activityId: useAct?.id ?? act?.id ?? activityId ?? 'treasure-chest',
    schoolLevelId: curriculum.metadata.id,
    enabled: act?.enabled ?? true,
    labelFr: useAct?.labelFr ?? 'Coffre aux Trésors',
    ...(descriptionFr ? { descriptionFr } : {}),
    ...(rsCtx.resourceSetId ? { resourceSetId: rsCtx.resourceSetId } : {}),
    defaultDifficultyId,
    difficulties,
    rewardStarsMin,
    rewardStarsMax,
    allowedLexicalIds,
    usesDynamicEnrichment,
    consumesDynamicCache,
    usedFallback: !useAct,
    configSignature: `${curriculum.metadata.id}|${sigPrefix}|def=${defaultDifficultyId}|d=${difficulties.map((d) => `${d.id}:${d.pairsCount}`).join(',')}|r=${rewardStarsMin}-${rewardStarsMax}|lex=${allowedLexicalIds?.join(',') ?? '*'}`,
  };
}

export function resolveVocalConfig(
  curriculum: ValidatedCurriculum,
  activityId?: ActivityInstanceId,
  resources?: CurriculumResourceBundle
): ResolvedVocalConfig {
  const act = findActivityForToolInstance(
    curriculum,
    'pronunciation-studio',
    null,
    activityId,
    'vocal'
  );
  const resBundle = resources ?? getStructuralResourcesForCurriculum(curriculum);
  const valid = act
    ? validateActivityCurriculumConfig(act, resBundle.lexicalCatalog, resBundle, curriculum).valid
    : false;
  const useAct = act && valid ? act : null;
  const rsCtx = useAct ? resolveActivityResourceSetContext(useAct, curriculum, resBundle) : { resolvedSet: null };
  const resolvedSet = rsCtx.resolvedSet;
  const binding = useAct ? normalizeActivityToolBinding(useAct) : null;
  const mode = binding && binding.valid ? binding.mode : 'letter';

  const paramTargetType = readStringParam(useAct?.params, 'targetType');
  const exTargetType =
    useAct?.exerciseType === 'pronounce-syllable'
      ? 'syllable'
      : useAct?.exerciseType === 'pronounce-word'
        ? 'word'
        : useAct?.exerciseType === 'read-sentence'
          ? 'sentence'
          : useAct?.exerciseType === 'pronounce-letter'
            ? 'letter'
            : undefined;
  const targetTypeRaw =
    paramTargetType ??
    (mode !== 'default' ? mode : undefined) ??
    resolvedSet?.definition.contentType ??
    exTargetType ??
    'letter';
  const targetType: VocalTargetType =
    targetTypeRaw === 'syllable' || targetTypeRaw === 'word' || targetTypeRaw === 'sentence'
      ? targetTypeRaw
      : 'letter';

  const exerciseType: PedagogicalExerciseType =
    useAct?.exerciseType ??
    (targetType === 'syllable'
      ? 'pronounce-syllable'
      : targetType === 'word'
        ? 'pronounce-word'
        : targetType === 'sentence'
          ? 'read-sentence'
          : 'pronounce-letter');

  const allowedLetterIds = intersectOptionalIdLists(
    useAct ? parseCsvParam(useAct.params, 'allowedLetterIds') : null,
    resolvedSet && resolvedSet.letterIds.length > 0 ? resolvedSet.letterIds : null
  );
  const allowedLexicalIds = intersectOptionalIdLists(
    useAct ? parseCsvParam(useAct.params, 'allowedLexicalIds') : null,
    resolvedSet && resolvedSet.lexicalIds.length > 0 ? resolvedSet.lexicalIds : null
  );
  const letters = allowedLetterIds
    ? resolveLettersFromIds(allowedLetterIds).letters
    : ARABIC_LETTERS;
  const safeLetters = letters.length > 0 ? letters : ARABIC_LETTERS;

  const rewardStars = useAct?.rewardStars ?? 2;
  const questionsPerSession = useAct?.questionsPerSession ?? 6;
  const maxRecordingMs = readIntParam(useAct?.params, 'maxRecordingMs');
  const requireAudio =
    readBoolParam(useAct?.params, 'requireAudio') ?? resolvedSet?.definition.requireAudio ?? false;
  const minWordLetters =
    readIntParam(useAct?.params, 'minWordLetters') ?? resolvedSet?.definition.minWordLetters;
  const maxWordLetters =
    readIntParam(useAct?.params, 'maxWordLetters') ?? resolvedSet?.definition.maxWordLetters;

  const difficulties: readonly ResolvedVocalDifficulty[] =
    useAct && useAct.difficulties.length > 0
      ? useAct.difficulties.map((d) => ({
          id: d.id,
          labelFr: d.labelFr,
          shortLabel: d.shortLabel ?? d.labelFr,
          ...(readIntParam(d.params, 'questionsPerSession') !== undefined
            ? { questionsPerSession: readIntParam(d.params, 'questionsPerSession') }
            : {}),
          ...(readIntParam(d.params, 'maxRecordingMs') !== undefined
            ? { maxRecordingMs: readIntParam(d.params, 'maxRecordingMs') }
            : {}),
          ...(readIntParam(d.params, 'minWordLetters') !== undefined
            ? { minWordLetters: readIntParam(d.params, 'minWordLetters') }
            : {}),
          ...(readIntParam(d.params, 'maxWordLetters') !== undefined
            ? { maxWordLetters: readIntParam(d.params, 'maxWordLetters') }
            : {}),
        }))
      : [
          {
            id: 'standard',
            labelFr: 'Standard',
            shortLabel: 'Standard',
            questionsPerSession,
            ...(typeof maxRecordingMs === 'number' ? { maxRecordingMs } : {}),
          },
        ];

  const defaultDifficultyId =
    useAct?.defaultDifficultyId && difficulties.some((d) => d.id === useAct.defaultDifficultyId)
      ? useAct.defaultDifficultyId
      : difficulties[0].id;

  const items = buildVocalItemsForParams({
    targetType,
    params: useAct?.params,
    resolvedSet,
    resources: resBundle,
    languageId: curriculum.metadata.languageId ?? 'ar',
    allowedLexicalIdsOverride: allowedLexicalIds,
  });

  const descriptionFr = readStringParam(useAct?.params, 'descriptionFr');
  const sigPrefix = useAct?.id && useAct.id !== 'vocal' ? useAct.id : 'vocal';

  return {
    activityId: useAct?.id ?? act?.id ?? activityId ?? 'vocal',
    schoolLevelId: curriculum.metadata.id,
    enabled: act?.enabled ?? true,
    labelFr: useAct?.labelFr ?? 'Test Vocal',
    labelAr: useAct?.labelAr ?? 'النُّطْق',
    ...(descriptionFr ? { descriptionFr } : {}),
    ...(rsCtx.resourceSetId ? { resourceSetId: rsCtx.resourceSetId } : {}),
    mode,
    letters: safeLetters,
    allowedLetterIds,
    allowedLexicalIds,
    items,
    rewardStars,
    targetType,
    exerciseType,
    questionsPerSession,
    ...(typeof maxRecordingMs === 'number' && !Number.isNaN(maxRecordingMs) ? { maxRecordingMs } : {}),
    requireAudio,
    ...(typeof minWordLetters === 'number' ? { minWordLetters } : {}),
    ...(typeof maxWordLetters === 'number' ? { maxWordLetters } : {}),
    defaultDifficultyId,
    difficulties,
    usedFallback: !useAct,
    configSignature: `${curriculum.metadata.id}|${sigPrefix}|tt=${targetType}|m=${mode}|q=${questionsPerSession}|n=${items.length}|r=${rewardStars}`,
  };
}

// ============================================================================
// Strict Generic Tool Instance Resolver (ALIF-TOOLS-01)
// ============================================================================

export type ResolvedAnyToolConfig =
  | ResolvedPracticeConfig
  | ResolvedAlphabetConfig
  | ResolvedLetterHuntConfig
  | ResolvedWordBuilderConfig
  | ResolvedMemoryConfig
  | ResolvedTreasureChestConfig
  | ResolvedAlphabetOrderConfig
  | ResolvedCalligraphyConfig
  | ResolvedDrawMissingLetterConfig
  | ResolvedWritingSlateConfig
  | ResolvedDrawAnimalsConfig
  | ResolvedNumbersActivityConfig
  | ResolvedVocalConfig;

export type ToolInstanceResolutionErrorCode =
  | 'INSTANCE_NOT_FOUND'
  | 'INVALID_TOOL_BINDING'
  | 'TOOL_MISMATCH'
  | 'UNSUPPORTED_MODE'
  | 'INVALID_INSTANCE_CONFIG';

export type ToolInstanceResolutionResult =
  | {
      readonly ok: true;
      readonly activityId: ActivityInstanceId;
      readonly toolId: ToolId;
      readonly mode: string;
      readonly config: ResolvedAnyToolConfig;
      readonly validation: ActivityConfigValidationResult;
    }
  | {
      readonly ok: false;
      readonly activityId: ActivityInstanceId;
      readonly toolId?: ToolId;
      readonly mode?: string;
      readonly code: ToolInstanceResolutionErrorCode;
      readonly message: string;
      readonly validation?: ActivityConfigValidationResult;
    };

/**
 * Strictly resolves any curriculum activity instance by `activityId` into its
 * typed tool configuration. NEVER falls back silently to another instance or defaults
 * if the instance does not exist, binds to an incompatible tool/mode, or fails validation.
 */
export function resolveToolInstanceConfig(
  curriculum: ValidatedCurriculum,
  activityId: ActivityInstanceId,
  options?: {
    readonly resources?: CurriculumResourceBundle;
    readonly expectedToolId?: ToolId;
    readonly expectedMode?: string;
  }
): ToolInstanceResolutionResult {
  const activity = curriculum.activities.find((a) => a.id === activityId) ?? null;
  if (!activity) {
    return {
      ok: false,
      activityId,
      code: 'INSTANCE_NOT_FOUND',
      message: `Instance d'activité "${activityId}" introuvable dans le programme "${curriculum.metadata.id}".`,
    };
  }

  const binding = normalizeActivityToolBinding(activity);
  if (!binding.valid) {
    return {
      ok: false,
      activityId,
      code: 'INVALID_TOOL_BINDING',
      message: binding.message,
    };
  }

  if (options?.expectedToolId && binding.toolId !== options.expectedToolId) {
    return {
      ok: false,
      activityId,
      toolId: binding.toolId,
      mode: binding.mode,
      code: 'TOOL_MISMATCH',
      message: `L'instance "${activityId}" utilise l'outil "${binding.toolId}" et non "${options.expectedToolId}".`,
    };
  }

  if (options?.expectedMode && binding.mode !== options.expectedMode) {
    return {
      ok: false,
      activityId,
      toolId: binding.toolId,
      mode: binding.mode,
      code: 'UNSUPPORTED_MODE',
      message: `L'instance "${activityId}" utilise le mode "${binding.mode}" et non "${options.expectedMode}".`,
    };
  }

  const resBundle = options?.resources ?? getStructuralResourcesForCurriculum(curriculum);
  const validation = validateActivityCurriculumConfig(
    activity,
    resBundle.lexicalCatalog,
    resBundle,
    curriculum
  );
  if (!validation.valid) {
    return {
      ok: false,
      activityId,
      toolId: binding.toolId,
      mode: binding.mode,
      code: 'INVALID_INSTANCE_CONFIG',
      message: `Configuration invalide pour l'instance "${activityId}" : ${validation.issues
        .map((i) => i.code)
        .join(', ')}.`,
      validation,
    };
  }

  if (binding.mode === 'practice') {
    const { resolvedSet } = resolveActivityResourceSetContext(activity, curriculum, resBundle);
    return {
      ok: true, activityId, toolId: binding.toolId, mode: binding.mode, validation,
      config: resolvePracticeConfig(activity, resolvedSet, resBundle),
    };
  }

  switch (binding.toolId) {
    case 'lexical-explorer':
      return {
        ok: true,
        activityId,
        toolId: binding.toolId,
        mode: binding.mode,
        config: resolveAlphabetConfig(curriculum, activityId, resBundle),
        validation,
      };
    case 'qcm-recognition':
      return {
        ok: true,
        activityId,
        toolId: binding.toolId,
        mode: binding.mode,
        config: resolveLetterHuntConfig(curriculum, activityId, resBundle),
        validation,
      };
    case 'tile-assembly':
      return {
        ok: true,
        activityId,
        toolId: binding.toolId,
        mode: binding.mode,
        config: resolveWordBuilderConfig(curriculum, resBundle, activityId),
        validation,
      };
    case 'pair-matching':
      return {
        ok: true,
        activityId,
        toolId: binding.toolId,
        mode: binding.mode,
        config:
          binding.mode === 'drag-and-drop'
            ? resolveTreasureChestConfig(curriculum, resBundle, activityId)
            : resolveMemoryConfig(curriculum, resBundle, activityId),
        validation,
      };
    case 'sequence-ordering':
      return {
        ok: true,
        activityId,
        toolId: binding.toolId,
        mode: binding.mode,
        config: resolveAlphabetOrderConfig(curriculum, activityId, resBundle),
        validation,
      };
    case 'writing-slate':
      return {
        ok: true,
        activityId,
        toolId: binding.toolId,
        mode: binding.mode,
        config:
          activityId !== 'calligraphy' && activityId !== 'draw-missing-letter'
            ? resolveWritingSlateConfig(curriculum, activityId, resBundle)
            : binding.mode === 'word-gap-trace'
              ? resolveDrawMissingLetterConfig(curriculum, resBundle, activityId)
              : resolveCalligraphyConfig(curriculum, activityId, resBundle),
        validation,
      };
    case 'creative-canvas':
      return {
        ok: true,
        activityId,
        toolId: binding.toolId,
        mode: binding.mode,
        config: resolveDrawAnimalsConfig(curriculum, activityId, resBundle),
        validation,
      };
    case 'number-explorer': {
      const numRes = resolveNumbersInstanceConfig(curriculum, activityId, undefined, resBundle);
      if (!numRes.ok) {
        return {
          ok: false,
          activityId,
          toolId: binding.toolId,
          mode: binding.mode,
          code:
            numRes.code === 'UNSUPPORTED_MODE'
              ? 'UNSUPPORTED_MODE'
              : numRes.code === 'TOOL_MISMATCH'
                ? 'TOOL_MISMATCH'
                : 'INVALID_INSTANCE_CONFIG',
          message: numRes.message,
          validation,
        };
      }
      return {
        ok: true,
        activityId,
        toolId: binding.toolId,
        mode: binding.mode,
        config: numRes.config,
        validation,
      };
    }
    case 'pronunciation-studio':
      return {
        ok: true,
        activityId,
        toolId: binding.toolId,
        mode: binding.mode,
        config: resolveVocalConfig(curriculum, activityId, resBundle),
        validation,
      };
  }
}

// ============================================================================
// Historical Lexical Set Accessors (Lossless Reconstruction via LexicalCatalog)
// ============================================================================

/**
 * Returns the animal drawing historical occurrences for a given letter, optionally
 * restricted to curriculum-declared `allowedAnimalIds`.
 */
export function getCurriculumAnimalOccurrencesForLetter(
  letterId: string,
  allowedAnimalIds: readonly string[] | null,
  catalog: LexicalCatalog = getDefaultStaticLexicalCatalog()
): readonly LexicalOccurrence[] {
  const all = catalog.reconstructHistoricalSets().animalDrawingModels;
  const allowedSet = allowedAnimalIds ? new Set(allowedAnimalIds) : null;
  return all.filter(
    (occ) => occ.letterId === letterId && (!allowedSet || allowedSet.has(occ.id))
  );
}

/**
 * Returns the curated slate word occurrences (`beforeGap` / `afterGap`) for a letter
 * via `LexicalCatalog.reconstructHistoricalSets().slateWords`, optionally restricted
 * to `allowedSlateIds`.
 */
export function getCurriculumSlateOccurrencesForLetter(
  letterId: string,
  allowedSlateIds: readonly string[] | null,
  catalog: LexicalCatalog = getDefaultStaticLexicalCatalog()
): readonly LexicalOccurrence[] {
  const all = catalog.reconstructHistoricalSets().slateWords;
  const allowedSet = allowedSlateIds ? new Set(allowedSlateIds) : null;
  return all.filter(
    (occ) => occ.letterId === letterId && (!allowedSet || allowedSet.has(occ.id))
  );
}

/**
 * Returns the complete offline curated slate word items (historical + declared pack items
 * with verified visual + static MP3) for a given letter, optionally restricted to `allowedSlateIds`.
 */
export function getCurriculumCompleteSlateItemsForLetter(
  resources: CurriculumResourceBundle,
  letterId: string,
  allowedSlateIds: readonly string[] | null
): readonly CurriculumSlateWordItem[] {
  const allowedSet = allowedSlateIds ? new Set(allowedSlateIds) : null;
  return resources.completeSlateBank.filter(
    (item) => item.letterId === letterId && (!allowedSet || allowedSet.has(item.id))
  );
}

/**
 * Builds a complete, data-driven pedagogical hint context from the active curriculum JSON
 * (language, school level, age range, active themes, declarative `enrichmentPolicy`, and
 * active activity/difficulty bounds) so dynamic Gemini word batches reflect the active
 * curriculum without branching on level IDs.
 */
export function buildCurriculumEnrichmentContext(
  curriculum: ValidatedCurriculum,
  constraints?: {
    readonly activityId?: ActivityInstanceId;
    readonly difficultyId?: string;
    readonly minWordLetters?: number;
    readonly maxWordLetters?: number;
  }
): CurriculumEnrichmentContext {
  const themeHints: string[] = [];
  const seenHints = new Set<string>();

  for (const theme of curriculum.themes ?? []) {
    if (!theme.enabled || theme.activityIds.length === 0) continue;
    // Skip generic hub themes that list almost all activities
    if (theme.target?.kind === 'section' && theme.target.section === 'games') continue;
    if (constraints?.activityId && !theme.activityIds.includes(constraints.activityId)) {
      continue;
    }
    const hint = theme.titleFr.trim();
    if (hint && !seenHints.has(hint)) {
      seenHints.add(hint);
      themeHints.push(hint);
    }
    const desc = theme.descriptionFr.trim();
    // Include concrete lexical domain hints (e.g. "École, maison, nature") without template placeholders
    if (desc && !desc.includes('{{') && !seenHints.has(desc)) {
      seenHints.add(desc);
      themeHints.push(desc);
    }
  }

  // Fallback to all enabled non-hub themes if the activity wasn't attached to a specific theme
  if (themeHints.length === 0) {
    for (const theme of curriculum.themes ?? []) {
      if (!theme.enabled || theme.activityIds.length === 0) continue;
      if (theme.target?.kind === 'section' && theme.target.section === 'games') continue;
      const hint = theme.titleFr.trim();
      if (hint && !seenHints.has(hint)) {
        seenHints.add(hint);
        themeHints.push(hint);
      }
    }
  }

  const policy = curriculum.enrichmentPolicy;
  const minWordLetters = constraints?.minWordLetters ?? policy?.minWordLetters;
  const maxWordLetters = constraints?.maxWordLetters ?? policy?.maxWordLetters;

  return {
    languageId: curriculum.metadata.languageId ?? 'ar',
    levelId: curriculum.metadata.id,
    levelCode: curriculum.metadata.code,
    ageRangeFr: curriculum.metadata.ageRangeFr,
    ...(constraints?.activityId ? { activityId: constraints.activityId } : {}),
    ...(constraints?.difficultyId ? { difficultyId: constraints.difficultyId } : {}),
    ...(themeHints.length > 0 ? { themeHints: themeHints.slice(0, 6) } : {}),
    ...(policy?.targetThemes && policy.targetThemes.length > 0
      ? { targetThemes: policy.targetThemes }
      : {}),
    ...(policy?.excludedDomains && policy.excludedDomains.length > 0
      ? { excludedDomains: policy.excludedDomains }
      : {}),
    ...(policy?.preferredWordClasses && policy.preferredWordClasses.length > 0
      ? { preferredWordClasses: policy.preferredWordClasses }
      : {}),
    ...(typeof minWordLetters === 'number' ? { minWordLetters } : {}),
    ...(typeof maxWordLetters === 'number' ? { maxWordLetters } : {}),
    ...(typeof policy?.requireDiacritics === 'boolean'
      ? { requireDiacritics: policy.requireDiacritics }
      : {}),
  };
}


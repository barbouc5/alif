import { ARABIC_LETTERS, type ArabicLetter } from '../data/arabicCurriculum';
import {
  extractBaseArabicLetters,
  getAllVerifiedLocalWords,
  normalizeArabicKey,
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
  KNOWN_ACTIVITY_IDS,
  type ActivityConfig,
  type ActivityDifficultyConfig,
  type ActivityDifficultyParamValue,
  type ActivityId,
  type SchoolLevelId,
  type ValidatedCurriculum,
} from './types';

/**
 * Activity engines currently implemented and wired in Alif.
 * Any enabled activity in a curriculum whose engine is absent is rejected at validation time.
 */
export const IMPLEMENTED_ACTIVITY_ENGINES: ReadonlySet<ActivityId> = new Set<ActivityId>(
  KNOWN_ACTIVITY_IDS
);

// ============================================================================
// Shared Validation & Difficulty Types (07-A through 07-J)
// ============================================================================

export type ActivityValidationScope = 'pedagogical' | 'engine';

export type ActivityValidationCode =
  | 'MISSING_ACTIVITY'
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
  | 'ENGINE_UNSUPPORTED_TARGET_TYPE'
  | 'UNSUPPORTED_ACTIVITY_ENGINE';

export interface ActivityValidationIssue {
  readonly activityId: ActivityId;
  readonly scope: ActivityValidationScope;
  readonly code: ActivityValidationCode;
  readonly path: string;
  readonly message: string;
}

export interface ActivityConfigValidationResult {
  readonly activityId: ActivityId;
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
  readonly schoolLevelId: SchoolLevelId;
  readonly enabled: boolean;
  readonly labelFr: string;
  readonly labelAr: string;
  readonly letters: readonly ArabicLetter[];
  readonly allowedLetterIds: readonly string[] | null;
  readonly usesDynamicEnrichment: boolean;
  readonly consumesDynamicCache: boolean;
  readonly usedFallback: boolean;
  readonly configSignature: string;
}

export interface ResolvedDrawAnimalsConfig {
  readonly schoolLevelId: SchoolLevelId;
  readonly enabled: boolean;
  readonly labelFr: string;
  readonly labelAr: string;
  readonly letters: readonly ArabicLetter[];
  readonly allowedLetterIds: readonly string[] | null;
  readonly allowedAnimalIds: readonly string[] | null;
  readonly rewardStars: number;
  readonly usesDynamicEnrichment: boolean;
  readonly consumesDynamicCache: boolean;
  readonly usedFallback: boolean;
  readonly configSignature: string;
}

export type LetterHuntFocusMode = 'default' | 'syllables-and-forms';

export interface ResolvedLetterHuntConfig {
  readonly schoolLevelId: SchoolLevelId;
  readonly enabled: boolean;
  readonly labelFr: string;
  readonly letters: readonly ArabicLetter[];
  readonly allowedLetterIds: readonly string[] | null;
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
  readonly schoolLevelId: SchoolLevelId;
  readonly enabled: boolean;
  readonly labelFr: string;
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
  readonly schoolLevelId: SchoolLevelId;
  readonly enabled: boolean;
  readonly labelFr: string;
  readonly letters: readonly ArabicLetter[];
  readonly allowedLetterIds: readonly string[] | null;
  readonly rewardStars: number;
  readonly usedFallback: boolean;
  readonly configSignature: string;
}

export interface ResolvedDrawMissingLetterConfig {
  readonly schoolLevelId: SchoolLevelId;
  readonly enabled: boolean;
  readonly labelFr: string;
  readonly letters: readonly ArabicLetter[];
  readonly allowedLetterIds: readonly string[] | null;
  readonly allowedSlateIds: readonly string[] | null;
  readonly rewardStars: number;
  readonly usesDynamicEnrichment: boolean;
  readonly consumesDynamicCache: boolean;
  readonly usedFallback: boolean;
  readonly configSignature: string;
}

export interface ResolvedMemoryConfig {
  readonly schoolLevelId: SchoolLevelId;
  readonly enabled: boolean;
  readonly labelFr: string;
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
  readonly schoolLevelId: SchoolLevelId;
  readonly enabled: boolean;
  readonly labelFr: string;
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
  readonly schoolLevelId: SchoolLevelId;
  readonly enabled: boolean;
  readonly labelFr: string;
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

export interface ResolvedVocalConfig {
  readonly schoolLevelId: SchoolLevelId;
  readonly enabled: boolean;
  readonly labelFr: string;
  readonly labelAr: string;
  readonly letters: readonly ArabicLetter[];
  readonly allowedLetterIds: readonly string[] | null;
  readonly rewardStars: number;
  readonly targetType: 'letter';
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

function findActivity(
  curriculum: ValidatedCurriculum | null | undefined,
  id: ActivityId
): ActivityConfig | null {
  if (!curriculum) return null;
  return curriculum.activities.find((a) => a.id === id) ?? null;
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
  activityId: ActivityId,
  issues: readonly ActivityValidationIssue[]
): ActivityConfigValidationResult {
  const pedagogicallyValid = !issues.some((i) => i.scope === 'pedagogical');
  const engineCompatible = !issues.some((i) => i.scope === 'engine');
  return {
    activityId,
    valid: issues.length === 0,
    pedagogicallyValid,
    engineCompatible,
    issues,
  };
}

function checkAllowedLetters(
  activityId: ActivityId,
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
  activityId: ActivityId,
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
  activityId: ActivityId,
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
// Per-Activity Validation (Distinguishes Pedagogical vs Engine Compatibility)
// ============================================================================

export function validateActivityCurriculumConfig(
  activity: ActivityConfig | null | undefined,
  catalog: LexicalCatalog = getDefaultStaticLexicalCatalog(),
  resources?: CurriculumResourceBundle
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

  switch (id) {
    case 'alphabet': {
      checkAllowedLetters(id, params, 1, issues);
      return buildValidationResult(id, issues);
    }

    case 'draw-animals': {
      const rewardStars = activity.rewardStars ?? 2;
      checkNonNegativeInt(id, rewardStars, `$.activities[${id}].rewardStars`, 'rewardStars', issues);
      checkAllowedLetters(id, params, 1, issues);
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
        if (validIds.length === 0) {
          issues.push({
            activityId: id,
            scope: 'pedagogical',
            code: 'EMPTY_ANIMAL_MODELS',
            path: `$.activities[${id}].params.allowedAnimalIds`,
            message: 'allowedAnimalIds doit contenir au moins un modèle animalier valide.',
          });
        }
      }
      return buildValidationResult(id, issues);
    }

    case 'letter-hunt': {
      const letters = checkAllowedLetters(id, params, 2, issues);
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
      const focusMode = readStringParam(params, 'focusMode') ?? 'default';
      if (focusMode !== 'default' && focusMode !== 'syllables-and-forms') {
        issues.push({
          activityId: id,
          scope: 'engine',
          code: 'ENGINE_UNSUPPORTED_TARGET_TYPE',
          path: `$.activities[${id}].params.focusMode`,
          message: `focusMode "${focusMode}" non supporté par letter-hunt (attendu "default" ou "syllables-and-forms").`,
        });
      }
      return buildValidationResult(id, issues);
    }

    case 'word-builder': {
      checkAllowedLetters(id, params, 1, issues);
      const allowedLexicalIds = checkAllowedLexicalTokens(id, params, catalog, issues);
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
      const minWordLetters = readIntParam(params, 'minWordLetters') ?? 3;
      const maxWordLetters = readIntParam(params, 'maxWordLetters') ?? 5;
      if (!Number.isInteger(minWordLetters) || !Number.isInteger(maxWordLetters) || minWordLetters < 2 || minWordLetters > maxWordLetters) {
        issues.push({
          activityId: id,
          scope: 'pedagogical',
          code: 'INVALID_WORD_LENGTH_BOUNDS',
          path: `$.activities[${id}].params`,
          message: `Bornes minWordLetters..maxWordLetters invalides (${String(minWordLetters)}..${String(maxWordLetters)}).`,
        });
      } else if (maxWordLetters > MAX_WORD_BUILDER_LENGTH) {
        issues.push({
          activityId: id,
          scope: 'engine',
          code: 'ENGINE_WORD_LENGTH_UNSUPPORTED',
          path: `$.activities[${id}].params.maxWordLetters`,
          message: `maxWordLetters=${maxWordLetters} dépasse la limite moteur (${MAX_WORD_BUILDER_LENGTH}).`,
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
          message: 'word-builder doit déclarer au moins une difficulté.',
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
        const staticPool = resources ? resources.completeStaticWords : getAllVerifiedLocalWords(null);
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
      return buildValidationResult(id, issues);
    }

    case 'calligraphy': {
      checkAllowedLetters(id, params, 1, issues);
      checkNonNegativeInt(id, activity.rewardStars ?? 3, `$.activities[${id}].rewardStars`, 'rewardStars', issues);
      return buildValidationResult(id, issues);
    }

    case 'draw-missing-letter': {
      checkAllowedLetters(id, params, 1, issues);
      checkNonNegativeInt(id, activity.rewardStars ?? 3, `$.activities[${id}].rewardStars`, 'rewardStars', issues);
      const allowedSlateIds = parseCsvParam(params, 'allowedSlateIds');
      if (allowedSlateIds !== null) {
        const historicalSlate = catalog.reconstructHistoricalSets().slateWords;
        const knownSlateIds = resources
          ? resources.allDeclaredSlateIds
          : new Set(historicalSlate.map((o) => o.id));
        const validIds = allowedSlateIds.filter((sid) => knownSlateIds.has(sid));
        for (const sid of allowedSlateIds) {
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
        if (validIds.length === 0) {
          issues.push({
            activityId: id,
            scope: 'pedagogical',
            code: 'EMPTY_SLATE_WORDS',
            path: `$.activities[${id}].params.allowedSlateIds`,
            message: 'allowedSlateIds doit contenir au moins un mot d’ardoise valide.',
          });
        }
      }
      return buildValidationResult(id, issues);
    }

    case 'memory': {
      const allowedLexicalIds = checkAllowedLexicalTokens(id, params, catalog, issues);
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

      const staticPool = resources ? resources.completeStaticWords : getAllVerifiedLocalWords(null);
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
      return buildValidationResult(id, issues);
    }

    case 'alphabet-order': {
      if (!activity.difficulties || activity.difficulties.length === 0) {
        issues.push({
          activityId: id,
          scope: 'pedagogical',
          code: 'EMPTY_DIFFICULTIES',
          path: `$.activities[${id}].difficulties`,
          message: 'alphabet-order doit déclarer au moins un groupe de lettres.',
        });
        return buildValidationResult(id, issues);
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
      return buildValidationResult(id, issues);
    }

    case 'treasure-chest': {
      const allowedLexicalIds = checkAllowedLexicalTokens(id, params, catalog, issues);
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
          message: 'treasure-chest doit déclarer au moins une difficulté.',
        });
        return buildValidationResult(id, issues);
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
      const staticPool = resources ? resources.completeStaticWords : getAllVerifiedLocalWords(null);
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
      return buildValidationResult(id, issues);
    }

    case 'vocal': {
      checkAllowedLetters(id, params, 1, issues);
      checkNonNegativeInt(id, activity.rewardStars ?? 2, `$.activities[${id}].rewardStars`, 'rewardStars', issues);
      const targetType = readStringParam(params, 'targetType') ?? 'letter';
      if (targetType !== 'letter') {
        issues.push({
          activityId: id,
          scope: 'engine',
          code: 'ENGINE_UNSUPPORTED_TARGET_TYPE',
          path: `$.activities[${id}].params.targetType`,
          message: `Le moteur Test Vocal actuel supporte uniquement targetType="letter" (reçu "${targetType}").`,
        });
      }
      return buildValidationResult(id, issues);
    }

    case 'numbers':
    default:
      return buildValidationResult(id, issues);
  }
}

export function validateCurriculumActivitiesCompatibility(
  curriculum: ValidatedCurriculum,
  catalog?: LexicalCatalog,
  options?: {
    readonly implementedActivityIds?: ReadonlySet<string>;
    readonly resources?: CurriculumResourceBundle;
  }
): { valid: boolean; issues: readonly ActivityValidationIssue[] } {
  const implemented = options?.implementedActivityIds ?? IMPLEMENTED_ACTIVITY_ENGINES;
  const resolvedResources = options?.resources ?? getStructuralResourcesForCurriculum(curriculum);
  const effectiveCatalog = catalog ?? resolvedResources.lexicalCatalog;
  const issues: ActivityValidationIssue[] = [];
  for (const activity of curriculum.activities) {
    if (!activity.enabled) continue;
    if (!implemented.has(activity.id)) {
      issues.push({
        activityId: activity.id,
        scope: 'engine',
        code: 'UNSUPPORTED_ACTIVITY_ENGINE',
        path: `$.activities[${activity.id}]`,
        message: `L'activité activée "${activity.id}" ne dispose d'aucun moteur implémenté dans cette version d'Alif.`,
      });
      continue;
    }
    if (activity.id === 'numbers') continue;
    const res = validateActivityCurriculumConfig(activity, effectiveCatalog, resolvedResources);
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
  curriculum: ValidatedCurriculum
): ResolvedAlphabetConfig {
  const act = findActivity(curriculum, 'alphabet');
  const valid = act ? validateActivityCurriculumConfig(act).valid : false;
  const useAct = act && valid ? act : null;

  const allowedLetterIds = useAct ? parseCsvParam(useAct.params, 'allowedLetterIds') : null;
  const letters = allowedLetterIds
    ? resolveLettersFromIds(allowedLetterIds).letters
    : ARABIC_LETTERS;
  const safeLetters = letters.length > 0 ? letters : ARABIC_LETTERS;

  const labelFr = useAct?.labelFr ?? 'Abécédaire';
  const labelAr = useAct?.labelAr ?? 'الحُرُوف';
  const usesDynamicEnrichment = useAct?.usesDynamicEnrichment ?? true;
  const consumesDynamicCache = useAct?.consumesDynamicCache ?? true;

  return {
    schoolLevelId: curriculum.metadata.id,
    enabled: act?.enabled ?? true,
    labelFr,
    labelAr,
    letters: safeLetters,
    allowedLetterIds,
    usesDynamicEnrichment,
    consumesDynamicCache,
    usedFallback: !useAct,
    configSignature: `${curriculum.metadata.id}|alphabet|${safeLetters.map((l) => l.id).join(',')}|${usesDynamicEnrichment}|${consumesDynamicCache}`,
  };
}

export function resolveDrawAnimalsConfig(
  curriculum: ValidatedCurriculum
): ResolvedDrawAnimalsConfig {
  const act = findActivity(curriculum, 'draw-animals');
  const valid = act ? validateActivityCurriculumConfig(act).valid : false;
  const useAct = act && valid ? act : null;

  const allowedLetterIds = useAct ? parseCsvParam(useAct.params, 'allowedLetterIds') : null;
  const allowedAnimalIds = useAct ? parseCsvParam(useAct.params, 'allowedAnimalIds') : null;
  const letters = allowedLetterIds
    ? resolveLettersFromIds(allowedLetterIds).letters
    : ARABIC_LETTERS;
  const safeLetters = letters.length > 0 ? letters : ARABIC_LETTERS;

  const labelFr = useAct?.labelFr ?? 'Dessiner les animaux';
  const labelAr = useAct?.labelAr ?? 'الرَّسْم';
  const rewardStars = useAct?.rewardStars ?? 2;
  const usesDynamicEnrichment = useAct?.usesDynamicEnrichment ?? true;
  const consumesDynamicCache = useAct?.consumesDynamicCache ?? true;

  return {
    schoolLevelId: curriculum.metadata.id,
    enabled: act?.enabled ?? true,
    labelFr,
    labelAr,
    letters: safeLetters,
    allowedLetterIds,
    allowedAnimalIds,
    rewardStars,
    usesDynamicEnrichment,
    consumesDynamicCache,
    usedFallback: !useAct,
    configSignature: `${curriculum.metadata.id}|draw-animals|${safeLetters.map((l) => l.id).join(',')}|${allowedAnimalIds?.join(',') ?? '*'}|${rewardStars}|${usesDynamicEnrichment}`,
  };
}

export function resolveLetterHuntConfig(
  curriculum: ValidatedCurriculum
): ResolvedLetterHuntConfig {
  const act = findActivity(curriculum, 'letter-hunt');
  const valid = act ? validateActivityCurriculumConfig(act).valid : false;
  const useAct = act && valid ? act : null;

  const allowedLetterIds = useAct ? parseCsvParam(useAct.params, 'allowedLetterIds') : null;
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
    rawFocusMode === 'syllables-and-forms' ? 'syllables-and-forms' : 'default';
  const preferConfusableDistractors =
    (useAct ? readBoolParam(useAct.params, 'preferConfusableDistractors') : undefined) ?? false;
  const usesDynamicEnrichment = useAct?.usesDynamicEnrichment ?? true;
  const consumesDynamicCache = useAct?.consumesDynamicCache ?? true;

  return {
    schoolLevelId: curriculum.metadata.id,
    enabled: act?.enabled ?? true,
    labelFr: useAct?.labelFr ?? 'Chasse aux Lettres',
    letters: safeLetters,
    allowedLetterIds,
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
    configSignature: `${curriculum.metadata.id}|letter-hunt|${safeLetters.map((l) => l.id).join(',')}|q=${questionsPerSession}|c=${choicesCount}|r=${rewardStars}/${retryRewardStars}|b=${highScoreThreshold}:${highScoreBonusStars}/${standardBonusStars}|f=${supportsChapterFilter}|m=${focusMode}|cf=${preferConfusableDistractors}`,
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
  resources?: CurriculumResourceBundle
): ResolvedWordBuilderConfig {
  const act = findActivity(curriculum, 'word-builder');
  const resBundle = resources ?? getStructuralResourcesForCurriculum(curriculum);
  const valid = act ? validateActivityCurriculumConfig(act, resBundle.lexicalCatalog, resBundle).valid : false;
  const useAct = act && valid ? act : null;

  const allowedLetterIds = useAct ? parseCsvParam(useAct.params, 'allowedLetterIds') : null;
  const allowedLexicalIds = useAct ? parseCsvParam(useAct.params, 'allowedLexicalIds') : null;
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
  const minWordLetters = (useAct ? readIntParam(useAct.params, 'minWordLetters') : undefined) ?? 3;
  const maxWordLetters = (useAct ? readIntParam(useAct.params, 'maxWordLetters') : undefined) ?? 5;
  const rewardStars = useAct?.rewardStars ?? 3;
  const completionBonusStars = (useAct ? readIntParam(useAct.params, 'completionBonusStars') : undefined) ?? 2;
  const usesDynamicEnrichment = useAct?.usesDynamicEnrichment ?? true;
  const consumesDynamicCache = useAct?.consumesDynamicCache ?? true;

  return {
    schoolLevelId: curriculum.metadata.id,
    enabled: act?.enabled ?? true,
    labelFr: useAct?.labelFr ?? 'Mots Mêlés',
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
    configSignature: `${curriculum.metadata.id}|word-builder|q=${questionsPerSession}|len=${minWordLetters}-${maxWordLetters}|r=${rewardStars}+${completionBonusStars}|def=${defaultDifficultyId}|d=${difficulties.map((d) => `${d.id}:${d.distractorCount}`).join(',')}|lex=${allowedLexicalIds?.join(',') ?? '*'}`,
  };
}

export function resolveCalligraphyConfig(
  curriculum: ValidatedCurriculum
): ResolvedCalligraphyConfig {
  const act = findActivity(curriculum, 'calligraphy');
  const valid = act ? validateActivityCurriculumConfig(act).valid : false;
  const useAct = act && valid ? act : null;

  const allowedLetterIds = useAct ? parseCsvParam(useAct.params, 'allowedLetterIds') : null;
  const letters = allowedLetterIds
    ? resolveLettersFromIds(allowedLetterIds).letters
    : ARABIC_LETTERS;
  const safeLetters = letters.length > 0 ? letters : ARABIC_LETTERS;
  const rewardStars = useAct?.rewardStars ?? 3;

  return {
    schoolLevelId: curriculum.metadata.id,
    enabled: act?.enabled ?? true,
    labelFr: useAct?.labelFr ?? 'Ardoise Magique',
    letters: safeLetters,
    allowedLetterIds,
    rewardStars,
    usedFallback: !useAct,
    configSignature: `${curriculum.metadata.id}|calligraphy|${safeLetters.map((l) => l.id).join(',')}|r=${rewardStars}`,
  };
}

export function resolveDrawMissingLetterConfig(
  curriculum: ValidatedCurriculum,
  resources?: CurriculumResourceBundle
): ResolvedDrawMissingLetterConfig {
  const act = findActivity(curriculum, 'draw-missing-letter');
  const resBundle = resources ?? getStructuralResourcesForCurriculum(curriculum);
  const valid = act ? validateActivityCurriculumConfig(act, resBundle.lexicalCatalog, resBundle).valid : false;
  const useAct = act && valid ? act : null;

  const allowedLetterIds = useAct ? parseCsvParam(useAct.params, 'allowedLetterIds') : null;
  const allowedSlateIds = useAct ? parseCsvParam(useAct.params, 'allowedSlateIds') : null;
  const letters = allowedLetterIds
    ? resolveLettersFromIds(allowedLetterIds).letters
    : ARABIC_LETTERS;
  const safeLetters = letters.length > 0 ? letters : ARABIC_LETTERS;
  const rewardStars = useAct?.rewardStars ?? 3;
  const usesDynamicEnrichment = useAct?.usesDynamicEnrichment ?? true;
  const consumesDynamicCache = useAct?.consumesDynamicCache ?? true;

  return {
    schoolLevelId: curriculum.metadata.id,
    enabled: act?.enabled ?? true,
    labelFr: useAct?.labelFr ?? 'Ardoise des Mots',
    letters: safeLetters,
    allowedLetterIds,
    allowedSlateIds,
    rewardStars,
    usesDynamicEnrichment,
    consumesDynamicCache,
    usedFallback: !useAct,
    configSignature: `${curriculum.metadata.id}|draw-missing-letter|${safeLetters.map((l) => l.id).join(',')}|s=${allowedSlateIds?.join(',') ?? '*'}|r=${rewardStars}|e=${usesDynamicEnrichment}`,
  };
}

export function resolveMemoryConfig(
  curriculum: ValidatedCurriculum,
  resources?: CurriculumResourceBundle
): ResolvedMemoryConfig {
  const act = findActivity(curriculum, 'memory');
  const resBundle = resources ?? getStructuralResourcesForCurriculum(curriculum);
  const valid = act ? validateActivityCurriculumConfig(act, resBundle.lexicalCatalog, resBundle).valid : false;
  const useAct = act && valid ? act : null;

  const allowedLexicalIds = useAct ? parseCsvParam(useAct.params, 'allowedLexicalIds') : null;
  const pairsCount = (useAct ? readIntParam(useAct.params, 'pairsCount') : undefined) ?? 6;
  const fastMovesThreshold = (useAct ? readIntParam(useAct.params, 'fastMovesThreshold') : undefined) ?? 10;
  const fastRewardStars = (useAct ? readIntParam(useAct.params, 'fastRewardStars') : undefined) ?? 6;
  const standardRewardStars = (useAct ? readIntParam(useAct.params, 'standardRewardStars') : undefined) ?? 4;
  const usesDynamicEnrichment = useAct?.usesDynamicEnrichment ?? false;
  const consumesDynamicCache = useAct?.consumesDynamicCache ?? true;

  return {
    schoolLevelId: curriculum.metadata.id,
    enabled: act?.enabled ?? true,
    labelFr: useAct?.labelFr ?? 'Mémo Images',
    pairsCount,
    fastMovesThreshold,
    fastRewardStars,
    standardRewardStars,
    allowedLexicalIds,
    usesDynamicEnrichment,
    consumesDynamicCache,
    usedFallback: !useAct,
    configSignature: `${curriculum.metadata.id}|memory|p=${pairsCount}|t=${fastMovesThreshold}|r=${fastRewardStars}/${standardRewardStars}|lex=${allowedLexicalIds?.join(',') ?? '*'}`,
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
  curriculum: ValidatedCurriculum
): ResolvedAlphabetOrderConfig {
  const act = findActivity(curriculum, 'alphabet-order');
  const valid = act ? validateActivityCurriculumConfig(act).valid : false;
  const useAct = act && valid ? act : null;

  const difficulties: readonly ResolvedAlphabetOrderDifficulty[] = useAct
    ? useAct.difficulties.map((d) => {
        const explicitLetterIds = parseCsvParam(d.params, 'letterIds');
        let letters: readonly ArabicLetter[];
        let startOrder: number;
        let endOrder: number;
        if (explicitLetterIds) {
          letters = resolveLettersFromIds(explicitLetterIds).letters;
          startOrder = letters[0]?.order ?? 1;
          endOrder = letters[letters.length - 1]?.order ?? letters.length;
        } else {
          startOrder = readIntParam(d.params, 'startOrder') ?? 1;
          endOrder = readIntParam(d.params, 'endOrder') ?? 28;
          letters = ARABIC_LETTERS.filter((l) => l.order >= startOrder && l.order <= endOrder);
        }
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

  return {
    schoolLevelId: curriculum.metadata.id,
    enabled: act?.enabled ?? true,
    labelFr: useAct?.labelFr ?? 'Tableau Alphabet',
    defaultDifficultyId,
    difficulties,
    usedFallback: !useAct,
    configSignature: `${curriculum.metadata.id}|alphabet-order|def=${defaultDifficultyId}|g=${difficulties.map((g) => `${g.id}:${g.letters.map((l) => l.id).join('.')}:${g.rewardStars}`).join(',')}`,
  };
}

const DEFAULT_TREASURE_DIFFICULTIES: readonly ResolvedTreasureDifficulty[] = [
  { id: 'easy', labelFr: '4 mots', shortLabel: 'Facile', pairsCount: 4 },
  { id: 'medium', labelFr: '6 mots', shortLabel: 'Intermédiaire', pairsCount: 6 },
  { id: 'hard', labelFr: '8 mots', shortLabel: 'Difficile', pairsCount: 8 },
];

export function resolveTreasureChestConfig(
  curriculum: ValidatedCurriculum,
  resources?: CurriculumResourceBundle
): ResolvedTreasureChestConfig {
  const act = findActivity(curriculum, 'treasure-chest');
  const resBundle = resources ?? getStructuralResourcesForCurriculum(curriculum);
  const valid = act ? validateActivityCurriculumConfig(act, resBundle.lexicalCatalog, resBundle).valid : false;
  const useAct = act && valid ? act : null;

  const allowedLexicalIds = useAct ? parseCsvParam(useAct.params, 'allowedLexicalIds') : null;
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
  const usesDynamicEnrichment = useAct?.usesDynamicEnrichment ?? true;
  const consumesDynamicCache = useAct?.consumesDynamicCache ?? true;

  return {
    schoolLevelId: curriculum.metadata.id,
    enabled: act?.enabled ?? true,
    labelFr: useAct?.labelFr ?? 'Coffre aux Trésors',
    defaultDifficultyId,
    difficulties,
    rewardStarsMin,
    rewardStarsMax,
    allowedLexicalIds,
    usesDynamicEnrichment,
    consumesDynamicCache,
    usedFallback: !useAct,
    configSignature: `${curriculum.metadata.id}|treasure-chest|def=${defaultDifficultyId}|d=${difficulties.map((d) => `${d.id}:${d.pairsCount}`).join(',')}|r=${rewardStarsMin}-${rewardStarsMax}|lex=${allowedLexicalIds?.join(',') ?? '*'}`,
  };
}

export function resolveVocalConfig(
  curriculum: ValidatedCurriculum
): ResolvedVocalConfig {
  const act = findActivity(curriculum, 'vocal');
  const valid = act ? validateActivityCurriculumConfig(act).valid : false;
  const useAct = act && valid ? act : null;

  const allowedLetterIds = useAct ? parseCsvParam(useAct.params, 'allowedLetterIds') : null;
  const letters = allowedLetterIds
    ? resolveLettersFromIds(allowedLetterIds).letters
    : ARABIC_LETTERS;
  const safeLetters = letters.length > 0 ? letters : ARABIC_LETTERS;
  const rewardStars = useAct?.rewardStars ?? 2;

  return {
    schoolLevelId: curriculum.metadata.id,
    enabled: act?.enabled ?? true,
    labelFr: useAct?.labelFr ?? 'Test Vocal',
    labelAr: useAct?.labelAr ?? 'النُّطْق',
    letters: safeLetters,
    allowedLetterIds,
    rewardStars,
    targetType: 'letter',
    usedFallback: !useAct,
    configSignature: `${curriculum.metadata.id}|vocal|${safeLetters.map((l) => l.id).join(',')}|r=${rewardStars}`,
  };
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
    readonly activityId?: ActivityId;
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
    if (theme.target.kind === 'section' && theme.target.section === 'games') continue;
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
      if (theme.target.kind === 'section' && theme.target.section === 'games') continue;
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


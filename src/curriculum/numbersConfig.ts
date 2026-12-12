import {
  ARABIC_NUMBERS_CATALOG,
  ARABIC_NUMBER_BY_VALUE,
  getArabicNumberItem,
  type ArabicNumberItem,
} from '../data/arabicNumbersCurriculum';
import {
  type AudioCatalog,
  type AudioResource,
  buildArabicNumberAudioKey,
  createAudioCatalog,
} from '../utils/audioCatalog';
import { normalizeActivityToolBinding, type ToolId } from './toolRegistry';
import type { CurriculumResourceBundle } from './curriculumResourceLoader';
import {
  resolveActivityResourceSetId,
  validateActivityResourceCompatibility,
} from './pedagogicalResources';
import type {
  ActivityConfig,
  ActivityDifficultyConfig,
  SchoolLevelId,
  ValidatedCurriculum,
} from './types';

/**
 * Current engine capabilities for the Numbers activity:
 * - Visual quantity engine (`NumberQuantityVisual`) supports 0..100 (grouped tens and units).
 * - Dynamic number generator supports ranges up to 100 with 3-tier audio resolution.
 * - Choice grid supports 2..6 distinct options comfortably.
 */
export const NUMBERS_ENGINE_MIN_VALUE = 0;
export const NUMBERS_ENGINE_MAX_VALUE = 100;
export const NUMBERS_ENGINE_MIN_CHOICES = 2;
export const NUMBERS_ENGINE_MAX_CHOICES = 6;
export const DEFAULT_NUMBERS_CHOICES_COUNT = 3;
export const DEFAULT_NUMBERS_REWARD_STARS = 1;

export type NumbersValidationScope = 'pedagogical' | 'engine';

export type NumbersValidationCode =
  | 'MISSING_ACTIVITY'
  | 'INCOMPATIBLE_TOOL'
  | 'UNSUPPORTED_MODE'
  | 'EMPTY_DIFFICULTIES'
  | 'UNKNOWN_DEFAULT_DIFFICULTY'
  | 'INVALID_BOUNDS'
  | 'INVALID_CHOICES_COUNT'
  | 'CHOICES_EXCEED_RANGE'
  | 'INVALID_REWARD_STARS'
  | 'ENGINE_RANGE_UNSUPPORTED'
  | 'ENGINE_CHOICES_UNSUPPORTED'
  | 'MISSING_NUMBER_ASSET'
  | 'MISSING_NUMBER_AUDIO'
  | 'UNKNOWN_RESOURCE_SET_ID'
  | 'INCOMPATIBLE_RESOURCE_CONTENT_TYPE'
  | 'UNSUPPORTED_RESOURCE_FILTER'
  | 'EMPTY_RESOURCE_SET'
  | 'UNSUPPORTED_EXERCISE_TYPE';

export interface NumbersValidationIssue {
  readonly scope: NumbersValidationScope;
  readonly code: NumbersValidationCode;
  readonly path: string;
  readonly message: string;
}

export interface NumbersConfigValidationResult {
  readonly valid: boolean;
  readonly pedagogicallyValid: boolean;
  readonly engineCompatible: boolean;
  readonly issues: readonly NumbersValidationIssue[];
}

export interface ResolvedNumbersDifficulty {
  readonly id: string;
  readonly labelFr: string;
  readonly shortLabel: string;
  readonly titleFr: string;
  readonly rangeLabelFr: string;
  readonly min: number;
  readonly max: number;
  readonly choicesCount: number;
  readonly rewardStars: number;
  readonly numbers: readonly ArabicNumberItem[];
  readonly values: readonly number[];
}

export interface ResolvedNumbersActivityConfig {
  readonly schoolLevelId: SchoolLevelId;
  readonly activityId: string;
  readonly toolId: 'number-explorer';
  readonly mode: string;
  readonly enabled: boolean;
  readonly labelFr: string;
  readonly labelAr: string;
  readonly descriptionFr?: string;
  readonly resourceSetId?: string;
  readonly title: string;
  readonly continuousCycles: boolean;
  readonly defaultDifficultyId: string;
  readonly rewardStars: number;
  readonly difficulties: readonly ResolvedNumbersDifficulty[];
  readonly usedFallback: boolean;
  /** Monotonic fingerprint uniquely identifying the active curriculum & numbers config. */
  readonly configSignature: string;
}

export type NumbersInstanceResolutionErrorCode =
  | 'INSTANCE_NOT_FOUND'
  | 'TOOL_MISMATCH'
  | 'UNSUPPORTED_MODE'
  | 'INVALID_INSTANCE_CONFIG';

export type NumbersInstanceResolutionResult =
  | {
      readonly ok: true;
      readonly activityId: string;
      readonly toolId: 'number-explorer';
      readonly mode: string;
      readonly config: ResolvedNumbersActivityConfig;
      readonly validation: NumbersConfigValidationResult;
    }
  | {
      readonly ok: false;
      readonly activityId: string;
      readonly actualToolId?: ToolId;
      readonly code: NumbersInstanceResolutionErrorCode;
      readonly message: string;
      readonly validation?: NumbersConfigValidationResult;
    };

export interface ActiveNumbersDifficultyResolution {
  readonly difficulty: ResolvedNumbersDifficulty;
  readonly requestedDifficultyId: string;
  readonly usedDefaultFallback: boolean;
}

let defaultNumberOnlyCatalog: AudioCatalog | null = null;

function getDefaultNumberOnlyCatalog(): AudioCatalog {
  if (!defaultNumberOnlyCatalog) {
    defaultNumberOnlyCatalog = createAudioCatalog(null);
  }
  return defaultNumberOnlyCatalog;
}

function readIntegerParam(
  params: Readonly<Record<string, string | number | boolean>> | undefined,
  key: string
): number | undefined {
  if (!params || !(key in params)) return undefined;
  const raw = params[key];
  if (typeof raw !== 'number' || !Number.isInteger(raw)) return Number.NaN;
  return raw;
}

function readNonEmptyStringParam(
  params: Readonly<Record<string, string | number | boolean>> | undefined,
  key: string
): string | undefined {
  if (!params || !(key in params)) return undefined;
  const raw = params[key];
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function readEffectiveRewardStars(
  difficulty: ActivityDifficultyConfig,
  activity: ActivityConfig
): number {
  const diffReward = readIntegerParam(difficulty.params, 'rewardStars');
  if (diffReward !== undefined) return diffReward;
  if (activity.rewardStars !== undefined) return activity.rewardStars;
  return DEFAULT_NUMBERS_REWARD_STARS;
}

function readEffectiveChoicesCount(
  difficulty: ActivityDifficultyConfig,
  activity: ActivityConfig
): number {
  const diffChoices = readIntegerParam(difficulty.params, 'choicesCount');
  if (diffChoices !== undefined) return diffChoices;
  const actChoices = readIntegerParam(activity.params, 'choicesCount');
  if (actChoices !== undefined) return actChoices;
  return DEFAULT_NUMBERS_CHOICES_COUNT;
}

/**
 * Validates the pedagogical configuration AND engine capability compatibility
 * of a `numbers` activity definition.
 *
 * Explicitly distinguishes:
 * - `pedagogicallyValid`: coherent bounds (`min <= max`), feasible `choicesCount`, valid `rewardStars`, valid `defaultDifficultyId`.
 * - `engineCompatible`: range within `0..20`, `choicesCount <= 6`, all numbers present in `ARABIC_NUMBERS_CATALOG` & unified `AudioCatalog`.
 */
export function validateNumbersActivityConfig(
  activity: ActivityConfig | null | undefined,
  _audioCatalog: AudioCatalog = getDefaultNumberOnlyCatalog(),
  curriculum?: ValidatedCurriculum,
  resources?: CurriculumResourceBundle
): NumbersConfigValidationResult {
  const issues: NumbersValidationIssue[] = [];

  if (!activity) {
    issues.push({
      scope: 'pedagogical',
      code: 'MISSING_ACTIVITY',
      path: '$.activities[numbers]',
      message: 'Activité "numbers" absente de la configuration du curriculum.',
    });
    return {
      valid: false,
      pedagogicallyValid: false,
      engineCompatible: false,
      issues,
    };
  }

  const actId = activity.id;
  const baseActPath = `$.activities[${actId}]`;
  const binding = normalizeActivityToolBinding(activity);

  if (!binding.valid || binding.toolId !== 'number-explorer') {
    issues.push({
      scope: 'engine',
      code: 'INCOMPATIBLE_TOOL',
      path: baseActPath,
      message: !binding.valid
        ? binding.message
        : `L'instance "${actId}" est liée à l'outil "${binding.toolId}" et non à "number-explorer".`,
    });
    return {
      valid: false,
      pedagogicallyValid: true,
      engineCompatible: false,
      issues,
    };
  }

  if (binding.mode !== 'default') {
    issues.push({
      scope: 'engine',
      code: 'UNSUPPORTED_MODE',
      path: `${baseActPath}.mode`,
      message: `Mode "${binding.mode}" non supporté par "number-explorer" (attendu "default").`,
    });
    return {
      valid: false,
      pedagogicallyValid: true,
      engineCompatible: false,
      issues,
    };
  }

  if (
    activity.rewardStars !== undefined &&
    (!Number.isInteger(activity.rewardStars) || activity.rewardStars < 0)
  ) {
    issues.push({
      scope: 'pedagogical',
      code: 'INVALID_REWARD_STARS',
      path: `${baseActPath}.rewardStars`,
      message: `rewardStars invalide (${String(activity.rewardStars)}) : entier >= 0 attendu.`,
    });
  }

  if (!Array.isArray(activity.difficulties) || activity.difficulties.length === 0) {
    issues.push({
      scope: 'pedagogical',
      code: 'EMPTY_DIFFICULTIES',
      path: `${baseActPath}.difficulties`,
      message: `L’activité "${actId}" doit déclarer au moins une difficulté.`,
    });
    return {
      valid: false,
      pedagogicallyValid: false,
      engineCompatible: false,
      issues,
    };
  }

  const declaredResourceSetId = resolveActivityResourceSetId(activity);
  let allowedNumberValueSet: ReadonlySet<number> | null = null;
  if (declaredResourceSetId) {
    if (!curriculum || !resources) {
      issues.push({
        scope: 'pedagogical',
        code: 'UNKNOWN_RESOURCE_SET_ID',
        path: `${baseActPath}.resourceSetId`,
        message: `Le lot de ressources "${declaredResourceSetId}" nécessite le contexte complet du curriculum.`,
      });
    } else {
      const compatRes = validateActivityResourceCompatibility(activity, curriculum, resources);
      for (const issue of compatRes.issues) {
        issues.push({
          scope: issue.code === 'EMPTY_RESOURCE_SET' ? 'pedagogical' : 'engine',
          code: issue.code,
          path: issue.path,
          message: issue.message,
        });
      }
      if (compatRes.resolvedSet && compatRes.resolvedSet.numberValues.length > 0) {
        allowedNumberValueSet = new Set(compatRes.resolvedSet.numberValues);
      }
    }
  } else if (activity.exerciseType !== undefined && curriculum && resources) {
    const compatRes = validateActivityResourceCompatibility(activity, curriculum, resources);
    for (const issue of compatRes.issues) {
      issues.push({
        scope: 'engine',
        code: issue.code,
        path: issue.path,
        message: issue.message,
      });
    }
  }

  const difficultyIds = new Set(activity.difficulties.map((d) => d.id));
  if (
    activity.defaultDifficultyId !== undefined &&
    !difficultyIds.has(activity.defaultDifficultyId)
  ) {
    issues.push({
      scope: 'pedagogical',
      code: 'UNKNOWN_DEFAULT_DIFFICULTY',
      path: `${baseActPath}.defaultDifficultyId`,
      message: `defaultDifficultyId="${activity.defaultDifficultyId}" introuvable dans difficulties.`,
    });
  }

  activity.difficulties.forEach((diff, index) => {
    const basePath = `${baseActPath}.difficulties[${index}]`;
    const min = readIntegerParam(diff.params, 'min');
    const max = readIntegerParam(diff.params, 'max');

    let boundsValid = true;
    if (
      min === undefined ||
      max === undefined ||
      !Number.isInteger(min) ||
      !Number.isInteger(max) ||
      min > max
    ) {
      boundsValid = false;
      issues.push({
        scope: 'pedagogical',
        code: 'INVALID_BOUNDS',
        path: `${basePath}.params`,
        message: `Bornes min/max invalides pour "${diff.id}" (min=${String(min)}, max=${String(max)}).`,
      });
    }

    const rewardStars = readEffectiveRewardStars(diff, activity);
    if (!Number.isInteger(rewardStars) || rewardStars < 0) {
      issues.push({
        scope: 'pedagogical',
        code: 'INVALID_REWARD_STARS',
        path: `${basePath}.params.rewardStars`,
        message: `rewardStars invalide pour "${diff.id}" (${String(rewardStars)}).`,
      });
    }

    const choicesCount = readEffectiveChoicesCount(diff, activity);
    if (!Number.isInteger(choicesCount) || choicesCount < NUMBERS_ENGINE_MIN_CHOICES) {
      issues.push({
        scope: 'pedagogical',
        code: 'INVALID_CHOICES_COUNT',
        path: `${basePath}.params.choicesCount`,
        message: `choicesCount invalide pour "${diff.id}" (${String(choicesCount)}) : entier >= ${NUMBERS_ENGINE_MIN_CHOICES} attendu.`,
      });
    } else if (choicesCount > NUMBERS_ENGINE_MAX_CHOICES) {
      issues.push({
        scope: 'engine',
        code: 'ENGINE_CHOICES_UNSUPPORTED',
        path: `${basePath}.params.choicesCount`,
        message: `choicesCount=${choicesCount} dépasse la capacité d'affichage du moteur (${NUMBERS_ENGINE_MAX_CHOICES} choix max).`,
      });
    }

    if (boundsValid && min !== undefined && max !== undefined) {
      let effectiveCount = max - min + 1;
      if (allowedNumberValueSet) {
        effectiveCount = 0;
        for (let v = min; v <= max; v += 1) {
          if (allowedNumberValueSet.has(v)) effectiveCount += 1;
        }
        if (effectiveCount === 0) {
          issues.push({
            scope: 'pedagogical',
            code: 'EMPTY_RESOURCE_SET',
            path: `${basePath}.params`,
            message: `Aucun nombre du lot "${declaredResourceSetId}" n'appartient à la plage [${min}..${max}] de "${diff.id}".`,
          });
        }
      }
      if (Number.isInteger(choicesCount) && choicesCount > effectiveCount) {
        issues.push({
          scope: 'pedagogical',
          code: 'CHOICES_EXCEED_RANGE',
          path: `${basePath}.params.choicesCount`,
          message: `choicesCount=${choicesCount} impossible pour la plage [${min}..${max}] (${effectiveCount} nombre(s) disponible(s)).`,
        });
      }

      if (min < NUMBERS_ENGINE_MIN_VALUE || max > NUMBERS_ENGINE_MAX_VALUE) {
        issues.push({
          scope: 'engine',
          code: 'ENGINE_RANGE_UNSUPPORTED',
          path: `${basePath}.params`,
          message: `La plage [${min}..${max}] de "${diff.id}" dépasse les capacités actuelles du moteur visuel et audio [${NUMBERS_ENGINE_MIN_VALUE}..${NUMBERS_ENGINE_MAX_VALUE}].`,
        });
      }
    }
  });

  const pedagogicallyValid = issues.every((i) => i.scope !== 'pedagogical');
  const engineCompatible = issues.every((i) => i.scope !== 'engine');

  return {
    valid: issues.length === 0,
    pedagogicallyValid,
    engineCompatible,
    issues,
  };
}

function buildResolvedDifficulty(
  diff: ActivityDifficultyConfig,
  activity: ActivityConfig,
  allowedNumberValues: ReadonlySet<number> | null
): ResolvedNumbersDifficulty | null {
  const rawMin = readIntegerParam(diff.params, 'min');
  const rawMax = readIntegerParam(diff.params, 'max');
  if (
    rawMin === undefined ||
    rawMax === undefined ||
    !Number.isInteger(rawMin) ||
    !Number.isInteger(rawMax) ||
    rawMin > rawMax
  ) {
    return null;
  }

  const numbers: ArabicNumberItem[] = [];
  for (let v = rawMin; v <= rawMax; v += 1) {
    if (!allowedNumberValues || allowedNumberValues.has(v)) {
      numbers.push(getArabicNumberItem(v));
    }
  }
  if (numbers.length === 0) {
    return null;
  }

  const rawChoices = readEffectiveChoicesCount(diff, activity);
  const baseChoices =
    Number.isInteger(rawChoices) && rawChoices >= NUMBERS_ENGINE_MIN_CHOICES
      ? Math.min(rawChoices, NUMBERS_ENGINE_MAX_CHOICES)
      : DEFAULT_NUMBERS_CHOICES_COUNT;
  const choicesCount = Math.min(baseChoices, numbers.length);

  const rawReward = readEffectiveRewardStars(diff, activity);
  const rewardStars =
    Number.isInteger(rawReward) && rawReward >= 0 ? rawReward : DEFAULT_NUMBERS_REWARD_STARS;

  const min = numbers[0].value;
  const max = numbers[numbers.length - 1].value;
  const shortLabel =
    typeof diff.shortLabel === 'string' && diff.shortLabel.trim().length > 0
      ? diff.shortLabel.trim()
      : `${min}–${max}`;
  const titleFr = readNonEmptyStringParam(diff.params, 'titleFr') ?? diff.labelFr;
  const rangeLabelFr =
    readNonEmptyStringParam(diff.params, 'rangeLabelFr') ?? `${min} à ${max}`;

  return {
    id: diff.id,
    labelFr: diff.labelFr,
    shortLabel,
    titleFr,
    rangeLabelFr,
    min,
    max,
    choicesCount,
    rewardStars,
    numbers,
    values: numbers.map((n) => n.value),
  };
}

function buildEmergencyFallbackNumbersConfig(
  schoolLevelId: SchoolLevelId,
  activityId = 'numbers'
): ResolvedNumbersActivityConfig {
  const numbers = ARABIC_NUMBERS_CATALOG.filter((n) => n.value >= 0 && n.value <= 10);
  const fallbackDifficulty: ResolvedNumbersDifficulty = {
    id: 'level-10',
    labelFr: 'Nombres de 0 à 10',
    shortLabel: '0–10',
    titleFr: 'Niveau 1 · Découverte',
    rangeLabelFr: '0 à 10',
    min: 0,
    max: 10,
    choicesCount: DEFAULT_NUMBERS_CHOICES_COUNT,
    rewardStars: DEFAULT_NUMBERS_REWARD_STARS,
    numbers,
    values: numbers.map((n) => n.value),
  };

  return {
    schoolLevelId,
    activityId,
    toolId: 'number-explorer',
    mode: 'default',
    enabled: true,
    labelFr: 'Les chiffres',
    labelAr: 'الأَرْقَام',
    title: 'Les chiffres — الأَرْقَام',
    continuousCycles: true,
    defaultDifficultyId: fallbackDifficulty.id,
    rewardStars: DEFAULT_NUMBERS_REWARD_STARS,
    difficulties: [fallbackDifficulty],
    usedFallback: true,
    configSignature: `${schoolLevelId}|fallback|${fallbackDifficulty.id}:0..10:c3:r1`,
  };
}

function buildResolvedNumbersConfigFromActivity(
  schoolLevelId: SchoolLevelId,
  activity: ActivityConfig,
  mode: string,
  curriculum?: ValidatedCurriculum,
  resources?: CurriculumResourceBundle
): ResolvedNumbersActivityConfig | null {
  const rsId = resolveActivityResourceSetId(activity);
  let allowedNumberValues: ReadonlySet<number> | null = null;
  if (rsId && curriculum && resources) {
    const compat = validateActivityResourceCompatibility(activity, curriculum, resources);
    if (compat.valid && compat.resolvedSet && compat.resolvedSet.numberValues.length > 0) {
      allowedNumberValues = new Set(compat.resolvedSet.numberValues);
    }
  }

  const resolvedDifficulties: ResolvedNumbersDifficulty[] = [];
  for (const diff of activity.difficulties) {
    const resolved = buildResolvedDifficulty(diff, activity, allowedNumberValues);
    if (resolved) {
      resolvedDifficulties.push(resolved);
    }
  }

  if (resolvedDifficulties.length === 0) {
    return null;
  }

  const hasDeclaredDefault =
    activity.defaultDifficultyId !== undefined &&
    resolvedDifficulties.some((d) => d.id === activity.defaultDifficultyId);
  const defaultDifficultyId = hasDeclaredDefault
    ? activity.defaultDifficultyId!
    : resolvedDifficulties[0].id;

  const labelFr = activity.labelFr;
  const labelAr = activity.labelAr ?? '';
  const descriptionFr = readNonEmptyStringParam(activity.params, 'descriptionFr');
  const title = labelAr ? `${labelFr} — ${labelAr}` : labelFr;
  const continuousCycles =
    typeof activity.params?.continuousCycles === 'boolean'
      ? activity.params.continuousCycles
      : true;
  const rewardStars =
    activity.rewardStars !== undefined &&
    Number.isInteger(activity.rewardStars) &&
    activity.rewardStars >= 0
      ? activity.rewardStars
      : DEFAULT_NUMBERS_REWARD_STARS;

  const difficultyFingerprint = resolvedDifficulties
    .map((d) => `${d.id}:${d.min}..${d.max}:c${d.choicesCount}:r${d.rewardStars}`)
    .join(',');
  const instancePart = activity.id === 'numbers' ? '' : `|${activity.id}`;

  return {
    schoolLevelId,
    activityId: activity.id,
    toolId: 'number-explorer',
    mode,
    enabled: activity.enabled,
    labelFr,
    labelAr,
    ...(descriptionFr ? { descriptionFr } : {}),
    ...(rsId ? { resourceSetId: rsId } : {}),
    title,
    continuousCycles,
    defaultDifficultyId,
    rewardStars,
    difficulties: resolvedDifficulties,
    usedFallback: false,
    configSignature: `${schoolLevelId}${instancePart}|${defaultDifficultyId}|${difficultyFingerprint}|rs=${rsId ?? '*'}`,
  };
}

/**
 * Strictly resolves a named `number-explorer` instance (`activityId`) from the curriculum
 * without ever falling back silently to another instance or emergency defaults.
 */
export function resolveNumbersInstanceConfig(
  curriculum: ValidatedCurriculum,
  activityId: string,
  audioCatalog: AudioCatalog = getDefaultNumberOnlyCatalog(),
  resources?: CurriculumResourceBundle
): NumbersInstanceResolutionResult {
  const schoolLevelId = curriculum.metadata.id;
  const activity = curriculum.activities.find((a) => a.id === activityId) ?? null;
  if (!activity) {
    return {
      ok: false,
      activityId,
      code: 'INSTANCE_NOT_FOUND',
      message: `Instance "${activityId}" introuvable dans le programme "${schoolLevelId}".`,
    };
  }

  const binding = normalizeActivityToolBinding(activity);
  if (!binding.valid) {
    return {
      ok: false,
      activityId,
      code: 'TOOL_MISMATCH',
      message: binding.message,
    };
  }

  if (binding.toolId !== 'number-explorer') {
    return {
      ok: false,
      activityId,
      actualToolId: binding.toolId,
      code: 'TOOL_MISMATCH',
      message: `L'instance "${activityId}" appartient à l'outil "${binding.toolId}" et non à "number-explorer".`,
    };
  }

  if (binding.mode !== 'default') {
    return {
      ok: false,
      activityId,
      actualToolId: binding.toolId,
      code: 'UNSUPPORTED_MODE',
      message: `Mode "${binding.mode}" non supporté pour l'instance "${activityId}" de "number-explorer".`,
    };
  }

  const validation = validateNumbersActivityConfig(activity, audioCatalog, curriculum, resources);
  if (!validation.valid) {
    return {
      ok: false,
      activityId,
      actualToolId: 'number-explorer',
      code: 'INVALID_INSTANCE_CONFIG',
      message: `Configuration invalide pour "${activityId}" : ${validation.issues.map((i) => i.code).join(', ')}.`,
      validation,
    };
  }

  const config = buildResolvedNumbersConfigFromActivity(
    schoolLevelId,
    activity,
    binding.mode,
    curriculum,
    resources
  );
  if (!config) {
    return {
      ok: false,
      activityId,
      actualToolId: 'number-explorer',
      code: 'INVALID_INSTANCE_CONFIG',
      message: `Aucune difficulté exploitable pour l'instance "${activityId}".`,
      validation,
    };
  }

  return {
    ok: true,
    activityId,
    toolId: 'number-explorer',
    mode: binding.mode,
    config,
    validation,
  };
}

/**
 * Resolves the runtime configuration of the primary `numbers` activity (or first
 * `number-explorer` instance if legacy `numbers` is absent) directly from the active
 * `ValidatedCurriculum` without importing `1p/curriculum.json`.
 */
export function resolveNumbersActivityConfig(
  curriculum: ValidatedCurriculum,
  audioCatalog: AudioCatalog = getDefaultNumberOnlyCatalog(),
  resources?: CurriculumResourceBundle
): ResolvedNumbersActivityConfig {
  const schoolLevelId = curriculum.metadata.id;
  const activity =
    curriculum.activities.find((a) => a.id === 'numbers') ??
    curriculum.activities.find((a) => {
      const b = normalizeActivityToolBinding(a);
      return b.valid && b.toolId === 'number-explorer';
    }) ??
    null;

  if (!activity) {
    console.warn(
      `[AlifNumbers] Activité "numbers" absente du programme actif "${schoolLevelId}" : utilisation d'une configuration minimale de secours.`
    );
    return buildEmergencyFallbackNumbersConfig(schoolLevelId);
  }

  const validation = validateNumbersActivityConfig(activity, audioCatalog, curriculum, resources);
  if (!validation.valid) {
    console.warn(
      `[AlifNumbers] Configuration "${activity.id}" du programme "${schoolLevelId}" partiellement incompatible (${validation.issues
        .map((i) => i.code)
        .join(', ')}).`
    );
  }

  const binding = normalizeActivityToolBinding(activity);
  const resolvedMode = binding.valid ? binding.mode : 'default';
  const resolved = buildResolvedNumbersConfigFromActivity(
    schoolLevelId,
    activity,
    resolvedMode,
    curriculum,
    resources
  );

  if (!resolved) {
    console.warn(
      `[AlifNumbers] Aucune difficulté exploitable pour "${activity.id}" dans "${schoolLevelId}" : bascule sur le secours minimal 0..10.`
    );
    return buildEmergencyFallbackNumbersConfig(schoolLevelId, activity.id);
  }

  return resolved;
}

/**
 * Resolves the active difficulty from the current curriculum config and the
 * stored user preference (`progress.numbersLevel`) WITHOUT mutating storage.
 * If the stored difficulty ID is absent from the active curriculum, falls back
 * cleanly to `config.defaultDifficultyId`.
 */
export function resolveActiveNumbersDifficulty(
  config: ResolvedNumbersActivityConfig,
  storedDifficultyId: string
): ActiveNumbersDifficultyResolution {
  const exact = config.difficulties.find((d) => d.id === storedDifficultyId);
  if (exact) {
    return {
      difficulty: exact,
      requestedDifficultyId: storedDifficultyId,
      usedDefaultFallback: false,
    };
  }

  const fallback =
    config.difficulties.find((d) => d.id === config.defaultDifficultyId) ?? config.difficulties[0];

  return {
    difficulty: fallback,
    requestedDifficultyId: storedDifficultyId,
    usedDefaultFallback: true,
  };
}

/**
 * Resolves a number's static audio resource strictly via the unified `AudioCatalog`
 * (never assembling raw MP3 file paths in UI components).
 */
export function resolveNumberAudioResource(
  value: number,
  audioCatalog: AudioCatalog
): AudioResource | null {
  return audioCatalog.resolveNumber(value);
}

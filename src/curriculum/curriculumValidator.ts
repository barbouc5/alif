import {
  ActivityConfig,
  ActivityDifficultyConfig,
  ActivityDifficultyParamValue,
  ActivityId,
  CURRICULUM_SCHEMA_VERSION,
  CurriculumMetadata,
  CurriculumStatus,
  CurriculumValidationIssue,
  CurriculumValidationResult,
  KNOWN_ACTIVITY_IDS,
  KNOWN_CURRICULUM_STATUSES,
  KNOWN_SCHOOL_LEVEL_IDS,
  SchoolLevelId,
  ValidatedCurriculum,
} from './types';

const SCHOOL_LEVEL_SET = new Set<string>(KNOWN_SCHOOL_LEVEL_IDS);
const STATUS_SET = new Set<string>(KNOWN_CURRICULUM_STATUSES);
const ACTIVITY_ID_SET = new Set<string>(KNOWN_ACTIVITY_IDS);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

export function isSchoolLevelId(value: unknown): value is SchoolLevelId {
  return typeof value === 'string' && SCHOOL_LEVEL_SET.has(value);
}

export function isCurriculumStatus(value: unknown): value is CurriculumStatus {
  return typeof value === 'string' && STATUS_SET.has(value);
}

export function isActivityId(value: unknown): value is ActivityId {
  return typeof value === 'string' && ACTIVITY_ID_SET.has(value);
}

function validateFlatParams(
  rawParams: unknown,
  path: string,
  issueCode: 'INVALID_DIFFICULTY' | 'INVALID_ACTIVITIES',
  issues: CurriculumValidationIssue[]
): { ok: true; params: Record<string, ActivityDifficultyParamValue> } | { ok: false } {
  if (!isPlainObject(rawParams)) {
    issues.push({
      code: issueCode,
      path,
      message: 'Params must be a plain object when provided.',
    });
    return { ok: false };
  }

  const validated: Record<string, ActivityDifficultyParamValue> = {};
  let hasError = false;
  for (const [paramKey, paramValue] of Object.entries(rawParams)) {
    const isPrimitive =
      typeof paramValue === 'string' ||
      typeof paramValue === 'boolean' ||
      (typeof paramValue === 'number' && Number.isFinite(paramValue));
    if (!isPrimitive) {
      issues.push({
        code: issueCode,
        path: `${path}.${paramKey}`,
        message: 'Param values must be strings, finite numbers, or booleans.',
      });
      hasError = true;
    } else {
      validated[paramKey] = paramValue;
    }
  }

  return hasError ? { ok: false } : { ok: true, params: validated };
}

function validateDifficulty(
  raw: unknown,
  path: string,
  issues: CurriculumValidationIssue[]
): ActivityDifficultyConfig | null {
  if (!isPlainObject(raw)) {
    issues.push({
      code: 'INVALID_DIFFICULTY',
      path,
      message: 'Difficulty entry must be an object.',
    });
    return null;
  }

  let hasError = false;

  if (!isNonEmptyString(raw.id)) {
    issues.push({
      code: 'INVALID_DIFFICULTY',
      path: `${path}.id`,
      message: 'Difficulty id must be a non-empty string.',
    });
    hasError = true;
  }

  if (!isNonEmptyString(raw.labelFr)) {
    issues.push({
      code: 'INVALID_DIFFICULTY',
      path: `${path}.labelFr`,
      message: 'Difficulty labelFr must be a non-empty string.',
    });
    hasError = true;
  }

  if (raw.shortLabel !== undefined && !isNonEmptyString(raw.shortLabel)) {
    issues.push({
      code: 'INVALID_DIFFICULTY',
      path: `${path}.shortLabel`,
      message: 'Difficulty shortLabel must be a non-empty string when provided.',
    });
    hasError = true;
  }

  let validatedParams: Record<string, ActivityDifficultyParamValue> | undefined;
  if (raw.params !== undefined) {
    const res = validateFlatParams(raw.params, `${path}.params`, 'INVALID_DIFFICULTY', issues);
    if (!res.ok) {
      hasError = true;
    } else {
      validatedParams = res.params;
    }
  }

  if (hasError) return null;

  return {
    id: (raw.id as string).trim(),
    labelFr: (raw.labelFr as string).trim(),
    ...(raw.shortLabel !== undefined ? { shortLabel: (raw.shortLabel as string).trim() } : {}),
    ...(validatedParams !== undefined ? { params: validatedParams } : {}),
  };
}

function validateActivity(
  raw: unknown,
  path: string,
  issues: CurriculumValidationIssue[]
): ActivityConfig | null {
  if (!isPlainObject(raw)) {
    issues.push({
      code: 'INVALID_ACTIVITIES',
      path,
      message: 'Activity entry must be an object.',
    });
    return null;
  }

  let hasError = false;

  if (!isActivityId(raw.id)) {
    issues.push({
      code: 'INVALID_ACTIVITY_ID',
      path: `${path}.id`,
      message: `Unknown or invalid activity id "${String(raw.id ?? '')}".`,
    });
    hasError = true;
  }

  if (typeof raw.enabled !== 'boolean') {
    issues.push({
      code: 'INVALID_ACTIVITIES',
      path: `${path}.enabled`,
      message: 'Activity enabled flag must be a boolean.',
    });
    hasError = true;
  }

  if (!isNonEmptyString(raw.labelFr)) {
    issues.push({
      code: 'INVALID_ACTIVITIES',
      path: `${path}.labelFr`,
      message: 'Activity labelFr must be a non-empty string.',
    });
    hasError = true;
  }

  if (raw.labelAr !== undefined && !isNonEmptyString(raw.labelAr)) {
    issues.push({
      code: 'INVALID_ACTIVITIES',
      path: `${path}.labelAr`,
      message: 'Activity labelAr must be a non-empty string when provided.',
    });
    hasError = true;
  }

  if (raw.rewardStars !== undefined && !isNonNegativeInteger(raw.rewardStars)) {
    issues.push({
      code: 'INVALID_ACTIVITIES',
      path: `${path}.rewardStars`,
      message: 'Activity rewardStars must be a non-negative integer when provided.',
    });
    hasError = true;
  }

  if (raw.questionsPerSession !== undefined && !isPositiveInteger(raw.questionsPerSession)) {
    issues.push({
      code: 'INVALID_ACTIVITIES',
      path: `${path}.questionsPerSession`,
      message: 'Activity questionsPerSession must be a positive integer when provided.',
    });
    hasError = true;
  }

  if (
    raw.usesDynamicEnrichment !== undefined &&
    typeof raw.usesDynamicEnrichment !== 'boolean'
  ) {
    issues.push({
      code: 'INVALID_ACTIVITIES',
      path: `${path}.usesDynamicEnrichment`,
      message: 'Activity usesDynamicEnrichment must be a boolean when provided.',
    });
    hasError = true;
  }

  if (
    raw.consumesDynamicCache !== undefined &&
    typeof raw.consumesDynamicCache !== 'boolean'
  ) {
    issues.push({
      code: 'INVALID_ACTIVITIES',
      path: `${path}.consumesDynamicCache`,
      message: 'Activity consumesDynamicCache must be a boolean when provided.',
    });
    hasError = true;
  }

  let validatedActivityParams: Record<string, ActivityDifficultyParamValue> | undefined;
  if (raw.params !== undefined) {
    const res = validateFlatParams(raw.params, `${path}.params`, 'INVALID_ACTIVITIES', issues);
    if (!res.ok) {
      hasError = true;
    } else {
      validatedActivityParams = res.params;
    }
  }

  const validatedDifficulties: ActivityDifficultyConfig[] = [];
  const seenDifficultyIds = new Set<string>();

  if (!Array.isArray(raw.difficulties)) {
    issues.push({
      code: 'INVALID_DIFFICULTY',
      path: `${path}.difficulties`,
      message: 'Activity difficulties must be an array.',
    });
    hasError = true;
  } else {
    raw.difficulties.forEach((diffRaw, idx) => {
      const diffPath = `${path}.difficulties[${idx}]`;
      const diff = validateDifficulty(diffRaw, diffPath, issues);
      if (!diff) {
        hasError = true;
        return;
      }
      if (seenDifficultyIds.has(diff.id)) {
        issues.push({
          code: 'DUPLICATE_DIFFICULTY_ID',
          path: `${diffPath}.id`,
          message: `Duplicate difficulty id "${diff.id}" in activity "${String(raw.id ?? '')}".`,
        });
        hasError = true;
        return;
      }
      seenDifficultyIds.add(diff.id);
      validatedDifficulties.push(diff);
    });
  }

  let validatedDefaultDifficultyId: string | undefined;
  if (raw.defaultDifficultyId !== undefined) {
    if (!isNonEmptyString(raw.defaultDifficultyId)) {
      issues.push({
        code: 'UNKNOWN_DEFAULT_DIFFICULTY',
        path: `${path}.defaultDifficultyId`,
        message: 'Activity defaultDifficultyId must be a non-empty string when provided.',
      });
      hasError = true;
    } else {
      const trimmed = raw.defaultDifficultyId.trim();
      if (!seenDifficultyIds.has(trimmed)) {
        issues.push({
          code: 'UNKNOWN_DEFAULT_DIFFICULTY',
          path: `${path}.defaultDifficultyId`,
          message: `defaultDifficultyId "${trimmed}" does not match any declared difficulty.`,
        });
        hasError = true;
      } else {
        validatedDefaultDifficultyId = trimmed;
      }
    }
  }

  if (hasError) return null;

  return {
    id: raw.id as ActivityId,
    enabled: raw.enabled as boolean,
    labelFr: (raw.labelFr as string).trim(),
    ...(raw.labelAr !== undefined ? { labelAr: (raw.labelAr as string).trim() } : {}),
    ...(validatedDefaultDifficultyId !== undefined
      ? { defaultDifficultyId: validatedDefaultDifficultyId }
      : {}),
    difficulties: validatedDifficulties,
    ...(validatedActivityParams !== undefined ? { params: validatedActivityParams } : {}),
    ...(raw.rewardStars !== undefined ? { rewardStars: raw.rewardStars as number } : {}),
    ...(raw.questionsPerSession !== undefined
      ? { questionsPerSession: raw.questionsPerSession as number }
      : {}),
    ...(raw.usesDynamicEnrichment !== undefined
      ? { usesDynamicEnrichment: raw.usesDynamicEnrichment as boolean }
      : {}),
    ...(raw.consumesDynamicCache !== undefined
      ? { consumesDynamicCache: raw.consumesDynamicCache as boolean }
      : {}),
  };
}

/**
 * Validates any raw curriculum JSON payload without external schema libraries.
 * Never throws: always returns a discriminated `CurriculumValidationResult`.
 */
export function validateCurriculum(raw: unknown): CurriculumValidationResult {
  const issues: CurriculumValidationIssue[] = [];

  if (!isPlainObject(raw)) {
    issues.push({
      code: 'INVALID_ROOT',
      path: '$',
      message: 'Curriculum document must be a JSON object.',
    });
    return { valid: false, curriculum: null, issues };
  }

  if (raw.schemaVersion !== CURRICULUM_SCHEMA_VERSION) {
    issues.push({
      code: 'UNSUPPORTED_SCHEMA_VERSION',
      path: '$.schemaVersion',
      message: `Unsupported schemaVersion "${String(raw.schemaVersion ?? 'undefined')}". Expected ${CURRICULUM_SCHEMA_VERSION}.`,
    });
  }

  let validatedMetadata: CurriculumMetadata | null = null;
  if (!isPlainObject(raw.metadata)) {
    issues.push({
      code: 'INVALID_METADATA',
      path: '$.metadata',
      message: 'Curriculum metadata must be an object.',
    });
  } else {
    const meta = raw.metadata;
    let metaError = false;

    if (!isSchoolLevelId(meta.id)) {
      issues.push({
        code: 'INVALID_LEVEL_ID',
        path: '$.metadata.id',
        message: `Invalid school level id "${String(meta.id ?? '')}".`,
      });
      metaError = true;
    }

    if (!isCurriculumStatus(meta.status)) {
      issues.push({
        code: 'INVALID_STATUS',
        path: '$.metadata.status',
        message: `Invalid curriculum status "${String(meta.status ?? '')}".`,
      });
      metaError = true;
    }

    const requiredTextFields = [
      'code',
      'labelFr',
      'labelAr',
      'ageRangeFr',
      'descriptionFr',
    ] as const;
    for (const field of requiredTextFields) {
      if (!isNonEmptyString(meta[field])) {
        issues.push({
          code: 'INVALID_METADATA',
          path: `$.metadata.${field}`,
          message: `Metadata field "${field}" must be a non-empty string.`,
        });
        metaError = true;
      }
    }

    if (!metaError) {
      validatedMetadata = {
        id: meta.id as SchoolLevelId,
        code: (meta.code as string).trim(),
        labelFr: (meta.labelFr as string).trim(),
        labelAr: (meta.labelAr as string).trim(),
        ageRangeFr: (meta.ageRangeFr as string).trim(),
        descriptionFr: (meta.descriptionFr as string).trim(),
        status: meta.status as CurriculumStatus,
      };
    }
  }

  const validatedActivities: ActivityConfig[] = [];
  const seenActivityIds = new Set<ActivityId>();

  if (!Array.isArray(raw.activities)) {
    issues.push({
      code: 'INVALID_ACTIVITIES',
      path: '$.activities',
      message: 'Curriculum activities must be an array.',
    });
  } else {
    raw.activities.forEach((actRaw, idx) => {
      const actPath = `$.activities[${idx}]`;
      const rawId = isPlainObject(actRaw) && isActivityId(actRaw.id) ? actRaw.id : null;
      if (rawId !== null) {
        if (seenActivityIds.has(rawId)) {
          issues.push({
            code: 'DUPLICATE_ACTIVITY_ID',
            path: `${actPath}.id`,
            message: `Duplicate activity id "${rawId}" in curriculum.`,
          });
          return;
        }
        seenActivityIds.add(rawId);
      }
      const act = validateActivity(actRaw, actPath, issues);
      if (!act) return;
      validatedActivities.push(act);
    });

    if (
      validatedMetadata?.status === 'active' &&
      validatedActivities.filter((a) => a.enabled).length === 0
    ) {
      issues.push({
        code: 'INVALID_ACTIVITIES',
        path: '$.activities',
        message: 'An active curriculum must declare at least one enabled activity.',
      });
    }
  }

  if (issues.length > 0 || !validatedMetadata) {
    return { valid: false, curriculum: null, issues };
  }

  const curriculum: ValidatedCurriculum = {
    schemaVersion: CURRICULUM_SCHEMA_VERSION,
    metadata: validatedMetadata,
    activities: validatedActivities,
  };

  return { valid: true, curriculum, issues: [] };
}

import {
  ActivityConfig,
  ActivityDifficultyConfig,
  ActivityDifficultyParamValue,
  ActivityId,
  CURRICULUM_SCHEMA_VERSION,
  CurriculumMetadata,
  CurriculumResourceRefs,
  CurriculumStatus,
  CurriculumValidationIssue,
  CurriculumValidationResult,
  DisciplineConfig,
  DisciplineKind,
  KNOWN_ACTIVITY_IDS,
  KNOWN_CURRICULUM_STATUSES,
  KNOWN_DISCIPLINE_KINDS,
  KNOWN_SCHOOL_LEVEL_IDS,
  SchoolLevelId,
  ValidatedCurriculum,
} from './types';

const SCHOOL_LEVEL_SET = new Set<string>(KNOWN_SCHOOL_LEVEL_IDS);
const STATUS_SET = new Set<string>(KNOWN_CURRICULUM_STATUSES);
const ACTIVITY_ID_SET = new Set<string>(KNOWN_ACTIVITY_IDS);
const DISCIPLINE_KIND_SET = new Set<string>(KNOWN_DISCIPLINE_KINDS);
const SAFE_IDENTIFIER_RE = /^[a-z0-9][a-z0-9._:-]{0,63}$/i;
const SAFE_VERSION_RE = /^[0-9A-Za-z][0-9A-Za-z._-]{0,31}$/;
const SAFE_REL_PATH_RE = /^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/;

const KNOWN_RESOURCE_REF_KEYS = [
  'alphabetRef',
  'numbersRef',
  'animalDrawingRef',
  'wordSlateRef',
  'wordChallengesRef',
  'treasureStickersRef',
  'animalShapesRef',
  'audioPhrasesRef',
  'audioManifestRef',
] as const;
const KNOWN_RESOURCE_REF_KEY_SET = new Set<string>(KNOWN_RESOURCE_REF_KEYS);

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

export function isDisciplineKind(value: unknown): value is DisciplineKind {
  return typeof value === 'string' && DISCIPLINE_KIND_SET.has(value);
}

function isValidIdentifier(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.trim() === value &&
    SAFE_IDENTIFIER_RE.test(value)
  );
}

function validateOptionalIdList(
  raw: unknown,
  path: string,
  issues: CurriculumValidationIssue[]
): readonly string[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) {
    issues.push({
      code: 'INVALID_METADATA',
      path,
      message: `${path} must be an array of non-empty identifiers when provided.`,
    });
    return undefined;
  }
  const out: string[] = [];
  const seen = new Set<string>();
  raw.forEach((item, idx) => {
    if (!isValidIdentifier(item)) {
      issues.push({
        code: 'INVALID_METADATA',
        path: `${path}[${idx}]`,
        message: `Identifier "${String(item ?? '')}" must match ${SAFE_IDENTIFIER_RE.source}.`,
      });
      return;
    }
    if (seen.has(item)) {
      issues.push({
        code: 'INVALID_METADATA',
        path: `${path}[${idx}]`,
        message: `Duplicate identifier "${item}" in ${path}.`,
      });
      return;
    }
    seen.add(item);
    out.push(item);
  });
  return out;
}

function isSafeRelativeRef(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.trim() === value &&
    SAFE_REL_PATH_RE.test(value) &&
    !value.includes('..') &&
    !value.startsWith('/')
  );
}

function validateResourceRefs(
  raw: unknown,
  issues: CurriculumValidationIssue[]
): CurriculumResourceRefs | undefined {
  if (raw === undefined) return undefined;
  if (!isPlainObject(raw)) {
    issues.push({
      code: 'INVALID_RESOURCE_REFS',
      path: '$.resourceRefs',
      message: 'Curriculum resourceRefs must be a plain object when provided.',
    });
    return undefined;
  }

  const out: Record<string, string> = {};
  let hasError = false;
  for (const [key, val] of Object.entries(raw)) {
    if (!KNOWN_RESOURCE_REF_KEY_SET.has(key)) {
      issues.push({
        code: 'INVALID_RESOURCE_REFS',
        path: `$.resourceRefs.${key}`,
        message: `Unknown curriculum resourceRef key "${key}".`,
      });
      hasError = true;
      continue;
    }
    if (!isSafeRelativeRef(val)) {
      issues.push({
        code: 'INVALID_RESOURCE_REFS',
        path: `$.resourceRefs.${key}`,
        message: `resourceRefs.${key} must be a safe relative path (got "${String(val ?? '')}").`,
      });
      hasError = true;
      continue;
    }
    out[key] = val;
  }

  return hasError ? undefined : (out as CurriculumResourceRefs);
}

function validateDisciplines(
  raw: unknown,
  issues: CurriculumValidationIssue[]
): readonly DisciplineConfig[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) {
    issues.push({
      code: 'INVALID_DISCIPLINES',
      path: '$.disciplines',
      message: 'Curriculum disciplines must be an array when provided.',
    });
    return undefined;
  }

  const out: DisciplineConfig[] = [];
  const seenIds = new Set<string>();

  raw.forEach((entry, idx) => {
    const entryPath = `$.disciplines[${idx}]`;
    if (!isPlainObject(entry)) {
      issues.push({
        code: 'INVALID_DISCIPLINES',
        path: entryPath,
        message: 'Discipline entry must be an object.',
      });
      return;
    }

    let entryError = false;

    if (!isValidIdentifier(entry.id)) {
      issues.push({
        code: 'INVALID_DISCIPLINES',
        path: `${entryPath}.id`,
        message: `Discipline id "${String(entry.id ?? '')}" must be a valid non-empty identifier.`,
      });
      entryError = true;
    } else if (seenIds.has(entry.id)) {
      issues.push({
        code: 'DUPLICATE_DISCIPLINE_ID',
        path: `${entryPath}.id`,
        message: `Duplicate discipline id "${entry.id}" in curriculum.`,
      });
      entryError = true;
    } else {
      seenIds.add(entry.id);
    }

    if (!isNonEmptyString(entry.labelFr)) {
      issues.push({
        code: 'INVALID_DISCIPLINES',
        path: `${entryPath}.labelFr`,
        message: 'Discipline labelFr must be a non-empty string.',
      });
      entryError = true;
    }

    if (!isDisciplineKind(entry.kind)) {
      issues.push({
        code: 'INVALID_DISCIPLINES',
        path: `${entryPath}.kind`,
        message: `Discipline kind "${String(entry.kind ?? '')}" must be "language" or "general".`,
      });
      entryError = true;
    }

    if (entry.kind === 'language') {
      if (!isValidIdentifier(entry.languageId)) {
        issues.push({
          code: 'INVALID_DISCIPLINES',
          path: `${entryPath}.languageId`,
          message: 'Language discipline must declare a valid languageId.',
        });
        entryError = true;
      }
    } else if (entry.languageId !== undefined && !isValidIdentifier(entry.languageId)) {
      issues.push({
        code: 'INVALID_DISCIPLINES',
        path: `${entryPath}.languageId`,
        message: 'Discipline languageId must be a valid identifier when provided.',
      });
      entryError = true;
    }

    if (typeof entry.enabled !== 'boolean') {
      issues.push({
        code: 'INVALID_DISCIPLINES',
        path: `${entryPath}.enabled`,
        message: 'Discipline enabled flag must be a boolean.',
      });
      entryError = true;
    }

    const validActivityIds: ActivityId[] = [];
    const seenActIds = new Set<ActivityId>();
    if (!Array.isArray(entry.activityIds)) {
      issues.push({
        code: 'INVALID_DISCIPLINES',
        path: `${entryPath}.activityIds`,
        message: 'Discipline activityIds must be an array.',
      });
      entryError = true;
    } else {
      entry.activityIds.forEach((actId, actIdx) => {
        if (!isActivityId(actId)) {
          issues.push({
            code: 'INVALID_ACTIVITY_ID',
            path: `${entryPath}.activityIds[${actIdx}]`,
            message: `Unknown activity id "${String(actId ?? '')}" in discipline "${String(entry.id ?? '')}".`,
          });
          entryError = true;
          return;
        }
        if (seenActIds.has(actId)) {
          issues.push({
            code: 'DUPLICATE_ACTIVITY_ID',
            path: `${entryPath}.activityIds[${actIdx}]`,
            message: `Duplicate activity id "${actId}" in discipline "${String(entry.id ?? '')}".`,
          });
          entryError = true;
          return;
        }
        seenActIds.add(actId);
        validActivityIds.push(actId);
      });
    }

    if (!entryError) {
      out.push({
        id: entry.id as string,
        labelFr: (entry.labelFr as string).trim(),
        kind: entry.kind as DisciplineKind,
        ...(entry.languageId !== undefined ? { languageId: entry.languageId as string } : {}),
        enabled: entry.enabled as boolean,
        activityIds: validActivityIds,
      });
    }
  });

  return out;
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

  if (raw.disciplineId !== undefined && !isValidIdentifier(raw.disciplineId)) {
    issues.push({
      code: 'INVALID_ACTIVITIES',
      path: `${path}.disciplineId`,
      message: 'Activity disciplineId must be a valid identifier when provided.',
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
    ...(raw.disciplineId !== undefined ? { disciplineId: raw.disciplineId as string } : {}),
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

    const optionalIdFields = ['programId', 'languageId', 'cycleId', 'defaultDisciplineId'] as const;
    for (const field of optionalIdFields) {
      if (meta[field] !== undefined && !isValidIdentifier(meta[field])) {
        issues.push({
          code: 'INVALID_METADATA',
          path: `$.metadata.${field}`,
          message: `Metadata field "${field}" must be a valid non-empty identifier when provided.`,
        });
        metaError = true;
      }
    }

    if (
      meta.version !== undefined &&
      (typeof meta.version !== 'string' ||
        meta.version.trim() !== meta.version ||
        !SAFE_VERSION_RE.test(meta.version))
    ) {
      issues.push({
        code: 'INVALID_METADATA',
        path: '$.metadata.version',
        message: `Metadata field "version" must be a valid version string when provided (got "${String(meta.version ?? '')}").`,
      });
      metaError = true;
    }

    if (!metaError) {
      validatedMetadata = {
        id: meta.id as SchoolLevelId,
        ...(meta.programId !== undefined ? { programId: meta.programId as string } : {}),
        ...(meta.version !== undefined ? { version: meta.version as string } : {}),
        ...(meta.languageId !== undefined ? { languageId: meta.languageId as string } : {}),
        ...(meta.cycleId !== undefined ? { cycleId: meta.cycleId as string } : {}),
        ...(meta.defaultDisciplineId !== undefined
          ? { defaultDisciplineId: meta.defaultDisciplineId as string }
          : {}),
        code: (meta.code as string).trim(),
        labelFr: (meta.labelFr as string).trim(),
        labelAr: (meta.labelAr as string).trim(),
        ageRangeFr: (meta.ageRangeFr as string).trim(),
        descriptionFr: (meta.descriptionFr as string).trim(),
        status: meta.status as CurriculumStatus,
      };
    }
  }

  const validatedDisciplines = validateDisciplines(raw.disciplines, issues);
  const validatedThemeIds = validateOptionalIdList(raw.themeIds, '$.themeIds', issues);
  const validatedObjectiveIds = validateOptionalIdList(raw.objectiveIds, '$.objectiveIds', issues);
  const validatedCompetencyIds = validateOptionalIdList(
    raw.competencyIds,
    '$.competencyIds',
    issues
  );
  const validatedResourceRefs = validateResourceRefs(raw.resourceRefs, issues);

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

  // Cross-check disciplines <-> activities & metadata.defaultDisciplineId when disciplines are declared
  if (validatedDisciplines !== undefined) {
    const disciplineIds = new Set(validatedDisciplines.map((d) => d.id));
    if (
      validatedMetadata?.defaultDisciplineId !== undefined &&
      !disciplineIds.has(validatedMetadata.defaultDisciplineId)
    ) {
      issues.push({
        code: 'DISCIPLINE_ACTIVITY_MISMATCH',
        path: '$.metadata.defaultDisciplineId',
        message: `defaultDisciplineId "${validatedMetadata.defaultDisciplineId}" does not match any declared discipline.`,
      });
    }

    validatedDisciplines.forEach((disc, idx) => {
      disc.activityIds.forEach((actId, actIdx) => {
        if (!seenActivityIds.has(actId)) {
          issues.push({
            code: 'DISCIPLINE_ACTIVITY_MISMATCH',
            path: `$.disciplines[${idx}].activityIds[${actIdx}]`,
            message: `Discipline "${disc.id}" references undeclared activity "${actId}".`,
          });
        }
      });
    });

    validatedActivities.forEach((act, idx) => {
      if (act.disciplineId !== undefined && !disciplineIds.has(act.disciplineId)) {
        issues.push({
          code: 'DISCIPLINE_ACTIVITY_MISMATCH',
          path: `$.activities[${idx}].disciplineId`,
          message: `Activity "${act.id}" references unknown disciplineId "${act.disciplineId}".`,
        });
      }
    });
  } else if (validatedMetadata?.defaultDisciplineId !== undefined) {
    issues.push({
      code: 'DISCIPLINE_ACTIVITY_MISMATCH',
      path: '$.metadata.defaultDisciplineId',
      message: 'defaultDisciplineId requires a non-empty disciplines array.',
    });
  }

  if (issues.length > 0 || !validatedMetadata) {
    return { valid: false, curriculum: null, issues };
  }

  const curriculum: ValidatedCurriculum = {
    schemaVersion: CURRICULUM_SCHEMA_VERSION,
    metadata: validatedMetadata,
    ...(validatedDisciplines !== undefined ? { disciplines: validatedDisciplines } : {}),
    ...(validatedThemeIds !== undefined ? { themeIds: validatedThemeIds } : {}),
    ...(validatedObjectiveIds !== undefined ? { objectiveIds: validatedObjectiveIds } : {}),
    ...(validatedCompetencyIds !== undefined ? { competencyIds: validatedCompetencyIds } : {}),
    ...(validatedResourceRefs !== undefined ? { resourceRefs: validatedResourceRefs } : {}),
    activities: validatedActivities,
  };

  return { valid: true, curriculum, issues: [] };
}

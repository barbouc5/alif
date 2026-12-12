import { normalizeActivityToolBinding } from './toolRegistry';
import {
  ActivityConfig,
  ActivityDifficultyConfig,
  ActivityDifficultyParamValue,
  ActivityId,
  ActivityInstanceId,
  CURRICULUM_SCHEMA_VERSION,
  CurriculumCompetencyConfig,
  CurriculumEnrichmentPolicy,
  CurriculumHomePresentation,
  CurriculumMetadata,
  CurriculumObjectiveConfig,
  CurriculumResourceRefs,
  CurriculumStatus,
  CurriculumThemeConfig,
  CurriculumThemeTarget,
  CurriculumValidationIssue,
  CurriculumValidationResult,
  DisciplineConfig,
  DisciplineKind,
  KNOWN_ACTIVITY_IDS,
  KNOWN_CURRICULUM_STATUSES,
  KNOWN_DISCIPLINE_KINDS,
  KNOWN_NAV_GAME_IDS,
  KNOWN_NAV_SECTION_IDS,
  KNOWN_SCHOOL_LEVEL_IDS,
  KNOWN_THEME_ICON_IDS,
  KNOWN_THEME_TONES,
  NavGameId,
  NavSectionId,
  SchoolLevelId,
  ThemeIconId,
  ThemeTone,
  ValidatedCurriculum,
} from './types';

const SCHOOL_LEVEL_SET = new Set<string>(KNOWN_SCHOOL_LEVEL_IDS);
const STATUS_SET = new Set<string>(KNOWN_CURRICULUM_STATUSES);
const ACTIVITY_ID_SET = new Set<string>(KNOWN_ACTIVITY_IDS);
const DISCIPLINE_KIND_SET = new Set<string>(KNOWN_DISCIPLINE_KINDS);
const THEME_ICON_SET = new Set<string>(KNOWN_THEME_ICON_IDS);
const THEME_TONE_SET = new Set<string>(KNOWN_THEME_TONES);
const NAV_SECTION_SET = new Set<string>(KNOWN_NAV_SECTION_IDS);
const NAV_GAME_SET = new Set<string>(KNOWN_NAV_GAME_IDS);
const SAFE_IDENTIFIER_RE = /^[a-z0-9][a-z0-9._:-]{0,63}$/i;
const SAFE_ACTIVITY_INSTANCE_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_ACTIVITY_INSTANCE_ID_LENGTH = 64;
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

const KNOWN_RESOURCE_PACK_ARRAY_KEYS = [
  'lexicalPackRefs',
  'wordSlatePackRefs',
  'visualPackRefs',
  'audioManifestPackRefs',
] as const;
const KNOWN_RESOURCE_PACK_ARRAY_KEY_SET = new Set<string>(KNOWN_RESOURCE_PACK_ARRAY_KEYS);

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

export function isValidActivityInstanceId(value: unknown): value is ActivityInstanceId {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= MAX_ACTIVITY_INSTANCE_ID_LENGTH &&
    value.trim() === value &&
    SAFE_ACTIVITY_INSTANCE_ID_RE.test(value)
  );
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

  const out: Record<string, string | readonly string[]> = {};
  let hasError = false;
  for (const [key, val] of Object.entries(raw)) {
    if (KNOWN_RESOURCE_PACK_ARRAY_KEY_SET.has(key)) {
      if (!Array.isArray(val)) {
        issues.push({
          code: 'INVALID_RESOURCE_REFS',
          path: `$.resourceRefs.${key}`,
          message: `resourceRefs.${key} must be an array of safe relative paths when provided.`,
        });
        hasError = true;
        continue;
      }
      const seen = new Set<string>();
      const validPaths: string[] = [];
      val.forEach((item, idx) => {
        if (!isSafeRelativeRef(item)) {
          issues.push({
            code: 'INVALID_RESOURCE_REFS',
            path: `$.resourceRefs.${key}[${idx}]`,
            message: `resourceRefs.${key}[${idx}] must be a safe relative path (got "${String(item ?? '')}").`,
          });
          hasError = true;
          return;
        }
        if (seen.has(item)) {
          issues.push({
            code: 'INVALID_RESOURCE_REFS',
            path: `$.resourceRefs.${key}[${idx}]`,
            message: `Duplicate resource pack reference "${item}" in resourceRefs.${key}.`,
          });
          hasError = true;
          return;
        }
        seen.add(item);
        validPaths.push(item);
      });
      out[key] = validPaths;
      continue;
    }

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

function validateEnrichmentPolicy(
  raw: unknown,
  issues: CurriculumValidationIssue[]
): CurriculumEnrichmentPolicy | undefined {
  if (raw === undefined) return undefined;
  if (!isPlainObject(raw)) {
    issues.push({
      code: 'INVALID_ENRICHMENT_POLICY',
      path: '$.enrichmentPolicy',
      message: 'Curriculum enrichmentPolicy must be a plain object when provided.',
    });
    return undefined;
  }

  let hasError = false;
  const validateStringArray = (field: string): readonly string[] | undefined => {
    const value = raw[field];
    if (value === undefined) return undefined;
    if (!Array.isArray(value)) {
      issues.push({
        code: 'INVALID_ENRICHMENT_POLICY',
        path: `$.enrichmentPolicy.${field}`,
        message: `enrichmentPolicy.${field} must be an array of non-empty strings when provided.`,
      });
      hasError = true;
      return undefined;
    }
    const items: string[] = [];
    const seen = new Set<string>();
    value.forEach((entry, idx) => {
      if (!isNonEmptyString(entry)) {
        issues.push({
          code: 'INVALID_ENRICHMENT_POLICY',
          path: `$.enrichmentPolicy.${field}[${idx}]`,
          message: `enrichmentPolicy.${field}[${idx}] must be a non-empty string.`,
        });
        hasError = true;
        return;
      }
      const trimmed = entry.trim();
      if (!seen.has(trimmed)) {
        seen.add(trimmed);
        items.push(trimmed);
      }
    });
    return items;
  };

  const targetThemes = validateStringArray('targetThemes');
  const excludedDomains = validateStringArray('excludedDomains');
  const preferredWordClasses = validateStringArray('preferredWordClasses');

  if (raw.minWordLetters !== undefined && !isPositiveInteger(raw.minWordLetters)) {
    issues.push({
      code: 'INVALID_ENRICHMENT_POLICY',
      path: '$.enrichmentPolicy.minWordLetters',
      message: 'enrichmentPolicy.minWordLetters must be a positive integer when provided.',
    });
    hasError = true;
  }

  if (raw.maxWordLetters !== undefined && !isPositiveInteger(raw.maxWordLetters)) {
    issues.push({
      code: 'INVALID_ENRICHMENT_POLICY',
      path: '$.enrichmentPolicy.maxWordLetters',
      message: 'enrichmentPolicy.maxWordLetters must be a positive integer when provided.',
    });
    hasError = true;
  }

  if (
    isPositiveInteger(raw.minWordLetters) &&
    isPositiveInteger(raw.maxWordLetters) &&
    raw.minWordLetters > raw.maxWordLetters
  ) {
    issues.push({
      code: 'INVALID_ENRICHMENT_POLICY',
      path: '$.enrichmentPolicy.maxWordLetters',
      message: 'enrichmentPolicy.maxWordLetters must be >= minWordLetters.',
    });
    hasError = true;
  }

  if (raw.requireDiacritics !== undefined && typeof raw.requireDiacritics !== 'boolean') {
    issues.push({
      code: 'INVALID_ENRICHMENT_POLICY',
      path: '$.enrichmentPolicy.requireDiacritics',
      message: 'enrichmentPolicy.requireDiacritics must be a boolean when provided.',
    });
    hasError = true;
  }

  if (
    raw.requireCompleteMediaForSelection !== undefined &&
    typeof raw.requireCompleteMediaForSelection !== 'boolean'
  ) {
    issues.push({
      code: 'INVALID_ENRICHMENT_POLICY',
      path: '$.enrichmentPolicy.requireCompleteMediaForSelection',
      message: 'enrichmentPolicy.requireCompleteMediaForSelection must be a boolean when provided.',
    });
    hasError = true;
  }

  if (hasError) return undefined;

  return {
    ...(targetThemes !== undefined ? { targetThemes } : {}),
    ...(excludedDomains !== undefined ? { excludedDomains } : {}),
    ...(preferredWordClasses !== undefined ? { preferredWordClasses } : {}),
    ...(raw.minWordLetters !== undefined ? { minWordLetters: raw.minWordLetters as number } : {}),
    ...(raw.maxWordLetters !== undefined ? { maxWordLetters: raw.maxWordLetters as number } : {}),
    ...(raw.requireDiacritics !== undefined
      ? { requireDiacritics: raw.requireDiacritics as boolean }
      : {}),
    ...(raw.requireCompleteMediaForSelection !== undefined
      ? { requireCompleteMediaForSelection: raw.requireCompleteMediaForSelection as boolean }
      : {}),
  };
}

function validateThemeTarget(
  raw: unknown,
  path: string,
  issueCode: 'INVALID_THEMES' | 'INVALID_HOME_PRESENTATION',
  issues: CurriculumValidationIssue[]
): CurriculumThemeTarget | null {
  if (!isPlainObject(raw)) {
    issues.push({
      code: issueCode,
      path,
      message: `${path} must be an object with kind "section", "game", or "activity".`,
    });
    return null;
  }

  if (raw.kind === 'section') {
    if (typeof raw.section !== 'string' || !NAV_SECTION_SET.has(raw.section)) {
      issues.push({
        code: issueCode,
        path: `${path}.section`,
        message: `Unknown navigation section "${String(raw.section ?? '')}".`,
      });
      return null;
    }
    return { kind: 'section', section: raw.section as NavSectionId };
  }

  if (raw.kind === 'game') {
    if (typeof raw.gameId !== 'string' || !NAV_GAME_SET.has(raw.gameId)) {
      issues.push({
        code: issueCode,
        path: `${path}.gameId`,
        message: `Unknown navigation gameId "${String(raw.gameId ?? '')}".`,
      });
      return null;
    }
    if (
      raw.chapter !== undefined &&
      raw.chapter !== 'all' &&
      !isPositiveInteger(raw.chapter)
    ) {
      issues.push({
        code: issueCode,
        path: `${path}.chapter`,
        message: `Game target chapter must be "all" or a positive integer when provided.`,
      });
      return null;
    }
    return {
      kind: 'game',
      gameId: raw.gameId as NavGameId,
      ...(raw.chapter !== undefined ? { chapter: raw.chapter as number | 'all' } : {}),
    };
  }

  if (raw.kind === 'activity') {
    if (!isValidActivityInstanceId(raw.activityId)) {
      issues.push({
        code: issueCode,
        path: `${path}.activityId`,
        message: `Activity target activityId "${String(raw.activityId ?? '')}" must be a valid kebab-case instance identifier.`,
      });
      return null;
    }
    if (
      raw.chapter !== undefined &&
      raw.chapter !== 'all' &&
      !isPositiveInteger(raw.chapter)
    ) {
      issues.push({
        code: issueCode,
        path: `${path}.chapter`,
        message: `Activity target chapter must be "all" or a positive integer when provided.`,
      });
      return null;
    }
    if (raw.difficultyId !== undefined && !isNonEmptyString(raw.difficultyId)) {
      issues.push({
        code: issueCode,
        path: `${path}.difficultyId`,
        message: `Activity target difficultyId must be a non-empty string when provided.`,
      });
      return null;
    }
    return {
      kind: 'activity',
      activityId: raw.activityId,
      ...(raw.chapter !== undefined ? { chapter: raw.chapter as number | 'all' } : {}),
      ...(raw.difficultyId !== undefined
        ? { difficultyId: (raw.difficultyId as string).trim() }
        : {}),
    };
  }

  issues.push({
    code: issueCode,
    path: `${path}.kind`,
    message: `Target kind "${String(raw.kind ?? '')}" must be "section", "game", or "activity".`,
  });
  return null;
}

function validateThemes(
  raw: unknown,
  issues: CurriculumValidationIssue[]
): readonly CurriculumThemeConfig[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) {
    issues.push({
      code: 'INVALID_THEMES',
      path: '$.themes',
      message: 'Curriculum themes must be an array when provided.',
    });
    return undefined;
  }

  const out: CurriculumThemeConfig[] = [];
  const seenIds = new Set<string>();

  raw.forEach((entry, idx) => {
    const entryPath = `$.themes[${idx}]`;
    if (!isPlainObject(entry)) {
      issues.push({
        code: 'INVALID_THEMES',
        path: entryPath,
        message: 'Theme entry must be an object.',
      });
      return;
    }

    let entryError = false;

    if (!isValidIdentifier(entry.id)) {
      issues.push({
        code: 'INVALID_THEMES',
        path: `${entryPath}.id`,
        message: `Theme id "${String(entry.id ?? '')}" must be a valid non-empty identifier.`,
      });
      entryError = true;
    } else if (seenIds.has(entry.id)) {
      issues.push({
        code: 'DUPLICATE_THEME_ID',
        path: `${entryPath}.id`,
        message: `Duplicate theme id "${entry.id}" in curriculum.`,
      });
      entryError = true;
    } else {
      seenIds.add(entry.id);
    }

    if (!isNonEmptyString(entry.titleFr)) {
      issues.push({
        code: 'INVALID_THEMES',
        path: `${entryPath}.titleFr`,
        message: 'Theme titleFr must be a non-empty string.',
      });
      entryError = true;
    }

    if (entry.dockLabelFr !== undefined && !isNonEmptyString(entry.dockLabelFr)) {
      issues.push({
        code: 'INVALID_THEMES',
        path: `${entryPath}.dockLabelFr`,
        message: 'Theme dockLabelFr must be a non-empty string when provided.',
      });
      entryError = true;
    }

    if (entry.shortLabelFr !== undefined && !isNonEmptyString(entry.shortLabelFr)) {
      issues.push({
        code: 'INVALID_THEMES',
        path: `${entryPath}.shortLabelFr`,
        message: 'Theme shortLabelFr must be a non-empty string when provided.',
      });
      entryError = true;
    }

    if (!isNonEmptyString(entry.descriptionFr)) {
      issues.push({
        code: 'INVALID_THEMES',
        path: `${entryPath}.descriptionFr`,
        message: 'Theme descriptionFr must be a non-empty string.',
      });
      entryError = true;
    }

    if (typeof entry.icon !== 'string' || !THEME_ICON_SET.has(entry.icon)) {
      issues.push({
        code: 'INVALID_THEMES',
        path: `${entryPath}.icon`,
        message: `Unknown theme icon "${String(entry.icon ?? '')}".`,
      });
      entryError = true;
    }

    if (typeof entry.tone !== 'string' || !THEME_TONE_SET.has(entry.tone)) {
      issues.push({
        code: 'INVALID_THEMES',
        path: `${entryPath}.tone`,
        message: `Unknown theme tone "${String(entry.tone ?? '')}".`,
      });
      entryError = true;
    }

    if (!isNonNegativeInteger(entry.order)) {
      issues.push({
        code: 'INVALID_THEMES',
        path: `${entryPath}.order`,
        message: 'Theme order must be a non-negative integer.',
      });
      entryError = true;
    }

    if (typeof entry.enabled !== 'boolean') {
      issues.push({
        code: 'INVALID_THEMES',
        path: `${entryPath}.enabled`,
        message: 'Theme enabled must be a boolean.',
      });
      entryError = true;
    }

    if (typeof entry.showOnHome !== 'boolean') {
      issues.push({
        code: 'INVALID_THEMES',
        path: `${entryPath}.showOnHome`,
        message: 'Theme showOnHome must be a boolean.',
      });
      entryError = true;
    }

    if (typeof entry.showInNav !== 'boolean') {
      issues.push({
        code: 'INVALID_THEMES',
        path: `${entryPath}.showInNav`,
        message: 'Theme showInNav must be a boolean.',
      });
      entryError = true;
    }

    const validActivityIds: ActivityInstanceId[] = [];
    const seenActIds = new Set<ActivityInstanceId>();
    if (!Array.isArray(entry.activityIds)) {
      issues.push({
        code: 'INVALID_THEMES',
        path: `${entryPath}.activityIds`,
        message: 'Theme activityIds must be an array.',
      });
      entryError = true;
    } else {
      entry.activityIds.forEach((actId, actIdx) => {
        if (!isValidActivityInstanceId(actId)) {
          issues.push({
            code: 'INVALID_ACTIVITY_ID',
            path: `${entryPath}.activityIds[${actIdx}]`,
            message: `Invalid activity instance id "${String(actId ?? '')}" in theme "${String(entry.id ?? '')}".`,
          });
          entryError = true;
          return;
        }
        if (seenActIds.has(actId)) {
          issues.push({
            code: 'DUPLICATE_ACTIVITY_ID',
            path: `${entryPath}.activityIds[${actIdx}]`,
            message: `Duplicate activity id "${actId}" in theme "${String(entry.id ?? '')}".`,
          });
          entryError = true;
          return;
        }
        seenActIds.add(actId);
        validActivityIds.push(actId);
      });
    }

    const target = validateThemeTarget(entry.target, `${entryPath}.target`, 'INVALID_THEMES', issues);
    if (!target) {
      entryError = true;
    }

    if (!entryError && target) {
      out.push({
        id: entry.id as string,
        titleFr: (entry.titleFr as string).trim(),
        ...(entry.dockLabelFr !== undefined ? { dockLabelFr: (entry.dockLabelFr as string).trim() } : {}),
        ...(entry.shortLabelFr !== undefined ? { shortLabelFr: (entry.shortLabelFr as string).trim() } : {}),
        descriptionFr: (entry.descriptionFr as string).trim(),
        icon: entry.icon as ThemeIconId,
        tone: entry.tone as ThemeTone,
        order: entry.order as number,
        activityIds: validActivityIds,
        enabled: entry.enabled as boolean,
        showOnHome: entry.showOnHome as boolean,
        showInNav: entry.showInNav as boolean,
        target,
      });
    }
  });

  return out;
}

function validateObjectives(
  raw: unknown,
  issues: CurriculumValidationIssue[]
): readonly CurriculumObjectiveConfig[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) {
    issues.push({
      code: 'INVALID_OBJECTIVES',
      path: '$.objectives',
      message: 'Curriculum objectives must be an array when provided.',
    });
    return undefined;
  }

  const out: CurriculumObjectiveConfig[] = [];
  const seenIds = new Set<string>();

  raw.forEach((entry, idx) => {
    const entryPath = `$.objectives[${idx}]`;
    if (!isPlainObject(entry)) {
      issues.push({
        code: 'INVALID_OBJECTIVES',
        path: entryPath,
        message: 'Objective entry must be an object.',
      });
      return;
    }

    let entryError = false;
    if (!isValidIdentifier(entry.id)) {
      issues.push({
        code: 'INVALID_OBJECTIVES',
        path: `${entryPath}.id`,
        message: `Objective id "${String(entry.id ?? '')}" must be a valid identifier.`,
      });
      entryError = true;
    } else if (seenIds.has(entry.id)) {
      issues.push({
        code: 'INVALID_OBJECTIVES',
        path: `${entryPath}.id`,
        message: `Duplicate objective id "${entry.id}".`,
      });
      entryError = true;
    } else {
      seenIds.add(entry.id);
    }

    if (!isNonEmptyString(entry.titleFr)) {
      issues.push({
        code: 'INVALID_OBJECTIVES',
        path: `${entryPath}.titleFr`,
        message: 'Objective titleFr must be a non-empty string.',
      });
      entryError = true;
    }

    if (entry.descriptionFr !== undefined && !isNonEmptyString(entry.descriptionFr)) {
      issues.push({
        code: 'INVALID_OBJECTIVES',
        path: `${entryPath}.descriptionFr`,
        message: 'Objective descriptionFr must be a non-empty string when provided.',
      });
      entryError = true;
    }

    if (entry.perReference !== undefined && !isNonEmptyString(entry.perReference)) {
      issues.push({
        code: 'INVALID_OBJECTIVES',
        path: `${entryPath}.perReference`,
        message: 'Objective perReference must be a non-empty string when provided.',
      });
      entryError = true;
    }

    if (!entryError) {
      out.push({
        id: entry.id as string,
        titleFr: (entry.titleFr as string).trim(),
        ...(entry.descriptionFr !== undefined ? { descriptionFr: (entry.descriptionFr as string).trim() } : {}),
        ...(entry.perReference !== undefined ? { perReference: (entry.perReference as string).trim() } : {}),
      });
    }
  });

  return out;
}

function validateCompetencies(
  raw: unknown,
  issues: CurriculumValidationIssue[]
): readonly CurriculumCompetencyConfig[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) {
    issues.push({
      code: 'INVALID_COMPETENCIES',
      path: '$.competencies',
      message: 'Curriculum competencies must be an array when provided.',
    });
    return undefined;
  }

  const out: CurriculumCompetencyConfig[] = [];
  const seenIds = new Set<string>();

  raw.forEach((entry, idx) => {
    const entryPath = `$.competencies[${idx}]`;
    if (!isPlainObject(entry)) {
      issues.push({
        code: 'INVALID_COMPETENCIES',
        path: entryPath,
        message: 'Competency entry must be an object.',
      });
      return;
    }

    let entryError = false;
    if (!isValidIdentifier(entry.id)) {
      issues.push({
        code: 'INVALID_COMPETENCIES',
        path: `${entryPath}.id`,
        message: `Competency id "${String(entry.id ?? '')}" must be a valid identifier.`,
      });
      entryError = true;
    } else if (seenIds.has(entry.id)) {
      issues.push({
        code: 'INVALID_COMPETENCIES',
        path: `${entryPath}.id`,
        message: `Duplicate competency id "${entry.id}".`,
      });
      entryError = true;
    } else {
      seenIds.add(entry.id);
    }

    if (!isNonEmptyString(entry.labelFr)) {
      issues.push({
        code: 'INVALID_COMPETENCIES',
        path: `${entryPath}.labelFr`,
        message: 'Competency labelFr must be a non-empty string.',
      });
      entryError = true;
    }

    if (entry.objectiveId !== undefined && !isValidIdentifier(entry.objectiveId)) {
      issues.push({
        code: 'INVALID_COMPETENCIES',
        path: `${entryPath}.objectiveId`,
        message: 'Competency objectiveId must be a valid identifier when provided.',
      });
      entryError = true;
    }

    if (typeof entry.implemented !== 'boolean') {
      issues.push({
        code: 'INVALID_COMPETENCIES',
        path: `${entryPath}.implemented`,
        message: 'Competency implemented flag must be a boolean.',
      });
      entryError = true;
    }

    const validActivityIds: ActivityInstanceId[] = [];
    const seenActIds = new Set<ActivityInstanceId>();
    if (!Array.isArray(entry.activityIds)) {
      issues.push({
        code: 'INVALID_COMPETENCIES',
        path: `${entryPath}.activityIds`,
        message: 'Competency activityIds must be an array.',
      });
      entryError = true;
    } else {
      entry.activityIds.forEach((actId, actIdx) => {
        if (!isValidActivityInstanceId(actId)) {
          issues.push({
            code: 'INVALID_ACTIVITY_ID',
            path: `${entryPath}.activityIds[${actIdx}]`,
            message: `Invalid activity instance id "${String(actId ?? '')}" in competency "${String(entry.id ?? '')}".`,
          });
          entryError = true;
          return;
        }
        if (!seenActIds.has(actId)) {
          seenActIds.add(actId);
          validActivityIds.push(actId);
        }
      });
    }

    if (!entryError) {
      out.push({
        id: entry.id as string,
        labelFr: (entry.labelFr as string).trim(),
        ...(entry.objectiveId !== undefined ? { objectiveId: entry.objectiveId as string } : {}),
        activityIds: validActivityIds,
        implemented: entry.implemented as boolean,
      });
    }
  });

  return out;
}

function validateHomePresentation(
  raw: unknown,
  issues: CurriculumValidationIssue[]
): CurriculumHomePresentation | undefined {
  if (raw === undefined) return undefined;
  if (!isPlainObject(raw)) {
    issues.push({
      code: 'INVALID_HOME_PRESENTATION',
      path: '$.homePresentation',
      message: 'Curriculum homePresentation must be an object when provided.',
    });
    return undefined;
  }

  let hasError = false;
  if (!isNonEmptyString(raw.heroTitleFr)) {
    issues.push({
      code: 'INVALID_HOME_PRESENTATION',
      path: '$.homePresentation.heroTitleFr',
      message: 'homePresentation.heroTitleFr must be a non-empty string.',
    });
    hasError = true;
  }

  if (raw.heroSubtitleFr !== undefined && !isNonEmptyString(raw.heroSubtitleFr)) {
    issues.push({
      code: 'INVALID_HOME_PRESENTATION',
      path: '$.homePresentation.heroSubtitleFr',
      message: 'homePresentation.heroSubtitleFr must be a non-empty string when provided.',
    });
    hasError = true;
  }

  if (!isNonEmptyString(raw.primaryCtaLabelFr)) {
    issues.push({
      code: 'INVALID_HOME_PRESENTATION',
      path: '$.homePresentation.primaryCtaLabelFr',
      message: 'homePresentation.primaryCtaLabelFr must be a non-empty string.',
    });
    hasError = true;
  }

  if (!isNonEmptyString(raw.secondaryCtaLabelFr)) {
    issues.push({
      code: 'INVALID_HOME_PRESENTATION',
      path: '$.homePresentation.secondaryCtaLabelFr',
      message: 'homePresentation.secondaryCtaLabelFr must be a non-empty string.',
    });
    hasError = true;
  }

  const primaryCtaTarget = validateThemeTarget(
    raw.primaryCtaTarget,
    '$.homePresentation.primaryCtaTarget',
    'INVALID_HOME_PRESENTATION',
    issues
  );
  const secondaryCtaTarget = validateThemeTarget(
    raw.secondaryCtaTarget,
    '$.homePresentation.secondaryCtaTarget',
    'INVALID_HOME_PRESENTATION',
    issues
  );

  if (hasError || !primaryCtaTarget || !secondaryCtaTarget) {
    return undefined;
  }

  return {
    heroTitleFr: (raw.heroTitleFr as string).trim(),
    ...(raw.heroSubtitleFr !== undefined
      ? { heroSubtitleFr: (raw.heroSubtitleFr as string).trim() }
      : {}),
    primaryCtaLabelFr: (raw.primaryCtaLabelFr as string).trim(),
    primaryCtaTarget,
    secondaryCtaLabelFr: (raw.secondaryCtaLabelFr as string).trim(),
    secondaryCtaTarget,
  };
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

    const validActivityIds: ActivityInstanceId[] = [];
    const seenActIds = new Set<ActivityInstanceId>();
    if (!Array.isArray(entry.activityIds)) {
      issues.push({
        code: 'INVALID_DISCIPLINES',
        path: `${entryPath}.activityIds`,
        message: 'Discipline activityIds must be an array.',
      });
      entryError = true;
    } else {
      entry.activityIds.forEach((actId, actIdx) => {
        if (!isValidActivityInstanceId(actId)) {
          issues.push({
            code: 'INVALID_ACTIVITY_ID',
            path: `${entryPath}.activityIds[${actIdx}]`,
            message: `Invalid activity instance id "${String(actId ?? '')}" in discipline "${String(entry.id ?? '')}".`,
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
  const hasValidInstanceId = isValidActivityInstanceId(raw.id);

  if (!hasValidInstanceId) {
    issues.push({
      code: 'INVALID_ACTIVITY_ID',
      path: `${path}.id`,
      message: `Invalid activity instance id "${String(raw.id ?? '')}" (must match ${SAFE_ACTIVITY_INSTANCE_ID_RE.source}, max ${MAX_ACTIVITY_INSTANCE_ID_LENGTH} chars).`,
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

  const bindingResult = hasValidInstanceId
    ? normalizeActivityToolBinding({
        id: raw.id,
        toolId: raw.toolId,
        mode: raw.mode,
        params: validatedActivityParams ?? (isPlainObject(raw.params) ? raw.params : undefined),
      })
    : null;

  if (bindingResult && !bindingResult.valid) {
    if (bindingResult.code === 'MISSING_TOOL_ID') {
      issues.push({
        code: 'INVALID_ACTIVITY_ID',
        path: `${path}.id`,
        message: `Unknown activity id "${String(raw.id ?? '')}" (neither a historical ActivityId nor paired with an explicit toolId).`,
      });
    } else {
      issues.push({
        code: bindingResult.code,
        path: `${path}${bindingResult.pathSuffix}`,
        message: bindingResult.message,
      });
    }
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
    id: raw.id as ActivityInstanceId,
    ...(raw.toolId !== undefined && bindingResult?.valid ? { toolId: bindingResult.toolId } : {}),
    ...(raw.mode !== undefined && bindingResult?.valid ? { mode: bindingResult.mode } : {}),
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
  const validatedThemes = validateThemes(raw.themes, issues);
  const validatedObjectives = validateObjectives(raw.objectives, issues);
  const validatedCompetencies = validateCompetencies(raw.competencies, issues);
  const validatedHomePresentation = validateHomePresentation(raw.homePresentation, issues);
  const validatedResourceRefs = validateResourceRefs(raw.resourceRefs, issues);
  const validatedEnrichmentPolicy = validateEnrichmentPolicy(raw.enrichmentPolicy, issues);

  const validatedActivities: ActivityConfig[] = [];
  const seenActivityIds = new Set<ActivityInstanceId>();
  const activityById = new Map<ActivityInstanceId, ActivityConfig>();

  if (!Array.isArray(raw.activities)) {
    issues.push({
      code: 'INVALID_ACTIVITIES',
      path: '$.activities',
      message: 'Curriculum activities must be an array.',
    });
  } else {
    raw.activities.forEach((actRaw, idx) => {
      const actPath = `$.activities[${idx}]`;
      const rawId =
        isPlainObject(actRaw) && isValidActivityInstanceId(actRaw.id) ? actRaw.id : null;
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
      activityById.set(act.id, act);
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

  const checkActivityTargetReference = (
    target: CurriculumThemeTarget,
    targetPath: string
  ): void => {
    if (target.kind !== 'activity') return;
    if (!seenActivityIds.has(target.activityId)) {
      issues.push({
        code: 'UNKNOWN_TARGET_ACTIVITY',
        path: `${targetPath}.activityId`,
        message: `Target references undeclared activity instance "${target.activityId}".`,
      });
      return;
    }
    if (target.difficultyId !== undefined) {
      const targetAct = activityById.get(target.activityId);
      if (targetAct && !targetAct.difficulties.some((d) => d.id === target.difficultyId)) {
        issues.push({
          code: 'UNKNOWN_DEFAULT_DIFFICULTY',
          path: `${targetPath}.difficultyId`,
          message: `Target difficultyId "${target.difficultyId}" does not exist on activity "${target.activityId}".`,
        });
      }
    }
  };

  // Cross-check themes <-> declared activities & kind:'activity' targets
  if (validatedThemes !== undefined) {
    validatedThemes.forEach((theme, idx) => {
      theme.activityIds.forEach((actId, actIdx) => {
        if (!seenActivityIds.has(actId)) {
          issues.push({
            code: 'THEME_ACTIVITY_MISMATCH',
            path: `$.themes[${idx}].activityIds[${actIdx}]`,
            message: `Theme "${theme.id}" references undeclared activity "${actId}".`,
          });
        }
      });
      checkActivityTargetReference(theme.target, `$.themes[${idx}].target`);
    });
  }

  // Cross-check homePresentation kind:'activity' CTA targets
  if (validatedHomePresentation !== undefined) {
    checkActivityTargetReference(
      validatedHomePresentation.primaryCtaTarget,
      '$.homePresentation.primaryCtaTarget'
    );
    checkActivityTargetReference(
      validatedHomePresentation.secondaryCtaTarget,
      '$.homePresentation.secondaryCtaTarget'
    );
  }

  // Cross-check competencies <-> objectives & activities
  if (validatedCompetencies !== undefined) {
    const objectiveIdSet = new Set((validatedObjectives ?? []).map((o) => o.id));
    validatedCompetencies.forEach((comp, idx) => {
      if (
        comp.objectiveId !== undefined &&
        validatedObjectives !== undefined &&
        !objectiveIdSet.has(comp.objectiveId)
      ) {
        issues.push({
          code: 'INVALID_COMPETENCIES',
          path: `$.competencies[${idx}].objectiveId`,
          message: `Competency "${comp.id}" references unknown objectiveId "${comp.objectiveId}".`,
        });
      }
      comp.activityIds.forEach((actId, actIdx) => {
        if (!seenActivityIds.has(actId)) {
          issues.push({
            code: 'INVALID_COMPETENCIES',
            path: `$.competencies[${idx}].activityIds[${actIdx}]`,
            message: `Competency "${comp.id}" references undeclared activity "${actId}".`,
          });
        }
      });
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
    ...(validatedThemes !== undefined ? { themes: validatedThemes } : {}),
    ...(validatedObjectives !== undefined ? { objectives: validatedObjectives } : {}),
    ...(validatedCompetencies !== undefined ? { competencies: validatedCompetencies } : {}),
    ...(validatedHomePresentation !== undefined
      ? { homePresentation: validatedHomePresentation }
      : {}),
    ...(validatedResourceRefs !== undefined ? { resourceRefs: validatedResourceRefs } : {}),
    ...(validatedEnrichmentPolicy !== undefined
      ? { enrichmentPolicy: validatedEnrichmentPolicy }
      : {}),
    activities: validatedActivities,
  };

  return { valid: true, curriculum, issues: [] };
}

/**
 * Pure, dependency-free validators for ApplicationConfig, LanguageConfig,
 * and cross-configuration coherence/compatibility (ALIF-CURRICULUM-SCHEMA-01).
 *
 * Explicitly separates three validation levels:
 *   1. `structural`    — JSON shape, schema version, required identifiers, safe paths.
 *   2. `coherence`     — consistency across application, language, disciplines, programs, and disk refs.
 *   3. `compatibility` — actual runtime support (only implemented languages & engine capabilities).
 */

import rawApplicationConfig from '../config/application.json';
import rawArabicLanguageConfig from './languages/ar/language.json';
import { isSchoolLevelId } from './curriculumValidator';
import {
  APPLICATION_CONFIG_SCHEMA_VERSION,
  type ConfigValidationIssue,
  type ConfigValidationResult,
  KNOWN_LANGUAGE_CAPABILITY_KEYS,
  KNOWN_TEXT_DIRECTIONS,
  LANGUAGE_CONFIG_SCHEMA_VERSION,
  type LanguageCapabilities,
  type LanguageCapabilityKey,
  type LanguageCharacteristics,
  type LanguageResourceRefs,
  type SchoolLevelId,
  type TextDirection,
  type ValidatedApplicationConfig,
  type ValidatedCurriculum,
  type ValidatedLanguageConfig,
} from './types';

/**
 * Bundled default application & language JSON sources (zero network I/O).
 */
export const DEFAULT_APPLICATION_CONFIG_SOURCE: unknown = rawApplicationConfig;
export const DEFAULT_ARABIC_LANGUAGE_CONFIG_SOURCE: unknown = rawArabicLanguageConfig;

/**
 * Languages whose runtime linguistic processing is actually implemented in Alif today.
 * Other languages may be modeled in contracts/JSON, but cannot be activated silently.
 */
export const IMPLEMENTED_LANGUAGE_IDS: ReadonlySet<string> = new Set<string>(['ar']);

/**
 * Engine capabilities actually implemented in Alif today.
 * Unimplemented future capabilities (`letterCase`, `multiStrokeTracing`) are strictly `false`
 * so any configuration claiming them as `true` is rejected at validation/pre-build time.
 */
export const IMPLEMENTED_ENGINE_CAPABILITIES: LanguageCapabilities = {
  contextualForms: true,
  shortVowelDiacritics: true,
  letterCase: false,
  singleStrokeTracing: true,
  multiStrokeTracing: false,
  vocalPronunciationEvaluation: true,
  dynamicEnrichment: true,
};

const TEXT_DIRECTION_SET = new Set<string>(KNOWN_TEXT_DIRECTIONS);
const SAFE_ID_RE = /^[a-z0-9][a-z0-9._:-]{0,63}$/i;
const BCP47_LIKE_RE = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;
const ISO_SCRIPT_RE = /^[A-Z][a-z]{3}$/;
const SAFE_REL_PATH_RE = /^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isValidId(value: unknown): value is string {
  return typeof value === 'string' && value.trim() === value && SAFE_ID_RE.test(value);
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

function isTextDirection(value: unknown): value is TextDirection {
  return typeof value === 'string' && TEXT_DIRECTION_SET.has(value);
}

export interface ConfigValidationOptions {
  /** Optional workspace file existence probe (used by CLI pre-build verifier; omitted in browser). */
  readonly fileExists?: (relativePath: string) => boolean;
  /** When true, rejects languages not listed in `IMPLEMENTED_LANGUAGE_IDS` (default: true). */
  readonly requireImplementedLanguage?: boolean;
  /** Optional override for implemented languages (intended strictly for unit tests). */
  readonly implementedLanguageIds?: ReadonlySet<string>;
  /** Optional override for implemented engine capabilities (intended strictly for unit tests). */
  readonly implementedCapabilities?: LanguageCapabilities;
}

export function validateApplicationConfig(
  raw: unknown,
  options: ConfigValidationOptions = {}
): ConfigValidationResult<ValidatedApplicationConfig> {
  const issues: ConfigValidationIssue[] = [];
  const implementedLanguages = options.implementedLanguageIds ?? IMPLEMENTED_LANGUAGE_IDS;
  const requireImplemented = options.requireImplementedLanguage ?? true;

  if (!isPlainObject(raw)) {
    issues.push({
      target: 'application',
      scope: 'structural',
      code: 'INVALID_ROOT',
      path: '$',
      message: 'Application configuration must be a JSON object.',
    });
    return { valid: false, data: null, issues };
  }

  if (raw.schemaVersion !== APPLICATION_CONFIG_SCHEMA_VERSION) {
    issues.push({
      target: 'application',
      scope: 'structural',
      code: 'UNSUPPORTED_SCHEMA_VERSION',
      path: '$.schemaVersion',
      message: `Unsupported application schemaVersion "${String(raw.schemaVersion ?? 'undefined')}". Expected ${APPLICATION_CONFIG_SCHEMA_VERSION}.`,
    });
  }

  if (!isValidId(raw.appId)) {
    issues.push({
      target: 'application',
      scope: 'structural',
      code: 'MISSING_IDENTIFIER',
      path: '$.appId',
      message: 'Application appId must be a valid non-empty identifier.',
    });
  }

  if (!isNonEmptyString(raw.name)) {
    issues.push({
      target: 'application',
      scope: 'structural',
      code: 'INVALID_FIELD',
      path: '$.name',
      message: 'Application name must be a non-empty string.',
    });
  }

  const langFields = [
    'targetLanguageId',
    'uiLanguageId',
    'instructionLanguageId',
    'translationLanguageId',
  ] as const;
  for (const field of langFields) {
    if (!isValidId(raw[field]) || !BCP47_LIKE_RE.test(raw[field])) {
      issues.push({
        target: 'application',
        scope: 'structural',
        code: 'MISSING_IDENTIFIER',
        path: `$.${field}`,
        message: `Application ${field} must be a valid language identifier (e.g. "ar", "fr").`,
      });
    }
  }

  if (!isSchoolLevelId(raw.defaultSchoolLevelId)) {
    issues.push({
      target: 'application',
      scope: 'structural',
      code: 'INVALID_FIELD',
      path: '$.defaultSchoolLevelId',
      message: `Invalid defaultSchoolLevelId "${String(raw.defaultSchoolLevelId ?? '')}".`,
    });
  }

  if (!isSafeRelativeRef(raw.languageConfigRef)) {
    issues.push({
      target: 'application',
      scope: 'structural',
      code: 'INVALID_REFERENCE',
      path: '$.languageConfigRef',
      message: 'Application languageConfigRef must be a safe relative file path.',
    });
  } else if (options.fileExists && !options.fileExists(raw.languageConfigRef)) {
    issues.push({
      target: 'application',
      scope: 'coherence',
      code: 'MISSING_REFERENCE_FILE',
      path: '$.languageConfigRef',
      message: `Referenced languageConfigRef "${raw.languageConfigRef}" does not exist.`,
    });
  }

  if (raw.menuConfigRef !== undefined) {
    if (!isSafeRelativeRef(raw.menuConfigRef)) {
      issues.push({
        target: 'application',
        scope: 'structural',
        code: 'INVALID_REFERENCE',
        path: '$.menuConfigRef',
        message: 'Application menuConfigRef must be a safe relative file path when provided.',
      });
    } else if (options.fileExists && !options.fileExists(raw.menuConfigRef)) {
      issues.push({
        target: 'application',
        scope: 'coherence',
        code: 'MISSING_REFERENCE_FILE',
        path: '$.menuConfigRef',
        message: `Referenced menuConfigRef "${raw.menuConfigRef}" does not exist.`,
      });
    }
  }

  // Compatibility check (Level 3): active taught language must actually be implemented
  if (
    requireImplemented &&
    isValidId(raw.targetLanguageId) &&
    !implementedLanguages.has(raw.targetLanguageId)
  ) {
    issues.push({
      target: 'application',
      scope: 'compatibility',
      code: 'UNSUPPORTED_LANGUAGE',
      path: '$.targetLanguageId',
      message: `Active targetLanguageId "${raw.targetLanguageId}" is not supported by the current runtime (implemented: ${Array.from(implementedLanguages).join(', ')}).`,
    });
  }

  if (issues.length > 0) {
    return { valid: false, data: null, issues };
  }

  return {
    valid: true,
    data: {
      schemaVersion: APPLICATION_CONFIG_SCHEMA_VERSION,
      appId: raw.appId as string,
      name: (raw.name as string).trim(),
      targetLanguageId: raw.targetLanguageId as string,
      uiLanguageId: raw.uiLanguageId as string,
      instructionLanguageId: raw.instructionLanguageId as string,
      translationLanguageId: raw.translationLanguageId as string,
      defaultSchoolLevelId: raw.defaultSchoolLevelId as SchoolLevelId,
      languageConfigRef: raw.languageConfigRef as string,
      ...(raw.menuConfigRef !== undefined ? { menuConfigRef: raw.menuConfigRef as string } : {}),
    },
    issues: [],
  };
}

export function validateLanguageConfig(
  raw: unknown,
  options: ConfigValidationOptions = {}
): ConfigValidationResult<ValidatedLanguageConfig> {
  const issues: ConfigValidationIssue[] = [];
  const implementedLanguages = options.implementedLanguageIds ?? IMPLEMENTED_LANGUAGE_IDS;
  const implementedCaps = options.implementedCapabilities ?? IMPLEMENTED_ENGINE_CAPABILITIES;
  const requireImplemented = options.requireImplementedLanguage ?? true;

  if (!isPlainObject(raw)) {
    issues.push({
      target: 'language',
      scope: 'structural',
      code: 'INVALID_ROOT',
      path: '$',
      message: 'Language configuration must be a JSON object.',
    });
    return { valid: false, data: null, issues };
  }

  if (raw.schemaVersion !== LANGUAGE_CONFIG_SCHEMA_VERSION) {
    issues.push({
      target: 'language',
      scope: 'structural',
      code: 'UNSUPPORTED_SCHEMA_VERSION',
      path: '$.schemaVersion',
      message: `Unsupported language schemaVersion "${String(raw.schemaVersion ?? 'undefined')}". Expected ${LANGUAGE_CONFIG_SCHEMA_VERSION}.`,
    });
  }

  if (!isValidId(raw.id)) {
    issues.push({
      target: 'language',
      scope: 'structural',
      code: 'MISSING_IDENTIFIER',
      path: '$.id',
      message: 'Language id must be a valid non-empty identifier.',
    });
  }

  if (typeof raw.bcp47 !== 'string' || !BCP47_LIKE_RE.test(raw.bcp47.trim())) {
    issues.push({
      target: 'language',
      scope: 'structural',
      code: 'INVALID_FIELD',
      path: '$.bcp47',
      message: `Invalid BCP-47 language tag "${String(raw.bcp47 ?? '')}".`,
    });
  }

  if (!isNonEmptyString(raw.labelFr)) {
    issues.push({
      target: 'language',
      scope: 'structural',
      code: 'INVALID_FIELD',
      path: '$.labelFr',
      message: 'Language labelFr must be a non-empty string.',
    });
  }

  if (!isNonEmptyString(raw.nativeName)) {
    issues.push({
      target: 'language',
      scope: 'structural',
      code: 'INVALID_FIELD',
      path: '$.nativeName',
      message: 'Language nativeName must be a non-empty string.',
    });
  }

  if (typeof raw.script !== 'string' || !ISO_SCRIPT_RE.test(raw.script)) {
    issues.push({
      target: 'language',
      scope: 'structural',
      code: 'INVALID_FIELD',
      path: '$.script',
      message: `Language script "${String(raw.script ?? '')}" must be a valid ISO 15924 code (e.g. "Arab", "Latn").`,
    });
  }

  if (!isTextDirection(raw.readingDirection)) {
    issues.push({
      target: 'language',
      scope: 'structural',
      code: 'INVALID_DIRECTION',
      path: '$.readingDirection',
      message: `Invalid readingDirection "${String(raw.readingDirection ?? '')}". Expected "ltr" or "rtl".`,
    });
  }

  if (!isTextDirection(raw.writingDirection)) {
    issues.push({
      target: 'language',
      scope: 'structural',
      code: 'INVALID_DIRECTION',
      path: '$.writingDirection',
      message: `Invalid writingDirection "${String(raw.writingDirection ?? '')}". Expected "ltr" or "rtl".`,
    });
  }

  // Typography
  let fontClass = '';
  if (!isPlainObject(raw.typography) || !isNonEmptyString(raw.typography.fontClass)) {
    issues.push({
      target: 'language',
      scope: 'structural',
      code: 'INVALID_FIELD',
      path: '$.typography.fontClass',
      message: 'Language typography.fontClass must be a non-empty string.',
    });
  } else {
    fontClass = raw.typography.fontClass.trim();
  }

  // Audio config
  let audioManifestFromAudio = '';
  let ttsLocale = '';
  let speechRecognitionLocale: string | undefined;
  let defaultVoice: string | undefined;
  if (!isPlainObject(raw.audio)) {
    issues.push({
      target: 'language',
      scope: 'structural',
      code: 'INVALID_FIELD',
      path: '$.audio',
      message: 'Language audio config must be an object.',
    });
  } else {
    if (typeof raw.audio.ttsLocale !== 'string' || !BCP47_LIKE_RE.test(raw.audio.ttsLocale)) {
      issues.push({
        target: 'language',
        scope: 'structural',
        code: 'INVALID_FIELD',
        path: '$.audio.ttsLocale',
        message: `Invalid audio.ttsLocale "${String(raw.audio.ttsLocale ?? '')}".`,
      });
    } else {
      ttsLocale = raw.audio.ttsLocale;
    }

    if (raw.audio.speechRecognitionLocale !== undefined) {
      if (
        typeof raw.audio.speechRecognitionLocale !== 'string' ||
        !BCP47_LIKE_RE.test(raw.audio.speechRecognitionLocale)
      ) {
        issues.push({
          target: 'language',
          scope: 'structural',
          code: 'INVALID_FIELD',
          path: '$.audio.speechRecognitionLocale',
          message: `Invalid audio.speechRecognitionLocale "${String(raw.audio.speechRecognitionLocale ?? '')}".`,
        });
      } else {
        speechRecognitionLocale = raw.audio.speechRecognitionLocale;
      }
    }

    if (raw.audio.defaultVoice !== undefined) {
      if (!isNonEmptyString(raw.audio.defaultVoice)) {
        issues.push({
          target: 'language',
          scope: 'structural',
          code: 'INVALID_FIELD',
          path: '$.audio.defaultVoice',
          message: 'audio.defaultVoice must be a non-empty string when provided.',
        });
      } else {
        defaultVoice = raw.audio.defaultVoice.trim();
      }
    }

    if (!isSafeRelativeRef(raw.audio.manifestRef)) {
      issues.push({
        target: 'language',
        scope: 'structural',
        code: 'INVALID_REFERENCE',
        path: '$.audio.manifestRef',
        message: 'audio.manifestRef must be a safe relative file path.',
      });
    } else {
      audioManifestFromAudio = raw.audio.manifestRef;
      if (options.fileExists && !options.fileExists(raw.audio.manifestRef)) {
        issues.push({
          target: 'language',
          scope: 'coherence',
          code: 'MISSING_REFERENCE_FILE',
          path: '$.audio.manifestRef',
          message: `Referenced audio manifest "${raw.audio.manifestRef}" does not exist.`,
        });
      }
    }
  }

  // Intrinsic characteristics
  let validatedCharacteristics: LanguageCharacteristics | null = null;
  if (!isPlainObject(raw.characteristics)) {
    issues.push({
      target: 'language',
      scope: 'structural',
      code: 'INVALID_FIELD',
      path: '$.characteristics',
      message: 'Language characteristics must be an object.',
    });
  } else {
    const charKeys = [
      'hasContextualForms',
      'hasDiacritics',
      'hasLetterCase',
      'preserveDiacriticsInIdentity',
    ] as const;
    let charErr = false;
    for (const k of charKeys) {
      if (typeof raw.characteristics[k] !== 'boolean') {
        issues.push({
          target: 'language',
          scope: 'structural',
          code: 'INVALID_FIELD',
          path: `$.characteristics.${k}`,
          message: `characteristics.${k} must be a boolean.`,
        });
        charErr = true;
      }
    }
    if (!charErr) {
      validatedCharacteristics = {
        hasContextualForms: raw.characteristics.hasContextualForms as boolean,
        hasDiacritics: raw.characteristics.hasDiacritics as boolean,
        hasLetterCase: raw.characteristics.hasLetterCase as boolean,
        preserveDiacriticsInIdentity: raw.characteristics.preserveDiacriticsInIdentity as boolean,
      };
    }
  }

  // Declarative capabilities (checked for structure, coherence with characteristics, and real runtime support)
  let validatedCapabilities: LanguageCapabilities | null = null;
  if (!isPlainObject(raw.capabilities)) {
    issues.push({
      target: 'language',
      scope: 'structural',
      code: 'INVALID_FIELD',
      path: '$.capabilities',
      message: 'Language capabilities must be an object.',
    });
  } else {
    const capRecord: Partial<Record<LanguageCapabilityKey, boolean>> = {};
    let capErr = false;
    for (const key of KNOWN_LANGUAGE_CAPABILITY_KEYS) {
      const val = raw.capabilities[key];
      if (typeof val !== 'boolean') {
        issues.push({
          target: 'language',
          scope: 'structural',
          code: 'INVALID_FIELD',
          path: `$.capabilities.${key}`,
          message: `capabilities.${key} must be a boolean.`,
        });
        capErr = true;
      } else {
        capRecord[key] = val;
        if (val && !implementedCaps[key]) {
          issues.push({
            target: 'language',
            scope: 'compatibility',
            code: 'UNSUPPORTED_CAPABILITY',
            path: `$.capabilities.${key}`,
            message: `Capability "${key}" is declared true but is not implemented by the current Alif engine.`,
          });
        }
      }
    }

    // Reject unknown capability keys to prevent silent typos
    for (const unknownKey of Object.keys(raw.capabilities)) {
      if (!(KNOWN_LANGUAGE_CAPABILITY_KEYS as readonly string[]).includes(unknownKey)) {
        issues.push({
          target: 'language',
          scope: 'structural',
          code: 'INVALID_FIELD',
          path: `$.capabilities.${unknownKey}`,
          message: `Unknown language capability "${unknownKey}".`,
        });
        capErr = true;
      }
    }

    if (!capErr) {
      validatedCapabilities = capRecord as LanguageCapabilities;
    }
  }

  // Coherence between intrinsic characteristics and declared capabilities
  if (validatedCharacteristics && validatedCapabilities) {
    if (validatedCapabilities.contextualForms && !validatedCharacteristics.hasContextualForms) {
      issues.push({
        target: 'language',
        scope: 'coherence',
        code: 'CONFIG_COHERENCE_MISMATCH',
        path: '$.capabilities.contextualForms',
        message: 'capabilities.contextualForms cannot be true when characteristics.hasContextualForms is false.',
      });
    }
    if (validatedCapabilities.shortVowelDiacritics && !validatedCharacteristics.hasDiacritics) {
      issues.push({
        target: 'language',
        scope: 'coherence',
        code: 'CONFIG_COHERENCE_MISMATCH',
        path: '$.capabilities.shortVowelDiacritics',
        message: 'capabilities.shortVowelDiacritics cannot be true when characteristics.hasDiacritics is false.',
      });
    }
    if (validatedCapabilities.letterCase && !validatedCharacteristics.hasLetterCase) {
      issues.push({
        target: 'language',
        scope: 'coherence',
        code: 'CONFIG_COHERENCE_MISMATCH',
        path: '$.capabilities.letterCase',
        message: 'capabilities.letterCase cannot be true when characteristics.hasLetterCase is false.',
      });
    }
  }

  // Resource references (every provided ref must be a safe path and exist on disk when fileExists is provided)
  let validatedResources: LanguageResourceRefs | null = null;
  if (!isPlainObject(raw.resources)) {
    issues.push({
      target: 'language',
      scope: 'structural',
      code: 'INVALID_FIELD',
      path: '$.resources',
      message: 'Language resources must be an object.',
    });
  } else {
    const resObj: Record<string, string> = {};
    if (!isSafeRelativeRef(raw.resources.audioManifestRef)) {
      issues.push({
        target: 'language',
        scope: 'structural',
        code: 'INVALID_REFERENCE',
        path: '$.resources.audioManifestRef',
        message: 'resources.audioManifestRef must be a safe relative file path.',
      });
    } else {
      resObj.audioManifestRef = raw.resources.audioManifestRef;
      if (options.fileExists && !options.fileExists(raw.resources.audioManifestRef)) {
        issues.push({
          target: 'language',
          scope: 'coherence',
          code: 'MISSING_REFERENCE_FILE',
          path: '$.resources.audioManifestRef',
          message: `Referenced resource "${raw.resources.audioManifestRef}" does not exist.`,
        });
      }
      if (
        audioManifestFromAudio &&
        raw.resources.audioManifestRef !== audioManifestFromAudio
      ) {
        issues.push({
          target: 'language',
          scope: 'coherence',
          code: 'CONFIG_COHERENCE_MISMATCH',
          path: '$.resources.audioManifestRef',
          message: `resources.audioManifestRef ("${raw.resources.audioManifestRef}") does not match audio.manifestRef ("${audioManifestFromAudio}").`,
        });
      }
    }

    const optionalRefKeys = [
      'alphabetSourceRef',
      'numbersSourceRef',
      'animalDrawingSourceRef',
      'wordSlateSourceRef',
      'lexicalCatalogRef',
      'tracingModelsRef',
    ] as const;

    for (const key of optionalRefKeys) {
      const refVal = raw.resources[key];
      if (refVal === undefined) continue;
      if (!isSafeRelativeRef(refVal)) {
        issues.push({
          target: 'language',
          scope: 'structural',
          code: 'INVALID_REFERENCE',
          path: `$.resources.${key}`,
          message: `resources.${key} must be a safe relative file path when provided.`,
        });
      } else {
        resObj[key] = refVal;
        if (options.fileExists && !options.fileExists(refVal)) {
          issues.push({
            target: 'language',
            scope: 'coherence',
            code: 'MISSING_REFERENCE_FILE',
            path: `$.resources.${key}`,
            message: `Referenced resource "${refVal}" does not exist.`,
          });
        }
      }
    }

    if (resObj.audioManifestRef) {
      validatedResources = resObj as unknown as LanguageResourceRefs;
    }
  }

  // Compatibility check (Level 3): active language must have implemented runtime treatments
  if (requireImplemented && isValidId(raw.id) && !implementedLanguages.has(raw.id)) {
    issues.push({
      target: 'language',
      scope: 'compatibility',
      code: 'UNSUPPORTED_LANGUAGE',
      path: '$.id',
      message: `Language "${raw.id}" is not implemented by the current Alif runtime (implemented: ${Array.from(implementedLanguages).join(', ')}).`,
    });
  }

  if (
    issues.length > 0 ||
    !validatedCharacteristics ||
    !validatedCapabilities ||
    !validatedResources
  ) {
    return { valid: false, data: null, issues };
  }

  return {
    valid: true,
    data: {
      schemaVersion: LANGUAGE_CONFIG_SCHEMA_VERSION,
      id: raw.id as string,
      bcp47: (raw.bcp47 as string).trim(),
      labelFr: (raw.labelFr as string).trim(),
      nativeName: (raw.nativeName as string).trim(),
      script: raw.script as string,
      readingDirection: raw.readingDirection as TextDirection,
      writingDirection: raw.writingDirection as TextDirection,
      typography: { fontClass },
      audio: {
        ttsLocale,
        ...(speechRecognitionLocale !== undefined ? { speechRecognitionLocale } : {}),
        ...(defaultVoice !== undefined ? { defaultVoice } : {}),
        manifestRef: audioManifestFromAudio,
      },
      characteristics: validatedCharacteristics,
      capabilities: validatedCapabilities,
      resources: validatedResources,
    },
    issues: [],
  };
}

export interface ConfigurationStackInput {
  readonly application: unknown;
  readonly language: unknown;
  readonly curricula: readonly ValidatedCurriculum[];
  readonly options?: ConfigValidationOptions;
}

export interface ValidatedConfigurationStack {
  readonly application: ValidatedApplicationConfig;
  readonly language: ValidatedLanguageConfig;
  readonly curricula: readonly ValidatedCurriculum[];
}

/**
 * Validates the full configuration stack (ApplicationConfig + LanguageConfig + Curricula)
 * across all three scopes: structural, coherence, and real runtime compatibility.
 */
export function validateConfigurationStack(
  input: ConfigurationStackInput
): ConfigValidationResult<ValidatedConfigurationStack> {
  const options = input.options ?? {};
  const implementedLanguages = options.implementedLanguageIds ?? IMPLEMENTED_LANGUAGE_IDS;
  const issues: ConfigValidationIssue[] = [];

  const appRes = validateApplicationConfig(input.application, options);
  if (!appRes.valid) {
    issues.push(...appRes.issues);
  }

  const langRes = validateLanguageConfig(input.language, {
    ...options,
    requireImplementedLanguage: options.requireImplementedLanguage ?? true,
  });
  if (!langRes.valid) {
    issues.push(...langRes.issues);
  }

  // Check duplicate school levels and duplicate programIds across all registered curricula
  const seenLevelIds = new Set<string>();
  const seenProgramIds = new Set<string>();
  input.curricula.forEach((curr, idx) => {
    const lid = curr.metadata.id;
    if (seenLevelIds.has(lid)) {
      issues.push({
        target: 'stack',
        scope: 'coherence',
        code: 'DUPLICATE_IDENTIFIER',
        path: `$.curricula[${idx}].metadata.id`,
        message: `Duplicate school level "${lid}" across registered curricula.`,
      });
    } else {
      seenLevelIds.add(lid);
    }

    const pid = curr.metadata.programId;
    if (pid) {
      if (seenProgramIds.has(pid)) {
        issues.push({
          target: 'stack',
          scope: 'coherence',
          code: 'DUPLICATE_IDENTIFIER',
          path: `$.curricula[${idx}].metadata.programId`,
          message: `Duplicate programId "${pid}" across registered curricula.`,
        });
      } else {
        seenProgramIds.add(pid);
      }
    }

    if (options.fileExists && curr.resourceRefs) {
      for (const [refKey, refPath] of Object.entries(curr.resourceRefs)) {
        if (typeof refPath === 'string' && !options.fileExists(refPath)) {
          issues.push({
            target: 'curriculum',
            scope: 'coherence',
            code: 'MISSING_REFERENCE_FILE',
            path: `$.curricula[${idx}].resourceRefs.${refKey}`,
            message: `Curriculum "${curr.metadata.id}" references missing resource "${refPath}".`,
          });
        } else if (Array.isArray(refPath)) {
          refPath.forEach((item, itemIdx) => {
            if (typeof item === 'string' && !options.fileExists!(item)) {
              issues.push({
                target: 'curriculum',
                scope: 'coherence',
                code: 'MISSING_REFERENCE_FILE',
                path: `$.curricula[${idx}].resourceRefs.${refKey}[${itemIdx}]`,
                message: `Curriculum "${curr.metadata.id}" references missing resource pack "${item}".`,
              });
            }
          });
        }
      }
    }
  });

  if (appRes.valid && langRes.valid) {
    // Application <-> Language coherence
    if (appRes.data.targetLanguageId !== langRes.data.id) {
      issues.push({
        target: 'stack',
        scope: 'coherence',
        code: 'CONFIG_COHERENCE_MISMATCH',
        path: '$.application.targetLanguageId',
        message: `Application targetLanguageId "${appRes.data.targetLanguageId}" does not match loaded LanguageConfig id "${langRes.data.id}".`,
      });
    }

    // Default school level must exist and be active
    const defaultCurr = input.curricula.find(
      (c) => c.metadata.id === appRes.data.defaultSchoolLevelId
    );
    if (!defaultCurr || defaultCurr.metadata.status !== 'active') {
      issues.push({
        target: 'stack',
        scope: 'coherence',
        code: 'UNAVAILABLE_DEFAULT_PROGRAM',
        path: '$.application.defaultSchoolLevelId',
        message: `Default school level "${appRes.data.defaultSchoolLevelId}" must be registered, valid, and active.`,
      });
    }

    // Curriculum metadata.languageId & disciplines <-> Language compatibility & coherence
    input.curricula.forEach((curr, currIdx) => {
      if (curr.metadata.languageId !== undefined) {
        if (!implementedLanguages.has(curr.metadata.languageId)) {
          issues.push({
            target: 'curriculum',
            scope: 'compatibility',
            code: 'UNSUPPORTED_LANGUAGE',
            path: `$.curricula[${currIdx}].metadata.languageId`,
            message: `Curriculum "${curr.metadata.id}" targets unsupported language "${curr.metadata.languageId}".`,
          });
        }
        if (curr.metadata.languageId !== langRes.data.id) {
          issues.push({
            target: 'stack',
            scope: 'coherence',
            code: 'CONFIG_COHERENCE_MISMATCH',
            path: `$.curricula[${currIdx}].metadata.languageId`,
            message: `Curriculum "${curr.metadata.id}" languageId "${curr.metadata.languageId}" does not match configured language "${langRes.data.id}".`,
          });
        }
      }

      if (!curr.disciplines) return;
      curr.disciplines.forEach((disc, discIdx) => {
        if (!disc.enabled || disc.kind !== 'language' || !disc.languageId) return;
        if (!implementedLanguages.has(disc.languageId)) {
          issues.push({
            target: 'curriculum',
            scope: 'compatibility',
            code: 'UNSUPPORTED_LANGUAGE',
            path: `$.curricula[${currIdx}].disciplines[${discIdx}].languageId`,
            message: `Enabled language discipline "${disc.id}" targets unsupported language "${disc.languageId}".`,
          });
        }
        if (disc.languageId !== langRes.data.id) {
          issues.push({
            target: 'stack',
            scope: 'coherence',
            code: 'CONFIG_COHERENCE_MISMATCH',
            path: `$.curricula[${currIdx}].disciplines[${discIdx}].languageId`,
            message: `Enabled language discipline "${disc.id}" languageId "${disc.languageId}" does not match configured language "${langRes.data.id}".`,
          });
        }
      });
    });
  }

  if (issues.length > 0 || !appRes.valid || !langRes.valid) {
    return { valid: false, data: null, issues };
  }

  return {
    valid: true,
    data: {
      application: appRes.data,
      language: langRes.data,
      curricula: input.curricula,
    },
    issues: [],
  };
}

function loadBundledApplicationConfig(): ValidatedApplicationConfig {
  const result = validateApplicationConfig(DEFAULT_APPLICATION_CONFIG_SOURCE);
  if (!result.valid) {
    const details = result.issues.map((i) => `${i.code}@${i.path}: ${i.message}`).join(' | ');
    const message = `[AlifConfig] Bundled application.json failed validation: ${details}`;
    console.error(message);
    throw new Error(message);
  }
  return result.data;
}

function loadBundledLanguageConfig(): ValidatedLanguageConfig {
  const result = validateLanguageConfig(DEFAULT_ARABIC_LANGUAGE_CONFIG_SOURCE);
  if (!result.valid) {
    const details = result.issues.map((i) => `${i.code}@${i.path}: ${i.message}`).join(' | ');
    const message = `[AlifConfig] Bundled language.json failed validation: ${details}`;
    console.error(message);
    throw new Error(message);
  }
  return result.data;
}

/**
 * Validated singleton runtime configurations (computed once at module load, zero network I/O,
 * zero React dependency, shared by both React contexts and non-React utility services).
 */
export const DEFAULT_APPLICATION_CONFIG: ValidatedApplicationConfig = loadBundledApplicationConfig();
export const DEFAULT_ACTIVE_LANGUAGE: ValidatedLanguageConfig = loadBundledLanguageConfig();

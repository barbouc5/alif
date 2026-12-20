import type { ValidatedLanguageConfig } from '../types.ts';
import { arabicLanguageAdapter } from './ar/arabicLanguageAdapter.ts';

export interface GraphemeSegment {
  base: string;
  cluster: string;
  isTarget: boolean;
}

export interface MissingUnitGap {
  beforeGap: string;
  afterGap: string;
}

export type DynamicWordValidationResult =
  | { valid: true; arabicWord: string; french: string }
  | { valid: false; reason: string };

export type PronunciationStatus = 'correct' | 'incorrect' | 'uncertain';
export type PronunciationTargetType = 'letter' | 'syllable' | 'word' | 'sentence';

export interface PronunciationTargetUnit {
  readonly id: string;
  readonly letter: string;
  readonly arabicName: string;
  readonly nameFr: string;
  readonly targetType?: PronunciationTargetType;
  readonly targetText?: string;
  readonly translationFr?: string;
  readonly translit?: string;
}

export const VOCAL_CRITERIA = {
  letter: 'letter-identity',
  syllable: 'syllable-vowel',
  word: 'word-identity',
  sentence: 'sentence-reading',
} as const;

export type VocalContentType = keyof typeof VOCAL_CRITERIA;
export type VocalCriterion = typeof VOCAL_CRITERIA[VocalContentType];

export interface VocalTarget {
  readonly contentType: VocalContentType;
  readonly text: string;
  readonly letterName?: string;
  readonly criterion: VocalCriterion;
}

/**
 * Minimal common linguistic processing contract containing strictly the operations
 * actually consumed by Alif's pedagogical services and activities.
 *
 * Distinct normalization purposes are intentionally kept separate and MUST NOT be merged:
 *   - `normalizeIdentityText`     : exact NFC vocalized identity (lexical IDs, audio keys)
 *   - `stripDiacritics`           : strips diacritics/joiners while preserving base letter distinctions
 *   - `normalizeSearchKey`        : search, deduplication, and dynamic cache key normalization
 *   - `computeVariantSkeleton`    : non-destructive grouping of vocalization variants
 *   - `normalizeSpeechTranscript` : local vocal transcript normalization preserving token boundaries
 */
export interface LinguisticAdapter {
  readonly id: string;
  readonly supportedLanguageIds: readonly string[];
  /** Allows a single implementation to support multiple compatible languages later (e.g. by script/capabilities). */
  readonly supportsLanguage: (config: Pick<ValidatedLanguageConfig, 'id' | 'script'>) => boolean;
  readonly normalizeIdentityText: (input: string) => string;
  readonly stripDiacritics: (input: string) => string;
  readonly normalizeSearchKey: (input: string) => string;
  readonly computeVariantSkeleton: (input: string) => string;
  readonly normalizeSpeechTranscript: (raw: string) => string;
  readonly isUnitMatchingTarget: (baseUnit: string, targetUnit: string) => boolean;
  readonly segmentWord: (word: string, targetUnit: string) => GraphemeSegment[];
  readonly wordContainsTargetUnit: (word: string, targetUnit: string) => boolean;
  readonly extractBaseUnits: (word: string) => string[];
  readonly buildMissingUnitGap: (word: string, targetUnit: string) => MissingUnitGap | null;
  readonly validateDynamicWord: (
    word: unknown,
    translation: unknown,
    targetUnit: string,
    excludeNormalized?: Set<string>
  ) => DynamicWordValidationResult;
  readonly evaluatePronunciationTranscript: (
    rawTranscript: string,
    targetUnit: PronunciationTargetUnit
  ) => PronunciationStatus;
  readonly describeVocalTarget: (target: VocalTarget) => string;
  readonly compareVocalObservation: (heard: string, target: VocalTarget) => PronunciationStatus;
}

export type LinguisticAdapterFailureReason =
  | 'UNSUPPORTED_LANGUAGE'
  | 'INCOMPATIBLE_LANGUAGE_CONFIG';

export type LinguisticAdapterResolution =
  | {
      readonly supported: true;
      readonly languageId: string;
      readonly adapter: LinguisticAdapter;
      readonly diagnostic: null;
    }
  | {
      readonly supported: false;
      readonly languageId: string;
      readonly adapter: null;
      readonly reason: LinguisticAdapterFailureReason;
      readonly diagnostic: string;
    };

export interface ResolveLinguisticAdapterOptions {
  /** Suppresses diagnostic console output (intended strictly for unit tests asserting failure paths). */
  readonly silent?: boolean;
}

const AVAILABLE_LINGUISTIC_ADAPTERS: readonly LinguisticAdapter[] = [arabicLanguageAdapter];

/**
 * Minimal runtime resolver returning the linguistic adapter compatible with the active
 * `LanguageConfig` (or language ID).
 *
 * Strictly NEVER falls back silently to Arabic when an unsupported or incompatible
 * language is requested; emits an explicit `[AlifLanguage]` diagnostic instead.
 */
export function resolveLinguisticAdapter(
  languageOrId: Pick<ValidatedLanguageConfig, 'id' | 'script'> | string,
  options: ResolveLinguisticAdapterOptions = {}
): LinguisticAdapterResolution {
  const isConfigObj = typeof languageOrId !== 'string';
  const rawId = isConfigObj ? languageOrId.id : languageOrId;
  const languageId = typeof rawId === 'string' ? rawId.trim() : '';

  if (languageId) {
    for (const candidate of AVAILABLE_LINGUISTIC_ADAPTERS) {
      const matched = isConfigObj
        ? candidate.supportsLanguage(languageOrId)
        : candidate.supportedLanguageIds.includes(languageId);
      if (matched) {
        return {
          supported: true,
          languageId,
          adapter: candidate,
          diagnostic: null,
        };
      }
    }
  }

  const isKnownIdWithIncompatibleScript =
    isConfigObj &&
    AVAILABLE_LINGUISTIC_ADAPTERS.some((a) => a.supportedLanguageIds.includes(languageId));

  const reason: LinguisticAdapterFailureReason = isKnownIdWithIncompatibleScript
    ? 'INCOMPATIBLE_LANGUAGE_CONFIG'
    : 'UNSUPPORTED_LANGUAGE';

  const diagnostic = isKnownIdWithIncompatibleScript
    ? `[AlifLanguage] Incompatible language configuration for "${languageId}" (script="${languageOrId.script}"): no compatible linguistic adapter is registered.`
    : `[AlifLanguage] Unsupported language "${languageId || '<empty>'}": no linguistic adapter is implemented (no silent fallback to Arabic).`;

  if (!options.silent) {
    console.error(diagnostic);
  }

  return {
    supported: false,
    languageId,
    adapter: null,
    reason,
    diagnostic,
  };
}

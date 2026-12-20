import {
  ARABIC_NUMBERS_CATALOG,
  getArabicNumberItem,
  type ArabicNumberItem,
} from '../data/arabicNumbersCurriculum';
import { type FrenchAudioKey } from '../data/frenchAudioPhrases';
import {
  type ArabicAudioType,
  type AudioLang,
  type AudioManifest,
  type AudioManifestEntry,
  buildFrenchAudioKey,
  normalizeAudioText,
  resolveArabicCanonicalKey,
  resolveManifestEntryPath,
} from './audioInventory';
import { computeArabicConsonantSkeleton } from '../curriculum/languages/ar/arabicLanguageAdapter';

export type AudioContentType =
  | 'letter'
  | 'vowel'
  | 'word'
  | 'phrase'
  | 'number'
  | 'sentence'
  | 'instruction'
  | 'encouragement';

export type AudioSourceKind = 'static-manifest' | 'static-numbers';

export type VoiceProvenance = 'known' | 'unknown';

export const UNKNOWN_VOICE_ID = 'unknown' as const;

const KNOWN_CONTENT_TYPES = new Set<AudioContentType>([
  'letter',
  'vowel',
  'word',
  'phrase',
  'number',
  'sentence',
  'instruction',
  'encouragement',
]);

const KNOWN_LANGUAGES = new Set<AudioLang>(['ar', 'fr']);

// Safe relative static MP3 path under public/ (e.g. "audio/ar/numbers/ar_number_00_sifr.mp3")
const SAFE_STATIC_MP3_PATH_RE = /^audio\/[a-zA-Z0-9/_-]+\.mp3$/;

/**
 * Minimal, school-level-independent identity of an embedded static audio resource.
 * Reusable across all activities and all school levels (1P..8P) without duplication.
 */
export interface AudioResource {
  /** Stable unique identifier (e.g. "ar_letter_01_alif", "ar_word_07_mouton", "ar_number_00_sifr"). */
  readonly id: string;
  /** Canonical lookup key preserving exact Arabic vocalization (e.g. "ar:word:خُرُوف", "ar:number:0"). */
  readonly key: string;
  readonly language: AudioLang;
  readonly contentType: AudioContentType;
  /** Spoken text (exact vocalized Arabic form or French phrase). */
  readonly text: string;
  /** Verified voice identifier ("Kore", "ar-JO-SanaNeural", "fr-FR-YvetteNeural") or "unknown". */
  readonly voiceId: string;
  /** Explicit provenance flag so unverified voice files are never mislabeled. */
  readonly voiceProvenance: VoiceProvenance;
  /** Relative static path under `public/` (never moved or duplicated). */
  readonly path: string;
  readonly sourceKind: AudioSourceKind;
  readonly bytes?: number;
  /** Numeric value for `contentType === 'number'` entries (0..20). */
  readonly numericValue?: number;
}

export interface AudioCatalogStats {
  readonly total: number;
  readonly byType: Readonly<Record<AudioContentType, number>>;
  readonly byLanguage: Readonly<Record<AudioLang, number>>;
  readonly byVoice: Readonly<Record<string, number>>;
  readonly manifestEntriesCount: number;
  readonly numbersEntriesCount: number;
  readonly unknownVoiceCount: number;
  readonly manifestBytes: number;
}

export type AudioCatalogValidationCode =
  | 'INVALID_ID'
  | 'DUPLICATE_ID'
  | 'INVALID_KEY'
  | 'DUPLICATE_KEY'
  | 'INVALID_LANGUAGE'
  | 'INVALID_CONTENT_TYPE'
  | 'INVALID_TEXT'
  | 'INVALID_PATH'
  | 'DUPLICATE_PATH'
  | 'MISSING_NUMBER_AUDIO'
  | 'MISSING_PHYSICAL_FILE';

export interface AudioCatalogValidationIssue {
  readonly code: AudioCatalogValidationCode;
  readonly resourceId: string;
  readonly message: string;
}

export interface AudioCatalogValidationResult {
  readonly valid: boolean;
  readonly issues: readonly AudioCatalogValidationIssue[];
  readonly checkedCount: number;
}

export interface AudioCatalogValidationOptions {
  /**
   * Optional set of existing relative paths under `public/` (e.g. "audio/ar/numbers/ar_number_00_sifr.mp3").
   * When provided (CLI verification / tests), every catalog path is verified against disk.
   */
  readonly existingPaths?: ReadonlySet<string>;
  /** Require all 21 numbers (0..20) from ARABIC_NUMBERS_CATALOG to be present (default: true). */
  readonly requireNumbersCatalog?: boolean;
}

export interface AudioCatalogSearchOptions {
  readonly contentType?: AudioContentType;
  readonly language?: AudioLang;
  /**
   * When true, also returns recordings sharing the same unvocalized Arabic consonant skeleton
   * (e.g. searching "خروف" returns both "خُرُوف" [Kore] and "خَرُوف" [Sana]).
   * Default: false (exact normalized/vocalized text match).
   */
  readonly includeUnvocalizedVariants?: boolean;
}

export interface AudioCatalog {
  readonly size: number;
  readonly manifestLoaded: boolean;
  readonly stats: AudioCatalogStats;
  getAll(): readonly AudioResource[];
  has(idOrKey: string): boolean;
  getById(id: string): AudioResource | null;
  getByKey(key: string): AudioResource | null;
  /** Resolves by stable `id` OR canonical `key`. */
  resolve(idOrKey: string): AudioResource | null;
  /** Resolves an Arabic recording while preserving exact vocalization. */
  resolveArabic(
    text: string,
    contentType?: ArabicAudioType | 'number'
  ): AudioResource | null;
  /** Resolves one of the 21 embedded number recordings (0..20). */
  resolveNumber(value: number): AudioResource | null;
  /** Resolves a French pedagogical instruction or encouragement by its key ID. */
  resolveFrench(frenchKeyId: FrenchAudioKey | string): AudioResource | null;
  /** Finds all recordings matching a text (exact vocalized by default, or including variants). */
  findByText(text: string, options?: AudioCatalogSearchOptions): readonly AudioResource[];
  /**
   * Lists all distinct recordings sharing the same Arabic consonant skeleton as an ID or Arabic text,
   * preserving distinct vocalizations and voices without merging them.
   */
  findVariants(idOrArabicText: string): readonly AudioResource[];
  listByType(contentType: AudioContentType): readonly AudioResource[];
  listByVoice(voiceId: string): readonly AudioResource[];
  validate(options?: AudioCatalogValidationOptions): AudioCatalogValidationResult;
}

export interface CreateAudioCatalogOptions {
  /** Optional additional static audio manifests declared by an active curriculum (e.g. p1-manifest.json). */
  readonly extraManifests?: readonly AudioManifest[];
}

/**
 * Pure non-mutating merger combining the base audio manifest with optional
 * curriculum-declared extra audio manifests. Preserves base entries on conflict.
 */
export function mergeAudioManifests(
  base: AudioManifest | null,
  extras: readonly AudioManifest[]
): AudioManifest | null {
  const validExtras = extras.filter(
    (m): m is AudioManifest => Boolean(m && typeof m.entries === 'object')
  );
  if (!base && validExtras.length === 0) return null;
  if (validExtras.length === 0) return base;

  const mergedEntries: Record<string, AudioManifestEntry> = {};
  if (base && base.entries) {
    for (const [k, v] of Object.entries(base.entries)) {
      mergedEntries[k] = v;
    }
  }
  for (const extra of validExtras) {
    for (const [k, v] of Object.entries(extra.entries)) {
      if (!mergedEntries[k]) {
        mergedEntries[k] = v;
      }
    }
  }

  let totalBytes = 0;
  let arabicCount = 0;
  let frenchCount = 0;
  for (const entry of Object.values(mergedEntries)) {
    if (typeof entry.bytes === 'number' && Number.isFinite(entry.bytes)) {
      totalBytes += entry.bytes;
    }
    if (entry.lang === 'ar') arabicCount += 1;
    else if (entry.lang === 'fr') frenchCount += 1;
  }

  const anchor = base ?? validExtras[0];
  return {
    version: anchor.version,
    generatedAt: anchor.generatedAt,
    voices: anchor.voices,
    stats: {
      total: Object.keys(mergedEntries).length,
      arLetters: 0,
      arVowels: 0,
      arWords: Object.keys(mergedEntries).length,
      frInstructions: 0,
      frEncouragements: 0,
      totalBytes,
    },
    entries: mergedEntries,
  };
}

export function buildArabicNumberAudioKey(value: number): string {
  return `ar:number:${Math.trunc(value)}`;
}

export function buildArabicNumberAudioId(
  item: Pick<ArabicNumberItem, 'value' | 'slug'>
): string {
  const padded = String(item.value).padStart(2, '0');
  return `ar_number_${padded}_${item.slug}`;
}

export function isValidStaticAudioPath(relativePath: string): boolean {
  if (typeof relativePath !== 'string') return false;
  const trimmed = relativePath.trim();
  if (!trimmed || trimmed !== relativePath) return false;
  if (trimmed.includes('..') || trimmed.includes('//') || trimmed.includes('\\')) return false;
  return SAFE_STATIC_MP3_PATH_RE.test(trimmed);
}

function buildNumberAudioResources(
  numbers: readonly ArabicNumberItem[] = ARABIC_NUMBERS_CATALOG
): AudioResource[] {
  return numbers.map((item) => ({
    id: buildArabicNumberAudioId(item),
    key: buildArabicNumberAudioKey(item.value),
    language: 'ar',
    contentType: 'number',
    text: normalizeAudioText(item.arabicName),
    ...resolveVoiceProvenance(item.audioVoice),
    path: item.audioFile,
    sourceKind: 'static-numbers',
    numericValue: item.value,
  }));
}

function resolveVoiceProvenance(voice: string | undefined): Pick<AudioResource, 'voiceId' | 'voiceProvenance'> {
  const rawVoice = typeof voice === 'string' ? voice.trim() : '';
  const hasKnownVoice = rawVoice.length > 0 && rawVoice.toLowerCase() !== UNKNOWN_VOICE_ID;
  return {
    voiceId: hasKnownVoice ? rawVoice : UNKNOWN_VOICE_ID,
    voiceProvenance: hasKnownVoice ? 'known' : 'unknown',
  };
}

function mapManifestEntryToResource(entry: AudioManifestEntry): AudioResource {
  return {
    id: entry.id,
    key: entry.key,
    language: entry.lang,
    contentType: entry.type,
    text: normalizeAudioText(entry.text),
    ...resolveVoiceProvenance(entry.voice),
    path: resolveManifestEntryPath(entry) ?? '',
    sourceKind: 'static-manifest',
    bytes: typeof entry.bytes === 'number' && Number.isFinite(entry.bytes) ? entry.bytes : undefined,
    numericValue: entry.type === 'number' ? entry.numericValue : undefined,
  };
}

/**
 * Validates any list of `AudioResource` entries (used both by `catalog.validate()`
 * and directly in automated tests to check malformed/invalid fixtures).
 * Explicitly accepts `voiceId: 'unknown'` (`voiceProvenance: 'unknown'`) as valid.
 */
export function validateAudioResources(
  resources: readonly AudioResource[],
  options: AudioCatalogValidationOptions = {}
): AudioCatalogValidationResult {
  const { existingPaths, requireNumbersCatalog = true } = options;
  const issues: AudioCatalogValidationIssue[] = [];
  const seenIds = new Set<string>();
  const seenKeys = new Set<string>();
  const seenPaths = new Map<string, string>();
  const numberByValue = new Map<number, AudioResource>();

  for (const res of resources) {
    const labelId = typeof res.id === 'string' && res.id.trim() ? res.id : '<missing-id>';

    if (typeof res.id !== 'string' || res.id.trim().length === 0) {
      issues.push({
        code: 'INVALID_ID',
        resourceId: labelId,
        message: 'Identifiant audio manquant ou vide.',
      });
    } else if (seenIds.has(res.id)) {
      issues.push({
        code: 'DUPLICATE_ID',
        resourceId: res.id,
        message: `Identifiant audio dupliqué : "${res.id}".`,
      });
    } else {
      seenIds.add(res.id);
    }

    if (typeof res.key !== 'string' || res.key.trim().length === 0) {
      issues.push({
        code: 'INVALID_KEY',
        resourceId: labelId,
        message: 'Clé canonique audio manquante ou vide.',
      });
    } else if (seenKeys.has(res.key)) {
      issues.push({
        code: 'DUPLICATE_KEY',
        resourceId: labelId,
        message: `Clé canonique audio dupliquée : "${res.key}".`,
      });
    } else {
      seenKeys.add(res.key);
    }

    if (!KNOWN_LANGUAGES.has(res.language)) {
      issues.push({
        code: 'INVALID_LANGUAGE',
        resourceId: labelId,
        message: `Langue audio invalide : "${String(res.language)}".`,
      });
    }

    if (!KNOWN_CONTENT_TYPES.has(res.contentType)) {
      issues.push({
        code: 'INVALID_CONTENT_TYPE',
        resourceId: labelId,
        message: `Type de contenu audio invalide : "${String(res.contentType)}".`,
      });
    }

    if (typeof res.text !== 'string' || res.text.trim().length === 0) {
      issues.push({
        code: 'INVALID_TEXT',
        resourceId: labelId,
        message: 'Texte prononcé manquant ou vide.',
      });
    }

    if (!isValidStaticAudioPath(res.path)) {
      issues.push({
        code: 'INVALID_PATH',
        resourceId: labelId,
        message: `Chemin audio statique invalide : "${String(res.path)}".`,
      });
    } else {
      const existingOwner = seenPaths.get(res.path);
      if (existingOwner) {
        issues.push({
          code: 'DUPLICATE_PATH',
          resourceId: labelId,
          message: `Chemin MP3 partagé par deux identifiants distincts ("${existingOwner}" et "${labelId}") : "${res.path}".`,
        });
      } else {
        seenPaths.set(res.path, labelId);
      }

      if (existingPaths && !existingPaths.has(res.path)) {
        issues.push({
          code: 'MISSING_PHYSICAL_FILE',
          resourceId: labelId,
          message: `Fichier MP3 déclaré absent sur disque : "${res.path}".`,
        });
      }
    }

    if (res.contentType === 'number' && typeof res.numericValue === 'number') {
      numberByValue.set(res.numericValue, res);
    }
    if (res.contentType === 'number' && res.sourceKind === 'static-manifest') {
      const value = res.numericValue;
      if (value === undefined || !Number.isInteger(value) || value <= 20 || value > 100 ||
        res.key !== buildArabicNumberAudioKey(value) ||
        res.text !== normalizeAudioText(getArabicNumberItem(value).arabicName)) {
        issues.push({ code: 'INVALID_KEY', resourceId: labelId, message: 'Invalid manifest number audio binding.' });
      }
    }
  }

  if (requireNumbersCatalog) {
    for (const num of ARABIC_NUMBERS_CATALOG) {
      const expectedId = buildArabicNumberAudioId(num);
      const found = numberByValue.get(num.value);
      if (!found) {
        issues.push({
          code: 'MISSING_NUMBER_AUDIO',
          resourceId: expectedId,
          message: `Audio du nombre ${num.value} (${num.arabicName}) absent du catalogue.`,
        });
      } else if (found.path !== num.audioFile) {
        issues.push({
          code: 'INVALID_PATH',
          resourceId: found.id,
          message: `Chemin incohérent pour le nombre ${num.value} : "${found.path}" (attendu "${num.audioFile}").`,
        });
      }
    }
  }

  return {
    valid: issues.length === 0,
    issues,
    checkedCount: resources.length,
  };
}

/**
 * Builds a unified, read-only static audio catalog directly from the two existing static sources:
 *   1. `public/audio/manifest.json` (letters, vowels, words, French instructions & encouragements)
 *   2. `ARABIC_NUMBERS_CATALOG` (21 embedded number MP3s 0..20, with declared voice provenance)
 *
 * Zero duplicate lists, zero network I/O, zero IndexedDB touch, zero generation triggers.
 */
export function createAudioCatalog(
  manifest: AudioManifest | null = null,
  options: CreateAudioCatalogOptions = {}
): AudioCatalog {
  const effectiveManifest =
    options.extraManifests && options.extraManifests.length > 0
      ? mergeAudioManifests(manifest, options.extraManifests)
      : manifest;

  const resources: AudioResource[] = [];
  const byId = new Map<string, AudioResource>();
  const byKey = new Map<string, AudioResource>();
  const byNumber = new Map<number, AudioResource>();
  const bySkeleton = new Map<string, AudioResource[]>();

  const register = (res: AudioResource) => {
    resources.push(res);
    if (!byId.has(res.id)) {
      byId.set(res.id, res);
    }
    if (!byKey.has(res.key)) {
      byKey.set(res.key, res);
    }
    if (res.contentType === 'number' && typeof res.numericValue === 'number') {
      byNumber.set(res.numericValue, res);
    }
    if (res.language === 'ar') {
      const skeleton = computeArabicConsonantSkeleton(res.text);
      if (skeleton) {
        const list = bySkeleton.get(skeleton);
        if (list) {
          list.push(res);
        } else {
          bySkeleton.set(skeleton, [res]);
        }
      }
    }
  };

  let manifestEntriesCount = 0;
  let manifestBytes = 0;

  if (effectiveManifest && effectiveManifest.entries && typeof effectiveManifest.entries === 'object') {
    for (const entry of Object.values(effectiveManifest.entries)) {
      if (!entry || typeof entry !== 'object') continue;
      const mapped = mapManifestEntryToResource(entry);
      register(mapped);
      manifestEntriesCount += 1;
      if (mapped.bytes) {
        manifestBytes += mapped.bytes;
      }
    }
  }

  const numberResources = buildNumberAudioResources();
  for (const numRes of numberResources) {
    register(numRes);
  }

  const byTypeCounts: Record<AudioContentType, number> = {
    letter: 0,
    vowel: 0,
    word: 0,
    phrase: 0,
    number: 0,
    sentence: 0,
    instruction: 0,
    encouragement: 0,
  };
  const byLanguageCounts: Record<AudioLang, number> = {
    ar: 0,
    fr: 0,
  };
  const byVoiceCounts: Record<string, number> = {};
  let unknownVoiceCount = 0;

  for (const res of resources) {
    if (KNOWN_CONTENT_TYPES.has(res.contentType)) {
      byTypeCounts[res.contentType] += 1;
    }
    if (KNOWN_LANGUAGES.has(res.language)) {
      byLanguageCounts[res.language] += 1;
    }
    byVoiceCounts[res.voiceId] = (byVoiceCounts[res.voiceId] ?? 0) + 1;
    if (res.voiceProvenance === 'unknown') {
      unknownVoiceCount += 1;
    }
  }

  const stats: AudioCatalogStats = {
    total: resources.length,
    byType: byTypeCounts,
    byLanguage: byLanguageCounts,
    byVoice: byVoiceCounts,
    manifestEntriesCount,
    numbersEntriesCount: numberResources.length,
    unknownVoiceCount,
    manifestBytes,
  };

  const getById = (id: string): AudioResource | null => {
    if (typeof id !== 'string') return null;
    return byId.get(id.trim()) ?? null;
  };

  const getByKey = (key: string): AudioResource | null => {
    if (typeof key !== 'string') return null;
    return byKey.get(key.trim()) ?? null;
  };

  const resolve = (idOrKey: string): AudioResource | null => {
    if (typeof idOrKey !== 'string') return null;
    const trimmed = idOrKey.trim();
    if (!trimmed) return null;
    return byId.get(trimmed) ?? byKey.get(trimmed) ?? null;
  };

  const resolveNumber = (value: number): AudioResource | null => {
    if (!Number.isInteger(value)) return null;
    return byNumber.get(value) ?? null;
  };

  const resolveArabic = (
    text: string,
    contentType: ArabicAudioType | 'number' = 'word'
  ): AudioResource | null => {
    const normalized = normalizeAudioText(text);
    if (!normalized) return null;

    if (contentType === 'number') {
      const asInt = /^\d+$/.test(normalized) ? Number(normalized) : NaN;
      if (Number.isInteger(asInt)) {
        const byVal = byNumber.get(asInt);
        if (byVal) return byVal;
      }
      return (
        resources.find(
          (res) => res.contentType === 'number' && res.text === normalized
        ) ?? null
      );
    }

    const canonicalKey = resolveArabicCanonicalKey(normalized, contentType);
    return byKey.get(canonicalKey) ?? null;
  };

  const resolveFrench = (frenchKeyId: FrenchAudioKey | string): AudioResource | null => {
    if (typeof frenchKeyId !== 'string' || !frenchKeyId.trim()) return null;
    const key = frenchKeyId.startsWith('fr:')
      ? frenchKeyId.trim()
      : buildFrenchAudioKey(frenchKeyId);
    return byKey.get(key) ?? byId.get(frenchKeyId.trim()) ?? null;
  };

  const findByText = (
    text: string,
    options: AudioCatalogSearchOptions = {}
  ): readonly AudioResource[] => {
    const normalized = normalizeAudioText(text);
    if (!normalized) return [];

    const { contentType, language, includeUnvocalizedVariants = false } = options;

    if (includeUnvocalizedVariants && language !== 'fr') {
      const skeleton = computeArabicConsonantSkeleton(normalized);
      if (!skeleton) return [];
      const group = bySkeleton.get(skeleton) ?? [];
      return group.filter(
        (res) =>
          (!contentType || res.contentType === contentType) &&
          (!language || res.language === language)
      );
    }

    return resources.filter(
      (res) =>
        res.text === normalized &&
        (!contentType || res.contentType === contentType) &&
        (!language || res.language === language)
    );
  };

  const findVariants = (idOrArabicText: string): readonly AudioResource[] => {
    if (typeof idOrArabicText !== 'string' || !idOrArabicText.trim()) return [];
    const direct = resolve(idOrArabicText);
    const seedText = direct ? direct.text : idOrArabicText;
    const skeleton = computeArabicConsonantSkeleton(seedText);
    if (!skeleton) {
      return direct ? [direct] : [];
    }
    const group = bySkeleton.get(skeleton);
    if (!group || group.length === 0) {
      return direct ? [direct] : [];
    }
    return group;
  };

  return {
    size: resources.length,
    manifestLoaded: effectiveManifest !== null && manifestEntriesCount > 0,
    stats,
    getAll: () => resources,
    has: (idOrKey: string) => resolve(idOrKey) !== null,
    getById,
    getByKey,
    resolve,
    resolveArabic,
    resolveNumber,
    resolveFrench,
    findByText,
    findVariants,
    listByType: (contentType: AudioContentType) =>
      resources.filter((res) => res.contentType === contentType),
    listByVoice: (voiceId: string) =>
      resources.filter((res) => res.voiceId === voiceId),
    validate: (options?: AudioCatalogValidationOptions) =>
      validateAudioResources(resources, options),
  };
}

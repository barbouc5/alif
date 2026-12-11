import {
  ARABIC_LETTERS,
  TREASURE_STICKERS,
  WORD_CHALLENGES,
  type ArabicLetter,
  type IllustrationId,
} from '../data/arabicCurriculum';
import {
  ANIMAL_DRAWING_BANK,
  type AnimalShapeKey,
} from '../data/animalDrawingBank';
import { SLATE_WORDS_BANK } from '../data/wordSlateBank';
import {
  ALLOWED_ANIMAL_SHAPES,
  ALLOWED_PICTOGRAM_IDS,
  ALLOWED_STORY_IDS,
  type AlifVisualKind,
  getAllVerifiedLocalWords,
  normalizeArabicKey,
  splitArabicWordForHighlight,
  stripArabicDiacritics,
} from './alifWordBank';
import {
  buildArabicAudioKey,
  normalizeAudioText,
} from './audioInventory';
import {
  type AudioCatalog,
  type AudioResource,
  createAudioCatalog,
} from './audioCatalog';
import { getLocalDottedOutlineForVisual } from './drawingOutlineShapes';

// ============================================================================
// A. Common Lexical Identity (school-level & activity independent)
// ============================================================================

export type LexicalSourceBank =
  | 'alphabet-example'
  | 'animal-drawing'
  | 'word-slate'
  | 'word-challenge'
  | 'treasure-sticker'
  | 'custom';

export type LexicalActivityId =
  | 'alphabet'
  | 'draw-animals'
  | 'draw-missing-letter'
  | 'word-builder'
  | 'treasure-chest';

export type LexicalVisualOrigin = LexicalSourceBank | 'local-visual-override';

export type LetterPositionInWord = 'initial' | 'medial' | 'final';

/**
 * Common lexical identity for one exact vocalized Arabic word.
 * Distinct vocalized forms (e.g. "خُرُوف" vs "خَرُوف") ALWAYS remain separate entries.
 */
export interface LexicalEntry {
  /** Stable deterministic ID independent of school level, activity, or array order. */
  readonly id: string;
  /** Exact NFC-normalized vocalized Arabic form (primary linguistic identity). */
  readonly arabicText: string;
  /** Diacritic-stripped Arabic text (e.g. "خروف"). */
  readonly strippedText: string;
  /** Normalized consonant search key (alif/hamza & alif maqsura unified). */
  readonly normalizedText: string;
  /** Primary French translation when present in sources (undefined if absent, never invented). */
  readonly translationFr?: string;
  /** All distinct French translations observed across sources without loss. */
  readonly translationsFr: readonly string[];
  /** Transliteration when present in sources (undefined if absent). */
  readonly translit?: string;
  /** Every historical source ID referencing this exact vocalized entry. */
  readonly historicalIds: readonly string[];
  /** Stable AudioCatalog resource IDs referencing this exact vocalized word. */
  readonly audioResourceIds: readonly string[];
  /** Canonical AudioCatalog lookup keys (e.g. "ar:word:أَسَد"). */
  readonly audioKeys: readonly string[];
}

// ============================================================================
// B. Associated Resources (Audio via AudioCatalog + Distinct Static Visuals)
// ============================================================================

export interface LexicalVisualRef {
  /** Stable visual token ("story:lion" | "animal:sheep" | "pictogram:honey"). */
  readonly token: string;
  readonly visual: AlifVisualKind;
  readonly origin: LexicalVisualOrigin;
  readonly sourceItemId: string;
  /** Populated when visual is an animal drawing shape (preserves all 44 drawing shapes). */
  readonly drawingShapeKey?: AnimalShapeKey;
  /** True when a local dotted tracing outline exists for this visual. */
  readonly hasDottedOutline: boolean;
}

export interface LexicalResourceBundle {
  readonly lexicalId: string;
  readonly arabicText: string;
  /** Exact vocalized audio resources resolved through AudioCatalog (zero duplicated metadata). */
  readonly audioResources: readonly AudioResource[];
  readonly hasAudio: boolean;
  readonly missingAudio: boolean;
  /** All distinct static visual references associated with this word (never merged destructively). */
  readonly visuals: readonly LexicalVisualRef[];
  readonly hasVisual: boolean;
  readonly missingVisual: boolean;
  /** Distinct animal drawing shape keys available for this word. */
  readonly drawingShapeKeys: readonly AnimalShapeKey[];
  /** All audio variants sharing the same unvocalized skeleton (e.g. Kore خُرُوف & Sana خَرُوف). */
  readonly audioVariants: readonly AudioResource[];
}

// ============================================================================
// C. Pedagogical Associations (Occurrences, Letters, Activities, Historical Sets)
// ============================================================================

export interface LexicalOccurrence {
  /** Historical item identifier (unique across all 243 static occurrences). */
  readonly id: string;
  readonly lexicalId: string;
  readonly arabicText: string;
  readonly sourceBank: LexicalSourceBank;
  readonly activityId?: LexicalActivityId;
  readonly letterId?: string;
  readonly chapter?: number;
  readonly order?: number;
  readonly startsWithLetter?: boolean;
  readonly beforeGap?: string;
  readonly afterGap?: string;
  readonly challengeLetters?: readonly string[];
  readonly category?: string;
  readonly difficulty?: 1 | 2 | 3;
  readonly costStars?: number;
  readonly descriptionFr?: string;
  readonly translationFr?: string;
  readonly translit?: string;
  readonly visualRef?: LexicalVisualRef;
}

export interface LetterWordAssociation {
  readonly letterId: string;
  readonly letterChar: string;
  readonly lexicalId: string;
  readonly arabicText: string;
  /** 0-based grapheme indices where the letter appears in the word. */
  readonly occurrenceIndices: readonly number[];
  readonly occurrenceCount: number;
  readonly positions: readonly LetterPositionInWord[];
  readonly startsWithLetter: boolean;
  /** Historical banks explicitly linking this letterId to this word. */
  readonly sourceBanks: readonly LexicalSourceBank[];
  readonly historicalOccurrenceIds: readonly string[];
}

export interface LetterAssociationFilter {
  readonly position?: LetterPositionInWord;
  readonly startsWithLetter?: boolean;
  readonly multipleOccurrencesOnly?: boolean;
  readonly sourceBank?: LexicalSourceBank;
  readonly activityId?: LexicalActivityId;
}

export interface HistoricalPedagogicalSets {
  readonly alphabetExamples: readonly LexicalOccurrence[];
  readonly animalDrawingModels: readonly LexicalOccurrence[];
  readonly slateWords: readonly LexicalOccurrence[];
  readonly wordChallenges: readonly LexicalOccurrence[];
  readonly treasureStickers: readonly LexicalOccurrence[];
}

// ============================================================================
// Validation & Historical Anomaly Reporting
// ============================================================================

export type LexicalValidationErrorCode =
  | 'INVALID_LEXICAL_ID'
  | 'DUPLICATE_LEXICAL_ID'
  | 'EMPTY_ARABIC_TEXT'
  | 'DUPLICATE_VOCALIZED_ENTRY'
  | 'DESTRUCTIVE_VOCALIZATION_MERGE'
  | 'DUPLICATE_HISTORICAL_ID'
  | 'BROKEN_OCCURRENCE_LINK'
  | 'INVALID_VISUAL_REF'
  | 'MISSING_AUDIO_RESOURCE'
  | 'HISTORICAL_RECONSTRUCTION_MISMATCH';

export interface LexicalValidationIssue {
  readonly code: LexicalValidationErrorCode;
  readonly subjectId: string;
  readonly message: string;
}

export type LexicalHistoricalAnomalyCode =
  | 'VOCALIZATION_VARIANT_PAIR'
  | 'TRANSLATION_VARIATION_ACROSS_BANKS'
  | 'VISUAL_VARIATION_ACROSS_BANKS'
  | 'LEGACY_WORDBANK_VARIANT_COLLAPSE'
  | 'ENTRY_WITHOUT_TRANSLATION'
  | 'ENTRY_WITHOUT_VISUAL'
  | 'ENTRY_WITHOUT_AUDIO';

export interface LexicalHistoricalAnomaly {
  readonly code: LexicalHistoricalAnomalyCode;
  readonly subjectId: string;
  readonly message: string;
}

export interface LexicalValidationOptions {
  /** Require every entry to resolve an AudioCatalog resource when manifest is loaded (default: true for default banks). */
  readonly requireAudioWhenManifestLoaded?: boolean;
  /** Verify exact counts of the 5 historical sets 28/75/120/12/8 (default: true when default banks are included). */
  readonly requireHistoricalReconstruction?: boolean;
}

export interface LexicalValidationResult {
  readonly valid: boolean;
  readonly blockingIssues: readonly LexicalValidationIssue[];
  readonly historicalAnomalies: readonly LexicalHistoricalAnomaly[];
  readonly checkedEntries: number;
  readonly checkedOccurrences: number;
}

export interface LexicalCatalogStats {
  readonly distinctVocalizedEntries: number;
  readonly distinctUnvocalizedForms: number;
  readonly distinctNormalizedForms: number;
  readonly totalOccurrences: number;
  readonly bySourceBank: Readonly<Record<LexicalSourceBank, number>>;
  readonly totalLetterAssociations: number;
  readonly entriesWithAudio: number;
  readonly entriesMissingAudio: number;
  readonly entriesWithVisual: number;
  readonly entriesMissingVisual: number;
  readonly entriesWithMultipleVisuals: number;
  readonly entriesWithMultipleTranslations: number;
  readonly vocalizationVariantGroups: number;
}

export interface CustomLexicalInput {
  readonly id?: string;
  readonly arabicText: string;
  readonly translationFr?: string;
  readonly translit?: string;
  readonly visual?: AlifVisualKind;
  readonly letterId?: string;
  readonly activityId?: LexicalActivityId;
  readonly beforeGap?: string;
  readonly afterGap?: string;
}

export interface CreateLexicalCatalogOptions {
  /** Include the 5 built-in historical static banks (default: true). */
  readonly includeDefaultBanks?: boolean;
  /** Include static pictogram visual overrides from alifWordBank (default: true). */
  readonly includePictogramOverrides?: boolean;
  /** Optional custom entries (for future school levels or automated tests). */
  readonly extraEntries?: readonly CustomLexicalInput[];
}

export interface LexicalCatalog {
  readonly size: number;
  readonly occurrenceCount: number;
  readonly stats: LexicalCatalogStats;
  getAll(): readonly LexicalEntry[];
  getById(id: string): LexicalEntry | null;
  getByHistoricalId(historicalId: string): LexicalEntry | null;
  /** Exact vocalized lookup (e.g. "خُرُوف" != "خَرُوف"). */
  getByVocalizedText(arabicText: string): LexicalEntry | null;
  /** Normalized lookup returning all matching vocalized entries without merging them. */
  findByNormalizedText(text: string): readonly LexicalEntry[];
  /** Lists all vocalized variants sharing the same normalized skeleton as an ID or Arabic text. */
  findVariants(idOrArabicText: string): readonly LexicalEntry[];
  /** Resolves AudioCatalog resources and all distinct static visual references for an entry. */
  getResourcesForEntry(idOrArabicText: string): LexicalResourceBundle | null;
  getVisualsForEntry(idOrArabicText: string): readonly LexicalVisualRef[];
  getAllOccurrences(): readonly LexicalOccurrence[];
  getOccurrenceByHistoricalId(historicalId: string): LexicalOccurrence | null;
  getOccurrencesForEntry(idOrArabicText: string): readonly LexicalOccurrence[];
  getAssociationsForLetter(
    letterId: string,
    filter?: LetterAssociationFilter
  ): readonly LetterWordAssociation[];
  getAllLetterAssociations(): readonly LetterWordAssociation[];
  getOccurrencesForActivity(activityId: LexicalActivityId): readonly LexicalOccurrence[];
  getEntriesForActivity(activityId: LexicalActivityId): readonly LexicalEntry[];
  reconstructHistoricalSets(): HistoricalPedagogicalSets;
  validate(options?: LexicalValidationOptions): LexicalValidationResult;
}

// ============================================================================
// Pure Deterministic Helpers
// ============================================================================

const SAFE_LEXICAL_ID_RE = /^lex_[a-z0-9]+_[0-9a-f]{8}$/;

const ALLOWED_STORY_SET = new Set<string>(ALLOWED_STORY_IDS);
const ALLOWED_ANIMAL_SET = new Set<string>(ALLOWED_ANIMAL_SHAPES);
const ALLOWED_PICTOGRAM_SET = new Set<string>(ALLOWED_PICTOGRAM_IDS);

const ARABIC_BASE_TO_ASCII: Readonly<Record<string, string>> = {
  أ: 'a',
  إ: 'a',
  آ: 'a',
  ا: 'a',
  ٱ: 'a',
  ء: 'a',
  ؤ: 'a',
  ئ: 'a',
  ب: 'b',
  ت: 't',
  ة: 't',
  ث: 'th',
  ج: 'j',
  ح: 'h',
  خ: 'kh',
  د: 'd',
  ذ: 'dh',
  ر: 'r',
  ز: 'z',
  س: 's',
  ش: 'sh',
  ص: 's',
  ض: 'd',
  ط: 't',
  ظ: 'z',
  ع: 'a',
  غ: 'gh',
  ف: 'f',
  ق: 'q',
  ك: 'k',
  ل: 'l',
  م: 'm',
  ن: 'n',
  ه: 'h',
  و: 'w',
  ي: 'y',
  ى: 'y',
};

function fnv1a32Hex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * Builds a stable, deterministic, level-independent lexical ID purely from the
 * exact NFC vocalized Arabic form. Distinct vocalizations ALWAYS yield distinct IDs.
 */
export function buildLexicalId(vocalizedArabicText: string): string {
  const canonical = normalizeAudioText(vocalizedArabicText);
  const stripped = stripArabicDiacritics(canonical);
  let slug = '';
  for (const ch of Array.from(stripped)) {
    const mapped = ARABIC_BASE_TO_ASCII[ch];
    if (mapped) {
      slug += mapped;
    } else if (/[a-zA-Z0-9]/.test(ch)) {
      slug += ch.toLowerCase();
    }
    if (slug.length >= 12) break;
  }
  const cleanSlug = slug.slice(0, 12) || 'w';
  return `lex_${cleanSlug}_${fnv1a32Hex(canonical)}`;
}

export function buildVisualToken(visual: AlifVisualKind): string {
  return `${visual.type}:${visual.id}`;
}

const SAFE_SHARED_SVG_PATH_RE = /^visuals\/shared\/[a-zA-Z0-9._/-]+\.svg$/;

export function isValidStaticVisual(visual: AlifVisualKind | undefined | null): boolean {
  if (!visual || typeof visual !== 'object') return false;
  if (visual.type === 'story') return ALLOWED_STORY_SET.has(visual.id);
  if (visual.type === 'animal') return ALLOWED_ANIMAL_SET.has(visual.id);
  if (visual.type === 'pictogram') return ALLOWED_PICTOGRAM_SET.has(visual.id);
  if (visual.type === 'shared-svg') {
    return (
      typeof visual.id === 'string' &&
      visual.id.trim().length > 0 &&
      typeof visual.svgPath === 'string' &&
      !visual.svgPath.includes('..') &&
      SAFE_SHARED_SVG_PATH_RE.test(visual.svgPath)
    );
  }
  return false;
}

function makeVisualRef(
  visual: AlifVisualKind,
  origin: LexicalVisualOrigin,
  sourceItemId: string
): LexicalVisualRef {
  return {
    token: buildVisualToken(visual),
    visual,
    origin,
    sourceItemId,
    ...(visual.type === 'animal' ? { drawingShapeKey: visual.id } : {}),
    hasDottedOutline: getLocalDottedOutlineForVisual(visual) !== null,
  };
}

function createAlphabetExampleHistoricalId(letterId: string): string {
  return `ARABIC_LETTERS.${letterId}.exampleWord`;
}

// Lazy singleton cache of static pictogram overrides extracted directly from alifWordBank
// (zero duplication of LOCAL_WORD_VISUAL_OVERRIDES).
let cachedPictogramOverrideMap: ReadonlyMap<string, AlifVisualKind> | null = null;

function getStaticPictogramOverrides(): ReadonlyMap<string, AlifVisualKind> {
  if (cachedPictogramOverrideMap) return cachedPictogramOverrideMap;
  const map = new Map<string, AlifVisualKind>();
  for (const entry of getAllVerifiedLocalWords(null)) {
    if (entry.visual.type === 'pictogram') {
      const stripped = stripArabicDiacritics(entry.arabicWord);
      if (stripped && !map.has(stripped)) {
        map.set(stripped, entry.visual);
      }
    }
  }
  cachedPictogramOverrideMap = map;
  return map;
}

const SOURCE_PRIORITY: Readonly<Record<LexicalSourceBank, number>> = {
  'alphabet-example': 1,
  'animal-drawing': 2,
  'word-slate': 3,
  'word-challenge': 4,
  'treasure-sticker': 5,
  custom: 6,
};

interface MutableEntryBuilder {
  readonly id: string;
  readonly arabicText: string;
  readonly strippedText: string;
  readonly normalizedText: string;
  primaryTranslationFr?: string;
  primaryTranslationPriority: number;
  readonly translationsFr: string[];
  readonly translationSet: Set<string>;
  translit?: string;
  readonly historicalIds: string[];
  readonly historicalIdSet: Set<string>;
  readonly visuals: LexicalVisualRef[];
  readonly visualTokenSet: Set<string>;
}

// ============================================================================
// Factory: Pure, Read-Only In-Memory Unified Lexical Catalog
// ============================================================================

/**
 * Builds the unified, read-only common lexical catalog directly from the 5
 * existing TypeScript source-of-truth banks + AudioCatalog + static visual overrides.
 *
 * - Zero physical file duplication or new JSON data copies
 * - Zero network I/O, zero IndexedDB touch, zero AI generation
 * - Strict preservation of distinct vocalized forms (e.g. خُرُوف vs خَرُوف)
 * - Full lossless reconstruction of all 243 historical pedagogical occurrences
 */
export function createLexicalCatalog(
  audioCatalogInput: AudioCatalog | null = null,
  options: CreateLexicalCatalogOptions = {}
): LexicalCatalog {
  const {
    includeDefaultBanks = true,
    includePictogramOverrides = true,
    extraEntries = [],
  } = options;

  const audioCatalog = audioCatalogInput ?? createAudioCatalog(null);
  const pictogramOverrides = includePictogramOverrides
    ? getStaticPictogramOverrides()
    : new Map<string, AlifVisualKind>();

  const buildersByVocalized = new Map<string, MutableEntryBuilder>();
  const occurrences: LexicalOccurrence[] = [];
  const occurrenceByHistoricalId = new Map<string, LexicalOccurrence>();
  const duplicateHistoricalIds: string[] = [];

  const getOrCreateBuilder = (vocalizedText: string): MutableEntryBuilder => {
    const existing = buildersByVocalized.get(vocalizedText);
    if (existing) return existing;
    const created: MutableEntryBuilder = {
      id: buildLexicalId(vocalizedText),
      arabicText: vocalizedText,
      strippedText: stripArabicDiacritics(vocalizedText),
      normalizedText: normalizeArabicKey(vocalizedText),
      primaryTranslationPriority: Number.POSITIVE_INFINITY,
      translationsFr: [],
      translationSet: new Set<string>(),
      historicalIds: [],
      historicalIdSet: new Set<string>(),
      visuals: [],
      visualTokenSet: new Set<string>(),
    };
    buildersByVocalized.set(vocalizedText, created);
    return created;
  };

  const addVisualIfDistinct = (builder: MutableEntryBuilder, ref: LexicalVisualRef): void => {
    if (!builder.visualTokenSet.has(ref.token)) {
      builder.visualTokenSet.add(ref.token);
      builder.visuals.push(ref);
    }
  };

  const recordOccurrence = (
    rawArabicText: string,
    occInit: Omit<LexicalOccurrence, 'lexicalId' | 'arabicText'>
  ): void => {
    const vocalized = normalizeAudioText(rawArabicText);
    const builder = getOrCreateBuilder(vocalized);

    const trimmedFr = occInit.translationFr?.trim() || undefined;
    if (trimmedFr) {
      if (!builder.translationSet.has(trimmedFr)) {
        builder.translationSet.add(trimmedFr);
        builder.translationsFr.push(trimmedFr);
      }
      const prio = SOURCE_PRIORITY[occInit.sourceBank];
      if (prio < builder.primaryTranslationPriority) {
        builder.primaryTranslationPriority = prio;
        builder.primaryTranslationFr = trimmedFr;
      }
    }

    const trimmedTranslit = occInit.translit?.trim() || undefined;
    if (trimmedTranslit && !builder.translit) {
      builder.translit = trimmedTranslit;
    }

    if (!builder.historicalIdSet.has(occInit.id)) {
      builder.historicalIdSet.add(occInit.id);
      builder.historicalIds.push(occInit.id);
    }

    if (occInit.visualRef) {
      addVisualIfDistinct(builder, occInit.visualRef);
    }

    const occurrence: LexicalOccurrence = {
      ...occInit,
      lexicalId: builder.id,
      arabicText: vocalized,
      translationFr: trimmedFr,
      translit: trimmedTranslit,
    };

    occurrences.push(occurrence);
    if (occurrenceByHistoricalId.has(occurrence.id)) {
      duplicateHistoricalIds.push(occurrence.id);
    } else {
      occurrenceByHistoricalId.set(occurrence.id, occurrence);
    }
  };

  if (includeDefaultBanks) {
    // 1. Primary alphabet example words (28)
    for (const letter of ARABIC_LETTERS) {
      const id = createAlphabetExampleHistoricalId(letter.id);
      const visual: AlifVisualKind = {
        type: 'story',
        id: letter.illustrationId as IllustrationId,
      };
      recordOccurrence(letter.exampleWord, {
        id,
        sourceBank: 'alphabet-example',
        activityId: 'alphabet',
        letterId: letter.id,
        chapter: letter.chapter,
        order: letter.order,
        startsWithLetter: true,
        translationFr: letter.exampleFr,
        translit: letter.exampleTranslit,
        visualRef: makeVisualRef(visual, 'alphabet-example', id),
      });
    }

    // 2. Animal drawing bank (75 templates across 44 drawing shapes)
    for (const animal of ANIMAL_DRAWING_BANK) {
      const visual: AlifVisualKind = { type: 'animal', id: animal.shape };
      recordOccurrence(animal.arabicWord, {
        id: animal.id,
        sourceBank: 'animal-drawing',
        activityId: 'draw-animals',
        letterId: animal.letterId,
        startsWithLetter: animal.startsWithLetter,
        translationFr: animal.french,
        translit: animal.translit,
        visualRef: makeVisualRef(visual, 'animal-drawing', animal.id),
      });
    }

    // 3. Slate missing-letter bank (120 items)
    for (const slate of SLATE_WORDS_BANK) {
      const visual: AlifVisualKind = { type: 'story', id: slate.illustrationId };
      recordOccurrence(slate.arabicWord, {
        id: slate.id,
        sourceBank: 'word-slate',
        activityId: 'draw-missing-letter',
        letterId: slate.letterId,
        beforeGap: slate.beforeGap,
        afterGap: slate.afterGap,
        translationFr: slate.french,
        translit: slate.translit,
        visualRef: makeVisualRef(visual, 'word-slate', slate.id),
      });
    }

    // 4. Word builder explicit challenges (12)
    for (const challenge of WORD_CHALLENGES) {
      const visual: AlifVisualKind = { type: 'story', id: challenge.illustrationId };
      recordOccurrence(challenge.arabicWord, {
        id: challenge.id,
        sourceBank: 'word-challenge',
        activityId: 'word-builder',
        challengeLetters: [...challenge.letters],
        category: challenge.category,
        difficulty: challenge.difficulty,
        translationFr: challenge.french,
        translit: challenge.translit,
        visualRef: makeVisualRef(visual, 'word-challenge', challenge.id),
      });
    }

    // 5. Treasure chest stickers (8)
    for (const sticker of TREASURE_STICKERS) {
      const visual: AlifVisualKind = { type: 'story', id: sticker.illustrationId };
      recordOccurrence(sticker.arabicTitle, {
        id: sticker.id,
        sourceBank: 'treasure-sticker',
        activityId: 'treasure-chest',
        category: sticker.category,
        costStars: sticker.costStars,
        descriptionFr: sticker.description,
        translationFr: sticker.title,
        visualRef: makeVisualRef(visual, 'treasure-sticker', sticker.id),
      });
    }
  }

  // Optional custom entries (e.g. future school levels or test fixtures)
  extraEntries.forEach((custom, idx) => {
    const id = custom.id?.trim() || `custom_${idx + 1}_${buildLexicalId(custom.arabicText)}`;
    recordOccurrence(custom.arabicText, {
      id,
      sourceBank: 'custom',
      activityId: custom.activityId,
      letterId: custom.letterId,
      ...(custom.beforeGap !== undefined ? { beforeGap: custom.beforeGap } : {}),
      ...(custom.afterGap !== undefined ? { afterGap: custom.afterGap } : {}),
      translationFr: custom.translationFr,
      translit: custom.translit,
      ...(custom.visual
        ? { visualRef: makeVisualRef(custom.visual, 'custom', id) }
        : {}),
    });
  });

  // Attach curated static pictogram visual overrides as additional non-destructive visual refs
  for (const builder of buildersByVocalized.values()) {
    const picOverride = pictogramOverrides.get(builder.strippedText);
    if (picOverride) {
      addVisualIfDistinct(
        builder,
        makeVisualRef(picOverride, 'local-visual-override', `override:${builder.strippedText}`)
      );
    }
  }

  // Finalize immutable LexicalEntry list & indexes
  const entries: LexicalEntry[] = [];
  const byId = new Map<string, LexicalEntry>();
  const byVocalized = new Map<string, LexicalEntry>();
  const byNormalized = new Map<string, LexicalEntry[]>();
  const byStripped = new Map<string, LexicalEntry[]>();
  const byHistoricalId = new Map<string, LexicalEntry>();
  const visualsByLexicalId = new Map<string, readonly LexicalVisualRef[]>();
  const occurrencesByLexicalId = new Map<string, LexicalOccurrence[]>();

  for (const builder of buildersByVocalized.values()) {
    const canonicalAudioKey = buildArabicAudioKey('word', builder.arabicText);
    const exactAudio = audioCatalog.getByKey(canonicalAudioKey);
    const audioResourceIds = exactAudio ? [exactAudio.id] : [];
    const audioKeys = [canonicalAudioKey];

    const entry: LexicalEntry = {
      id: builder.id,
      arabicText: builder.arabicText,
      strippedText: builder.strippedText,
      normalizedText: builder.normalizedText,
      ...(builder.primaryTranslationFr !== undefined
        ? { translationFr: builder.primaryTranslationFr }
        : {}),
      translationsFr: builder.translationsFr,
      ...(builder.translit !== undefined ? { translit: builder.translit } : {}),
      historicalIds: builder.historicalIds,
      audioResourceIds,
      audioKeys,
    };

    entries.push(entry);
    if (!byId.has(entry.id)) {
      byId.set(entry.id, entry);
    }
    byVocalized.set(entry.arabicText, entry);
    visualsByLexicalId.set(entry.id, builder.visuals);
    occurrencesByLexicalId.set(entry.id, []);

    const normGroup = byNormalized.get(entry.normalizedText);
    if (normGroup) {
      normGroup.push(entry);
    } else {
      byNormalized.set(entry.normalizedText, [entry]);
    }

    const strippedGroup = byStripped.get(entry.strippedText);
    if (strippedGroup) {
      strippedGroup.push(entry);
    } else {
      byStripped.set(entry.strippedText, [entry]);
    }

    for (const histId of entry.historicalIds) {
      if (!byHistoricalId.has(histId)) {
        byHistoricalId.set(histId, entry);
      }
    }
  }

  // Group occurrences by lexicalId and by activity
  const occurrencesByActivity = new Map<LexicalActivityId, LexicalOccurrence[]>([
    ['alphabet', []],
    ['draw-animals', []],
    ['draw-missing-letter', []],
    ['word-builder', []],
    ['treasure-chest', []],
  ]);

  const bySourceBankCounts: Record<LexicalSourceBank, number> = {
    'alphabet-example': 0,
    'animal-drawing': 0,
    'word-slate': 0,
    'word-challenge': 0,
    'treasure-sticker': 0,
    custom: 0,
  };

  for (const occ of occurrences) {
    bySourceBankCounts[occ.sourceBank] += 1;
    const list = occurrencesByLexicalId.get(occ.lexicalId);
    if (list) {
      list.push(occ);
    }
    if (occ.activityId) {
      occurrencesByActivity.get(occ.activityId)?.push(occ);
    }
  }

  // Compute all letter-word associations across the 28 Arabic letters (initial, medial, final, multi-occurrence)
  const letterAssociationsByLetter = new Map<string, LetterWordAssociation[]>();
  const allLetterAssociations: LetterWordAssociation[] = [];

  for (const letter of ARABIC_LETTERS as readonly ArabicLetter[]) {
    const listForLetter: LetterWordAssociation[] = [];

    for (const entry of entries) {
      const parts = splitArabicWordForHighlight(entry.arabicText, letter.letter);
      const hitIndices: number[] = [];
      for (let i = 0; i < parts.length; i += 1) {
        if (parts[i].isTarget) {
          hitIndices.push(i);
        }
      }

      const explicitOccs = (occurrencesByLexicalId.get(entry.id) ?? []).filter(
        (o) => o.letterId === letter.id
      );

      if (hitIndices.length === 0 && explicitOccs.length === 0) {
        continue;
      }

      const lastIndex = parts.length - 1;
      const posSet = new Set<LetterPositionInWord>();
      for (const idx of hitIndices) {
        if (idx === 0) posSet.add('initial');
        else if (idx === lastIndex) posSet.add('final');
        else posSet.add('medial');
      }

      const positions: LetterPositionInWord[] = [];
      if (posSet.has('initial')) positions.push('initial');
      if (posSet.has('medial')) positions.push('medial');
      if (posSet.has('final')) positions.push('final');

      const explicitBanks = Array.from(new Set(explicitOccs.map((o) => o.sourceBank)));
      const assoc: LetterWordAssociation = {
        letterId: letter.id,
        letterChar: letter.letter,
        lexicalId: entry.id,
        arabicText: entry.arabicText,
        occurrenceIndices: hitIndices,
        occurrenceCount: hitIndices.length,
        positions,
        startsWithLetter: hitIndices.includes(0),
        sourceBanks: explicitBanks,
        historicalOccurrenceIds: explicitOccs.map((o) => o.id),
      };

      listForLetter.push(assoc);
      allLetterAssociations.push(assoc);
    }

    letterAssociationsByLetter.set(letter.id, listForLetter);
  }

  // Historical sets projection (lossless)
  const historicalSets: HistoricalPedagogicalSets = {
    alphabetExamples: occurrences.filter((o) => o.sourceBank === 'alphabet-example'),
    animalDrawingModels: occurrences.filter((o) => o.sourceBank === 'animal-drawing'),
    slateWords: occurrences.filter((o) => o.sourceBank === 'word-slate'),
    wordChallenges: occurrences.filter((o) => o.sourceBank === 'word-challenge'),
    treasureStickers: occurrences.filter((o) => o.sourceBank === 'treasure-sticker'),
  };

  // Precompute stats
  let entriesWithAudio = 0;
  let entriesWithVisual = 0;
  let entriesWithMultipleVisuals = 0;
  let entriesWithMultipleTranslations = 0;
  for (const entry of entries) {
    if (entry.audioResourceIds.length > 0) entriesWithAudio += 1;
    const visuals = visualsByLexicalId.get(entry.id) ?? [];
    if (visuals.length > 0) entriesWithVisual += 1;
    if (visuals.length > 1) entriesWithMultipleVisuals += 1;
    if (entry.translationsFr.length > 1) entriesWithMultipleTranslations += 1;
  }

  let vocalizationVariantGroups = 0;
  for (const group of byStripped.values()) {
    if (group.length > 1) vocalizationVariantGroups += 1;
  }

  const stats: LexicalCatalogStats = {
    distinctVocalizedEntries: entries.length,
    distinctUnvocalizedForms: byStripped.size,
    distinctNormalizedForms: byNormalized.size,
    totalOccurrences: occurrences.length,
    bySourceBank: bySourceBankCounts,
    totalLetterAssociations: allLetterAssociations.length,
    entriesWithAudio,
    entriesMissingAudio: entries.length - entriesWithAudio,
    entriesWithVisual,
    entriesMissingVisual: entries.length - entriesWithVisual,
    entriesWithMultipleVisuals,
    entriesWithMultipleTranslations,
    vocalizationVariantGroups,
  };

  // Query helpers
  const getById = (id: string): LexicalEntry | null => {
    if (typeof id !== 'string') return null;
    return byId.get(id.trim()) ?? null;
  };

  const getByHistoricalId = (historicalId: string): LexicalEntry | null => {
    if (typeof historicalId !== 'string') return null;
    return byHistoricalId.get(historicalId.trim()) ?? null;
  };

  const getByVocalizedText = (arabicText: string): LexicalEntry | null => {
    if (typeof arabicText !== 'string') return null;
    const canonical = normalizeAudioText(arabicText);
    if (!canonical) return null;
    return byVocalized.get(canonical) ?? null;
  };

  const findByNormalizedText = (text: string): readonly LexicalEntry[] => {
    if (typeof text !== 'string') return [];
    const norm = normalizeArabicKey(normalizeAudioText(text));
    if (!norm) return [];
    return byNormalized.get(norm) ?? [];
  };

  const resolveEntryFromIdOrText = (idOrArabicText: string): LexicalEntry | null => {
    if (typeof idOrArabicText !== 'string') return null;
    const trimmed = idOrArabicText.trim();
    if (!trimmed) return null;
    return (
      byId.get(trimmed) ??
      byHistoricalId.get(trimmed) ??
      byVocalized.get(normalizeAudioText(trimmed)) ??
      null
    );
  };

  const findVariants = (idOrArabicText: string): readonly LexicalEntry[] => {
    if (typeof idOrArabicText !== 'string' || !idOrArabicText.trim()) return [];
    const direct = resolveEntryFromIdOrText(idOrArabicText);
    const seed = direct ? direct.arabicText : idOrArabicText;
    const norm = normalizeArabicKey(normalizeAudioText(seed));
    if (!norm) return direct ? [direct] : [];
    const group = byNormalized.get(norm);
    if (group && group.length > 0) return group;
    return direct ? [direct] : [];
  };

  const getVisualsForEntry = (idOrArabicText: string): readonly LexicalVisualRef[] => {
    const entry = resolveEntryFromIdOrText(idOrArabicText);
    if (!entry) return [];
    return visualsByLexicalId.get(entry.id) ?? [];
  };

  const getResourcesForEntry = (idOrArabicText: string): LexicalResourceBundle | null => {
    const entry = resolveEntryFromIdOrText(idOrArabicText);
    if (!entry) return null;

    const audioResources: AudioResource[] = [];
    for (const audioId of entry.audioResourceIds) {
      const res = audioCatalog.getById(audioId);
      if (res) audioResources.push(res);
    }

    const visuals = visualsByLexicalId.get(entry.id) ?? [];
    const drawingShapeKeys: AnimalShapeKey[] = [];
    for (const v of visuals) {
      if (v.drawingShapeKey && !drawingShapeKeys.includes(v.drawingShapeKey)) {
        drawingShapeKeys.push(v.drawingShapeKey);
      }
    }

    const audioVariants = audioCatalog
      .findVariants(entry.arabicText)
      .filter((r) => r.contentType === 'word');

    return {
      lexicalId: entry.id,
      arabicText: entry.arabicText,
      audioResources,
      hasAudio: audioResources.length > 0,
      missingAudio: audioResources.length === 0,
      visuals,
      hasVisual: visuals.length > 0,
      missingVisual: visuals.length === 0,
      drawingShapeKeys,
      audioVariants,
    };
  };

  const getOccurrencesForEntry = (idOrArabicText: string): readonly LexicalOccurrence[] => {
    const entry = resolveEntryFromIdOrText(idOrArabicText);
    if (!entry) return [];
    return occurrencesByLexicalId.get(entry.id) ?? [];
  };

  const getAssociationsForLetter = (
    letterId: string,
    filter?: LetterAssociationFilter
  ): readonly LetterWordAssociation[] => {
    const base = letterAssociationsByLetter.get(letterId) ?? [];
    if (!filter) return base;

    return base.filter((assoc) => {
      if (filter.position && !assoc.positions.includes(filter.position)) {
        return false;
      }
      if (
        typeof filter.startsWithLetter === 'boolean' &&
        assoc.startsWithLetter !== filter.startsWithLetter
      ) {
        return false;
      }
      if (filter.multipleOccurrencesOnly && assoc.occurrenceCount < 2) {
        return false;
      }
      if (filter.sourceBank && !assoc.sourceBanks.includes(filter.sourceBank)) {
        return false;
      }
      if (filter.activityId) {
        const entryOccs = occurrencesByLexicalId.get(assoc.lexicalId) ?? [];
        const hasActivity = entryOccs.some(
          (o) =>
            o.activityId === filter.activityId &&
            (!o.letterId || o.letterId === letterId)
        );
        if (!hasActivity) return false;
      }
      return true;
    });
  };

  const getOccurrencesForActivity = (
    activityId: LexicalActivityId
  ): readonly LexicalOccurrence[] => {
    return occurrencesByActivity.get(activityId) ?? [];
  };

  const getEntriesForActivity = (
    activityId: LexicalActivityId
  ): readonly LexicalEntry[] => {
    const actOccs = occurrencesByActivity.get(activityId) ?? [];
    const seen = new Set<string>();
    const result: LexicalEntry[] = [];
    for (const occ of actOccs) {
      if (seen.has(occ.lexicalId)) continue;
      seen.add(occ.lexicalId);
      const entry = byId.get(occ.lexicalId);
      if (entry) result.push(entry);
    }
    return result;
  };

  const validate = (
    valOptions: LexicalValidationOptions = {}
  ): LexicalValidationResult => {
    const {
      requireAudioWhenManifestLoaded = includeDefaultBanks && extraEntries.length === 0,
      requireHistoricalReconstruction = includeDefaultBanks,
    } = valOptions;

    const blockingIssues: LexicalValidationIssue[] = [];
    const historicalAnomalies: LexicalHistoricalAnomaly[] = [];

    const seenIds = new Set<string>();
    const seenVocalized = new Set<string>();

    for (const entry of entries) {
      if (!SAFE_LEXICAL_ID_RE.test(entry.id)) {
        blockingIssues.push({
          code: 'INVALID_LEXICAL_ID',
          subjectId: entry.id || '<missing-id>',
          message: `Identifiant lexical invalide : "${entry.id}".`,
        });
      } else if (seenIds.has(entry.id)) {
        blockingIssues.push({
          code: 'DUPLICATE_LEXICAL_ID',
          subjectId: entry.id,
          message: `Identifiant lexical dupliqué : "${entry.id}".`,
        });
      } else {
        seenIds.add(entry.id);
      }

      if (!entry.arabicText || entry.arabicText.trim().length === 0) {
        blockingIssues.push({
          code: 'EMPTY_ARABIC_TEXT',
          subjectId: entry.id,
          message: 'Texte arabe vocalisé manquant ou vide.',
        });
      } else if (seenVocalized.has(entry.arabicText)) {
        blockingIssues.push({
          code: 'DUPLICATE_VOCALIZED_ENTRY',
          subjectId: entry.id,
          message: `Forme vocalisée dupliquée : "${entry.arabicText}".`,
        });
      } else {
        seenVocalized.add(entry.arabicText);
      }

      const visuals = visualsByLexicalId.get(entry.id) ?? [];
      for (const v of visuals) {
        if (!isValidStaticVisual(v.visual)) {
          blockingIssues.push({
            code: 'INVALID_VISUAL_REF',
            subjectId: entry.id,
            message: `Référence visuelle invalide "${v.token}" (${v.sourceItemId}).`,
          });
        }
      }

      // Check audio availability via AudioCatalog
      if (audioCatalog.manifestLoaded && entry.audioResourceIds.length === 0) {
        if (requireAudioWhenManifestLoaded) {
          blockingIssues.push({
            code: 'MISSING_AUDIO_RESOURCE',
            subjectId: entry.id,
            message: `Aucune ressource AudioCatalog pour "${entry.arabicText}" (${entry.audioKeys[0]}).`,
          });
        } else {
          historicalAnomalies.push({
            code: 'ENTRY_WITHOUT_AUDIO',
            subjectId: entry.id,
            message: `Entrée "${entry.arabicText}" sans audio statique dans AudioCatalog.`,
          });
        }
      }

      // Non-blocking historical anomalies / optional fields notices
      if (!entry.translationFr) {
        historicalAnomalies.push({
          code: 'ENTRY_WITHOUT_TRANSLATION',
          subjectId: entry.id,
          message: `Entrée "${entry.arabicText}" sans traduction française (autorisé).`,
        });
      } else if (entry.translationsFr.length > 1) {
        historicalAnomalies.push({
          code: 'TRANSLATION_VARIATION_ACROSS_BANKS',
          subjectId: entry.id,
          message: `Traductions contextuelles multiples préservées pour "${entry.arabicText}" : ${entry.translationsFr.join(' | ')}.`,
        });
      }

      if (visuals.length === 0) {
        historicalAnomalies.push({
          code: 'ENTRY_WITHOUT_VISUAL',
          subjectId: entry.id,
          message: `Entrée "${entry.arabicText}" sans illustration statique associée (autorisé).`,
        });
      } else if (visuals.length > 1) {
        historicalAnomalies.push({
          code: 'VISUAL_VARIATION_ACROSS_BANKS',
          subjectId: entry.id,
          message: `Visuels distincts préservés pour "${entry.arabicText}" : ${visuals.map((v) => v.token).join(', ')}.`,
        });
      }
    }

    // Occurrence integrity & non-destructive vocalization check
    for (const dupId of duplicateHistoricalIds) {
      blockingIssues.push({
        code: 'DUPLICATE_HISTORICAL_ID',
        subjectId: dupId,
        message: `Identifiant historique dupliqué : "${dupId}".`,
      });
    }

    for (const occ of occurrences) {
      const target = byId.get(occ.lexicalId);
      if (!target) {
        blockingIssues.push({
          code: 'BROKEN_OCCURRENCE_LINK',
          subjectId: occ.id,
          message: `Occurrence "${occ.id}" pointe vers un lexicalId introuvable ("${occ.lexicalId}").`,
        });
      } else if (target.arabicText !== occ.arabicText) {
        blockingIssues.push({
          code: 'DESTRUCTIVE_VOCALIZATION_MERGE',
          subjectId: occ.id,
          message: `Fusion destructive détectée : "${occ.arabicText}" rattaché à "${target.arabicText}".`,
        });
      }
      if (occ.visualRef && !isValidStaticVisual(occ.visualRef.visual)) {
        blockingIssues.push({
          code: 'INVALID_VISUAL_REF',
          subjectId: occ.id,
          message: `Visuel d'occurrence invalide : "${occ.visualRef.token}".`,
        });
      }
    }

    // Distinct vocalized variant pairs (non-blocking historical fact + verification of preservation)
    for (const [stripped, group] of byStripped.entries()) {
      if (group.length > 1) {
        historicalAnomalies.push({
          code: 'VOCALIZATION_VARIANT_PAIR',
          subjectId: stripped,
          message: `Variantes vocalisées distinctes préservées pour "${stripped}" : ${group
            .map((e) => `${e.arabicText} (${e.id})`)
            .join(' vs ')}.`,
        });
      }
    }

    // Historical reconstruction check when default banks are active
    if (requireHistoricalReconstruction) {
      const expected: Array<[string, number, number]> = [
        ['alphabetExamples', historicalSets.alphabetExamples.length, ARABIC_LETTERS.length],
        ['animalDrawingModels', historicalSets.animalDrawingModels.length, ANIMAL_DRAWING_BANK.length],
        ['slateWords', historicalSets.slateWords.length, SLATE_WORDS_BANK.length],
        ['wordChallenges', historicalSets.wordChallenges.length, WORD_CHALLENGES.length],
        ['treasureStickers', historicalSets.treasureStickers.length, TREASURE_STICKERS.length],
      ];
      for (const [name, actual, exp] of expected) {
        if (actual !== exp) {
          blockingIssues.push({
            code: 'HISTORICAL_RECONSTRUCTION_MISMATCH',
            subjectId: name,
            message: `Reconstruction historique incomplète pour ${name} : ${actual} (attendu ${exp}).`,
          });
        }
      }

      // Explicitly verify خُرُوف & خَرُوف are both preserved distinctly
      if (!byVocalized.has('خُرُوف') || !byVocalized.has('خَرُوف')) {
        blockingIssues.push({
          code: 'DESTRUCTIVE_VOCALIZATION_MERGE',
          subjectId: 'خروف',
          message: 'Les formes vocalisées distinctes "خُرُوف" et "خَرُوف" doivent être préservées séparément.',
        });
      }

      // Document legacy alifWordBank stripped-key collapse as a known non-blocking historical anomaly
      const legacyCount = getAllVerifiedLocalWords(null).length;
      if (legacyCount < entries.length && extraEntries.length === 0) {
        historicalAnomalies.push({
          code: 'LEGACY_WORDBANK_VARIANT_COLLAPSE',
          subjectId: 'alifWordBank.buildLocalCatalog',
          message: `Anomalie historique connue (non bloquante) : alifWordBank agrège ${legacyCount} entrées (clé sans voyelles) contre ${entries.length} formes vocalisées distinctes (خُرُوف fusionné dans خَرُوف dans le moteur historique conservé).`,
        });
      }
    }

    return {
      valid: blockingIssues.length === 0,
      blockingIssues,
      historicalAnomalies,
      checkedEntries: entries.length,
      checkedOccurrences: occurrences.length,
    };
  };

  return {
    size: entries.length,
    occurrenceCount: occurrences.length,
    stats,
    getAll: () => entries,
    getById,
    getByHistoricalId,
    getByVocalizedText,
    findByNormalizedText,
    findVariants,
    getResourcesForEntry,
    getVisualsForEntry,
    getAllOccurrences: () => occurrences,
    getOccurrenceByHistoricalId: (historicalId: string) =>
      typeof historicalId === 'string'
        ? occurrenceByHistoricalId.get(historicalId.trim()) ?? null
        : null,
    getOccurrencesForEntry,
    getAssociationsForLetter,
    getAllLetterAssociations: () => allLetterAssociations,
    getOccurrencesForActivity,
    getEntriesForActivity,
    reconstructHistoricalSets: () => historicalSets,
    validate,
  };
}

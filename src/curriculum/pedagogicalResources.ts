/**
 * Common Pedagogical Resource Library, Tool×Content Compatibility Matrix,
 * and Reusable ResourceSet Resolver (ALIF-TOOLS-04).
 *
 * Design principles:
 * - Zero duplication of physical files or catalogs: projects existing `ARABIC_LETTERS`,
 *   `ARABIC_NUMBERS_CATALOG`, `LexicalCatalog`, `CurriculumResourceBundle`, `ANIMAL_DRAWING_BANK`,
 *   and optional `sentencePackRefs` into one unified, level- and activity-independent contract.
 * - Preserves historical IDs and distinct vocalized variants (never collapses harakat).
 * - Strict separation between `contentType` (`letter | syllable | word | sentence | number | text`)
 *   and `exerciseType` (prepared contracts for `writing-slate` & `pronunciation-studio`).
 * - Strict rejection with zero silent fallback when an activity requests an incompatible
 *   `contentType`, unsupported filter, unimplemented `exerciseType`, or empty `resourceSet`.
 */

import { ARABIC_LETTERS, type ArabicLetter } from '../data/arabicCurriculum';
import { ANIMAL_DRAWING_BANK } from '../data/animalDrawingBank';
import { getArabicNumberItem } from '../data/arabicNumbersCurriculum';
import {
  extractBaseArabicLetters,
  normalizeArabicKey,
  wordContainsTargetLetter,
  type AlifVisualKind,
  type AlifWordEntry,
} from '../utils/alifWordBank';
import { buildArabicAudioKey, normalizeAudioText, resolveManifestEntryPath } from '../utils/audioInventory';
import { isValidStaticAudioPath } from '../utils/audioCatalog';
import { buildLexicalId } from '../utils/lexicalCatalog';
import type {
  CurriculumResourceBundle,
  CurriculumSentenceItem,
  CurriculumSlateWordItem,
} from './curriculumResourceLoader';
import { normalizeActivityToolBinding, type ToolId } from './toolRegistry';
import type {
  ActivityConfig,
  PedagogicalContentType,
  PedagogicalExerciseType,
  ResourceSetDefinition,
  ValidatedCurriculum,
} from './types';

// ============================================================================
// Unified Pedagogical Resource Contract (6 content types)
// ============================================================================

export interface PedagogicalResource {
  /** Stable level- and activity-independent identifier (e.g. "alif", "syl:alif:fatha", "lex_...", "num:0"). */
  readonly id: string;
  readonly contentType: PedagogicalContentType;
  readonly languageId: string;
  readonly text: string;
  readonly vocalizedText?: string;
  readonly translationFr?: string;
  readonly translit?: string;
  readonly categories: readonly string[];
  readonly letterIds: readonly string[];
  readonly baseLetterCount?: number;
  readonly visual?: AlifVisualKind;
  readonly audioKeys: readonly string[];
  readonly hasStaticAudio: boolean;
  readonly hasVisual: boolean;
  /** Optional historical / specialized backing references (zero duplication). */
  readonly historicalIds?: readonly string[];
  readonly slateItemIds?: readonly string[];
  readonly animalModelIds?: readonly string[];
  readonly numberValue?: number;
  readonly isDynamic?: boolean;
}

/**
 * Placeholder contract for future paragraph / short reading text resources (`text`).
 * Engine support is explicitly deferred (`implemented: false`).
 */
export interface TextResourcePlaceholder {
  readonly id: string;
  readonly contentType: 'text';
  readonly languageId: string;
  readonly titleFr: string;
  readonly contentText: string;
  readonly translationFr?: string;
  readonly categories: readonly string[];
}

// ============================================================================
// Tool × Content × Exercise Compatibility Matrix (strict, explicit)
// ============================================================================

export type ResourceSetFilterKey =
  | 'itemIds'
  | 'categories'
  | 'letterIds'
  | 'minWordLetters'
  | 'maxWordLetters'
  | 'requireAudio'
  | 'requireVisual'
  | 'dynamicPolicy';

export interface ToolContentCompatibilitySpec {
  readonly toolId: ToolId;
  readonly mode: string;
  readonly implemented: boolean;
  readonly supportedContentTypes: readonly PedagogicalContentType[];
  readonly plannedContentTypes: readonly PedagogicalContentType[];
  readonly supportedFilters: readonly ResourceSetFilterKey[];
  readonly implementedExerciseTypes?: readonly PedagogicalExerciseType[];
  readonly contentTypesByExercise?: Partial<Record<PedagogicalExerciseType, readonly PedagogicalContentType[]>>;
  readonly plannedExerciseTypes?: readonly PedagogicalExerciseType[];
  readonly notesFr: string;
}

const PRACTICE_CONTENT_TYPES = ['letter', 'syllable', 'word', 'sentence'] as const;
const PRACTICE_FILTERS = ['itemIds', 'categories', 'letterIds', 'minWordLetters', 'maxWordLetters', 'requireAudio', 'requireVisual'] as const;

export const TOOL_CONTENT_COMPATIBILITY: Readonly<Record<string, ToolContentCompatibilitySpec>> = {
  'lexical-explorer:default': {
    toolId: 'lexical-explorer',
    mode: 'default',
    implemented: true,
    supportedContentTypes: ['letter', 'word'],
    plannedContentTypes: ['syllable', 'sentence'],
    supportedFilters: [
      'itemIds',
      'categories',
      'letterIds',
      'minWordLetters',
      'maxWordLetters',
      'requireAudio',
      'requireVisual',
      'dynamicPolicy',
    ],
    notesFr: 'Explore les lettres (ARABIC_LETTERS) et leurs mots associés (statiques + cache dynamique).',
  },
  'qcm-recognition:default': {
    toolId: 'qcm-recognition',
    mode: 'default',
    implemented: true,
    supportedContentTypes: ['letter', 'word'],
    plannedContentTypes: ['syllable', 'sentence'],
    supportedFilters: [
      'itemIds',
      'categories',
      'letterIds',
      'minWordLetters',
      'maxWordLetters',
      'requireAudio',
      'dynamicPolicy',
    ],
    notesFr: 'Reconnaissance QCM de lettres, voyelles/formes de base et mots associés.',
  },
  'qcm-recognition:syllables-and-forms': {
    toolId: 'qcm-recognition',
    mode: 'syllables-and-forms',
    implemented: true,
    supportedContentTypes: ['letter', 'syllable', 'word'],
    plannedContentTypes: ['sentence'],
    supportedFilters: [
      'itemIds',
      'categories',
      'letterIds',
      'minWordLetters',
      'maxWordLetters',
      'requireAudio',
      'dynamicPolicy',
    ],
    notesFr: 'Reconnaissance QCM ciblant syllabes vocalisées, formes contextuelles et mots.',
  },
  'tile-assembly:default': {
    toolId: 'tile-assembly',
    mode: 'default',
    implemented: true,
    supportedContentTypes: ['word'],
    plannedContentTypes: ['syllable', 'sentence'],
    supportedFilters: [
      'itemIds',
      'categories',
      'letterIds',
      'minWordLetters',
      'maxWordLetters',
      'requireAudio',
      'requireVisual',
      'dynamicPolicy',
    ],
    notesFr: 'Assemblage de tuiles pour mots vocalisés [2..10 lettres] avec visuel et audio.',
  },
  'pair-matching:memory-flip': {
    toolId: 'pair-matching',
    mode: 'memory-flip',
    implemented: true,
    supportedContentTypes: ['word'],
    plannedContentTypes: ['sentence'],
    supportedFilters: [
      'itemIds',
      'categories',
      'letterIds',
      'minWordLetters',
      'maxWordLetters',
      'requireAudio',
      'requireVisual',
      'dynamicPolicy',
    ],
    notesFr: 'Paires mémoire image/mot exigeant des visuels distincts et audio.',
  },
  'pair-matching:drag-and-drop': {
    toolId: 'pair-matching',
    mode: 'drag-and-drop',
    implemented: true,
    supportedContentTypes: ['word'],
    plannedContentTypes: ['sentence'],
    supportedFilters: [
      'itemIds',
      'categories',
      'letterIds',
      'minWordLetters',
      'maxWordLetters',
      'requireAudio',
      'requireVisual',
      'dynamicPolicy',
    ],
    notesFr: 'Coffre aux trésors par association mot-image avec visuels distincts.',
  },
  'sequence-ordering:default': {
    toolId: 'sequence-ordering',
    mode: 'default',
    implemented: true,
    supportedContentTypes: ['letter'],
    plannedContentTypes: ['number', 'word', 'sentence'],
    supportedFilters: ['itemIds', 'letterIds'],
    notesFr: 'Mise en ordre séquentiel de lettres arabes.',
  },
  'writing-slate:practice': {
    toolId: 'writing-slate',
    mode: 'practice',
    implemented: true,
    supportedContentTypes: PRACTICE_CONTENT_TYPES,
    plannedContentTypes: ['text'],
    supportedFilters: PRACTICE_FILTERS,
    implementedExerciseTypes: ['guided-trace', 'complete', 'copy', 'dictation'],
    contentTypesByExercise: { complete: ['word'] },
    notesFr: 'Tracé ou modèle visuel, copie, mot à trou ou dictée avec audio statique.',
  },
  'writing-slate:isolated-trace': {
    toolId: 'writing-slate',
    mode: 'isolated-trace',
    implemented: true,
    supportedContentTypes: ['letter'],
    plannedContentTypes: ['syllable', 'word', 'sentence'],
    supportedFilters: ['itemIds', 'letterIds'],
    implementedExerciseTypes: ['isolated-trace'],
    plannedExerciseTypes: ['syllable-trace', 'full-word-write', 'sentence-write', 'copy', 'dictation'],
    notesFr: 'Tracé guidé historique de lettres isolées.',
  },
  'writing-slate:word-gap-trace': {
    toolId: 'writing-slate',
    mode: 'word-gap-trace',
    implemented: true,
    supportedContentTypes: ['word'],
    plannedContentTypes: ['syllable', 'sentence'],
    supportedFilters: [
      'itemIds',
      'categories',
      'letterIds',
      'minWordLetters',
      'maxWordLetters',
      'requireAudio',
      'requireVisual',
      'dynamicPolicy',
    ],
    implementedExerciseTypes: ['word-gap-trace'],
    plannedExerciseTypes: ['full-word-write', 'sentence-write', 'copy', 'dictation'],
    notesFr: 'Tracé historique de la lettre manquante dans un mot vocalisé.',
  },
  'creative-canvas:default': {
    toolId: 'creative-canvas',
    mode: 'default',
    implemented: true,
    supportedContentTypes: ['letter', 'word'],
    plannedContentTypes: [],
    supportedFilters: ['itemIds', 'categories', 'letterIds', 'dynamicPolicy'],
    notesFr: 'Dessin guidé associé aux lettres et modèles/mots du vocabulaire.',
  },
  'number-explorer:default': {
    toolId: 'number-explorer',
    mode: 'default',
    implemented: true,
    supportedContentTypes: ['number'],
    plannedContentTypes: [],
    supportedFilters: ['itemIds', 'requireAudio'],
    notesFr: 'Exploration, reconnaissance et dénombrement des nombres [0..100].',
  },
  'pronunciation-studio:practice': {
    toolId: 'pronunciation-studio',
    mode: 'practice',
    implemented: true,
    supportedContentTypes: PRACTICE_CONTENT_TYPES,
    plannedContentTypes: [],
    supportedFilters: PRACTICE_FILTERS,
    implementedExerciseTypes: ['pronounce-letter', 'pronounce-syllable', 'pronounce-word', 'read-sentence'],
    contentTypesByExercise: {
      'pronounce-letter': ['letter'],
      'pronounce-syllable': ['syllable'],
      'pronounce-word': ['word'],
      'read-sentence': ['sentence'],
    },
    notesFr: 'Prononciation ou lecture avec évaluation indicative en Live et entraînement local.',
  },
  'pronunciation-studio:letter': {
    toolId: 'pronunciation-studio',
    mode: 'letter',
    implemented: true,
    supportedContentTypes: ['letter'],
    plannedContentTypes: ['syllable', 'word', 'sentence'],
    supportedFilters: ['itemIds', 'letterIds'],
    implementedExerciseTypes: ['pronounce-letter'],
    plannedExerciseTypes: ['pronounce-syllable', 'pronounce-word', 'read-sentence'],
    notesFr: 'Test Vocal historique des lettres isolées.',
  },
};

export function getToolContentCompatibility(
  toolId: ToolId,
  mode?: string
): ToolContentCompatibilitySpec | null {
  return TOOL_CONTENT_COMPATIBILITY[`${toolId}:${mode ?? 'default'}`] ?? null;
}

// ============================================================================
// Canonical Category Normalization & Bidirectional Alias Helpers
// ============================================================================

const CATEGORY_CANONICAL_ALIASES: Readonly<Record<string, readonly string[]>> = {
  animals: ['animals', 'animaux', 'livingworld', 'living-world'],
  animaux: ['animals', 'animaux', 'livingworld', 'living-world'],
  colors: ['colors', 'couleurs'],
  couleurs: ['colors', 'couleurs'],
  family: ['family', 'famille'],
  famille: ['family', 'famille'],
  body: ['body', 'corps', 'corps-humain'],
  corps: ['body', 'corps', 'corps-humain'],
  school: ['school', 'ecole', 'école'],
  ecole: ['school', 'ecole', 'école'],
  nature: ['nature'],
  objects: ['objects', 'objets'],
  objets: ['objects', 'objets'],
  dailylife: ['dailylife', 'daily-life', 'quotidien'],
  time: ['time', 'temps'],
  shapes: ['shapes', 'formes'],
  adjectives: ['adjectives', 'adjectifs'],
};

export function normalizeCategoryToken(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '-');
}

function expandCategoryFilterSet(categories: readonly string[]): Set<string> {
  const expanded = new Set<string>();
  for (const raw of categories) {
    const norm = normalizeCategoryToken(raw);
    if (!norm) continue;
    expanded.add(norm);
    const aliases = CATEGORY_CANONICAL_ALIASES[norm];
    if (aliases) {
      for (const alias of aliases) expanded.add(normalizeCategoryToken(alias));
    }
  }
  return expanded;
}

function categoriesMatch(resourceCats: readonly string[], filterSet: ReadonlySet<string>): boolean {
  if (filterSet.size === 0) return true;
  for (const c of resourceCats) {
    const norm = normalizeCategoryToken(c);
    if (filterSet.has(norm)) return true;
    const aliases = CATEGORY_CANONICAL_ALIASES[norm];
    if (aliases && aliases.some((a) => filterSet.has(normalizeCategoryToken(a)))) {
      return true;
    }
  }
  return false;
}

// ============================================================================
// Common Pedagogical Resource Pool Builder (zero file duplication)
// ============================================================================

const LETTER_BY_CHAR = new Map<string, ArabicLetter>(
  ARABIC_LETTERS.map((l) => [l.letter, l])
);

function inferWordLetterIds(arabicText: string): string[] {
  const baseChars = extractBaseArabicLetters(arabicText);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const ch of baseChars) {
    const match = LETTER_BY_CHAR.get(ch);
    if (match && !seen.has(match.id)) {
      seen.add(match.id);
      out.push(match.id);
    }
  }
  for (const l of ARABIC_LETTERS) {
    if (!seen.has(l.id) && wordContainsTargetLetter(arabicText, l.letter)) {
      seen.add(l.id);
      out.push(l.id);
    }
  }
  return out;
}

export interface CommonPedagogicalLibrary {
  readonly languageId: string;
  readonly byId: ReadonlyMap<string, PedagogicalResource>;
  readonly allResources: readonly PedagogicalResource[];
  readonly letters: readonly PedagogicalResource[];
  readonly syllables: readonly PedagogicalResource[];
  readonly words: readonly PedagogicalResource[];
  readonly numbers: readonly PedagogicalResource[];
  readonly sentences: readonly PedagogicalResource[];
  readonly variants: readonly PedagogicalResource[];
  readonly additionalWords: readonly PedagogicalResource[];
  readonly slateIdToLexicalId: ReadonlyMap<string, string>;
  readonly animalIdToLexicalId: ReadonlyMap<string, string>;
}

const libraryCache = new WeakMap<CurriculumResourceBundle, CommonPedagogicalLibrary>();

/**
 * Projects all loaded static resources for a curriculum into the unified
 * level-independent `CommonPedagogicalLibrary` without duplicating media or data.
 */
export function buildCommonPedagogicalLibrary(
  resources: CurriculumResourceBundle,
  languageId = 'ar'
): CommonPedagogicalLibrary {
  const cached = libraryCache.get(resources);
  if (cached && cached.languageId === languageId) {
    return cached;
  }

  const byId = new Map<string, PedagogicalResource>();
  const letters: PedagogicalResource[] = [];
  const syllables: PedagogicalResource[] = [];
  const words: PedagogicalResource[] = [];
  const numbers: PedagogicalResource[] = [];
  const sentences: PedagogicalResource[] = [];
  const variants: PedagogicalResource[] = [];
  const additionalWords: PedagogicalResource[] = [];
  const hasAudio = (key: string) => Boolean(resolveStaticResourceAudio([key], resources));

  const slateIdsByLexicalId = new Map<string, Set<string>>();
  const slateIdToLexicalId = new Map<string, string>();
  for (const s of resources.completeSlateBank) {
    const lexId = s.lexicalId || buildLexicalId(normalizeAudioText(s.arabicWord));
    slateIdToLexicalId.set(s.id, lexId);
    let set = slateIdsByLexicalId.get(lexId);
    if (!set) {
      set = new Set<string>();
      slateIdsByLexicalId.set(lexId, set);
    }
    set.add(s.id);
  }

  const animalIdsByLexicalId = new Map<string, Set<string>>();
  const animalIdToLexicalId = new Map<string, string>();
  for (const a of ANIMAL_DRAWING_BANK) {
    const lexId = buildLexicalId(normalizeAudioText(a.arabicWord));
    animalIdToLexicalId.set(a.id, lexId);
    let set = animalIdsByLexicalId.get(lexId);
    if (!set) {
      set = new Set<string>();
      animalIdsByLexicalId.set(lexId, set);
    }
    set.add(a.id);
  }

  // 1. Letters (28) + derived Syllables (28 * 3 short vowels)
  for (const l of ARABIC_LETTERS) {
    const letterKey = buildArabicAudioKey('letter', l.arabicName);
    const letterRes: PedagogicalResource = {
      id: l.id,
      contentType: 'letter',
      languageId,
      text: l.letter,
      vocalizedText: l.arabicName,
      translationFr: l.nameFr,
      translit: l.phonetic,
      categories: ['alphabet', `chapter-${l.chapter}`],
      letterIds: [l.id],
      baseLetterCount: 1,
      visual: { type: 'story', id: l.illustrationId },
      audioKeys: [letterKey],
      hasStaticAudio: hasAudio(letterKey),
      hasVisual: true,
    };
    byId.set(letterRes.id, letterRes);
    letters.push(letterRes);
    for (const position of ['initial', 'medial', 'final'] as const) {
      const form = l.forms[position];
      if (form === l.letter) continue;
      variants.push({
        ...letterRes,
        id: 'form:' + l.id + ':' + position,
        text: form,
        categories: [...letterRes.categories, 'contextual-forms', position],
      });
    }

    const vowelPairs: Array<['fatha' | 'kasra' | 'damma', string, string]> = [
      ['fatha', l.vowels.fatha, 'a'],
      ['kasra', l.vowels.kasra, 'i'],
      ['damma', l.vowels.damma, 'ou'],
    ];
    for (const [vName, vGlyph, vSound] of vowelPairs) {
      const sylId = `syl:${l.id}:${vName}`;
      const vowelKey = buildArabicAudioKey('vowel', vGlyph);
      const sylRes: PedagogicalResource = {
        id: sylId,
        contentType: 'syllable',
        languageId,
        text: vGlyph,
        vocalizedText: vGlyph,
        translationFr: `${l.nameFr} [${vSound}]`,
        translit: `${l.phonetic}${vSound}`,
        categories: ['syllables', vName, `chapter-${l.chapter}`],
        letterIds: [l.id],
        baseLetterCount: 1,
        audioKeys: [vowelKey],
        hasStaticAudio: hasAudio(vowelKey),
        hasVisual: false,
      };
      byId.set(sylRes.id, sylRes);
      syllables.push(sylRes);
      if (l.id !== 'alif') {
        const longVowel = vName === 'fatha' ? 'ا' : vName === 'kasra' ? 'ي' : 'و';
        const text = vGlyph + longVowel;
        const key = buildArabicAudioKey('vowel', text);
        variants.push({
          ...sylRes,
          id: sylId + ':long',
          text,
          vocalizedText: text,
          translationFr: undefined,
          translit: undefined,
          categories: [...sylRes.categories, 'long-vowels'],
          baseLetterCount: 2,
          audioKeys: [key],
          hasStaticAudio: hasAudio(key),
        });
      }
    }
  }

  for (const variant of variants) byId.set(variant.id, variant);

  // 2. Words (unified static complete words + slate items + animal drawing models indexed by exact vocalized `lex_...` ID)
  const wordByLexId = new Map<string, AlifWordEntry>();
  for (const w of resources.completeStaticWords) {
    const lexId = buildLexicalId(normalizeAudioText(w.arabicWord));
    if (!wordByLexId.has(lexId)) {
      wordByLexId.set(lexId, w);
    }
  }
  // Ensure slate items and animal drawing items with complete entries are also represented if not already in staticWords
  for (const s of resources.completeSlateBank) {
    const lexId = s.lexicalId || buildLexicalId(normalizeAudioText(s.arabicWord));
    if (!wordByLexId.has(lexId)) {
      wordByLexId.set(lexId, {
        id: s.id,
        arabicWord: s.arabicWord,
        french: s.french,
        translit: s.translit,
        visual: s.visual,
        source: 'mp3',
      });
    }
  }

  function projectWord(lexId: string, text: string, word?: AlifWordEntry): PedagogicalResource {
    const catEntry = resources.lexicalCatalog.getById(lexId);
    const visual = word?.visual ?? resources.lexicalCatalog.getVisualsForEntry(lexId)[0]?.visual;
    const baseLetters = extractBaseArabicLetters(text);
    const audioKey = buildArabicAudioKey('word', text);
    const categories = new Set<string>(resources.semanticDomainsByLexicalId.get(lexId) ?? []);
    if (catEntry) {
      for (const occ of resources.lexicalCatalog.getOccurrencesForEntry(lexId)) {
        if (occ.category) categories.add(occ.category);
        if (occ.sourceBank === 'animal-drawing') {
          categories.add('animals');
          categories.add('livingWorld');
        }
      }
    }
    const slateIds = Array.from(slateIdsByLexicalId.get(lexId) ?? []);
    const animalIds = Array.from(animalIdsByLexicalId.get(lexId) ?? []);
    return {
      id: lexId,
      contentType: 'word',
      languageId,
      text,
      vocalizedText: text,
      translationFr: word?.french || catEntry?.translationFr,
      translit: word?.translit || catEntry?.translit,
      categories: Array.from(categories),
      letterIds: inferWordLetterIds(text),
      baseLetterCount: baseLetters.length,
      visual,
      audioKeys: [audioKey],
      hasStaticAudio: hasAudio(audioKey),
      hasVisual: Boolean(visual),
      historicalIds: catEntry?.historicalIds ?? (word ? [word.id] : []),
      ...(slateIds.length > 0 ? { slateItemIds: slateIds } : {}),
      ...(animalIds.length > 0 ? { animalModelIds: animalIds } : {}),
    };
  }

  for (const [lexId, word] of wordByLexId) {
    const resource = projectWord(lexId, word.arabicWord, word);
    byId.set(lexId, resource);
    words.push(resource);
  }

  // Writing and speaking can use lexical words independently of their illustration or audio.
  for (const entry of resources.lexicalCatalog.getAll()) {
    if (byId.has(entry.id) || /\s/.test(entry.arabicText)) continue;
    const resource = projectWord(entry.id, entry.arabicText);
    byId.set(entry.id, resource);
    additionalWords.push(resource);
  }

  // 3. Numbers (0..100 baseline: 0..20 static MP3 + 21..100 deterministic names)
  for (let v = 0; v <= 100; v += 1) {
    const num = getArabicNumberItem(v);
    const numId = `num:${num.value}`;
    const numRes: PedagogicalResource = {
      id: numId,
      contentType: 'number',
      languageId,
      text: num.arabicName,
      vocalizedText: num.arabicName,
      translationFr: num.display,
      categories: ['numbers', num.value <= 10 ? '0-10' : num.value <= 20 ? '11-20' : '21-100'],
      letterIds: [],
      audioKeys: [`ar:number:${num.value}`],
      hasStaticAudio: num.value <= 20 || hasAudio(`ar:number:${num.value}`),
      hasVisual: true,
      numberValue: num.value,
    };
    byId.set(numId, numRes);
    numbers.push(numRes);
  }

  // 4. Sentences (declared via optional `sentencePackRefs`)
  for (const sent of resources.sentenceItems) {
    const sentRes: PedagogicalResource = {
      id: sent.id,
      contentType: 'sentence',
      languageId,
      text: sent.arabicText,
      vocalizedText: sent.arabicText,
      translationFr: sent.translationFr,
      translit: sent.translit,
      categories: sent.categories,
      letterIds: sent.letterIds.length > 0 ? sent.letterIds : inferWordLetterIds(sent.arabicText),
      baseLetterCount: extractBaseArabicLetters(sent.arabicText).length,
      ...(sent.visual ? { visual: sent.visual } : {}),
      audioKeys: [sent.audioKey],
      hasStaticAudio: sent.hasStaticAudio && hasAudio(sent.audioKey),
      hasVisual: Boolean(sent.visual),
    };
    byId.set(sent.id, sentRes);
    sentences.push(sentRes);
  }

  const allResources: PedagogicalResource[] = [
    ...letters,
    ...syllables,
    ...words,
    ...numbers,
    ...sentences,
  ];

  const lib: CommonPedagogicalLibrary = {
    languageId,
    byId,
    allResources,
    letters,
    syllables,
    words,
    numbers,
    sentences,
    variants,
    additionalWords,
    slateIdToLexicalId,
    animalIdToLexicalId,
  };
  libraryCache.set(resources, lib);
  return lib;
}

// ============================================================================
// ResourceSet Resolution & Strict Compatibility Validation
// ============================================================================

export interface ResolvedResourceSet {
  readonly definition: ResourceSetDefinition;
  readonly items: readonly PedagogicalResource[];
  readonly itemIds: readonly string[];
  readonly lexicalIds: readonly string[];
  readonly letterIds: readonly string[];
  readonly slateIds: readonly string[];
  readonly animalModelIds: readonly string[];
  readonly numberValues: readonly number[];
  readonly unresolvedItemIds: readonly string[];
  readonly includeDynamic: boolean;
  readonly consumesDynamicCache: boolean;
}

function resolveCanonicalResourceIdToken(
  token: string,
  library: CommonPedagogicalLibrary,
  resources: CurriculumResourceBundle
): string | null {
  if (library.byId.has(token)) return token;
  const fromSlate = library.slateIdToLexicalId.get(token);
  if (fromSlate && library.byId.has(fromSlate)) return fromSlate;
  const fromAnimal = library.animalIdToLexicalId.get(token);
  if (fromAnimal && library.byId.has(fromAnimal)) return fromAnimal;

  const catEntry =
    resources.lexicalCatalog.getById(token) ??
    resources.lexicalCatalog.getByHistoricalId(token) ??
    resources.lexicalCatalog.getByVocalizedText(token);
  if (catEntry && library.byId.has(catEntry.id)) return catEntry.id;

  return null;
}

export function resolveResourceSet(
  definition: ResourceSetDefinition,
  resources: CurriculumResourceBundle,
  languageId = 'ar',
  options?: { includeAdditionalWords?: boolean }
): ResolvedResourceSet {
  const library = buildCommonPedagogicalLibrary(resources, languageId);

  let pool: readonly PedagogicalResource[];
  if (definition.contentType === 'letter') pool = library.letters;
  else if (definition.contentType === 'syllable') pool = library.syllables;
  else if (definition.contentType === 'word') {
    pool = options?.includeAdditionalWords ? [...library.words, ...library.additionalWords] : library.words;
  }
  else if (definition.contentType === 'number') pool = library.numbers;
  else if (definition.contentType === 'sentence') pool = library.sentences;
  else if (definition.contentType === 'text') pool = [];
  else pool = library.allResources;

  const unresolvedItemIds: string[] = [];
  const selectsVariants = definition.itemIds?.length || definition.categories?.some(
    (category) => ['contextual-forms', 'long-vowels'].includes(normalizeCategoryToken(category))
  );
  let filtered = selectsVariants
    ? [...pool, ...library.variants.filter((item) => !definition.contentType || item.contentType === definition.contentType)]
    : [...pool];

  if (definition.itemIds && definition.itemIds.length > 0) {
    const allowedCanonicalIds = new Set<string>();
    for (const rawToken of definition.itemIds) {
      const resolvedId = resolveCanonicalResourceIdToken(rawToken, library, resources);
      if (resolvedId) {
        allowedCanonicalIds.add(resolvedId);
      } else {
        unresolvedItemIds.push(rawToken);
      }
    }
    filtered = filtered.filter((res) => allowedCanonicalIds.has(res.id));
  }

  if (definition.categories && definition.categories.length > 0) {
    const catFilter = expandCategoryFilterSet(definition.categories);
    filtered = filtered.filter((res) => categoriesMatch(res.categories, catFilter));
  }

  if (definition.letterIds && definition.letterIds.length > 0) {
    const letterSet = new Set(definition.letterIds);
    filtered = filtered.filter((res) => res.letterIds.some((lid) => letterSet.has(lid)));
  }

  if (typeof definition.minWordLetters === 'number') {
    filtered = filtered.filter(
      (res) =>
        res.contentType !== 'word' ||
        (typeof res.baseLetterCount === 'number' && res.baseLetterCount >= definition.minWordLetters!)
    );
  }

  if (typeof definition.maxWordLetters === 'number') {
    filtered = filtered.filter(
      (res) =>
        res.contentType !== 'word' ||
        (typeof res.baseLetterCount === 'number' && res.baseLetterCount <= definition.maxWordLetters!)
    );
  }

  if (definition.requireAudio === true) {
    filtered = filtered.filter((res) => res.hasStaticAudio);
  }
  if (definition.requireVisual === true) {
    filtered = filtered.filter((res) => res.hasVisual);
  }

  const itemIds: string[] = [];
  const lexicalIds: string[] = [];
  const letterIdSet = new Set<string>();
  const slateIdSet = new Set<string>();
  const animalIdSet = new Set<string>();
  const numberValues: number[] = [];

  for (const res of filtered) {
    itemIds.push(res.id);
    if (res.contentType === 'word') {
      lexicalIds.push(res.id);
    }
    for (const lid of res.letterIds) {
      letterIdSet.add(lid);
    }
    if (res.slateItemIds) {
      for (const sid of res.slateItemIds) slateIdSet.add(sid);
    }
    if (res.animalModelIds) {
      for (const aid of res.animalModelIds) animalIdSet.add(aid);
    }
    if (typeof res.numberValue === 'number') {
      numberValues.push(res.numberValue);
    }
  }

  const includeDynamic = definition.dynamicPolicy?.includeDynamic ?? true;
  const consumesDynamicCache =
    includeDynamic && (definition.dynamicPolicy?.consumesDynamicCache ?? true);

  return {
    definition,
    items: filtered,
    itemIds,
    lexicalIds,
    letterIds: Array.from(letterIdSet),
    slateIds: Array.from(slateIdSet),
    animalModelIds: Array.from(animalIdSet),
    numberValues,
    unresolvedItemIds,
    includeDynamic,
    consumesDynamicCache,
  };
}

export function resolveStaticResourceAudio(
  keys: readonly string[],
  resources: CurriculumResourceBundle
): string | undefined {
  for (const key of keys) {
    const path = resolveManifestEntryPath(resources.effectiveManifest?.entries[key]);
    if (path && isValidStaticAudioPath(path) && (resources.verifyStaticAudioFile?.(path) ?? true)) return path;
  }
  return undefined;
}

export function resolveActivityResourceSetId(activity: ActivityConfig): string | undefined {
  if (typeof activity.resourceSetId === 'string' && activity.resourceSetId.trim().length > 0) {
    return activity.resourceSetId.trim();
  }
  const paramVal = activity.params?.resourceSetId;
  if (typeof paramVal === 'string' && paramVal.trim().length > 0) {
    return paramVal.trim();
  }
  return undefined;
}

export type ResourceCompatibilityIssueCode =
  | 'UNKNOWN_RESOURCE_SET_ID'
  | 'INCOMPATIBLE_RESOURCE_CONTENT_TYPE'
  | 'UNSUPPORTED_RESOURCE_FILTER'
  | 'EMPTY_RESOURCE_SET'
  | 'UNSUPPORTED_EXERCISE_TYPE';

export interface ResourceCompatibilityIssue {
  readonly code: ResourceCompatibilityIssueCode;
  readonly path: string;
  readonly message: string;
}

/**
 * Validates strictly that an activity's `resourceSetId` and/or `exerciseType` are compatible
 * with the resolved `(toolId, mode)` engine capabilities. Zero silent fallback.
 */
export function validateActivityResourceCompatibility(
  activity: ActivityConfig,
  curriculum: ValidatedCurriculum,
  resources: CurriculumResourceBundle
): {
  readonly valid: boolean;
  readonly issues: readonly ResourceCompatibilityIssue[];
  readonly resolvedSet: ResolvedResourceSet | null;
} {
  const binding = normalizeActivityToolBinding(activity);
  if (!binding.valid) {
    return { valid: true, issues: [], resolvedSet: null };
  }

  const compat = getToolContentCompatibility(binding.toolId, binding.mode);
  const isPractice = binding.mode === 'practice';
  const issues: ResourceCompatibilityIssue[] = [];

  if (activity.exerciseType !== undefined) {
    const supportedExercises = compat?.implementedExerciseTypes ?? [];
    if (!supportedExercises.includes(activity.exerciseType)) {
      issues.push({
        code: 'UNSUPPORTED_EXERCISE_TYPE',
        path: `$.activities[${activity.id}].exerciseType`,
        message: `Le type d'exercice "${activity.exerciseType}" n'est pas implémenté pour (${binding.toolId}, ${binding.mode}). Implémentés : ${supportedExercises.join(', ') || 'aucun'}.`,
      });
    }
  }

  const rsId = resolveActivityResourceSetId(activity);
  if (isPractice && !activity.exerciseType) {
    issues.push({
      code: 'UNSUPPORTED_EXERCISE_TYPE',
      path: 'exerciseType',
      message: 'Le mode practice exige un type d’exercice explicite.',
    });
  }
  if (isPractice && !rsId) {
    issues.push({ code: 'UNKNOWN_RESOURCE_SET_ID', path: 'resourceSetId', message: 'Le mode practice exige un lot de ressources.' });
  }
  if (!rsId) {
    return { valid: issues.length === 0, issues, resolvedSet: null };
  }

  const def = curriculum.resourceSets?.find((r) => r.id === rsId) ?? null;
  if (!def) {
    issues.push({
      code: 'UNKNOWN_RESOURCE_SET_ID',
      path: `$.activities[${activity.id}].resourceSetId`,
      message: `Lot de ressources "${rsId}" introuvable dans curriculum.resourceSets.`,
    });
    return { valid: false, issues, resolvedSet: null };
  }

  const supportedContent = (activity.exerciseType && compat?.contentTypesByExercise?.[activity.exerciseType]) || compat?.supportedContentTypes;
  if (supportedContent && ((isPractice && !def.contentType) || (def.contentType && !supportedContent.includes(def.contentType)))) {
    issues.push({
      code: 'INCOMPATIBLE_RESOURCE_CONTENT_TYPE',
      path: `$.activities[${activity.id}].resourceSetId`,
      message: `L'outil (${binding.toolId}, ${binding.mode}) ne supporte pas le type de contenu "${def.contentType}" du lot "${rsId}" (supportés : ${supportedContent.join(', ')}).`,
    });
    return { valid: false, issues, resolvedSet: null };
  }

  // Check declared filters against tool filter capabilities
  if (compat) {
    const supportedFilterSet = new Set<ResourceSetFilterKey>(compat.supportedFilters);
    if (isPractice && (def.dynamicPolicy?.includeDynamic || def.dynamicPolicy?.consumesDynamicCache)) {
      issues.push({ code: 'UNSUPPORTED_RESOURCE_FILTER', path: 'dynamicPolicy', message: 'La pratique utilise le catalogue statique.' });
    }
    if (def.categories && def.categories.length > 0 && !supportedFilterSet.has('categories')) {
      issues.push({
        code: 'UNSUPPORTED_RESOURCE_FILTER',
        path: `$.resourceSets[${rsId}].categories`,
        message: `Le filtre "categories" du lot "${rsId}" n'est pas supporté par (${binding.toolId}, ${binding.mode}).`,
      });
    }
    if (
      (def.minWordLetters !== undefined || def.maxWordLetters !== undefined) &&
      !supportedFilterSet.has('minWordLetters')
    ) {
      issues.push({
        code: 'UNSUPPORTED_RESOURCE_FILTER',
        path: `$.resourceSets[${rsId}]`,
        message: `Les bornes de longueur de mot du lot "${rsId}" ne sont pas supportées par (${binding.toolId}, ${binding.mode}).`,
      });
    }
  }

  // Structural validation runs before the base manifest is available. The running tool and CLI
  // apply the audio filter once they have that manifest.
  const resourceSet: ResourceSetDefinition = {
    ...def,
    ...(!resources.hasBaseAudioManifest && { requireAudio: false }),
    ...(isPractice && { dynamicPolicy: { includeDynamic: false } }),
  };
  const resolvedSet = resolveResourceSet(
    resourceSet,
    resources,
    curriculum.metadata.languageId ?? 'ar',
    { includeAdditionalWords: isPractice }
  );

  if (resolvedSet.unresolvedItemIds.length > 0) {
    issues.push({
      code: 'EMPTY_RESOURCE_SET',
      path: `$.resourceSets[${rsId}].itemIds`,
      message: `Identifiant(s) inconnu(s) dans le lot "${rsId}" : ${resolvedSet.unresolvedItemIds.join(', ')}.`,
    });
  }

  // Tool-specific non-empty usability checks (zero silent fallback)
  if (resolvedSet.items.length === 0) {
    issues.push({
      code: 'EMPTY_RESOURCE_SET',
      path: `$.activities[${activity.id}].resourceSetId`,
      message: `Le lot de ressources "${rsId}" ne résout aucun élément éligible pour "${activity.id}".`,
    });
  } else if (binding.toolId === 'writing-slate' && binding.mode === 'word-gap-trace') {
    if (resolvedSet.slateIds.length === 0) {
      issues.push({
        code: 'EMPTY_RESOURCE_SET',
        path: `$.activities[${activity.id}].resourceSetId`,
        message: `Le lot "${rsId}" ne contient aucun mot compatible avec l'ardoise à trou (word-gap-trace).`,
      });
    }
  } else if (
    (binding.toolId === 'tile-assembly' || binding.toolId === 'pair-matching') &&
    resolvedSet.lexicalIds.length === 0
  ) {
    issues.push({
      code: 'EMPTY_RESOURCE_SET',
      path: `$.activities[${activity.id}].resourceSetId`,
      message: `Le lot "${rsId}" ne contient aucun mot vocalisé exploitable pour "${activity.id}".`,
    });
  } else if (
    (binding.toolId === 'sequence-ordering' ||
      (binding.toolId === 'pronunciation-studio' && binding.mode === 'letter') ||
      (binding.toolId === 'writing-slate' && binding.mode === 'isolated-trace')) &&
    resolvedSet.letterIds.length === 0
  ) {
    issues.push({
      code: 'EMPTY_RESOURCE_SET',
      path: `$.activities[${activity.id}].resourceSetId`,
      message: `Le lot "${rsId}" ne résout aucune lettre exploitable pour "${activity.id}".`,
    });
  } else if (
    binding.toolId === 'creative-canvas' &&
    def.categories?.some((c) => ['animals', 'animaux', 'livingworld'].includes(normalizeCategoryToken(c))) &&
    resolvedSet.animalModelIds.length === 0
  ) {
    issues.push({
      code: 'EMPTY_RESOURCE_SET',
      path: `$.activities[${activity.id}].resourceSetId`,
      message: `Le lot "${rsId}" ciblant les animaux ne contient aucun modèle animalier dessinnable.`,
    });
  }

  return {
    valid: issues.length === 0,
    issues,
    resolvedSet,
  };
}

/**
 * Helper to intersect two optional ID allowlists cleanly (`null` means unrestricted).
 */
export function intersectOptionalIdLists(
  a: readonly string[] | null,
  b: readonly string[] | null
): string[] | null {
  if (a === null) return b ? [...b] : null;
  if (b === null) return [...a];
  const setB = new Set(b);
  return a.filter((id) => setB.has(id));
}

export function resolveCommonResourceCanonicalId(
  rawId: string,
  resources: CurriculumResourceBundle
): string {
  const library = buildCommonPedagogicalLibrary(resources);
  const direct = resolveCanonicalResourceIdToken(rawId, library, resources);
  if (direct) return direct;
  // If rawId is a normalized Arabic word string, compute lexical ID
  if (/[\u0600-\u06FF]/.test(rawId)) {
    return buildLexicalId(normalizeAudioText(rawId));
  }
  return rawId.trim() || normalizeArabicKey(rawId);
}

export type { CurriculumSentenceItem, CurriculumSlateWordItem };

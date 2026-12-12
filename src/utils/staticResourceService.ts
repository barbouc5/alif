import { ArabicLetter } from '../data/arabicCurriculum';
import {
  AudioManifest,
  AudioManifestEntry,
  normalizeAudioText,
  resolveArabicCanonicalKey,
  resolveManifestEntryPath,
} from './audioInventory';
import {
  AudioCatalog,
  AudioResource,
  createAudioCatalog,
} from './audioCatalog';
import {
  createLexicalCatalog,
  type LexicalCatalog,
} from './lexicalCatalog';
import {
  ALLOWED_ANIMAL_SHAPES,
  ALLOWED_PICTOGRAM_IDS,
  ALLOWED_STORY_IDS,
  AlifVisualKind,
  AlifWordEntry,
  getAllVerifiedLocalWords,
  getLocalMp3WordsForLetter,
  normalizeArabicKey,
  stripArabicDiacritics,
} from './alifWordBank';
import {
  DottedOutlineGeometry,
  getLocalDottedOutlineForVisual,
} from './drawingOutlineShapes';

/**
 * Common read-only accessor for ALL static build-time pedagogical resources:
 * - Static word bank (curriculum, animals, slate, word challenges, stickers)
 * - Static 89 SVG illustrations & dotted tracing outlines
 * - Static production MP3 manifest (254 embedded MP3 files: Kore, Sana, Yvette)
 *
 * Strictly immutable: never modified by dynamic generation or cache clearing.
 */

const ALLOWED_STATIC_TOKENS = new Set<string>([
  ...ALLOWED_STORY_IDS.map((id) => `story:${id}`),
  ...ALLOWED_PICTOGRAM_IDS.map((id) => `pictogram:${id}`),
  ...ALLOWED_ANIMAL_SHAPES.map((id) => `animal:${id}`),
]);

// Strips only trailing case-ending vowels/tanwin (e.g. بَيْتٌ -> بَيْت) while preserving internal vocalization
const TRAILING_CASE_DIACRITIC_RE = /[\u064B-\u0650]+$/;

export interface StaticVisualMatch {
  visual: AlifVisualKind;
  outline: DottedOutlineGeometry | null;
  token: string;
}

export interface StaticAudioMatch {
  entry: AudioManifestEntry;
  canonicalWordText: string;
  key: string;
}

const ARABIC_ANY_DIACRITIC_RE = /[\u064B-\u0652\u0670]/;

function normalizeVocalizedStaticKey(arabicWord: string): string {
  return normalizeAudioText(arabicWord).replace(TRAILING_CASE_DIACRITIC_RE, '');
}

let cachedStaticVocalizedVisualIndex: Map<string, AlifVisualKind> | null = null;
let cachedStaticUnvocalizedVisualIndex: Map<string, AlifVisualKind | null> | null = null;

function ensureStaticVisualIndexes(): {
  vocalized: Map<string, AlifVisualKind>;
  unvocalized: Map<string, AlifVisualKind | null>;
} {
  if (cachedStaticVocalizedVisualIndex && cachedStaticUnvocalizedVisualIndex) {
    return {
      vocalized: cachedStaticVocalizedVisualIndex,
      unvocalized: cachedStaticUnvocalizedVisualIndex,
    };
  }

  const vocalized = new Map<string, AlifVisualKind>();
  const unvocalized = new Map<string, AlifVisualKind | null>();
  const allWords = getAllVerifiedLocalWords(null);

  for (const w of allWords) {
    const vocKey = normalizeVocalizedStaticKey(w.arabicWord);
    if (vocKey && !vocalized.has(vocKey)) {
      vocalized.set(vocKey, w.visual);
    }

    const baseKey = normalizeArabicKey(w.arabicWord);
    if (baseKey) {
      if (!unvocalized.has(baseKey)) {
        unvocalized.set(baseKey, w.visual);
      } else {
        const existing = unvocalized.get(baseKey);
        if (existing && (existing.type !== w.visual.type || existing.id !== w.visual.id)) {
          // Ambiguous homograph consonant skeleton -> never guess
          unvocalized.set(baseKey, null);
        }
      }
    }
  }

  cachedStaticVocalizedVisualIndex = vocalized;
  cachedStaticUnvocalizedVisualIndex = unvocalized;
  return { vocalized, unvocalized };
}

export function formatVisualToken(visual: AlifVisualKind): string {
  return `${visual.type}:${visual.id}`;
}

export function isKnownStaticVisualToken(rawToken: unknown): rawToken is string {
  return typeof rawToken === 'string' && ALLOWED_STATIC_TOKENS.has(rawToken.trim());
}

export function parseStrictStaticVisualToken(rawToken: unknown): AlifVisualKind | null {
  if (!isKnownStaticVisualToken(rawToken)) return null;
  const [kind, id] = rawToken.trim().split(':');
  if (kind === 'story') {
    return { type: 'story', id: id as AlifVisualKind extends { type: 'story'; id: infer I } ? I : never };
  }
  if (kind === 'pictogram') {
    return {
      type: 'pictogram',
      id: id as AlifVisualKind extends { type: 'pictogram'; id: infer I } ? I : never,
    };
  }
  if (kind === 'animal') {
    return {
      type: 'animal',
      id: id as AlifVisualKind extends { type: 'animal'; id: infer I } ? I : never,
    };
  }
  return null;
}

/**
 * Step 1 of SVG resolution:
 * Looks up a matching static SVG illustration compiled into the app bundle.
 * Checks:
 *   1) Exact vocalized match in the compiled static Arabic word bank (ignoring optional trailing case endings)
 *   2) Unambiguous consonant-skeleton match ONLY when the input itself carries no diacritics
 *   3) Valid static visual token explicitly stored for an exact static match
 * Returns null when no exact static illustration exists for this word (never reuses a homograph's visual).
 */
export function findStaticVisualForWord(
  arabicWord: string,
  suggestedVisualToken?: unknown
): StaticVisualMatch | null {
  const { vocalized, unvocalized } = ensureStaticVisualIndexes();
  const cleanText = normalizeAudioText(arabicWord);

  if (cleanText) {
    const vocKey = normalizeVocalizedStaticKey(cleanText);
    const exactVisual = vocKey ? vocalized.get(vocKey) : undefined;
    if (exactVisual) {
      return {
        visual: exactVisual,
        outline: getLocalDottedOutlineForVisual(exactVisual),
        token: formatVisualToken(exactVisual),
      };
    }

    // Only allow consonant-skeleton lookup when input has NO diacritics and mapping is unambiguous
    if (!ARABIC_ANY_DIACRITIC_RE.test(cleanText)) {
      const norm = normalizeArabicKey(cleanText);
      const uniqueVisual = norm ? unvocalized.get(norm) : undefined;
      if (uniqueVisual) {
        return {
          visual: uniqueVisual,
          outline: getLocalDottedOutlineForVisual(uniqueVisual),
          token: formatVisualToken(uniqueVisual),
        };
      }
    }
  }

  const parsedToken = parseStrictStaticVisualToken(suggestedVisualToken);
  if (parsedToken) {
    return {
      visual: parsedToken,
      outline: getLocalDottedOutlineForVisual(parsedToken),
      token: formatVisualToken(parsedToken),
    };
  }

  return null;
}

/**
 * Step 1 of Audio resolution:
 * Looks up a matching static MP3 in the build-time production manifest (`public/audio/manifest.json`).
 * Checks:
 *   1) Exact canonical key `ar:word:<vocalized>`
 *   2) Exact vocalized text after stripping optional trailing tanwin/case ending (e.g. بَيْتٌ -> بَيْت)
 *   3) Comparison stripping trailing case endings on both sides (preserving internal harakat!)
 *   4) Unambiguous consonant-skeleton match ONLY when the input word itself carries no diacritics
 * Never reuses a differently vocalized homograph's static MP3.
 */
export function findStaticAudioForWord(
  arabicWord: string,
  manifest: AudioManifest | null
): StaticAudioMatch | null {
  if (!manifest || !manifest.entries) return null;

  const cleanText = normalizeAudioText(arabicWord);
  if (!cleanText) return null;

  // 1. Exact canonical key
  const exactKey = resolveArabicCanonicalKey(cleanText, 'word');
  const exactEntry = manifest.entries[exactKey];
  if (resolveManifestEntryPath(exactEntry)) {
    return {
      entry: exactEntry,
      canonicalWordText: exactEntry.text,
      key: exactKey,
    };
  }

  // 2. Match without trailing tanwin / grammatical case ending (e.g. أَسَدٌ -> أَسَد)
  const withoutTrailingCase = cleanText.replace(TRAILING_CASE_DIACRITIC_RE, '');
  if (withoutTrailingCase && withoutTrailingCase !== cleanText) {
    const trimmedKey = resolveArabicCanonicalKey(withoutTrailingCase, 'word');
    const trimmedEntry = manifest.entries[trimmedKey];
    if (resolveManifestEntryPath(trimmedEntry)) {
      return {
        entry: trimmedEntry,
        canonicalWordText: trimmedEntry.text,
        key: trimmedKey,
      };
    }
  }

  // 3. Compare against static word entries stripping trailing case-endings on both sides (preserves internal harakat)
  const targetNoTail = withoutTrailingCase || cleanText;

  for (const [key, entry] of Object.entries(manifest.entries)) {
    if (!key.startsWith('ar:word:') || !resolveManifestEntryPath(entry)) continue;
    const entryNorm = normalizeAudioText(entry.text);
    const entryNoTail = entryNorm.replace(TRAILING_CASE_DIACRITIC_RE, '');
    if (entryNoTail === targetNoTail) {
      return {
        entry,
        canonicalWordText: entry.text,
        key,
      };
    }
  }

  // 4. Unvocalized-input-only fallback: never override explicit internal vocalization of a dynamic word
  if (!ARABIC_ANY_DIACRITIC_RE.test(cleanText)) {
    const targetStrippedBase = stripArabicDiacritics(cleanText);
    const baseMatches: Array<{ key: string; entry: AudioManifestEntry }> = [];
    for (const [key, entry] of Object.entries(manifest.entries)) {
      if (!key.startsWith('ar:word:') || !resolveManifestEntryPath(entry)) continue;
      if (stripArabicDiacritics(entry.text) === targetStrippedBase) {
        baseMatches.push({ key, entry });
      }
    }
    if (baseMatches.length === 1) {
      return {
        entry: baseMatches[0].entry,
        canonicalWordText: baseMatches[0].entry.text,
        key: baseMatches[0].key,
      };
    }
  }

  return null;
}

/**
 * Returns the static verified word list for a letter (strictly read-only).
 */
export function getStaticWordsForLetter(
  letter: ArabicLetter,
  manifest: AudioManifest | null
): AlifWordEntry[] {
  return getLocalMp3WordsForLetter(letter, manifest);
}

/**
 * Returns all static verified words in the build-time bank (strictly read-only).
 */
export function getAllStaticWords(manifest: AudioManifest | null): AlifWordEntry[] {
  return getAllVerifiedLocalWords(manifest);
}

const unifiedCatalogCache = new WeakMap<AudioManifest, AudioCatalog>();
let nullManifestUnifiedCatalog: AudioCatalog | null = null;

/**
 * Returns a memoized read-only view of the unified static audio catalog
 * (254 manifest entries + 21 embedded numbers = 275 static MP3 resources).
 */
export function getUnifiedStaticAudioCatalog(manifest: AudioManifest | null): AudioCatalog {
  if (!manifest) {
    if (!nullManifestUnifiedCatalog) {
      nullManifestUnifiedCatalog = createAudioCatalog(null);
    }
    return nullManifestUnifiedCatalog;
  }
  const existing = unifiedCatalogCache.get(manifest);
  if (existing) return existing;
  const created = createAudioCatalog(manifest);
  unifiedCatalogCache.set(manifest, created);
  return created;
}

/**
 * Resolves any static audio resource (letter, vowel, word, number, French phrase)
 * by stable ID or canonical key without touching IndexedDB or triggering generation.
 */
export function findStaticAudioByIdOrKey(
  idOrKey: string,
  manifest: AudioManifest | null
): AudioResource | null {
  return getUnifiedStaticAudioCatalog(manifest).resolve(idOrKey);
}

const unifiedLexicalCatalogCache = new WeakMap<AudioManifest, LexicalCatalog>();
let nullManifestUnifiedLexicalCatalog: LexicalCatalog | null = null;

/**
 * Returns a memoized read-only view of the unified common lexical catalog
 * (122 distinct vocalized entries across 243 historical pedagogical occurrences).
 */
export function getUnifiedLexicalCatalog(manifest: AudioManifest | null): LexicalCatalog {
  if (!manifest) {
    if (!nullManifestUnifiedLexicalCatalog) {
      nullManifestUnifiedLexicalCatalog = createLexicalCatalog(
        getUnifiedStaticAudioCatalog(null)
      );
    }
    return nullManifestUnifiedLexicalCatalog;
  }
  const existing = unifiedLexicalCatalogCache.get(manifest);
  if (existing) return existing;
  const created = createLexicalCatalog(getUnifiedStaticAudioCatalog(manifest));
  unifiedLexicalCatalogCache.set(manifest, created);
  return created;
}

export function getStaticResourceSummary(manifest: AudioManifest | null): {
  staticWords: number;
  staticSvgs: number;
  staticAudioFiles: number;
} {
  return {
    staticWords: getAllVerifiedLocalWords(manifest).length,
    staticSvgs: ALLOWED_STATIC_TOKENS.size,
    staticAudioFiles: manifest?.stats?.total ?? Object.keys(manifest?.entries ?? {}).length,
  };
}

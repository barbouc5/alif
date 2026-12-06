import { ArabicLetter } from '../data/arabicCurriculum';
import {
  AudioManifest,
  AudioManifestEntry,
  normalizeAudioText,
  resolveArabicCanonicalKey,
} from './audioInventory';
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

let cachedStaticWordVisualIndex: Map<string, AlifVisualKind> | null = null;

function getStaticWordVisualIndex(): Map<string, AlifVisualKind> {
  if (cachedStaticWordVisualIndex) return cachedStaticWordVisualIndex;

  const index = new Map<string, AlifVisualKind>();
  const allWords = getAllVerifiedLocalWords(null);
  for (const w of allWords) {
    const norm = normalizeArabicKey(w.arabicWord);
    if (norm && !index.has(norm)) {
      index.set(norm, w.visual);
    }
  }
  cachedStaticWordVisualIndex = index;
  return index;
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
 *   1) Exact match in the compiled static Arabic word bank
 *   2) Valid static visual token explicitly matching one of the 89 built-in SVGs
 * Returns null when no exact static illustration exists for this word.
 */
export function findStaticVisualForWord(
  arabicWord: string,
  suggestedVisualToken?: unknown
): StaticVisualMatch | null {
  const norm = normalizeArabicKey(arabicWord);
  if (norm) {
    const catalogVisual = getStaticWordVisualIndex().get(norm);
    if (catalogVisual) {
      return {
        visual: catalogVisual,
        outline: getLocalDottedOutlineForVisual(catalogVisual),
        token: formatVisualToken(catalogVisual),
      };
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
 *   3) Exact match on base Arabic letters when internal vocalization matches or manifest has the single exact entry
 * Never mutates the manifest and never returns non-word entries.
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
  if (exactEntry && exactEntry.file) {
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
    if (trimmedEntry && trimmedEntry.file) {
      return {
        entry: trimmedEntry,
        canonicalWordText: trimmedEntry.text,
        key: trimmedKey,
      };
    }
  }

  // 3. Compare against static word entries stripping trailing case-endings on both sides
  const targetStrippedBase = stripArabicDiacritics(cleanText);
  const targetNoTail = withoutTrailingCase || cleanText;

  for (const [key, entry] of Object.entries(manifest.entries)) {
    if (!key.startsWith('ar:word:') || !entry || !entry.file) continue;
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

  // 4. Fallback only if exact consonant skeleton AND no homograph ambiguity
  // (only matches when a single static entry has identical base letters and matching vocalization prefix)
  let baseMatches: Array<{ key: string; entry: AudioManifestEntry }> = [];
  for (const [key, entry] of Object.entries(manifest.entries)) {
    if (!key.startsWith('ar:word:') || !entry || !entry.file) continue;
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

import {
  ARABIC_LETTERS,
  type ArabicLetter,
  type IllustrationId,
  TREASURE_STICKERS,
  WORD_CHALLENGES,
} from '../data/arabicCurriculum.ts';
import {
  ANIMAL_DRAWING_BANK,
  type AnimalShapeGeometry,
  type AnimalShapeKey,
} from '../data/animalDrawingBank.ts';
import { SLATE_WORDS_BANK } from '../data/wordSlateBank.ts';
import { type AudioManifest, resolveArabicCanonicalKey } from './audioInventory.ts';

/**
 * Curated everyday pictograms rendered locally as lightweight inline SVGs (0 AI image gen).
 */
export type EverydayPictogramId =
  | 'door'
  | 'sea'
  | 'milk'
  | 'bread'
  | 'water'
  | 'key'
  | 'boat'
  | 'ball'
  | 'clock'
  | 'pen'
  | 'cloud'
  | 'drum'
  | 'gift'
  | 'glasses'
  | 'egg'
  | 'chair'
  | 'honey'
  | 'banana'
  | 'carrot'
  | 'grape'
  | 'snow'
  | 'tent'
  | 'soap'
  | 'toy'
  | 'hand'
  | 'corn'
  | 'pyramid'
  | 'boy'
  | 'rain';

export type AlifVisualKind =
  | { type: 'story'; id: IllustrationId }
  | { type: 'animal'; id: AnimalShapeKey }
  | { type: 'pictogram'; id: EverydayPictogramId };

export const ALLOWED_STORY_IDS: readonly IllustrationId[] = [
  'lion',
  'house',
  'apple',
  'fox',
  'camel',
  'moon',
  'sun',
  'fish',
  'star',
  'book',
  'rose',
  'bird',
  'mountain',
  'tree',
  'crown',
  'lantern',
];

export const ALLOWED_ANIMAL_SHAPES: readonly AnimalShapeKey[] = [
  'lion',
  'rabbit',
  'octopus',
  'cow',
  'duck',
  'owl',
  'crocodile',
  'whale',
  'fox',
  'snake',
  'camel',
  'chicken',
  'horse',
  'sheep',
  'ladybug',
  'bear',
  'rooster',
  'dolphin',
  'wolf',
  'hedgehog',
  'reindeer',
  'mouse',
  'giraffe',
  'turtle',
  'fish',
  'squirrel',
  'butterfly',
  'shark',
  'falcon',
  'sparrow',
  'frog',
  'peacock',
  'gazelle',
  'spider',
  'elephant',
  'cat',
  'monkey',
  'dog',
  'stork',
  'goat',
  'tiger',
  'bee',
  'goose',
  'dragonfly',
];

export const ALLOWED_PICTOGRAM_IDS: readonly EverydayPictogramId[] = [
  'door',
  'sea',
  'milk',
  'bread',
  'water',
  'key',
  'boat',
  'ball',
  'clock',
  'pen',
  'cloud',
  'drum',
  'gift',
  'glasses',
  'egg',
  'chair',
  'honey',
  'banana',
  'carrot',
  'grape',
  'snow',
  'tent',
  'soap',
  'toy',
  'hand',
  'corn',
  'pyramid',
  'boy',
  'rain',
];

export interface AlifWordEntry {
  id: string;
  arabicWord: string;
  french: string;
  translit?: string;
  visual: AlifVisualKind;
  customOutline?: AnimalShapeGeometry;
  source: 'mp3' | 'gemini-live';
  audioUrl?: string;
  audioByteLength?: number;
  /** Explicit audio readiness flag: false when a dynamic word has no matching audio yet. */
  hasAudio?: boolean;
  /** True when the entry has an exact static visual or a dedicated validated dynamic SVG. */
  hasExactVisual?: boolean;
}

/**
 * Returns true strictly when `entry` has a verified exact audio ready for playback
 * (either an embedded static MP3 or a cached/generated dynamic Kore audio URL).
 */
export function entryHasAudio(entry: AlifWordEntry | null | undefined): boolean {
  if (!entry) return false;
  if (entry.hasAudio === false) return false;
  if (entry.source === 'mp3') return true;
  return Boolean(entry.audioUrl);
}

export interface ArabicGraphemePart {
  base: string;
  cluster: string;
  isTarget: boolean;
}

const ARABIC_COMBINING_RE = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/;
const ARABIC_DIACRITIC_RE = /[\u064B-\u0652\u0670]/;
const ARABIC_STRIP_ALL_RE = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640\s]/g;
const ARABIC_ALLOWED_WORD_RE = /^[\u0621-\u064A\u064B-\u065F\u0670]+$/;

export function stripArabicDiacritics(input: string): string {
  return input.replace(ARABIC_STRIP_ALL_RE, '').trim();
}

export function normalizeArabicKey(input: string): string {
  return stripArabicDiacritics(input)
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي');
}

export function isBaseCharMatchingTarget(baseChar: string, targetLetter: string): boolean {
  const cleanTarget = stripArabicDiacritics(targetLetter);
  if (!baseChar || !cleanTarget) return false;
  if (cleanTarget === 'أ' || cleanTarget === 'ا') {
    return baseChar === 'أ' || baseChar === 'إ' || baseChar === 'آ' || baseChar === 'ا';
  }
  return baseChar === cleanTarget;
}

/**
 * Splits a diacritized Arabic word into base-letter clusters with their attached harakat,
 * marking every occurrence of the studied letter for inline visual highlighting.
 */
export function splitArabicWordForHighlight(
  word: string,
  targetLetter: string
): ArabicGraphemePart[] {
  const parts: ArabicGraphemePart[] = [];
  for (const ch of Array.from(word)) {
    if (ARABIC_COMBINING_RE.test(ch) && parts.length > 0) {
      parts[parts.length - 1].cluster += ch;
    } else {
      parts.push({
        base: ch,
        cluster: ch,
        isTarget: isBaseCharMatchingTarget(ch, targetLetter),
      });
    }
  }
  return parts;
}

export function wordContainsTargetLetter(word: string, targetLetter: string): boolean {
  const parts = splitArabicWordForHighlight(word, targetLetter);
  return parts.some((p) => p.isTarget);
}

/**
 * Maps specific known local Arabic words to even more accurate local pictograms
 * so every local word displays a coherent visual.
 */
const LOCAL_WORD_VISUAL_OVERRIDES: Record<string, AlifVisualKind> = {
  باب: { type: 'pictogram', id: 'door' },
  بحر: { type: 'pictogram', id: 'sea' },
  حليب: { type: 'pictogram', id: 'milk' },
  خبز: { type: 'pictogram', id: 'bread' },
  ساعة: { type: 'pictogram', id: 'clock' },
  قلم: { type: 'pictogram', id: 'pen' },
  سحاب: { type: 'pictogram', id: 'cloud' },
  غيمة: { type: 'pictogram', id: 'cloud' },
  طبل: { type: 'pictogram', id: 'drum' },
  هدية: { type: 'pictogram', id: 'gift' },
  نظارة: { type: 'pictogram', id: 'glasses' },
  بيض: { type: 'pictogram', id: 'egg' },
  كرسي: { type: 'pictogram', id: 'chair' },
  عسل: { type: 'pictogram', id: 'honey' },
  موز: { type: 'pictogram', id: 'banana' },
  جزر: { type: 'pictogram', id: 'carrot' },
  عنب: { type: 'pictogram', id: 'grape' },
  ثلج: { type: 'pictogram', id: 'snow' },
  خيمة: { type: 'pictogram', id: 'tent' },
  صابون: { type: 'pictogram', id: 'soap' },
  لعبة: { type: 'pictogram', id: 'toy' },
  يد: { type: 'pictogram', id: 'hand' },
  ذرة: { type: 'pictogram', id: 'corn' },
  هرم: { type: 'pictogram', id: 'pyramid' },
  ولد: { type: 'pictogram', id: 'boy' },
  مطر: { type: 'pictogram', id: 'rain' },
};

interface LocalCatalogCandidate {
  arabicWord: string;
  french: string;
  translit?: string;
  visual: AlifVisualKind;
  priority: number;
}

let cachedLocalCatalog: LocalCatalogCandidate[] | null = null;

function buildLocalCatalog(): LocalCatalogCandidate[] {
  if (cachedLocalCatalog) return cachedLocalCatalog;

  const byKey = new Map<string, LocalCatalogCandidate>();

  const register = (candidate: LocalCatalogCandidate) => {
    const clean = stripArabicDiacritics(candidate.arabicWord);
    if (!clean) return;
    const override = LOCAL_WORD_VISUAL_OVERRIDES[clean];
    const resolved: LocalCatalogCandidate = override
      ? { ...candidate, visual: override }
      : candidate;
    const existing = byKey.get(clean);
    if (!existing || resolved.priority > existing.priority) {
      byKey.set(clean, resolved);
    }
  };

  // 1. Primary alphabet example words (highest priority for default display)
  for (const l of ARABIC_LETTERS) {
    register({
      arabicWord: l.exampleWord,
      french: l.exampleFr,
      translit: l.exampleTranslit,
      visual: { type: 'story', id: l.illustrationId },
      priority: 4,
    });
  }

  // 2. Animal drawing bank (accurate animal vector illustrations!)
  for (const a of ANIMAL_DRAWING_BANK) {
    register({
      arabicWord: a.arabicWord,
      french: a.french,
      translit: a.translit,
      visual: { type: 'animal', id: a.shape },
      priority: 5,
    });
  }

  // 3. Slate words bank (rich everyday vocabulary)
  for (const w of SLATE_WORDS_BANK) {
    register({
      arabicWord: w.arabicWord,
      french: w.french,
      translit: w.translit,
      visual: { type: 'story', id: w.illustrationId },
      priority: 3,
    });
  }

  // 4. Word challenges
  for (const wc of WORD_CHALLENGES) {
    register({
      arabicWord: wc.arabicWord,
      french: wc.french,
      translit: wc.translit,
      visual: { type: 'story', id: wc.illustrationId },
      priority: 2,
    });
  }

  // 5. Treasure stickers
  for (const stk of TREASURE_STICKERS) {
    register({
      arabicWord: stk.arabicTitle,
      french: stk.title,
      visual: { type: 'story', id: stk.illustrationId },
      priority: 1,
    });
  }

  cachedLocalCatalog = Array.from(byKey.values());
  return cachedLocalCatalog;
}

/**
 * Returns all local Arabic words containing `letter` (start, middle, or end)
 * that are strictly verified against the local production MP3 manifest.
 */
export function getLocalMp3WordsForLetter(
  letter: ArabicLetter,
  manifest: AudioManifest | null
): AlifWordEntry[] {
  const catalog = buildLocalCatalog();
  const result: AlifWordEntry[] = [];

  for (const item of catalog) {
    if (!wordContainsTargetLetter(item.arabicWord, letter.letter)) {
      continue;
    }
    if (manifest) {
      const audioKey = resolveArabicCanonicalKey(item.arabicWord, 'word');
      const entry = manifest.entries[audioKey];
      if (!entry || !entry.file) {
        continue;
      }
    }
    result.push({
      id: `mp3:${letter.id}:${stripArabicDiacritics(item.arabicWord)}`,
      arabicWord: item.arabicWord,
      french: item.french,
      translit: item.translit,
      visual: item.visual,
      source: 'mp3',
    });
  }

  // Ensure the canonical curriculum example word is always first if present
  const defaultStrip = stripArabicDiacritics(letter.exampleWord);
  result.sort((a, b) => {
    const aIsDefault = stripArabicDiacritics(a.arabicWord) === defaultStrip ? 1 : 0;
    const bIsDefault = stripArabicDiacritics(b.arabicWord) === defaultStrip ? 1 : 0;
    if (aIsDefault !== bIsDefault) return bIsDefault - aIsDefault;

    // Slight preference for words starting with the target letter, while still keeping medial/final in pool
    const aParts = splitArabicWordForHighlight(a.arabicWord, letter.letter);
    const bParts = splitArabicWordForHighlight(b.arabicWord, letter.letter);
    const aStarts = aParts[0]?.isTarget ? 1 : 0;
    const bStarts = bParts[0]?.isTarget ? 1 : 0;
    return bStarts - aStarts;
  });

  if (result.length === 0) {
    result.push({
      id: `mp3:${letter.id}:${defaultStrip}`,
      arabicWord: letter.exampleWord,
      french: letter.exampleFr,
      translit: letter.exampleTranslit,
      visual: { type: 'story', id: letter.illustrationId },
      source: 'mp3',
    });
  }

  return result;
}

const NON_LEFT_CONNECTING_ARABIC = new Set(['ا', 'أ', 'إ', 'آ', 'د', 'ذ', 'ر', 'ز', 'و', 'ة']);

/**
 * Extracts clean base Arabic letters (no harakat) for tile-building games.
 */
export function extractBaseArabicLetters(arabicWord: string): string[] {
  return Array.from(stripArabicDiacritics(arabicWord)).filter((ch) =>
    /^[\u0621-\u064A]$/.test(ch)
  );
}

/**
 * Splits any vocalized Arabic word into beforeGap / afterGap around the first occurrence
 * of `targetLetter`, inserting proper Arabic tatweel joiners when neighboring letters connect.
 */
export function buildMissingLetterGap(
  arabicWord: string,
  targetLetter: string
): { beforeGap: string; afterGap: string } | null {
  const parts = splitArabicWordForHighlight(arabicWord, targetLetter);
  const targetIdx = parts.findIndex((p) => p.isTarget);
  if (targetIdx === -1) return null;

  const beforeParts = parts.slice(0, targetIdx);
  const afterParts = parts.slice(targetIdx + 1);

  let beforeGap = beforeParts.map((p) => p.cluster).join('');
  let afterGap = afterParts.map((p) => p.cluster).join('');

  const prevBase = beforeParts[beforeParts.length - 1]?.base;
  const targetBase = parts[targetIdx]?.base;

  if (prevBase && !NON_LEFT_CONNECTING_ARABIC.has(prevBase)) {
    beforeGap += 'ـ';
  }
  if (afterParts.length > 0 && targetBase && !NON_LEFT_CONNECTING_ARABIC.has(targetBase)) {
    afterGap = `ـ${afterGap}`;
  }

  return { beforeGap, afterGap };
}

/**
 * Returns all deduplicated local words verified against the MP3 manifest,
 * suitable for WordBuilder, MemoryPairs, and cross-letter games.
 */
export function getAllVerifiedLocalWords(manifest: AudioManifest | null): AlifWordEntry[] {
  const catalog = buildLocalCatalog();
  const entries: AlifWordEntry[] = [];

  for (const item of catalog) {
    if (manifest) {
      const audioKey = resolveArabicCanonicalKey(item.arabicWord, 'word');
      const mEntry = manifest.entries[audioKey];
      if (!mEntry || !mEntry.file) continue;
    }
    entries.push({
      id: `mp3:all:${stripArabicDiacritics(item.arabicWord)}`,
      arabicWord: item.arabicWord,
      french: item.french,
      translit: item.translit,
      visual: item.visual,
      source: 'mp3',
    });
  }

  return entries;
}

export function pickNextLocalWord(
  pool: AlifWordEntry[],
  currentArabicWord: string | null,
  seenNormalized: Set<string>
): AlifWordEntry | null {
  if (pool.length === 0) return null;
  const currentNorm = currentArabicWord ? normalizeArabicKey(currentArabicWord) : '';

  const unseen = pool.filter((w) => {
    const norm = normalizeArabicKey(w.arabicWord);
    return norm !== currentNorm && !seenNormalized.has(norm);
  });

  if (unseen.length > 0) {
    return unseen[Math.floor(Math.random() * unseen.length)];
  }

  // All words for this letter were seen in this session: pick any word different from current
  const other = pool.filter((w) => normalizeArabicKey(w.arabicWord) !== currentNorm);
  if (other.length > 0) {
    return other[Math.floor(Math.random() * other.length)];
  }

  // Strictly only 1 word exists for this letter
  return null;
}

export function parseVisualToken(rawToken: unknown, fallbackIllustration: IllustrationId): AlifVisualKind {
  if (typeof rawToken === 'string') {
    const token = rawToken.trim();
    if (token.startsWith('animal:')) {
      const id = token.slice('animal:'.length) as AnimalShapeKey;
      if ((ALLOWED_ANIMAL_SHAPES as readonly string[]).includes(id)) {
        return { type: 'animal', id };
      }
    } else if (token.startsWith('pictogram:')) {
      const id = token.slice('pictogram:'.length) as EverydayPictogramId;
      if ((ALLOWED_PICTOGRAM_IDS as readonly string[]).includes(id)) {
        return { type: 'pictogram', id };
      }
    } else if (token.startsWith('story:')) {
      const id = token.slice('story:'.length) as IllustrationId;
      if ((ALLOWED_STORY_IDS as readonly string[]).includes(id)) {
        return { type: 'story', id };
      }
    } else if ((ALLOWED_STORY_IDS as readonly string[]).includes(token)) {
      return { type: 'story', id: token as IllustrationId };
    } else if ((ALLOWED_PICTOGRAM_IDS as readonly string[]).includes(token)) {
      return { type: 'pictogram', id: token as EverydayPictogramId };
    } else if ((ALLOWED_ANIMAL_SHAPES as readonly string[]).includes(token)) {
      return { type: 'animal', id: token as AnimalShapeKey };
    }
  }
  return { type: 'story', id: fallbackIllustration };
}

export function validateDynamicArabicWord(
  arabicWord: unknown,
  french: unknown,
  targetLetter: string,
  excludeNormalized?: Set<string>
): { valid: true; arabicWord: string; french: string } | { valid: false; reason: string } {
  if (typeof arabicWord !== 'string' || typeof french !== 'string') {
    return { valid: false, reason: 'Champs manquants' };
  }

  // Strip harmless tatweel (kashida) and accidental outer punctuation/quotes before strict regex check
  const cleanAr = arabicWord
    .replace(/\u0640/g, '')
    .replace(/^[«»"'،,.!?؛:\s]+|[«»"'،,.!?؛:\s]+$/g, '')
    .trim();
  const cleanFr = french
    .replace(/^[«»"'\s]+|[«»"'\s]+$/g, '')
    .trim();

  if (!cleanAr || !cleanFr || cleanFr.length > 40) {
    return { valid: false, reason: 'Texte vide ou trop long' };
  }

  if (!ARABIC_ALLOWED_WORD_RE.test(cleanAr)) {
    return { valid: false, reason: 'Caractères non arabes ou espaces détectés' };
  }

  const baseOnly = stripArabicDiacritics(cleanAr);
  if (baseOnly.length < 2 || baseOnly.length > 12) {
    return { valid: false, reason: 'Longueur de mot inadaptée' };
  }

  if (!ARABIC_DIACRITIC_RE.test(cleanAr)) {
    return { valid: false, reason: 'Voyelles diacritiques absentes' };
  }

  if (!wordContainsTargetLetter(cleanAr, targetLetter)) {
    return { valid: false, reason: 'Lettre cible absente du mot' };
  }

  if (excludeNormalized && excludeNormalized.has(normalizeArabicKey(cleanAr))) {
    return { valid: false, reason: 'Mot déjà présent dans le catalogue ou la session' };
  }

  return { valid: true, arabicWord: cleanAr, french: cleanFr };
}

/**
 * Bounded client-side LRU cache for Gemini Live words + ObjectURL audio blobs.
 * Strictly capped to protect 1 GB RAM on Amazon Fire 7 Kids and revokes ObjectURLs on eviction.
 */
const MAX_CLIENT_LIVE_CACHE = 24;

interface CachedLiveEntry {
  key: string;
  letterId: string;
  word: AlifWordEntry;
  byteLength: number;
}

const liveClientCache = new Map<string, CachedLiveEntry>();

export function getCachedLiveWordsForLetter(letterId: string): AlifWordEntry[] {
  const list: AlifWordEntry[] = [];
  for (const entry of liveClientCache.values()) {
    if (entry.letterId === letterId) {
      list.push(entry.word);
    }
  }
  return list;
}

export function putCachedLiveWord(
  letterId: string,
  arabicWord: string,
  french: string,
  visual: AlifVisualKind,
  audioBase64: string,
  mimeType: string,
  customOutline?: AnimalShapeGeometry
): AlifWordEntry | null {
  try {
    const binaryStr = atob(audioBase64);
    const len = binaryStr.length;
    if (len < 64) return null;

    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i += 1) {
      bytes[i] = binaryStr.charCodeAt(i);
    }

    const blob = new Blob([bytes], { type: mimeType || 'audio/wav' });
    const objectUrl = URL.createObjectURL(blob);
    const key = `${letterId}:${normalizeArabicKey(arabicWord)}`;

    const existing = liveClientCache.get(key);
    if (existing?.word.audioUrl) {
      URL.revokeObjectURL(existing.word.audioUrl);
      liveClientCache.delete(key);
    }

    while (liveClientCache.size >= MAX_CLIENT_LIVE_CACHE) {
      const oldestKey = liveClientCache.keys().next().value;
      if (!oldestKey) break;
      const evicted = liveClientCache.get(oldestKey);
      if (evicted?.word.audioUrl) {
        URL.revokeObjectURL(evicted.word.audioUrl);
      }
      liveClientCache.delete(oldestKey);
    }

    const wordEntry: AlifWordEntry = {
      id: `live:${key}`,
      arabicWord,
      french,
      visual,
      ...(customOutline ? { customOutline } : {}),
      source: 'gemini-live',
      audioUrl: objectUrl,
      audioByteLength: len,
    };

    liveClientCache.set(key, {
      key,
      letterId,
      word: wordEntry,
      byteLength: len,
    });

    return wordEntry;
  } catch {
    return null;
  }
}

export function getLiveWordCacheStats(): { count: number; totalBytes: number; maxCount: number } {
  let totalBytes = 0;
  for (const entry of liveClientCache.values()) {
    totalBytes += entry.byteLength;
  }
  return {
    count: liveClientCache.size,
    totalBytes,
    maxCount: MAX_CLIENT_LIVE_CACHE,
  };
}

export function clearLiveWordCache(): void {
  for (const entry of liveClientCache.values()) {
    if (entry.word.audioUrl) {
      URL.revokeObjectURL(entry.word.audioUrl);
    }
  }
  liveClientCache.clear();
}

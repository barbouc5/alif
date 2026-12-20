import { ARABIC_LETTERS, TREASURE_STICKERS, WORD_CHALLENGES } from '../data/arabicCurriculum.ts';
import { ANIMAL_DRAWING_BANK } from '../data/animalDrawingBank.ts';
import { SLATE_WORDS_BANK } from '../data/wordSlateBank.ts';
import { FRENCH_AUDIO_PHRASES, type FrenchAudioCategory } from '../data/frenchAudioPhrases.ts';

export type AudioLang = 'ar' | 'fr';
export type ArabicAudioType = 'letter' | 'vowel' | 'word' | 'phrase';
export type AudioItemType = ArabicAudioType | FrenchAudioCategory;

export interface AudioInventoryItem {
  key: string;
  id: string;
  lang: AudioLang;
  type: AudioItemType;
  text: string;
  subDir: string;
  labelFr: string;
  sources: string[];
}

export interface AudioManifestEntry {
  id: string;
  key: string;
  lang: AudioLang;
  type: AudioItemType | 'sentence' | 'number';
  text: string;
  voice: string;
  file?: string;
  path?: string;
  hash?: string;
  bytes?: number;
  numericValue?: number;
}

export function resolveManifestEntryPath(
  entry: Pick<AudioManifestEntry, 'file' | 'path'> | null | undefined
): string | null {
  if (!entry || typeof entry !== 'object') return null;
  const raw =
    typeof entry.file === 'string' && entry.file.trim().length > 0
      ? entry.file.trim()
      : typeof entry.path === 'string' && entry.path.trim().length > 0
        ? entry.path.trim()
        : '';
  return raw.length > 0 ? raw : null;
}

export interface AudioManifest {
  version: number;
  generatedAt: string;
  voices: {
    ar: {
      engine?: string;
      model?: string;
      fallbackModels?: string[];
      voice: string;
      lang: string;
      rate: string;
      pitch: string;
      volume: string;
      outputFormat: string;
      processing?: string;
    };
    fr: {
      engine?: string;
      model?: string;
      fallbackModels?: string[];
      voice: string;
      lang: string;
      rate: string;
      pitch: string;
      volume: string;
      outputFormat: string;
      processing?: string;
    };
  };
  stats: {
    total: number;
    arLetters: number;
    arVowels: number;
    arWords: number;
    frInstructions: number;
    frEncouragements: number;
    totalBytes: number;
  };
  entries: Record<string, AudioManifestEntry>;
}

export function normalizeAudioText(text: string): string {
  return text.normalize('NFC').replace(/\s+/g, ' ').trim();
}

export function buildArabicAudioKey(type: ArabicAudioType, text: string): string {
  return `ar:${type}:${normalizeAudioText(text)}`;
}

export function buildFrenchAudioKey(id: string): string {
  return `fr:${id.trim()}`;
}

function sanitizeSlug(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
}

/**
 * Computes the complete deduplicated pedagogical audio inventory directly from
 * the application's live curriculum and phrase modules.
 */
export function buildPedagogicalAudioInventory(): AudioInventoryItem[] {
  const byKey = new Map<string, AudioInventoryItem>();

  const register = (
    key: string,
    item: Omit<AudioInventoryItem, 'key' | 'sources'>,
    source: string
  ) => {
    const text = normalizeAudioText(item.text);
    if (!text) return;
    const existing = byKey.get(key);
    if (existing) {
      if (!existing.sources.includes(source)) {
        existing.sources.push(source);
      }
      return;
    }
    byKey.set(key, {
      ...item,
      key,
      text,
      sources: [source],
    });
  };

  // 1. Arabic letter names (28) + vowels (84) + curriculum example words (28)
  for (const letter of ARABIC_LETTERS) {
    const orderTag = String(letter.order).padStart(2, '0');
    const slug = sanitizeSlug(letter.id) || orderTag;

    register(
      buildArabicAudioKey('letter', letter.arabicName),
      {
        id: `ar_letter_${orderTag}_${slug}`,
        lang: 'ar',
        type: 'letter',
        text: letter.arabicName,
        subDir: 'ar/letters',
        labelFr: `${letter.nameFr} (${letter.letter})`,
      },
      `ARABIC_LETTERS.${letter.id}.arabicName`
    );

    const vowelPairs: Array<{ kind: 'fatha' | 'kasra' | 'damma'; glyph: string }> = [
      { kind: 'fatha', glyph: letter.vowels.fatha },
      { kind: 'kasra', glyph: letter.vowels.kasra },
      { kind: 'damma', glyph: letter.vowels.damma },
    ];
    for (const v of vowelPairs) {
      register(
        buildArabicAudioKey('vowel', v.glyph),
        {
          id: `ar_vowel_${orderTag}_${slug}_${v.kind}`,
          lang: 'ar',
          type: 'vowel',
          text: v.glyph,
          subDir: 'ar/vowels',
          labelFr: `${letter.nameFr} + ${v.kind}`,
        },
        `ARABIC_LETTERS.${letter.id}.vowels.${v.kind}`
      );
    }

    register(
      buildArabicAudioKey('word', letter.exampleWord),
      {
        id: `ar_word_${orderTag}_${sanitizeSlug(letter.exampleFr) || slug}`,
        lang: 'ar',
        type: 'word',
        text: letter.exampleWord,
        subDir: 'ar/words',
        labelFr: letter.exampleFr,
      },
      `ARABIC_LETTERS.${letter.id}.exampleWord`
    );
  }

  // 2. Game word challenges
  for (const w of WORD_CHALLENGES) {
    register(
      buildArabicAudioKey('word', w.arabicWord),
      {
        id: `ar_word_ch_${sanitizeSlug(w.id)}`,
        lang: 'ar',
        type: 'word',
        text: w.arabicWord,
        subDir: 'ar/words',
        labelFr: w.french,
      },
      `WORD_CHALLENGES.${w.id}`
    );
  }

  // 3. Treasure chest sticker Arabic titles
  for (const t of TREASURE_STICKERS) {
    register(
      buildArabicAudioKey('word', t.arabicTitle),
      {
        id: `ar_word_tr_${sanitizeSlug(t.id)}`,
        lang: 'ar',
        type: 'word',
        text: t.arabicTitle,
        subDir: 'ar/words',
        labelFr: t.title,
      },
      `TREASURE_STICKERS.${t.id}`
    );
  }

  // 4. Slate missing-letter word bank
  for (const s of SLATE_WORDS_BANK) {
    register(
      buildArabicAudioKey('word', s.arabicWord),
      {
        id: `ar_word_sl_${sanitizeSlug(s.id)}`,
        lang: 'ar',
        type: 'word',
        text: s.arabicWord,
        subDir: 'ar/words',
        labelFr: s.french,
      },
      `SLATE_WORDS_BANK.${s.id}`
    );
  }

  // 5. Animal drawing bank
  for (const a of ANIMAL_DRAWING_BANK) {
    register(
      buildArabicAudioKey('word', a.arabicWord),
      {
        id: `ar_word_an_${sanitizeSlug(a.id)}`,
        lang: 'ar',
        type: 'word',
        text: a.arabicWord,
        subDir: 'ar/words',
        labelFr: a.french,
      },
      `ANIMAL_DRAWING_BANK.${a.id}`
    );
  }

  // 6. French pedagogical phrases (instructions + encouragements)
  for (const phrase of FRENCH_AUDIO_PHRASES) {
    const subDir = phrase.category === 'instruction' ? 'fr/instructions' : 'fr/encouragements';
    register(
      buildFrenchAudioKey(phrase.id),
      {
        id: `fr_${sanitizeSlug(phrase.id)}`,
        lang: 'fr',
        type: phrase.category,
        text: phrase.text,
        subDir,
        labelFr: phrase.text,
      },
      `FRENCH_AUDIO_PHRASES.${phrase.id}`
    );
  }

  return Array.from(byKey.values());
}

/**
 * Fallback lookup when a caller passes an isolated Arabic letter glyph (e.g. "ب")
 * instead of its spelled name ("بَاء").
 */
const ISOLATED_TO_NAME_MAP = new Map<string, string>(
  ARABIC_LETTERS.map((l) => [normalizeAudioText(l.letter), normalizeAudioText(l.arabicName)])
);

export function resolveArabicCanonicalKey(
  text: string,
  style: ArabicAudioType = 'letter'
): string {
  const normalized = normalizeAudioText(text);
  if (style === 'letter') {
    const mappedName = ISOLATED_TO_NAME_MAP.get(normalized);
    if (mappedName) {
      return buildArabicAudioKey('letter', mappedName);
    }
  }
  return buildArabicAudioKey(style, normalized);
}

/**
 * Typed compatibility facade for the Arabic alphabet, chapters, word challenges,
 * and treasure stickers (ALIF-CURRICULUM-RESOURCES-01).
 *
 * Single source of truth:
 * - `src/curriculum/resources/ar/alphabet.json`
 * - `src/curriculum/resources/ar/word-challenges.json`
 * - `src/curriculum/resources/ar/treasure-stickers.json`
 *
 * All resources are strictly validated at load time (fail-fast, zero silent fallback).
 */

import rawAlphabet from '../curriculum/resources/ar/alphabet.json';
import rawWordChallenges from '../curriculum/resources/ar/word-challenges.json';
import rawTreasureStickers from '../curriculum/resources/ar/treasure-stickers.json';
import {
  assertValidResource,
  validateAlphabetResource,
  validateTreasureStickersResource,
  validateWordChallengesResource,
} from '../curriculum/resourceValidator.ts';

export interface ArabicLetter {
  id: string;
  order: number;
  chapter: number;
  letter: string;
  nameFr: string;
  arabicName: string;
  phonetic: string;
  tipFr: string;
  forms: {
    initial: string;
    medial: string;
    final: string;
  };
  vowels: {
    fatha: string;
    kasra: string;
    damma: string;
  };
  exampleWord: string;
  exampleTranslit: string;
  exampleFr: string;
  illustrationId: IllustrationId;
  /** Waypoints in normalized 0..100 coordinates for the guided calligraphy slate */
  tracePoints: Array<{ x: number; y: number }>;
  /** Optional dots in normalized 0..100 coordinates drawn after main stroke */
  traceDots?: Array<{ x: number; y: number }>;
}

export interface ArabicWordChallenge {
  id: string;
  arabicWord: string;
  letters: string[];
  translit: string;
  french: string;
  category: 'Animaux' | 'Nature' | 'Fruits' | 'Objets';
  illustrationId: IllustrationId;
  difficulty: 1 | 2;
}

export interface TreasureSticker {
  id: string;
  title: string;
  arabicTitle: string;
  description: string;
  costStars: number;
  category: 'Compagnon' | 'Nature' | 'Sagesse';
  illustrationId: IllustrationId;
}

export type IllustrationId =
  | 'lion'
  | 'house'
  | 'apple'
  | 'fox'
  | 'camel'
  | 'moon'
  | 'sun'
  | 'fish'
  | 'star'
  | 'book'
  | 'rose'
  | 'bird'
  | 'mountain'
  | 'tree'
  | 'crown'
  | 'lantern';

export interface ArabicChapter {
  id: number;
  letterId: string;
  letter: string;
  nameFr: string;
  title: string;
  range: string;
}

const VALIDATED_ALPHABET = assertValidResource(
  validateAlphabetResource(rawAlphabet, { expectedLanguageId: 'ar' }),
  'src/curriculum/resources/ar/alphabet.json'
);

const VALIDATED_WORD_CHALLENGES = assertValidResource(
  validateWordChallengesResource(rawWordChallenges, { expectedLanguageId: 'ar' }),
  'src/curriculum/resources/ar/word-challenges.json'
);

const VALIDATED_TREASURE_STICKERS = assertValidResource(
  validateTreasureStickersResource(rawTreasureStickers, { expectedLanguageId: 'ar' }),
  'src/curriculum/resources/ar/treasure-stickers.json'
);

export const ARABIC_LETTERS: ArabicLetter[] = VALIDATED_ALPHABET.letters;

export const CHAPTERS: ArabicChapter[] = ARABIC_LETTERS.map((item) => ({
  id: item.order,
  letterId: item.id,
  letter: item.letter,
  nameFr: item.nameFr,
  title: `Chapitre ${item.order} : ${item.nameFr} (${item.letter})`,
  range: `${item.nameFr} · [${item.phonetic}]`,
}));

export const WORD_CHALLENGES: ArabicWordChallenge[] = VALIDATED_WORD_CHALLENGES.items;

export const TREASURE_STICKERS: TreasureSticker[] = VALIDATED_TREASURE_STICKERS.items;

export function getExplorerRank(stars: number): { title: string; nextAt: number | null } {
  if (stars >= 60) return { title: 'Grand Sage d’Alif', nextAt: null };
  if (stars >= 35) return { title: 'Maître Calligraphe', nextAt: 60 };
  if (stars >= 15) return { title: 'Éclaireur des Lettres', nextAt: 35 };
  return { title: 'Apprenti des Sables', nextAt: 15 };
}

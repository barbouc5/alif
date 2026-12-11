/**
 * Typed compatibility facade for the Arabic slate words bank
 * (ALIF-CURRICULUM-RESOURCES-01).
 *
 * Single source of truth:
 * - `src/curriculum/resources/ar/word-slate-bank.json`
 *
 * Strictly validated with letter and illustration cross-references at load time.
 */

import rawWordSlateBank from '../curriculum/resources/ar/word-slate-bank.json';
import {
  assertValidResource,
  validateWordSlateBankResource,
} from '../curriculum/resourceValidator.ts';
import { ARABIC_LETTERS, type IllustrationId } from './arabicCurriculum.ts';

export interface SlateWordItem {
  id: string;
  letterId: string;
  arabicWord: string;
  beforeGap: string;
  afterGap: string;
  translit: string;
  french: string;
  illustrationId: IllustrationId;
}

const VALID_LETTER_IDS = new Set(ARABIC_LETTERS.map((letter) => letter.id));

const VALIDATED_WORD_SLATE_BANK = assertValidResource(
  validateWordSlateBankResource(rawWordSlateBank, {
    expectedLanguageId: 'ar',
    validLetterIds: VALID_LETTER_IDS,
  }),
  'src/curriculum/resources/ar/word-slate-bank.json'
);

export const SLATE_WORDS_BANK: SlateWordItem[] = VALIDATED_WORD_SLATE_BANK.items;

export function getWordsForLetter(letterId: string): SlateWordItem[] {
  return SLATE_WORDS_BANK.filter((w) => w.letterId === letterId);
}

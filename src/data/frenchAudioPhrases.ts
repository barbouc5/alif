/**
 * Typed compatibility facade for French instruction and encouragement audio phrases
 * (ALIF-CURRICULUM-RESOURCES-01).
 *
 * Single source of truth:
 * - `src/curriculum/resources/instructions/fr/audio-phrases.json`
 *
 * `FRENCH_PHRASE_MAP` remains derived in TypeScript.
 */

import rawFrenchAudioPhrases from '../curriculum/resources/instructions/fr/audio-phrases.json';
import {
  assertValidResource,
  validateAudioPhrasesResource,
} from '../curriculum/resourceValidator.ts';

export type FrenchAudioCategory = 'instruction' | 'encouragement';

export type FrenchAudioKey =
  | 'inst_letter_hunt'
  | 'inst_word_builder'
  | 'inst_calligraphy'
  | 'inst_memory'
  | 'inst_alphabet_order'
  | 'inst_draw_word'
  | 'inst_draw_animals'
  | 'inst_alphabet_explorer'
  | 'inst_vocal_test'
  | 'enc_bravo_1'
  | 'enc_bravo_2'
  | 'enc_bravo_3'
  | 'enc_game_complete'
  | 'enc_vocal_success'
  | 'enc_draw_success'
  | 'retry_1'
  | 'retry_2'
  | 'retry_rtl'
  | 'retry_draw_first'
  | 'retry_vocal_uncertain';

export interface FrenchAudioPhrase {
  id: FrenchAudioKey;
  category: FrenchAudioCategory;
  text: string;
}

const VALIDATED_FRENCH_PHRASES = assertValidResource(
  validateAudioPhrasesResource(rawFrenchAudioPhrases, { expectedLanguageId: 'fr' }),
  'src/curriculum/resources/instructions/fr/audio-phrases.json'
);

export const FRENCH_AUDIO_PHRASES: FrenchAudioPhrase[] =
  VALIDATED_FRENCH_PHRASES.phrases as FrenchAudioPhrase[];

export const FRENCH_PHRASE_MAP: Record<FrenchAudioKey, FrenchAudioPhrase> = Object.fromEntries(
  FRENCH_AUDIO_PHRASES.map((p) => [p.id, p])
) as Record<FrenchAudioKey, FrenchAudioPhrase>;

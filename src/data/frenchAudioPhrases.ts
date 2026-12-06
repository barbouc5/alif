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

export const FRENCH_AUDIO_PHRASES: FrenchAudioPhrase[] = [
  // Instructions simples adaptées à un enfant de 5 ans
  {
    id: 'inst_letter_hunt',
    category: 'instruction',
    text: 'Écoute bien et touche la bonne lettre arabe.',
  },
  {
    id: 'inst_word_builder',
    category: 'instruction',
    text: 'Écoute le mot et touche les lettres de droite à gauche.',
  },
  {
    id: 'inst_calligraphy',
    category: 'instruction',
    text: 'Pars du point doré et suis les repères avec ton doigt.',
  },
  {
    id: 'inst_memory',
    category: 'instruction',
    text: 'Retourne deux cartes pour trouver les paires qui vont ensemble.',
  },
  {
    id: 'inst_alphabet_order',
    category: 'instruction',
    text: 'Mélange les lettres puis remets l’alphabet dans le bon ordre.',
  },
  {
    id: 'inst_draw_word',
    category: 'instruction',
    text: 'Écoute le mot et dessine la lettre manquante sur l’ardoise.',
  },
  {
    id: 'inst_draw_animals',
    category: 'instruction',
    text: 'Colorie et dessine l’animal avec les couleurs de ton choix.',
  },
  {
    id: 'inst_alphabet_explorer',
    category: 'instruction',
    text: 'Touche une lettre, une voyelle ou un mot pour l’écouter.',
  },
  {
    id: 'inst_vocal_test',
    category: 'instruction',
    text: 'Écoute d’abord la lettre, puis appuie sur le micro pour la prononcer.',
  },

  // Encouragements et félicitations
  {
    id: 'enc_bravo_1',
    category: 'encouragement',
    text: 'Bravo ! C’est exactement ça.',
  },
  {
    id: 'enc_bravo_2',
    category: 'encouragement',
    text: 'Super travail ! Continue comme ça.',
  },
  {
    id: 'enc_bravo_3',
    category: 'encouragement',
    text: 'Excellent ! Tu fais de beaux progrès.',
  },
  {
    id: 'enc_game_complete',
    category: 'encouragement',
    text: 'Félicitations ! Tu as terminé le jeu et gagné des étoiles.',
  },
  {
    id: 'enc_vocal_success',
    category: 'encouragement',
    text: 'Bravo ! Tu as très bien prononcé la lettre.',
  },
  {
    id: 'enc_draw_success',
    category: 'encouragement',
    text: 'Superbe dessin ! Tu gagnes des étoiles.',
  },

  // Messages d'essai doux et guidage
  {
    id: 'retry_1',
    category: 'encouragement',
    text: 'Essaie encore ! Tu vas y arriver.',
  },
  {
    id: 'retry_2',
    category: 'encouragement',
    text: 'Presque ! Écoute bien et réessaie.',
  },
  {
    id: 'retry_rtl',
    category: 'encouragement',
    text: 'N’oublie pas : en arabe, on commence toujours par la droite.',
  },
  {
    id: 'retry_draw_first',
    category: 'encouragement',
    text: 'Dessine d’abord la lettre sur l’ardoise avant de valider.',
  },
  {
    id: 'retry_vocal_uncertain',
    category: 'encouragement',
    text: 'On n’a pas bien entendu. Rapproche-toi du micro et réessaie.',
  },
];

export const FRENCH_PHRASE_MAP: Record<FrenchAudioKey, FrenchAudioPhrase> = Object.fromEntries(
  FRENCH_AUDIO_PHRASES.map((p) => [p.id, p])
) as Record<FrenchAudioKey, FrenchAudioPhrase>;

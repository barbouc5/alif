import type { PronunciationStatus, VocalContentType, VocalTarget } from '../curriculum/languages/linguisticAdapter.ts';
import { arabicLanguageAdapter } from '../curriculum/languages/ar/arabicLanguageAdapter.ts';

export interface VocalAssessment {
  status: PronunciationStatus;
  reason?: 'silence' | 'invalid-response';
}

const listeningTasks: Record<VocalContentType, string> = {
  letter: 'Identifie une seule lettre arabe, dite par son nom ou par son isolé. Donne son nom arabe ou son caractère.',
  syllable: 'Identifie une seule syllabe. Note la consonne et la voyelle, de durée courte ou longue, avec les voyelles écrites.',
  word: 'Identifie le mot arabe entier. Accepte la prononciation à la pause.',
  sentence: 'Identifie la dernière lecture complète de la phrase. Conserve les mots et leur ordre.',
};

/** The recognition request deliberately excludes the expected answer. */
export function buildVocalObservationPrompt(contentType: VocalContentType): string {
  return [
    'Écoute l’enregistrement d’un exercice oral en arabe standard. Tiens compte de l’accent et des hésitations naturelles.',
    listeningTasks[contentType],
    'Pour une parole identifiable, retourne quality = "clear" et le champ heard en caractères arabes, avec les voyelles audibles.',
    'Si la parole est ambiguë, trop brève ou incompréhensible, retourne quality = "uncertain" et heard vide.',
    'S’il n’y a que du silence, un souffle ou un bruit sans parole, retourne quality = "no-speech" et heard vide.',
    'Ne complète rien par déduction. Retourne uniquement le JSON demandé, sans commentaire ni note.',
  ].join('\n');
}

export const vocalObservationFields = {
  quality: 'Exactement "clear", "uncertain" ou "no-speech".',
  heard: 'Contenu effectivement entendu en arabe, ou chaîne vide.',
} as const;

export function parseVocalObservation(raw: string): unknown {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const { quality, heard } = parsed as Record<string, unknown>;
    if ((quality !== 'clear' && quality !== 'uncertain' && quality !== 'no-speech') || typeof heard !== 'string') return null;
    return { quality, heard };
  } catch {
    return null;
  }
}

export function assessVocalObservation(value: unknown, target: VocalTarget): VocalAssessment {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { status: 'uncertain', reason: 'invalid-response' };
  }
  const { quality, heard } = value as Record<string, unknown>;
  if (typeof heard !== 'string') return { status: 'uncertain', reason: 'invalid-response' };
  if (quality === 'no-speech' && !heard.trim()) return { status: 'uncertain', reason: 'silence' };
  if (quality === 'uncertain' && !heard.trim()) return { status: 'uncertain' };
  if (quality !== 'clear' || !heard.trim()) return { status: 'uncertain', reason: 'invalid-response' };
  return { status: arabicLanguageAdapter.compareVocalObservation(heard, target) };
}

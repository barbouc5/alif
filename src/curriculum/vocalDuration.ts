import type { VocalContentType } from './languages/linguisticAdapter';

export const LETTER_RECORDING_MS = 3800;
export const MIN_VOCAL_RECORDING_MS = 2000;
export const MAX_VOCAL_RECORDING_MS = 12000;

export function getVocalRecordingDuration(content: VocalContentType, letters: number, limit: number): number {
  const durations: Record<VocalContentType, number> = {
    letter: LETTER_RECORDING_MS,
    syllable: letters > 1 ? 4200 : 3400,
    word: 3200 + letters * 280,
    sentence: 4200 + letters * 240,
  };
  const cap = Math.max(MIN_VOCAL_RECORDING_MS, Math.min(MAX_VOCAL_RECORDING_MS, limit));
  return Math.min(durations[content], cap);
}

/**
 * Typed compatibility facade for the Arabic numbers curriculum (0..20)
 * (ALIF-CURRICULUM-RESOURCES-01).
 *
 * Single source of truth:
 * - `src/curriculum/resources/ar/numbers.json`
 *
 * Derived fields (`quantity`, `tens`, `units`) and lookup maps remain computed in TypeScript.
 */

import rawNumbers from '../curriculum/resources/ar/numbers.json';
import {
  assertValidResource,
  validateNumbersResource,
} from '../curriculum/resourceValidator.ts';

export type NumberLevelId = 'level-10' | 'level-20';

export interface NumberLevelDefinition {
  id: NumberLevelId;
  min: number;
  max: number;
  label: string;
  shortLabel: string;
  titleFr: string;
  descriptionFr: string;
}

export interface ArabicNumberItem {
  id: string;
  value: number;
  /** Western Arabic numeral string (always rendered LTR: "0".."20", never "٠".."٢٠"). */
  display: string;
  /** Standard vocalized Modern Standard Arabic name. */
  arabicName: string;
  slug: string;
  /** Relative path under public/ for offline local MP3 playback. */
  audioFile: string;
  quantity: number;
  tens: number;
  units: number;
}

const VALIDATED_NUMBERS = assertValidResource(
  validateNumbersResource(rawNumbers, { expectedLanguageId: 'ar' }),
  'src/curriculum/resources/ar/numbers.json'
);

export const DEFAULT_NUMBER_LEVEL: NumberLevelId =
  VALIDATED_NUMBERS.defaultLevelId as NumberLevelId;

/**
 * Extensible level definitions (structured to support future levels up to 100 without refactoring).
 */
export const NUMBER_LEVELS: readonly NumberLevelDefinition[] =
  VALIDATED_NUMBERS.levels as readonly NumberLevelDefinition[];

export const ARABIC_NUMBERS_CATALOG: readonly ArabicNumberItem[] = VALIDATED_NUMBERS.numbers.map(
  (item) => ({
    id: item.id,
    value: item.value,
    display: item.display,
    arabicName: item.arabicName,
    slug: item.slug,
    audioFile: item.audioFile,
    quantity: item.value,
    tens: Math.floor(item.value / 10),
    units: item.value % 10,
  })
);

export const ARABIC_NUMBER_BY_VALUE: ReadonlyMap<number, ArabicNumberItem> = new Map(
  ARABIC_NUMBERS_CATALOG.map((item) => [item.value, item])
);

export function getNumberLevelDefinition(levelId: NumberLevelId): NumberLevelDefinition {
  return NUMBER_LEVELS.find((lvl) => lvl.id === levelId) || NUMBER_LEVELS[0];
}

export function getNumbersForLevel(levelId: NumberLevelId): ArabicNumberItem[] {
  const def = getNumberLevelDefinition(levelId);
  return ARABIC_NUMBERS_CATALOG.filter((n) => n.value >= def.min && n.value <= def.max);
}

export function isValidNumberLevelId(value: unknown): value is NumberLevelId {
  return value === 'level-10' || value === 'level-20';
}

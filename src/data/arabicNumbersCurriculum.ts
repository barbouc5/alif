/**
 * Typed compatibility facade for the Arabic numbers curriculum (0..20 and dynamic ranges up to 100)
 * (ALIF-CURRICULUM-RESOURCES-01 / ALIF-CURRICULUM-13).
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
  /** Western Arabic numeral string (always rendered LTR: "0".."100", never "٠".."١٠٠"). */
  display: string;
  /** Standard vocalized Modern Standard Arabic name. */
  arabicName: string;
  slug: string;
  /** Relative path under public/ for offline local MP3 playback. */
  audioFile: string;
  audioVoice?: string;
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
    ...(item.audioVoice ? { audioVoice: item.audioVoice } : {}),
    quantity: item.value,
    tens: Math.floor(item.value / 10),
    units: item.value % 10,
  })
);

export const ARABIC_NUMBER_BY_VALUE: ReadonlyMap<number, ArabicNumberItem> = new Map(
  ARABIC_NUMBERS_CATALOG.map((item) => [item.value, item])
);

const TENS: Readonly<Record<number, string>> = {
  2: ARABIC_NUMBER_BY_VALUE.get(20)!.arabicName,
  3: 'ثَلَاثُونَ', 4: 'أَرْبَعُونَ', 5: 'خَمْسُونَ',
  6: 'سِتُّونَ', 7: 'سَبْعُونَ', 8: 'ثَمَانُونَ', 9: 'تِسْعُونَ',
};

export function getArabicNumberName(value: number): string {
  if (value < 0) return `سَالِب ${getArabicNumberName(-value)}`;
  const staticItem = ARABIC_NUMBER_BY_VALUE.get(value);
  if (staticItem) return staticItem.arabicName;
  if (value === 100) return 'مِئَة';
  if (value > 100) return String(value);

  const t = Math.floor(value / 10);
  const u = value % 10;
  if (u === 0) {
    return TENS[t] || String(value);
  }
  const uName = ARABIC_NUMBER_BY_VALUE.get(u)?.arabicName ?? String(u);
  const tName = TENS[t] || '';
  return `${uName} وَ${tName}`;
}

export function getArabicNumberItem(value: number): ArabicNumberItem {
  const existing = ARABIC_NUMBER_BY_VALUE.get(value);
  if (existing) return existing;
  const arabicName = getArabicNumberName(value);
  return {
    id: `num_${value}`,
    value,
    display: String(value),
    arabicName,
    slug: `num_${value}`,
    audioFile: `audio/ar/numbers/ar_number_${value}.mp3`,
    quantity: value,
    tens: Math.floor(value / 10),
    units: value % 10,
  };
}

export function getNumberLevelDefinition(levelId: NumberLevelId): NumberLevelDefinition {
  return NUMBER_LEVELS.find((lvl) => lvl.id === levelId) || NUMBER_LEVELS[0];
}

export function getNumbersForLevel(levelId: NumberLevelId): ArabicNumberItem[] {
  const def = getNumberLevelDefinition(levelId);
  const items: ArabicNumberItem[] = [];
  for (let v = def.min; v <= def.max; v += 1) {
    items.push(getArabicNumberItem(v));
  }
  return items;
}

export function isValidNumberLevelId(value: unknown): value is NumberLevelId {
  return value === 'level-10' || value === 'level-20';
}

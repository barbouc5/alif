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

export const DEFAULT_NUMBER_LEVEL: NumberLevelId = 'level-10';

/**
 * Extensible level definitions (structured to support future levels up to 100 without refactoring).
 */
export const NUMBER_LEVELS: readonly NumberLevelDefinition[] = [
  {
    id: 'level-10',
    min: 0,
    max: 10,
    label: '0 à 10',
    shortLabel: '0–10',
    titleFr: 'Niveau 1 · Découverte',
    descriptionFr: 'Les chiffres et nombres de 0 à 10',
  },
  {
    id: 'level-20',
    min: 0,
    max: 20,
    label: '0 à 20',
    shortLabel: '0–20',
    titleFr: 'Niveau 2 · Progression',
    descriptionFr: 'Les nombres de 0 à 20 (dizaine et unités)',
  },
] as const;

interface RawNumberSeed {
  value: number;
  arabicName: string;
  slug: string;
}

const RAW_NUMBERS_0_TO_20: readonly RawNumberSeed[] = [
  { value: 0, arabicName: 'صِفْر', slug: 'sifr' },
  { value: 1, arabicName: 'وَاحِد', slug: 'wahid' },
  { value: 2, arabicName: 'اِثْنَان', slug: 'ithnan' },
  { value: 3, arabicName: 'ثَلَاثَة', slug: 'thalatha' },
  { value: 4, arabicName: 'أَرْبَعَة', slug: 'arbaa' },
  { value: 5, arabicName: 'خَمْسَة', slug: 'khamsa' },
  { value: 6, arabicName: 'سِتَّة', slug: 'sitta' },
  { value: 7, arabicName: 'سَبْعَة', slug: 'saba' },
  { value: 8, arabicName: 'ثَمَانِيَة', slug: 'thamaniya' },
  { value: 9, arabicName: 'تِسْعَة', slug: 'tisa' },
  { value: 10, arabicName: 'عَشَرَة', slug: 'ashara' },
  { value: 11, arabicName: 'أَحَدَ عَشَرَ', slug: 'ahada_ashar' },
  { value: 12, arabicName: 'اِثْنَا عَشَرَ', slug: 'ithna_ashar' },
  { value: 13, arabicName: 'ثَلَاثَةَ عَشَرَ', slug: 'thalathata_ashar' },
  { value: 14, arabicName: 'أَرْبَعَةَ عَشَرَ', slug: 'arbaata_ashar' },
  { value: 15, arabicName: 'خَمْسَةَ عَشَرَ', slug: 'khamsata_ashar' },
  { value: 16, arabicName: 'سِتَّةَ عَشَرَ', slug: 'sittata_ashar' },
  { value: 17, arabicName: 'سَبْعَةَ عَشَرَ', slug: 'sabata_ashar' },
  { value: 18, arabicName: 'ثَمَانِيَةَ عَشَرَ', slug: 'thamaniyata_ashar' },
  { value: 19, arabicName: 'تِسْعَةَ عَشَرَ', slug: 'tisata_ashar' },
  { value: 20, arabicName: 'عِشْرُونَ', slug: 'ishrun' },
] as const;

export const ARABIC_NUMBERS_CATALOG: readonly ArabicNumberItem[] = RAW_NUMBERS_0_TO_20.map(
  (seed) => {
    const padded = String(seed.value).padStart(2, '0');
    return {
      id: `num_${padded}`,
      value: seed.value,
      display: String(seed.value),
      arabicName: seed.arabicName,
      slug: seed.slug,
      audioFile: `audio/ar/numbers/ar_number_${padded}_${seed.slug}.mp3`,
      quantity: seed.value,
      tens: Math.floor(seed.value / 10),
      units: seed.value % 10,
    };
  }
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

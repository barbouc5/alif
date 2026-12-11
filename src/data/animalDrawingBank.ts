/**
 * Typed compatibility facade for shared animal outline shapes and the Arabic
 * animal drawing bank (ALIF-CURRICULUM-RESOURCES-01).
 *
 * Single source of truth:
 * - `src/curriculum/resources/shared/animal-shapes.json`
 * - `src/curriculum/resources/ar/animal-drawing-bank.json`
 *
 * Strictly validated with letter and shape cross-references at load time.
 */

import rawAnimalShapes from '../curriculum/resources/shared/animal-shapes.json';
import rawAnimalDrawingBank from '../curriculum/resources/ar/animal-drawing-bank.json';
import {
  assertValidResource,
  validateAnimalDrawingBankResource,
  validateAnimalShapesResource,
} from '../curriculum/resourceValidator.ts';
import { ARABIC_LETTERS } from './arabicCurriculum.ts';

export type AnimalShapeKey =
  | 'lion'
  | 'rabbit'
  | 'octopus'
  | 'cow'
  | 'duck'
  | 'owl'
  | 'crocodile'
  | 'whale'
  | 'fox'
  | 'snake'
  | 'camel'
  | 'chicken'
  | 'horse'
  | 'sheep'
  | 'ladybug'
  | 'bear'
  | 'rooster'
  | 'dolphin'
  | 'wolf'
  | 'hedgehog'
  | 'reindeer'
  | 'mouse'
  | 'giraffe'
  | 'turtle'
  | 'fish'
  | 'squirrel'
  | 'butterfly'
  | 'shark'
  | 'falcon'
  | 'sparrow'
  | 'frog'
  | 'peacock'
  | 'gazelle'
  | 'spider'
  | 'elephant'
  | 'cat'
  | 'monkey'
  | 'dog'
  | 'stork'
  | 'goat'
  | 'tiger'
  | 'bee'
  | 'goose'
  | 'dragonfly';

export interface AnimalTemplate {
  id: string;
  letterId: string;
  targetChar: string;
  startsWithLetter: boolean;
  arabicWord: string;
  translit: string;
  french: string;
  shape: AnimalShapeKey;
}

/**
 * Simple, child-friendly SVG outline primitives in A4 portrait viewBox (0 0 210 297).
 * Scaled generously to fill the virtual A4 sheet while leaving comfortable margins.
 */
export interface AnimalShapeGeometry {
  paths: string[];
  circles?: Array<{ cx: number; cy: number; r: number }>;
  ellipses?: Array<{ cx: number; cy: number; rx: number; ry: number }>;
}

const VALIDATED_ANIMAL_SHAPES = assertValidResource(
  validateAnimalShapesResource(rawAnimalShapes),
  'src/curriculum/resources/shared/animal-shapes.json'
);

const VALID_LETTER_IDS = new Set(ARABIC_LETTERS.map((letter) => letter.id));
const VALID_SHAPE_KEYS = new Set(Object.keys(VALIDATED_ANIMAL_SHAPES.shapes));

const VALIDATED_ANIMAL_DRAWING_BANK = assertValidResource(
  validateAnimalDrawingBankResource(rawAnimalDrawingBank, {
    expectedLanguageId: 'ar',
    validLetterIds: VALID_LETTER_IDS,
    validShapeKeys: VALID_SHAPE_KEYS,
  }),
  'src/curriculum/resources/ar/animal-drawing-bank.json'
);

export const ANIMAL_SHAPES: Record<AnimalShapeKey, AnimalShapeGeometry> =
  VALIDATED_ANIMAL_SHAPES.shapes as Record<AnimalShapeKey, AnimalShapeGeometry>;

export const ANIMAL_DRAWING_BANK: AnimalTemplate[] =
  VALIDATED_ANIMAL_DRAWING_BANK.items as AnimalTemplate[];

export function getAnimalsForLetter(letterId: string): AnimalTemplate[] {
  const list = ANIMAL_DRAWING_BANK.filter((a) => a.letterId === letterId);
  // Always prioritize animals whose name starts with the selected letter
  return [...list].sort((a, b) => Number(b.startsWithLetter) - Number(a.startsWithLetter));
}

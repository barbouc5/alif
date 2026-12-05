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

export const ANIMAL_SHAPES: Record<AnimalShapeKey, AnimalShapeGeometry> = {
  lion: {
    paths: [
      // Scalloped mane
      'M 105 32 C 122 20, 145 26, 152 44 C 170 46, 182 66, 174 84 C 186 100, 180 124, 162 132 C 160 150, 142 162, 124 156 C 114 168, 96 168, 86 156 C 68 162, 50 150, 48 132 C 30 124, 24 100, 36 84 C 28 66, 40 46, 58 44 C 65 26, 88 20, 105 32 Z',
      // Smile & nose
      'M 97 104 L 113 104 L 105 113 Z',
      'M 105 113 L 105 122',
      'M 90 122 Q 105 133 120 122',
      // Body & paws
      'M 64 154 C 52 185, 50 225, 58 256 L 84 256 L 86 218 L 124 218 L 126 256 L 152 256 C 160 225, 158 185, 146 154',
      // Tail with tuft
      'M 155 218 C 184 212, 192 175, 178 158',
    ],
    circles: [
      { cx: 105, cy: 96, r: 44 }, // Inner face
      { cx: 70, cy: 56, r: 11 }, // Left ear
      { cx: 140, cy: 56, r: 11 }, // Right ear
      { cx: 88, cy: 86, r: 6 },
      { cx: 122, cy: 86, r: 6 },
      { cx: 176, cy: 150, r: 11 }, // Tail tuft
    ],
  },
  rabbit: {
    paths: [
      // Left & right long ears
      'M 82 92 C 62 28, 88 20, 96 86',
      'M 114 86 C 122 20, 148 28, 128 92',
      // Head & cheeks
      'M 72 96 C 54 114, 58 148, 86 156',
      'M 138 96 C 156 114, 152 148, 124 156',
      'M 82 92 Q 105 84 128 92',
      // Mouth & whiskers
      'M 99 130 L 111 130 L 105 136 Z',
      'M 94 142 Q 105 150 116 142',
      'M 52 126 L 74 130 M 52 138 L 74 136',
      'M 158 126 L 136 130 M 158 138 L 136 136',
      // Body & feet
      'M 76 156 C 54 184, 52 230, 68 256 L 142 256 C 158 230, 156 184, 134 156',
      'M 76 256 C 64 268, 92 270, 96 256',
      'M 114 256 C 118 270, 146 268, 134 256',
    ],
    circles: [
      { cx: 90, cy: 116, r: 6 },
      { cx: 120, cy: 116, r: 6 },
      { cx: 156, cy: 230, r: 14 }, // Fluffy tail
    ],
    ellipses: [{ cx: 105, cy: 206, rx: 24, ry: 32 }],
  },
  octopus: {
    paths: [
      // Big dome head
      'M 50 138 C 40 62, 72 30, 105 30 C 138 30, 170 62, 160 138',
      // Smile
      'M 88 120 Q 105 135 122 120',
      // 6 wavy tentacles spanning bottom
      'M 50 138 C 28 164, 24 218, 42 246 C 52 260, 64 240, 62 218 C 60 194, 68 176, 74 164',
      'M 74 164 C 66 202, 66 246, 80 264 C 90 272, 96 252, 92 222 C 90 198, 92 178, 96 168',
      'M 96 168 C 96 202, 100 246, 105 266 C 112 266, 114 202, 114 168',
      'M 114 168 C 118 178, 120 198, 118 222 C 114 252, 120 272, 130 264 C 144 246, 144 202, 136 164',
      'M 136 164 C 142 176, 150 194, 148 218 C 146 240, 158 260, 168 246 C 186 218, 182 164, 160 138',
    ],
    circles: [
      { cx: 84, cy: 96, r: 9 },
      { cx: 126, cy: 96, r: 9 },
      { cx: 42, cy: 230, r: 5 },
      { cx: 168, cy: 230, r: 5 },
    ],
  },
  cow: {
    paths: [
      // Horns & ears
      'M 68 58 C 52 38, 66 26, 78 48',
      'M 142 58 C 158 38, 144 26, 132 48',
      'M 56 70 C 30 64, 28 84, 52 90',
      'M 154 70 C 180 64, 182 84, 158 90',
      // Head & snout
      'M 64 56 Q 105 42 146 56 L 154 106 Q 105 148 56 106 Z',
      'M 62 104 Q 105 94 148 104',
      'M 90 124 Q 105 134 120 124',
      // Body & legs
      'M 58 142 C 34 156, 34 214, 50 228 L 54 266 L 78 266 L 80 230 L 130 230 L 132 266 L 156 266 L 160 228 C 176 214, 176 156, 152 142',
      // Tail
      'M 168 184 C 188 190, 190 224, 182 242',
    ],
    circles: [
      { cx: 84, cy: 82, r: 6 },
      { cx: 126, cy: 82, r: 6 },
      { cx: 88, cy: 114, r: 4 },
      { cx: 122, cy: 114, r: 4 },
    ],
    ellipses: [
      { cx: 84, cy: 184, rx: 18, ry: 14 },
      { cx: 132, cy: 174, rx: 14, ry: 18 },
    ],
  },
  duck: {
    paths: [
      // Head + beak
      'M 124 62 C 136 32, 82 26, 68 58 C 60 76, 70 96, 82 110',
      'M 124 66 L 164 72 C 170 78, 164 88, 126 88',
      // Neck & plump body
      'M 82 110 C 44 128, 34 176, 52 212 C 74 246, 148 244, 176 196 C 186 176, 184 154, 166 154 C 154 154, 146 164, 134 154 C 120 140, 118 110, 124 88',
      // Wing
      'M 78 164 C 102 150, 144 158, 146 184 C 146 206, 102 212, 78 190 Z',
      // Legs & webbed feet
      'M 94 234 L 94 264 L 74 268 M 94 264 L 106 268',
      'M 128 234 L 128 264 L 112 268 M 128 264 L 142 268',
    ],
    circles: [{ cx: 104, cy: 58, r: 6 }],
  },
  owl: {
    paths: [
      // Ear tufts & top of head
      'M 54 52 L 44 28 L 76 44 Q 105 34 134 44 L 166 28 L 156 52',
      // Oval body
      'M 54 52 C 30 98, 34 196, 64 236 C 84 260, 126 260, 146 236 C 176 196, 180 98, 156 52',
      // Beak
      'M 97 104 L 113 104 L 105 122 Z',
      // Belly & wings
      'M 60 156 C 42 184, 48 214, 68 224',
      'M 150 156 C 168 184, 162 214, 142 224',
      'M 74 160 Q 105 144 136 160 C 142 204, 128 238, 105 238 C 82 238, 68 204, 74 160',
      // Feet & branch
      'M 82 252 L 82 268 M 72 268 L 92 268',
      'M 128 252 L 128 268 M 118 268 L 138 268',
      'M 32 268 L 178 268',
    ],
    circles: [
      { cx: 80, cy: 88, r: 22 },
      { cx: 130, cy: 88, r: 22 },
      { cx: 80, cy: 88, r: 8 },
      { cx: 130, cy: 88, r: 8 },
    ],
  },
  crocodile: {
    paths: [
      // Upper snout & eyes bump
      'M 26 118 C 24 98, 46 92, 84 96 C 92 78, 114 78, 120 96 C 154 96, 178 122, 178 158 C 178 204, 150 236, 104 246 C 60 256, 32 232, 34 206 C 36 184, 72 198, 104 204',
      // Lower jaw & friendly teeth
      'M 26 118 L 88 120 L 98 112',
      'M 36 118 L 42 128 L 48 119 L 56 128 L 62 119 L 70 128 L 76 119',
      // Back scales
      'M 134 98 L 146 86 L 154 106 L 170 100 L 170 120 L 186 124 L 178 140',
      // Legs
      'M 72 142 L 54 164 L 78 168',
      'M 142 198 L 166 218 L 142 226',
    ],
    circles: [
      { cx: 102, cy: 92, r: 7 },
      { cx: 40, cy: 106, r: 3 },
    ],
  },
  whale: {
    paths: [
      // Huge friendly whale body
      'M 30 166 C 28 96, 86 68, 146 86 C 180 96, 188 134, 178 168 C 170 194, 146 214, 122 220 C 118 242, 138 258, 162 256 C 142 272, 112 268, 102 246 C 92 268, 62 272, 42 256 C 66 258, 86 242, 82 220 C 48 214, 32 192, 30 166 Z',
      // Belly stripes
      'M 34 176 Q 90 198 158 178',
      'M 58 190 L 58 214 M 80 195 L 80 218 M 102 197 L 102 220',
      // Smile
      'M 34 156 Q 58 166 76 150',
      // Water spout!
      'M 105 70 C 102 44, 82 32, 68 42',
      'M 105 70 C 108 44, 128 32, 142 42',
    ],
    circles: [{ cx: 64, cy: 126, r: 7 }],
  },
  fox: {
    paths: [
      // Pointy ears
      'M 56 76 L 44 30 L 84 54',
      'M 154 76 L 166 30 L 126 54',
      // Fox head diamond
      'M 84 54 Q 105 46 126 54',
      'M 56 76 C 42 100, 62 128, 105 142 C 148 128, 168 100, 154 76',
      // Cheek markings
      'M 54 102 Q 80 108 105 140 Q 130 108 156 102',
      // Body & legs
      'M 78 136 C 58 168, 56 220, 68 258 L 94 258 L 96 210 L 114 210 L 116 258 L 142 258 C 152 220, 150 168, 132 136',
      // Bushy tail
      'M 142 232 C 186 226, 196 164, 168 142 C 154 160, 148 194, 146 218',
    ],
    circles: [
      { cx: 84, cy: 90, r: 6 },
      { cx: 126, cy: 90, r: 6 },
      { cx: 105, cy: 138, r: 6 },
    ],
  },
  snake: {
    paths: [
      // S-shaped friendly snake filling A4
      'M 105 42 C 138 42, 148 76, 118 88 C 72 104, 48 134, 86 158 C 134 186, 168 194, 142 228 C 118 258, 58 262, 40 242',
      'M 105 42 C 74 42, 68 72, 92 84 C 46 102, 26 144, 68 174 C 114 206, 136 206, 118 228 C 102 246, 56 244, 40 242',
      // Little tongue
      'M 136 62 L 154 62 M 154 62 L 162 56 M 154 62 L 162 68',
    ],
    circles: [
      { cx: 114, cy: 56, r: 6 },
      { cx: 92, cy: 62, r: 5 },
    ],
  },
  camel: {
    paths: [
      // Head & long curved neck
      'M 34 86 C 24 88, 24 106, 42 106 L 56 106 C 58 142, 54 180, 68 198',
      'M 34 86 C 36 68, 54 64, 64 74 C 72 64, 82 70, 76 86 C 72 118, 72 150, 88 156',
      // Big hump & back
      'M 88 156 C 100 100, 142 100, 154 156 C 172 162, 178 182, 172 204',
      // Tail & 4 legs
      'M 172 184 L 186 218',
      'M 68 198 L 68 264 L 84 264 L 84 206',
      'M 92 206 L 92 264 L 108 264 L 108 208',
      'M 126 208 L 126 264 L 142 264 L 142 206',
      'M 150 204 L 150 264 L 166 264 L 166 198',
    ],
    circles: [{ cx: 52, cy: 82, r: 5 }],
  },
  chicken: {
    paths: [
      // Comb
      'M 78 60 C 78 40, 94 40, 94 56 C 98 38, 114 42, 112 58',
      // Head, beak, body
      'M 78 60 C 62 66, 62 96, 74 114 C 46 138, 46 198, 86 214 L 138 214 C 174 200, 178 142, 158 114 C 150 132, 134 136, 122 126 C 118 102, 120 74, 112 58',
      // Beak
      'M 64 82 L 44 88 L 64 96',
      // Wing
      'M 86 144 C 112 134, 142 150, 136 178 C 128 196, 90 194, 82 168 Z',
      // Legs
      'M 94 214 L 94 260 M 80 264 L 106 264',
      'M 128 214 L 128 260 M 114 264 L 140 264',
    ],
    circles: [{ cx: 82, cy: 78, r: 5 }],
  },
  horse: {
    paths: [
      // Ears & head
      'M 62 56 L 60 32 L 78 50 L 94 34 L 94 58',
      'M 62 56 L 34 94 C 30 108, 44 120, 60 112 L 80 96',
      // Flowing mane & back
      'M 94 58 C 114 78, 116 110, 108 134 L 154 134 C 174 134, 180 160, 174 190',
      // Neck & belly
      'M 80 96 L 74 148 C 66 164, 68 186, 78 196 L 158 196',
      // 4 legs
      'M 78 196 L 74 264 L 90 264 L 94 196',
      'M 102 196 L 102 264 L 116 264 L 116 196',
      'M 136 196 L 136 264 L 150 264 L 150 196',
      'M 158 194 L 160 264 L 174 264 L 174 190',
      // Flowing tail
      'M 174 146 C 194 156, 196 198, 184 224',
    ],
    circles: [{ cx: 66, cy: 72, r: 5 }],
  },
  sheep: {
    paths: [
      // Fluffy cloud wool contour
      'M 72 68 C 72 44, 104 38, 120 56 C 144 46, 172 68, 162 96 C 186 114, 182 152, 160 166 C 166 196, 138 220, 108 212 C 80 226, 46 206, 50 176 C 28 158, 30 118, 52 102 C 44 82, 58 64, 72 68 Z',
      // Cute face oval & ears
      'M 68 112 C 46 106, 42 122, 62 128',
      'M 116 112 C 138 106, 142 122, 122 128',
      // Smile
      'M 82 146 Q 92 154 102 146',
      // 4 thin legs
      'M 68 210 L 68 264 L 82 264 L 82 214',
      'M 94 214 L 94 264 L 108 264 L 108 212',
      'M 124 212 L 124 264 L 138 264 L 138 208',
      'M 148 202 L 148 264 L 160 264 L 160 194',
    ],
    circles: [
      { cx: 82, cy: 124, r: 5 },
      { cx: 102, cy: 124, r: 5 },
    ],
    ellipses: [{ cx: 92, cy: 130, rx: 24, ry: 30 }],
  },
  ladybug: {
    paths: [
      // Antennae
      'M 88 64 C 78 36, 62 34, 58 46',
      'M 122 64 C 132 36, 148 34, 152 46',
      // Head
      'M 68 92 C 74 60, 136 60, 142 92',
      // Center wing divider
      'M 105 92 L 105 248',
      // 6 legs
      'M 52 126 L 26 114',
      'M 42 168 L 18 168',
      'M 50 212 L 26 226',
      'M 158 126 L 184 114',
      'M 168 168 L 192 168',
      'M 160 212 L 184 226',
    ],
    circles: [
      { cx: 105, cy: 170, r: 78 }, // Round shell
      { cx: 74, cy: 138, r: 13 },
      { cx: 136, cy: 138, r: 13 },
      { cx: 68, cy: 184, r: 14 },
      { cx: 142, cy: 184, r: 14 },
      { cx: 82, cy: 222, r: 10 },
      { cx: 128, cy: 222, r: 10 },
      { cx: 90, cy: 78, r: 4 },
      { cx: 120, cy: 78, r: 4 },
    ],
  },
  bear: {
    paths: [
      // Ears
      'M 56 62 C 36 42, 62 22, 82 44',
      'M 154 62 C 174 42, 148 22, 128 44',
      // Snout & smile
      'M 98 98 L 112 98 L 105 106 Z',
      'M 94 112 Q 105 120 116 112',
      // Arms & chubby body
      'M 64 134 C 34 150, 32 196, 56 206',
      'M 146 134 C 176 150, 178 196, 154 206',
      'M 58 156 C 46 196, 52 246, 80 258 L 130 258 C 158 246, 164 196, 152 156',
    ],
    circles: [
      { cx: 105, cy: 90, r: 46 }, // Head
      { cx: 86, cy: 80, r: 5 },
      { cx: 124, cy: 80, r: 5 },
      { cx: 68, cy: 252, r: 18 }, // Left paw
      { cx: 142, cy: 252, r: 18 }, // Right paw
    ],
    ellipses: [
      { cx: 105, cy: 106, rx: 18, ry: 14 }, // Snout
      { cx: 105, cy: 194, rx: 30, ry: 38 }, // Belly
    ],
  },
  rooster: {
    paths: [
      // Tall comb
      'M 64 56 C 58 30, 76 28, 78 48 C 84 26, 104 28, 102 52 C 110 34, 124 42, 114 60',
      // Beak & wattle
      'M 54 76 L 34 82 L 54 90',
      'M 58 92 C 52 108, 66 112, 68 96',
      // Body & fancy tail feathers
      'M 64 56 C 48 68, 52 94, 68 112 C 46 140, 50 198, 90 212 L 134 212 C 156 200, 164 172, 152 146 C 176 112, 190 78, 174 56 C 164 78, 150 96, 138 118 C 154 88, 160 58, 146 44 C 138 70, 128 96, 120 120',
      // Legs
      'M 94 212 L 94 262 M 80 264 L 108 264',
      'M 126 212 L 126 262 M 112 264 L 140 264',
    ],
    circles: [{ cx: 72, cy: 74, r: 5 }],
  },
  dolphin: {
    paths: [
      // Jumping arched dolphin
      'M 34 198 C 40 112, 92 64, 144 96 C 170 112, 184 146, 188 158 L 166 156 C 152 178, 128 148, 92 162 C 70 170, 58 196, 56 226 C 72 238, 80 254, 64 264 C 50 254, 42 246, 36 254 C 24 242, 26 220, 34 198 Z',
      // Dorsal fin & side fin
      'M 96 86 C 102 52, 126 48, 124 88',
      'M 114 152 C 106 184, 122 196, 132 164',
    ],
    circles: [{ cx: 158, cy: 130, r: 5 }],
  },
  wolf: {
    paths: [
      'M 56 74 L 46 28 L 84 54 L 126 54 L 164 28 L 154 74',
      'M 56 74 C 42 100, 62 128, 105 142 C 148 128, 168 100, 154 74',
      'M 78 136 C 58 170, 58 220, 70 258 L 94 258 L 96 206 L 114 206 L 116 258 L 140 258 C 152 220, 152 170, 132 136',
      'M 142 224 C 178 214, 192 170, 174 134 C 156 154, 148 184, 146 212',
      'M 92 122 Q 105 130 118 122',
    ],
    circles: [
      { cx: 84, cy: 88, r: 5 },
      { cx: 126, cy: 88, r: 5 },
      { cx: 105, cy: 112, r: 6 },
    ],
  },
  hedgehog: {
    paths: [
      // Spiky rounded dome
      'M 38 196 C 28 164, 34 134, 48 118 L 44 98 L 66 96 L 74 74 L 96 82 L 112 64 L 130 82 L 154 76 L 158 100 L 180 106 L 172 132 L 186 156 L 166 196 Z',
      // Friendly snout face on right
      'M 122 146 C 146 136, 186 156, 188 182 C 188 196, 156 198, 126 196',
      // Legs
      'M 64 196 L 64 226 L 82 226 L 82 196',
      'M 128 196 L 128 226 L 146 226 L 146 196',
    ],
    circles: [
      { cx: 150, cy: 164, r: 5 },
      { cx: 186, cy: 180, r: 6 },
    ],
  },
  reindeer: {
    paths: [
      // Antlers left & right
      'M 84 68 C 74 38, 52 24, 42 26 M 66 44 L 58 22 M 74 52 L 84 32',
      'M 126 68 C 136 38, 158 24, 168 26 M 144 44 L 152 22 M 136 52 L 126 32',
      // Ears & head
      'M 72 78 L 48 70 L 66 92',
      'M 138 78 L 162 70 L 144 92',
      'M 72 78 Q 105 64 138 78 C 146 112, 130 142, 105 144 C 80 142, 64 112, 72 78 Z',
      // Body & legs
      'M 78 140 C 60 172, 62 214, 72 262 L 90 262 L 92 212 L 118 212 L 120 262 L 138 262 C 148 214, 150 172, 132 140',
    ],
    circles: [
      { cx: 88, cy: 100, r: 5 },
      { cx: 122, cy: 100, r: 5 },
      { cx: 105, cy: 126, r: 10 }, // Red Rudolph nose!
    ],
  },
  mouse: {
    paths: [
      // Pointy face & body
      'M 42 152 C 62 118, 128 110, 154 148 C 172 174, 162 222, 124 226 L 60 226 C 36 224, 28 176, 42 152 Z',
      // Long curly tail
      'M 162 198 C 194 198, 198 148, 174 138',
      // Whiskers
      'M 22 158 L 44 162 M 22 174 L 44 170',
    ],
    circles: [
      { cx: 68, cy: 102, r: 28 }, // Big left ear
      { cx: 112, cy: 96, r: 28 }, // Big right ear
      { cx: 56, cy: 150, r: 5 },
      { cx: 34, cy: 164, r: 6 },
    ],
  },
  giraffe: {
    paths: [
      // Ossicones & ears
      'M 86 42 L 82 22 M 114 42 L 118 22',
      'M 76 52 L 54 46 L 68 64',
      'M 124 52 L 146 46 L 132 64',
      // Head & very long neck (perfect for A4 portrait!)
      'M 76 52 Q 100 38 124 52 L 126 84 Q 100 98 74 84 Z',
      'M 84 88 L 76 174 C 58 180, 56 210, 68 224',
      'M 114 88 L 124 168 C 154 168, 166 196, 158 224',
      // 4 legs & tail
      'M 68 224 L 68 272 L 82 272 L 84 224',
      'M 94 224 L 94 272 L 108 272 L 108 224',
      'M 124 224 L 124 272 L 138 272 L 138 224',
      'M 146 224 L 146 272 L 158 272 L 158 224',
      'M 162 192 L 180 232',
    ],
    circles: [
      { cx: 82, cy: 20, r: 4 },
      { cx: 118, cy: 20, r: 4 },
      { cx: 88, cy: 64, r: 5 },
      { cx: 112, cy: 64, r: 5 },
      { cx: 96, cy: 122, r: 7 },
      { cx: 104, cy: 152, r: 8 },
      { cx: 114, cy: 196, r: 10 },
      { cx: 140, cy: 196, r: 8 },
    ],
  },
  turtle: {
    paths: [
      // Shell dome & bottom rim
      'M 42 182 C 42 104, 156 104, 156 182 Z',
      'M 36 182 L 162 182',
      // Shell hexagon pattern
      'M 74 134 L 124 134 L 136 160 L 116 182 L 82 182 L 62 160 Z',
      'M 74 134 L 60 118 M 124 134 L 138 118',
      // Head & smile
      'M 156 154 C 186 138, 198 164, 184 182 C 174 192, 156 186, 156 182',
      'M 168 172 Q 178 178 186 170',
      // Tail & legs
      'M 42 174 L 22 184 L 44 186',
      'M 58 182 L 54 226 L 82 226 L 84 182',
      'M 118 182 L 118 226 L 146 226 L 142 182',
    ],
    circles: [{ cx: 174, cy: 156, r: 4 }],
  },
  fish: {
    paths: [
      // Big plump fish body & tail
      'M 32 148 C 56 84, 134 84, 160 148 C 134 212, 56 212, 32 148 Z',
      'M 156 148 L 190 104 L 182 148 L 190 192 L 156 148',
      // Dorsal & ventral fins
      'M 78 96 C 88 64, 122 64, 128 102',
      'M 86 198 C 94 226, 118 226, 122 198',
      // Smile & gill
      'M 34 152 Q 48 160 58 150',
      'M 74 114 Q 84 148 74 182',
    ],
    circles: [
      { cx: 56, cy: 132, r: 6 },
      { cx: 24, cy: 108, r: 6 },
      { cx: 34, cy: 84, r: 8 },
      { cx: 26, cy: 60, r: 5 },
    ],
  },
  squirrel: {
    paths: [
      // Big curly tail
      'M 122 232 C 174 236, 196 168, 178 106 C 164 60, 124 72, 132 118 C 138 148, 138 180, 122 198',
      // Ears, head, body
      'M 64 78 L 62 48 L 80 68',
      'M 84 68 L 96 46 L 102 72',
      'M 64 78 C 44 92, 46 126, 72 136 C 54 166, 56 218, 72 246 L 122 246 C 132 212, 128 164, 108 134 C 118 112, 116 86, 102 72',
      // Tiny paws holding acorn
      'M 64 168 L 42 162 L 42 178 L 64 182',
    ],
    circles: [
      { cx: 70, cy: 96, r: 5 },
      { cx: 40, cy: 170, r: 10 }, // Acorn
    ],
  },
  butterfly: {
    paths: [
      // Body & head
      'M 98 92 L 112 92 L 114 236 C 114 252, 96 252, 96 236 Z',
      // Antennae
      'M 98 72 C 86 42, 68 38, 62 48',
      'M 112 72 C 124 42, 142 38, 148 48',
      // Upper left & right wings
      'M 98 114 C 36 52, 16 106, 36 154 C 48 176, 82 170, 96 156',
      'M 112 114 C 174 52, 194 106, 174 154 C 162 176, 128 170, 114 156',
      // Lower left & right wings
      'M 96 164 C 44 176, 34 246, 68 258 C 86 264, 96 234, 96 210',
      'M 114 164 C 166 176, 176 246, 142 258 C 124 264, 114 234, 114 210',
    ],
    circles: [
      { cx: 105, cy: 82, r: 14 },
      { cx: 58, cy: 122, r: 16 },
      { cx: 152, cy: 122, r: 16 },
      { cx: 68, cy: 214, r: 12 },
      { cx: 142, cy: 214, r: 12 },
    ],
  },
  shark: {
    paths: [
      // Torpedo shark body + dorsal fin + tail
      'M 26 158 C 46 106, 118 102, 164 148 L 190 106 L 178 154 L 190 202 L 162 162 C 120 202, 46 196, 26 158 Z',
      'M 86 112 L 106 60 L 122 112',
      'M 84 182 L 96 226 L 114 184',
      // Friendly toothy grin & gills
      'M 32 164 Q 56 174 72 160',
      'M 84 136 L 84 160 M 94 136 L 94 160 M 104 136 L 104 160',
    ],
    circles: [{ cx: 54, cy: 138, r: 6 }],
  },
  falcon: {
    paths: [
      // Proud perched falcon
      'M 86 48 C 68 48, 66 78, 76 96 C 58 128, 66 196, 94 216 L 132 216 C 154 186, 152 120, 126 92 C 122 64, 108 48, 86 48 Z',
      // Hooked beak
      'M 70 66 L 48 74 L 68 82',
      // Folded wing & tail feathers
      'M 98 112 C 134 114, 152 166, 140 212',
      'M 122 216 L 136 266 L 116 266 L 108 216',
      // Branch & claws
      'M 34 236 L 176 236',
      'M 94 216 L 94 236 M 114 216 L 114 236',
    ],
    circles: [{ cx: 84, cy: 66, r: 5 }],
  },
  sparrow: {
    paths: [
      // Cute round songbird
      'M 54 116 C 52 74, 108 66, 124 106 C 154 120, 162 172, 134 198 C 106 218, 56 206, 52 164 C 50 144, 54 128, 54 116 Z',
      'M 54 106 L 32 114 L 54 122',
      'M 148 150 L 184 124 L 180 156 L 150 172',
      // Wing
      'M 84 132 C 110 124, 134 144, 128 172 C 116 184, 84 174, 80 150 Z',
      // Legs
      'M 88 206 L 88 248 M 76 250 L 100 250',
      'M 114 206 L 114 248 M 102 250 L 126 250',
    ],
    circles: [{ cx: 74, cy: 96, r: 5 }],
  },
  frog: {
    paths: [
      // Head & big mouth
      'M 46 112 C 44 86, 166 86, 164 112 C 176 138, 166 168, 105 170 C 44 168, 34 138, 46 112 Z',
      'M 64 134 Q 105 156 146 134',
      // Squat body & webbed legs
      'M 54 162 C 36 196, 48 244, 105 246 C 162 244, 174 196, 156 162',
      'M 50 202 C 24 202, 22 242, 46 254 L 74 254',
      'M 160 202 C 186 202, 188 242, 164 254 L 136 254',
      'M 84 190 L 84 254 M 126 190 L 126 254',
    ],
    circles: [
      { cx: 70, cy: 76, r: 22 },
      { cx: 140, cy: 76, r: 22 },
      { cx: 70, cy: 76, r: 7 },
      { cx: 140, cy: 76, r: 7 },
    ],
  },
  peacock: {
    paths: [
      // Fan of peacock tail feathers!
      'M 34 176 C 14 94, 58 34, 105 34 C 152 34, 196 94, 176 176',
      // Peacock neck & body in front
      'M 105 92 C 92 92, 86 112, 92 134 L 84 178 C 72 208, 86 238, 105 238 C 124 238, 138 208, 126 178 L 118 134 C 124 112, 118 92, 105 92 Z',
      'M 94 106 L 78 112 L 94 118',
      // Crown feathers
      'M 105 92 L 96 72 M 105 92 L 105 70 M 105 92 L 114 72',
      // Legs
      'M 94 236 L 94 268 M 82 270 L 104 270',
      'M 116 236 L 116 268 M 106 270 L 128 270',
    ],
    circles: [
      { cx: 52, cy: 108, r: 10 },
      { cx: 68, cy: 68, r: 10 },
      { cx: 105, cy: 52, r: 10 },
      { cx: 142, cy: 68, r: 10 },
      { cx: 158, cy: 108, r: 10 },
      { cx: 102, cy: 106, r: 4 },
    ],
  },
  gazelle: {
    paths: [
      // Curved lyre horns
      'M 80 56 C 68 24, 88 18, 96 34',
      'M 102 56 C 110 22, 128 22, 124 44',
      // Graceful head & neck
      'M 72 68 L 46 82 C 44 94, 58 98, 72 88 L 84 148',
      'M 72 68 C 76 52, 96 50, 106 62 L 104 142 L 154 142 C 174 146, 178 176, 168 196',
      'M 84 148 C 74 166, 74 192, 84 198 L 160 198',
      // 4 slender legs
      'M 84 198 L 80 270 L 92 270 L 96 198',
      'M 104 198 L 104 270 L 114 270 L 114 198',
      'M 140 198 L 140 270 L 150 270 L 150 198',
      'M 158 196 L 162 270 L 172 270 L 170 194',
    ],
    circles: [{ cx: 74, cy: 70, r: 5 }],
  },
  spider: {
    paths: [
      // Web thread
      'M 105 24 L 105 92',
      // 4 left legs
      'M 76 150 L 34 114 L 22 146',
      'M 72 164 L 26 156 L 18 192',
      'M 74 180 L 30 198 L 28 234',
      'M 80 194 L 46 232 L 54 264',
      // 4 right legs
      'M 134 150 L 176 114 L 188 146',
      'M 138 164 L 184 156 L 192 192',
      'M 136 180 L 180 198 L 182 234',
      'M 130 194 L 164 232 L 156 264',
      // Smile
      'M 92 198 Q 105 208 118 198',
    ],
    circles: [
      { cx: 105, cy: 130, r: 36 }, // Abdomen
      { cx: 105, cy: 186, r: 28 }, // Head
      { cx: 94, cy: 180, r: 5 },
      { cx: 116, cy: 180, r: 5 },
    ],
  },
  elephant: {
    paths: [
      // Big left & right ears
      'M 70 68 C 24 44, 18 128, 62 142',
      'M 140 68 C 186 44, 192 128, 148 142',
      // Trunk curled up cheerfully!
      'M 94 128 C 94 176, 126 198, 152 178 C 166 168, 156 146, 140 156',
      // Body & thick legs
      'M 64 146 C 46 172, 48 214, 58 262 L 88 262 L 90 220 L 120 220 L 122 262 L 152 262 C 162 214, 164 172, 146 146',
    ],
    circles: [
      { cx: 105, cy: 96, r: 44 }, // Head
      { cx: 88, cy: 86, r: 6 },
      { cx: 122, cy: 86, r: 6 },
    ],
  },
  cat: {
    paths: [
      // Triangular ears
      'M 62 72 L 56 32 L 90 56',
      'M 148 72 L 154 32 L 120 56',
      // Whiskers & smile
      'M 98 102 L 112 102 L 105 110 Z',
      'M 94 116 Q 105 124 116 116',
      'M 40 96 L 68 100 M 38 110 L 68 108',
      'M 170 96 L 142 100 M 172 110 L 142 108',
      // Seated body & curled tail
      'M 74 136 C 54 168, 54 222, 68 256 L 142 256 C 156 222, 156 168, 136 136',
      'M 146 244 C 186 242, 194 192, 174 174 C 162 164, 154 182, 166 192',
    ],
    circles: [
      { cx: 105, cy: 92, r: 44 },
      { cx: 88, cy: 84, r: 6 },
      { cx: 122, cy: 84, r: 6 },
    ],
  },
  monkey: {
    paths: [
      // Heart-like face & smile
      'M 78 104 Q 105 126 132 104',
      // Body, arms, legs
      'M 72 138 C 46 154, 40 198, 54 218',
      'M 138 138 C 164 154, 170 198, 156 218',
      'M 68 164 C 58 198, 64 242, 82 258 L 100 258 L 105 224 L 110 258 L 128 258 C 146 242, 152 198, 142 164',
      // Curly tail
      'M 146 232 C 188 228, 194 166, 174 152 C 160 144, 154 166, 168 172',
    ],
    circles: [
      { cx: 105, cy: 88, r: 44 }, // Head
      { cx: 52, cy: 88, r: 16 }, // Left ear
      { cx: 158, cy: 88, r: 16 }, // Right ear
      { cx: 90, cy: 80, r: 5 },
      { cx: 120, cy: 80, r: 5 },
    ],
  },
  dog: {
    paths: [
      // Floppy ears
      'M 62 72 C 36 86, 36 134, 58 138 C 68 138, 70 112, 68 92',
      'M 148 72 C 174 86, 174 134, 152 138 C 142 138, 140 112, 142 92',
      // Collar & body
      'M 72 138 L 138 138',
      'M 72 144 C 54 176, 56 226, 70 258 L 94 258 L 96 218 L 114 218 L 116 258 L 140 258 C 154 226, 156 176, 138 144',
      // Wagging tail
      'M 146 224 C 176 214, 186 184, 176 168',
      'M 90 118 Q 105 128 120 118',
    ],
    circles: [
      { cx: 105, cy: 92, r: 44 },
      { cx: 88, cy: 82, r: 6 },
      { cx: 122, cy: 82, r: 6 },
      { cx: 105, cy: 106, r: 8 }, // Big nose
    ],
  },
  stork: {
    paths: [
      // Head & very long beak
      'M 92 54 C 92 34, 126 34, 128 56 C 128 74, 114 82, 114 114',
      'M 92 52 L 32 60 L 92 68',
      // Long neck & oval body
      'M 98 70 L 96 122 C 62 128, 56 174, 88 188 L 148 188 C 174 174, 174 134, 138 122 L 114 114',
      // Wing & long standing legs
      'M 96 144 C 124 134, 154 148, 148 172',
      'M 104 188 L 104 270 M 88 272 L 118 272',
      'M 132 188 L 132 232 L 154 242', // One leg tucked up!
    ],
    circles: [{ cx: 108, cy: 52, r: 4 }],
  },
  goat: {
    paths: [
      // Curved horns & ears
      'M 86 54 C 76 28, 58 26, 54 44',
      'M 120 54 C 130 28, 148 26, 152 44',
      'M 68 72 L 46 78 L 64 88',
      'M 138 72 L 160 78 L 142 88',
      // Face & goatee
      'M 72 64 Q 103 48 134 64 L 128 118 Q 103 142 78 118 Z',
      'M 96 132 L 103 152 L 110 132',
      // Body & legs
      'M 74 138 C 52 162, 54 214, 68 260 L 86 260 L 88 214 L 118 214 L 120 260 L 138 260 C 152 214, 154 162, 132 138',
    ],
    circles: [
      { cx: 88, cy: 84, r: 5 },
      { cx: 118, cy: 84, r: 5 },
    ],
  },
  tiger: {
    paths: [
      // Ears & head
      'M 62 66 C 46 42, 74 28, 86 50',
      'M 148 66 C 164 42, 136 28, 124 50',
      // Tiger stripes on forehead & cheeks
      'M 105 52 L 105 68 M 94 56 L 96 70 M 116 56 L 114 70',
      'M 64 96 L 80 96 M 66 108 L 80 106',
      'M 146 96 L 130 96 M 144 108 L 130 106',
      'M 92 120 Q 105 130 118 120',
      // Body, legs, tail + body stripes
      'M 72 138 C 54 170, 56 222, 68 258 L 94 258 L 96 212 L 114 212 L 116 258 L 142 258 C 154 222, 156 170, 138 138',
      'M 64 180 L 84 180 M 62 198 L 84 198',
      'M 146 180 L 126 180 M 148 198 L 126 198',
      'M 148 232 C 186 226, 192 174, 174 156',
    ],
    circles: [
      { cx: 105, cy: 94, r: 44 },
      { cx: 88, cy: 86, r: 5 },
      { cx: 122, cy: 86, r: 5 },
      { cx: 105, cy: 108, r: 7 },
    ],
  },
  bee: {
    paths: [
      // Antennae
      'M 94 64 C 82 36, 68 36, 64 48',
      'M 116 64 C 128 36, 142 36, 146 48',
      // Left & right big wings
      'M 78 128 C 24 88, 16 154, 68 172',
      'M 132 128 C 186 88, 194 154, 142 172',
      // Stripes across plump body
      'M 64 166 L 146 166',
      'M 62 192 L 148 192',
      'M 70 218 L 140 218',
      // Little stinger
      'M 98 242 L 105 262 L 112 242',
    ],
    circles: [
      { cx: 105, cy: 90, r: 30 }, // Head
      { cx: 92, cy: 86, r: 5 },
      { cx: 118, cy: 86, r: 5 },
    ],
    ellipses: [{ cx: 105, cy: 182, rx: 46, ry: 60 }],
  },
  goose: {
    paths: [
      // Long graceful neck & head
      'M 102 68 C 102 36, 66 36, 66 64 C 66 78, 76 86, 82 104 C 88 128, 86 156, 64 166',
      'M 66 58 L 36 64 L 66 72',
      // Plump body & wing
      'M 64 166 C 44 182, 48 224, 96 228 L 154 228 C 178 214, 186 178, 168 162 C 154 150, 128 162, 108 158 C 100 132, 102 96, 102 68',
      'M 86 184 C 114 170, 148 178, 144 202',
      // Legs
      'M 102 228 L 102 266 M 88 268 L 114 268',
      'M 132 228 L 132 266 M 118 268 L 144 268',
    ],
    circles: [{ cx: 82, cy: 56, r: 4 }],
  },
  dragonfly: {
    paths: [
      // Long slender segmented body
      'M 98 86 L 112 86 L 109 266 C 107 274, 103 274, 101 266 Z',
      // 4 big symmetric wings
      'M 98 108 C 28 72, 18 118, 96 130',
      'M 112 108 C 182 72, 192 118, 114 130',
      'M 98 136 C 32 138, 28 178, 96 160',
      'M 112 136 C 178 138, 182 178, 114 160',
      // Tail segment ticks
      'M 99 184 L 111 184 M 100 208 L 110 208 M 101 232 L 109 232',
    ],
    circles: [
      { cx: 105, cy: 68, r: 20 },
      { cx: 92, cy: 62, r: 8 },
      { cx: 118, cy: 62, r: 8 },
    ],
  },
};

export const ANIMAL_DRAWING_BANK: AnimalTemplate[] = [
  // 1. Alif (أ)
  { id: 'an_alif_1', letterId: 'alif', targetChar: 'أ', startsWithLetter: true, arabicWord: 'أَسَد', translit: 'Asad', french: 'Lion', shape: 'lion' },
  { id: 'an_alif_2', letterId: 'alif', targetChar: 'أ', startsWithLetter: true, arabicWord: 'أَرْنَب', translit: 'Arnab', french: 'Lapin', shape: 'rabbit' },
  { id: 'an_alif_3', letterId: 'alif', targetChar: 'أ', startsWithLetter: true, arabicWord: 'أَخْطَبُوط', translit: 'Akhtabût', french: 'Pieuvre', shape: 'octopus' },

  // 2. Ba (ب)
  { id: 'an_ba_1', letterId: 'ba', targetChar: 'ب', startsWithLetter: true, arabicWord: 'بَقَرَة', translit: 'Baqara', french: 'Vache', shape: 'cow' },
  { id: 'an_ba_2', letterId: 'ba', targetChar: 'ب', startsWithLetter: true, arabicWord: 'بَطَّة', translit: 'Batta', french: 'Canard', shape: 'duck' },
  { id: 'an_ba_3', letterId: 'ba', targetChar: 'ب', startsWithLetter: true, arabicWord: 'بُومَة', translit: 'Bûma', french: 'Hibou', shape: 'owl' },

  // 3. Ta (ت)
  { id: 'an_ta_1', letterId: 'ta', targetChar: 'ت', startsWithLetter: true, arabicWord: 'تِمْسَاح', translit: 'Timsâh', french: 'Crocodile', shape: 'crocodile' },
  { id: 'an_ta_2', letterId: 'ta', targetChar: 'ت', startsWithLetter: false, arabicWord: 'حُوت', translit: 'Hût', french: 'Baleine', shape: 'whale' },
  { id: 'an_ta_3', letterId: 'ta', targetChar: 'ت', startsWithLetter: false, arabicWord: 'عَنْكَبُوت', translit: '‘Ankabût', french: 'Araignée', shape: 'spider' },

  // 4. Tha (ث)
  { id: 'an_tha_1', letterId: 'tha', targetChar: 'ث', startsWithLetter: true, arabicWord: 'ثَعْلَب', translit: 'Tha‘lab', french: 'Renard', shape: 'fox' },
  { id: 'an_tha_2', letterId: 'tha', targetChar: 'ث', startsWithLetter: true, arabicWord: 'ثُعْبَان', translit: 'Thu‘bân', french: 'Serpent', shape: 'snake' },

  // 5. Jim (ج)
  { id: 'an_jim_1', letterId: 'jim', targetChar: 'ج', startsWithLetter: true, arabicWord: 'جَمَل', translit: 'Jamal', french: 'Chameau', shape: 'camel' },
  { id: 'an_jim_2', letterId: 'jim', targetChar: 'ج', startsWithLetter: false, arabicWord: 'دَجَاجَة', translit: 'Dajâja', french: 'Poule', shape: 'chicken' },

  // 6. Ha (ح)
  { id: 'an_ha_1', letterId: 'ha', targetChar: 'ح', startsWithLetter: true, arabicWord: 'حِصَان', translit: 'Hisân', french: 'Cheval', shape: 'horse' },
  { id: 'an_ha_2', letterId: 'ha', targetChar: 'ح', startsWithLetter: true, arabicWord: 'حُوت', translit: 'Hût', french: 'Baleine', shape: 'whale' },
  { id: 'an_ha_3', letterId: 'ha', targetChar: 'ح', startsWithLetter: true, arabicWord: 'حَمَامَة', translit: 'Hamâma', french: 'Colombe', shape: 'sparrow' },

  // 7. Kha (خ)
  { id: 'an_kha_1', letterId: 'kha', targetChar: 'خ', startsWithLetter: true, arabicWord: 'خَرُوف', translit: 'Kharûf', french: 'Mouton', shape: 'sheep' },
  { id: 'an_kha_2', letterId: 'kha', targetChar: 'خ', startsWithLetter: true, arabicWord: 'خُنْفُسَاء', translit: 'Khunfusâ’', french: 'Coccinelle', shape: 'ladybug' },

  // 8. Dal (د)
  { id: 'an_dal_1', letterId: 'dal', targetChar: 'د', startsWithLetter: true, arabicWord: 'دُبّ', translit: 'Dubb', french: 'Ours', shape: 'bear' },
  { id: 'an_dal_2', letterId: 'dal', targetChar: 'د', startsWithLetter: true, arabicWord: 'دِيك', translit: 'Dîk', french: 'Coq', shape: 'rooster' },
  { id: 'an_dal_3', letterId: 'dal', targetChar: 'د', startsWithLetter: true, arabicWord: 'دُلْفِين', translit: 'Dulfîn', french: 'Dauphin', shape: 'dolphin' },

  // 9. Dhal (ذ)
  { id: 'an_dhal_1', letterId: 'dhal', targetChar: 'ذ', startsWithLetter: true, arabicWord: 'ذِئْب', translit: 'Dhi’b', french: 'Loup', shape: 'wolf' },
  { id: 'an_dhal_2', letterId: 'dhal', targetChar: 'ذ', startsWithLetter: false, arabicWord: 'قُنْفُذ', translit: 'Qunfudh', french: 'Hérisson', shape: 'hedgehog' },

  // 10. Ra (ر)
  { id: 'an_ra_1', letterId: 'ra', targetChar: 'ر', startsWithLetter: true, arabicWord: 'رَنَّة', translit: 'Ranna', french: 'Renne', shape: 'reindeer' },
  { id: 'an_ra_2', letterId: 'ra', targetChar: 'ر', startsWithLetter: false, arabicWord: 'فَأْر', translit: 'Fa’r', french: 'Souris', shape: 'mouse' },
  { id: 'an_ra_3', letterId: 'ra', targetChar: 'ر', startsWithLetter: false, arabicWord: 'نَمِر', translit: 'Namir', french: 'Tigre', shape: 'tiger' },

  // 11. Zay (ز)
  { id: 'an_zay_1', letterId: 'zay', targetChar: 'ز', startsWithLetter: true, arabicWord: 'زَرَافَة', translit: 'Zarâfa', french: 'Girafe', shape: 'giraffe' },
  { id: 'an_zay_2', letterId: 'zay', targetChar: 'ز', startsWithLetter: false, arabicWord: 'غَزَال', translit: 'Ghazâl', french: 'Gazelle', shape: 'gazelle' },
  { id: 'an_zay_3', letterId: 'zay', targetChar: 'ز', startsWithLetter: false, arabicWord: 'وَزَّة', translit: 'Wazza', french: 'Oie', shape: 'goose' },

  // 12. Sin (س)
  { id: 'an_sin_1', letterId: 'sin', targetChar: 'س', startsWithLetter: true, arabicWord: 'سَمَكَة', translit: 'Samaka', french: 'Poisson', shape: 'fish' },
  { id: 'an_sin_2', letterId: 'sin', targetChar: 'س', startsWithLetter: true, arabicWord: 'سُلَحْفَاة', translit: 'Sulhafâh', french: 'Tortue', shape: 'turtle' },
  { id: 'an_sin_3', letterId: 'sin', targetChar: 'س', startsWithLetter: true, arabicWord: 'سِنْجَاب', translit: 'Sinjâb', french: 'Écureuil', shape: 'squirrel' },

  // 13. Shin (ش)
  { id: 'an_shin_1', letterId: 'shin', targetChar: 'ش', startsWithLetter: true, arabicWord: 'شِبْل', translit: 'Shibl', french: 'Lionceau', shape: 'lion' },
  { id: 'an_shin_2', letterId: 'shin', targetChar: 'ش', startsWithLetter: false, arabicWord: 'فَرَاشَة', translit: 'Farâsha', french: 'Papillon', shape: 'butterfly' },
  { id: 'an_shin_3', letterId: 'shin', targetChar: 'ش', startsWithLetter: false, arabicWord: 'قِرْش', translit: 'Qirsh', french: 'Requin', shape: 'shark' },

  // 14. Sad (ص)
  { id: 'an_sad_1', letterId: 'sad', targetChar: 'ص', startsWithLetter: true, arabicWord: 'صَقْر', translit: 'Saqr', french: 'Faucon', shape: 'falcon' },
  { id: 'an_sad_2', letterId: 'sad', targetChar: 'ص', startsWithLetter: false, arabicWord: 'عُصْفُور', translit: '‘Usfûr', french: 'Moineau', shape: 'sparrow' },
  { id: 'an_sad_3', letterId: 'sad', targetChar: 'ص', startsWithLetter: false, arabicWord: 'حِصَان', translit: 'Hisân', french: 'Cheval', shape: 'horse' },

  // 15. Dad (ض)
  { id: 'an_dad_1', letterId: 'dad', targetChar: 'ض', startsWithLetter: true, arabicWord: 'ضِفْدَع', translit: 'Difda‘', french: 'Grenouille', shape: 'frog' },
  { id: 'an_dad_2', letterId: 'dad', targetChar: 'ض', startsWithLetter: true, arabicWord: 'ضَبْع', translit: 'Dab‘', french: 'Hyène', shape: 'wolf' },

  // 16. Ta emphatic (ط)
  { id: 'an_ta_e_1', letterId: 'ta_emph', targetChar: 'ط', startsWithLetter: true, arabicWord: 'طَاوُوس', translit: 'Tâwûs', french: 'Paon', shape: 'peacock' },
  { id: 'an_ta_e_2', letterId: 'ta_emph', targetChar: 'ط', startsWithLetter: true, arabicWord: 'طَائِر', translit: 'Tâ’ir', french: 'Oiseau', shape: 'sparrow' },
  { id: 'an_ta_e_3', letterId: 'ta_emph', targetChar: 'ط', startsWithLetter: false, arabicWord: 'بَطَّة', translit: 'Batta', french: 'Canard', shape: 'duck' },

  // 17. Dha emphatic (ظ)
  { id: 'an_dha_e_1', letterId: 'dha_emph', targetChar: 'ظ', startsWithLetter: true, arabicWord: 'ظَبْي', translit: 'Zaby', french: 'Gazelle', shape: 'gazelle' },
  { id: 'an_dha_e_2', letterId: 'dha_emph', targetChar: 'ظ', startsWithLetter: false, arabicWord: 'عَظَايَة', translit: '‘Azâya', french: 'Lézard', shape: 'crocodile' },

  // 18. Ayn (ع)
  { id: 'an_ayn_1', letterId: 'ayn', targetChar: 'ع', startsWithLetter: true, arabicWord: 'عُصْفُور', translit: '‘Usfûr', french: 'Moineau', shape: 'sparrow' },
  { id: 'an_ayn_2', letterId: 'ayn', targetChar: 'ع', startsWithLetter: true, arabicWord: 'عَنْكَبُوت', translit: '‘Ankabût', french: 'Araignée', shape: 'spider' },
  { id: 'an_ayn_3', letterId: 'ayn', targetChar: 'ع', startsWithLetter: false, arabicWord: 'ثَعْلَب', translit: 'Tha‘lab', french: 'Renard', shape: 'fox' },

  // 19. Ghayn (غ)
  { id: 'an_ghayn_1', letterId: 'ghayn', targetChar: 'غ', startsWithLetter: true, arabicWord: 'غَزَال', translit: 'Ghazâl', french: 'Gazelle', shape: 'gazelle' },
  { id: 'an_ghayn_2', letterId: 'ghayn', targetChar: 'غ', startsWithLetter: true, arabicWord: 'غُرَاب', translit: 'Ghurâb', french: 'Corbeau', shape: 'falcon' },

  // 20. Fa (ف)
  { id: 'an_fa_1', letterId: 'fa', targetChar: 'ف', startsWithLetter: true, arabicWord: 'فِيل', translit: 'Fîl', french: 'Éléphant', shape: 'elephant' },
  { id: 'an_fa_2', letterId: 'fa', targetChar: 'ف', startsWithLetter: true, arabicWord: 'فَرَاشَة', translit: 'Farâsha', french: 'Papillon', shape: 'butterfly' },
  { id: 'an_fa_3', letterId: 'fa', targetChar: 'ف', startsWithLetter: true, arabicWord: 'فَأْر', translit: 'Fa’r', french: 'Souris', shape: 'mouse' },

  // 21. Qaf (ق)
  { id: 'an_qaf_1', letterId: 'qaf', targetChar: 'ق', startsWithLetter: true, arabicWord: 'قِطّ', translit: 'Qitt', french: 'Chat', shape: 'cat' },
  { id: 'an_qaf_2', letterId: 'qaf', targetChar: 'ق', startsWithLetter: true, arabicWord: 'قِرْد', translit: 'Qird', french: 'Singe', shape: 'monkey' },
  { id: 'an_qaf_3', letterId: 'qaf', targetChar: 'ق', startsWithLetter: true, arabicWord: 'قُنْفُذ', translit: 'Qunfudh', french: 'Hérisson', shape: 'hedgehog' },

  // 22. Kaf (ك)
  { id: 'an_kaf_1', letterId: 'kaf', targetChar: 'ك', startsWithLetter: true, arabicWord: 'كَلْب', translit: 'Kalb', french: 'Chien', shape: 'dog' },
  { id: 'an_kaf_2', letterId: 'kaf', targetChar: 'ك', startsWithLetter: false, arabicWord: 'سَمَكَة', translit: 'Samaka', french: 'Poisson', shape: 'fish' },
  { id: 'an_kaf_3', letterId: 'kaf', targetChar: 'ك', startsWithLetter: false, arabicWord: 'دِيك', translit: 'Dîk', french: 'Coq', shape: 'rooster' },

  // 23. Lam (ل)
  { id: 'an_lam_1', letterId: 'lam', targetChar: 'ل', startsWithLetter: true, arabicWord: 'لَقْلَق', translit: 'Laqlaq', french: 'Cigogne', shape: 'stork' },
  { id: 'an_lam_2', letterId: 'lam', targetChar: 'ل', startsWithLetter: false, arabicWord: 'جَمَل', translit: 'Jamal', french: 'Chameau', shape: 'camel' },
  { id: 'an_lam_3', letterId: 'lam', targetChar: 'ل', startsWithLetter: false, arabicWord: 'فِيل', translit: 'Fîl', french: 'Éléphant', shape: 'elephant' },

  // 24. Mim (م)
  { id: 'an_mim_1', letterId: 'mim', targetChar: 'م', startsWithLetter: true, arabicWord: 'مَاعِز', translit: 'Mâ‘iz', french: 'Chèvre', shape: 'goat' },
  { id: 'an_mim_2', letterId: 'mim', targetChar: 'م', startsWithLetter: false, arabicWord: 'نَمِر', translit: 'Namir', french: 'Tigre', shape: 'tiger' },
  { id: 'an_mim_3', letterId: 'mim', targetChar: 'م', startsWithLetter: false, arabicWord: 'جَمَل', translit: 'Jamal', french: 'Chameau', shape: 'camel' },

  // 25. Nun (ن)
  { id: 'an_nun_1', letterId: 'nun', targetChar: 'ن', startsWithLetter: true, arabicWord: 'نَمِر', translit: 'Namir', french: 'Tigre', shape: 'tiger' },
  { id: 'an_nun_2', letterId: 'nun', targetChar: 'ن', startsWithLetter: true, arabicWord: 'نَحْلَة', translit: 'Nahla', french: 'Abeille', shape: 'bee' },

  // 26. Ha round (ه)
  { id: 'an_ha_r_1', letterId: 'ha_round', targetChar: 'ه', startsWithLetter: true, arabicWord: 'هِرَّة', translit: 'Hirra', french: 'Chatte', shape: 'cat' },
  { id: 'an_ha_r_2', letterId: 'ha_round', targetChar: 'ه', startsWithLetter: true, arabicWord: 'هُدْهُد', translit: 'Hudhud', french: 'Huppe', shape: 'sparrow' },

  // 27. Waw (و)
  { id: 'an_waw_1', letterId: 'waw', targetChar: 'و', startsWithLetter: true, arabicWord: 'وَزَّة', translit: 'Wazza', french: 'Oie', shape: 'goose' },
  { id: 'an_waw_2', letterId: 'waw', targetChar: 'و', startsWithLetter: false, arabicWord: 'طَاوُوس', translit: 'Tâwûs', french: 'Paon', shape: 'peacock' },
  { id: 'an_waw_3', letterId: 'waw', targetChar: 'و', startsWithLetter: false, arabicWord: 'خَرُوف', translit: 'Kharûf', french: 'Mouton', shape: 'sheep' },

  // 28. Ya (ي)
  { id: 'an_ya_1', letterId: 'ya', targetChar: 'ي', startsWithLetter: true, arabicWord: 'يَمَامَة', translit: 'Yamâma', french: 'Tourterelle', shape: 'sparrow' },
  { id: 'an_ya_2', letterId: 'ya', targetChar: 'ي', startsWithLetter: true, arabicWord: 'يَعْسُوب', translit: 'Ya‘sûb', french: 'Libellule', shape: 'dragonfly' },
  { id: 'an_ya_3', letterId: 'ya', targetChar: 'ي', startsWithLetter: false, arabicWord: 'فِيل', translit: 'Fîl', french: 'Éléphant', shape: 'elephant' },
];

export function getAnimalsForLetter(letterId: string): AnimalTemplate[] {
  const list = ANIMAL_DRAWING_BANK.filter((a) => a.letterId === letterId);
  // Always prioritize animals whose name starts with the selected letter
  return [...list].sort((a, b) => Number(b.startsWithLetter) - Number(a.startsWithLetter));
}

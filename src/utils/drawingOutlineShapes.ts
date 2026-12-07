import {
  ANIMAL_SHAPES,
  type AnimalShapeGeometry,
  type AnimalShapeKey,
} from '../data/animalDrawingBank.ts';
import type { IllustrationId } from '../data/arabicCurriculum.ts';
import type { AlifVisualKind, EverydayPictogramId } from './alifWordBank.ts';

export type DottedOutlineGeometry = AnimalShapeGeometry;

/**
 * Clean, child-friendly dotted tracing outlines (viewBox 0 0 210 297)
 * for all 16 StoryIllustration icons so every local object, fruit, and nature item
 * renders as a true dotted coloring/tracing model on the A4 drawing sheet.
 */
export const STORY_DOTTED_SHAPES: Record<IllustrationId, DottedOutlineGeometry> = {
  lion: ANIMAL_SHAPES.lion,
  fox: ANIMAL_SHAPES.fox,
  camel: ANIMAL_SHAPES.camel,
  fish: ANIMAL_SHAPES.fish,
  bird: {
    paths: [
      'M108 158 Q154 136 168 176 Q134 196 108 158 Z',
      'M62 126 L36 138 L62 150 Z',
      'M154 166 L184 148 L178 182 Z',
      'M98 206 V236 M90 236 H108',
      'M122 206 V236 M114 236 H132',
    ],
    ellipses: [{ cx: 114, cy: 170, rx: 50, ry: 38 }],
    circles: [
      { cx: 78, cy: 132, r: 28 },
      { cx: 72, cy: 126, r: 4.5 },
    ],
  },
  house: {
    paths: [
      'M32 140 L105 64 L178 140 Z',
      'M46 140 H164 V246 H46 Z',
      'M86 246 V182 H124 V246',
      'M58 158 H82 V182 H58 Z',
      'M128 158 H152 V182 H128 Z',
      'M138 96 V68 H156 V114',
    ],
    circles: [{ cx: 116, cy: 215, r: 3.5 }],
  },
  apple: {
    paths: [
      'M105 112 C62 104 36 146 46 196 C54 236 82 252 105 244 C128 252 156 236 164 196 C174 146 148 104 105 112 Z',
      'M105 112 Q108 82 118 68',
      'M114 84 C142 66 164 82 144 104 C130 112 118 102 114 84 Z',
    ],
  },
  moon: {
    paths: [
      'M132 68 C78 74 44 124 56 180 C68 230 118 252 162 224 C118 224 94 190 94 146 C94 110 108 82 132 68 Z',
      'M154 96 L160 112 L176 112 L163 122 L168 138 L154 128 L140 138 L145 122 L132 112 L148 112 Z',
    ],
  },
  sun: {
    paths: [
      'M105 54 V78',
      'M105 224 V248',
      'M22 151 H46',
      'M164 151 H188',
      'M46 92 L64 110',
      'M146 192 L164 210',
      'M164 92 L146 110',
      'M64 192 L46 210',
      'M84 164 Q105 182 126 164',
    ],
    circles: [
      { cx: 105, cy: 151, r: 50 },
      { cx: 88, cy: 140, r: 4 },
      { cx: 122, cy: 140, r: 4 },
    ],
  },
  star: {
    paths: [
      'M105 58 L127 116 L186 122 L141 162 L154 224 L105 190 L56 224 L69 162 L24 122 L83 116 Z',
    ],
  },
  book: {
    paths: [
      'M32 94 Q68 82 105 100 Q142 82 178 94 V224 Q142 212 105 230 Q68 212 32 224 Z',
      'M105 100 V230',
      'M48 128 Q74 122 92 132',
      'M48 156 Q74 150 92 160',
      'M48 184 Q74 178 92 188',
      'M118 132 Q136 122 162 128',
      'M118 160 Q136 150 162 156',
      'M118 188 Q136 178 162 184',
    ],
  },
  rose: {
    paths: [
      'M105 148 V254',
      'M105 206 Q146 184 150 212 Q126 226 105 206 Z',
      'M105 190 Q64 172 60 198 Q84 212 105 190 Z',
      'M105 108 C92 94 118 82 124 102 C128 118 102 128 88 114 C78 100 94 76 116 78',
    ],
    circles: [{ cx: 105, cy: 108, r: 42 }],
  },
  mountain: {
    paths: [
      'M24 234 L88 86 L148 234 Z',
      'M98 234 L144 122 L192 234 Z',
      'M66 138 L88 126 L108 140',
      'M128 160 L144 152 L160 162',
    ],
  },
  tree: {
    paths: [
      'M88 176 H122 V254 H88 Z',
      'M74 254 H136',
    ],
    circles: [
      { cx: 105, cy: 112, r: 46 },
      { cx: 68, cy: 146, r: 34 },
      { cx: 142, cy: 146, r: 34 },
    ],
  },
  crown: {
    paths: [
      'M32 214 L44 108 L82 156 L105 86 L128 156 L166 108 L178 214 Z',
      'M36 190 H174',
    ],
    circles: [
      { cx: 105, cy: 76, r: 9 },
      { cx: 44, cy: 98, r: 8 },
      { cx: 166, cy: 98, r: 8 },
    ],
  },
  lantern: {
    paths: [
      'M105 54 V78',
      'M74 96 L136 96 L122 78 L88 78 Z',
      'M64 96 H146 V206 H64 Z',
      'M56 206 H154 L138 234 H72 Z',
      'M84 96 V206',
      'M126 96 V206',
    ],
    circles: [{ cx: 105, cy: 151, r: 18 }],
  },
};

/**
 * Clean dotted tracing outlines (viewBox 0 0 210 297) for all 29 EverydayPictogramId items.
 */
export const PICTOGRAM_DOTTED_SHAPES: Record<EverydayPictogramId, DottedOutlineGeometry> = {
  door: {
    paths: [
      'M56 68 H154 V246 H56 Z',
      'M72 86 H138 V142 H72 Z',
      'M72 160 H138 V226 H72 Z',
    ],
    circles: [{ cx: 138, cy: 158, r: 6 }],
  },
  sea: {
    paths: [
      'M26 154 Q52 130 78 154 T130 154 T184 154',
      'M26 196 Q52 172 78 196 T130 196 T184 196',
      'M26 236 Q52 212 78 236 T130 236 T184 236',
    ],
    circles: [{ cx: 152, cy: 96, r: 24 }],
  },
  water: {
    paths: [
      'M105 64 C105 64 52 138 52 182 C52 218 76 244 105 244 C134 244 158 218 158 182 C158 138 105 64 105 64 Z',
      'M76 184 Q86 212 106 220',
    ],
  },
  milk: {
    paths: [
      'M66 96 H144 L136 244 H74 Z',
      'M78 70 H132 V96 H78 Z',
      'M70 144 Q105 130 140 144',
    ],
  },
  bread: {
    paths: [
      'M72 126 L88 156',
      'M104 120 L118 154',
      'M136 126 L148 156',
    ],
    ellipses: [{ cx: 105, cy: 162, rx: 72, ry: 46 }],
  },
  key: {
    paths: [
      'M92 154 H182',
      'M146 154 V186',
      'M170 154 V178',
    ],
    circles: [
      { cx: 60, cy: 154, r: 32 },
      { cx: 60, cy: 154, r: 12 },
    ],
  },
  boat: {
    paths: [
      'M105 70 V174 H168 Z',
      'M98 88 V174 H50 Z',
      'M34 182 H176 L154 228 H56 Z',
      'M26 244 Q64 230 105 244 T184 244',
    ],
  },
  ball: {
    paths: [
      'M105 118 L134 140 L122 174 H88 L76 140 Z',
      'M105 118 V86',
      'M134 140 L166 130',
      'M122 174 L144 206',
      'M88 174 L66 206',
      'M76 140 L44 130',
    ],
    circles: [{ cx: 105, cy: 152, r: 66 }],
  },
  clock: {
    paths: [
      'M105 104 V152 L140 168',
      'M105 92 V100',
      'M105 204 V212',
      'M45 152 H53',
      'M157 152 H165',
    ],
    circles: [
      { cx: 105, cy: 152, r: 66 },
      { cx: 105, cy: 152, r: 6 },
    ],
  },
  pen: {
    paths: [
      'M48 232 L68 182 L144 74 L172 96 L96 204 Z',
      'M48 232 L66 216 L78 224 Z',
      'M132 90 L160 112',
    ],
  },
  cloud: {
    paths: [
      'M56 196 H156 A32 32 0 0 0 156 132 A42 42 0 0 0 76 124 A30 30 0 0 0 56 196 Z',
    ],
  },
  rain: {
    paths: [
      'M56 154 H156 A28 28 0 0 0 156 98 A36 36 0 0 0 82 92 A26 26 0 0 0 56 154 Z',
      'M66 184 L54 222',
      'M105 184 L93 222',
      'M144 184 L132 222',
    ],
  },
  drum: {
    paths: [
      'M44 114 V194 A61 22 0 0 0 166 194 V114',
      'M54 134 L80 198 L105 134 L130 198 L156 134',
      'M60 72 L96 106',
      'M150 72 L114 106',
    ],
    ellipses: [{ cx: 105, cy: 114, rx: 61, ry: 22 }],
  },
  gift: {
    paths: [
      'M48 128 H162 V234 H48 Z',
      'M40 104 H170 V128 H40 Z',
      'M94 104 V234',
      'M116 104 V234',
      'M105 104 C82 70 54 88 74 104',
      'M105 104 C128 70 156 88 136 104',
    ],
  },
  glasses: {
    paths: [
      'M96 156 H114',
      'M26 156 H34',
      'M176 156 H184',
    ],
    circles: [
      { cx: 65, cy: 156, r: 31 },
      { cx: 145, cy: 156, r: 31 },
    ],
  },
  egg: {
    paths: [
      'M105 70 C144 70 162 134 162 178 C162 218 138 242 105 242 C72 242 48 218 48 178 C48 134 66 70 105 70 Z',
      'M56 164 L82 148 L105 168 L130 148 L154 164',
    ],
  },
  chair: {
    paths: [
      'M64 74 V244',
      'M64 162 H148 V244',
      'M64 114 H144 V162',
      'M64 196 H148',
    ],
  },
  honey: {
    paths: [
      'M62 104 H148 V126 H62 Z',
      'M52 126 H158 C166 158 164 212 146 236 H64 C46 212 44 158 52 126 Z',
      'M74 164 H136',
      'M74 194 H136',
    ],
  },
  banana: {
    paths: [
      'M44 188 C74 238 156 216 172 106 C158 96 146 104 142 116 C126 166 86 184 44 188 Z',
      'M160 102 L170 86',
    ],
  },
  carrot: {
    paths: [
      'M134 102 L162 72',
      'M142 112 L176 98',
      'M126 96 L138 64',
      'M126 106 L156 136 L58 232 C48 238 40 230 46 220 Z',
      'M104 134 L120 150',
      'M84 162 L100 178',
    ],
  },
  grape: {
    paths: [
      'M105 64 V98',
      'M105 78 Q134 68 138 86 Q120 96 105 78 Z',
    ],
    circles: [
      { cx: 78, cy: 118, r: 20 },
      { cx: 105, cy: 118, r: 20 },
      { cx: 132, cy: 118, r: 20 },
      { cx: 90, cy: 152, r: 20 },
      { cx: 120, cy: 152, r: 20 },
      { cx: 105, cy: 186, r: 20 },
    ],
  },
  snow: {
    paths: [
      'M105 66 V238',
      'M34 110 L176 194',
      'M176 110 L34 194',
      'M90 84 L105 98 L120 84',
      'M90 220 L105 206 L120 220',
    ],
    circles: [{ cx: 105, cy: 152, r: 18 }],
  },
  tent: {
    paths: [
      'M105 76 L182 226 H28 Z',
      'M105 148 L134 226 H76 Z',
      'M105 76 V56',
      'M105 58 L134 68 L105 78',
    ],
  },
  soap: {
    paths: [
      'M44 148 H166 A24 24 0 0 1 190 172 V198 A24 24 0 0 1 166 222 H44 A24 24 0 0 1 20 198 V172 A24 24 0 0 1 44 148 Z',
      'M62 174 H148',
    ],
    circles: [
      { cx: 70, cy: 114, r: 14 },
      { cx: 118, cy: 96, r: 18 },
      { cx: 148, cy: 122, r: 10 },
    ],
  },
  toy: {
    paths: [
      'M46 164 H102 V220 H46 Z',
      'M108 164 H164 V220 H108 Z',
      'M76 102 H134 V158 H76 Z',
      'M105 72 L134 102 H76 Z',
    ],
  },
  hand: {
    paths: [
      'M64 166 V108 A10 10 0 0 1 84 108 V150',
      'M84 150 V88 A10 10 0 0 1 104 88 V146',
      'M104 146 V84 A10 10 0 0 1 124 84 V150',
      'M124 150 V102 A10 10 0 0 1 144 102 V174',
      'M64 166 C64 228 144 228 144 174',
    ],
  },
  corn: {
    paths: [
      'M56 232 Q76 164 105 224 Q134 164 154 232 Z',
      'M82 112 H128',
      'M78 142 H132',
      'M82 172 H128',
    ],
    ellipses: [{ cx: 105, cy: 136, rx: 30, ry: 60 }],
  },
  pyramid: {
    paths: [
      'M105 74 L184 226 H26 Z',
      'M105 74 L128 226',
      'M62 162 H152',
      'M44 196 H168',
    ],
  },
  boy: {
    paths: [
      'M52 240 C52 184 158 184 158 240 Z',
      'M88 146 Q105 162 122 146',
      'M70 106 Q105 78 140 106',
    ],
    circles: [
      { cx: 105, cy: 126, r: 40 },
      { cx: 90, cy: 122, r: 4.5 },
      { cx: 120, cy: 122, r: 4.5 },
    ],
  },
};

export function getLocalDottedOutlineForVisual(
  visual: AlifVisualKind
): DottedOutlineGeometry | null {
  if (visual.type === 'animal') {
    return ANIMAL_SHAPES[visual.id as AnimalShapeKey] ?? null;
  }
  if (visual.type === 'story') {
    return STORY_DOTTED_SHAPES[visual.id] ?? null;
  }
  if (visual.type === 'pictogram') {
    return PICTOGRAM_DOTTED_SHAPES[visual.id] ?? null;
  }
  return null;
}

const SAFE_SVG_PATH_RE = /^[MmLlHhVvCcSsQqTtAaZz0-9.,\s+-]+$/;

function clampNumber(val: unknown, min: number, max: number): number | null {
  if (typeof val !== 'number' || !Number.isFinite(val)) return null;
  if (val < min || val > max) return null;
  return Math.round(val * 10) / 10;
}

/**
 * Strictly validates and sanitizes a lightweight on-the-fly dotted SVG outline
 * returned by Gemini (viewBox 0 0 210 297). Only safe numeric primitives & SVG path commands
 * are accepted — zero raw HTML or script injection possible.
 */
export function sanitizeDynamicOutline(raw: unknown): DottedOutlineGeometry | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as {
    paths?: unknown;
    circles?: unknown;
    ellipses?: unknown;
  };

  const paths: string[] = [];
  if (Array.isArray(obj.paths)) {
    for (const p of obj.paths.slice(0, 10)) {
      if (typeof p !== 'string') continue;
      const trimmed = p.trim();
      if (trimmed.length < 4 || trimmed.length > 220) continue;
      if (!SAFE_SVG_PATH_RE.test(trimmed)) continue;
      if (!/^[Mm]/.test(trimmed)) continue;
      paths.push(trimmed);
    }
  }

  const circles: Array<{ cx: number; cy: number; r: number }> = [];
  if (Array.isArray(obj.circles)) {
    for (const c of obj.circles.slice(0, 8)) {
      if (!c || typeof c !== 'object') continue;
      const item = c as { cx?: unknown; cy?: unknown; r?: unknown };
      const cx = clampNumber(item.cx, 12, 198);
      const cy = clampNumber(item.cy, 24, 276);
      const r = clampNumber(item.r, 2, 92);
      if (cx !== null && cy !== null && r !== null) {
        circles.push({ cx, cy, r });
      }
    }
  }

  const ellipses: Array<{ cx: number; cy: number; rx: number; ry: number }> = [];
  if (Array.isArray(obj.ellipses)) {
    for (const e of obj.ellipses.slice(0, 6)) {
      if (!e || typeof e !== 'object') continue;
      const item = e as { cx?: unknown; cy?: unknown; rx?: unknown; ry?: unknown };
      const cx = clampNumber(item.cx, 12, 198);
      const cy = clampNumber(item.cy, 24, 276);
      const rx = clampNumber(item.rx, 3, 95);
      const ry = clampNumber(item.ry, 3, 105);
      if (cx !== null && cy !== null && rx !== null && ry !== null) {
        ellipses.push({ cx, cy, rx, ry });
      }
    }
  }

  const totalPrimitives = paths.length + circles.length + ellipses.length;
  if (totalPrimitives === 0) return null;

  return {
    paths,
    ...(circles.length > 0 ? { circles } : {}),
    ...(ellipses.length > 0 ? { ellipses } : {}),
  };
}

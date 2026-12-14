/**
 * Strict schema validation for externalized pedagogical JSON resources
 * (ALIF-CURRICULUM-RESOURCES-01).
 *
 * Pure TypeScript module:
 * - Zero React dependencies
 * - Zero imports from `src/data/*` (acyclic dependency graph)
 * - Fail-fast explicit errors, zero silent fallback to hardcoded data
 */

export const PEDAGOGICAL_RESOURCE_SCHEMA_VERSION = 1 as const;

export type ResourceKind =
  | 'alphabet'
  | 'word-challenges'
  | 'treasure-stickers'
  | 'animal-shapes'
  | 'animal-drawing-bank'
  | 'word-slate-bank'
  | 'numbers'
  | 'audio-phrases';

export interface ResourceValidationIssue {
  resource: ResourceKind;
  path: string;
  code: string;
  message: string;
}

export type ResourceValidationResult<T> =
  | { valid: true; data: T; issues: [] }
  | { valid: false; issues: ResourceValidationIssue[] };

export const ALLOWED_ILLUSTRATION_IDS = [
  'lion', 'house', 'apple', 'fox', 'camel', 'moon', 'sun', 'fish',
  'star', 'book', 'rose', 'bird', 'mountain', 'tree', 'crown', 'lantern',
] as const;

export type ValidIllustrationId = (typeof ALLOWED_ILLUSTRATION_IDS)[number];

export const ALLOWED_WORD_CHALLENGE_CATEGORIES = ['Animaux', 'Nature', 'Fruits', 'Objets'] as const;
export type ValidWordChallengeCategory = (typeof ALLOWED_WORD_CHALLENGE_CATEGORIES)[number];

export const ALLOWED_STICKER_CATEGORIES = ['Compagnon', 'Nature', 'Sagesse'] as const;
export type ValidStickerCategory = (typeof ALLOWED_STICKER_CATEGORIES)[number];

export const ALLOWED_AUDIO_PHRASE_CATEGORIES = ['instruction', 'encouragement'] as const;
export type ValidAudioPhraseCategory = (typeof ALLOWED_AUDIO_PHRASE_CATEGORIES)[number];

const ILLUSTRATION_ID_SET: ReadonlySet<string> = new Set(ALLOWED_ILLUSTRATION_IDS);
const WORD_CHALLENGE_CATEGORY_SET: ReadonlySet<string> = new Set(ALLOWED_WORD_CHALLENGE_CATEGORIES);
const STICKER_CATEGORY_SET: ReadonlySet<string> = new Set(ALLOWED_STICKER_CATEGORIES);
const AUDIO_PHRASE_CATEGORY_SET: ReadonlySet<string> = new Set(ALLOWED_AUDIO_PHRASE_CATEGORIES);

const SAFE_ID_PATTERN = /^[a-z0-9][a-z0-9_-]*$/;
const SAFE_AUDIO_FILE_PATTERN = /^audio\/[a-zA-Z0-9/_-]+\.mp3$/;

// ---------------------------------------------------------------------------
// Externalized JSON resource data contracts (schema v1)
// ---------------------------------------------------------------------------

export interface ResourceTracePoint {
  x: number;
  y: number;
}

export interface AlphabetLetterResourceItem {
  id: string;
  order: number;
  chapter: number;
  letter: string;
  nameFr: string;
  arabicName: string;
  phonetic: string;
  tipFr: string;
  forms: { initial: string; medial: string; final: string };
  vowels: { fatha: string; kasra: string; damma: string };
  exampleWord: string;
  exampleTranslit: string;
  exampleFr: string;
  illustrationId: ValidIllustrationId;
  tracePoints: ResourceTracePoint[];
  traceDots?: ResourceTracePoint[];
}

export interface AlphabetResource {
  schemaVersion: typeof PEDAGOGICAL_RESOURCE_SCHEMA_VERSION;
  languageId: string;
  letters: AlphabetLetterResourceItem[];
}

export interface WordChallengeResourceItem {
  id: string;
  arabicWord: string;
  letters: string[];
  translit: string;
  french: string;
  category: ValidWordChallengeCategory;
  illustrationId: ValidIllustrationId;
  difficulty: 1 | 2;
}

export interface WordChallengesResource {
  schemaVersion: typeof PEDAGOGICAL_RESOURCE_SCHEMA_VERSION;
  languageId: string;
  items: WordChallengeResourceItem[];
}

export interface TreasureStickerResourceItem {
  id: string;
  title: string;
  arabicTitle: string;
  description: string;
  costStars: number;
  category: ValidStickerCategory;
  illustrationId: ValidIllustrationId;
}

export interface TreasureStickersResource {
  schemaVersion: typeof PEDAGOGICAL_RESOURCE_SCHEMA_VERSION;
  languageId: string;
  items: TreasureStickerResourceItem[];
}

export interface AnimalShapeGeometryResource {
  paths: string[];
  circles?: Array<{ cx: number; cy: number; r: number }>;
  ellipses?: Array<{ cx: number; cy: number; rx: number; ry: number }>;
}

export interface AnimalShapesResource {
  schemaVersion: typeof PEDAGOGICAL_RESOURCE_SCHEMA_VERSION;
  viewBox: string;
  shapes: Record<string, AnimalShapeGeometryResource>;
}

export interface AnimalDrawingResourceItem {
  id: string;
  letterId: string;
  targetChar: string;
  startsWithLetter: boolean;
  arabicWord: string;
  translit: string;
  french: string;
  shape: string;
}

export interface AnimalDrawingBankResource {
  schemaVersion: typeof PEDAGOGICAL_RESOURCE_SCHEMA_VERSION;
  languageId: string;
  items: AnimalDrawingResourceItem[];
}

export interface WordSlateResourceItem {
  id: string;
  letterId: string;
  arabicWord: string;
  beforeGap: string;
  afterGap: string;
  translit: string;
  french: string;
  illustrationId: ValidIllustrationId;
}

export interface WordSlateBankResource {
  schemaVersion: typeof PEDAGOGICAL_RESOURCE_SCHEMA_VERSION;
  languageId: string;
  items: WordSlateResourceItem[];
}

export interface NumberLevelResourceItem {
  id: string;
  min: number;
  max: number;
  label: string;
  shortLabel: string;
  titleFr: string;
  descriptionFr: string;
}

export interface NumberEntryResourceItem {
  id: string;
  value: number;
  display: string;
  arabicName: string;
  slug: string;
  audioFile: string;
  audioVoice?: string;
}

export interface NumbersResource {
  schemaVersion: typeof PEDAGOGICAL_RESOURCE_SCHEMA_VERSION;
  languageId: string;
  defaultLevelId: string;
  levels: NumberLevelResourceItem[];
  numbers: NumberEntryResourceItem[];
}

export interface AudioPhraseResourceItem {
  id: string;
  category: ValidAudioPhraseCategory;
  text: string;
}

export interface AudioPhrasesResource {
  schemaVersion: typeof PEDAGOGICAL_RESOURCE_SCHEMA_VERSION;
  languageId: string;
  phrases: AudioPhraseResourceItem[];
}

export interface PedagogicalResourcesBundle {
  alphabet: unknown;
  wordChallenges: unknown;
  treasureStickers: unknown;
  animalShapes: unknown;
  animalDrawingBank: unknown;
  wordSlateBank: unknown;
  numbers: unknown;
  audioPhrases: unknown;
}

export interface ValidatedPedagogicalResources {
  alphabet: AlphabetResource;
  wordChallenges: WordChallengesResource;
  treasureStickers: TreasureStickersResource;
  animalShapes: AnimalShapesResource;
  animalDrawingBank: AnimalDrawingBankResource;
  wordSlateBank: WordSlateBankResource;
  numbers: NumbersResource;
  audioPhrases: AudioPhrasesResource;
}

export interface ValidateAllResourcesOptions {
  /** Optional physical file check (relative to project root, e.g. "public/audio/..."). */
  fileExists?: (relativePath: string) => boolean;
  /** Optional manifest entry check (e.g. "fr:inst_letter_hunt"). */
  hasManifestKey?: (manifestKey: string) => boolean;
  /** Optional expected taught language id (e.g. "ar"). */
  expectedTaughtLanguageId?: string;
  /** Optional expected instruction language id (e.g. "fr"). */
  expectedInstructionLanguageId?: string;
}

// ---------------------------------------------------------------------------
// Shared internal validation helpers
// ---------------------------------------------------------------------------

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isNonEmptyString = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isSafeId = (v: unknown): v is string => typeof v === 'string' && SAFE_ID_PATTERN.test(v);

function pushIssue(
  issues: ResourceValidationIssue[],
  resource: ResourceKind,
  path: string,
  code: string,
  message: string
): void {
  issues.push({ resource, path, code, message });
}

function validateEnvelope(
  resource: ResourceKind,
  raw: unknown,
  issues: ResourceValidationIssue[],
  requireLanguageId: boolean,
  expectedLanguageId?: string
): Record<string, unknown> | null {
  if (!isRecord(raw)) {
    pushIssue(issues, resource, '$', 'INVALID_ROOT', 'La ressource JSON doit être un objet.');
    return null;
  }
  if (raw.schemaVersion !== PEDAGOGICAL_RESOURCE_SCHEMA_VERSION) {
    pushIssue(
      issues,
      resource,
      '$.schemaVersion',
      'INVALID_SCHEMA_VERSION',
      `schemaVersion attendu = ${PEDAGOGICAL_RESOURCE_SCHEMA_VERSION}, reçu = ${String(raw.schemaVersion)}.`
    );
  }
  if (requireLanguageId) {
    if (!isNonEmptyString(raw.languageId)) {
      pushIssue(issues, resource, '$.languageId', 'MISSING_LANGUAGE_ID', 'languageId doit être une chaîne non vide.');
    } else if (expectedLanguageId && raw.languageId !== expectedLanguageId) {
      pushIssue(
        issues,
        resource,
        '$.languageId',
        'UNEXPECTED_LANGUAGE_ID',
        `languageId attendu = "${expectedLanguageId}", reçu = "${raw.languageId}".`
      );
    }
  }
  return raw;
}

function checkUniqueSafeId(
  issues: ResourceValidationIssue[],
  resource: ResourceKind,
  path: string,
  value: unknown,
  seen: Set<string>,
  invalidCode = 'INVALID_ID',
  dupCode = 'DUPLICATE_ID'
): void {
  if (!isSafeId(value)) {
    pushIssue(issues, resource, path, invalidCode, `Identifiant invalide : "${String(value)}".`);
  } else if (seen.has(value)) {
    pushIssue(issues, resource, path, dupCode, `Identifiant dupliqué : "${value}".`);
  } else {
    seen.add(value);
  }
}

function checkRequiredStrings(
  issues: ResourceValidationIssue[],
  resource: ResourceKind,
  basePath: string,
  entry: Record<string, unknown>,
  fields: readonly string[]
): void {
  for (const field of fields) {
    if (!isNonEmptyString(entry[field])) {
      pushIssue(issues, resource, `${basePath}.${field}`, 'MISSING_STRING', `Le champ "${field}" doit être une chaîne non vide.`);
    }
  }
}

function checkIllustrationId(
  issues: ResourceValidationIssue[],
  resource: ResourceKind,
  path: string,
  value: unknown
): void {
  if (typeof value !== 'string' || !ILLUSTRATION_ID_SET.has(value)) {
    pushIssue(issues, resource, path, 'UNKNOWN_ILLUSTRATION_ID', `illustrationId inconnu : "${String(value)}".`);
  }
}

function checkLetterReference(
  issues: ResourceValidationIssue[],
  resource: ResourceKind,
  path: string,
  value: unknown,
  validLetterIds?: ReadonlySet<string>
): void {
  if (!isSafeId(value)) {
    pushIssue(issues, resource, path, 'INVALID_LETTER_ID', `letterId invalide : "${String(value)}".`);
  } else if (validLetterIds && !validLetterIds.has(value)) {
    pushIssue(issues, resource, path, 'UNKNOWN_LETTER_ID', `letterId inconnu dans l'alphabet : "${value}".`);
  }
}

function validateTracePoints(
  resource: ResourceKind,
  rawPoints: unknown,
  basePath: string,
  requireNonEmpty: boolean,
  issues: ResourceValidationIssue[]
): ResourceTracePoint[] {
  if (!Array.isArray(rawPoints)) {
    pushIssue(issues, resource, basePath, 'INVALID_TRACE_POINTS', `${basePath} doit être un tableau de points { x, y }.`);
    return [];
  }
  if (requireNonEmpty && rawPoints.length === 0) {
    pushIssue(issues, resource, basePath, 'EMPTY_TRACE_POINTS', `${basePath} ne peut pas être vide.`);
    return [];
  }
  const points: ResourceTracePoint[] = [];
  rawPoints.forEach((pt, idx) => {
    const ptPath = `${basePath}[${idx}]`;
    if (!isRecord(pt) || !isFiniteNumber(pt.x) || !isFiniteNumber(pt.y)) {
      pushIssue(issues, resource, ptPath, 'INVALID_TRACE_POINT', 'Chaque point de tracé doit contenir des nombres finis x et y.');
    } else if (pt.x < 0 || pt.x > 100 || pt.y < 0 || pt.y > 100) {
      pushIssue(issues, resource, ptPath, 'TRACE_POINT_OUT_OF_RANGE', `Point (${pt.x}, ${pt.y}) hors plage normalisée 0..100.`);
    } else {
      points.push({ x: pt.x, y: pt.y });
    }
  });
  return points;
}

// ---------------------------------------------------------------------------
// 1. Alphabet validator
// ---------------------------------------------------------------------------

export function validateAlphabetResource(
  raw: unknown,
  options?: { expectedLanguageId?: string }
): ResourceValidationResult<AlphabetResource> {
  const resource: ResourceKind = 'alphabet';
  const issues: ResourceValidationIssue[] = [];
  const root = validateEnvelope(resource, raw, issues, true, options?.expectedLanguageId);
  if (!root) return { valid: false, issues };

  if (!Array.isArray(root.letters) || root.letters.length === 0) {
    pushIssue(issues, resource, '$.letters', 'EMPTY_OR_INVALID_LETTERS', 'letters doit être un tableau non vide.');
    return { valid: false, issues };
  }

  const seenIds = new Set<string>();
  const seenOrders = new Set<number>();
  const letters: AlphabetLetterResourceItem[] = [];

  root.letters.forEach((entry, idx) => {
    const p = `$.letters[${idx}]`;
    if (!isRecord(entry)) {
      pushIssue(issues, resource, p, 'INVALID_ENTRY', 'Chaque entrée de lettre doit être un objet.');
      return;
    }

    checkUniqueSafeId(issues, resource, `${p}.id`, entry.id, seenIds);
    if (!Number.isInteger(entry.order) || (entry.order as number) < 1) {
      pushIssue(issues, resource, `${p}.order`, 'INVALID_ORDER', 'order doit être un entier strictement positif.');
    } else if (seenOrders.has(entry.order as number)) {
      pushIssue(issues, resource, `${p}.order`, 'DUPLICATE_ORDER', `Rang order dupliqué : ${entry.order}.`);
    } else {
      seenOrders.add(entry.order as number);
    }

    if (!Number.isInteger(entry.chapter) || (entry.chapter as number) < 1) {
      pushIssue(issues, resource, `${p}.chapter`, 'INVALID_CHAPTER', 'chapter doit être un entier strictement positif.');
    }

    checkRequiredStrings(issues, resource, p, entry, [
      'letter', 'nameFr', 'arabicName', 'phonetic', 'tipFr', 'exampleWord', 'exampleTranslit', 'exampleFr',
    ]);

    if (!isRecord(entry.forms) || !isNonEmptyString(entry.forms.initial) || !isNonEmptyString(entry.forms.medial) || !isNonEmptyString(entry.forms.final)) {
      pushIssue(issues, resource, `${p}.forms`, 'INVALID_FORMS', 'forms doit définir initial, medial et final.');
    }
    if (!isRecord(entry.vowels) || !isNonEmptyString(entry.vowels.fatha) || !isNonEmptyString(entry.vowels.kasra) || !isNonEmptyString(entry.vowels.damma)) {
      pushIssue(issues, resource, `${p}.vowels`, 'INVALID_VOWELS', 'vowels doit définir fatha, kasra et damma.');
    }

    checkIllustrationId(issues, resource, `${p}.illustrationId`, entry.illustrationId);
    const tracePoints = validateTracePoints(resource, entry.tracePoints, `${p}.tracePoints`, true, issues);
    const traceDots =
      entry.traceDots !== undefined
        ? validateTracePoints(resource, entry.traceDots, `${p}.traceDots`, false, issues)
        : undefined;

    if (issues.length === 0) {
      const forms = entry.forms as AlphabetLetterResourceItem['forms'];
      const vowels = entry.vowels as AlphabetLetterResourceItem['vowels'];
      const item: AlphabetLetterResourceItem = {
        id: entry.id as string,
        order: entry.order as number,
        chapter: entry.chapter as number,
        letter: entry.letter as string,
        nameFr: entry.nameFr as string,
        arabicName: entry.arabicName as string,
        phonetic: entry.phonetic as string,
        tipFr: entry.tipFr as string,
        forms: { initial: forms.initial, medial: forms.medial, final: forms.final },
        vowels: { fatha: vowels.fatha, kasra: vowels.kasra, damma: vowels.damma },
        exampleWord: entry.exampleWord as string,
        exampleTranslit: entry.exampleTranslit as string,
        exampleFr: entry.exampleFr as string,
        illustrationId: entry.illustrationId as ValidIllustrationId,
        tracePoints,
      };
      if (traceDots !== undefined) item.traceDots = traceDots;
      letters.push(item);
    }
  });

  if (issues.length > 0) return { valid: false, issues };
  return {
    valid: true,
    data: { schemaVersion: PEDAGOGICAL_RESOURCE_SCHEMA_VERSION, languageId: root.languageId as string, letters },
    issues: [],
  };
}

// ---------------------------------------------------------------------------
// 2. Word challenges validator
// ---------------------------------------------------------------------------

export function validateWordChallengesResource(
  raw: unknown,
  options?: { expectedLanguageId?: string }
): ResourceValidationResult<WordChallengesResource> {
  const resource: ResourceKind = 'word-challenges';
  const issues: ResourceValidationIssue[] = [];
  const root = validateEnvelope(resource, raw, issues, true, options?.expectedLanguageId);
  if (!root) return { valid: false, issues };

  if (!Array.isArray(root.items) || root.items.length === 0) {
    pushIssue(issues, resource, '$.items', 'EMPTY_OR_INVALID_ITEMS', 'items doit être un tableau non vide.');
    return { valid: false, issues };
  }

  const seenIds = new Set<string>();
  const items: WordChallengeResourceItem[] = [];

  root.items.forEach((entry, idx) => {
    const p = `$.items[${idx}]`;
    if (!isRecord(entry)) {
      pushIssue(issues, resource, p, 'INVALID_ENTRY', 'Chaque défi mot doit être un objet.');
      return;
    }

    checkUniqueSafeId(issues, resource, `${p}.id`, entry.id, seenIds);
    checkRequiredStrings(issues, resource, p, entry, ['arabicWord', 'translit', 'french']);

    if (!Array.isArray(entry.letters) || entry.letters.length === 0 || !entry.letters.every(isNonEmptyString)) {
      pushIssue(issues, resource, `${p}.letters`, 'INVALID_LETTERS', 'letters doit être un tableau non vide de lettres.');
    }
    if (typeof entry.category !== 'string' || !WORD_CHALLENGE_CATEGORY_SET.has(entry.category)) {
      pushIssue(issues, resource, `${p}.category`, 'INVALID_CATEGORY', `Catégorie inconnue : "${String(entry.category)}".`);
    }
    checkIllustrationId(issues, resource, `${p}.illustrationId`, entry.illustrationId);
    if (entry.difficulty !== 1 && entry.difficulty !== 2) {
      pushIssue(issues, resource, `${p}.difficulty`, 'INVALID_DIFFICULTY', `difficulty doit valoir 1 ou 2, reçu : ${String(entry.difficulty)}.`);
    }

    if (issues.length === 0) {
      items.push({
        id: entry.id as string,
        arabicWord: entry.arabicWord as string,
        letters: [...(entry.letters as string[])],
        translit: entry.translit as string,
        french: entry.french as string,
        category: entry.category as ValidWordChallengeCategory,
        illustrationId: entry.illustrationId as ValidIllustrationId,
        difficulty: entry.difficulty as 1 | 2,
      });
    }
  });

  if (issues.length > 0) return { valid: false, issues };
  return {
    valid: true,
    data: { schemaVersion: PEDAGOGICAL_RESOURCE_SCHEMA_VERSION, languageId: root.languageId as string, items },
    issues: [],
  };
}

// ---------------------------------------------------------------------------
// 3. Treasure stickers validator
// ---------------------------------------------------------------------------

export function validateTreasureStickersResource(
  raw: unknown,
  options?: { expectedLanguageId?: string }
): ResourceValidationResult<TreasureStickersResource> {
  const resource: ResourceKind = 'treasure-stickers';
  const issues: ResourceValidationIssue[] = [];
  const root = validateEnvelope(resource, raw, issues, true, options?.expectedLanguageId);
  if (!root) return { valid: false, issues };

  if (!Array.isArray(root.items) || root.items.length === 0) {
    pushIssue(issues, resource, '$.items', 'EMPTY_OR_INVALID_ITEMS', 'items doit être un tableau non vide.');
    return { valid: false, issues };
  }

  const seenIds = new Set<string>();
  const items: TreasureStickerResourceItem[] = [];

  root.items.forEach((entry, idx) => {
    const p = `$.items[${idx}]`;
    if (!isRecord(entry)) {
      pushIssue(issues, resource, p, 'INVALID_ENTRY', 'Chaque autocollant doit être un objet.');
      return;
    }

    checkUniqueSafeId(issues, resource, `${p}.id`, entry.id, seenIds);
    checkRequiredStrings(issues, resource, p, entry, ['title', 'arabicTitle', 'description']);

    if (!Number.isInteger(entry.costStars) || (entry.costStars as number) < 0) {
      pushIssue(issues, resource, `${p}.costStars`, 'INVALID_COST_STARS', 'costStars doit être un entier positif ou nul.');
    }
    if (typeof entry.category !== 'string' || !STICKER_CATEGORY_SET.has(entry.category)) {
      pushIssue(issues, resource, `${p}.category`, 'INVALID_CATEGORY', `Catégorie inconnue : "${String(entry.category)}".`);
    }
    checkIllustrationId(issues, resource, `${p}.illustrationId`, entry.illustrationId);

    if (issues.length === 0) {
      items.push({
        id: entry.id as string,
        title: entry.title as string,
        arabicTitle: entry.arabicTitle as string,
        description: entry.description as string,
        costStars: entry.costStars as number,
        category: entry.category as ValidStickerCategory,
        illustrationId: entry.illustrationId as ValidIllustrationId,
      });
    }
  });

  if (issues.length > 0) return { valid: false, issues };
  return {
    valid: true,
    data: { schemaVersion: PEDAGOGICAL_RESOURCE_SCHEMA_VERSION, languageId: root.languageId as string, items },
    issues: [],
  };
}

// ---------------------------------------------------------------------------
// 4. Shared animal shapes validator
// ---------------------------------------------------------------------------

export function validateAnimalShapesResource(raw: unknown): ResourceValidationResult<AnimalShapesResource> {
  const resource: ResourceKind = 'animal-shapes';
  const issues: ResourceValidationIssue[] = [];
  const root = validateEnvelope(resource, raw, issues, false);
  if (!root) return { valid: false, issues };

  if (!isNonEmptyString(root.viewBox)) {
    pushIssue(issues, resource, '$.viewBox', 'MISSING_VIEWBOX', 'viewBox doit être une chaîne non vide.');
  }
  if (!isRecord(root.shapes) || Object.keys(root.shapes).length === 0) {
    pushIssue(issues, resource, '$.shapes', 'EMPTY_OR_INVALID_SHAPES', 'shapes doit être un objet non vide.');
    return { valid: false, issues };
  }

  const shapes: Record<string, AnimalShapeGeometryResource> = {};

  for (const [shapeKey, rawGeom] of Object.entries(root.shapes)) {
    const p = `$.shapes.${shapeKey}`;
    if (!isSafeId(shapeKey)) {
      pushIssue(issues, resource, p, 'INVALID_SHAPE_KEY', `Clé de forme invalide : "${shapeKey}".`);
      continue;
    }
    if (!isRecord(rawGeom)) {
      pushIssue(issues, resource, p, 'INVALID_SHAPE_GEOMETRY', 'Chaque géométrie de forme doit être un objet.');
      continue;
    }
    if (!Array.isArray(rawGeom.paths) || rawGeom.paths.length === 0 || !rawGeom.paths.every(isNonEmptyString)) {
      pushIssue(issues, resource, `${p}.paths`, 'INVALID_PATHS', 'paths doit être un tableau non vide de tracés SVG.');
    }

    let circles: Array<{ cx: number; cy: number; r: number }> | undefined;
    if (rawGeom.circles !== undefined) {
      if (!Array.isArray(rawGeom.circles)) {
        pushIssue(issues, resource, `${p}.circles`, 'INVALID_CIRCLES', 'circles doit être un tableau.');
      } else {
        circles = [];
        rawGeom.circles.forEach((c, idx) => {
          if (!isRecord(c) || !isFiniteNumber(c.cx) || !isFiniteNumber(c.cy) || !isFiniteNumber(c.r) || c.r <= 0) {
            pushIssue(issues, resource, `${p}.circles[${idx}]`, 'INVALID_CIRCLE', 'Chaque cercle doit définir cx, cy et r > 0.');
          } else {
            circles!.push({ cx: c.cx, cy: c.cy, r: c.r });
          }
        });
      }
    }

    let ellipses: Array<{ cx: number; cy: number; rx: number; ry: number }> | undefined;
    if (rawGeom.ellipses !== undefined) {
      if (!Array.isArray(rawGeom.ellipses)) {
        pushIssue(issues, resource, `${p}.ellipses`, 'INVALID_ELLIPSES', 'ellipses doit être un tableau.');
      } else {
        ellipses = [];
        rawGeom.ellipses.forEach((e, idx) => {
          if (!isRecord(e) || !isFiniteNumber(e.cx) || !isFiniteNumber(e.cy) || !isFiniteNumber(e.rx) || !isFiniteNumber(e.ry) || e.rx <= 0 || e.ry <= 0) {
            pushIssue(issues, resource, `${p}.ellipses[${idx}]`, 'INVALID_ELLIPSE', 'Chaque ellipse doit définir cx, cy, rx > 0 et ry > 0.');
          } else {
            ellipses!.push({ cx: e.cx, cy: e.cy, rx: e.rx, ry: e.ry });
          }
        });
      }
    }

    if (issues.length === 0) {
      const geom: AnimalShapeGeometryResource = { paths: [...(rawGeom.paths as string[])] };
      if (circles !== undefined) geom.circles = circles;
      if (ellipses !== undefined) geom.ellipses = ellipses;
      shapes[shapeKey] = geom;
    }
  }

  if (issues.length > 0) return { valid: false, issues };
  return {
    valid: true,
    data: { schemaVersion: PEDAGOGICAL_RESOURCE_SCHEMA_VERSION, viewBox: root.viewBox as string, shapes },
    issues: [],
  };
}

// ---------------------------------------------------------------------------
// 5. Animal drawing bank validator
// ---------------------------------------------------------------------------

export function validateAnimalDrawingBankResource(
  raw: unknown,
  options?: { expectedLanguageId?: string; validLetterIds?: ReadonlySet<string>; validShapeKeys?: ReadonlySet<string> }
): ResourceValidationResult<AnimalDrawingBankResource> {
  const resource: ResourceKind = 'animal-drawing-bank';
  const issues: ResourceValidationIssue[] = [];
  const root = validateEnvelope(resource, raw, issues, true, options?.expectedLanguageId);
  if (!root) return { valid: false, issues };

  if (!Array.isArray(root.items) || root.items.length === 0) {
    pushIssue(issues, resource, '$.items', 'EMPTY_OR_INVALID_ITEMS', 'items doit être un tableau non vide.');
    return { valid: false, issues };
  }

  const seenIds = new Set<string>();
  const items: AnimalDrawingResourceItem[] = [];

  root.items.forEach((entry, idx) => {
    const p = `$.items[${idx}]`;
    if (!isRecord(entry)) {
      pushIssue(issues, resource, p, 'INVALID_ENTRY', 'Chaque modèle animal doit être un objet.');
      return;
    }

    checkUniqueSafeId(issues, resource, `${p}.id`, entry.id, seenIds);
    checkLetterReference(issues, resource, `${p}.letterId`, entry.letterId, options?.validLetterIds);
    checkRequiredStrings(issues, resource, p, entry, ['targetChar', 'arabicWord', 'translit', 'french']);

    if (typeof entry.startsWithLetter !== 'boolean') {
      pushIssue(issues, resource, `${p}.startsWithLetter`, 'INVALID_BOOLEAN', 'startsWithLetter doit être un booléen.');
    }
    if (!isSafeId(entry.shape)) {
      pushIssue(issues, resource, `${p}.shape`, 'INVALID_SHAPE_KEY', `shape invalide : "${String(entry.shape)}".`);
    } else if (options?.validShapeKeys && !options.validShapeKeys.has(entry.shape)) {
      pushIssue(issues, resource, `${p}.shape`, 'UNKNOWN_SHAPE_KEY', `shape inconnu dans animal-shapes.json : "${entry.shape}".`);
    }

    if (issues.length === 0) {
      items.push({
        id: entry.id as string,
        letterId: entry.letterId as string,
        targetChar: entry.targetChar as string,
        startsWithLetter: entry.startsWithLetter as boolean,
        arabicWord: entry.arabicWord as string,
        translit: entry.translit as string,
        french: entry.french as string,
        shape: entry.shape as string,
      });
    }
  });

  if (issues.length > 0) return { valid: false, issues };
  return {
    valid: true,
    data: { schemaVersion: PEDAGOGICAL_RESOURCE_SCHEMA_VERSION, languageId: root.languageId as string, items },
    issues: [],
  };
}

// ---------------------------------------------------------------------------
// 6. Word slate bank validator
// ---------------------------------------------------------------------------

export function validateWordSlateBankResource(
  raw: unknown,
  options?: { expectedLanguageId?: string; validLetterIds?: ReadonlySet<string> }
): ResourceValidationResult<WordSlateBankResource> {
  const resource: ResourceKind = 'word-slate-bank';
  const issues: ResourceValidationIssue[] = [];
  const root = validateEnvelope(resource, raw, issues, true, options?.expectedLanguageId);
  if (!root) return { valid: false, issues };

  if (!Array.isArray(root.items) || root.items.length === 0) {
    pushIssue(issues, resource, '$.items', 'EMPTY_OR_INVALID_ITEMS', 'items doit être un tableau non vide.');
    return { valid: false, issues };
  }

  const seenIds = new Set<string>();
  const items: WordSlateResourceItem[] = [];

  root.items.forEach((entry, idx) => {
    const p = `$.items[${idx}]`;
    if (!isRecord(entry)) {
      pushIssue(issues, resource, p, 'INVALID_ENTRY', 'Chaque mot d’ardoise doit être un objet.');
      return;
    }

    checkUniqueSafeId(issues, resource, `${p}.id`, entry.id, seenIds);
    checkLetterReference(issues, resource, `${p}.letterId`, entry.letterId, options?.validLetterIds);
    checkRequiredStrings(issues, resource, p, entry, ['arabicWord', 'translit', 'french']);

    if (typeof entry.beforeGap !== 'string') {
      pushIssue(issues, resource, `${p}.beforeGap`, 'INVALID_STRING', 'beforeGap doit être une chaîne de caractères.');
    }
    if (typeof entry.afterGap !== 'string') {
      pushIssue(issues, resource, `${p}.afterGap`, 'INVALID_STRING', 'afterGap doit être une chaîne de caractères.');
    }
    checkIllustrationId(issues, resource, `${p}.illustrationId`, entry.illustrationId);

    if (issues.length === 0) {
      items.push({
        id: entry.id as string,
        letterId: entry.letterId as string,
        arabicWord: entry.arabicWord as string,
        beforeGap: entry.beforeGap as string,
        afterGap: entry.afterGap as string,
        translit: entry.translit as string,
        french: entry.french as string,
        illustrationId: entry.illustrationId as ValidIllustrationId,
      });
    }
  });

  if (issues.length > 0) return { valid: false, issues };
  return {
    valid: true,
    data: { schemaVersion: PEDAGOGICAL_RESOURCE_SCHEMA_VERSION, languageId: root.languageId as string, items },
    issues: [],
  };
}

// ---------------------------------------------------------------------------
// 7. Numbers validator
// ---------------------------------------------------------------------------

export function validateNumbersResource(
  raw: unknown,
  options?: { expectedLanguageId?: string; fileExists?: (relativePath: string) => boolean }
): ResourceValidationResult<NumbersResource> {
  const resource: ResourceKind = 'numbers';
  const issues: ResourceValidationIssue[] = [];
  const root = validateEnvelope(resource, raw, issues, true, options?.expectedLanguageId);
  if (!root) return { valid: false, issues };

  if (!isSafeId(root.defaultLevelId)) {
    pushIssue(issues, resource, '$.defaultLevelId', 'INVALID_DEFAULT_LEVEL', `defaultLevelId invalide : "${String(root.defaultLevelId)}".`);
  }
  if (!Array.isArray(root.levels) || root.levels.length === 0) {
    pushIssue(issues, resource, '$.levels', 'EMPTY_OR_INVALID_LEVELS', 'levels doit être un tableau non vide.');
  }
  if (!Array.isArray(root.numbers) || root.numbers.length === 0) {
    pushIssue(issues, resource, '$.numbers', 'EMPTY_OR_INVALID_NUMBERS', 'numbers doit être un tableau non vide.');
  }
  if (!Array.isArray(root.levels) || !Array.isArray(root.numbers)) {
    return { valid: false, issues };
  }

  const seenLevelIds = new Set<string>();
  const levels: NumberLevelResourceItem[] = [];

  root.levels.forEach((lvl, idx) => {
    const p = `$.levels[${idx}]`;
    if (!isRecord(lvl)) {
      pushIssue(issues, resource, p, 'INVALID_LEVEL', 'Chaque niveau de nombres doit être un objet.');
      return;
    }
    checkUniqueSafeId(issues, resource, `${p}.id`, lvl.id, seenLevelIds, 'INVALID_LEVEL_ID', 'DUPLICATE_LEVEL_ID');
    if (!Number.isInteger(lvl.min) || (lvl.min as number) < 0) {
      pushIssue(issues, resource, `${p}.min`, 'INVALID_RANGE_MIN', 'min doit être un entier positif ou nul.');
    }
    if (!Number.isInteger(lvl.max) || (Number.isInteger(lvl.min) && (lvl.max as number) < (lvl.min as number))) {
      pushIssue(issues, resource, `${p}.max`, 'INVALID_RANGE_MAX', 'max doit être un entier supérieur ou égal à min.');
    }
    checkRequiredStrings(issues, resource, p, lvl, ['label', 'shortLabel', 'titleFr', 'descriptionFr']);
    if (issues.length === 0) {
      levels.push({
        id: lvl.id as string,
        min: lvl.min as number,
        max: lvl.max as number,
        label: lvl.label as string,
        shortLabel: lvl.shortLabel as string,
        titleFr: lvl.titleFr as string,
        descriptionFr: lvl.descriptionFr as string,
      });
    }
  });

  if (typeof root.defaultLevelId === 'string' && !seenLevelIds.has(root.defaultLevelId)) {
    pushIssue(issues, resource, '$.defaultLevelId', 'UNKNOWN_DEFAULT_LEVEL', `defaultLevelId "${root.defaultLevelId}" introuvable dans levels.`);
  }

  const seenNumberIds = new Set<string>();
  const seenValues = new Set<number>();
  const numbers: NumberEntryResourceItem[] = [];

  root.numbers.forEach((entry, idx) => {
    const p = `$.numbers[${idx}]`;
    if (!isRecord(entry)) {
      pushIssue(issues, resource, p, 'INVALID_NUMBER_ENTRY', 'Chaque nombre doit être un objet.');
      return;
    }
    checkUniqueSafeId(issues, resource, `${p}.id`, entry.id, seenNumberIds);
    if (!Number.isInteger(entry.value) || (entry.value as number) < 0) {
      pushIssue(issues, resource, `${p}.value`, 'INVALID_VALUE', 'value doit être un entier positif ou nul.');
    } else if (seenValues.has(entry.value as number)) {
      pushIssue(issues, resource, `${p}.value`, 'DUPLICATE_VALUE', `Valeur numérique dupliquée : ${entry.value}.`);
    } else {
      seenValues.add(entry.value as number);
    }

    if (typeof entry.display !== 'string' || entry.display !== String(entry.value)) {
      pushIssue(issues, resource, `${p}.display`, 'INVALID_DISPLAY', `display doit correspondre au chiffre LTR "${String(entry.value)}", reçu "${String(entry.display)}".`);
    }
    if (!isNonEmptyString(entry.arabicName)) {
      pushIssue(issues, resource, `${p}.arabicName`, 'MISSING_STRING', 'arabicName doit être une chaîne non vide.');
    }
    if (!isSafeId(entry.slug)) {
      pushIssue(issues, resource, `${p}.slug`, 'INVALID_SLUG', `slug invalide : "${String(entry.slug)}".`);
    }
    if (typeof entry.audioFile !== 'string' || !SAFE_AUDIO_FILE_PATTERN.test(entry.audioFile)) {
      pushIssue(issues, resource, `${p}.audioFile`, 'INVALID_AUDIO_PATH', `audioFile invalide : "${String(entry.audioFile)}".`);
    } else if (options?.fileExists && !options.fileExists(`public/${entry.audioFile}`)) {
      pushIssue(issues, resource, `${p}.audioFile`, 'MISSING_AUDIO_FILE', `Fichier audio introuvable sur disque : "public/${entry.audioFile}".`);
    }
    if (entry.audioVoice !== undefined && !isNonEmptyString(entry.audioVoice)) {
      pushIssue(issues, resource, `${p}.audioVoice`, 'MISSING_STRING', 'audioVoice doit être une chaîne non vide.');
    }

    if (issues.length === 0) {
      numbers.push({
        id: entry.id as string,
        value: entry.value as number,
        display: entry.display as string,
        arabicName: entry.arabicName as string,
        slug: entry.slug as string,
        audioFile: entry.audioFile as string,
        ...(typeof entry.audioVoice === 'string' ? { audioVoice: entry.audioVoice.trim() } : {}),
      });
    }
  });

  if (issues.length === 0) {
    for (const lvl of levels) {
      if (!numbers.some((n) => n.value >= lvl.min && n.value <= lvl.max)) {
        pushIssue(issues, resource, '$.levels', 'EMPTY_LEVEL_COVERAGE', `Le niveau "${lvl.id}" (${lvl.min}..${lvl.max}) ne couvre aucun nombre.`);
      }
    }
  }

  if (issues.length > 0) return { valid: false, issues };
  return {
    valid: true,
    data: {
      schemaVersion: PEDAGOGICAL_RESOURCE_SCHEMA_VERSION,
      languageId: root.languageId as string,
      defaultLevelId: root.defaultLevelId as string,
      levels,
      numbers,
    },
    issues: [],
  };
}

// ---------------------------------------------------------------------------
// 8. Instruction audio phrases validator
// ---------------------------------------------------------------------------

export function validateAudioPhrasesResource(
  raw: unknown,
  options?: { expectedLanguageId?: string; hasManifestKey?: (manifestKey: string) => boolean }
): ResourceValidationResult<AudioPhrasesResource> {
  const resource: ResourceKind = 'audio-phrases';
  const issues: ResourceValidationIssue[] = [];
  const root = validateEnvelope(resource, raw, issues, true, options?.expectedLanguageId);
  if (!root) return { valid: false, issues };

  if (!Array.isArray(root.phrases) || root.phrases.length === 0) {
    pushIssue(issues, resource, '$.phrases', 'EMPTY_OR_INVALID_PHRASES', 'phrases doit être un tableau non vide.');
    return { valid: false, issues };
  }

  const seenIds = new Set<string>();
  const phrases: AudioPhraseResourceItem[] = [];
  const languageId = typeof root.languageId === 'string' ? root.languageId : '';

  root.phrases.forEach((entry, idx) => {
    const p = `$.phrases[${idx}]`;
    if (!isRecord(entry)) {
      pushIssue(issues, resource, p, 'INVALID_ENTRY', 'Chaque phrase audio doit être un objet.');
      return;
    }

    checkUniqueSafeId(issues, resource, `${p}.id`, entry.id, seenIds);
    if (typeof entry.category !== 'string' || !AUDIO_PHRASE_CATEGORY_SET.has(entry.category)) {
      pushIssue(issues, resource, `${p}.category`, 'INVALID_CATEGORY', `Catégorie de phrase inconnue : "${String(entry.category)}".`);
    }
    if (!isNonEmptyString(entry.text)) {
      pushIssue(issues, resource, `${p}.text`, 'MISSING_STRING', 'text doit être une chaîne non vide.');
    }
    if (options?.hasManifestKey && typeof entry.id === 'string' && languageId.length > 0 && !options.hasManifestKey(`${languageId}:${entry.id}`)) {
      pushIssue(issues, resource, `${p}.id`, 'MISSING_AUDIO_MANIFEST_ENTRY', `Clé audio absente du manifest : "${languageId}:${entry.id}".`);
    }

    if (issues.length === 0) {
      phrases.push({
        id: entry.id as string,
        category: entry.category as ValidAudioPhraseCategory,
        text: entry.text as string,
      });
    }
  });

  if (issues.length > 0) return { valid: false, issues };
  return {
    valid: true,
    data: { schemaVersion: PEDAGOGICAL_RESOURCE_SCHEMA_VERSION, languageId: root.languageId as string, phrases },
    issues: [],
  };
}

// ---------------------------------------------------------------------------
// Fail-fast assertion & full bundle cross-validation
// ---------------------------------------------------------------------------

export function assertValidResource<T>(result: ResourceValidationResult<T>, resourceLabel: string): T {
  if (result.valid) return result.data;
  const summary = result.issues
    .slice(0, 5)
    .map((issue) => `${issue.path} [${issue.code}] ${issue.message}`)
    .join(' ; ');
  throw new Error(
    `[AlifResources] Ressource pédagogique invalide (${resourceLabel}, ${result.issues.length} erreur(s)) : ${summary}`
  );
}

export function validateAllPedagogicalResources(
  bundle: PedagogicalResourcesBundle,
  options?: ValidateAllResourcesOptions
): ResourceValidationResult<ValidatedPedagogicalResources> {
  const issues: ResourceValidationIssue[] = [];

  const alphabetRes = validateAlphabetResource(bundle.alphabet, { expectedLanguageId: options?.expectedTaughtLanguageId });
  if (!alphabetRes.valid) issues.push(...alphabetRes.issues);

  const wordChallengesRes = validateWordChallengesResource(bundle.wordChallenges, { expectedLanguageId: options?.expectedTaughtLanguageId });
  if (!wordChallengesRes.valid) issues.push(...wordChallengesRes.issues);

  const stickersRes = validateTreasureStickersResource(bundle.treasureStickers, { expectedLanguageId: options?.expectedTaughtLanguageId });
  if (!stickersRes.valid) issues.push(...stickersRes.issues);

  const shapesRes = validateAnimalShapesResource(bundle.animalShapes);
  if (!shapesRes.valid) issues.push(...shapesRes.issues);

  const validLetterIds = alphabetRes.valid ? new Set(alphabetRes.data.letters.map((l) => l.id)) : undefined;
  const validShapeKeys = shapesRes.valid ? new Set(Object.keys(shapesRes.data.shapes)) : undefined;

  const animalBankRes = validateAnimalDrawingBankResource(bundle.animalDrawingBank, {
    expectedLanguageId: options?.expectedTaughtLanguageId,
    validLetterIds,
    validShapeKeys,
  });
  if (!animalBankRes.valid) issues.push(...animalBankRes.issues);

  const slateBankRes = validateWordSlateBankResource(bundle.wordSlateBank, {
    expectedLanguageId: options?.expectedTaughtLanguageId,
    validLetterIds,
  });
  if (!slateBankRes.valid) issues.push(...slateBankRes.issues);

  const numbersRes = validateNumbersResource(bundle.numbers, {
    expectedLanguageId: options?.expectedTaughtLanguageId,
    fileExists: options?.fileExists,
  });
  if (!numbersRes.valid) issues.push(...numbersRes.issues);

  const audioPhrasesRes = validateAudioPhrasesResource(bundle.audioPhrases, {
    expectedLanguageId: options?.expectedInstructionLanguageId,
    hasManifestKey: options?.hasManifestKey,
  });
  if (!audioPhrasesRes.valid) issues.push(...audioPhrasesRes.issues);

  if (
    issues.length > 0 ||
    !alphabetRes.valid ||
    !wordChallengesRes.valid ||
    !stickersRes.valid ||
    !shapesRes.valid ||
    !animalBankRes.valid ||
    !slateBankRes.valid ||
    !numbersRes.valid ||
    !audioPhrasesRes.valid
  ) {
    return { valid: false, issues };
  }

  return {
    valid: true,
    data: {
      alphabet: alphabetRes.data,
      wordChallenges: wordChallengesRes.data,
      treasureStickers: stickersRes.data,
      animalShapes: shapesRes.data,
      animalDrawingBank: animalBankRes.data,
      wordSlateBank: slateBankRes.data,
      numbers: numbersRes.data,
      audioPhrases: audioPhrasesRes.data,
    },
    issues: [],
  };
}

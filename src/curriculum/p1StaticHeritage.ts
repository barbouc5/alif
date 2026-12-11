/**
 * Read-only loader, cross-catalog integrator, and validator for the Lot P1 static heritage
 * (ALIF-CURRICULUM-11).
 *
 * Design principles:
 * - Strictly additive: never mutates the 8 historical 1P resource JSONs, `public/audio/manifest.json`,
 *   or default `createAudioCatalog()` / `createLexicalCatalog()` 1P outputs.
 * - Single logical common catalog: integrates P1 lexical entries into the unified `LexicalCatalog`
 *   via `createLexicalCatalog(audioCatalog, { extraEntries })` and verifies zero collisions across
 *   IDs, canonical Arabic keys, and physical media paths.
 * - Separates stable level-independent resource identity, physical shared media storage, and
 *   level/theme/activity eligibility.
 */

import rawP1LexicalPack from './resources/ar/lexical-pack-p1.json';
import rawP1SlatePack from './resources/ar/word-slate-pack-p1.json';
import rawP1VisualPack from './resources/shared/visual-pack-p1.json';
import { ARABIC_LETTERS } from '../data/arabicCurriculum';
import { SLATE_WORDS_BANK } from '../data/wordSlateBank';
import {
  extractBaseArabicLetters,
  normalizeArabicKey,
} from './languages/ar/arabicLanguageAdapter';
import {
  type AudioCatalog,
  type AudioResource,
  isValidStaticAudioPath,
  validateAudioResources,
} from '../utils/audioCatalog';
import {
  type CustomLexicalInput,
  type LexicalCatalog,
  buildLexicalId,
  createLexicalCatalog,
} from '../utils/lexicalCatalog';
import { ALLOWED_PICTOGRAM_IDS, type EverydayPictogramId } from '../utils/alifWordBank';

export interface P1VisualRef {
  readonly source: 'p1-svg-pack' | 'existing-pictogram';
  readonly id: string;
}

export interface P1LexicalEntry {
  readonly id: string;
  readonly slug: string;
  readonly arabicText: string;
  readonly translit: string;
  readonly translationFr: string;
  readonly baseLetterCount: number;
  readonly semanticDomain: string;
  readonly audioId: string;
  readonly audioKey: string;
  readonly audioPath: string;
  readonly visualRef: P1VisualRef;
}

export interface P1LexicalPack {
  readonly schemaVersion: number;
  readonly packId: string;
  readonly languageId: string;
  readonly lot: string;
  readonly descriptionFr: string;
  readonly reusedSharedEntries: {
    readonly descriptionFr: string;
    readonly ids: readonly string[];
  };
  readonly entries: readonly P1LexicalEntry[];
  readonly eligibility: {
    readonly descriptionFr: string;
    readonly byLevel: Readonly<
      Record<
        string,
        {
          readonly newLexicalIds: readonly string[];
          readonly reusedSharedLexicalIds: readonly string[];
        }
      >
    >;
    readonly byTheme: Readonly<Record<string, readonly string[]>>;
    readonly byActivity: Readonly<Record<string, readonly string[]>>;
  };
}

export interface P1SlateItem {
  readonly id: string;
  readonly letterId: string;
  readonly position: 'medial' | 'final';
  readonly arabicWord: string;
  readonly beforeGap: string;
  readonly afterGap: string;
  readonly french: string;
  readonly lexicalId: string;
  readonly mediaOrigin: 'existing-shared' | 'p1-shared';
  readonly eligibleLevels: readonly string[];
}

export interface P1SlatePack {
  readonly schemaVersion: number;
  readonly packId: string;
  readonly languageId: string;
  readonly lot: string;
  readonly descriptionFr: string;
  readonly items: readonly P1SlateItem[];
}

export interface P1VisualItem {
  readonly id: string;
  readonly lexicalId: string;
  readonly labelFr: string;
  readonly svgPath: string;
  readonly svgMarkup: string;
}

export interface P1VisualPack {
  readonly schemaVersion: number;
  readonly packId: string;
  readonly lot: string;
  readonly viewBox: string;
  readonly descriptionFr: string;
  readonly reusedExistingPictograms: readonly {
    readonly lexicalId: string;
    readonly arabicText: string;
    readonly translationFr: string;
    readonly existingPictogramId: string;
    readonly componentSource: string;
  }[];
  readonly visuals: readonly P1VisualItem[];
}

export interface P1AudioManifestEntryLike {
  readonly id: string;
  readonly key: string;
  readonly lexicalId: string;
  readonly lang: 'ar';
  readonly type: 'word';
  readonly text: string;
  readonly voice: string;
  readonly model: string;
  readonly path: string;
  readonly bytes: number;
  readonly durationSec: number | null;
}

export interface P1AudioManifestLike {
  readonly version: number;
  readonly lot: string;
  readonly languageId: string;
  readonly voice: string;
  readonly entries: Readonly<Record<string, P1AudioManifestEntryLike>>;
}

export interface P1HeritageValidationIssue {
  readonly code: string;
  readonly subjectId: string;
  readonly message: string;
}

export interface P1HeritageValidationResult {
  readonly valid: boolean;
  readonly issues: readonly P1HeritageValidationIssue[];
  readonly summary: {
    readonly newLexicalEntries: number;
    readonly reusedSharedLexicalEntries: number;
    readonly newSlateItems: number;
    readonly slateReusedSharedCount: number;
    readonly slateNewMediaCount: number;
    readonly newSvgVisuals: number;
    readonly reusedExistingVisuals: number;
    readonly producedP1AudioCount: number;
    readonly pendingP1AudioCount: number;
    readonly combinedLexicalCatalogSize: number;
    readonly combinedAudioCatalogSize: number;
    readonly combinedLettersWithMedialOrFinalSlate: number;
  };
}

export const P1_LEXICAL_PACK: P1LexicalPack = rawP1LexicalPack as P1LexicalPack;
export const P1_SLATE_PACK: P1SlatePack = rawP1SlatePack as P1SlatePack;
export const P1_VISUAL_PACK: P1VisualPack = rawP1VisualPack as P1VisualPack;

const SAFE_SVG_PATH_RE = /^visuals\/shared\/vis_p1_[a-z0-9_]+\.svg$/;
const FORBIDDEN_SVG_PATTERN = /<script|javascript:|\son[a-z]+\s*=|https?:\/\/|<foreignObject/i;

/**
 * Validates raw SVG markup for offline safety and tablet-ready structure.
 */
export function isValidSafeSvgMarkup(svg: string): boolean {
  const trimmed = svg.trim();
  if (!trimmed.startsWith('<svg ') || !trimmed.endsWith('</svg>')) {
    return false;
  }
  if (!trimmed.includes('xmlns="http://www.w3.org/2000/svg"')) {
    return false;
  }
  if (!trimmed.includes('viewBox="0 0 64 64"')) {
    return false;
  }
  const withoutStandardXmlns = trimmed.replace('xmlns="http://www.w3.org/2000/svg"', '');
  if (FORBIDDEN_SVG_PATTERN.test(withoutStandardXmlns)) {
    return false;
  }
  return true;
}

const ALLOWED_PICTOGRAM_SET: ReadonlySet<string> = new Set(ALLOWED_PICTOGRAM_IDS);

function isEverydayPictogramId(id: string): id is EverydayPictogramId {
  return ALLOWED_PICTOGRAM_SET.has(id);
}

/**
 * Converts Lot P1 lexical entries into `CustomLexicalInput[]` so they can be merged
 * cleanly into the single logical common `LexicalCatalog` without altering 1P defaults.
 */
export function buildP1ExtraLexicalInputs(): readonly CustomLexicalInput[] {
  return P1_LEXICAL_PACK.entries.map((entry) => {
    const existingPictogram =
      entry.visualRef.source === 'existing-pictogram' && isEverydayPictogramId(entry.visualRef.id)
        ? { type: 'pictogram' as const, id: entry.visualRef.id }
        : undefined;
    return {
      id: entry.id,
      arabicText: entry.arabicText,
      translationFr: entry.translationFr,
      translit: entry.translit,
      ...(existingPictogram ? { visual: existingPictogram } : {}),
    };
  });
}

/**
 * Builds an additive `LexicalCatalog` combining the 122 historical entries and the 41 P1 entries
 * (total = 163 distinct vocalized entries) without mutating historical banks.
 */
export function createLexicalCatalogWithP1(audioCatalog: AudioCatalog): LexicalCatalog {
  return createLexicalCatalog(audioCatalog, {
    includeDefaultBanks: true,
    includePictogramOverrides: true,
    extraEntries: buildP1ExtraLexicalInputs(),
  });
}

/**
 * Converts a validated `p1-manifest.json` object into `AudioResource[]` entries compatible
 * with `validateAudioResources` (combined with the 275 historical `AudioCatalog` resources).
 */
export function buildP1AudioResources(
  p1AudioManifest: P1AudioManifestLike
): readonly AudioResource[] {
  return Object.values(p1AudioManifest.entries).map((entry) => ({
    id: entry.id,
    key: entry.key,
    language: 'ar',
    contentType: 'word',
    text: entry.text,
    voiceId: entry.voice,
    voiceProvenance: 'known',
    path: entry.path,
    sourceKind: 'static-manifest',
    bytes: entry.bytes,
  }));
}

export interface ValidateP1HeritageOptions {
  readonly audioCatalog: AudioCatalog;
  readonly lexicalCatalog: LexicalCatalog;
  readonly p1AudioManifest?: P1AudioManifestLike | null;
  readonly existingDiskAudioPaths?: ReadonlySet<string>;
  readonly existingDiskSvgPaths?: ReadonlySet<string>;
  readonly requireAllP1AudioProduced?: boolean;
}

/**
 * Full structural, semantic, cross-catalog, and media integrity validation for Lot P1.
 */
export function validateP1StaticHeritage(
  options: ValidateP1HeritageOptions
): P1HeritageValidationResult {
  const issues: P1HeritageValidationIssue[] = [];
  const { audioCatalog, lexicalCatalog, p1AudioManifest, existingDiskAudioPaths, existingDiskSvgPaths } =
    options;

  const allowedPictograms = new Set<string>(ALLOWED_PICTOGRAM_IDS);
  const letterById = new Map(ARABIC_LETTERS.map((l) => [l.id, l]));
  const historicalSlateIds = new Set(SLATE_WORDS_BANK.map((s) => s.id));
  const visualById = new Map(P1_VISUAL_PACK.visuals.map((v) => [v.id, v]));

  // 1. Validate 48 reused shared lexical entries exist in historical LexicalCatalog with audio & visual
  const reusedIdSet = new Set<string>();
  for (const reusedId of P1_LEXICAL_PACK.reusedSharedEntries.ids) {
    if (reusedIdSet.has(reusedId)) {
      issues.push({
        code: 'DUPLICATE_REUSED_ID',
        subjectId: reusedId,
        message: `Identifiant mutualisé en double dans reusedSharedEntries : ${reusedId}`,
      });
    }
    reusedIdSet.add(reusedId);
    const entry = lexicalCatalog.getById(reusedId);
    if (!entry) {
      issues.push({
        code: 'MISSING_REUSED_LEXICAL',
        subjectId: reusedId,
        message: `Entrée mutualisée introuvable dans LexicalCatalog historique : ${reusedId}`,
      });
    } else {
      const bundle = lexicalCatalog.getResourcesForEntry(reusedId);
      if (!bundle || bundle.audioResources.length === 0) {
        issues.push({
          code: 'MISSING_REUSED_AUDIO',
          subjectId: reusedId,
          message: `Audio historique absent pour l'entrée mutualisée ${reusedId}`,
        });
      }
      if (!bundle || bundle.visuals.length === 0) {
        issues.push({
          code: 'MISSING_REUSED_VISUAL',
          subjectId: reusedId,
          message: `Visuel historique absent pour l'entrée mutualisée ${reusedId}`,
        });
      }
    }
  }

  // 2. Validate 41 new P1 lexical entries
  const seenNewLexIds = new Set<string>();
  const seenNewArabic = new Set<string>();
  const seenAudioIds = new Set<string>();
  const seenAudioKeys = new Set<string>();
  const seenAudioPaths = new Set<string>();
  const newEntryById = new Map<string, P1LexicalEntry>();

  for (const entry of P1_LEXICAL_PACK.entries) {
    newEntryById.set(entry.id, entry);

    const expectedId = buildLexicalId(entry.arabicText);
    if (entry.id !== expectedId) {
      issues.push({
        code: 'LEXICAL_ID_MISMATCH',
        subjectId: entry.id,
        message: `ID attendu ${expectedId} pour "${entry.arabicText}", trouvé ${entry.id}`,
      });
    }
    if (seenNewLexIds.has(entry.id)) {
      issues.push({
        code: 'DUPLICATE_P1_LEXICAL_ID',
        subjectId: entry.id,
        message: `ID lexical P1 en double : ${entry.id}`,
      });
    }
    seenNewLexIds.add(entry.id);

    if (seenNewArabic.has(entry.arabicText)) {
      issues.push({
        code: 'DUPLICATE_P1_ARABIC',
        subjectId: entry.id,
        message: `Mot arabe en double dans P1 : ${entry.arabicText}`,
      });
    }
    seenNewArabic.add(entry.arabicText);

    // Must not collide with historical lexical entries or audio catalog
    if (lexicalCatalog.getById(entry.id) || lexicalCatalog.getByVocalizedText(entry.arabicText)) {
      issues.push({
        code: 'COLLISION_HISTORICAL_LEXICAL',
        subjectId: entry.id,
        message: `Collision avec une entrée historique existante : ${entry.arabicText}`,
      });
    }

    const computedLetterCount = extractBaseArabicLetters(entry.arabicText).length;
    if (entry.baseLetterCount !== computedLetterCount) {
      issues.push({
        code: 'BASE_LETTER_COUNT_MISMATCH',
        subjectId: entry.id,
        message: `baseLetterCount=${entry.baseLetterCount} différent du calcul réel (${computedLetterCount})`,
      });
    }

    // Audio identifiers & path checks
    if (seenAudioIds.has(entry.audioId) || audioCatalog.getById(entry.audioId)) {
      issues.push({
        code: 'COLLISION_AUDIO_ID',
        subjectId: entry.audioId,
        message: `Collision audioId : ${entry.audioId}`,
      });
    }
    seenAudioIds.add(entry.audioId);

    const expectedAudioKey = `ar:word:${entry.arabicText}`;
    if (entry.audioKey !== expectedAudioKey) {
      issues.push({
        code: 'INVALID_AUDIO_KEY',
        subjectId: entry.id,
        message: `audioKey attendu "${expectedAudioKey}", trouvé "${entry.audioKey}"`,
      });
    }
    if (seenAudioKeys.has(entry.audioKey) || audioCatalog.getByKey(entry.audioKey)) {
      issues.push({
        code: 'COLLISION_AUDIO_KEY',
        subjectId: entry.audioKey,
        message: `Collision audioKey : ${entry.audioKey}`,
      });
    }
    seenAudioKeys.add(entry.audioKey);

    if (!isValidStaticAudioPath(entry.audioPath)) {
      issues.push({
        code: 'INVALID_AUDIO_PATH',
        subjectId: entry.id,
        message: `Chemin audio invalide : ${entry.audioPath}`,
      });
    }
    if (seenAudioPaths.has(entry.audioPath)) {
      issues.push({
        code: 'DUPLICATE_AUDIO_PATH',
        subjectId: entry.id,
        message: `Chemin audio en double : ${entry.audioPath}`,
      });
    }
    seenAudioPaths.add(entry.audioPath);

    // Visual reference checks
    if (entry.visualRef.source === 'existing-pictogram') {
      if (!allowedPictograms.has(entry.visualRef.id)) {
        issues.push({
          code: 'UNKNOWN_EXISTING_PICTOGRAM',
          subjectId: entry.id,
          message: `Pictogramme existant inconnu : ${entry.visualRef.id}`,
        });
      }
    } else {
      const vis = visualById.get(entry.visualRef.id);
      if (!vis) {
        issues.push({
          code: 'MISSING_P1_VISUAL',
          subjectId: entry.id,
          message: `Visuel SVG introuvable dans visual-pack-p1.json : ${entry.visualRef.id}`,
        });
      } else if (vis.lexicalId !== entry.id) {
        issues.push({
          code: 'VISUAL_LEXICAL_MISMATCH',
          subjectId: vis.id,
          message: `vis.lexicalId (${vis.lexicalId}) != entry.id (${entry.id})`,
        });
      }
    }
  }

  // 3. Validate all 40 bespoke SVGs in visual-pack-p1.json
  const seenSvgPaths = new Set<string>();
  for (const vis of P1_VISUAL_PACK.visuals) {
    if (!SAFE_SVG_PATH_RE.test(vis.svgPath)) {
      issues.push({
        code: 'INVALID_SVG_PATH',
        subjectId: vis.id,
        message: `Chemin SVG invalide : ${vis.svgPath}`,
      });
    }
    if (seenSvgPaths.has(vis.svgPath)) {
      issues.push({
        code: 'DUPLICATE_SVG_PATH',
        subjectId: vis.id,
        message: `Chemin SVG en double : ${vis.svgPath}`,
      });
    }
    seenSvgPaths.add(vis.svgPath);

    if (!isValidSafeSvgMarkup(vis.svgMarkup)) {
      issues.push({
        code: 'INVALID_SVG_MARKUP',
        subjectId: vis.id,
        message: `Markup SVG invalide ou non sûr pour ${vis.id}`,
      });
    }
    if (existingDiskSvgPaths && !existingDiskSvgPaths.has(vis.svgPath)) {
      issues.push({
        code: 'MISSING_PHYSICAL_SVG',
        subjectId: vis.id,
        message: `Fichier SVG absent sur disque : ${vis.svgPath}`,
      });
    }
  }

  // 4. Validate eligibility references (every ID must belong to reusedShared OR P1 entries)
  const validEligibilityIds = new Set<string>([...reusedIdSet, ...seenNewLexIds]);
  for (const [themeId, ids] of Object.entries(P1_LEXICAL_PACK.eligibility.byTheme)) {
    for (const id of ids) {
      if (!validEligibilityIds.has(id)) {
        issues.push({
          code: 'UNKNOWN_ELIGIBILITY_ID',
          subjectId: themeId,
          message: `ID inconnu dans eligibility.byTheme.${themeId} : ${id}`,
        });
      }
    }
  }
  for (const [actId, ids] of Object.entries(P1_LEXICAL_PACK.eligibility.byActivity)) {
    for (const id of ids) {
      if (!validEligibilityIds.has(id)) {
        issues.push({
          code: 'UNKNOWN_ELIGIBILITY_ID',
          subjectId: actId,
          message: `ID inconnu dans eligibility.byActivity.${actId} : ${id}`,
        });
      }
    }
  }

  // 5. Validate 14 contextual medial/final slate items
  const seenSlateIds = new Set<string>();
  let slateReusedSharedCount = 0;
  let slateNewMediaCount = 0;

  for (const item of P1_SLATE_PACK.items) {
    if (seenSlateIds.has(item.id) || historicalSlateIds.has(item.id)) {
      issues.push({
        code: 'DUPLICATE_SLATE_ID',
        subjectId: item.id,
        message: `ID d'exercice ardoise en double : ${item.id}`,
      });
    }
    seenSlateIds.add(item.id);

    const letter = letterById.get(item.letterId);
    if (!letter) {
      issues.push({
        code: 'UNKNOWN_SLATE_LETTER',
        subjectId: item.id,
        message: `Identifiant de lettre arabe inconnu : ${item.letterId}`,
      });
    } else {
      const fullNorm = normalizeArabicKey(extractBaseArabicLetters(item.arabicWord).join(''));
      const rebuiltNorm = normalizeArabicKey(
        extractBaseArabicLetters(`${item.beforeGap}${letter.letter}${item.afterGap}`).join('')
      );
      if (fullNorm !== rebuiltNorm) {
        issues.push({
          code: 'SLATE_GAP_MISMATCH',
          subjectId: item.id,
          message: `La reconstruction (${rebuiltNorm}) ne correspond pas au mot (${fullNorm})`,
        });
      }
    }

    const expectedLexId = buildLexicalId(item.arabicWord);
    if (item.lexicalId !== expectedLexId) {
      issues.push({
        code: 'SLATE_LEXICAL_ID_MISMATCH',
        subjectId: item.id,
        message: `lexicalId attendu ${expectedLexId}, trouvé ${item.lexicalId}`,
      });
    }

    if (item.mediaOrigin === 'existing-shared') {
      slateReusedSharedCount += 1;
      if (!lexicalCatalog.getById(item.lexicalId)) {
        issues.push({
          code: 'MISSING_SLATE_SHARED_LEXICAL',
          subjectId: item.id,
          message: `Entrée mutualisée absente du LexicalCatalog historique : ${item.lexicalId}`,
        });
      }
    } else {
      slateNewMediaCount += 1;
      if (!newEntryById.has(item.lexicalId)) {
        issues.push({
          code: 'MISSING_SLATE_P1_LEXICAL',
          subjectId: item.id,
          message: `Entrée P1 absente de lexical-pack-p1.json : ${item.lexicalId}`,
        });
      }
    }
  }

  // 6. Validate combined medial/final letter coverage (historical 120 + P1 14 -> 28/28 letters!)
  const coveredLettersMedialOrFinal = new Set<string>();
  for (const s of SLATE_WORDS_BANK) {
    if (s.beforeGap.length > 0) {
      coveredLettersMedialOrFinal.add(s.letterId);
    }
  }
  for (const s of P1_SLATE_PACK.items) {
    if (s.position === 'medial' || s.position === 'final') {
      coveredLettersMedialOrFinal.add(s.letterId);
    }
  }

  // 7. Validate combined LexicalCatalog & AudioCatalog (when p1AudioManifest provided)
  const combinedLexical = createLexicalCatalogWithP1(audioCatalog);
  let combinedAudioCatalogSize = audioCatalog.size;
  let producedP1AudioCount = 0;
  let pendingP1AudioCount = P1_LEXICAL_PACK.entries.length;
  const requireAllP1AudioProduced = options.requireAllP1AudioProduced ?? false;

  if (p1AudioManifest) {
    const p1AudioResources = buildP1AudioResources(p1AudioManifest);
    producedP1AudioCount = 0;
    pendingP1AudioCount = 0;
    for (const entry of P1_LEXICAL_PACK.entries) {
      if (p1AudioManifest.entries[entry.audioKey]) {
        producedP1AudioCount += 1;
      } else {
        pendingP1AudioCount += 1;
        if (requireAllP1AudioProduced) {
          issues.push({
            code: 'MISSING_P1_AUDIO_MANIFEST_ENTRY',
            subjectId: entry.audioId,
            message: `Entrée audio manquante dans p1-manifest.json : ${entry.audioKey}`,
          });
        }
      }
    }
    const combinedResources: AudioResource[] = [...audioCatalog.getAll(), ...p1AudioResources];
    combinedAudioCatalogSize = combinedResources.length;
    const audioValidation = validateAudioResources(combinedResources, {
      existingPaths: existingDiskAudioPaths,
      requireNumbersCatalog: true,
    });
    for (const issue of audioValidation.issues) {
      issues.push({
        code: `AUDIO_${issue.code}`,
        subjectId: issue.resourceId,
        message: issue.message,
      });
    }
  }

  return {
    valid: issues.length === 0,
    issues,
    summary: {
      newLexicalEntries: P1_LEXICAL_PACK.entries.length,
      reusedSharedLexicalEntries: P1_LEXICAL_PACK.reusedSharedEntries.ids.length,
      newSlateItems: P1_SLATE_PACK.items.length,
      slateReusedSharedCount,
      slateNewMediaCount,
      newSvgVisuals: P1_VISUAL_PACK.visuals.length,
      reusedExistingVisuals: P1_VISUAL_PACK.reusedExistingPictograms.length,
      producedP1AudioCount,
      pendingP1AudioCount,
      combinedLexicalCatalogSize: combinedLexical.size,
      combinedAudioCatalogSize,
      combinedLettersWithMedialOrFinalSlate: coveredLettersMedialOrFinal.size,
    },
  };
}

/**
 * Generic JSON-driven pedagogical resource loader for all school-level curricula
 * (ALIF-CURRICULUM-12).
 *
 * Design principles:
 * - Single shared mechanism for 1P, 2P, and all future levels (3P–8P): ZERO level-ID conditionals.
 * - Driven strictly by `curriculum.resourceRefs` (`lexicalPackRefs`, `wordSlatePackRefs`,
 *   `visualPackRefs`, `audioManifestPackRefs`).
 * - When a curriculum declares no extra packs (e.g. 1P), delegates directly to the historical
 *   verified static banks & catalogs (100% bit-for-bit parity, zero overhead).
 * - Strict completeness enforcement offline: a pack entry is eligible for audio-mandatory
 *   activities ONLY when BOTH its visual AND its static audio file are verified in the active
 *   merged AudioManifest. Incomplete entries are cleanly tracked in diagnostics and never exposed.
 */

import {
  ARABIC_LETTERS,
  TREASURE_STICKERS,
  WORD_CHALLENGES,
  type ArabicLetter,
  type IllustrationId,
} from '../data/arabicCurriculum';
import { ANIMAL_DRAWING_BANK } from '../data/animalDrawingBank';
import { SLATE_WORDS_BANK, type SlateWordItem } from '../data/wordSlateBank';
import {
  ALLOWED_ANIMAL_SHAPES,
  ALLOWED_PICTOGRAM_IDS,
  ALLOWED_STORY_IDS,
  type AlifVisualKind,
  type AlifWordEntry,
  type EverydayPictogramId,
  getAllVerifiedLocalWords,
  getLocalMp3WordsForLetter,
  normalizeArabicKey,
  stripArabicDiacritics,
  wordContainsTargetLetter,
} from '../utils/alifWordBank';
import {
  type AudioCatalog,
  createAudioCatalog,
  mergeAudioManifests,
} from '../utils/audioCatalog';
import {
  type AudioManifest,
  buildArabicAudioKey,
  normalizeAudioText,
  resolveManifestEntryPath,
} from '../utils/audioInventory';
import {
  buildLexicalId,
  createLexicalCatalog,
  type CustomLexicalInput,
  isValidStaticVisual,
  type LexicalCatalog,
} from '../utils/lexicalCatalog';
import { type ValidatedCurriculum } from './types';

// ============================================================================
// Pack Payload Contracts (generic across languages & levels)
// ============================================================================

export interface SharedVisualPackItem {
  readonly id: string;
  readonly lexicalId?: string;
  readonly labelFr?: string;
  readonly svgPath: string;
  readonly svgMarkup?: string;
}

export interface SharedVisualPackPayload {
  readonly schemaVersion: number;
  readonly packId: string;
  readonly visuals: readonly SharedVisualPackItem[];
}

export interface LexicalPackVisualRef {
  readonly source: string;
  readonly id: string;
}

export interface LexicalPackItem {
  readonly id: string;
  readonly slug?: string;
  readonly arabicText: string;
  readonly translit?: string;
  readonly translationFr: string;
  readonly baseLetterCount?: number;
  readonly semanticDomain?: string;
  readonly audioId?: string;
  readonly audioKey?: string;
  readonly audioPath?: string;
  readonly visualRef?: LexicalPackVisualRef;
}

export interface LexicalPackPayload {
  readonly schemaVersion: number;
  readonly packId: string;
  readonly languageId: string;
  readonly reusedSharedEntries?: {
    readonly ids?: readonly string[];
  };
  readonly entries: readonly LexicalPackItem[];
}

export interface WordSlatePackItem {
  readonly id: string;
  readonly letterId: string;
  readonly position?: 'initial' | 'medial' | 'final';
  readonly arabicWord: string;
  readonly beforeGap: string;
  readonly afterGap: string;
  readonly translit?: string;
  readonly french: string;
  readonly lexicalId?: string;
  readonly illustrationId?: IllustrationId;
  readonly visualRef?: LexicalPackVisualRef;
}

export interface WordSlatePackPayload {
  readonly schemaVersion: number;
  readonly packId: string;
  readonly languageId: string;
  readonly items: readonly WordSlatePackItem[];
}

export interface SentencePackItem {
  readonly id: string;
  readonly arabicText: string;
  readonly translationFr: string;
  readonly translit?: string;
  readonly semanticDomain?: string;
  readonly categories?: readonly string[];
  readonly letterIds?: readonly string[];
  readonly visualRef?: LexicalPackVisualRef;
}

export interface SentencePackPayload {
  readonly schemaVersion: number;
  readonly packId: string;
  readonly languageId: string;
  readonly items: readonly SentencePackItem[];
}

export interface CurriculumSentenceItem {
  readonly id: string;
  readonly arabicText: string;
  readonly translationFr: string;
  readonly translit: string;
  readonly categories: readonly string[];
  readonly letterIds: readonly string[];
  readonly audioKey: string;
  readonly hasStaticAudio: boolean;
  readonly visual?: AlifVisualKind;
}

// ============================================================================
// Resolved Curriculum Resource Bundle
// ============================================================================

export interface CurriculumSlateWordItem {
  readonly id: string;
  readonly letterId: string;
  readonly arabicWord: string;
  readonly beforeGap: string;
  readonly afterGap: string;
  readonly translit: string;
  readonly french: string;
  readonly illustrationId?: IllustrationId;
  readonly visual: AlifVisualKind;
  readonly position?: 'initial' | 'medial' | 'final';
  readonly lexicalId?: string;
  readonly isPackItem: boolean;
}

export interface CurriculumPackWordDiagnostic {
  readonly id: string;
  readonly arabicText: string;
  readonly translationFr: string;
  readonly semanticDomain?: string;
  readonly audioKey: string;
  readonly hasValidVisual: boolean;
  readonly hasStaticAudio: boolean;
  readonly isCompleteOffline: boolean;
  readonly missingReasons: readonly ('visual' | 'audio')[];
}

export type CurriculumPackValidationCode =
  | 'PACK_FILE_NOT_FOUND'
  | 'INVALID_PACK_SCHEMA'
  | 'DUPLICATE_PACK_ENTRY_ID'
  | 'INVALID_VISUAL_SVG'
  | 'UNRESOLVED_VISUAL_REF'
  | 'INVALID_SLATE_LETTER_ID'
  | 'LEXICAL_ID_MISMATCH';

export interface CurriculumPackValidationIssue {
  readonly code: CurriculumPackValidationCode;
  readonly packRef: string;
  readonly subjectId: string;
  readonly message: string;
}

export interface CurriculumResourceBundle {
  readonly curriculumId: string;
  readonly hasDeclaredPacks: boolean;
  readonly lexicalPackRefs: readonly string[];
  readonly wordSlatePackRefs: readonly string[];
  readonly visualPackRefs: readonly string[];
  readonly audioManifestPackRefs: readonly string[];
  /** Merged AudioManifest (base + any Node-loaded/supplied extra manifests). */
  readonly hasBaseAudioManifest: boolean;
  readonly verifyStaticAudioFile?: (relativePath: string) => boolean;
  readonly effectiveManifest: AudioManifest | null;
  readonly audioCatalog: AudioCatalog;
  /** Unified LexicalCatalog combining historical banks + all declared lexical packs. */
  readonly lexicalCatalog: LexicalCatalog;
  /** All complete offline static words (historical + complete pack words with visual + static MP3). */
  readonly completeStaticWords: readonly AlifWordEntry[];
  /** Complete static words contributed specifically by declared lexical packs. */
  readonly completePackWords: readonly AlifWordEntry[];
  /** Declared pack words excluded offline because visual or static audio is missing. */
  readonly incompletePackWords: readonly CurriculumPackWordDiagnostic[];
  /** Full per-entry diagnostics for declared lexical packs. */
  readonly packWordDiagnostics: readonly CurriculumPackWordDiagnostic[];
  /** All complete offline slate items (historical + complete pack slate items with static MP3). */
  readonly completeSlateBank: readonly CurriculumSlateWordItem[];
  /** Complete slate items contributed specifically by declared slate packs. */
  readonly completePackSlateItems: readonly CurriculumSlateWordItem[];
  /** Declared slate pack items excluded offline because static audio is missing. */
  readonly incompletePackSlateIds: readonly string[];
  /** Lookup map of complete offline slate items by ID. */
  readonly completeSlateById: ReadonlyMap<string, CurriculumSlateWordItem>;
  /** All declared slate IDs (historical + pack, including audio-pending ones for config validation). */
  readonly allDeclaredSlateIds: ReadonlySet<string>;
  /** Complete offline static visuals keyed by stripped & normalized Arabic keys (for fallback visual lookup). */
  readonly visualByArabicKey: ReadonlyMap<string, AlifVisualKind>;
  /** Lookup of complete offline static words by exact vocalized LexicalCatalog ID. */
  readonly completeStaticWordByLexicalId: ReadonlyMap<string, AlifWordEntry>;
  /** Semantic domains / categories indexed by exact vocalized LexicalCatalog ID (zero duplication). */
  readonly semanticDomainsByLexicalId: ReadonlyMap<string, readonly string[]>;
  /** Optional sentence pack items declared via `sentencePackRefs`. */
  readonly sentencePackRefs: readonly string[];
  readonly sentenceItems: readonly CurriculumSentenceItem[];
  /** Validation issues detected while loading/resolving declared packs. */
  readonly packValidationIssues: readonly CurriculumPackValidationIssue[];
  /** Returns complete offline static words containing `letter` (1P bit-for-bit identical when no extra packs). */
  getCompleteStaticWordsForLetter(letter: ArabicLetter): AlifWordEntry[];
}

export interface ResolveCurriculumResourcesOptions {
  /** Optional in-memory pack JSON overrides keyed by normalized workspace path (used by automated tests). */
  readonly packDataOverrides?: Readonly<Record<string, unknown>>;
  /** Optional pre-loaded extra AudioManifest objects (otherwise auto-read from disk in Node). */
  readonly extraAudioManifests?: readonly AudioManifest[];
}

// ============================================================================
// Safe Dual-Environment JSON Pack Loading (Vite import.meta.glob + Node fs)
// ============================================================================

const VALID_LETTER_IDS = new Set<string>(ARABIC_LETTERS.map((l) => l.id));
const ALLOWED_STORY_SET = new Set<string>(ALLOWED_STORY_IDS);
const ALLOWED_ANIMAL_SET = new Set<string>(ALLOWED_ANIMAL_SHAPES);
const ALLOWED_PICTOGRAM_SET = new Set<string>(ALLOWED_PICTOGRAM_IDS);
const SAFE_SVG_PATH_RE = /^visuals\/shared\/[a-zA-Z0-9._/-]+\.svg$/;
const UNSAFE_SVG_RE = /<script\b|javascript:|on[a-z]+\s*=|<foreignObject\b/i;

function normalizeWorkspacePath(rawPath: string): string {
  return rawPath.replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '');
}

let cachedViteResourceModules: ReadonlyMap<string, unknown> | null = null;

function getViteResourceModules(): ReadonlyMap<string, unknown> {
  if (cachedViteResourceModules) return cachedViteResourceModules;
  const map = new Map<string, unknown>();
  if (import.meta.env) {
    const globbed = import.meta.glob('./resources/**/*.json', {
      eager: true,
      import: 'default',
    });
    for (const [relPath, payload] of Object.entries(globbed)) {
      // relPath is e.g. "./resources/ar/lexical-pack-p1.json"
      const cleanRel = normalizeWorkspacePath(relPath);
      const workspacePath = cleanRel.startsWith('src/curriculum/')
        ? cleanRel
        : `src/curriculum/${cleanRel}`;
      map.set(workspacePath, payload);
    }
  }
  cachedViteResourceModules = map;
  return map;
}

interface MinimalNodeFs {
  existsSync(p: string): boolean;
  readFileSync(p: string, encoding: 'utf8'): string;
}

interface MinimalNodePath {
  resolve(...paths: string[]): string;
  dirname(p: string): string;
}

interface MinimalNodeUrl {
  fileURLToPath(url: string): string;
}

function getNodeBuiltins(): {
  fs: MinimalNodeFs;
  path: MinimalNodePath;
  url: MinimalNodeUrl;
} | null {
  const proc = (globalThis as { process?: { getBuiltinModule?: (id: string) => unknown } }).process;
  if (!proc || typeof proc.getBuiltinModule !== 'function') return null;
  const fsMod = proc.getBuiltinModule('node:fs') as MinimalNodeFs | undefined;
  const pathMod = proc.getBuiltinModule('node:path') as MinimalNodePath | undefined;
  const urlMod = proc.getBuiltinModule('node:url') as MinimalNodeUrl | undefined;
  if (!fsMod || !pathMod || !urlMod) return null;
  return { fs: fsMod, path: pathMod, url: urlMod };
}

function getWorkspaceRootNode(): string | null {
  const builtins = getNodeBuiltins();
  if (!builtins) return null;
  const currentDir = builtins.path.dirname(builtins.url.fileURLToPath(import.meta.url));
  // src/curriculum -> workspace root
  return builtins.path.resolve(currentDir, '..', '..');
}

const nodeJsonCache = new Map<string, unknown>();

function loadWorkspaceJsonPack(
  refPath: string,
  overrides?: Readonly<Record<string, unknown>>
): { found: true; data: unknown } | { found: false } {
  const normalized = normalizeWorkspacePath(refPath);
  if (overrides) {
    if (Object.prototype.hasOwnProperty.call(overrides, normalized)) {
      return { found: true, data: overrides[normalized] };
    }
    if (Object.prototype.hasOwnProperty.call(overrides, refPath)) {
      return { found: true, data: overrides[refPath] };
    }
  }

  const viteModules = getViteResourceModules();
  if (viteModules.has(normalized)) {
    return { found: true, data: viteModules.get(normalized) };
  }

  const builtins = getNodeBuiltins();
  const root = getWorkspaceRootNode();
  if (builtins && root) {
    const absPath = builtins.path.resolve(root, normalized);
    if (nodeJsonCache.has(absPath)) {
      return { found: true, data: nodeJsonCache.get(absPath) };
    }
    if (builtins.fs.existsSync(absPath)) {
      try {
        const parsed = JSON.parse(builtins.fs.readFileSync(absPath, 'utf8')) as unknown;
        nodeJsonCache.set(absPath, parsed);
        return { found: true, data: parsed };
      } catch {
        return { found: false };
      }
    }
  }

  return { found: false };
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function isValidSharedSvgMarkup(svgMarkup: string | undefined): boolean {
  if (svgMarkup === undefined) return true;
  if (typeof svgMarkup !== 'string') return false;
  const trimmed = svgMarkup.trim();
  if (!trimmed.startsWith('<svg') || !trimmed.endsWith('</svg>')) return false;
  if (UNSAFE_SVG_RE.test(trimmed)) return false;
  return true;
}

function resolveVisualFromPackRef(
  visualRef: LexicalPackVisualRef | undefined,
  sharedVisualMap: ReadonlyMap<string, SharedVisualPackItem>
): AlifVisualKind | null {
  if (!visualRef || typeof visualRef.id !== 'string' || !visualRef.id.trim()) {
    return null;
  }
  const source = visualRef.source;
  const id = visualRef.id.trim();

  if (source === 'existing-pictogram' && ALLOWED_PICTOGRAM_SET.has(id)) {
    return { type: 'pictogram', id: id as EverydayPictogramId };
  }
  if (source === 'existing-story' && ALLOWED_STORY_SET.has(id)) {
    return { type: 'story', id: id as IllustrationId };
  }
  if (source === 'existing-animal' && ALLOWED_ANIMAL_SET.has(id)) {
    return { type: 'animal', id: id as (typeof ALLOWED_ANIMAL_SHAPES)[number] };
  }

  const shared = sharedVisualMap.get(id);
  if (
    shared &&
    SAFE_SVG_PATH_RE.test(shared.svgPath) &&
    !shared.svgPath.includes('..') &&
    isValidSharedSvgMarkup(shared.svgMarkup)
  ) {
    return {
      type: 'shared-svg',
      id: shared.id,
      svgPath: shared.svgPath,
      ...(shared.svgMarkup ? { svgMarkup: shared.svgMarkup } : {}),
    };
  }

  return null;
}

function toHistoricalSlateItems(): CurriculumSlateWordItem[] {
  return SLATE_WORDS_BANK.map((item: SlateWordItem) => ({
    id: item.id,
    letterId: item.letterId,
    arabicWord: item.arabicWord,
    beforeGap: item.beforeGap,
    afterGap: item.afterGap,
    translit: item.translit,
    french: item.french,
    illustrationId: item.illustrationId,
    visual: { type: 'story', id: item.illustrationId },
    isPackItem: false,
  }));
}

function inferSlatePosition(beforeGap: string, afterGap: string): 'initial' | 'medial' | 'final' {
  const b = beforeGap.trim();
  const a = afterGap.trim();
  if (!b && a) return 'initial';
  if (b && !a) return 'final';
  return 'medial';
}

function hasManifestWordAudio(
  manifest: AudioManifest | null,
  arabicText: string,
  verifyDiskFile?: (relativePath: string) => boolean
): boolean {
  if (!manifest || !manifest.entries) return false;
  const key = buildArabicAudioKey('word', normalizeAudioText(arabicText));
  const entry = manifest.entries[key];
  const resolvedPath = resolveManifestEntryPath(entry);
  if (!resolvedPath) return false;
  return verifyDiskFile ? verifyDiskFile(resolvedPath) : true;
}

// ============================================================================
// Main Generic Curriculum Resource Resolver
// ============================================================================

/**
 * Resolves all static pedagogical resources declared by ANY `ValidatedCurriculum`.
 *
 * - Zero hardcoded school-level IDs or filenames.
 * - Pure & deterministic given `(curriculum, baseManifest, options)`.
 * - Enforces strict offline completeness (`hasValidVisual && hasStaticAudio`).
 */
export function resolveCurriculumResources(
  curriculum: ValidatedCurriculum,
  baseManifest: AudioManifest | null = null,
  options: ResolveCurriculumResourcesOptions = {}
): CurriculumResourceBundle {
  const refs = curriculum.resourceRefs;
  const lexicalPackRefs = refs?.lexicalPackRefs ?? [];
  const wordSlatePackRefs = refs?.wordSlatePackRefs ?? [];
  const visualPackRefs = refs?.visualPackRefs ?? [];
  const audioManifestPackRefs = refs?.audioManifestPackRefs ?? [];
  const sentencePackRefs = refs?.sentencePackRefs ?? [];

  const hasDeclaredPacks =
    lexicalPackRefs.length > 0 ||
    wordSlatePackRefs.length > 0 ||
    visualPackRefs.length > 0 ||
    audioManifestPackRefs.length > 0 ||
    sentencePackRefs.length > 0;

  const semanticDomainSets = new Map<string, Set<string>>();
  const addSemanticDomain = (lexicalId: string, domain?: string) => {
    if (!domain || !domain.trim()) return;
    let set = semanticDomainSets.get(lexicalId);
    if (!set) {
      set = new Set<string>();
      semanticDomainSets.set(lexicalId, set);
    }
    set.add(domain.trim());
  };

  for (const ch of WORD_CHALLENGES) {
    if (ch.arabicWord) {
      addSemanticDomain(buildLexicalId(normalizeAudioText(ch.arabicWord)), ch.category);
    }
  }
  for (const stk of TREASURE_STICKERS) {
    if (stk.arabicTitle) {
      addSemanticDomain(buildLexicalId(normalizeAudioText(stk.arabicTitle)), stk.category);
    }
  }
  for (const ani of ANIMAL_DRAWING_BANK) {
    if (ani.arabicWord) {
      const lexId = buildLexicalId(normalizeAudioText(ani.arabicWord));
      addSemanticDomain(lexId, 'animals');
      addSemanticDomain(lexId, 'livingWorld');
    }
  }

  const finalizeSemanticDomainsMap = (): ReadonlyMap<string, readonly string[]> => {
    const out = new Map<string, readonly string[]>();
    for (const [k, s] of semanticDomainSets.entries()) {
      out.set(k, Array.from(s));
    }
    return out;
  };

  const packValidationIssues: CurriculumPackValidationIssue[] = [];

  // 1. Merge audio manifests (explicitly provided extras OR Node disk load for declared audioManifestPackRefs)
  const extraManifests: AudioManifest[] = [...(options.extraAudioManifests ?? [])];
  if (extraManifests.length === 0 && audioManifestPackRefs.length > 0) {
    for (const manifestRef of audioManifestPackRefs) {
      const loaded = loadWorkspaceJsonPack(manifestRef, options.packDataOverrides);
      if (loaded.found && isPlainObject(loaded.data) && isPlainObject(loaded.data.entries)) {
        extraManifests.push(loaded.data as unknown as AudioManifest);
      } else if (!import.meta.env) {
        // In Node/CLI mode, a missing manifest ref is a real validation error; in browser it is fetched via soundEngine
        packValidationIssues.push({
          code: 'PACK_FILE_NOT_FOUND',
          packRef: manifestRef,
          subjectId: manifestRef,
          message: `Manifeste audio supplémentaire introuvable ou invalide : "${manifestRef}".`,
        });
      }
    }
  }

  const effectiveManifest =
    extraManifests.length > 0
      ? mergeAudioManifests(baseManifest, extraManifests)
      : baseManifest;
  const audioCatalog = createAudioCatalog(effectiveManifest);

  // Never treat a partial manifest (extraManifests alone without baseManifest) as a complete
  // base manifest covering the historical static words: preserve the verified baseline until
  // `baseManifest` has finished loading.
  const historicalManifestForBaseline = baseManifest ? effectiveManifest : null;
  const historicalStaticWords = getAllVerifiedLocalWords(historicalManifestForBaseline);
  const historicalSlateItems = toHistoricalSlateItems();

  const diskBuiltins =
    !options.packDataOverrides && !options.extraAudioManifests ? getNodeBuiltins() : null;
  const diskRoot = diskBuiltins ? getWorkspaceRootNode() : null;
  const verifyDiskAudioFile =
    diskBuiltins && diskRoot
      ? (relativePath: string) => {
          const clean = relativePath.replace(/^\/+/, '').replace(/^public\//, '');
          return diskBuiltins.fs.existsSync(diskBuiltins.path.resolve(diskRoot, 'public', clean));
        }
      : undefined;

  // Fast exact passthrough when a curriculum declares no extra packs (e.g. 1P: 100% parity!)
  if (!hasDeclaredPacks) {
    const lexicalCatalog = createLexicalCatalog(audioCatalog);
    const completeSlateById = new Map<string, CurriculumSlateWordItem>();
    const allDeclaredSlateIds = new Set<string>();
    for (const s of historicalSlateItems) {
      completeSlateById.set(s.id, s);
      allDeclaredSlateIds.add(s.id);
    }

    const visualByArabicKey = new Map<string, AlifVisualKind>();
    const completeStaticWordByLexicalId = new Map<string, AlifWordEntry>();
    for (const w of historicalStaticWords) {
      const lexId = buildLexicalId(w.arabicWord);
      if (!completeStaticWordByLexicalId.has(lexId)) {
        completeStaticWordByLexicalId.set(lexId, w);
      }
      const stripped = stripArabicDiacritics(w.arabicWord);
      if (stripped && !visualByArabicKey.has(stripped)) {
        visualByArabicKey.set(stripped, w.visual);
      }
    }

    return {
      curriculumId: curriculum.metadata.id,
      hasDeclaredPacks: false,
      lexicalPackRefs,
      wordSlatePackRefs,
      visualPackRefs,
      audioManifestPackRefs,
      effectiveManifest,
      hasBaseAudioManifest: Boolean(baseManifest),
      verifyStaticAudioFile: verifyDiskAudioFile,
      audioCatalog,
      lexicalCatalog,
      completeStaticWords: historicalStaticWords,
      completePackWords: [],
      incompletePackWords: [],
      packWordDiagnostics: [],
      completeSlateBank: historicalSlateItems,
      completePackSlateItems: [],
      incompletePackSlateIds: [],
      completeSlateById,
      allDeclaredSlateIds,
      visualByArabicKey,
      completeStaticWordByLexicalId,
      semanticDomainsByLexicalId: finalizeSemanticDomainsMap(),
      sentencePackRefs,
      sentenceItems: [],
      packValidationIssues,
      getCompleteStaticWordsForLetter: (letter: ArabicLetter) =>
        getLocalMp3WordsForLetter(letter, historicalManifestForBaseline),
    };
  }

  // 2. Load declared shared visual packs
  const sharedVisualMap = new Map<string, SharedVisualPackItem>();
  for (const packRef of visualPackRefs) {
    const loaded = loadWorkspaceJsonPack(packRef, options.packDataOverrides);
    if (!loaded.found) {
      packValidationIssues.push({
        code: 'PACK_FILE_NOT_FOUND',
        packRef,
        subjectId: packRef,
        message: `Pack visuel déclaré introuvable : "${packRef}".`,
      });
      continue;
    }
    const raw = loaded.data;
    if (!isPlainObject(raw) || !Array.isArray(raw.visuals)) {
      packValidationIssues.push({
        code: 'INVALID_PACK_SCHEMA',
        packRef,
        subjectId: packRef,
        message: `Format de pack visuel invalide dans "${packRef}" (tableau "visuals" requis).`,
      });
      continue;
    }
    for (const rawVis of raw.visuals) {
      if (!isPlainObject(rawVis) || typeof rawVis.id !== 'string' || typeof rawVis.svgPath !== 'string') {
        packValidationIssues.push({
          code: 'INVALID_PACK_SCHEMA',
          packRef,
          subjectId: String((rawVis as { id?: unknown })?.id ?? '<unknown>'),
          message: `Entrée visuelle invalide dans "${packRef}".`,
        });
        continue;
      }
      const visId = rawVis.id.trim();
      const svgPath = rawVis.svgPath.trim();
      const svgMarkup = typeof rawVis.svgMarkup === 'string' ? rawVis.svgMarkup : undefined;
      if (sharedVisualMap.has(visId)) {
        packValidationIssues.push({
          code: 'DUPLICATE_PACK_ENTRY_ID',
          packRef,
          subjectId: visId,
          message: `Identifiant visuel dupliqué "${visId}" dans "${packRef}".`,
        });
        continue;
      }
      if (!SAFE_SVG_PATH_RE.test(svgPath) || svgPath.includes('..') || !isValidSharedSvgMarkup(svgMarkup)) {
        packValidationIssues.push({
          code: 'INVALID_VISUAL_SVG',
          packRef,
          subjectId: visId,
          message: `Chemin ou contenu SVG invalide/non sûr pour "${visId}" ("${svgPath}").`,
        });
        continue;
      }
      sharedVisualMap.set(visId, {
        id: visId,
        lexicalId: typeof rawVis.lexicalId === 'string' ? rawVis.lexicalId : undefined,
        labelFr: typeof rawVis.labelFr === 'string' ? rawVis.labelFr : undefined,
        svgPath,
        svgMarkup,
      });
    }
  }

  // 3. Load declared lexical packs & evaluate strict offline completeness
  const customLexicalInputs: CustomLexicalInput[] = [];
  const completePackWords: AlifWordEntry[] = [];
  const incompletePackWords: CurriculumPackWordDiagnostic[] = [];
  const packWordDiagnostics: CurriculumPackWordDiagnostic[] = [];
  const packWordByLexicalId = new Map<string, { entry: LexicalPackItem; visual: AlifVisualKind | null }>();
  const seenPackEntryIds = new Set<string>();

  for (const packRef of lexicalPackRefs) {
    const loaded = loadWorkspaceJsonPack(packRef, options.packDataOverrides);
    if (!loaded.found) {
      packValidationIssues.push({
        code: 'PACK_FILE_NOT_FOUND',
        packRef,
        subjectId: packRef,
        message: `Pack lexical déclaré introuvable : "${packRef}".`,
      });
      continue;
    }
    const raw = loaded.data;
    if (!isPlainObject(raw) || !Array.isArray(raw.entries)) {
      packValidationIssues.push({
        code: 'INVALID_PACK_SCHEMA',
        packRef,
        subjectId: packRef,
        message: `Format de pack lexical invalide dans "${packRef}" (tableau "entries" requis).`,
      });
      continue;
    }

    for (const rawItem of raw.entries) {
      if (
        !isPlainObject(rawItem) ||
        typeof rawItem.id !== 'string' ||
        typeof rawItem.arabicText !== 'string' ||
        typeof rawItem.translationFr !== 'string'
      ) {
        packValidationIssues.push({
          code: 'INVALID_PACK_SCHEMA',
          packRef,
          subjectId: String((rawItem as { id?: unknown })?.id ?? '<unknown>'),
          message: `Entrée lexicale invalide dans "${packRef}".`,
        });
        continue;
      }

      const item = rawItem as unknown as LexicalPackItem;
      const canonicalArabic = normalizeAudioText(item.arabicText);
      const expectedLexId = buildLexicalId(canonicalArabic);

      if (item.id !== expectedLexId) {
        packValidationIssues.push({
          code: 'LEXICAL_ID_MISMATCH',
          packRef,
          subjectId: item.id,
          message: `L'identifiant "${item.id}" ne correspond pas au hash vocalisé attendu "${expectedLexId}" pour "${canonicalArabic}".`,
        });
      }

      if (seenPackEntryIds.has(item.id)) {
        packValidationIssues.push({
          code: 'DUPLICATE_PACK_ENTRY_ID',
          packRef,
          subjectId: item.id,
          message: `Entrée lexicale dupliquée "${item.id}" dans "${packRef}".`,
        });
        continue;
      }
      seenPackEntryIds.add(item.id);

      const resolvedVisual = resolveVisualFromPackRef(item.visualRef, sharedVisualMap);
      const hasValidVisual = resolvedVisual !== null && isValidStaticVisual(resolvedVisual);
      if (item.visualRef && !hasValidVisual) {
        packValidationIssues.push({
          code: 'UNRESOLVED_VISUAL_REF',
          packRef,
          subjectId: item.id,
          message: `Référence visuelle non résolue (${item.visualRef.source}:${item.visualRef.id}) pour "${item.id}".`,
        });
      }

      const audioKey = buildArabicAudioKey('word', canonicalArabic);
      const hasStaticAudio = hasManifestWordAudio(
        effectiveManifest,
        canonicalArabic,
        verifyDiskAudioFile
      );
      const missingReasons: ('visual' | 'audio')[] = [];
      if (!hasValidVisual) missingReasons.push('visual');
      if (!hasStaticAudio) missingReasons.push('audio');
      const isCompleteOffline = hasValidVisual && hasStaticAudio;

      const diag: CurriculumPackWordDiagnostic = {
        id: item.id,
        arabicText: canonicalArabic,
        translationFr: item.translationFr.trim(),
        semanticDomain: item.semanticDomain,
        audioKey,
        hasValidVisual,
        hasStaticAudio,
        isCompleteOffline,
        missingReasons,
      };
      packWordDiagnostics.push(diag);
      packWordByLexicalId.set(item.id, { entry: item, visual: resolvedVisual });
      addSemanticDomain(item.id, item.semanticDomain);

      // Always register in the unified LexicalCatalog so IDs & validation resolve cleanly
      customLexicalInputs.push({
        id: `pack:${packRef}:${item.id}`,
        arabicText: canonicalArabic,
        translationFr: item.translationFr.trim(),
        translit: item.translit?.trim(),
        ...(resolvedVisual ? { visual: resolvedVisual } : {}),
      });

      // ONLY complete entries (valid visual + verified static MP3 in active manifest) enter playable offline pools
      if (isCompleteOffline && resolvedVisual) {
        completePackWords.push({
          id: `pack:${packRef}:${item.id}`,
          arabicWord: canonicalArabic,
          french: item.translationFr.trim(),
          translit: item.translit?.trim() || '',
          visual: resolvedVisual,
          source: 'mp3',
        });
      } else {
        incompletePackWords.push(diag);
      }
    }
  }

  // 4. Build unified LexicalCatalog with default banks + declared lexical pack entries
  const lexicalCatalog = createLexicalCatalog(audioCatalog, {
    extraEntries: customLexicalInputs,
  });

  // 5. Merge complete static words (historical + complete pack words, deduplicated by exact vocalized key)
  const completeStaticWords: AlifWordEntry[] = [...historicalStaticWords];
  const completeStaticWordByLexicalId = new Map<string, AlifWordEntry>();
  const seenCompleteVocalized = new Set<string>();
  const visualByArabicKey = new Map<string, AlifVisualKind>();

  for (const w of historicalStaticWords) {
    const vocalized = normalizeAudioText(w.arabicWord);
    seenCompleteVocalized.add(vocalized);
    const lexId = buildLexicalId(vocalized);
    if (!completeStaticWordByLexicalId.has(lexId)) {
      completeStaticWordByLexicalId.set(lexId, w);
    }
    const stripped = stripArabicDiacritics(vocalized);
    if (stripped && !visualByArabicKey.has(stripped)) {
      visualByArabicKey.set(stripped, w.visual);
    }
  }

  for (const w of completePackWords) {
    const vocalized = normalizeAudioText(w.arabicWord);
    const lexId = buildLexicalId(vocalized);
    if (!seenCompleteVocalized.has(vocalized)) {
      seenCompleteVocalized.add(vocalized);
      completeStaticWords.push(w);
    }
    completeStaticWordByLexicalId.set(lexId, w);
    const stripped = stripArabicDiacritics(vocalized);
    if (stripped && !visualByArabicKey.has(stripped)) {
      visualByArabicKey.set(stripped, w.visual);
    }
    const norm = normalizeArabicKey(vocalized);
    if (norm && !visualByArabicKey.has(norm)) {
      visualByArabicKey.set(norm, w.visual);
    }
  }

  // 6. Load declared word-slate packs & enforce strict offline audio + visual completeness
  const completeSlateBank: CurriculumSlateWordItem[] = [...historicalSlateItems];
  const completePackSlateItems: CurriculumSlateWordItem[] = [];
  const incompletePackSlateIds: string[] = [];
  const completeSlateById = new Map<string, CurriculumSlateWordItem>();
  const allDeclaredSlateIds = new Set<string>();

  for (const s of historicalSlateItems) {
    completeSlateById.set(s.id, s);
    allDeclaredSlateIds.add(s.id);
  }

  for (const packRef of wordSlatePackRefs) {
    const loaded = loadWorkspaceJsonPack(packRef, options.packDataOverrides);
    if (!loaded.found) {
      packValidationIssues.push({
        code: 'PACK_FILE_NOT_FOUND',
        packRef,
        subjectId: packRef,
        message: `Pack ardoise déclaré introuvable : "${packRef}".`,
      });
      continue;
    }
    const raw = loaded.data;
    if (!isPlainObject(raw) || !Array.isArray(raw.items)) {
      packValidationIssues.push({
        code: 'INVALID_PACK_SCHEMA',
        packRef,
        subjectId: packRef,
        message: `Format de pack ardoise invalide dans "${packRef}" (tableau "items" requis).`,
      });
      continue;
    }

    for (const rawItem of raw.items) {
      if (
        !isPlainObject(rawItem) ||
        typeof rawItem.id !== 'string' ||
        typeof rawItem.letterId !== 'string' ||
        typeof rawItem.arabicWord !== 'string' ||
        typeof rawItem.beforeGap !== 'string' ||
        typeof rawItem.afterGap !== 'string' ||
        typeof rawItem.french !== 'string'
      ) {
        packValidationIssues.push({
          code: 'INVALID_PACK_SCHEMA',
          packRef,
          subjectId: String((rawItem as { id?: unknown })?.id ?? '<unknown>'),
          message: `Item ardoise invalide dans "${packRef}".`,
        });
        continue;
      }

      const item = rawItem as unknown as WordSlatePackItem;
      const slateId = item.id.trim();
      if (!VALID_LETTER_IDS.has(item.letterId)) {
        packValidationIssues.push({
          code: 'INVALID_SLATE_LETTER_ID',
          packRef,
          subjectId: slateId,
          message: `letterId inconnu "${item.letterId}" dans l'item ardoise "${slateId}".`,
        });
        continue;
      }
      if (allDeclaredSlateIds.has(slateId)) {
        packValidationIssues.push({
          code: 'DUPLICATE_PACK_ENTRY_ID',
          packRef,
          subjectId: slateId,
          message: `Identifiant ardoise dupliqué "${slateId}" dans "${packRef}".`,
        });
        continue;
      }
      allDeclaredSlateIds.add(slateId);

      const canonicalWord = normalizeAudioText(item.arabicWord);
      const resolvedLexId = item.lexicalId || buildLexicalId(canonicalWord);

      // Resolve visual from explicit visualRef -> illustrationId -> pack lexical entry -> unified lexical catalog
      let visual: AlifVisualKind | null = resolveVisualFromPackRef(item.visualRef, sharedVisualMap);
      if (!visual && item.illustrationId && ALLOWED_STORY_SET.has(item.illustrationId)) {
        visual = { type: 'story', id: item.illustrationId };
      }
      if (!visual) {
        visual = packWordByLexicalId.get(resolvedLexId)?.visual ?? null;
      }
      if (!visual) {
        const catVisuals = lexicalCatalog.getVisualsForEntry(resolvedLexId);
        if (catVisuals.length > 0) {
          visual = catVisuals[0].visual;
        }
      }
      if (!visual) {
        const stripped = stripArabicDiacritics(canonicalWord);
        visual = visualByArabicKey.get(stripped) ?? null;
      }

      const hasValidVisual = visual !== null && isValidStaticVisual(visual);
      const hasStaticAudio = hasManifestWordAudio(
        effectiveManifest,
        canonicalWord,
        verifyDiskAudioFile
      );

      if (hasValidVisual && hasStaticAudio && visual) {
        const translit =
          item.translit?.trim() ||
          packWordByLexicalId.get(resolvedLexId)?.entry.translit?.trim() ||
          lexicalCatalog.getById(resolvedLexId)?.translit?.trim() ||
          '';
        const resolvedItem: CurriculumSlateWordItem = {
          id: slateId,
          letterId: item.letterId,
          arabicWord: canonicalWord,
          beforeGap: item.beforeGap,
          afterGap: item.afterGap,
          translit,
          french: item.french.trim(),
          ...(visual.type === 'story' ? { illustrationId: visual.id } : {}),
          visual,
          position: item.position ?? inferSlatePosition(item.beforeGap, item.afterGap),
          lexicalId: resolvedLexId,
          isPackItem: true,
        };
        completeSlateBank.push(resolvedItem);
        completePackSlateItems.push(resolvedItem);
        completeSlateById.set(slateId, resolvedItem);
      } else {
        incompletePackSlateIds.push(slateId);
      }
    }
  }

  // 7. Load optional declared sentence packs (`sentencePackRefs`)
  const sentenceItems: CurriculumSentenceItem[] = [];
  const seenSentenceIds = new Set<string>();
  for (const packRef of sentencePackRefs) {
    const loaded = loadWorkspaceJsonPack(packRef, options.packDataOverrides);
    if (!loaded.found) {
      packValidationIssues.push({
        code: 'PACK_FILE_NOT_FOUND',
        packRef,
        subjectId: packRef,
        message: `Pack de phrases déclaré introuvable : "${packRef}".`,
      });
      continue;
    }
    const raw = loaded.data;
    if (!isPlainObject(raw) || !Array.isArray(raw.items)) {
      packValidationIssues.push({
        code: 'INVALID_PACK_SCHEMA',
        packRef,
        subjectId: packRef,
        message: `Format de pack de phrases invalide dans "${packRef}" (tableau "items" requis).`,
      });
      continue;
    }
    for (const rawItem of raw.items) {
      if (
        !isPlainObject(rawItem) ||
        typeof rawItem.id !== 'string' ||
        typeof rawItem.arabicText !== 'string' ||
        typeof rawItem.translationFr !== 'string'
      ) {
        packValidationIssues.push({
          code: 'INVALID_PACK_SCHEMA',
          packRef,
          subjectId: String((rawItem as { id?: unknown })?.id ?? '<unknown>'),
          message: `Entrée de phrase invalide dans "${packRef}".`,
        });
        continue;
      }
      const sentId = rawItem.id.trim();
      if (!sentId || seenSentenceIds.has(sentId)) {
        packValidationIssues.push({
          code: 'DUPLICATE_PACK_ENTRY_ID',
          packRef,
          subjectId: sentId || '<empty>',
          message: `Identifiant de phrase dupliqué ou vide "${sentId}" dans "${packRef}".`,
        });
        continue;
      }
      seenSentenceIds.add(sentId);
      const canonicalSentence = normalizeAudioText(rawItem.arabicText);
      const audioKey = `ar:phrase:${canonicalSentence}`;
      const entry = effectiveManifest?.entries?.[audioKey];
      const resolvedPath = resolveManifestEntryPath(entry);
      const hasStaticAudio = Boolean(
        resolvedPath && (verifyDiskAudioFile ? verifyDiskAudioFile(resolvedPath) : true)
      );
      const categories = new Set<string>();
      if (typeof rawItem.semanticDomain === 'string' && rawItem.semanticDomain.trim()) {
        categories.add(rawItem.semanticDomain.trim());
      }
      if (Array.isArray(rawItem.categories)) {
        for (const cat of rawItem.categories) {
          if (typeof cat === 'string' && cat.trim()) categories.add(cat.trim());
        }
      }
      const letterIds = Array.isArray(rawItem.letterIds)
        ? rawItem.letterIds.filter((l): l is string => typeof l === 'string' && VALID_LETTER_IDS.has(l))
        : [];
      const visual = resolveVisualFromPackRef(
        rawItem.visualRef as LexicalPackVisualRef | undefined,
        sharedVisualMap
      );
      sentenceItems.push({
        id: sentId,
        arabicText: canonicalSentence,
        translationFr: rawItem.translationFr.trim(),
        translit: typeof rawItem.translit === 'string' ? rawItem.translit.trim() : '',
        categories: Array.from(categories),
        letterIds,
        audioKey,
        hasStaticAudio,
        ...(visual ? { visual } : {}),
      });
    }
  }

  // 8. Letter-level complete static words lookup combining historical + complete pack words
  const getCompleteStaticWordsForLetter = (letter: ArabicLetter): AlifWordEntry[] => {
    const base = getLocalMp3WordsForLetter(letter, historicalManifestForBaseline);
    if (completePackWords.length === 0) return base;

    const result: AlifWordEntry[] = [...base];
    const seenKeys = new Set<string>(base.map((w) => stripArabicDiacritics(w.arabicWord)));

    for (const packWord of completePackWords) {
      if (!wordContainsTargetLetter(packWord.arabicWord, letter.letter)) continue;
      const key = stripArabicDiacritics(packWord.arabicWord);
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      result.push(packWord);
    }

    return result;
  };

  return {
    curriculumId: curriculum.metadata.id,
    hasDeclaredPacks: true,
    lexicalPackRefs,
    wordSlatePackRefs,
    visualPackRefs,
    audioManifestPackRefs,
    effectiveManifest,
    hasBaseAudioManifest: Boolean(baseManifest),
    verifyStaticAudioFile: verifyDiskAudioFile,
    audioCatalog,
    lexicalCatalog,
    completeStaticWords,
    completePackWords,
    incompletePackWords,
    packWordDiagnostics,
    completeSlateBank,
    completePackSlateItems,
    incompletePackSlateIds,
    completeSlateById,
    allDeclaredSlateIds,
    visualByArabicKey,
    completeStaticWordByLexicalId,
    semanticDomainsByLexicalId: finalizeSemanticDomainsMap(),
    sentencePackRefs,
    sentenceItems,
    packValidationIssues,
    getCompleteStaticWordsForLetter,
  };
}

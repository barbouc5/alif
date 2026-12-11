/**
 * Automatic build-time & Node-compatible discovery of school-level curriculum JSON files
 * under `src/curriculum/levels/<level>/curriculum.json` (ALIF-CURRICULUM-IMPORT-01).
 *
 * Dual-environment design (zero extra dependencies, zero generated files, Windows + Linux):
 * - In Vite (dev & production browser build): `import.meta.env` is statically truthy and
 *   Vite transforms `import.meta.glob('./levels/*\/curriculum.json', { eager: true, import: 'default' })`
 *   into static ES imports at build time (100% offline, zero network calls).
 * - In Node / `tsx` (CLI pre-build verifier & automated tests): `import.meta.env` is undefined,
 *   so `discoverCurriculumDirectory` scans `src/curriculum/levels/` synchronously via
 *   `process.getBuiltinModule` (zero static `node:*` imports in browser bundles).
 */

import { isSchoolLevelId } from './curriculumValidator';
import { KNOWN_SCHOOL_LEVEL_IDS, type SchoolLevelId } from './types';

export type CurriculumDiscoveryIssueCode =
  | 'INVALID_LEVEL_DIRECTORY'
  | 'INVALID_JSON_SYNTAX'
  | 'LEVEL_DIRECTORY_MISMATCH'
  | 'DUPLICATE_LEVEL_ID'
  | 'DUPLICATE_PROGRAM_ID'
  | 'DISCOVERY_UNAVAILABLE';

export interface CurriculumDiscoveryIssue {
  readonly code: CurriculumDiscoveryIssueCode;
  readonly sourcePath: string;
  readonly message: string;
}

export interface DiscoveredCurriculumFile {
  /** Normalized POSIX-style relative path (e.g. "./levels/1p/curriculum.json"). */
  readonly relativePath: string;
  readonly rawPayload: unknown;
  /** Optional JSON parse error captured when reading a raw file from disk. */
  readonly parseError?: string;
}

export interface DiscoveredCurriculumRecord {
  readonly levelId: SchoolLevelId;
  readonly directoryName: string;
  readonly relativePath: string;
  readonly programId: string | null;
  readonly version: string | null;
}

export interface CurriculumDiscoveryResult {
  readonly sources: Readonly<Record<string, unknown>>;
  readonly records: readonly DiscoveredCurriculumRecord[];
  readonly issues: readonly CurriculumDiscoveryIssue[];
}

const LEVEL_ORDER_INDEX: ReadonlyMap<string, number> = new Map(
  KNOWN_SCHOOL_LEVEL_IDS.map((id, idx) => [id, idx])
);

const LEVEL_FILE_PATH_RE = /(?:^|\/)(?:levels\/)?([^/]+)\/curriculum\.json$/i;

function toPosixPath(rawPath: string): string {
  return rawPath.replace(/\\/g, '/');
}

function extractLevelDirectoryName(relativePath: string): string | null {
  const posix = toPosixPath(relativePath).trim();
  const match = LEVEL_FILE_PATH_RE.exec(posix);
  return match ? match[1] : null;
}

function readMetadataStrings(rawPayload: unknown): {
  id: string | null;
  programId: string | null;
  version: string | null;
} {
  if (typeof rawPayload !== 'object' || rawPayload === null || Array.isArray(rawPayload)) {
    return { id: null, programId: null, version: null };
  }
  const meta = (rawPayload as { metadata?: unknown }).metadata;
  if (typeof meta !== 'object' || meta === null || Array.isArray(meta)) {
    return { id: null, programId: null, version: null };
  }
  const record = meta as Record<string, unknown>;
  return {
    id: typeof record.id === 'string' && record.id.trim().length > 0 ? record.id.trim() : null,
    programId:
      typeof record.programId === 'string' && record.programId.trim().length > 0
        ? record.programId.trim()
        : null,
    version:
      typeof record.version === 'string' && record.version.trim().length > 0
        ? record.version.trim()
        : null,
  };
}

/**
 * Pure, cross-platform normalization & duplicate/coherence checks for discovered
 * `levels/<level>/curriculum.json` entries.
 *
 * Guarantees:
 * - Deterministic ordering (`1P`..`8P`) independent of OS filesystem traversal order.
 * - Explicit rejection of unknown level directories, malformed JSON, directory/ID mismatches,
 *   duplicate school levels, and duplicate `programId`s (ZERO silent overwrite).
 */
export function normalizeDiscoveredCurriculumEntries(
  entries: readonly DiscoveredCurriculumFile[]
): CurriculumDiscoveryResult {
  const sortedEntries = [...entries].sort((a, b) =>
    toPosixPath(a.relativePath).localeCompare(toPosixPath(b.relativePath), 'en')
  );

  const issues: CurriculumDiscoveryIssue[] = [];
  const acceptedByLevel = new Map<
    SchoolLevelId,
    { record: DiscoveredCurriculumRecord; payload: unknown }
  >();
  const seenDeclaredLevelPaths = new Map<string, string>();
  const seenProgramIdPaths = new Map<string, string>();

  for (const entry of sortedEntries) {
    const sourcePath = toPosixPath(entry.relativePath);
    const dirName = extractLevelDirectoryName(sourcePath);

    if (!dirName) {
      issues.push({
        code: 'INVALID_LEVEL_DIRECTORY',
        sourcePath,
        message: `Chemin de programme non conforme "${sourcePath}" (attendu ".../<niveau>/curriculum.json").`,
      });
      continue;
    }

    const expectedLevelId = dirName.toUpperCase();
    if (!isSchoolLevelId(expectedLevelId)) {
      issues.push({
        code: 'INVALID_LEVEL_DIRECTORY',
        sourcePath,
        message: `Répertoire de niveau scolaire inconnu "${dirName}" (attendu 1p..8p).`,
      });
      continue;
    }

    if (entry.parseError) {
      issues.push({
        code: 'INVALID_JSON_SYNTAX',
        sourcePath,
        message: `JSON invalide dans "${sourcePath}" : ${entry.parseError}`,
      });
      continue;
    }

    const meta = readMetadataStrings(entry.rawPayload);

    // Detect duplicate school level from two distinct directories (e.g. 2p/ and 2P/ on Linux)
    if (acceptedByLevel.has(expectedLevelId)) {
      const existing = acceptedByLevel.get(expectedLevelId)!;
      issues.push({
        code: 'DUPLICATE_LEVEL_ID',
        sourcePath,
        message: `Doublon de niveau scolaire "${expectedLevelId}" entre "${existing.record.relativePath}" et "${sourcePath}".`,
      });
      continue;
    }

    // Detect duplicate metadata.id declared across two different directories
    if (meta.id && seenDeclaredLevelPaths.has(meta.id)) {
      issues.push({
        code: 'DUPLICATE_LEVEL_ID',
        sourcePath,
        message: `Doublon de metadata.id "${meta.id}" entre "${seenDeclaredLevelPaths.get(meta.id)}" et "${sourcePath}".`,
      });
      continue;
    }

    // Enforce directory <-> metadata.id coherence (e.g. levels/2p/curriculum.json must declare id: "2P")
    if (meta.id && meta.id !== expectedLevelId) {
      issues.push({
        code: 'LEVEL_DIRECTORY_MISMATCH',
        sourcePath,
        message: `Le répertoire "${dirName}" attend metadata.id="${expectedLevelId}", mais le fichier déclare "${meta.id}".`,
      });
      continue;
    }

    // Enforce unique programId across all discovered programs
    if (meta.programId) {
      if (seenProgramIdPaths.has(meta.programId)) {
        issues.push({
          code: 'DUPLICATE_PROGRAM_ID',
          sourcePath,
          message: `Doublon de metadata.programId "${meta.programId}" entre "${seenProgramIdPaths.get(meta.programId)}" et "${sourcePath}".`,
        });
        continue;
      }
      seenProgramIdPaths.set(meta.programId, sourcePath);
    }

    if (meta.id) {
      seenDeclaredLevelPaths.set(meta.id, sourcePath);
    }

    acceptedByLevel.set(expectedLevelId, {
      record: {
        levelId: expectedLevelId,
        directoryName: dirName,
        relativePath: sourcePath,
        programId: meta.programId,
        version: meta.version,
      },
      payload: entry.rawPayload,
    });
  }

  // Deterministic 1P..8P ordering
  const orderedLevels = Array.from(acceptedByLevel.keys()).sort(
    (a, b) => (LEVEL_ORDER_INDEX.get(a) ?? 99) - (LEVEL_ORDER_INDEX.get(b) ?? 99)
  );

  const sources: Record<string, unknown> = {};
  const records: DiscoveredCurriculumRecord[] = [];
  for (const levelId of orderedLevels) {
    const item = acceptedByLevel.get(levelId)!;
    sources[levelId] = item.payload;
    records.push(item.record);
  }

  return { sources, records, issues };
}

interface MinimalNodeFs {
  existsSync(p: string): boolean;
  readdirSync(p: string, opts: { withFileTypes: true }): Array<{ name: string; isDirectory(): boolean }>;
  readFileSync(p: string, encoding: 'utf8'): string;
}

interface MinimalNodePath {
  join(...paths: string[]): string;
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
  if (!proc || typeof proc.getBuiltinModule !== 'function') {
    return null;
  }
  const fsMod = proc.getBuiltinModule('node:fs') as MinimalNodeFs | undefined;
  const pathMod = proc.getBuiltinModule('node:path') as MinimalNodePath | undefined;
  const urlMod = proc.getBuiltinModule('node:url') as MinimalNodeUrl | undefined;
  if (!fsMod || !pathMod || !urlMod) {
    return null;
  }
  return { fs: fsMod, path: pathMod, url: urlMod };
}

/**
 * Node-only synchronous directory scanner for `<levelsDir>/<level>/curriculum.json`.
 * Used by both CLI pre-build verification and automated tests (Windows + Linux compatible).
 */
export function discoverCurriculumDirectory(levelsDirPath: string): CurriculumDiscoveryResult {
  const builtins = getNodeBuiltins();
  if (!builtins) {
    return {
      sources: {},
      records: [],
      issues: [
        {
          code: 'DISCOVERY_UNAVAILABLE',
          sourcePath: toPosixPath(levelsDirPath),
          message: 'API Node fs indisponible pour scanner le dossier des programmes scolaires.',
        },
      ],
    };
  }

  const { fs, path } = builtins;
  if (!fs.existsSync(levelsDirPath)) {
    return {
      sources: {},
      records: [],
      issues: [
        {
          code: 'DISCOVERY_UNAVAILABLE',
          sourcePath: toPosixPath(levelsDirPath),
          message: `Répertoire de programmes introuvable : "${levelsDirPath}".`,
        },
      ],
    };
  }

  const dirents = fs
    .readdirSync(levelsDirPath, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));

  const files: DiscoveredCurriculumFile[] = [];
  for (const dirent of dirents) {
    const candidatePath = path.join(levelsDirPath, dirent.name, 'curriculum.json');
    if (!fs.existsSync(candidatePath)) continue;

    const relativePath = `./levels/${dirent.name}/curriculum.json`;
    try {
      const rawText = fs.readFileSync(candidatePath, 'utf8');
      const parsed = JSON.parse(rawText) as unknown;
      files.push({ relativePath, rawPayload: parsed });
    } catch (err) {
      files.push({
        relativePath,
        rawPayload: null,
        parseError: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return normalizeDiscoveredCurriculumEntries(files);
}

/**
 * Discovers all school-level curriculum JSON files in `src/curriculum/levels/`
 * automatically at build time (Vite) or synchronously from disk (Node/tsx).
 */
export function discoverDefaultCurricula(): CurriculumDiscoveryResult {
  if (import.meta.env) {
    // Vite statically transforms `import.meta.glob` into eager ES module imports at build time.
    const globbed = import.meta.glob('./levels/*/curriculum.json', {
      eager: true,
      import: 'default',
    });
    const entries: DiscoveredCurriculumFile[] = Object.entries(globbed).map(
      ([relativePath, rawPayload]) => ({ relativePath, rawPayload })
    );
    return normalizeDiscoveredCurriculumEntries(entries);
  }

  const builtins = getNodeBuiltins();
  if (!builtins) {
    return {
      sources: {},
      records: [],
      issues: [
        {
          code: 'DISCOVERY_UNAVAILABLE',
          sourcePath: './levels',
          message: 'Impossible de découvrir les programmes : ni Vite import.meta.glob ni Node fs ne sont disponibles.',
        },
      ],
    };
  }

  const currentDir = builtins.path.dirname(builtins.url.fileURLToPath(import.meta.url));
  const levelsDir = builtins.path.join(currentDir, 'levels');
  return discoverCurriculumDirectory(levelsDir);
}

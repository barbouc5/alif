import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const DEFAULT_ROOT_DIR = path.resolve(process.cwd());

export interface TsxCliRunResult {
  readonly ok: boolean;
  readonly spawnFailed: boolean;
  readonly status: number | null;
  readonly signal: NodeJS.Signals | null;
  readonly stdout: string;
  readonly stderr: string;
  readonly errorMessage: string | null;
  readonly errorCode: string | null;
  readonly diagnosticSummary: string;
}

/**
 * Resolves the locally installed `tsx` CLI entrypoint without invoking `npx` or any OS shell,
 * ensuring cross-platform execution via `process.execPath` on both Windows and Linux.
 */
export function resolveLocalTsxCliPath(rootDir: string = DEFAULT_ROOT_DIR): string {
  const candidates: string[] = [];

  try {
    const tsxPkgJsonPath = require.resolve('tsx/package.json');
    const tsxDir = path.dirname(tsxPkgJsonPath);
    candidates.push(path.resolve(tsxDir, 'dist', 'cli.mjs'));
    candidates.push(path.resolve(tsxDir, 'dist', 'cli.cjs'));
  } catch {
    // Fallback to direct node_modules path below
  }

  candidates.push(path.resolve(rootDir, 'node_modules', 'tsx', 'dist', 'cli.mjs'));
  candidates.push(path.resolve(rootDir, 'node_modules', 'tsx', 'dist', 'cli.cjs'));

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  throw new Error(
    `Impossible de résoudre le point d’entrée local de tsx. Chemins vérifiés : ${candidates.join(', ')}`
  );
}

function formatDiagnosticSummary(details: {
  spawnFailed: boolean;
  status: number | null;
  signal: NodeJS.Signals | null;
  errorCode: string | null;
  errorMessage: string | null;
  stdout: string;
  stderr: string;
}): string {
  return [
    `type=${details.spawnFailed ? 'PROCESS_LAUNCH_FAILURE' : 'CHILD_PROCESS_EXIT'}`,
    `status=${details.status === null ? 'null' : String(details.status)}`,
    `signal=${details.signal ?? 'null'}`,
    `errorCode=${details.errorCode ?? 'null'}`,
    `errorMessage=${details.errorMessage ?? 'null'}`,
    `stdout=${details.stdout.trim() || '<empty>'}`,
    `stderr=${details.stderr.trim() || '<empty>'}`,
  ].join(' | ');
}

/**
 * Executes a local TypeScript script using `process.execPath` and the installed `tsx` CLI.
 * Explicitly separates process launch errors (`spawnFailed: true`) from functional validator
 * rejections (`spawnFailed: false, ok: false`).
 */
export function runLocalTsxScript(
  relativeOrAbsoluteScriptPath: string,
  args: readonly string[] = [],
  rootDir: string = DEFAULT_ROOT_DIR
): TsxCliRunResult {
  const scriptPath = path.isAbsolute(relativeOrAbsoluteScriptPath)
    ? relativeOrAbsoluteScriptPath
    : path.resolve(rootDir, relativeOrAbsoluteScriptPath);

  let tsxCliPath: string;
  try {
    tsxCliPath = resolveLocalTsxCliPath(rootDir);
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    const errorCode =
      err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : 'TSX_NOT_FOUND';
    return {
      ok: false,
      spawnFailed: true,
      status: null,
      signal: null,
      stdout: '',
      stderr: '',
      errorMessage,
      errorCode,
      diagnosticSummary: formatDiagnosticSummary({
        spawnFailed: true,
        status: null,
        signal: null,
        errorCode,
        errorMessage,
        stdout: '',
        stderr: '',
      }),
    };
  }

  if (!fs.existsSync(scriptPath)) {
    const errorMessage = `Script introuvable : "${scriptPath}"`;
    return {
      ok: false,
      spawnFailed: true,
      status: null,
      signal: null,
      stdout: '',
      stderr: '',
      errorMessage,
      errorCode: 'ENOENT',
      diagnosticSummary: formatDiagnosticSummary({
        spawnFailed: true,
        status: null,
        signal: null,
        errorCode: 'ENOENT',
        errorMessage,
        stdout: '',
        stderr: '',
      }),
    };
  }

  const res = spawnSync(process.execPath, [tsxCliPath, scriptPath, ...args], {
    cwd: rootDir,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const stdout = res.stdout ? String(res.stdout) : '';
  const stderr = res.stderr ? String(res.stderr) : '';
  const errObj = res.error as (NodeJS.ErrnoException & { message?: string }) | undefined;
  const errorMessage = errObj?.message ?? null;
  const errorCode = errObj?.code ? String(errObj.code) : null;
  const spawnFailed = Boolean(errObj) || (res.status === null && res.signal === null);
  const ok = !spawnFailed && res.status === 0;

  return {
    ok,
    spawnFailed,
    status: res.status,
    signal: res.signal,
    stdout,
    stderr,
    errorMessage,
    errorCode,
    diagnosticSummary: formatDiagnosticSummary({
      spawnFailed,
      status: res.status,
      signal: res.signal,
      errorCode,
      errorMessage,
      stdout,
      stderr,
    }),
  };
}

export function runVerifyCurriculumCli(
  args: readonly string[] = [],
  rootDir: string = DEFAULT_ROOT_DIR
): TsxCliRunResult {
  return runLocalTsxScript('scripts/verify-curriculum.ts', args, rootDir);
}

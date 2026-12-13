import { spawnSync } from 'node:child_process';

const cwd = new URL('../android/', import.meta.url);
const windows = process.platform === 'win32';
const executable = windows ? 'cmd.exe' : './gradlew';
const args = windows ? ['/d', '/c', 'gradlew.bat', 'assembleDebug'] : ['assembleDebug'];
const result = spawnSync(executable, args, { cwd, stdio: 'inherit' });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;

import {spawnSync} from 'node:child_process';
import {copyFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const project = new URL('../android-fireos5/', import.meta.url);
const executable = process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin', 'java') : 'java';
const result = spawnSync(executable, [
  '-classpath', 'gradle/wrapper/gradle-wrapper.jar', 'org.gradle.wrapper.GradleWrapperMain',
  'assembleDebug', 'lintDebug',
], {
  cwd: fileURLToPath(project),
  stdio: 'inherit',
});
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);

const apk = new URL('build/outputs/apk/debug/', project);
copyFileSync(new URL('alif-fireos5-debug.apk', apk), new URL('alif-fireos5.apk', apk));
console.log(fileURLToPath(new URL('alif-fireos5.apk', apk)));

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { classifyProductionQuota, produceAudio, readStagedRecording, stagePublicFile, verifyProductionMp3,
  withProductionLock } from './audioProduction';
import { audioProductionId, canReplaceArabicVoice, collectProductionInventory, groupAudioDemands } from './audioProductionInventory';
import { createUiTranslator, defaultUiLocale, resolveUiLocale } from '../src/curriculum/localization';
import { getArabicNumberItem } from '../src/data/arabicNumbersCurriculum';
import { createAudioCatalog } from '../src/utils/audioCatalog';
import type { AudioManifest } from '../src/utils/audioInventory';

const inventory = collectProductionInventory();
assert(inventory.jobs.length < inventory.demands);
assert(inventory.jobs.some(({locale, kind, status}) => locale === 'ar' && kind === 'sentence' && status === 'missing'));
assert(inventory.jobs.some(({locale, status, usages}) => locale === 'fr' && status === 'available' && usages.some(
  ({key}) => key === 'retry_2') && usages.some(({key}) => key === 'feedback.numberListenWrong')));
assert.equal(inventory.jobs.filter(({locale, status}) => locale === 'fr' && status === 'available').length >= 20, true);
assert.notEqual(audioProductionId('ar', 'بَ', 'Kore', 'syllable'), audioProductionId('ar', 'بِ', 'Kore', 'syllable'));
assert.notEqual(audioProductionId('ar', 'بَ', 'Kore', 'letter-name'), audioProductionId('ar', 'بَ', 'Kore', 'syllable'));
assert.equal(audioProductionId('en', ' Hello! ', 'reader', 'standard'), audioProductionId('en', 'Hello!', 'reader', 'standard'));
assert.equal(canReplaceArabicVoice('Kore', 'ar_JO-clartts-medium'), false);
assert.equal(canReplaceArabicVoice('unknown', 'ar_JO-clartts-medium'), false);
assert.equal(canReplaceArabicVoice('ar-JO-SanaNeural', 'ar_JO-clartts-medium'), true);

const hello = {key: 'a', locale: 'en', text: 'Hello!', kind: 'instruction', pronunciation: 'standard', voice: 'reader',
  source: 'fixture', level: '1P', activity: 'test', priority: 1} as const;
const [changed] = groupAudioDemands([{...hello, text: 'New version', file: 'old.mp3',
  recordedId: audioProductionId('en', hello.text, 'reader', 'standard')}]);
assert.equal(changed.status, 'changed');
assert.deepEqual(changed.previousFiles, ['old.mp3']);
const [replaced] = groupAudioDemands([{...hello, file: 'old.mp3', replaceFile: true}]);
assert.equal(replaced.status, 'changed');
assert.deepEqual(replaced.previousFiles, ['old.mp3']);
const jobs = groupAudioDemands([hello, {...hello, key: 'alias', level: '2P'}, {...hello, key: 'b', text: 'Try again!'},
  {...hello, key: 'c', text: 'Well done!'}]);
assert.equal(jobs.length, 3);
assert.equal(jobs[0].usages.length, 2);

const stage = mkdtempSync(join(tmpdir(), 'alif-audio-test-'));
let calls = 0;
const fakeProvider = async (_job: unknown, wav: string) => {
  calls++;
  execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=523:duration=0.32', wav],
    {stdio: 'pipe'});
};
const daily = classifyProductionQuota({status: 429, message: 'GenerateRequestsPerDay'});
assert.equal(daily?.kind, 'daily');
const temporary = classifyProductionQuota({status: 429, message: 'Per Minute', retryAfter: '12'});
assert.equal(temporary?.kind, 'temporary');
assert(temporary?.retryAfter);
assert.equal(classifyProductionQuota({status: 429, message: 'limit'})?.kind, 'unknown');
const first = await produceAudio(jobs, stage, async (job, wav) => {
  if (calls === 1) {
    calls++;
    throw {status: 429, message: 'Per Minute', retryAfter: '12'};
  }
  await fakeProvider(job, wav);
}, 3);
assert.deepEqual([first.generated, first.quota?.kind, calls], [1, 'temporary', 2]);
assert(readStagedRecording(stage, jobs[0]));

const limited = await produceAudio(jobs, stage, fakeProvider, 1);
assert.deepEqual([limited.generated, limited.skipped, calls], [1, 1, 3]);
const resumed = await produceAudio(jobs, stage, fakeProvider, 3);
assert.deepEqual([resumed.generated, resumed.skipped, calls], [1, 2, 4]);
assert.equal((await produceAudio(jobs, stage, fakeProvider, 3)).generated, 0);
assert.equal(calls, 4);
await withProductionLock(stage, async () => {
  assert.throws(() => withProductionLock(stage, async () => {}), /EEXIST/);
});
assert(!existsSync(join(stage, '.production.lock')));

const {mp3, record} = readStagedRecording(stage, jobs[0])!;
assert(record.duration > 0);
const target = join(stage, 'approved.mp3');
const silent = join(stage, 'silent.mp3');
execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=24000:cl=mono', '-t', '0.3', silent],
  {stdio: 'pipe'});
assert.throws(() => verifyProductionMp3(silent), /no usable signal/);
stagePublicFile(mp3, target, record);
stagePublicFile(mp3, target, record);
assert.equal(verifyProductionMp3(target).sha256, record.sha256);
writeFileSync(target, 'tampered');
assert.throws(() => stagePublicFile(mp3, target, record));
assert.throws(() => verifyProductionMp3(target));
assert.equal(readFileSync(target, 'utf8'), 'tampered');
unlinkSync(target);

const en = resolveUiLocale('en');
const enWithStatic = createUiTranslator({...en,
  audio: {'resources.companion.practiceInstructions.writing.copy': 'audio/en/production/copy.mp3'}});
const instruction = defaultUiLocale.heritage['resources.companion.practiceInstructions.writing.copy'];
assert.equal(enWithStatic.audioKeyForText(instruction), 'resources.companion.practiceInstructions.writing.copy');
assert.equal(enWithStatic.audio('inst_vocal_test'), undefined);
assert(createUiTranslator(defaultUiLocale).audio('inst_vocal_test'));
const manifest = JSON.parse(readFileSync('public/audio/manifest.json', 'utf8')) as AudioManifest;
const number21 = getArabicNumberItem(21);
manifest.entries['ar:number:21'] = {
  id: 'test-n21', lang: 'ar', type: 'number', numericValue: 21, key: 'ar:number:21',
  text: number21.arabicName, voice: 'Kore', file: 'audio/ar/production/test21.mp3',
};
const catalog = createAudioCatalog(manifest);
assert(catalog.validate().valid);
assert.equal(catalog.resolveNumber(21)?.path, 'audio/ar/production/test21.mp3');
assert.equal(catalog.resolveNumber(20)?.sourceKind, 'static-numbers');
manifest.entries['ar:number:21'].text = getArabicNumberItem(22).arabicName;
assert(createAudioCatalog(manifest).validate().issues.some(({resourceId}) => resourceId === 'test-n21'));
console.log('PASS identity, inventory, exact vocalization, quota, restart, serial cap, lock, decode, collision, localized and number lookups');

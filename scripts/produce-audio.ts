import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { audioProductionId, canReplaceArabicVoice, collectProductionInventory, localeForProduction, STATIC_ARABIC_PIPER_VOICE,
  type AudioProductionJob } from './audioProductionInventory';
import { produceAudio, readStagedRecording, stagePublicFile, verifyProductionMp3, withProductionLock,
  writeJsonAtomic, type AudioSynthesizer } from './audioProduction';
import { GEMINI_DEFAULT_MODELS, GEMINI_VOICE_NAME, synthesizeGeminiWav } from './audioTtsShared';
import { createAudioCatalog, isValidStaticAudioPath } from '../src/utils/audioCatalog';
import type { AudioManifest, AudioManifestEntry } from '../src/utils/audioInventory';
import { localizedAudioText, readUiLocale } from '../src/curriculum/localization';

const manifestPath = 'public/audio/manifest.json';
const readJson = (path: string) => JSON.parse(readFileSync(path, 'utf8'));

function list(jobs: AudioProductionJob[]) {
  return Object.fromEntries([...new Set(jobs.map(({locale}) => locale))].map((id) => {
    const entries = jobs.filter(({locale}) => locale === id);
    return [id, {
      references: entries.reduce((count, job) => count + job.usages.length, 0),
      unique: entries.length,
      available: entries.filter(({status}) => status === 'available').length,
      missing: entries.filter(({status}) => status === 'missing').length,
      changed: entries.filter(({status}) => status === 'changed').length,
    }];
  }));
}

function providerFor(options: { provider?: string; model?: string; voice?: string; locale?: string; authorizeGemini?: boolean;
  preserveArabicDiacritics?: boolean }): AudioSynthesizer {
  if (options.provider === 'piper') {
    if (!options.locale || !options.voice || !options.model || basename(options.model) !== options.voice + '.onnx' ||
      !existsSync(options.model) || !existsSync(options.model + '.json')) {
      throw new Error('Piper requires --locale, --voice and a matching local --model plus its .onnx.json.');
    }
    const model = resolve(options.model);
    const arabicHelper = fileURLToPath(new URL('./piper_arabic.py', import.meta.url));
    const preserveDiacritics = options.preserveArabicDiacritics ||
      (options.locale === 'ar' && options.voice === STATIC_ARABIC_PIPER_VOICE);
    return async (job, wav) => {
      const args = preserveDiacritics ? [arabicHelper, model, wav] :
        ['-m', 'piper', '-m', model, '-f', wav];
      execFileSync('python', args, {
        input: job.text + '\n', env: {...process.env, PYTHONUTF8: '1'}, timeout: 60_000, stdio: 'pipe',
      });
    };
  }
  if (options.provider === 'gemini' && options.locale === 'ar' && options.authorizeGemini &&
    (!options.voice || options.voice === GEMINI_VOICE_NAME)) {
    return async (job, wav) => {
      if (job.voice !== GEMINI_VOICE_NAME) throw new Error('Only Kore is configured for Arabic Gemini production.');
      const category = job.kind === 'syllable' ? 'vowel' : job.kind === 'letter' ? 'letter' :
        job.kind === 'sentence' ? 'sentence' : 'word';
      await synthesizeGeminiWav({
        text: job.text, category, destWavPath: wav, voiceName: job.voice,
        models: [GEMINI_DEFAULT_MODELS[0]], retries: 1,
      });
    };
  }
  throw new Error('Use a local Piper model, or explicitly authorize the existing Arabic Gemini provider.');
}

async function publish(jobs: AudioProductionJob[], folder: string, locale: string, selectedKeys: string[], replace: boolean) {
  await withProductionLock(resolve('public/audio'), async () => {
    const inventory = collectProductionInventory();
    const catalogPath = locale === 'ar' ? manifestPath : join('src/curriculum/locales', locale, 'locale.json');
    const document = readJson(catalogPath);
    const files: Array<{source: string; destination: string; record: NonNullable<ReturnType<typeof readStagedRecording>>['record']}> = [];
    for (const job of jobs) {
      if (locale === 'ar' && job.status === 'available') continue;
      const available = job.files[0];
      const staged = available ? undefined : readStagedRecording(folder, job);
      if (!available && !staged) throw new Error(`Verified recording missing: ${job.id}`);
      const record = verifyProductionMp3(staged?.mp3 ?? join('public', available));
      if (staged && record.sha256 !== staged.record.sha256) throw new Error(`Invalid receipt for ${job.id}`);
      const path = available ?? `audio/${locale}/production/${job.id}.mp3`;
      if (!isValidStaticAudioPath(path)) throw new Error('Unsafe audio path');
      const keys = [...new Set(job.usages.map(({key}) => key))].filter((key) => selectedKeys.includes(key));
      if (locale === 'ar') {
        if (keys.length !== 1) throw new Error(`Ambiguous Arabic media reference: ${job.id}`);
        const [key] = keys;
        const entries = (document as AudioManifest).entries;
        const existing = entries[key];
        if (existing && !canReplaceArabicVoice(existing.voice)) {
          throw new Error(`Refusing to replace protected Arabic voice: ${key}`);
        }
        if ((existing || inventory.jobs.some((item) => item.files.length &&
          item.usages.some((usage) => usage.key === key))) && !replace) throw new Error(`Existing reference: ${key}`);
        const type = job.kind === 'syllable' ? 'vowel' : job.kind as AudioManifestEntry['type'];
        entries[key] = {id: existing?.id ?? job.id, key, lang: 'ar', type, text: job.text,
          voice: job.voice, file: path, hash: job.id, bytes: record.bytes, numericValue: job.usages[0].numericValue};
      } else {
        const targetLocale = readUiLocale(document, locale);
        if (!targetLocale) throw new Error(`Invalid locale: ${locale}`);
        document.audio ??= {};
        document.audioVoices ??= {};
        for (const key of keys) {
          const caption = localizedAudioText(targetLocale, key);
          if (!caption || audioProductionId(locale, caption, job.voice, job.pronunciation) !== job.id) {
            throw new Error(`Caption changed: ${key}`);
          }
          if (document.audio[key] === path) continue;
          if (document.audio[key] && !replace) throw new Error(`Existing reference: ${key}`);
          document.audio[key] = path;
          document.audioVoices[key] = job.voice;
        }
      }
      if (staged) files.push({source: staged.mp3, destination: join('public', path), record: staged.record});
    }
    if (locale === 'ar') {
      const manifest = document as AudioManifest;
      const validation = createAudioCatalog(manifest).validate();
      if (!validation.valid) throw new Error(validation.issues.map(({message}) => message).join('\n'));
      const entries = Object.values(manifest.entries);
      manifest.stats.total = entries.length;
      manifest.stats.arLetters = entries.filter(({type}) => type === 'letter').length;
      manifest.stats.arVowels = entries.filter(({type}) => type === 'vowel').length;
      manifest.stats.arWords = entries.filter(({type}) => type === 'word').length;
      manifest.stats.totalBytes = entries.reduce((total, {bytes}) => total + (bytes ?? 0), 0);
      manifest.generatedAt = new Date().toISOString();
    }
    for (const file of files) stagePublicFile(file.source, file.destination, file.record);
    writeJsonAtomic(catalogPath, document);
  });
}

async function main() {
  const {values, positionals} = parseArgs({
    allowPositionals: true, options: {
      locale: {type: 'string'}, type: {type: 'string'}, level: {type: 'string'}, voice: {type: 'string'},
      key: {type: 'string', multiple: true}, limit: {type: 'string'}, output: {type: 'string'},
      stage: {type: 'string'}, provider: {type: 'string'}, model: {type: 'string'},
      'missing-only': {type: 'boolean'},
      'authorize-gemini': {type: 'boolean'}, 'dry-run': {type: 'boolean'},
      'replace-reference': {type: 'boolean'}, 'listening-approved': {type: 'boolean'},
      'piper-preserve-diacritics': {type: 'boolean'},
    },
  });
  const command = positionals[0] ?? 'plan';
  if (positionals.length > 1 || !['plan', 'generate', 'verify', 'publish'].includes(command)) {
    throw new Error('Usage: audio:production [plan|generate|verify|publish].');
  }
  const locale = values.locale;
  if (locale && locale !== 'ar' && !localeForProduction(locale)) throw new Error(`Unknown locale: ${locale}`);
  if (values.voice && !locale) throw new Error('--voice requires --locale.');
  if (values['piper-preserve-diacritics'] && (locale !== 'ar' || values.provider !== 'piper')) {
    throw new Error('--piper-preserve-diacritics requires Arabic Piper production.');
  }
  const explicitKeys = values.key ?? [];
  const replacingArabic = locale === 'ar' && values['replace-reference'];
  if (replacingArabic && (!values.voice || !explicitKeys.length)) {
    throw new Error('Arabic replacements require explicit --voice and --key.');
  }
  const requestedVoice = values.voice ?? (locale === 'ar' && values.provider === 'gemini' ? GEMINI_VOICE_NAME : undefined);
  const inventory = collectProductionInventory(locale && requestedVoice ? {[locale]: requestedVoice} : {},
    replacingArabic ? new Set(explicitKeys) : undefined);
  const jobs = inventory.jobs.filter((job) =>
    (!values['missing-only'] || job.status !== 'available') &&
    (!locale || job.locale === locale) && (!values.type || job.kinds.includes(values.type as AudioProductionJob['kind'])) &&
    job.usages.some((usage) => (!values.level || usage.level === values.level.toUpperCase()) &&
      (!values.key?.length || values.key.includes(usage.key))));
  if (explicitKeys.some((key) => !jobs.some((job) => job.usages.some((usage) => usage.key === key)))) {
    throw new Error('Some requested keys were not found in the selected catalogue.');
  }
  const limit = values.limit === undefined ? undefined : Number(values.limit);
  if (limit !== undefined && (!Number.isSafeInteger(limit) || limit < 1)) throw new Error('Invalid --limit.');

  if (command === 'plan' || values['dry-run']) {
    const planned = limit ? jobs.filter(({status}) => status !== 'available').slice(0, limit) : jobs;
    const report = {schemaVersion: 1, counts: list(planned), jobs: planned};
    if (values.output) writeJsonAtomic(resolve(values.output), report);
    console.log(JSON.stringify(values.output ? report.counts : report, null, 2));
    return;
  }
  if (command === 'verify') {
    const checks = new Map<string, string | undefined>();
    for (const job of jobs) {
      for (const file of [...job.files, ...job.previousFiles]) checks.set(join('public', file), undefined);
      const staged = values.stage && readStagedRecording(resolve(values.stage), job);
      if (staged) checks.set(staged.mp3, staged.record.sha256);
    }
    for (const [file, expectedHash] of [...checks].slice(0, limit ?? checks.size)) {
      const verified = verifyProductionMp3(file);
      if (expectedHash && expectedHash !== verified.sha256) throw new Error(`MP3 checksum mismatch: ${file}`);
      console.log(`${file} — ${verified.bytes} bytes, ${verified.duration} s`);
    }
    console.log(`MP3 decoded: ${Math.min(limit ?? checks.size, checks.size)}`);
    return;
  }
  if (!values.stage || !locale) throw new Error('Provide --stage and --locale.');
  const folder = resolve(values.stage);
  if (command === 'generate') {
    if (!limit) throw new Error('Provide an explicit --limit.');
    const eligible = requestedVoice ? jobs.filter(({voice}) => voice === requestedVoice) : jobs;
    const result = await produceAudio(eligible, folder, providerFor({...values, authorizeGemini: values['authorize-gemini'],
      preserveArabicDiacritics: values['piper-preserve-diacritics']}), limit);
    console.log(JSON.stringify(result, null, 2));
    if (result.quota || result.failures.length) process.exitCode = 1;
    return;
  }
  if (!explicitKeys.length || !values['listening-approved']) throw new Error('Publication requires explicit --key and --listening-approved.');
  await publish(jobs, folder, locale, explicitKeys, Boolean(values['replace-reference']));
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Audio production failed');
  process.exitCode = 1;
});

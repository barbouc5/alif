import { createHash, randomUUID } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  closeSync, constants, copyFileSync, existsSync, fsyncSync, linkSync, mkdirSync, openSync, readFileSync,
  renameSync, rmdirSync, rmSync, statSync, writeFileSync,
} from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { isNonRetryableAuthError, isQuotaOrRateLimitError, optimizeAudioWithFfmpeg } from './audioTtsShared';
import { audioProductionId, type AudioProductionJob } from './audioProductionInventory';

export type AudioSynthesizer = (job: AudioProductionJob, wav: string) => Promise<void>;
type QuotaKind = 'daily' | 'temporary' | 'unknown';

export class ProductionQuota extends Error {
  constructor(readonly kind: QuotaKind, readonly retryAfter?: string) {
    super(`Quota: ${kind}`);
  }
}

export function classifyProductionQuota(error: unknown): ProductionQuota | undefined {
  if (error instanceof ProductionQuota) return error;
  const { status, message, retryAfter } = (error ?? {}) as { status?: number; message?: string; retryAfter?: number | string };
  if (status !== 429 && !isQuotaOrRateLimitError(error)) return undefined;
  const text = message ?? String(error);
  const kind = /per.?day|daily|\brpd\b/i.test(text) ? 'daily' :
    /per.?minute|\brpm\b|retry.?after|retryDelay/i.test(text) ? 'temporary' : 'unknown';
  const token = retryAfter ?? text.match(/"retryDelay"\s*:\s*"(\d+)s"/i)?.[1];
  const retry = token === undefined ? NaN : /^\d+$/.test(String(token)) ?
    Date.now() + Number(token) * 1000 : Date.parse(String(token));
  return new ProductionQuota(kind, Number.isFinite(retry) ? new Date(retry).toISOString() : undefined);
}

export function writeJsonAtomic(path: string, value: unknown) {
  const temporary = join(dirname(path), `.${basename(path)}.${randomUUID()}.tmp`);
  mkdirSync(dirname(path), {recursive: true});
  try {
    const fd = openSync(temporary, 'wx');
    try {
      writeFileSync(fd, JSON.stringify(value, null, 2) + '\n', 'utf8');
      fsyncSync(fd);
    } finally { closeSync(fd); }
    renameSync(temporary, path);
  } finally { rmSync(temporary, {force: true}); }
}

export function verifyProductionMp3(file: string) {
  const bytes = statSync(file).size;
  if (!bytes) throw new Error('Empty MP3');
  const {streams, format} = JSON.parse(execFileSync('ffprobe', [
    '-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=codec_name:format=format_name,duration',
    '-of', 'json', file,
  ], {encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']}));
  const duration = Number(format?.duration);
  if (streams?.length !== 1 || streams[0].codec_name !== 'mp3' || format?.format_name !== 'mp3' ||
    !Number.isFinite(duration) || duration <= 0) throw new Error('Invalid MP3 format or duration');
  const decoded = spawnSync('ffmpeg', ['-hide_banner', '-xerror', '-i', file,
    '-map', '0:a:0', '-af', 'volumedetect', '-f', 'null', '-'], {encoding: 'utf8', stdio: 'pipe'});
  if (decoded.error) throw decoded.error;
  if (decoded.status !== 0) throw new Error('MP3 decoding failed');
  const peakDb = Number(decoded.stderr.match(/max_volume:\s*(-?[\d.]+) dB/)?.[1]);
  const meanDb = Number(decoded.stderr.match(/mean_volume:\s*(-?[\d.]+) dB/)?.[1]);
  if (!Number.isFinite(peakDb) || !Number.isFinite(meanDb) || peakDb <= -50) throw new Error('MP3 has no usable signal');
  return {bytes, duration, peakDb, meanDb, sha256: createHash('sha256').update(readFileSync(file)).digest('hex')};
}

export interface StagedRecording {
  readonly id: string;
  readonly locale: string;
  readonly text: string;
  readonly voice: string;
  readonly pronunciation: string;
  readonly bytes: number;
  readonly duration: number;
  readonly sha256: string;
}

export function readStagedRecording(folder: string, job: AudioProductionJob) {
  const mp3 = join(folder, job.id, 'audio.mp3');
  const receipt = join(folder, job.id, 'receipt.json');
  if (!existsSync(mp3) || !existsSync(receipt)) return undefined;
  const record = JSON.parse(readFileSync(receipt, 'utf8')) as StagedRecording;
  if (record.id !== job.id ||
    audioProductionId(record.locale, record.text, record.voice, record.pronunciation) !== job.id ||
    record.sha256 !== createHash('sha256').update(readFileSync(mp3)).digest('hex')) {
    throw new Error(`Recording or receipt changed: ${job.id}`);
  }
  return {mp3, record};
}

export function withProductionLock<T>(folder: string, work: () => Promise<T>) {
  mkdirSync(folder, {recursive: true});
  const lock = resolve(folder, '.production.lock');
  const fd = openSync(lock, 'wx');
  writeFileSync(fd, String(process.pid), 'utf8');
  closeSync(fd);
  return Promise.resolve().then(work).finally(() => rmSync(lock));
}

export async function produceAudio(jobs: readonly AudioProductionJob[], folder: string, provider: AudioSynthesizer, limit: number) {
  return withProductionLock(folder, async () => {
    let generated = 0;
    let skipped = 0;
    const failures: string[] = [];
    for (const job of jobs) {
      if (job.status === 'available' || readStagedRecording(folder, job)) {
        skipped++;
        continue;
      }
      if (generated + failures.length >= limit) break;
      const target = join(folder, job.id);
      const temporary = join(folder, '.' + job.id + '.' + randomUUID());
      const wav = join(temporary, 'input.wav');
      const mp3 = join(temporary, 'audio.mp3');
      try {
        mkdirSync(temporary);
        await provider(job, wav);
        optimizeAudioWithFfmpeg(wav, mp3);
        const {id, locale, text, voice, pronunciation} = job;
        const record: StagedRecording = {id, locale, text, voice, pronunciation, ...verifyProductionMp3(mp3)};
        rmSync(wav);
        writeJsonAtomic(join(temporary, 'receipt.json'), record);
        renameSync(temporary, target);
        generated++;
      } catch (error) {
        const quota = classifyProductionQuota(error);
        if (quota) return {generated, skipped, failures, quota: {kind: quota.kind, retryAfter: quota.retryAfter}};
        if (isNonRetryableAuthError(error)) throw new Error('Provider authorization failed');
        failures.push(job.id);
      } finally {
        for (const file of [wav, mp3, join(temporary, 'receipt.json')]) rmSync(file, {force: true});
        if (existsSync(temporary)) rmdirSync(temporary);
      }
    }
    return {generated, skipped, failures};
  });
}

/** A failed publication can leave an unreferenced complete file. It can be reused byte for byte. */
export function stagePublicFile(file: string, destination: string, record: StagedRecording) {
  if (existsSync(destination)) {
    if (verifyProductionMp3(destination).sha256 !== record.sha256) throw new Error(`Refusing to overwrite ${destination}`);
    return;
  }
  mkdirSync(dirname(destination), {recursive: true});
  const temporary = destination + '.' + randomUUID() + '.tmp';
  try {
    copyFileSync(file, temporary, constants.COPYFILE_EXCL);
    // Link only a complete file. The exclusive link also protects concurrent publishers.
    linkSync(temporary, destination);
  } finally { rmSync(temporary, {force: true}); }
}

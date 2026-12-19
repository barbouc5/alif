import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { discoverDefaultCurricula } from '../src/curriculum/curriculumDiscovery';
import { resolveCurriculumResources } from '../src/curriculum/curriculumResourceLoader';
import { validateCurriculum } from '../src/curriculum/curriculumValidator';
import { availableUiLocales, localizedAudioText, messageParameters } from '../src/curriculum/localization';
import { resolveNumbersInstanceConfig } from '../src/curriculum/numbersConfig';
import { getToolContentCompatibility, resolveActivityResourceSetId, resolveResourceSet } from '../src/curriculum/pedagogicalResources';
import { normalizeActivityToolBinding } from '../src/curriculum/toolRegistry';
import companion from '../src/curriculum/resources/instructions/fr/companion.json';
import { buildArabicNumberAudioKey, createAudioCatalog, isValidStaticAudioPath, type AudioResource } from '../src/utils/audioCatalog';
import { buildPedagogicalAudioInventory, normalizeAudioText, resolveManifestEntryPath, type AudioManifest, type AudioManifestEntry } from '../src/utils/audioInventory';

export type AudioKind = 'letter' | 'syllable' | 'word' | 'number' | 'sentence' | 'instruction' |
  'encouragement' | 'success' | 'failure' | 'hint' | 'information';

export interface AudioUsage {
  readonly key: string;
  readonly source: string;
  readonly activity?: string;
  readonly level?: string;
  readonly priority: number;
  readonly numericValue?: number;
}

interface Demand extends AudioUsage {
  locale: string;
  text: string;
  kind: AudioKind;
  pronunciation: string;
  voice: string;
  file?: string;
  recordedId?: string;
  replaceFile?: boolean;
}

export interface AudioProductionJob {
  id: string;
  locale: string;
  text: string;
  kind: AudioKind;
  kinds: AudioKind[];
  pronunciation: string;
  voice: string;
  priority: number;
  usages: AudioUsage[];
  files: string[];
  previousFiles: string[];
  status: 'available' | 'missing' | 'changed';
}

export function audioProductionId(locale: string, text: string, voice: string, pronunciation: string) {
  const identity = JSON.stringify([locale, normalizeAudioText(text), voice, pronunciation]);
  return 'tts_' + createHash('sha256').update(identity).digest('hex');
}

export function groupAudioDemands(demands: readonly Demand[]): AudioProductionJob[] {
  const groups = new Map<string, AudioProductionJob>();
  for (const {locale, voice, text, pronunciation, kind, file, recordedId, replaceFile, ...usage} of demands) {
    const id = audioProductionId(locale, text, voice, pronunciation);
    let job = groups.get(id);
    if (!job) {
      job = {
        id, locale, voice, text: normalizeAudioText(text), pronunciation, kind, kinds: [],
        priority: usage.priority, usages: [], files: [], previousFiles: [], status: 'missing',
      };
      groups.set(id, job);
    }
    if (!job.kinds.includes(kind)) job.kinds.push(kind);
    if (!job.usages.some((item) => item.key === usage.key && item.source === usage.source &&
      item.level === usage.level && item.activity === usage.activity)) job.usages.push(usage);
    job.priority = Math.min(job.priority, usage.priority);
    if (file) {
      const files = replaceFile || (recordedId && recordedId !== id) ? job.previousFiles : job.files;
      if (!files.includes(file)) files.push(file);
    }
  }
  return [...groups.values()].map((job): AudioProductionJob => ({
    ...job, status: job.files.length > 0 ? 'available' : job.previousFiles.length > 0 ? 'changed' : 'missing',
  })).sort((a, b) => a.priority - b.priority || a.locale.localeCompare(b.locale) ||
    a.usages[0].key.localeCompare(b.usages[0].key) || a.id.localeCompare(b.id));
}

const readManifest = () => JSON.parse(readFileSync('public/audio/manifest.json', 'utf8')) as AudioManifest;
const compatibility = /^(lexical-explorer|qcm-recognition|tile-assembly|pair-matching|sequence-ordering|writing-slate|creative-canvas|number-explorer|pronunciation-studio)$/;
const productionFile = /\/(tts_[a-f0-9]{64})\.mp3$/;
export const STATIC_ARABIC_PIPER_VOICE = 'ar_JO-clartts-medium';
const targetVoices: Record<string, string> = {
  ar: STATIC_ARABIC_PIPER_VOICE, fr: 'fr-FR-YvetteNeural', en: 'en_US-ljspeech-medium',
};

function availableFile(path: string | undefined | null) {
  if (!path || !isValidStaticAudioPath(path)) return undefined;
  const file = resolve('public', path);
  return existsSync(file) && statSync(file).isFile() && statSync(file).size > 0 ? path : undefined;
}

const historicalTools: Record<string, string[]> = {
  ARABIC_LETTERS: ['lexical-explorer', 'qcm-recognition', 'sequence-ordering', 'writing-slate', 'pronunciation-studio'],
  WORD_CHALLENGES: ['tile-assembly', 'pair-matching'],
  TREASURE_STICKERS: ['pair-matching'],
  SLATE_WORDS_BANK: ['writing-slate'],
  ANIMAL_DRAWING_BANK: ['creative-canvas'],
};

const activeFeedback: Record<string, {kind: AudioKind; tool: string}> = {
  'feedback.numberListenCorrect': {kind: 'success', tool: 'number-explorer'},
  'feedback.numberListenWrong': {kind: 'failure', tool: 'number-explorer'},
  'feedback.numberCountCorrect': {kind: 'success', tool: 'number-explorer'},
  'feedback.numberCountWrong': {kind: 'failure', tool: 'number-explorer'},
};

const companionCaption = /^resources\.companion\.(?:fallback\.(?:instructionFr|hintFr)|practiceInstructions\..+|profiles\..+\.(?:instructionFr|hintFr))$/;
const configuredInstruction = /^(?:curricula\..*\.instructionFr|legacy\.shared\.(takeTime|syllableInstruction|wholeWord|wholeSentence))$/;
export const localeForProduction = (id: string) => availableUiLocales.find((locale) => locale.id === id);

export function canReplaceArabicVoice(previous: string | undefined, next?: string) {
  const normalized = previous?.trim().toLowerCase();
  return Boolean(normalized && !['kore', 'unknown'].includes(normalized) && normalized !== next?.toLowerCase());
}

export function collectProductionInventory(voices: Readonly<Record<string, string>> = {},
  replaceArabicKeys: ReadonlySet<string> = new Set()) {
  const manifest = readManifest();
  const mainCatalog = createAudioCatalog(manifest);
  const discovery = discoverDefaultCurricula();
  if (discovery.issues.length) throw new Error(discovery.issues.map((issue) => issue.code).join(', '));
  const activities: Array<AudioUsage & {tool: string; mode: string}> = [];
  const demands: Demand[] = [];
  const selectedVoice = (locale: string) => voices[locale] ?? targetVoices[locale] ?? 'unassigned';
  const addArabic = (key: string, text: string, kind: AudioKind, usage: Omit<AudioUsage, 'key'>,
    entry?: AudioManifestEntry, bundledNumber?: AudioResource | null) => {
    const file = availableFile(bundledNumber?.path ?? resolveManifestEntryPath(entry));
    const recordedId = file?.match(productionFile)?.[1];
    const target = selectedVoice('ar');
    const replaceFile = Boolean(file && !bundledNumber && replaceArabicKeys.has(key) &&
      canReplaceArabicVoice(entry?.voice, target));
    const voice = bundledNumber?.voiceId ?? (replaceFile ? target : entry?.voice || target);
    const pronunciation = kind === 'letter' ? 'letter-name' : kind === 'syllable' ? 'syllable' :
      kind === 'sentence' ? 'connected-speech' : kind === 'number' ? 'cardinal' : 'standard';
    demands.push({ ...usage, key, locale: 'ar', text, kind, pronunciation, voice, file, recordedId, replaceFile });
  };

  for (const raw of Object.values(discovery.sources)) {
    const result = validateCurriculum(raw);
    if (!result.valid) throw new Error(result.issues.map((issue) => issue.path).join(', '));
    const {curriculum} = result;
    const resources = resolveCurriculumResources(curriculum, manifest);
    const level = curriculum.metadata.id;
    const priority = curriculum.metadata.status === 'coming-soon' ? 3 :
      /(?:^|-)(?:poc|experimental)(?:-|$)/i.test(curriculum.metadata.programId ?? '') ? 2 : 1;
    for (const activity of curriculum.activities.filter(({enabled}) => enabled)) {
      const binding = normalizeActivityToolBinding(activity);
      if (!binding.valid) continue;
      const {toolId: tool, mode} = binding;
      const usage = {source: `curriculum:${level}`, level, activity: activity.id, priority};
      activities.push({...usage, key: '', tool, mode});
      if (tool === 'number-explorer') {
        const numbers = resolveNumbersInstanceConfig(curriculum, activity.id, mainCatalog, resources);
        if (!numbers.ok) throw new Error(`${level}/${activity.id}: ${numbers.code}`);
        for (const item of new Map(numbers.config.difficulties.flatMap(({numbers}) =>
          numbers.map((item) => [item.value, item]))).values()) {
          const key = buildArabicNumberAudioKey(item.value);
          addArabic(key, item.arabicName, 'number', {...usage, numericValue: item.value},
            manifest.entries[key], item.value <= 20 ? mainCatalog.resolveNumber(item.value) : undefined);
        }
        continue;
      }
      const setId = resolveActivityResourceSetId(activity);
      const definition = curriculum.resourceSets?.find(({id}) => id === setId);
      const toolContent = getToolContentCompatibility(tool, mode);
      if (!definition || !toolContent?.implemented) continue;
      // Resolve what is needed, including items excluded solely because audio is missing.
      const pool = resolveResourceSet({...definition, requireAudio: false}, resources,
        curriculum.metadata.languageId, {includeAdditionalWords: true});
      for (const item of pool.items) {
        if (item.contentType === 'text' || item.contentType === 'number' ||
          !toolContent.supportedContentTypes.includes(item.contentType) || !item.audioKeys.length) continue;
        const key = item.audioKeys.find((key) => availableFile(resolveManifestEntryPath(resources.effectiveManifest?.entries[key]))) ??
          item.audioKeys[0];
        // Some displayed letter forms are deliberately silent and do not declare a spoken text.
        addArabic(key, item.vocalizedText || item.text, item.contentType, {...usage, source: `resource:${item.id}`},
          resources.effectiveManifest?.entries[key]);
      }
    }
  }

  const legacy = buildPedagogicalAudioInventory();
  for (const item of legacy.filter(({lang}) => lang === 'ar')) {
    const kind = item.type === 'vowel' ? 'syllable' : item.type as 'letter' | 'word';
    for (const source of item.sources) {
      const tools = historicalTools[source.split('.')[0]];
      const users = activities.filter(({tool, priority}) => priority === 1 && tools?.includes(tool));
      for (const usage of users.length ? users : [{priority: 2}]) {
        addArabic(item.key, item.text, kind, {...usage, source}, manifest.entries[item.key]);
      }
    }
  }

  for (const locale of availableUiLocales) {
    const recordingsByCaption = new Map(Object.entries(locale.audio).flatMap(([key, path]) => {
      const caption = localizedAudioText(locale, key);
      const file = availableFile(path);
      return caption && file ? [[normalizeAudioText(caption), {key, file}] as const] : [];
    }));
    const captions = new Set([...Object.keys(locale.audio), ...Object.keys(locale.messages).filter((key) =>
      key.startsWith('audio.') || key.startsWith('feedback.spoken.') || key in activeFeedback)
      .map((key) => key.startsWith('audio.') ? key.slice(6) : key), ...Object.keys(locale.heritage).filter((key) =>
      companionCaption.test(key) || configuredInstruction.test(key))]);
    for (const key of captions) {
      const text = localizedAudioText(locale, key);
      if (!text || messageParameters(text).length) continue;
      const phrase = legacy.find((item) => item.key === `fr:${key}`);
      const profileId = key.startsWith('resources.companion.profiles.') ? key.split('.')[3] : undefined;
      const tool = profileId?.split('/')[0] ?? activeFeedback[key]?.tool ??
        Object.entries(companion.profiles).find(([, profile]) =>
          'instructionAudio' in profile && profile.instructionAudio === key)?.[0].split('/')[0];
      const explicitKind = key.startsWith('feedback.spoken.') ? key.split('.')[2] as AudioKind : undefined;
      const kind = activeFeedback[key]?.kind ?? explicitKind ??
        (phrase?.type === 'instruction' || /instruction|inst_/i.test(key) || configuredInstruction.test(key) ? 'instruction' :
        key.endsWith('hintFr') ? 'hint' : key === 'retry_rtl' || key === 'retry_draw_first' ? 'information' :
        key.startsWith('retry_') ? 'failure' : ['enc_game_complete', 'enc_vocal_success', 'enc_draw_success'].includes(key) ?
          'success' : 'encouragement');
      const existing = recordingsByCaption.get(normalizeAudioText(text));
      const ownFile = availableFile(locale.audio[key]);
      const file = ownFile ?? existing?.file;
      const audioKey = ownFile ? key : existing?.key ?? key;
      const recordedId = file?.match(productionFile)?.[1];
      const voice = recordedId ? (ownFile && voices[locale.id]) || locale.audioVoices?.[audioKey] || selectedVoice(locale.id) :
        file && locale.id === 'fr' ? manifest.entries[`fr:${audioKey}`]?.voice ?? targetVoices.fr : selectedVoice(locale.id);
      const users = tool && compatibility.test(tool) ? activities.filter((activity) => activity.tool === tool) : [];
      const refs = users.length ? users : [{priority: 2}];
      for (const {level, activity, priority} of refs as AudioUsage[]) {
        demands.push({
          locale: locale.id, key, source: `locale:${key}`, level, activity, priority, text, kind, voice,
          pronunciation: 'standard', file, recordedId,
        });
      }
    }
  }
  const jobs = groupAudioDemands(demands);
  return { demands: demands.length, jobs };
}

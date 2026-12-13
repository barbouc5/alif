import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  availableUiLocales, defaultUiLocale, localizedAudioText, messageParameters, readUiLocale, uiLocaleSources,
} from '../src/curriculum/localization';
import application from '../src/config/application.json';
import { audioProductionId } from './audioProductionInventory';

function assertUniqueKeys(source: string, path: string) {
  const scopes: Set<string>[] = [];
  // A valid JSON string followed by a colon is an object property. Tokens inside strings stay opaque.
  for (const match of source.matchAll(/"(?:[^"\\]|\\.)*"|[{}]/g)) {
    const token = match[0];
    if (token === '{') scopes.push(new Set());
    else if (token === '}') scopes.pop();
    else if (/^\s*:/.test(source.slice(match.index + token.length))) {
      const key = JSON.parse(token) as string;
      const scope = scopes.at(-1)!;
      assert(!scope.has(key), `${path}: duplicate key ${key}`);
      scope.add(key);
    }
  }
}

assert(availableUiLocales.some((locale) => locale.id === application.uiLanguageId), 'Default UI locale missing');
const english = availableUiLocales.find(({ id }) => id === 'en');
assert(english, 'English release locale missing');
const curricula = new Map<string, unknown>();
function checkCurriculumReference(key: string) {
  const [, level, section, identifier] = key.split('.');
  if (!identifier || !['activities', 'themes', 'learningPaths', 'competencies'].includes(section)) return;
  if (!curricula.has(level)) {
    assert(/^[1-8]P$/.test(level), `Invalid curriculum level: ${key}`);
    curricula.set(level, JSON.parse(readFileSync(
      resolve('src/curriculum/levels', level.toLowerCase(), 'curriculum.json'), 'utf8')));
  }
  const document = curricula.get(level) as Record<string, { id: string }[]>;
  assert(document[section]?.some(({ id }) => id === identifier), `Unknown curriculum reference: ${key}`);
}

for (const [path, value] of Object.entries(uiLocaleSources)) {
  const id = path.split('/').at(-2)!;
  const locale = readUiLocale(value, id);
  assert(locale, `${path}: invalid metadata, catalog or audio path`);
  const filename = resolve('src/curriculum', path);
  const source = readFileSync(filename, 'utf8');
  JSON.parse(source);
  assertUniqueKeys(source, path);
  for (const name of ['messages', 'heritage', 'vocabulary'] as const) {
    const entries: [string, string][] = Object.entries(locale[name]);
    for (const [key, text] of entries) {
      assert(! /▁|<unk>/.test(text), `${id}/${name}/${key}: unresolved translation artifact`);
      if (name === 'heritage' && key.startsWith('curricula.')) checkCurriculumReference(key);
      const ref: string | undefined = defaultUiLocale[name][key];
      if (ref !== undefined) {
        assert.deepEqual(messageParameters(text), messageParameters(ref), `${id}/${name}/${key}: mismatched parameters`);
      }
    }
    if (id === 'en') {
      for (const key of Object.keys(defaultUiLocale[name])) {
        assert(locale[name][key], `Missing ${id}/${name}/${key}`);
      }
    }
  }
  for (const [key, asset] of Object.entries(locale.audio)) {
    const caption = localizedAudioText(locale, key);
    assert(caption && messageParameters(caption).length === 0, `${id}: missing or variable caption for ${key}`);
    assert(asset.startsWith(`audio/${id}/`), `${id}: wrong language in audio path for ${key}`);
    if (asset.startsWith(`audio/${id}/production/`)) {
      const voice = locale.audioVoices?.[key];
      assert(voice && asset === `audio/${id}/production/${audioProductionId(id, caption, voice, 'standard')}.mp3`,
        `${id}: audio needs a new recording for ${key}`);
    }
    assert(statSync(resolve('public', asset)).size > 0, `${id}: audio file missing for ${key}`);
  }
}
const audioCounts = availableUiLocales.map(({id, audio}) =>
  `${id}: ${new Set(Object.values(audio)).size} MP3 / ${Object.keys(audio).length} references`);
console.log(`[AlifI18n] ${Object.keys(defaultUiLocale.messages).length} interface and speech keys; ${Object.keys(defaultUiLocale.heritage).length} historical presentation entries; ${Object.keys(defaultUiLocale.vocabulary).length} lexical IDs; ${audioCounts.join('; ')}.`);

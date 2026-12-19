import application from '../config/application.json';
import { buildLexicalId } from '../utils/lexicalCatalog';
import frenchReference from './locales/fr/locale.json';

export type MessageValues = Readonly<Record<string, unknown>>;
export type MessageCatalog = Readonly<Record<string, string>>;
export interface UiLocale {
  readonly id: string;
  readonly name: string;
  readonly direction: 'ltr' | 'rtl';
  readonly formatLocale: string;
  readonly messages: MessageCatalog;
  readonly heritage: MessageCatalog;
  readonly vocabulary: MessageCatalog;
  readonly audio: MessageCatalog;
  readonly audioVoices?: MessageCatalog;
  /** Recorded captions without a UI translation (e.g. French annual hints). */
  readonly audioCaptions?: MessageCatalog;
}

const empty: MessageCatalog = Object.freeze({});
const fallbackLocale: UiLocale = {
  id: application.uiLanguageId, name: 'Français', direction: 'ltr', formatLocale: 'fr-CH',
  messages: empty, heritage: empty, vocabulary: empty, audio: empty,
};

const localePattern = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;
const parameters = /\{([a-zA-Z0-9_]+)\}/g;
const validMap = (value: unknown): value is MessageCatalog => value !== null &&
  typeof value === 'object' && !Array.isArray(value) &&
  Object.entries(value).every(([key, text]) =>
    key.length > 0 && typeof text === 'string' && text.trim().length > 0);

export function readUiLocale(raw: unknown, folder: string): UiLocale | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const { id, name, direction, formatLocale, messages, heritage = {}, vocabulary = {}, audio = {}, audioVoices = {}, audioCaptions = {} } = raw as Record<string, unknown>;
  if (id !== folder || typeof id !== 'string' || !localePattern.test(id) ||
      typeof name !== 'string' || !name.trim() ||
      (direction !== 'ltr' && direction !== 'rtl') ||
      typeof formatLocale !== 'string' || !localePattern.test(formatLocale) ||
      !validMap(messages) || !validMap(heritage) || !validMap(vocabulary) ||
      !validMap(audio) || !validMap(audioVoices) || !Object.keys(audioVoices).every((key) => Object.hasOwn(audio, key)) ||
      !validMap(audioCaptions) || !Object.keys(audioCaptions).every(key =>
        Object.hasOwn(audio, key) && !messages[key] && !messages[`audio.${key}`] && !heritage[key]) ||
      !Object.values(audio).every((path) => /^audio\/[a-zA-Z0-9/_-]+\.mp3$/.test(path))) return null;
  return { id, name, direction, formatLocale, messages, heritage, vocabulary, audio, audioVoices, audioCaptions };
}

function discoverUiLocales(): Record<string, unknown> {
  if (import.meta.env) {
    return import.meta.glob('./locales/*/locale.json', { eager: true, import: 'default' });
  }
  const fs = typeof process !== 'undefined' && process.getBuiltinModule?.('node:fs');
  if (!fs) return {};
  const folder = new URL('./locales/', import.meta.url);
  try {
    return Object.fromEntries(fs.readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
      if (!entry.isDirectory() || !localePattern.test(entry.name)) return [];
      const name = `./locales/${entry.name}/locale.json`;
      try { return [[name, JSON.parse(fs.readFileSync(new URL(name, import.meta.url), 'utf8'))]]; }
      catch { return [[name, null]]; }
    }));
  } catch {
    return {};
  }
}

export const uiLocaleSources = discoverUiLocales();
export const availableUiLocales = Object.entries(uiLocaleSources)
  .flatMap(([path, value]) => readUiLocale(value, path.split('/').at(-2)!) ?? [])
  .sort((a, b) => a.id === application.uiLanguageId ? -1 :
    b.id === application.uiLanguageId ? 1 : a.name.localeCompare(b.name));

export const defaultUiLocale = availableUiLocales.find(({ id }) => id === application.uiLanguageId) ??
  readUiLocale(frenchReference, 'fr') ?? fallbackLocale;
export const resolveUiLocale = (id?: string | null) => availableUiLocales.find((locale) => locale.id === id) ?? defaultUiLocale;

const normalize = (value: string) => value.normalize('NFC').replace(/\s+/g, ' ').trim();
const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const messageParameters = (text: string) => [...text.matchAll(parameters)].map((match) => match[1]).sort();

export function localizedAudioText(locale: UiLocale, id: string) {
  return locale.messages[`audio.${id}`] ?? locale.messages[id] ?? locale.heritage[id] ?? locale.audioCaptions?.[id];
}

export function localAudioForCaption(locale: UiLocale, caption: string, preferred?: string) {
  const expected = normalize(caption);
  const matches = (id: string) => {
    const text = localizedAudioText(locale, id);
    return text !== undefined && normalize(text) === expected;
  };
  if (preferred && locale.audio[preferred] && matches(preferred)) return locale.audio[preferred];
  const key = Object.keys(locale.audio).find(matches);
  return key ? locale.audio[key] : undefined;
}

export function interpolateMessage(text: string, values: MessageValues = {}) {
  return text.replace(parameters, (whole, key: string) => Object.hasOwn(values, key) ? String(values[key] ?? '') : whole);
}

/** Translate historical presentation fields without mutating or duplicating a curriculum. */
export function createUiTranslator(locale: UiLocale, reference = defaultUiLocale) {
  const direct = new Map<string, string>();
  const patterns: { regex: RegExp; keys: string[]; text: string }[] = [];
  if (locale.id !== reference.id) {
    for (const source of [reference.heritage, reference.messages]) {
      for (const [key, french] of Object.entries(source)) {
        const translated = locale.heritage[key] ?? locale.messages[key];
        if (!translated || translated === french) continue;
        const text = normalize(french).replace(/\{\{(\w+)\}\}/g, '{$1}');
        const matches = [...text.matchAll(parameters)];
        if (!matches.length) {
          direct.set(text, translated);
          continue;
        }
        let anchor = '';
        let regex = '^';
        let end = 0;
        for (const match of matches) {
          const chunk = text.slice(end, match.index);
          anchor += chunk;
          regex += escapeRegex(chunk) + '(.+?)';
          end = match.index + match[0].length;
        }
        anchor += text.slice(end);
        if (!/\p{L}{2}/u.test(anchor)) continue;
        regex += escapeRegex(text.slice(end)) + '$';
        patterns.push({ regex: new RegExp(regex), keys: matches.map((match) => match[1]), text: translated });
      }
    }
  }

  const legacy = <T extends string | null | undefined>(input: T): T => {
    if (typeof input !== 'string' || locale.id === reference.id || !/[a-zÀ-ÿ]/i.test(input)) return input;
    const trimmed = normalize(input);
    const output = direct.get(trimmed);
    if (output) return output as T;
    for (const pattern of patterns) {
      const match = pattern.regex.exec(trimmed);
      if (match) {
        return interpolateMessage(pattern.text, Object.fromEntries(pattern.keys.map((key, index) =>
          [key, direct.get(normalize(match[index + 1])) ?? match[index + 1]]))) as T;
      }
    }
    const sections = input.split(/( · | — )/g);
    if (sections.length > 1) {
      return sections.map((part, index) => index % 2 ? part : legacy(part)).join('') as T;
    }
    return input;
  };

  return {
    t: (key: string, values?: MessageValues, fallback?: string) =>
      interpolateMessage(locale.messages[key] ?? reference.messages[key] ?? fallback ?? '',
        values && Object.fromEntries(Object.entries(values).map(([name, value]) =>
          [name, typeof value === 'string' ? legacy(value) : value]))),
    heritage: (key: string, fallback: string) =>
      locale.id !== reference.id && reference.heritage[key] === fallback
        ? locale.heritage[key] ?? legacy(fallback) : legacy(fallback),
    legacy,
    word: (arabic: string, fallback: string) =>
      locale.id === reference.id ? fallback : locale.vocabulary[buildLexicalId(arabic)] ?? legacy(fallback),
    audio: (id: string) => locale.audio[id],
    audioKeyForText: (referenceText: string) => Object.keys(locale.audio).find((id) =>
      localizedAudioText(reference, id) === referenceText),
    number: (value: number, options?: Intl.NumberFormatOptions) =>
      new Intl.NumberFormat(locale.formatLocale, options).format(value),
    plural: (key: string, count: number, values?: MessageValues) => {
      const rule = new Intl.PluralRules(locale.formatLocale).select(count);
      return interpolateMessage(locale.messages[`${key}.${rule}`] ?? locale.messages[`${key}.other`] ??
        reference.messages[`${key}.${rule}`] ?? reference.messages[`${key}.other`] ?? '', { ...values, count });
    },
  };
}

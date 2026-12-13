import assert from 'node:assert/strict';
import test from 'node:test';
import { createProgressSession } from '../src/context/progressSession';
import { createDefaultStoredProgressV2, PROGRESS_STORAGE_KEY_V2 } from '../src/context/progressStorage';
import { curriculumManager } from '../src/curriculum/curriculumRegistry';
import { createUiTranslator, defaultUiLocale, readUiLocale, resolveUiLocale } from '../src/curriculum/localization';

test('defaults, stable keys, interpolation, lexical fallback and independent speech catalogs', () => {
  assert.equal(resolveUiLocale().id, 'fr');
  assert.equal(resolveUiLocale('not-installed').id, 'fr');
  const french = createUiTranslator(defaultUiLocale);
  const english = createUiTranslator(resolveUiLocale('en'));
  assert.equal(french.t('actions.listen'), 'Écouter');
  assert.equal(english.t('actions.listen'), 'Listen');
  assert.equal(english.t('feedback.vocalIncorrect', { letter: 'Alif' }), 'Try again! That wasn’t “Alif”.');
  assert.equal(english.t('unknown.key', undefined, 'Texte de référence'), 'Texte de référence');
  assert.equal(english.legacy('Bravo ! +3 étoiles gagnées.'), 'Well done! You earned 3 stars.');
  assert.equal(english.plural('progress.stars', 1), '1 star');
  assert.equal(english.plural('progress.stars', 2), '2 stars');
  assert.equal(english.word('كِتَابٌ', 'Livre'), 'Book');
  assert.equal(english.word('عَرَبِيَّةٌ', 'Traduction dynamique sans équivalent'), 'Traduction dynamique sans équivalent');
  assert.match(english.audio('enc_vocal_success')!, /^audio\/en\/production\//);
  assert.match(french.audio('enc_vocal_success')!, /^audio\/fr\//);
});

test('the JSON contract supports another locale without a core change', () => {
  const fixture = readUiLocale({
    id: 'es', name: 'Español', direction: 'ltr', formatLocale: 'es-ES',
    messages: { 'actions.listen': 'Escuchar' },
    heritage: { 'curricula.1P.activities.alphabet.labelFr': 'Abecedario' },
  }, 'es');
  assert(fixture);
  const translator = createUiTranslator(fixture);
  assert.equal(translator.t('actions.listen'), 'Escuchar');
  assert.equal(translator.t('actions.retry'), 'Réessayer');
  assert.equal(translator.heritage('curricula.1P.activities.alphabet.labelFr', 'Abécédaire'), 'Abecedario');
  assert.equal(translator.heritage('curricula.1P.activities.alphabet.labelFr', 'Atelier local'), 'Atelier local');
  assert.equal(translator.audio('inst_calligraphy'), undefined);
  assert.equal(translator.audio('enc_vocal_success'), undefined);
  assert.equal(readUiLocale({ ...fixture, audio: { test: 'https://example.test/sample.mp3' } }, 'es'), null);
});

test('a persisted locale does not replace Arabic curricula, per-level progress, stars or audio preferences', async () => {
  const original = { ...createDefaultStoredProgressV2(), stars: 42, soundEnabled: false,
    supervisor: { text: false } };
  const values = new Map([[PROGRESS_STORAGE_KEY_V2, JSON.stringify(original)]]);
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
  };
  const open = () => createProgressSession(() => storage, curriculumManager, async (operation) => operation());
  const session = open();
  const before = session.getSnapshot().stored;
  session.update({ owner: before.resetId, update: (current) => ({ ...current, uiLocaleId: 'en' }) });
  assert.equal(session.getSnapshot().stored.uiLocaleId, 'en');
  assert.equal(await session.flush(), true);
  const restored = open().getSnapshot().stored;
  assert.deepEqual(restored, { ...before, uiLocaleId: 'en' });
  assert.equal(curriculumManager.getActiveCurriculum().metadata.languageId ?? 'ar', 'ar');
});

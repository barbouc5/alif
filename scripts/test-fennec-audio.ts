import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createUiTranslator, localizedAudioText, localAudioForCaption, readUiLocale, resolveUiLocale } from '../src/curriculum/localization';
import { audioProductionId, collectProductionInventory } from './audioProductionInventory';

const fr = resolveUiLocale('fr');
const en = resolveUiLocale('en');
const audit = 'docs/fennec-audio-audit-01';
const approved = readFileSync(`${audit}/FENNEC-MISSING-AUDIO-INVENTORY.md`, 'utf8').split(/\r?\n/)
  .filter(row => /^\| [12] \|/.test(row)).map(row => row.split(' | ')[3]);

test('les 467 MP3 de FIX-02 restent identiques', () => {
  const lines = readFileSync(`${audit}/preuves/MP3.csv`, 'utf8').trim().split(/\r?\n/).slice(1);
  assert.equal(lines.length, 467);
  for (const row of lines) {
    const fields = row.split(';');
    const sha = createHash('sha256').update(readFileSync('public/' + fields[0])).digest('hex');
    assert.equal(sha, fields.at(-4), fields[0]);
  }
});

test('chaque texte autorisé désigne sa propre piste statique et sa voix de production', () => {
  const { jobs } = collectProductionInventory();
  assert.equal(new Set(approved).size, 14);
  assert.equal(approved.filter(text => /\p{Script=Arabic}/u.test(text)).length, 7);
  for (const text of approved) {
    const key = createUiTranslator(fr).audioKeyForText(text);
    assert.ok(key, text);
    assert.equal(localizedAudioText(fr, key), text);
    const id = audioProductionId('fr', text, 'fr_FR-siwis-medium', 'standard');
    assert.equal(localAudioForCaption(fr, text), `audio/fr/production/${id}.mp3`);
    assert.equal(jobs.find(job => job.id === id)?.status, 'available');
    assert.equal(localAudioForCaption(en, text), undefined);
  }
  assert.equal(readUiLocale({ ...fr, audioCaptions: { orphan: 'Sans audio' } }, 'fr'), null);
});

test('les indices et consignes réellement configurés correspondent aux légendes', () => {
  const hints: string[] = [];
  function visit(value: unknown) {
    if (!value || typeof value !== 'object') return;
    for (const [key, item] of Object.entries(value)) {
      if (key === 'hintFr' && typeof item === 'string' && item.length <= 100) hints.push(item);
      else visit(item);
    }
  }
  for (let level = 1; level <= 8; level++) {
    const program = JSON.parse(readFileSync(`src/curriculum/levels/${level}p/curriculum.json`, 'utf8'));
    visit(program.annualPlan);
    if (level === 3) {
      const configured = program.activities.find((item: {id: string}) => item.id === 'lire-syllabe').params.instructionFr;
      assert.equal(createUiTranslator(fr).audioKeyForText(configured), 'config.3P.lire-syllabe.fr');
      assert.notEqual(localAudioForCaption(fr, configured), fr.audio['legacy.shared.syllableInstruction']);
    }
  }
  assert.deepEqual(hints.sort(), approved.slice(4, 12).sort());
  for (const hint of hints) assert.ok(localAudioForCaption(fr, hint));
});

test('aucun rapprochement par préfixe, score, langue ou état technique', () => {
  for (const text of ['Bravo ! +3 étoiles', 'Tu pourras', 'Commence à droite par ق.', 'Mode Local sélectionné',
    'Version révisée enregistrée.', 'Entraînement sur l’ardoise terminé.']) {
    assert.equal(localAudioForCaption(fr, text, 'annual.correct.fr'), undefined);
  }
  for (const text of ['New controlled letter!', 'Year ended', 'Well done! +2 stars']) {
    assert.equal(localAudioForCaption(en, text), undefined);
  }
  for (const locale of [fr, en]) {
    for (const key of ['enc_bravo_1', 'enc_bravo_2', 'enc_bravo_3', 'enc_game_complete', 'enc_draw_success',
      'enc_vocal_success', 'retry_1', 'retry_vocal_uncertain', 'feedback.numberCountCorrect', 'feedback.numberListenCorrect']) {
      const caption = localizedAudioText(locale, key);
      assert.ok(caption && !caption.includes('{'));
      assert.equal(localAudioForCaption(locale, caption, key), locale.audio[key]);
    }
  }
});

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import fixture from './fixtures/pedagogical-tools-4p/curriculum.json';
import level1p from '../src/curriculum/levels/1p/curriculum.json';
import level2p from '../src/curriculum/levels/2p/curriculum.json';
import { resolveCurriculumResources } from '../src/curriculum/curriculumResourceLoader';
import { validateCurriculum } from '../src/curriculum/curriculumValidator';
import { buildActivePedagogicalContext, resolvePedagogicalCompanion } from '../src/curriculum/tutorConsultationService';
import companion from '../src/curriculum/resources/instructions/fr/companion.json';
import { FRENCH_PHRASE_MAP } from '../src/data/frenchAudioPhrases';
import type { ActivePedagogicalExercise } from '../src/curriculum/tutorConsultationService';

function curriculum(raw: unknown) {
  const result = validateCurriculum(raw);
  assert.ok(result.valid, JSON.stringify(result.issues));
  return result.curriculum;
}

const first = curriculum(level1p);
const second = curriculum(level2p);
const experimental = curriculum(fixture);

function context(program: typeof first, activityId: string, exercise: ActivePedagogicalExercise = {}) {
  const current = buildActivePedagogicalContext(program, activityId, exercise);
  assert.ok(current, activityId);
  return current;
}

test('réutilise les consignes et indices des outils par liaison de registre et non par niveau ou identifiant historique', () => {
  for (const [legacy, custom] of [
    ['letter-hunt', 'audit-qcm-lettres'],
    ['word-builder', 'audit-word-builder'],
    ['calligraphy', 'audit-calligraphy'],
    ['numbers', 'audit-numbers-beginner'],
  ]) {
    const reference = resolvePedagogicalCompanion(context(first, legacy));
    assert.deepEqual(resolvePedagogicalCompanion(context(experimental, custom)), reference);
    assert.ok(reference.hintFr.length > 0);
  }
  const historic = resolvePedagogicalCompanion(context(first, 'letter-hunt'));
  const syllables = resolvePedagogicalCompanion(context(second, 'letter-hunt'));
  assert.equal(historic.instructionAudio, 'inst_letter_hunt');
  assert.match(syllables.hintFr, /petits signes/);
  assert.equal(syllables.instructionAudio, undefined);
});

test('privilégie la consigne courante et ne joue jamais l’audio d’un texte différent', () => {
  const source = context(first, 'letter-hunt');
  const exact = FRENCH_PHRASE_MAP.inst_letter_hunt.text;
  assert.equal(resolvePedagogicalCompanion({ ...source, instructionFr: exact }).instructionAudio, 'inst_letter_hunt');
  const updated = resolvePedagogicalCompanion({ ...source, difficultyId: 'nouveau-profil',
    resourceId: 'ba', instructionFr: 'Écoute la consigne de ce profil.' });
  assert.equal(updated.instructionFr, 'Écoute la consigne de ce profil.');
  assert.equal(updated.instructionAudio, undefined);
  const vocal = context(first, 'vocal', { instructionAudioBlocked: true });
  assert.equal(resolvePedagogicalCompanion(vocal).instructionFr, FRENCH_PHRASE_MAP.inst_vocal_test.text);
  assert.equal(resolvePedagogicalCompanion(vocal).instructionAudio, undefined);
});

test('adapte le texte au mode des nombres et à la dictée sans donner la réponse', () => {
  const numbers = context(first, 'numbers', { interaction: 'count', resourceId: 'num:16' });
  const count = resolvePedagogicalCompanion(numbers);
  const learn = resolvePedagogicalCompanion({ ...numbers, interaction: 'learn', resourceId: 'num:3' });
  assert.match(count.instructionFr, /^Compte les éléments/);
  assert.match(learn.instructionFr, /^Choisis un nombre/);
  assert.ok(!JSON.stringify(count).includes('16'));
  assert.equal(count.instructionAudio, undefined);
  const dictation = resolvePedagogicalCompanion(context(experimental, 'audit-dictee-mots', { instructionFr: 'Écoute puis écris.' }));
  assert.equal(dictation.instructionFr, 'Écoute puis écris.');
  assert.match(dictation.hintFr, /réécouter/);
});

test('affiche un encouragement à partir du résultat reçu, avec un retour neutre pour les activités non évaluées', () => {
  const source = context(first, 'letter-hunt');
  assert.equal(resolvePedagogicalCompanion(source).encouragementFr, undefined);
  assert.equal(resolvePedagogicalCompanion({ ...source, outcome: 'correct' }).encouragementFr, FRENCH_PHRASE_MAP.enc_bravo_1.text);
  assert.equal(resolvePedagogicalCompanion({ ...source, outcome: 'incorrect' }).encouragementFr, FRENCH_PHRASE_MAP.retry_1.text);
  const drawing = context(first, 'calligraphy', { outcome: 'practiced' });
  assert.equal(resolvePedagogicalCompanion(drawing).encouragementFr, companion.neutralEncouragementFr);
  for (const outcome of ['not-evaluated', 'uncertain', 'technical'] as const) {
    assert.equal(resolvePedagogicalCompanion({ ...source, outcome }).encouragementFr, companion.neutralEncouragementFr);
  }
  assert.equal(source.outcome, undefined);
});

test('les profils du POC renvoient à des MP3 existants et une activité inconnue bénéficie du repli textuel', () => {
  const manifest = JSON.parse(readFileSync('public/audio/manifest.json', 'utf8'));
  const { audioCatalog } = resolveCurriculumResources(first, manifest);
  for (const profile of Object.values(companion.profiles)) {
    if (!('instructionAudio' in profile) || !profile.instructionAudio) continue;
    const resource = audioCatalog.resolveFrench(profile.instructionAudio);
    assert.ok(resource?.path && existsSync(`public/${resource.path}`), profile.instructionAudio);
  }
  const base = context(first, 'calligraphy');
  const fallback = resolvePedagogicalCompanion({ ...base, mode: 'autre-variante' });
  assert.equal(fallback.instructionFr, companion.fallback.instructionFr);
  assert.equal(fallback.instructionAudio, undefined);
  assert.equal(buildActivePedagogicalContext(first, null, {}), null);
});

test('les 14 modes de la fixture disposent d’une réponse sûre, même sans ressource ni résultat', () => {
  for (const activity of experimental.activities) {
    const response = resolvePedagogicalCompanion(context(experimental, activity.id));
    assert.ok(response.instructionFr.trim(), activity.id);
    assert.ok(response.hintFr.trim(), activity.id);
    assert.equal(response.encouragementFr, undefined, activity.id);
  }
});

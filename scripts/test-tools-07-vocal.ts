import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import raw from './fixtures/tools-06-07-practice.fixture.json';
import { TestVocalView } from '../src/components/TestVocalView';
import { ProgressProvider } from '../src/context/ProgressContext';
import { resolveToolInstanceConfig, validateCurriculumActivitiesCompatibility } from '../src/curriculum/activityConfig';
import { CurriculumProvider } from '../src/curriculum/CurriculumContext';
import { createCurriculumManager } from '../src/curriculum/curriculumRegistry';
import { resolveCurriculumResources } from '../src/curriculum/curriculumResourceLoader';
import { validateCurriculum } from '../src/curriculum/curriculumValidator';
import { VOCAL_CRITERIA, type VocalContentType, type VocalTarget } from '../src/curriculum/languages/linguisticAdapter';
import { resolveCurriculumLearningPaths } from '../src/curriculum/learningPaths';
import type { ResolvedPracticeConfig } from '../src/curriculum/practiceConfig';
import { getVocalRecordingDuration } from '../src/curriculum/vocalDuration';
import type { AudioManifest } from '../src/utils/audioInventory';
import { FirebaseVocalEvaluationError } from '../src/utils/firebaseAiService';
import { assessVocalObservation, buildVocalObservationPrompt, parseVocalObservation } from '../src/utils/vocalAssessment';
import { startVocalCapture } from '../src/utils/vocalCapture';
import { evaluateVocalPractice, type VocalPracticeAccess } from '../src/utils/vocalPractice';

globalThis.fetch = async () => { throw new Error('Appel réseau interdit pendant la qualification vocale'); };
const curriculum = validateCurriculum(raw).curriculum!;
const manifest = JSON.parse(readFileSync('public/audio/manifest.json', 'utf8')) as AudioManifest;
const resources = resolveCurriculumResources(curriculum, manifest);
const ready = () => 'ready' as const;
const audio = { hasVoice: true, audio: new Blob([new Uint8Array(512)], { type: 'audio/wav' }) };
const word: VocalTarget = { contentType: 'word', text: 'أَسَدٌ', criterion: 'word-identity' };
const verdict = (status: 'correct' | 'incorrect' | 'uncertain') => ({
  status, modelUsed: 'mock', service: 'firebase-ai' as const,
});

test('Chaque cible du POC emploie son critère et transmet uniquement son audio temporaire et sa cible à un mock', async () => {
  const fixtures = [
    ['vocal-lettres', 'letter', /son isolé/],
    ['vocal-syllabes', 'syllable', /durée courte ou longue/],
    ['vocal-mots', 'word', /mot arabe entier/],
    ['vocal-phrases', 'sentence', /mots et leur ordre/],
  ] as const;
  const compatibility = validateCurriculumActivitiesCompatibility(curriculum, undefined, { resources });
  assert.deepEqual(compatibility.issues, []);
  for (const [id, type, rule] of fixtures) {
    const res = resolveToolInstanceConfig(curriculum, id, { resources, expectedMode: 'practice' });
    assert.ok(res.ok);
    const preset = (res.config as ResolvedPracticeConfig).difficulties[0];
    const item = preset.items[0];
    assert.equal(item.contentType, type);
    assert.equal(preset.evaluationCriterion, VOCAL_CRITERIA[type]);
    const target = { contentType: type, text: item.text, criterion: preset.evaluationCriterion };
    const prompt = buildVocalObservationPrompt(type);
    assert.match(prompt, rule);
    assert.match(prompt, /le champ heard en caractères arabes/);
    assert.ok(!prompt.includes(item.text), 'la cible ne doit pas être soufflée au fournisseur');
    const signal = new AbortController().signal;
    const result = await evaluateVocalPractice(audio, target, signal, ready, async (request) => {
      assert.ok('target' in request);
      assert.deepEqual(request.target, target);
      assert.equal(request.signal, signal);
      assert.equal(request.mimeType, 'audio/wav');
      assert.equal(request.audioBase64, btoa('\0'.repeat(512)));
      return verdict('correct');
    });
    assert.deepEqual(result, { status: 'correct' });
  }
});

test('Le contenu entendu détermine le verdict pour les quatre types de ressources', () => {
  const pairs = [
    ['letter', 'أ', 'أَلِف', 'correct'],
    ['letter', 'أ', 'بَاء', 'incorrect'],
    ['letter', 'ب', 'أَلِف', 'incorrect'],
    ['letter', 'ب', 'بَاء', 'correct'],
    ['letter', 'ت', 'ثَاء', 'incorrect'],
    ['letter', 'س', 'شِين', 'incorrect'],
    ['letter', 'ح', 'هَاء', 'incorrect'],
    ['letter', 'ب', 'أنا قلت باء', 'uncertain'],
    ['syllable', 'بَا', 'با', 'correct'],
    ['syllable', 'بَ', 'بُ', 'incorrect'],
    ['syllable', 'بَ', 'ب', 'uncertain'],
    ['syllable', 'بَا', 'بَ', 'incorrect'],
    ['word', 'أَسَدٌ', 'أَسَدْ', 'correct'],
    ['word', 'أَسَدٌ', 'قِطٌّ', 'incorrect'],
    ['sentence', 'هَذَا أَسَدٌ', 'هَذَا قِطٌّ', 'incorrect'],
    ['sentence', 'هَذَا أَسَدٌ', 'هذا أسد.', 'correct'],
  ] as const;
  for (const [contentType, text, heard, status] of pairs) {
    const target = { contentType, text, criterion: VOCAL_CRITERIA[contentType] };
    assert.deepEqual(assessVocalObservation({ quality: 'clear', heard, status: 'correct' }, target), { status },
      `${contentType} ${text} / ${heard}`);
  }
  const alphabet = JSON.parse(readFileSync('src/curriculum/resources/ar/alphabet.json', 'utf8')).letters;
  for (const letter of alphabet) {
    const target = { contentType: 'letter', text: letter.letter, criterion: 'letter-identity' } as const;
    assert.equal(assessVocalObservation({ quality: 'clear', heard: letter.letter }, target).status, 'correct', letter.id);
    assert.equal(assessVocalObservation({ quality: 'clear', heard: letter.arabicName }, target).status, 'correct', letter.id);
  }
});

test('Silence, bruit, réponse incomplète, verdict positif seul et JSON invalide sont non mesurables', async () => {
  const target = { contentType: 'letter', text: 'أ', criterion: 'letter-identity' } as const;
  assert.deepEqual(assessVocalObservation({ quality: 'no-speech', heard: '' }, target), { status: 'uncertain', reason: 'silence' });
  assert.deepEqual(assessVocalObservation({ quality: 'uncertain', heard: '' }, target), { status: 'uncertain' });
  for (const raw of ['{', 'null', '[]', '{"status":"correct"}', '{"quality":"clear","heard":""}',
    '{"quality":"clear","heard":3}', '{"quality":"uncertain","heard":"ألف"}']) {
    const assessment = assessVocalObservation(parseVocalObservation(raw), target);
    assert.deepEqual(assessment, { status: 'uncertain', reason: 'invalid-response' }, raw);
    assert.deepEqual(await evaluateVocalPractice(audio, target, new AbortController().signal, ready, async () => ({
      ...verdict('uncertain'), ...assessment,
    })), { status: 'technical', reason: 'invalid-response' });
  }
});

test('Rejet des exercices incompatibles, des critères croisés, des durées non entières et du contenu texte', () => {
  for (const mutate of [
    (doc: typeof raw) => { doc.activities.find((item) => item.id === 'vocal-mots')!.exerciseType = 'read-sentence'; },
    (doc: typeof raw) => { doc.activities.find((item) => item.id === 'vocal-mots')!.params!.evaluationCriterion = 'letter-identity'; },
    (doc: typeof raw) => { doc.activities.find((item) => item.id === 'vocal-mots')!.params!.maxRecordingMs = 12100; },
    (doc: typeof raw) => { doc.activities.find((item) => item.id === 'vocal-mots')!.params!.maxRecordingMs = 3100.5; },
    (doc: typeof raw) => { doc.resourceSets.find((item) => item.id === 'phrases-simples')!.contentType = 'text'; },
  ]) {
    const doc = structuredClone(raw);
    mutate(doc);
    const candidate = validateCurriculum(doc).curriculum!;
    const eligibility = validateCurriculumActivitiesCompatibility(candidate, undefined, {
      resources: resolveCurriculumResources(candidate, manifest),
    });
    assert.equal(eligibility.valid, false);
  }
});

test('Durées adaptées au type et à la longueur, plafond JSON et plafond moteur', () => {
  const time = (type: VocalContentType, length: number, cap = 12000) => getVocalRecordingDuration(type, length, cap);
  assert.equal(time('letter', 1), 3800);
  assert.ok(time('syllable', 1) < time('syllable', 2));
  assert.ok(time('word', 3) < time('word', 8));
  assert.ok(time('sentence', 8) < time('sentence', 30));
  assert.equal(time('sentence', 90, 5000), 5000);
  assert.equal(time('sentence', 90, 20000), 12000);
});

test('Local, défaut de consentement et quota en pause ne sollicitent jamais le transport', async () => {
  let calls = 0;
  const mock = async () => { calls += 1; return verdict('correct'); };
  for (const [access, expected] of [
    ['local', 'not-evaluated'], ['consent', 'not-evaluated'],
    ['offline', 'technical'], ['quota', 'technical'], ['unavailable', 'technical'],
  ] as const) {
    const signal = new AbortController().signal;
    assert.deepEqual(await evaluateVocalPractice(audio, word, signal, () => access, mock), {
      status: expected, reason: access,
    });
  }
  const signal = new AbortController().signal;
  assert.deepEqual(await evaluateVocalPractice({ hasVoice: false }, word, signal, ready, mock), {
    status: 'uncertain', reason: 'silence',
  });
  assert.deepEqual(await evaluateVocalPractice({ hasVoice: true }, word, signal, ready, mock), {
    status: 'technical', reason: 'recording',
  });
  assert.equal(calls, 0);
});

test('Verdicts catégoriels et incidents Firebase simulés sans transcription et sans nouvel essai automatique', async () => {
  const signal = new AbortController().signal;
  for (const status of ['incorrect', 'uncertain'] as const) {
    assert.deepEqual(await evaluateVocalPractice(audio, word, signal, ready, async () => verdict(status)), { status });
  }
  for (const [kind, reason] of [['quota-daily', 'quota'], ['quota-rate', 'quota'], ['auth', 'unavailable'], ['network', 'offline']] as const) {
    let calls = 0;
    const outcome = await evaluateVocalPractice(audio, word, signal, ready, async () => {
      calls += 1;
      throw new FirebaseVocalEvaluationError({ message: 'mock', modelUsed: 'mock', kind, quotaState: 'available' });
    });
    assert.deepEqual(outcome, { status: 'technical', reason });
    assert.equal(calls, 1);
  }
});

test('Révocation avant l’envoi et annulation pendant une réponse asynchrone', async () => {
  const signal = new AbortController().signal;
  let access: VocalPracticeAccess = 'ready';
  let calls = 0;
  const older = evaluateVocalPractice(audio, word, signal, () => access, async () => {
    calls += 1;
    return verdict('correct');
  });
  access = 'consent';
  assert.deepEqual(await older, { status: 'not-evaluated', reason: 'consent' });
  assert.equal(calls, 0);

  const controller = new AbortController();
  const stale = await evaluateVocalPractice(audio, word, controller.signal, ready, async () => {
    controller.abort();
    return verdict('correct');
  });
  assert.equal(stale, null);
  const fresh = await evaluateVocalPractice(audio, { ...word, text: 'قِطٌّ' }, signal, ready, async (request) => {
    assert.ok('target' in request && request.target.text === 'قِطٌّ');
    return verdict('correct');
  });
  assert.deepEqual(fresh, { status: 'correct' });
});

test('Une permission micro obtenue après annulation libère immédiatement la piste', async () => {
  const controller = new AbortController();
  let stopCount = 0;
  let grant!: (stream: MediaStream) => void;
  const capture = startVocalCapture({
    signal: controller.signal, captureAudio: false, durationMs: 3800,
    onListening: () => assert.fail('État obsolète'),
  }, {
    getStream: () => new Promise((resolve) => { grant = resolve; }),
    createContext: () => assert.fail('Pas de contexte pour une tentative annulée'),
  });
  controller.abort();
  await assert.rejects(capture.result, { name: 'AbortError' });
  grant({ getTracks: () => [{ stop: () => { stopCount += 1; } }] } as unknown as MediaStream);
  await Promise.resolve();
  assert.equal(stopCount, 1);
});

test('Le minuteur ferme le micro et Local détecte la voix sans accumuler d’audio', async () => {
  let stopCount = 0;
  let closeCount = 0;
  const stream = { getTracks: () => [{ stop: () => { stopCount += 1; } }] } as unknown as MediaStream;
  const device = {
    getStream: async () => stream,
    createContext: () => ({
      state: 'running',
      close: async () => { closeCount += 1; },
      createMediaStreamSource: () => ({ connect: () => {} }),
      createAnalyser: () => ({ fftSize: 256, getByteTimeDomainData: (samples: Uint8Array) => samples.fill(160) }),
      createScriptProcessor: () => assert.fail('Pas de tampon PCM en mode Local'),
    }) as unknown as AudioContext,
  };
  const attempt = startVocalCapture({
    signal: new AbortController().signal, captureAudio: false, durationMs: 140, onListening: () => {},
  }, device);
  assert.deepEqual(await attempt.result, { hasVoice: true, audio: undefined });
  assert.equal(stopCount, 1);
  assert.equal(closeCount, 1);
});

test('Les chemins déclaratifs réutilisent les mots et le Test Vocal route la lecture de phrases', () => {
  const paths = resolveCurriculumLearningPaths(curriculum);
  assert.deepEqual(paths[0].steps.map((entry) => entry.step.activityId), [
    'construire-mots', 'memoriser-mots', 'ecriture-mots', 'vocal-mots',
  ]);
  const writing = resolveToolInstanceConfig(curriculum, 'ecriture-mots', { resources });
  const vocal = resolveToolInstanceConfig(curriculum, 'vocal-mots', { resources });
  assert.ok(writing.ok && vocal.ok);
  assert.deepEqual(
    (writing.config as ResolvedPracticeConfig).difficulties[0].items.map(({ id }) => id),
    (vocal.config as ResolvedPracticeConfig).difficulties[0].items.map(({ id }) => id),
  );
  const active = { ...raw, metadata: { ...raw.metadata, status: 'active' } };
  const manager = createCurriculumManager({ '3P': active });
  const html = renderToStaticMarkup(React.createElement(CurriculumProvider, {
    manager, initialLevelId: '3P', children: React.createElement(ProgressProvider, null,
      React.createElement(TestVocalView, { activityId: 'vocal-phrases', initialDifficultyId: 'phrases-courtes' })),
  }));
  assert.match(html, /Lecture de phrases simples/);
  assert.match(html, /1 \/ 2/);
  assert.match(html, /lang="ar" dir="rtl"[^>]*>هَذَا أَسَدٌ\./);
  assert.match(html, /Modèle audio indisponible/);
  assert.match(html, /Enregistrer/);
});

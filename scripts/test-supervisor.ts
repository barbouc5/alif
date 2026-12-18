import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readSupervisorPreferences } from '../src/context/supervisorPreferences';
import { createDefaultStoredProgressV2, validateStoredProgressV2 } from '../src/context/progressStorage';
import { allowsIntervention, exerciseScope, showsPedagogicalMessage } from '../src/components/ui/SupervisorContext';
import { buildActivePedagogicalContext } from '../src/curriculum/tutorConsultationService';
import { curriculumManager } from '../src/curriculum/curriculumRegistry';
import { dismissNotice, enqueueNotice, noticePlayback, noticeExpiry, SUPERVISOR_MESSAGE_DURATION_MS, updateSupervisorNotice } from '../src/components/ui/supervisorNotice';
import { localAudioForCaption, resolveUiLocale } from '../src/curriculum/localization';

test('les anciennes données de progression chargent les réglages par défaut sans migration destructive', () => {
  const baseline = createDefaultStoredProgressV2();
  const validated = validateStoredProgressV2(baseline);
  assert.ok(validated.valid);
  assert.deepEqual(validated.data, baseline);
  const options = readSupervisorPreferences(validated.data.supervisor);
  assert.equal(options.enabled, true);
  assert.equal(options.compact, false);
  assert.equal(readSupervisorPreferences({ audio: false, text: 'false' }).text, true);
});

test('chaque famille d’intervention suit la préférence correspondante', () => {
  const options = readSupervisorPreferences({ congratulations: false, encouragements: true, instructions: false, assistance: true });
  assert.equal(allowsIntervention(options, 'success'), false);
  assert.equal(allowsIntervention(options, 'encouragement'), true);
  assert.equal(allowsIntervention(options, 'instruction'), false);
  assert.equal(allowsIntervention(options, 'assistance'), true);
  assert.equal(allowsIntervention({ ...options, enabled: false }, 'information'), false);
  assert.equal(allowsIntervention(options, 'technical-error'), false);
});

test('désactiver le personnage rétablit les retours texte indépendamment des réglages précédents', () => {
  const audioOnly = readSupervisorPreferences({ text: false, audio: true });
  for (const kind of ['success', 'failure', 'encouragement', 'reward', 'information', 'warning', 'hint'] as const) {
    assert.equal(showsPedagogicalMessage(audioOnly, kind), false);
    assert.equal(showsPedagogicalMessage({ ...audioOnly, enabled: false }, kind), true);
    assert.equal(allowsIntervention({ ...audioOnly, enabled: false }, kind), false);
  }
});

test('le résultat seul garde le même exercice, la navigation invalide un ancien message', () => {
  const program = curriculumManager.getActiveCurriculum();
  const current = buildActivePedagogicalContext(program, 'numbers', { difficultyId: 'level-10', resourceId: 'num:2', interaction: 'learn' });
  assert.ok(current);
  const key = exerciseScope(current);
  assert.equal(exerciseScope({ ...current, outcome: 'correct' }), key);
  assert.notEqual(exerciseScope({ ...current, resourceId: 'num:3' }), key);
  assert.notEqual(exerciseScope({ ...current, interaction: 'count' }), key);
  assert.notEqual(exerciseScope({ ...current, difficultyId: 'level-20' }), key);
  assert.notEqual(exerciseScope({ ...current, schoolLevelId: '2P' }), key);
});

test('une félicitation, sa référence audio et sa récompense restent un seul message éphémère', () => {
  const activity = { id: 'answer', kind: 'success', text: 'Bravo ! كِتَاب (+2 étoiles)', context: null } as const;
  const caption = { id: 'audio', kind: 'success', text: 'Bravo !', context: null } as const;
  const reward = { id: 'reward', kind: 'success', text: 'Mot assemblé', reward: { text: 'Mot assemblé', stars: 2 }, context: null } as const;
  let notice = updateSupervisorNotice(null, caption, 'audio', 0);
  notice = updateSupervisorNotice(notice, activity, 'activity', 20);
  notice = updateSupervisorNotice(notice, reward, 'reward', 40);
  assert.equal(notice.event.text, activity.text);
  assert.equal(notice.event.reward?.stars, 2);
  assert.equal(notice.until, 20 + SUPERVISOR_MESSAGE_DURATION_MS);
  assert.equal(noticeExpiry(notice, notice.until - 1), 1);
  const pending = noticePlayback([notice], activity.id, 'pending', 20);
  assert.equal(noticeExpiry(pending[0], notice.until + 1), null);
  assert.equal(noticePlayback(pending, caption.id, 'ended', 5000), pending);
  const finished = noticePlayback(pending, activity.id, 'ended', 5000);
  assert.equal(noticeExpiry(finished[0], 5000), 1000);
  assert.equal(noticeExpiry(finished[0], 6000), 0);
  assert.equal(updateSupervisorNotice(notice, caption, 'audio', 40), notice, 'la légende ne remplace pas le texte exact');
});

test('la voix ne lit que la légende réellement affichée dans la langue active', () => {
  const en = { ...resolveUiLocale('en'), audio: {
    enc_bravo_1: 'audio/en/bravo.mp3',
    'feedback.numberCountCorrect': 'audio/en/count.mp3',
  } };
  assert.equal(localAudioForCaption(en, en.messages['feedback.numberCountCorrect'], 'enc_bravo_1'),
    'audio/en/count.mp3');
  assert.equal(localAudioForCaption(en, 'Bravo ! C’est exactement ça.', 'enc_bravo_1'), undefined);
  assert.equal(localAudioForCaption(en, 'Well done! +2 stars', 'enc_bravo_1'), undefined);
});

test('un nouvel encouragement remplace la réussite sans conserver sa récompense ou son délai audio', () => {
  const success = { id: 'first', kind: 'success', text: 'Bravo !', reward: { text: 'Mot assemblé', stars: 2 }, context: null } as const;
  const retry = { id: 'next', kind: 'encouragement', text: 'Essaie encore.', context: null } as const;
  const notice = updateSupervisorNotice(updateSupervisorNotice(null, success, 'activity', 0), retry, 'activity', 100);
  assert.equal(notice.event.id, retry.id);
  assert.equal(notice.event.reward, undefined);
  assert.equal(noticeExpiry(notice, 100), SUPERVISOR_MESSAGE_DURATION_MS);
});

test('short and long speech, late callbacks, error and dismissal have independent lifetimes', () => {
  const a = { id: 'a', kind: 'hint', text: 'Indice', context: null } as const;
  const b = { ...a, id: 'b', kind: 'failure' } as const;
  const first = enqueueNotice([], a, 'activity', 0);
  const playing = noticePlayback(first, 'a', 'pending', 1);
  assert.equal(noticeExpiry(playing[0], 90_000), null);
  const short = noticePlayback(playing, 'a', 'ended', 200);
  assert.equal(noticeExpiry(short[0], 200), 1000);
  assert.equal(noticePlayback(short, 'a', 'interrupted', 201), short);
  const failed = noticePlayback(playing, 'a', 'interrupted', 20);
  assert.equal(noticeExpiry(failed[0], 20), 2980);
  const waiting = enqueueNotice(playing, b, 'activity', 500);
  const done = noticePlayback(waiting, 'a', 'ended', 15_000);
  assert.equal(dismissNotice(done, first[0], 15_001), done);
  const next = dismissNotice(done, done[0], 16_000);
  assert.equal(next[0].event.id, 'b');
  assert.equal(noticeExpiry(next[0], 16_000), 3000);
  assert.equal(noticePlayback(next, 'a', 'ended', 16_001), next);
  const closed = dismissNotice(waiting, waiting[0], 4000);
  assert.ok(closed[0].dismissed);
  assert.equal(noticeExpiry(closed[0], 9000), null);
  assert.equal(noticePlayback(closed, 'a', 'ended', 9200)[0].event.id, 'b');
});

test('late rewards preserve the playing caption and a single end deadline', () => {
  const a = { id: 'clip', kind: 'success', text: 'Bravo !', context: null } as const;
  const playing = noticePlayback(enqueueNotice([], a, 'audio', 0), 'clip', 'pending', 10);
  const withStars = enqueueNotice(playing, { ...a, id: 'stars', kind: 'reward',
    reward: { text: 'Gagné', stars: 2 } }, 'reward', 450);
  assert.equal(withStars.length, 1);
  assert.equal(withStars[0].event.id, 'clip');
  assert.equal(withStars[0].event.reward?.stars, 2);
  assert.equal(noticeExpiry(withStars[0], 5000), null);
});

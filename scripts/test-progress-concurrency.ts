import assert from 'node:assert/strict';
import { test } from 'node:test';
import { curriculumManager } from '../src/curriculum/curriculumRegistry';
import { createProgressSession } from '../src/context/progressSession';
import {
  applyAwardStars, applyRecordPedagogicalEvent, applySetNumbersLevel, applySupervisorPreference, applyToggleSound,
  createResetStoredProgressV2, loadOrMigrateProgress,
} from '../src/context/progressStorage';

function fixture() {
  const values = new Map<string, string>();
  let fail = false;
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem(key: string, value: string) {
      if (fail) throw new DOMException('Test', 'QuotaExceededError');
      values.set(key, value);
    },
  };
  let lock = Promise.resolve();
  const session = () => createProgressSession(() => storage, curriculumManager, (write) => {
    lock = lock.then(write);
    return lock;
  });
  return { session, idle: () => lock, setFailure: (value: boolean) => { fail = value; }, load: () =>
    loadOrMigrateProgress(storage).stored };
}

test('les contextes partagent les récompenses, préférences et progressions sans écrasement', async () => {
  const shared = fixture();
  const a = shared.session();
  const b = shared.session();
  a.update({ update: (progress) => applyAwardStars(progress, 1) });
  b.update({ update: applyToggleSound });
  const pendingSave = b.flush();
  assert.equal(b.flush(), pendingSave, 'a caller can await the active save before quitting');
  assert.equal(await pendingSave, true);
  assert.equal(shared.load().stars, 7);
  assert.equal(shared.load().soundEnabled, false);
  const event = { type: 'exercise_completed', activityId: 'writing', dedupeKey: 'trace-a' } as const;
  const award = { reward: { stars: 2 } };
  a.update({ update: (progress) => applyRecordPedagogicalEvent(progress, event, '1P', award) });
  b.update({ update: (progress) => applyRecordPedagogicalEvent(progress, event, '1P', award) });
  b.update({ update: (progress) => applyRecordPedagogicalEvent(progress, { ...event, activityId: 'writing-b' }, '2P', award) });
  a.update({ update: (progress) => applySetNumbersLevel(progress, 'level-20', '1P') });
  await shared.idle();
  await a.flush();
  assert.equal(shared.load().stars, 11);
  assert.equal(shared.load().byLevel['1P']?.numbersLevel, 'level-20');
  assert.equal(shared.load().byLevel['2P']?.pedagogical?.byActivity['writing-b']?.exercisesCompleted, 1);
});

test('un refus est visible, la reprise rejoue les mutations et une ancienne session respecte la remise à zéro', async () => {
  const shared = fixture();
  const a = shared.session();
  const b = shared.session();
  shared.setFailure(true);
  a.update({ update: (progress) => applyAwardStars(progress, 3) });
  assert.equal(await a.flush(), false);
  assert.equal(a.getSnapshot().unsaved, true);
  assert.equal(shared.load().stars, 6);
  shared.setFailure(false);
  await a.flush();
  assert.equal(a.getSnapshot().unsaved, false);
  assert.equal(shared.load().stars, 9);
  a.update({ reset: true, update: () => ({ ...createResetStoredProgressV2(), resetId: 'reset' }) });
  b.update({ update: (progress) => applyAwardStars(progress, 10) });
  await shared.idle();
  assert.equal(shared.load().resetId, 'reset');
  assert.equal(shared.load().stars, createResetStoredProgressV2().stars);
  assert.equal(b.getSnapshot().stored.resetId, 'reset');
});

test('les préférences du superviseur et les gains coexistent entre sessions', async () => {
  const shared = fixture();
  const a = shared.session();
  const b = shared.session();
  a.update({ update: (progress) => applyAwardStars(progress, 3) });
  a.update({ update: (progress) => applySupervisorPreference(progress, 'audio', false) });
  b.update({ update: (progress) => applySupervisorPreference(progress, 'animated', false) });
  b.update({ update: (progress) => applySupervisorPreference(progress, 'text', false) });
  await Promise.all([a.flush(), b.flush()]);
  const restored = shared.session().getSnapshot().stored;
  assert.equal(restored.stars, 9);
  assert.equal(restored.supervisor?.audio, false);
  assert.equal(restored.supervisor?.animated, false);
  assert.equal(restored.supervisor?.text, false);
  assert.equal(restored.supervisor?.enabled, true);
});

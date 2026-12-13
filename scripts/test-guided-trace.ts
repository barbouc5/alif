import assert from 'node:assert/strict';
import { test } from 'node:test';
import alphabet from '../src/curriculum/resources/ar/alphabet.json';
import { applyTraceStroke, isTraceComplete, startTrace } from '../src/components/ui/guidedTrace';
import { createPedagogicalSessionId } from '../src/curriculum/progressionService';
import { applyRecordPedagogicalEvent, createDefaultStoredProgressV2 } from '../src/context/progressStorage';

function fixture(id: string, tolerance = 13) {
  const letter = alphabet.letters.find((candidate) => candidate.id === id)!;
  const guide = letter.tracePoints;
  const dots = letter.traceDots ?? [];
  let state = startTrace(dots.length);
  return {
    guide, dots,
    draw(stroke: typeof guide) { state = applyTraceStroke(state, stroke, guide, dots, tolerance); },
    done() { return isTraceComplete(state, guide); },
    clear() { state = startTrace(dots.length); },
  };
}

test('Alif: aucun contact, point, début, mouvement horizontal ou tracé partiel ne suffit', () => {
  const alif = fixture('alif');
  for (const stroke of [
    [alif.guide[0]], [alif.guide[2]], alif.guide.slice(0, 2),
    [{ x: 8, y: 54 }, { x: 92, y: 54 }],
    [...alif.guide.slice(0, 3), { x: 50, y: 58 }],
  ]) {
    alif.clear();
    alif.draw(stroke);
    assert.equal(alif.done(), false);
  }
  alif.draw(alif.guide.slice(2));
  assert.ok(alif.done());
});

test('Ba, Ta et Tha: un geste distinct pour chaque point, dans n’importe quel ordre', () => {
  for (const id of ['ba', 'ta', 'tha']) {
    const trace = fixture(id, 15);
    trace.draw(trace.guide);
    assert.equal(trace.done(), false, id);
    for (const dot of trace.dots.slice(1)) trace.draw([dot]);
    assert.equal(trace.done(), false, id);
    trace.draw([trace.dots[0]]);
    assert.ok(trace.done(), id);
  }
});

test('les repères historiques des lettres restent atteignables en plusieurs gestes', () => {
  for (const letter of alphabet.letters) {
    const trace = fixture(letter.id);
    const split = Math.floor(trace.guide.length / 2);
    trace.draw(trace.guide.slice(0, split + 1));
    assert.equal(trace.done(), false, letter.id);
    trace.draw(trace.guide.slice(split));
    for (const dot of trace.dots) trace.draw([dot]);
    assert.ok(trace.done(), letter.id);
    trace.clear();
    trace.draw(trace.guide.slice(split));
    assert.equal(trace.done(), false, letter.id);
  }
});

test('deux séances sont comptées et une répétition ne redonne ni étoile ni partie', () => {
  const initial = createDefaultStoredProgressV2('1P');
  const event = {
    type: 'exercise_completed', activityId: 'calligraphy', resourceId: 'alif', measurable: false,
    dedupeKey: createPedagogicalSessionId(),
  } as const;
  const options = { reward: { stars: 3, countGame: true } };
  const first = applyRecordPedagogicalEvent(initial, event, '1P', options);
  assert.equal(applyRecordPedagogicalEvent(first, event, '1P', options), first);
  const second = applyRecordPedagogicalEvent(first, { ...event, dedupeKey: createPedagogicalSessionId() }, '1P', options);
  assert.equal(second.byLevel['1P']?.pedagogical?.byActivity.calligraphy.exercisesCompleted, 2);
  assert.equal(second.stars, initial.stars + 6);
  assert.equal(second.gamesPlayed, initial.gamesPlayed + 2);
});

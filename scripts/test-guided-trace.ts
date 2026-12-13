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

test('les 28 guides tolèrent un décalage, des courbes irrégulières et les gestes inversés', () => {
  for (const letter of alphabet.letters) {
    const trace = fixture(letter.id);
    const deform = ({ x, y }: (typeof trace.guide)[number], index: number) => ({
      x: 50 + (x - 50) * 0.94 + 4 + Math.sin(index) * 2.2,
      y: 50 + (y - 50) * 1.04 - 3 + Math.cos(index) * 1.8,
    });
    const drawn = trace.guide.map(deform);
    const middle = Math.floor(drawn.length / 2);
    for (const dot of trace.dots.map(deform).reverse()) trace.draw([dot]);
    trace.draw(drawn.slice(middle).reverse());
    assert.equal(trace.done(), false, letter.id);
    trace.draw(drawn.slice(0, middle + 1).reverse());
    assert.equal(trace.done(), true, letter.id);
  }
});

test('un tracé déporté, une succession de zigzags ou une partie structurante omise sont refusés', () => {
  const alif = fixture('alif');
  alif.draw(alif.guide.map(({ x, y }) => ({ x: x + 22, y })));
  assert.equal(alif.done(), false);
  alif.clear();
  alif.draw([...alif.guide.slice(0, 3), { x: 50, y: 62 }]);
  assert.equal(alif.done(), false);
  alif.clear();
  alif.draw([{ x: 50, y: 22 }, { x: 27, y: 42 }, { x: 77, y: 53 }, { x: 27, y: 65 }, { x: 50, y: 84 }]);
  assert.equal(alif.done(), false);
  alif.clear();
  alif.draw(alif.guide);
  assert.ok(alif.done());

  const sin = fixture('sin');
  sin.draw([sin.guide[0], sin.guide.at(-1)!]);
  assert.equal(sin.done(), false, 'les dents et la courbure ne peuvent pas être remplacées par un trait');
});

test('les points nécessaires distinguent les neuf familles visuellement proches', () => {
  const families = [
    ['ba', 'ta', 'tha'], ['jim', 'ha', 'kha'], ['dal', 'dhal'], ['ra', 'zay'], ['sin', 'shin'],
    ['sad', 'dad'], ['ta_emph', 'dha_emph'], ['ayn', 'ghayn'], ['fa', 'qaf'],
  ];
  for (const family of families) {
    for (const expected of family) {
      for (const actual of family) {
        if (actual === expected) continue;
        const trace = fixture(expected, 15);
        const different = fixture(actual, 15);
        for (const dot of different.dots) trace.draw([dot]);
        trace.draw(different.guide);
        assert.equal(trace.done(), false, `${actual} pris pour ${expected}`);
      }
    }
  }
  const ba = fixture('ba');
  ba.draw([{ x: 50, y: 28 }]);
  ba.draw(ba.guide);
  ba.draw([ba.dots[0]]);
  assert.equal(ba.done(), false, 'un point de trop empêche la validation');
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

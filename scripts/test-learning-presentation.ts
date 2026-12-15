import assert from 'node:assert/strict';
import { test } from 'node:test';
import { annualLessons, type AnnualLesson, type AnnualTask } from '../src/curriculum/annualPlan';
import { learningModel, lessonPhases } from '../src/curriculum/learningPresentation';
import { validateCurriculum } from '../src/curriculum/curriculumValidator';
import { learningNoticeDuration, noticeExpiry, updateSupervisorNotice } from '../src/components/ui/supervisorNotice';
import two from '../src/curriculum/levels/2p/curriculum.json';
import three from '../src/curriculum/levels/3p/curriculum.json';
import four from '../src/curriculum/levels/4p/curriculum.json';
import five from '../src/curriculum/levels/5p/curriculum.json';
import six from '../src/curriculum/levels/6p/curriculum.json';
import seven from '../src/curriculum/levels/7p/curriculum.json';
import eight from '../src/curriculum/levels/8p/curriculum.json';

test('all seven annual programmes expose only their real phases and keep their declared step IDs', () => {
  for (const raw of [two, three, four, five, six, seven, eight]) {
    const validated = validateCurriculum(raw);
    assert.ok(validated.curriculum?.annualPlan);
    for (const lesson of annualLessons(validated.curriculum.annualPlan)) {
      const phases = lessonPhases(lesson);
      assert.ok(phases.some(item => item.phase === 'review'));
      assert.ok(phases.some(item => item.phase === 'practice'));
      if (!lesson.learningSteps) {
        assert.deepEqual(phases.map(item => item.phase), ['understand', 'practice', 'review']);
      } else {
        assert.equal(phases.some(item => item.phase === 'discover'), lesson.learningSteps.some(item => item.kind === 'discover'));
      }
    }
    const exported = JSON.parse(JSON.stringify(validated.curriculum));
    assert.deepEqual(validateCurriculum(exported).curriculum, validated.curriculum);
  }
});

test('the renderer chooses different presentations using resources and task types', () => {
  const p = validateCurriculum(three).curriculum!.annualPlan!;
  const l: AnnualLesson = annualLessons(p).find(lesson => lesson.id === 'biblio-voyelles')!;
  const by = (id: string) => l.learningSteps!.find(step => step.id === id);
  const task: AnnualTask = l.practice;
  const card = { id: 'test', cards: [{ labelFr: 'Exemple', textAr: 'بَ' }] };
  const passage = { id: 'texte', textAr: 'حَرْفٌ '.repeat(23) };
  assert.equal(learningModel({ step: by('decouverte') }), 'discovery');
  assert.equal(learningModel({ step: by('observer-comparer'), support: card }), 'cards');
  assert.equal(learningModel({ step: by('fusion') }), 'demonstration');
  assert.equal(learningModel({ task, support: passage }), 'reading');
  assert.equal(learningModel({ task }), 'workshop');
  assert.equal(learningModel({ task: { ...task, listening: { audioId: 'test' } } }), 'listening');
  assert.equal(learningModel({ review: true, task }), 'review');
});

test('notice timing is based on its kind while the historical default remains three seconds', () => {
  const time = 800;
  const event = { id: 'given', kind: 'failure' as const, text: 'Essaie encore.', context: null };
  const legacy = updateSupervisorNotice(null, event, 'activity', time);
  assert.equal(noticeExpiry(legacy, null, time), 3000);
  const modern = updateSupervisorNotice(null, event, 'activity', time, learningNoticeDuration(event.kind, event.text.length));
  assert.equal(noticeExpiry(modern, null, time), 4100);
  assert.equal(learningNoticeDuration('success', 7), 2700);
  assert.equal(learningNoticeDuration('hint', 90), 6000);
  assert.equal(noticeExpiry(modern, null, time + 5000), 0);
});

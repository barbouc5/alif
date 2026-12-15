import assert from 'node:assert/strict';
import { test } from 'node:test';
import one from '../src/curriculum/levels/1p/curriculum.json';
import three from '../src/curriculum/levels/3p/curriculum.json';
import six from '../src/curriculum/levels/6p/curriculum.json';
import { annualLessons, annualPracticeTasks } from '../src/curriculum/annualPlan';
import { validateCurriculum } from '../src/curriculum/curriculumValidator';
import { resolveCurriculumNavEntries } from '../src/curriculum/navigationConfig';
import { applySaveAnnualLearning, applySaveAnnualWriting, createResetStoredProgressV2, validateStoredProgressV2 } from '../src/context/progressStorage';

test('new paths round-trip with their canonical tasks, step order, support references and menu references', () => {
  for (const raw of [three, six]) {
    const first = validateCurriculum(raw);
    assert.ok(first.curriculum?.annualPlan, JSON.stringify(first.issues));
    const second = validateCurriculum(JSON.parse(JSON.stringify(first.curriculum)));
    assert.deepEqual(second.curriculum, first.curriculum);
    for (const lesson of annualLessons(first.curriculum.annualPlan)) {
      const steps = lesson.learningSteps;
      assert.ok(steps, lesson.id);
      assert.ok(steps.some(step => step.kind === 'explain' || step.kind === 'demonstrate'), lesson.id);
      assert.ok(steps.some(step => step.kind === 'guided'));
      assert.ok(steps.some(step => step.kind === 'practice'));
      const practice = annualPracticeTasks(lesson);
      for (const step of steps) {
        if ('taskId' in step) assert.ok(practice.some(task => task.id === step.taskId), lesson.id);
      }
    }
    for (const placement of ['home', 'dock'] as const) {
      const menus = resolveCurriculumNavEntries(first.curriculum, 28, placement).filter(item => item.annualCollection);
      for (const { annualCollection } of menus) for (const item of annualCollection ?? []) {
        assert.ok(item.lesson.learningSteps?.some(step => step.id === item.stepId));
      }
    }
  }
});

test('legacy no-step lessons and Level 1 remain valid alongside the new contract', () => {
  assert.ok(validateCurriculum(one).valid);
  const old = structuredClone(six);
  for (const unit of old.annualPlan.units) for (const sequence of unit.sequences) for (const lesson of sequence.lessons) {
    Reflect.deleteProperty(lesson, 'learningSteps');
  }
  const withoutSteps = old.themes.map(theme => ({ ...theme, target: {
    ...theme.target, entries: [...new Map(theme.target.entries.map(({ stepId: _, ...entry }) => [entry.lessonId, entry])).values()],
  } }));
  const { valid, issues } = validateCurriculum({ ...old, themes: withoutSteps });
  assert.ok(valid, JSON.stringify(issues));
});

test('missing or cross-lesson references, duplicate IDs, cycles and exposing assessment tasks are rejected', () => {
  type DraftStep = { id: string; kind: string; taskId?: string; supportRef?: string; reviewStepId?: string; frames?: string[] };
  type DraftLesson = { learningSteps: DraftStep[]; assessment: { tasks: { id: string }[] } };
  const corruptions: [string, (lesson: DraftLesson, raw: typeof six) => void][] = [
    ['.supportRef', l => { l.learningSteps[0].supportRef = 'support-absent'; }],
    ['.taskId', l => { l.learningSteps.find(s => s.kind === 'practice')!.taskId = l.assessment.tasks[0].id; }],
    ['.id', l => { l.learningSteps[1].id = l.learningSteps[0].id; }],
    ['.reviewStepId', l => { const step = l.learningSteps.find(s => s.kind === 'guided')!; step.reviewStepId = step.id; }],
    ['.stepId', (_, raw) => { raw.themes[0].target.entries[0].stepId = 'autre-lecon'; }],
    ['.frames', l => { l.learningSteps.find(s => s.kind === 'demonstrate')!.frames = ['seul']; }],
  ];
  for (const [suffix, corrupt] of corruptions) {
    const raw = structuredClone(six);
    const lesson = raw.annualPlan.units.find(unit => unit.id === 'projet-coin-lecture')!.sequences[0].lessons[0];
    corrupt(lesson, raw);
    const result = validateCurriculum(raw);
    assert.equal(result.valid, false);
    assert.ok(result.issues.some(issue => issue.path.endsWith(suffix)), JSON.stringify(result.issues));
  }
});

test('resuming an explanation changes no evidence, keeps historical drafts and isolates school levels', () => {
  const base = applySaveAnnualWriting(createResetStoredProgressV2(), '6P', 'jardin-revision-texte', { draft: 'نَصٌّ', revision: 'نَصٌّ جَدِيدٌ' });
  const next = applySaveAnnualLearning(base, '3P', 'biblio-voyelles', 'contraste', false);
  assert.equal(applySaveAnnualLearning(next, '3P', 'biblio-voyelles', 'contraste', false), next);
  const resumed = validateStoredProgressV2(JSON.parse(JSON.stringify(next)));
  assert.ok(resumed.valid);
  assert.deepEqual(resumed.data.byLevel['3P']?.annualLearning, { 'biblio-voyelles': { stepId: 'contraste' } });
  assert.deepEqual(resumed.data.byLevel['6P'], base.byLevel['6P']);
  assert.deepEqual(resumed.data.byLevel['1P'], base.byLevel['1P']);
  assert.equal(resumed.data.byLevel['3P']?.pedagogical, undefined);
  const finished = applySaveAnnualLearning(resumed.data, '3P', 'biblio-voyelles', 'autonome', true);
  assert.equal(applySaveAnnualLearning(finished, '3P', 'biblio-voyelles', 'contraste', false), finished);
  assert.equal(applySaveAnnualLearning(finished, '3P', '../lesson', 'x', false), finished);
});


import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { annualLessons, annualPracticeTasks, annualTasks } from '../src/curriculum/annualPlan';
import { validateCurriculum } from '../src/curriculum/curriculumValidator';
import { createAudioCatalog } from '../src/utils/audioCatalog';
import type { AudioManifest } from '../src/utils/audioInventory';
import manifest from '../public/audio/manifest.json';
import three from '../src/curriculum/levels/3p/curriculum.json';
import six from '../src/curriculum/levels/6p/curriculum.json';

test('the 29 enriched lessons round-trip with their comparisons, activities and historical assessments', () => {
  for (const raw of [three, six]) {
    const first = validateCurriculum(raw);
    assert.ok(first.curriculum?.annualPlan, JSON.stringify(first.issues));
    const plan = first.curriculum.annualPlan;
    const second = validateCurriculum(JSON.parse(JSON.stringify(first.curriculum)));
    assert.deepEqual(second.curriculum, first.curriculum);
    const lessons = annualLessons(plan);
    assert.equal(lessons.length, raw === three ? 13 : 16);
    for (const lesson of lessons) {
      const example = lesson.learningSteps?.find(step => step.id === 'observer-comparer');
      assert.ok(example, lesson.id);
      const support = plan.supports?.find(item => item.id === example.supportRef);
      assert.ok(support?.cards && support.cards.length >= 2, lesson.id);
      const exercise = lesson.learningSteps?.find(step => step.id === 'je-verifie');
      assert.ok(exercise && 'taskId' in exercise);
      assert.ok(annualPracticeTasks(lesson).some(task => task.id === exercise.taskId));
      assert.equal(exercise.reviewStepId, example.id);
    }
    assert.equal(annualTasks(plan).filter(task => task.evidenceRole === 'transfer').length, raw === three ? 14 : 18);
  }
});

test('malformed comparison cards and invalid illustration sources are rejected', () => {
  const changes: [string, Record<string, unknown>][] = [
    ['.illustration', { illustration: { visualToken: 'story:inconnu', altFr: 'Montagne' } }],
    ['.illustration', { illustration: { path: 'visuals/../../private.svg', altFr: 'Invalide' } }],
    ['.illustration', { illustration: { path: 'visuals/shared/vis_p1_haqiba.svg', visualToken: 'story:book', altFr: 'Double' } }],
    ['.focusAr', { focusAr: 'inexistant' }],
    ['.audioLabelFr', { audioId: undefined, audioLabelFr: 'Libellé orphelin' }],
  ];
  for (const [expected, change] of changes) {
    const raw = structuredClone(three);
    const cards = raw.annualPlan.supports.find(item => item.id === 'biblio-voyelles-atelier-visuel')?.cards;
    assert.ok(cards);
    Object.assign(cards[0], change);
    const result = validateCurriculum(raw);
    assert.equal(result.valid, false);
    assert.ok(result.issues.some(issue => issue.path.endsWith(expected)), JSON.stringify(result.issues));
  }
});

test('comparison clips and shared images resolve from the embedded catalog', () => {
  const audio = createAudioCatalog(manifest as unknown as AudioManifest);
  let count = 0;
  for (const raw of [three, six]) {
    const plan = validateCurriculum(raw).curriculum!.annualPlan!;
    for (const support of plan.supports ?? []) for (const card of support.cards ?? []) {
      if (card.illustration?.path) assert.ok(existsSync('public/' + card.illustration.path));
      if (!card.audioId) continue;
      const found = audio.resolve(card.audioId);
      assert.ok(found?.language === 'ar' && existsSync('public/' + found.path), card.audioId);
      count++;
    }
  }
  assert.ok(count >= 20);
});

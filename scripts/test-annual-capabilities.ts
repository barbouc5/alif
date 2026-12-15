import assert from 'node:assert/strict';
import { test } from 'node:test';
import three from '../src/curriculum/levels/3p/curriculum.json';
import six from '../src/curriculum/levels/6p/curriculum.json';
import { annualTasks, matchesAnnualAnswer, normalizeAnnualAnswer, resolveAnnualLessonLocation, type AnnualTask } from '../src/curriculum/annualPlan';
import { resolveCurriculumNavEntries, type ResolvedNavThemeEntry } from '../src/curriculum/navigationConfig';
import { validateCurriculum } from '../src/curriculum/curriculumValidator';
import { createResetStoredProgressV2, applySaveAnnualWriting, validateStoredProgressV2 } from '../src/context/progressStorage';

const answer: Extract<AnnualTask, { kind: 'short-answer' }> = {
  id: 'answer', competencyId: 'comp-annual-documentaire', kind: 'short-answer', promptFr: 'Écris',
  answersAr: ['أَثَرٌ', 'الأَثَرُ'], diacritics: 'required', feedbackFr: 'Garde la hamza.',
};

function example() {
  const raw = structuredClone(six);
  const lesson = raw.annualPlan.units.find((unit) => unit.id === 'nature')!.sequences[0].lessons[0];
  const plan = { ...raw.annualPlan, supports: [
    ...raw.annualPlan.supports, { id: 'shared-source-test', textAr: 'أَثَرٌ', audioId: 'existing-id' },
  ] };
  const first = { ...answer, supportRef: 'shared-source-test', listenToSupport: true };
  const second = { id: 'order-test', competencyId: answer.competencyId, kind: 'ordering',
    promptFr: 'Range les mots.', supportRef: 'shared-source-test', tokens: ['نَعَمْ', 'نَعَمْ', 'هُنَا'], feedbackFr: 'Vérifie.' };
  const writing = { id: 'revision-test', competencyId: answer.competencyId, kind: 'revision',
    promptFr: 'Relis ta phrase.', criteriaFr: ['Je donne un indice.'] };
  const definition = { ...lesson, practice: first, practiceFollowUps: [second, writing],
    learningSteps: lesson.learningSteps.map((step) => step.kind === 'practice' ? { ...step, taskId: first.id }
      : step.kind === 'guided' ? { ...step, taskId: second.id } : step) };
  plan.units.find((unit) => unit.id === 'nature')!.sequences[0].lessons[0] = definition as unknown as typeof lesson;
  return { raw: { ...raw, annualPlan: plan }, first, second };
}

test('short answers preserve spelling and configured marks', () => {
  assert.equal(matchesAnnualAnswer('  أَثَرٌ ', answer), true);
  assert.equal(matchesAnnualAnswer('الأَثَرُ', answer), true);
  assert.equal(matchesAnnualAnswer('أثر', answer), false);
  assert.equal(matchesAnnualAnswer('أثر', { ...answer, diacritics: 'ignore' }), true);
  assert.equal(matchesAnnualAnswer('اثر', { ...answer, diacritics: 'ignore' }), false);
  assert.equal(matchesAnnualAnswer('أَثَرٌ.', answer), false);
  assert.equal(normalizeAnnualAnswer('َ َ', 'ignore'), '');
});

test('shared support and repeated tiles survive JSON import and export', () => {
  const { raw } = example();
  const result = validateCurriculum(raw);
  assert.ok(result.curriculum?.annualPlan, JSON.stringify(result.issues));
  const exported = JSON.parse(JSON.stringify(result.curriculum));
  const reimport = validateCurriculum(exported);
  assert.deepEqual(reimport.curriculum?.annualPlan, result.curriculum.annualPlan);
  const tasks = annualTasks(result.curriculum.annualPlan);
  assert.equal(tasks.filter((task) => task.supportRef === 'shared-source-test').length, 2);
  assert.equal(tasks.find((task) => task.id === 'revision-test')?.kind, 'revision');
});

test('missing, incorrect or exposed listening references are rejected', () => {
  const missing = example();
  missing.first.supportRef = 'absent';
  assert.ok(validateCurriculum(missing.raw).issues.some((issue) => issue.path.endsWith('.supportRef')));
  const exposed = example();
  Object.assign(exposed.first, { textAr: 'أَثَرٌ' });
  assert.ok(validateCurriculum(exposed.raw).issues.some((issue) => issue.path.endsWith('.listenToSupport')));
  const invalid = example();
  Object.assign(invalid.raw.annualPlan.supports[0], { illustration: {path: 'visuals/../../x.svg', altFr: 'X'} });
  assert.ok(validateCurriculum(invalid.raw).issues.some((issue) => issue.path.endsWith('.illustration')));
});

test('draft and revision survive a reload, are scoped by level and get removed on reset', () => {
  const base = createResetStoredProgressV2();
  const draft = applySaveAnnualWriting(base, '6P', 'revision-test', { draft: 'نَصٌّ' });
  const written = applySaveAnnualWriting(draft, '6P', 'revision-test', { draft: 'نَصٌّ', revision: 'نَصٌّ وَاضِحٌ' });
  const loaded = validateStoredProgressV2(JSON.parse(JSON.stringify(written)));
  assert.ok(loaded.valid);
  assert.deepEqual(loaded.data.byLevel['6P']?.annualWriting?.['revision-test'], {
    draft: 'نَصٌّ', revision: 'نَصٌّ وَاضِحٌ',
  });
  assert.deepEqual(loaded.data.byLevel['1P'], base.byLevel['1P']);
  assert.equal(createResetStoredProgressV2().byLevel['6P']?.annualWriting, undefined);
  assert.equal(applySaveAnnualWriting(written, '6P', '../invalid', { draft: 'no' }), written);
});

test('historical direct menus still open the corresponding local lesson in both placements after export', () => {
  const direct = (raw: typeof three | typeof six) => ({
    ...raw, themes: raw.themes.map(theme => ({ ...theme, target: {
      kind: 'annual-lesson', lessonId: theme.target.entries[0].lessonId,
    } })),
  });
  for (const source of [direct(three), direct(six)]) {
    const imported = validateCurriculum(JSON.parse(JSON.stringify(source)));
    assert.ok(imported.curriculum?.annualPlan, JSON.stringify(imported.issues));
    for (const placement of ['home', 'dock'] as const) {
      const entries: ResolvedNavThemeEntry[] = resolveCurriculumNavEntries(imported.curriculum, 28, placement)
        .filter((entry) => entry.targetSection !== 'home');
      assert.equal(entries.length, 3);
      for (const theme of source.themes) {
        const target = entries.find((entry) => entry.id === theme.id);
        assert.ok(target?.targetAnnualLocation);
        assert.deepEqual(target.targetAnnualLocation, resolveAnnualLessonLocation(imported.curriculum.annualPlan, theme.target.lessonId));
        assert.equal(target.targetActivityId, undefined);
      }
    }
  }
  const invalid = direct(six);
  invalid.themes[0].target.lessonId = 'courtes-longues';
  const result = validateCurriculum(invalid);
  assert.equal(result.valid, false);
  assert.ok(result.issues.some((issue) => issue.code === 'UNKNOWN_TARGET_ANNUAL_LESSON'));
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import three from '../src/curriculum/levels/3p/curriculum.json';
import six from '../src/curriculum/levels/6p/curriculum.json';
import { annualLessons } from '../src/curriculum/annualPlan';
import { validateCurriculum } from '../src/curriculum/curriculumValidator';
import { isThemeTargetAvailable, resolveCurriculumNavEntries, type ResolvedNavThemeEntry } from '../src/curriculum/navigationConfig';

test('six collections round-trip in author order and reuse canonical lessons on both placements', () => {
  for (const raw of [three, six]) {
    const first = validateCurriculum(raw).curriculum;
    assert.ok(first?.annualPlan);
    const exported = validateCurriculum(JSON.parse(JSON.stringify(first))).curriculum;
    assert.deepEqual(exported?.themes, first.themes);
    assert.deepEqual(exported?.annualPlan?.contexts, first.annualPlan.contexts);
    const lessons = annualLessons(first.annualPlan);
    for (const placement of ['home', 'dock'] as const) {
      const menus: ResolvedNavThemeEntry[] = resolveCurriculumNavEntries(first, 28, placement).filter(item => item.annualCollection);
      assert.equal(menus.length, 3);
      assert.equal(new Set(menus.flatMap(menu => (menu.annualCollection ?? []).map(entry => entry.lesson.id))).size, raw === three ? 13 : 14);
      for (const [index, menu] of menus.entries()) {
        assert.ok(isThemeTargetAvailable({ kind: 'category', categoryId: menu.id }, new Set(), first));
        const items = menu.annualCollection!;
        assert.equal(menu.targetActivityId, undefined);
        assert.equal(menu.targetAnnualLocation, undefined);
        assert.deepEqual(items.map(item => [item.lesson.id, item.stepId]),
          raw.themes[index].target.entries.map(entry => [entry.lessonId, entry.stepId]));
        for (const item of items) {
          assert.equal(item.lesson, lessons.find(lesson => lesson.id === item.lessonId));
        }
      }
    }
  }
});

test('contexts can span three menus while only the editorially enabled menu exposes a filter', () => {
  const { curriculum } = validateCurriculum(six);
  assert.ok(curriculum);
  const items = resolveCurriculumNavEntries(curriculum, 28, 'home').filter(item => item.annualCollection);
  assert.deepEqual(items.filter(item => item.showContextFilter).map(item => item.id), ['6p-lire']);
  assert.deepEqual(items.map(item => item.annualCollection?.filter(entry =>
    entry.contextIds?.includes('contexte-jardin-ecole')).map(entry => entry.lessonId)), [['documentaire'], ['temps'], ['paragraphe']]);
});

test('empty, duplicate, out-of-level, cyclic and unknown references are rejected', () => {
  const mutate: readonly [string, (value: typeof six) => void][] = [
    ['.entries', cfg => { cfg.themes[0].target.entries = []; }],
    ['.lessonId', cfg => { cfg.themes[0].target.entries[0].lessonId = 'courtes-longues'; }],
    ['.lessonId', cfg => { cfg.themes[0].target.entries[0].lessonId = '6p-lire'; }],
    ['.lessonId', cfg => { cfg.themes[0].target.entries[0] = { ...cfg.themes[0].target.entries[1] }; }],
    ['.contextIds[0]', cfg => { cfg.themes[0].target.entries[0].contextIds[0] = 'contexte-maison'; }],
    ['.entries[0].contextIds', cfg => { cfg.themes[0].target.entries[0].contextIds = ['contexte-ville', 'contexte-ville']; }],
    ['.activityIds', cfg => { (cfg.themes[0].activityIds as string[]).push('lire'); }],
    ['.showContextFilter', cfg => { cfg.themes[0].target.entries.forEach(entry => { entry.contextIds = ['contexte-ville']; }); }],
  ];
  for (const [suffix, modify] of mutate) {
    const copy = structuredClone(six);
    modify(copy);
    const result = validateCurriculum(copy);
    assert.equal(result.valid, false);
    assert.ok(result.issues.some(issue => issue.path.endsWith(suffix)), JSON.stringify(result.issues));
  }
});

test('collection descriptions can be omitted and remain empty after an export round-trip', () => {
  const themes = six.themes.map(({ descriptionFr: _, ...theme }) => theme);
  const first = validateCurriculum({ ...six, themes });
  assert.ok(first.curriculum);
  assert.ok(first.curriculum.themes?.every(theme => theme.descriptionFr === ''));
  const roundTrip = validateCurriculum(JSON.parse(JSON.stringify(first.curriculum)));
  assert.deepEqual(roundTrip.curriculum?.themes, first.curriculum.themes);
  const invalid = { ...six, themes: themes.map(theme => ({ ...theme, descriptionFr: 123 })) };
  assert.ok(validateCurriculum(invalid).issues.some(issue => issue.path.endsWith('.descriptionFr')));
});

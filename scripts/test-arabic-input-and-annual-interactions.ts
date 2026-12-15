import assert from 'node:assert/strict';
import { test } from 'node:test';
import three from '../src/curriculum/levels/3p/curriculum.json';
import six from '../src/curriculum/levels/6p/curriculum.json';
import { editArabicInput } from '../src/components/ui/arabicInputEditing';
import { annualTasks } from '../src/curriculum/annualPlan';
import { validateCurriculum } from '../src/curriculum/curriculumValidator';
import { matchesTileSequence } from '../src/curriculum/tileAssembly';

test('Arabic editing inserts at the cursor, can replace a selection and removes a mark without its base', () => {
  assert.deepEqual(editArabicInput('قِط', 3, 3, { type: 'insert', text: 'ّ' }, 20), { value: 'قِطّ', caret: 4 });
  assert.deepEqual(editArabicInput('قِطّ', 4, 4, { type: 'delete' }, 20), { value: 'قِط', caret: 3 });
  assert.deepEqual(editArabicInput('بات', 1, 2, { type: 'insert', text: 'يْ' }, 20), { value: 'بيْت', caret: 3 });
  assert.deepEqual(editArabicInput('قِطّ', 1, 3, { type: 'previous' }, 20), { value: 'قِطّ', caret: 1 });
  assert.deepEqual(editArabicInput('١🙂٢', 1, 1, { type: 'next' }, 20), { value: '١🙂٢', caret: 3 });
  assert.deepEqual(editArabicInput('١🙂٢', 3, 3, { type: 'delete' }, 20), { value: '١٢', caret: 1 });
  assert.deepEqual(editArabicInput('بيت', 3, 3, { type: 'insert', text: '؟' }, 3), { value: 'بيت', caret: 3 });
});

test('Tile correction uses the reference order including duplicates, and preserves diacritics', () => {
  assert.equal(matchesTileSequence(['بَ', 'ا', 'بَ'], ['بَ', 'ا', 'بَ']), true);
  assert.equal(matchesTileSequence(['بَ', 'بَ', 'ا'], ['بَ', 'ا', 'بَ']), false);
  assert.equal(matchesTileSequence(['ب', 'ا'], ['بَ', 'ا']), false);
  assert.equal(matchesTileSequence(['بَ'], ['بَ', 'ا']), false);
});

test('Optional interactions survive import/export and reject incompatible types', () => {
  for (const raw of [three, six]) {
    const imported = validateCurriculum(JSON.parse(JSON.stringify(raw)));
    assert.ok(imported.curriculum?.annualPlan);
    const tasks = annualTasks(imported.curriculum.annualPlan);
    assert.ok(tasks.some(task => task.kind === 'short-answer' && task.allowHandwriting));
    if (raw === three) assert.ok(tasks.some(task => task.kind === 'ordering' && task.joinTokens));
    else assert.ok(!tasks.some(task => task.kind === 'ordering' && task.joinTokens));
    const roundTrip = validateCurriculum(JSON.parse(JSON.stringify(imported.curriculum)));
    assert.ok(roundTrip.curriculum?.annualPlan);
    assert.deepEqual(annualTasks(roundTrip.curriculum.annualPlan), tasks);
  }
  const invalid = structuredClone(three);
  Object.assign(invalid.annualPlan.diagnostic.tasks[0], { allowHandwriting: true, joinTokens: 'oui' });
  const result = validateCurriculum(invalid);
  assert.ok(result.issues.some(issue => issue.path.endsWith('.allowHandwriting')));
  assert.ok(result.issues.some(issue => issue.path.endsWith('.joinTokens')));
});

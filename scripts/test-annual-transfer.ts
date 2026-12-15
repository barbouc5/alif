import assert from 'node:assert/strict';
import { test } from 'node:test';
import three from '../src/curriculum/levels/3p/curriculum.json';
import six from '../src/curriculum/levels/6p/curriculum.json';
import { annualAssessments, annualLessons, annualTasks, matchesAnnualAnswer } from '../src/curriculum/annualPlan';
import { validateCurriculum } from '../src/curriculum/curriculumValidator';
import { applyPedagogicalEvent, computeCompetencyProgressReport, type PedagogicalEvent } from '../src/curriculum/progressionService';
import { applyRecordPedagogicalEvent, createResetStoredProgressV2, validateStoredProgressV2 } from '../src/context/progressStorage';

const expected = {
  '3P': ['soukoune', 'chadda', 'demonstratifs', 'tanwin', 'locatif'],
  '6P': ['lecture-fluide', 'agent', 'regle', 'notice', 'voyelles-contexte', 'hamza', 'idee'],
} as const;
const additions = {
  '3P': ['classe-consignes', 'biblio-voyelles', 'biblio-etiquette', 'biblio-ecrire', 'biblio-demander'],
  '6P': ['reprises', 'coin-sujet', 'coin-note', 'coin-nouveau-dossier'],
} as const;
function response(id: string, suffix: string, outcome: 'correct' | 'review' | 'practiced', assisted = false): PedagogicalEvent {
  return { type: 'annual_task_submitted', activityId: id, dedupeKey: `${id}:${suffix}`,
    annualResponse: { outcome, assisted, firstTry: !assisted } };
}

for (const raw of [three, six]) {
  const code = raw === three ? '3P' : '6P';
  const { curriculum } = validateCurriculum(raw);
  assert.ok(curriculum?.annualPlan);
  const plan = curriculum.annualPlan;
  const words = annualTasks(plan);
  const lessons = annualLessons(plan);
  test(`${code} transfers are new assessments, without recycling a submission or stimulus`, () => {
    assert.deepEqual(lessons.filter(lesson => lesson.transfer).map(lesson => lesson.id).sort(),
      [...expected[code], ...additions[code]].sort());
    for (const lesson of lessons.filter(lesson => lesson.transfer)) {
      const assessment = lesson.transfer!;
      assert.equal(annualAssessments(plan).filter(candidate => candidate.id === assessment.id).length, 1);
      const taught = new Set([lesson.practice, ...lesson.practiceFollowUps ?? []].map(item => item.competencyId));
      for (const task of assessment.tasks) {
        assert.ok(taught.has(task.competencyId));
        assert.equal(task.evidenceRole, 'transfer');
        assert.ok(!lesson.modelAr.includes(task.textAr ?? task.promptFr));
        const other = words.filter(item => item.id !== task.id);
        assert.ok(other.every(item => item.promptFr !== task.promptFr), task.id);
        if (task.textAr) assert.ok(other.every(item => item.textAr !== task.textAr), task.id);
        if (task.listening?.scriptAr) assert.ok(other.every(item => item.listening?.scriptAr !== task.listening?.scriptAr), task.id);
        if (task.supportRef?.endsWith('-inedit')) {
          assert.ok(other.every(item => item.supportRef !== task.supportRef || item.evidenceRole === 'transfer'), task.id);
          assert.ok(lessons.every(item => !item.learningSteps?.some(step => step.supportRef === task.supportRef)), task.id);
        }
      }
    }
  });

  for (const id of expected[code]) {
    test(`${code} ${id} requires independent transfer plus a distinct autonomous task, including after reload`, () => {
      const lesson = lessons.find(item => item.id === id)!;
      const transfer = lesson.transfer!.tasks[0];
      const current = (evidence: ReturnType<typeof applyPedagogicalEvent> | undefined) =>
        computeCompetencyProgressReport(curriculum, evidence).find(report => report.competencyId === transfer.competencyId)?.status;
      const practice = response(lesson.practice.id, 'start', 'correct');
      const initial = applyPedagogicalEvent(undefined, practice);
      assert.equal(applyPedagogicalEvent(initial, practice), initial);
      const repeated = applyPedagogicalEvent(initial, response(lesson.practice.id, 'repeat', 'correct'));
      assert.equal(current(repeated), 'in_progress');
      const attempted = applyPedagogicalEvent(repeated, response(transfer.id, 'try', 'review'));
      const helped = applyPedagogicalEvent(attempted, response(transfer.id, 'helped', 'correct', true));
      assert.equal(current(helped), 'in_progress');
      const practiced = applyPedagogicalEvent(helped, response(transfer.id, 'saved', 'practiced'));
      assert.equal(current(practiced), 'in_progress');
      const pass = response(transfer.id, 'independent', 'correct');
      assert.equal(current(applyPedagogicalEvent(undefined, pass)), 'in_progress');
      let persisted = createResetStoredProgressV2();
      persisted = applyRecordPedagogicalEvent(persisted, practice, code);
      persisted = applyRecordPedagogicalEvent(persisted, pass, code);
      const stored = validateStoredProgressV2(JSON.parse(JSON.stringify(persisted)));
      assert.ok(stored.valid);
      assert.equal(current(stored.data.byLevel[code]?.pedagogical), 'mastered');
      assert.equal(stored.data.byLevel[code]?.pedagogical?.byAnnualTask?.[transfer.id].attempts, 1);
    });
  }
}

test('orthographic transfers preserve the required marks, initial hamza and approved spelling', () => {
  for (const [raw, id, pass, fail] of [
    [three, 'soukoune', 'يَكْ', 'يَكَ'], [three, 'chadda', 'رُّ', 'رُ'], [six, 'hamza', 'وأخذ وانطلق', 'واخذ وإنطلق'],
  ] as const) {
    const { curriculum } = validateCurriculum(raw);
    const task = annualLessons(curriculum!.annualPlan!).find(item => item.id === id)?.transfer?.tasks[0];
    assert.ok(task?.kind === 'short-answer');
    assert.equal(matchesAnnualAnswer(pass, task), true);
    assert.equal(matchesAnnualAnswer(fail, task), false);
  }
});

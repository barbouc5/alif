import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { annualLessons, annualTasks } from '../src/curriculum/annualPlan';
import { resolveCurriculumResources } from '../src/curriculum/curriculumResourceLoader';
import { buildTutorPedagogicalSnapshot } from '../src/curriculum/tutorConsultationService';
import { validateCurriculum } from '../src/curriculum/curriculumValidator';
import { applyPedagogicalEvent, computeCompetencyProgressReport, type PedagogicalEvent } from '../src/curriculum/progressionService';
import { applyCompletePathStep, applyRecordPedagogicalEvent, createResetStoredProgressV2, validateStoredProgressV2 } from '../src/context/progressStorage';

function load(level: number) {
  const result = validateCurriculum(JSON.parse(readFileSync(`src/curriculum/levels/${level}p/curriculum.json`, 'utf8')));
  assert.ok(result.curriculum?.annualPlan);
  return result.curriculum;
}

function response(activityId: string, suffix: string, outcome: 'correct' | 'review' | 'practiced', assisted = false): PedagogicalEvent {
  return { type: 'annual_task_submitted', activityId, dedupeKey: `annual:${activityId}:${suffix}`,
    annualResponse: { outcome, assisted, firstTry: !assisted } };
}

test('annual checkmarks leave the 72 historical and four new competencies unevaluated until admissible responses are submitted', () => {
  let checked = 0;
  for (let n = 2; n <= 8; n++) {
    const curriculum = load(n);
    const level = curriculum.metadata.id;
    const marked = applyCompletePathStep(createResetStoredProgressV2(), 'annual-assessments',
      curriculum.annualPlan!.finalAssessment.id, curriculum.annualPlan!.finalAssessment.id, level);
    const old = computeCompetencyProgressReport(curriculum, marked.byLevel[level]?.pedagogical);
    const competencies = new Map(annualLessons(curriculum.annualPlan!).map((lesson) => [lesson.practice.competencyId, lesson.practice.id]));
    assert.ok([...competencies.keys()].every(id => old.find(r => r.competencyId === id)?.status === 'not_evaluated'));
    let measured = marked;
    for (const [, taskId] of competencies) measured = applyRecordPedagogicalEvent(measured, response(taskId, 'answer', 'correct'), level);
    const after = computeCompetencyProgressReport(curriculum, measured.byLevel[level]?.pedagogical);
    assert.ok([...competencies.keys()].every(id => after.find(r => r.competencyId === id)?.status === 'in_progress'));
    assert.deepEqual(measured.byLevel['1P'], marked.byLevel['1P']);
    checked += competencies.size;
  }
  assert.equal(checked, 76);
});

test('failed, assisted, repeated and transfer evidence are kept distinct after reload', () => {
  const curriculum = load(6);
  const plan = curriculum.annualPlan!;
  const lesson = annualLessons(plan).find((entry) => entry.id === 'documentaire')!;
  const first = lesson.practice;
  const second = lesson.assessment.tasks[0];
  const transferCurriculum = {
    ...curriculum,
    annualPlan: { ...plan, units: plan.units.map(unit => ({
      ...unit, sequences: unit.sequences.map(sequence => ({
        ...sequence, lessons: sequence.lessons.map(item => item.id === lesson.id ? {
          ...item, assessment: { ...item.assessment, tasks: item.assessment.tasks.map(task =>
            task.id === second.id ? { ...task, evidenceRole: 'transfer' as const } : task
          ) },
        } : item),
      })),
    })) },
  };
  const current = (evidence: ReturnType<typeof applyPedagogicalEvent>) =>
    computeCompetencyProgressReport(transferCurriculum, evidence).find(r => r.competencyId === first.competencyId);
  const practiced = applyPedagogicalEvent(undefined, response(first.id, 'draft', 'practiced'));
  assert.equal(current(practiced)?.status, 'not_evaluated');
  assert.equal(applyPedagogicalEvent(practiced, { ...response(first.id, 'error', 'review'), technical: true }), practiced);
  const failed = applyPedagogicalEvent(practiced, response(first.id, 'first', 'review'));
  assert.equal(current(failed)?.status, 'to_consolidate');
  const helped = applyPedagogicalEvent(failed, response(first.id, 'retry', 'correct', true));
  assert.equal(current(helped)?.status, 'in_progress');
  const autonomous = response(first.id, 'new', 'correct');
  const trained = applyPedagogicalEvent(helped, autonomous);
  assert.equal(applyPedagogicalEvent(trained, autonomous), trained);
  const repeated = applyPedagogicalEvent(trained, response(first.id, 'legitimate-repeat', 'correct'));
  assert.equal(current(repeated)?.status, 'in_progress');
  const verified = applyPedagogicalEvent(repeated, response(second.id, 'transfer', 'correct'));
  const base = createResetStoredProgressV2();
  const stored = { ...base, byLevel: { ...base.byLevel, '6P': { masteredLetterIds: [], numbersLevel: 'level-10', pedagogical: verified } } };
  const reloaded = validateStoredProgressV2(JSON.parse(JSON.stringify(stored)));
  assert.ok(reloaded.valid);
  const evidence = reloaded.data.byLevel['6P']?.pedagogical;
  assert.ok(evidence);
  assert.equal(current(evidence)?.status, 'mastered');
  assert.equal(current(evidence)?.attemptsCount, 5);
  assert.equal(annualTasks(transferCurriculum.annualPlan).filter(t => t.id === second.id).length, 1);
});

test('legacy workshop and assessment completion preserve annual responses', () => {
  const level = '6P';
  const taskId = 'affiche-lieu-transfert';
  const sent = response(taskId, 'direct-entry', 'correct');
  const first = applyRecordPedagogicalEvent(createResetStoredProgressV2(), sent, level);
  const workshop = applyRecordPedagogicalEvent(first, { type: 'activity_started', activityId: 'lire' }, level);
  const completed = applyCompletePathStep(workshop, 'annual-assessments', 'documentaire-formatif-v2',
    'documentaire-formatif-v2', level);
  const repeated = applyRecordPedagogicalEvent(completed, response(taskId, 'guided-entry', 'correct'), level);
  const final = applyCompletePathStep(repeated, 'annual-assessments', 'documentaire-formatif-v2',
    'documentaire-formatif-v2', level);
  const progress = final.byLevel[level]?.pedagogical;
  assert.equal(progress?.byAnnualTask?.[taskId].attempts, 2);
  assert.deepEqual(progress?.byPath['annual-assessments'].completedStepIds, ['documentaire-formatif-v2']);
  assert.equal(applyRecordPedagogicalEvent(final, sent, level), final);
  const curriculum = load(6);
  const summary = buildTutorPedagogicalSnapshot(curriculum, resolveCurriculumResources(curriculum), final.byLevel[level]).globalSummary;
  assert.equal(summary.totalAttemptsCount, 2);
  assert.equal(summary.totalErrorsCount, 0);
});

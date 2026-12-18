import { test } from 'node:test';
import assert from 'node:assert/strict';
import { curriculumManager } from '../src/curriculum/curriculumRegistry';
import { annualLessons, annualPracticeTasks, annualTasks, annualAssessments, ANNUAL_ASSESSMENT_PATH } from '../src/curriculum/annualPlan';
import { lessonStatus, resumeProgram, unitProgress } from '../src/curriculum/programNavigation';
import { createDefaultStoredProgressV2, getLevelProgress, applySaveAnnualWriting, applySaveAnnualLearning } from '../src/context/progressStorage';
import { createEmptyLevelPedagogicalProgress } from '../src/curriculum/progressionService';

test('Validated inventory and real resume positions on every level', () => {
  const totals = {plans:0, units:0, lessons:0, steps:0, assessments:0, tasks:0, activities:0};
  for(const id of ['1P','2P','3P','4P','5P','6P','7P','8P'] as const) {
    const curriculum = curriculumManager.resolveCurriculum(id).curriculum;
    assert.equal(curriculum.metadata.code,id);
    totals.activities+=curriculum.activities.filter(a=>a.enabled).length;
    const plan=curriculum.annualPlan;
    if(!plan) { assert.equal(id,'1P'); continue; }
    const lessons=annualLessons(plan);
    totals.plans++;
    totals.units+=plan.units.length;
    totals.lessons+=lessons.length;
    totals.assessments+=annualAssessments(plan).length;
    totals.tasks+=annualTasks(plan).length;
    const state=createDefaultStoredProgressV2(id);
    const data=getLevelProgress(state,id);
    assert.equal(resumeProgram(plan,data,[{lessonId:'deleted'}])?.lessonId, lessons[0].id);
    for(const lesson of lessons){
      const lessonId=lesson.id;
      const all=annualPracticeTasks(lesson);
      for(const step of lesson.learningSteps??[]){
        totals.steps++;
        const migrated=getLevelProgress(applySaveAnnualLearning(state,id,lessonId,step.id,false),id);
        const saved=resumeProgram(plan,migrated,[{lessonId,stepId:'obsolete'}]);
        assert.equal(saved?.stepId,step.id);
        assert.equal(saved?.lessonId,lessonId);
        if(step.kind==='demonstrate'){
          const frame=step.frames.length-1;
          assert.equal(resumeProgram(plan,migrated,[{lessonId,stepId:step.id,frame}])?.frame,frame);
          assert.equal(resumeProgram(plan,migrated,[{lessonId,stepId:step.id,frame:99}])?.frame,0);
        }
      }
      if(!lesson.learningSteps?.length){
        const taskId=all.at(-1)!.id;
        assert.equal(resumeProgram(plan,data,[{lessonId,taskId}])?.taskId,taskId);
        assert.equal(resumeProgram(plan,data,[{lessonId,taskId:'obsolete'}])?.taskId,undefined);
      }
      const draft=getLevelProgress(applySaveAnnualWriting(state,id,all[0].id,{draft:'أَ'}),id);
      assert.equal(lessonStatus(lesson,draft).passed,false);
    }
  }
  console.log(totals);
});

test('Recency wins over declaration order, stale and completed entries are skipped, no implicit mastery',()=>{
  const plan=curriculumManager.resolveCurriculum('3P').curriculum.annualPlan!;
  const lessons=annualLessons(plan);
  const [a,b]=lessons;
  const point=(l:typeof a)=>({lessonId:l.id,stepId:l.learningSteps![1].id});
  const progress=getLevelProgress(createDefaultStoredProgressV2('3P'),'3P');
  assert.equal(resumeProgram(plan,progress,[point(b),point(a)])?.lessonId,b.id);
  const done={...progress,annualLearning:{[b.id]:{stepId:point(b).stepId,finished:true as const}}};
  assert.equal(resumeProgram(plan,done,[point(b),point(a)])?.lessonId,a.id);
  assert.equal(unitProgress([a,b],done).ratio,0);
  const evidence=createEmptyLevelPedagogicalProgress();
  const passed={...progress,pedagogical:{...evidence,byPath:{[ANNUAL_ASSESSMENT_PATH]:{pathId:ANNUAL_ASSESSMENT_PATH,startedAt:'2026-12-18',lastActivityAt:'2026-12-18',completedStepIds:[b.assessment.id]}}}};
  assert.equal(unitProgress([a,b],passed).ratio,50);
  assert.equal(resumeProgram(plan,passed,[point(b),point(a)])?.lessonId,a.id);
  assert.equal(unitProgress([],progress).ratio,undefined);
});


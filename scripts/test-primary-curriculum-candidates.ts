import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { resolveToolInstanceConfig, validateCurriculumActivitiesCompatibility } from '../src/curriculum/activityConfig';
import { resolveCurriculumRefreshCandidates } from '../src/curriculum/curriculumRefresh';
import { annualAssessments, annualLessons, annualTasks, resolveAnnualLessonLocation } from '../src/curriculum/annualPlan';
import { createCurriculumManager, curriculumManager } from '../src/curriculum/curriculumRegistry';
import { resolveCurriculumResources } from '../src/curriculum/curriculumResourceLoader';
import { validateCurriculum } from '../src/curriculum/curriculumValidator';
import { resolveActivityLaunchTarget, resolveCurriculumNavEntries } from '../src/curriculum/navigationConfig';
import { resolveStaticResourceAudio } from '../src/curriculum/pedagogicalResources';
import type { ResolvedPracticeConfig } from '../src/curriculum/practiceConfig';
import type { AudioManifest } from '../src/utils/audioInventory';

const json = (file: string) => JSON.parse(readFileSync(file, 'utf8'));
const manifest = json('public/audio/manifest.json') as AudioManifest;
const baseline = json('src/curriculum/levels/1p/curriculum.json');
const levels = [3, 4, 5, 6, 7, 8];

for (const level of levels) {
  test(`${level}P publié et résolu avec les ressources locales`, () => {
    const key = `${level}P`;
    const raw = json(`src/curriculum/levels/${level}p/curriculum.json`);
    const validation = validateCurriculum(raw);
    assert.ok(validation.curriculum, JSON.stringify(validation.issues));
    assert.equal(validation.curriculum.metadata.status, 'active');
    assert.equal(curriculumManager.hasCurriculum(key), true);

    const manager = createCurriculumManager({ '1P': baseline, [key]: raw });
    const { curriculum, resolvedLevelId } = manager.resolveCurriculum(key);
    assert.equal(resolvedLevelId, key);
    const resources = resolveCurriculumResources(curriculum, manifest);
    assert.deepEqual(resources.packValidationIssues, []);
    assert.deepEqual(validateCurriculumActivitiesCompatibility(curriculum, resources.lexicalCatalog, { resources }).issues, []);
    const entries = resolveCurriculumNavEntries(curriculum, 28).filter((entry) => entry.targetSection !== 'home');
    assert.equal(entries.length, 3);
    for (const entry of entries) {
      if (level === 3 || level === 6) {
        assert.ok(entry.annualCollection && entry.annualCollection.length >= 2);
        for (const notion of entry.annualCollection) {
          assert.deepEqual({ unitId: notion.unit.id, lessonId: notion.lesson.id },
            resolveAnnualLessonLocation(curriculum.annualPlan, notion.lessonId));
        }
      } else {
        assert.ok(entry.activityIds.length);
        assert.ok(entry.targetActivityId && resolveActivityLaunchTarget(curriculum, entry.targetActivityId).ok);
      }
    }
    assert.deepEqual(resolveCurriculumRefreshCandidates(curriculum, resources), []);
    for (const activity of curriculum.activities) {
      const route = resolveActivityLaunchTarget(curriculum, activity.id);
      assert.ok(route.ok, JSON.stringify(route));
      const tool = resolveToolInstanceConfig(curriculum, activity.id, { resources });
      assert.ok(tool.ok, JSON.stringify(tool));
    }

    const dictation = resolveToolInstanceConfig(curriculum, 'dictee', { resources });
    assert.ok(dictation.ok);
    const dictationItems = (dictation.config as ResolvedPracticeConfig).difficulties[0].items;
    assert.ok(dictationItems.length >= 3);
    for (const item of dictationItems) {
      const file = resolveStaticResourceAudio(item.audioKeys, resources);
      assert.ok(file && existsSync('public/' + file.replace(/^\/+/, '')), item.id);
    }
    const reading = resolveToolInstanceConfig(curriculum, 'lire', { resources });
    assert.ok(reading.ok);
    const readingItems = (reading.config as ResolvedPracticeConfig).difficulties[0].items;
    assert.equal(readingItems.length, 4);
    assert.ok(readingItems.every((item) => !item.hasStaticAudio &&
      /[\u064b-\u0652]/.test(item.text) && item.id.startsWith(`p${level}-`)));
  });
}

for (const level of [2, ...levels]) {
  test(`${level}P conserve les leçons, les bilans et les références audio après import`, () => {
    const levelId = `${level}P`;
    const { curriculum } = curriculumManager.resolveCurriculum(levelId);
    const plan = curriculum.annualPlan;
    assert.ok(plan);
    const lessons = annualLessons(plan);
    assert.ok(lessons.length >= 8);
    const transfers = level === 3 ? 10 : level === 6 ? 11 : 0;
    assert.equal(lessons.filter(lesson => lesson.transfer).length, transfers);
    assert.equal(annualAssessments(plan).length, lessons.length + plan.units.length + 2 + transfers);
    const { audioCatalog } = resolveCurriculumResources(curriculum, manifest);
    for (const support of plan.supports ?? []) {
      if (!support.audioId) continue;
      const audio = audioCatalog.resolve(support.audioId);
      assert.ok(audio?.language === 'ar' && existsSync(`public/${audio.path}`), support.id);
    }
    for (const item of annualTasks(plan)) {
      assert.ok(curriculum.competencies?.some((skill) => skill.id === item.competencyId));
      if (!item.listening) continue;
      assert.ok(item.listening.scriptAr, item.id);
      if (item.listening.audioId) {
        const audio = audioCatalog.resolve(item.listening.audioId);
        assert.ok(audio?.language === 'ar' && existsSync(`public/${audio.path}`), item.id);
      } else {
        assert.ok(item.listening.dynamicNeedFr || item.listening.allowNeutralReading, item.id);
      }
    }
  });
}

test('Import v1 accepte le 1P historique et rejette une évaluation et un atelier incohérents', () => {
  assert.equal(validateCurriculum(baseline).curriculum?.annualPlan, undefined);
  const draft = json('src/curriculum/levels/4p/curriculum.json');
  const lesson = draft.annualPlan.units[0].sequences[0].lessons[0];
  lesson.activityIds = ['n-existe-pas'];
  lesson.assessment.tasks[0].correctIndex = 100;
  const result = validateCurriculum(draft);
  assert.equal(result.valid, false);
  assert.ok(result.issues.some((issue) => issue.path.endsWith('.activityIds[0]') && issue.code === 'INVALID_ANNUAL_PLAN'));
  assert.ok(result.issues.some((issue) => issue.path.endsWith('.correctIndex') && issue.code === 'INVALID_ANNUAL_PLAN'));
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import fixture from './fixtures/pedagogical-tools-4p/curriculum.json';
import level1p from '../src/curriculum/levels/1p/curriculum.json';
import { validateCurriculum } from '../src/curriculum/curriculumValidator';
import { resolveCurriculumResources } from '../src/curriculum/curriculumResourceLoader';
import { resolveToolInstanceConfig, validateCurriculumActivitiesCompatibility } from '../src/curriculum/activityConfig';
import { normalizeDiscoveredCurriculumEntries } from '../src/curriculum/curriculumDiscovery';
import { resolveNumbersInstanceConfig } from '../src/curriculum/numbersConfig';
import { resolveActivityLaunchTarget, resolveAlphabetShortcut } from '../src/curriculum/navigationConfig';
import { resolveCurriculumLearningPaths } from '../src/curriculum/learningPaths';
import { buildActivePedagogicalContext, buildTutorPedagogicalSnapshot } from '../src/curriculum/tutorConsultationService';
import { KNOWN_TOOL_IDS, TOOL_DEFINITIONS } from '../src/curriculum/toolRegistry';
import { createDefaultLevelProgress } from '../src/context/progressStorage';
import { buildStaticTreasureDeck } from '../src/utils/treasureGameEngine';
import { getSessionSeenWords } from '../src/utils/pedagogicalContentService';

const audio = JSON.parse(readFileSync('public/audio/manifest.json', 'utf8'));

function validated(raw: unknown) {
  const result = validateCurriculum(raw);
  assert.ok(result.valid, JSON.stringify(result.issues));
  return result.curriculum;
}

test('le 4P résout ses 23 instances, ses 14 modes et le contexte actif des neuf outils', () => {
  const curriculum = validated(fixture);
  const resources = resolveCurriculumResources(curriculum, audio);
  assert.deepEqual(resources.packValidationIssues, []);
  assert.deepEqual(validateCurriculumActivitiesCompatibility(curriculum, undefined, { resources }).issues, []);
  const modes = new Set<string>();
  const tools = new Set<string>();
  assert.equal(curriculum.activities.length, 23);
  for (const activity of curriculum.activities) {
    const route = resolveActivityLaunchTarget(curriculum, activity.id);
    const config = resolveToolInstanceConfig(curriculum, activity.id, { resources });
    assert.ok(route.ok, activity.id);
    assert.ok(config.ok, activity.id);
    const context = buildActivePedagogicalContext(curriculum, activity.id, { outcome: 'practiced' });
    assert.ok(context);
    assert.equal(context.activityId, activity.id);
    assert.equal(context.schoolLevelId, '4P');
    assert.equal(context.languageId, 'ar');
    assert.equal(context.disciplineId, 'arabe-audit');
    assert.equal(context.toolId, activity.toolId);
    assert.equal(context.mode, activity.mode);
    assert.equal(context.outcome, 'practiced');
    tools.add(context.toolId);
    modes.add(`${context.toolId}/${context.mode}`);
  }
  assert.deepEqual([...tools].sort(), [...KNOWN_TOOL_IDS].sort());
  assert.deepEqual([...modes].sort(), TOOL_DEFINITIONS.flatMap((tool) =>
    tool.modes.map((mode) => `${tool.id}/${mode.id}`)).sort());
  const paths = resolveCurriculumLearningPaths(curriculum);
  assert.equal(paths.find((path) => path.config.id === 'atelier-audit')?.steps.length, 3);
  const path = { pathId: 'atelier-audit', stepId: 'ecrire', activityId: 'audit-copie-mots', difficultyId: 'ecriture-audit' };
  const context = buildActivePedagogicalContext(curriculum, path.activityId,
    { difficultyId: 'ecriture-audit', resourceId: 'ressource-courante', outcome: 'practiced' }, path);
  assert.deepEqual(context?.path, { pathId: path.pathId, stepId: path.stepId, difficultyId: path.difficultyId });
  assert.deepEqual(context?.objectiveIds, ['entrainer']);
  assert.deepEqual(context?.competencyIds, ['assembler-ecrire']);
  assert.equal(context?.resourceId, 'ressource-courante');
  assert.equal(buildActivePedagogicalContext(curriculum, 'audit-word-builder', {}, path)?.path, undefined);
  assert.equal(buildActivePedagogicalContext(curriculum, 'missing', {}), null);
});

test('les raccourcis valident la cible et ignorent les choix implicites ambigus', () => {
  const curriculum = validated(fixture);
  assert.equal(resolveAlphabetShortcut(curriculum, 'audit-alphabet', 'traceActivityId'), 'audit-calligraphy');
  assert.equal(resolveAlphabetShortcut(curriculum, 'audit-alphabet', 'quizActivityId'), 'audit-qcm-lettres');
  const source = fixture.activities.find((item) => item.id === 'audit-alphabet')!;
  const withParams = (params: Record<string, unknown>) => ({ ...fixture, activities: fixture.activities.map((item) =>
    item.id === source.id ? { ...item, params } : item) });
  assert.equal(resolveAlphabetShortcut(validated(withParams({})), 'audit-alphabet', 'quizActivityId'), undefined);
  for (const destination of ['missing', 'audit-word-builder', false]) {
    assert.equal(validateCurriculum(withParams({ quizActivityId: destination })).valid, false);
  }
  const disabled = fixture.activities.map((activity) => activity.id === 'audit-qcm-lettres'
    ? { ...activity, enabled: false } : activity);
  const invalid = validateCurriculum({ ...fixture, activities: disabled });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.issues.some((issue) => issue.path.includes('quizActivityId')));
});

test('les profils numériques appliquent les bornes et les valeurs réelles du lot', () => {
  const curriculum = validated(fixture);
  const resources = resolveCurriculumResources(curriculum, audio);
  const result = resolveNumbersInstanceConfig(curriculum, 'audit-numbers-beginner', resources.audioCatalog, resources);
  assert.ok(result.ok);
  assert.deepEqual(result.config.difficulties.map((difficulty) => difficulty.values), [[1, 3, 5, 7], [5, 7, 9]]);
  assert.deepEqual(result.config.difficulties.map((difficulty) => difficulty.choicesCount), [2, 3]);
});

test('le bilan des activités historiques et le contexte actif utilisent le même registre', () => {
  const curriculum = validated(level1p);
  const resources = resolveCurriculumResources(curriculum, audio);
  const summary = buildTutorPedagogicalSnapshot(curriculum, resources, createDefaultLevelProgress('1P'));
  assert.equal(summary.activities.length, 11);
  for (const activity of summary.activities) {
    const active = buildActivePedagogicalContext(curriculum, activity.activityId, {});
    assert.ok(active);
    assert.equal(activity.toolId, active.toolId);
    assert.equal(activity.mode, active.mode);
  }
});

test('la découverte et la résolution d’instance restent génériques de 5P à 8P', () => {
  const discovery = normalizeDiscoveredCurriculumEntries(['5P', '6P', '7P', '8P'].map((level) => ({
    relativePath: `levels/${level.toLowerCase()}/curriculum.json`,
    rawPayload: { ...fixture, metadata: { ...fixture.metadata, id: level, code: level, programId: `alif-${level.toLowerCase()}-audit` } },
  })));
  assert.deepEqual(discovery.issues, []);
  assert.deepEqual(discovery.records.map((record) => record.levelId), ['5P', '6P', '7P', '8P']);
  for (const source of Object.values(discovery.sources)) {
    const curriculum = validated(source);
    assert.ok(curriculum.activities.every((activity) => resolveActivityLaunchTarget(curriculum, activity.id).ok));
  }
});

test('le Coffre ne marque aucune répétition dans l’historique d’une autre instance', () => {
  const first = '4P:audit-treasure-first';
  const second = '4P:audit-treasure-second';
  assert.ok(buildStaticTreasureDeck({ difficulty: 'easy', count: 2, manifest: audio, scope: first }).length > 0);
  assert.ok(getSessionSeenWords(first).size > 0);
  assert.equal(getSessionSeenWords(second).size, 0);
  assert.deepEqual(buildStaticTreasureDeck({ difficulty: 'easy', count: 2, manifest: audio, scope: second, allowedEntries: [] }), []);
});

import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import raw from './fixtures/tools-06-07-practice.fixture.json';
import { validateCurriculum } from '../src/curriculum/curriculumValidator';
import { validateCurriculumActivitiesCompatibility, resolveToolInstanceConfig } from '../src/curriculum/activityConfig';
import { resolveCurriculumResources } from '../src/curriculum/curriculumResourceLoader';
import { resolveActivityLaunchTarget } from '../src/curriculum/navigationConfig';
import { resolveStaticResourceAudio } from '../src/curriculum/pedagogicalResources';
import { createEmptyLevelPedagogicalProgress, applyPedagogicalEvent } from '../src/curriculum/progressionService';
import type { ResolvedPracticeConfig } from '../src/curriculum/practiceConfig';
import type { AudioManifest } from '../src/utils/audioInventory';
import { buildLexicalId } from '../src/utils/lexicalCatalog';
import { DrawingSurface } from '../src/components/ui/DrawingSurface';
import { WritingSlateGame } from '../src/components/games/WritingSlateGame';
import { drawStrokeOnContext, getCanvasCoordinates } from '../src/components/ui/drawingInk';
import { createCurriculumManager } from '../src/curriculum/curriculumRegistry';
import { CurriculumProvider } from '../src/curriculum/CurriculumContext';
import { ProgressProvider } from '../src/context/ProgressContext';

const manifest = JSON.parse(readFileSync('public/audio/manifest.json', 'utf8')) as AudioManifest;
const validation = validateCurriculum(raw);
assert.ok(validation.curriculum, JSON.stringify(validation.issues));
const curriculum = validation.curriculum;
const resources = resolveCurriculumResources(curriculum, manifest);

function resolve(id: string, bundle = resources) {
  const result = resolveToolInstanceConfig(curriculum, id, { resources: bundle, expectedMode: 'practice' });
  assert.ok(result.ok, JSON.stringify(result));
  return result.config as ResolvedPracticeConfig;
}

test('POC hors découverte, validé pour tous les outils et routé par instance', () => {
  assert.equal(curriculum.metadata.status, 'disabled');
  const engine = validateCurriculumActivitiesCompatibility(curriculum, undefined, { resources });
  assert.deepEqual(engine.issues, []);
  const pending = validateCurriculumActivitiesCompatibility(curriculum, undefined, {
    resources: resolveCurriculumResources(curriculum, null),
  });
  assert.deepEqual(pending.issues, []);
  for (const activity of curriculum.activities) {
    const route = resolveActivityLaunchTarget(curriculum, activity.id, { difficultyId: activity.defaultDifficultyId });
    assert.ok(route.ok);
    assert.equal(route.activityId, activity.id);
    if (activity.toolId === 'writing-slate') assert.equal(route.routeTargetId, 'calligraphy');
  }
});

test('Ressources composées et variantes, longueur et difficulté isolées', () => {
  assert.ok(resolve('ecriture-lettres').difficulties[0].items.some((entry) => entry.text === 'ـسـ'));
  assert.ok(resolve('ecriture-syllabes').difficulties[0].items.some((entry) => entry.text === 'بَا'));
  assert.ok(resolve('ecriture-mots').difficulties[0].items.some((entry) => entry.text === 'أَسَد'));
  assert.ok(resolve('ecriture-phrases').difficulties[0].items.some((entry) => entry.text === 'هَذَا أَسَدٌ.'));
  const writing = resolve('ecriture-mots');
  assert.equal(writing.difficulties[1].items.length, 2);
  assert.ok(writing.difficulties[1].items.every((item) => item.baseLetterCount! <= 3));
  assert.equal(writing.difficulties[1].questionsPerSession, 1);
  assert.deepEqual(writing.difficulties[0].items, resolve('copie-mots').difficulties[0].items);
  assert.notEqual(writing.activityId, resolve('copie-mots').activityId);
  assert.ok(resolve('completer-mots').difficulties[0].items.every((entry) => entry.slateItemIds?.length));
});

test('Dictée avec fichiers existants uniquement, échec si tous les audios manquent', () => {
  const dictation = resolve('dictee-mots').difficulties[0];
  for (const item of dictation.items) {
    const file = resolveStaticResourceAudio(item.audioKeys, resources);
    assert.ok(file && existsSync('public/' + file.replace(/^\/+/, '')));
  }
  const [withAudio] = dictation.items;
  const key = withAudio.audioKeys[0];
  const mixed = resolveCurriculumResources(curriculum, { ...manifest, entries: { [key]: manifest.entries[key] } });
  assert.deepEqual(resolve('dictee-mots', mixed).difficulties[0].items.map((item) => item.id), [withAudio.id]);
  const invalid = resolveCurriculumResources(curriculum, { ...manifest, entries: {} });
  assert.equal(resolveToolInstanceConfig(curriculum, 'dictee-mots', { resources: invalid }).ok, false);
  assert.ok(resources.sentenceItems.every((item) => !item.hasStaticAudio));
});

test('Copie d’un mot lexical uniquement textuel, refus du même mot en dictée', () => {
  const text = 'رَمَادٌ';
  const id = buildLexicalId(text);
  const pack = 'src/curriculum/resources/ar/mock-lexical.json';
  const doc = structuredClone(raw);
  const candidate = validateCurriculum({
    ...doc,
    resourceRefs: { ...doc.resourceRefs, lexicalPackRefs: [pack] },
    resourceSets: [...doc.resourceSets, { id: 'mot-sans-audio', labelFr: 'Mot textuel', contentType: 'word', itemIds: [id] }],
    activities: doc.activities.map((activity) =>
      ['copie-mots', 'dictee-mots'].includes(activity.id)
        ? { ...activity, resourceSetId: 'mot-sans-audio' }
        : activity
    ),
  }).curriculum!;
  const bundle = resolveCurriculumResources(candidate, manifest, {
    packDataOverrides: { [pack]: { entries: [{ id, arabicText: text, translationFr: 'Cendre' }] } },
  });
  assert.deepEqual(bundle.packValidationIssues, []);
  const copy = resolveToolInstanceConfig(candidate, 'copie-mots', { resources: bundle });
  assert.ok(copy.ok);
  const items = (copy.config as ResolvedPracticeConfig).difficulties[0].items;
  assert.equal(items[0].text, text);
  assert.equal(items[0].hasStaticAudio, false);
  assert.equal(resolveToolInstanceConfig(candidate, 'dictee-mots', { resources: bundle }).ok, false);
});

test('Activité d’écriture rendue en RTL avec le contenu arabe conservé en un bloc', () => {
  const active = { ...raw, metadata: { ...raw.metadata, status: 'active' } };
  const manager = createCurriculumManager({ '3P': active });
  const element = React.createElement(WritingSlateGame, { activityId: 'ecriture-phrases', onBack: () => {} });
  const html = renderToStaticMarkup(React.createElement(CurriculumProvider, {
    manager, initialLevelId: '3P', children: React.createElement(ProgressProvider, null, element),
  }));
  assert.match(html, /lang="ar" dir="rtl"[^>]*>هَذَا أَسَدٌ\.<\/div>/);
  assert.match(html, /Modèle à reproduire/);
  assert.match(html, /Zone d’écriture/);
});

test('Surface commune et coordonnées normalisées à deux tailles', () => {
  const event = {
    clientX: 160, clientY: 110,
    currentTarget: { width: 600, height: 300, getBoundingClientRect: () => ({ left: 10, top: 10, width: 300, height: 200 }) },
  } as Parameters<typeof getCanvasCoordinates>[0];
  assert.deepEqual(getCanvasCoordinates(event), { normX: 50, normY: 50, px: 300, py: 150 });
  event.currentTarget.width = 320;
  assert.deepEqual(getCanvasCoordinates(event), { normX: 50, normY: 50, px: 160, py: 150 });
  const noOp = () => {};
  const html = renderToStaticMarkup(React.createElement(DrawingSurface, {
    onPointerDown: noOp, onPointerMove: noOp, onPointerEnd: noOp,
  }));
  assert.match(html, /<canvas style="touch-action:none">/);
  let compositeMode = '';
  const ctx = {
    save: noOp, restore: noOp, beginPath: noOp, arc: noOp,
    fill(this: CanvasRenderingContext2D) { compositeMode = this.globalCompositeOperation; },
  } as unknown as CanvasRenderingContext2D;
  drawStrokeOnContext(ctx, { mode: 'eraser', color: '#000', width: 6, points: [{ x: 1, y: 1 }] });
  assert.equal(compositeMode, 'destination-out');
});

test('Écriture comptée par instance, difficulté et ressource, sans réussite mesurée', () => {
  const progress = applyPedagogicalEvent(createEmptyLevelPedagogicalProgress(), {
    type: 'exercise_completed', toolId: 'writing-slate', mode: 'practice', measurable: false,
    activityId: 'ecriture-mots', difficultyId: 'mots-courts', resourceId: resolve('ecriture-mots').difficulties[1].items[0].id,
    contentType: 'word',
  });
  assert.equal(progress.byActivity['ecriture-mots'].exercisesCompleted, 1);
  assert.equal(progress.byActivity['ecriture-mots'].measurableExercisesCompleted, 0);
  assert.equal(progress.byActivity['ecriture-mots'].attemptsCount, 0);
  assert.equal(progress.byActivity['copie-mots'], undefined);
});

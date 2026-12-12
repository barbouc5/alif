import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import raw1p from '../src/curriculum/levels/1p/curriculum.json';
import raw2p from '../src/curriculum/levels/2p/curriculum.json';
import rawTools from './fixtures/tools-06-07-practice.fixture.json';
import { PedagogicalCategoryView } from '../src/components/MiniGamesHub';
import { buildPedagogicalNavItems, isPedagogicalNavItemActive } from '../src/components/ui/BottomPedagogicalNav';
import { CurriculumProvider } from '../src/curriculum/CurriculumContext';
import { createCurriculumManager, DEFAULT_CURRICULUM_SOURCES } from '../src/curriculum/curriculumRegistry';
import { validateCurriculum } from '../src/curriculum/curriculumValidator';
import {
  MAX_MAIN_PEDAGOGICAL_CATEGORIES,
  resolveActivityLaunchTarget,
  resolveCurriculumNavEntries,
  resolveHomePresentation,
} from '../src/curriculum/navigationConfig';

const home = raw1p.themes.find((theme) => theme.id === 'home')!;
const theme = (id: string, activityIds: string[], order: number) => ({
  id, activityIds, order, titleFr: id, descriptionFr: 'Choisis une activité',
  icon: 'book-open', tone: 'sky', enabled: true, showOnHome: true, showInNav: false,
});
const fixture = (count: number) => ({
  ...raw1p,
  homePresentation: { ...raw1p.homePresentation, secondaryCtaTarget: { kind: 'section', section: 'games' } },
  themes: [home, ...raw1p.activities.slice(0, count).map(({ id }, index) => theme('groupe-' + index, [id], count - index))],
});

test('Une à six catégories, même sélection et même ordre sur les deux surfaces', () => {
  for (let count = 1; count <= MAX_MAIN_PEDAGOGICAL_CATEGORIES; count += 1) {
    const parsed = validateCurriculum(fixture(count));
    assert.ok(parsed.valid, JSON.stringify(parsed.issues));
    const homeEntries = resolveCurriculumNavEntries(parsed.curriculum, 28, 'home');
    const dockEntries = resolveCurriculumNavEntries(parsed.curriculum, 28, 'dock');
    assert.equal(homeEntries.filter(({ kind }) => kind !== 'section').length, count);
    assert.deepEqual(homeEntries.map(({ id }) => id), dockEntries.map(({ id }) => id));
    assert.equal(homeEntries[1]?.id, 'groupe-' + (count - 1));
  }
});

test('Sept catégories sont refusées, une catégorie masquée et Accueil sont hors du total', () => {
  const data = fixture(7);
  const rejected = validateCurriculum(data);
  assert.equal(rejected.valid, false);
  assert.ok(rejected.issues.some(({ code, path }) => code === 'TOO_MANY_MAIN_CATEGORIES' && path === '$.themes'));
  data.themes[7].showOnHome = false;
  assert.equal(validateCurriculum(data).valid, true);
  data.themes[7].showInNav = true;
  assert.equal(validateCurriculum(data).valid, false);
});

test('Cibles hors groupe ou inconnues, groupe vide, doublons et difficulté inexistante refusés', () => {
  const doc = fixture(2);
  const check = (candidate: unknown, code: string) => {
    const result = validateCurriculum(candidate);
    assert.equal(result.valid, false);
    assert.ok(result.issues.some((issue) => issue.code === code), JSON.stringify(result.issues));
  };
  for (const [replacement, code] of [
    [theme('groupe-1', ['activite-absente'], 2), 'THEME_ACTIVITY_MISMATCH'],
    [theme('groupe-1', ['numbers', 'numbers'], 2), 'DUPLICATE_ACTIVITY_ID'],
    [theme('groupe-1', ['alphabet'], 2), 'THEME_ACTIVITY_MISMATCH'],
    [theme('groupe-1', [], 2), 'INVALID_THEMES'],
    [{ ...theme('groupe-1', ['numbers'], 2), target: { kind: 'game', gameId: 'memory' } }, 'THEME_ACTIVITY_MISMATCH'],
    [{ ...theme('groupe-1', ['numbers'], 2), target: { kind: 'activity', activityId: 'numbers', difficultyId: 'absente' } }, 'UNKNOWN_DEFAULT_DIFFICULTY'],
  ] as const) check({ ...doc, themes: [...doc.themes.slice(0, 2), replacement] }, code);
  check({ ...doc, homePresentation: { ...doc.homePresentation,
    secondaryCtaTarget: { kind: 'category', categoryId: 'absente' } } }, 'UNKNOWN_TARGET_CATEGORY');
});

test('Ouverture directe, catégorie multi-outils, retour au parent et filtrage des activités désactivées', () => {
  const base = fixture(0);
  const ids = ['numbers', 'vocal', 'calligraphy'];
  const doc = {
    ...base,
    themes: [home, theme('ensemble', ids, 1), theme('direct', ['alphabet'], 2)],
    homePresentation: { ...base.homePresentation, secondaryCtaTarget: { kind: 'category', categoryId: 'ensemble' } },
  };
  const parsed = validateCurriculum(doc);
  assert.ok(parsed.valid);
  const curriculum = parsed.curriculum;
  const entries = resolveCurriculumNavEntries(curriculum, 28, 'dock');
  const category = entries.find(({ id }) => id === 'ensemble')!;
  const direct = entries.find(({ id }) => id === 'direct')!;
  assert.equal(direct.kind, 'activity');
  assert.equal(direct.targetActivityId, 'alphabet');
  assert.equal(category.kind, 'category');
  assert.deepEqual(category.activityIds, ids);
  assert.equal(resolveHomePresentation(curriculum).secondaryCtaAvailable, true);
  assert.deepEqual(ids.map((id) => {
    const launch = resolveActivityLaunchTarget(curriculum, id);
    assert.ok(launch.ok);
    const items = buildPedagogicalNavItems(28, curriculum, 'dock');
    const active = items.filter((item) => isPedagogicalNavItemActive(item, 'home', null, id));
    assert.deepEqual(active.map(({ key }) => key), ['ensemble']);
    assert.ok(isPedagogicalNavItemActive(active[0], 'home', null, null, 'ensemble'));
    return launch.routeTargetId;
  }), ['numbers', 'vocal', 'calligraphy']);
  const manager = createCurriculumManager({ '1P': doc });
  const html = renderToStaticMarkup(React.createElement(CurriculumProvider, {
    manager, initialLevelId: '1P', children: React.createElement(PedagogicalCategoryView, {
      category, onStartGame: () => {}, onStartActivity: () => {}, onBack: () => {},
    }),
  }));
  assert.match(html, /aria-label="Retour"/);
  for (const id of ids) assert.ok(html.includes(raw1p.activities.find((activity) => activity.id === id)!.labelFr));
  assert.ok(!html.includes(raw1p.activities.find((activity) => activity.id === 'memory')!.labelFr));
  const partial = validateCurriculum({ ...doc, activities: doc.activities.map((activity) =>
    ['vocal', 'calligraphy'].includes(activity.id) ? { ...activity, enabled: false } : activity) });
  assert.ok(partial.valid);
  const remaining = resolveCurriculumNavEntries(partial.curriculum, 28, 'dock').find((item) => item.id === 'ensemble')!;
  assert.equal(remaining.kind, 'activity');
  assert.deepEqual(remaining.activityIds, ['numbers']);
  assert.equal(resolveActivityLaunchTarget(partial.curriculum, 'vocal').ok, false);
});

test('1P, 2P et 3P local couvrent exactement leurs activités, sans modifier les références de parcours', () => {
  for (const raw of [raw1p, raw2p, DEFAULT_CURRICULUM_SOURCES['3P']].filter(Boolean)) {
    const result = validateCurriculum(raw);
    assert.ok(result.valid, JSON.stringify(result.issues));
    const curriculum = result.curriculum;
    const menus = resolveCurriculumNavEntries(curriculum, 28, 'dock').filter((menu) => menu.kind !== 'section');
    assert.ok(menus.length <= MAX_MAIN_PEDAGOGICAL_CATEGORIES);
    assert.deepEqual(menus.flatMap((menu) => menu.activityIds).sort(),
      curriculum.activities.filter((activity) => activity.enabled).map(({ id }) => id).sort());
    for (const path of curriculum.learningPaths ?? []) {
      for (const { activityId, difficultyId } of path.steps) {
        assert.ok(resolveActivityLaunchTarget(curriculum, activityId, { difficultyId }).ok);
      }
    }
  }
  const validated = validateCurriculum(rawTools);
  assert.ok(validated.valid);
  assert.equal(validated.curriculum.learningPaths?.[0].steps.length, 4);
});

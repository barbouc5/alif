import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import raw1p from '../src/curriculum/levels/1p/curriculum.json';
import raw2p from '../src/curriculum/levels/2p/curriculum.json';
import rawTools from './fixtures/tools-06-07-practice.fixture.json';
import { NumbersView } from '../src/components/NumbersView';
import { PedagogicalSubnav, PedagogicalSubnavContext } from '../src/components/ui/PedagogicalSubnav';
import { buildPedagogicalNavItems, isPedagogicalNavItemActive } from '../src/components/ui/BottomPedagogicalNav';
import { ProgressProvider } from '../src/context/ProgressContext';
import { CurriculumProvider } from '../src/curriculum/CurriculumContext';
import { createCurriculumManager, DEFAULT_CURRICULUM_SOURCES } from '../src/curriculum/curriculumRegistry';
import { validateCurriculum } from '../src/curriculum/curriculumValidator';
import { annualLessons, resolveAnnualLessonLocation } from '../src/curriculum/annualPlan';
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
  check({ ...doc, themes: [home, {
    ...theme('groupe', ['numbers'], 1), target: { kind: 'activity', activityId: 'absente' },
  }] }, 'UNKNOWN_TARGET_ACTIVITY');
  check({
    ...doc,
    themes: [home, { ...theme('groupe', ['numbers', 'alphabet'], 1),
      target: { kind: 'section', section: 'numbers' } }],
    activities: doc.activities.map((activity) =>
      activity.id === 'numbers' ? { ...activity, enabled: false } : activity),
  }, 'DISABLED_DEFAULT_ACTIVITY');
  check({ ...doc, homePresentation: { ...doc.homePresentation,
    secondaryCtaTarget: { kind: 'category', categoryId: 'absente' } } }, 'UNKNOWN_TARGET_CATEGORY');
});

test('Ouverture directe, ordre du sous-menu multi-outils et sélection du parent et de l’activité', () => {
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
  assert.equal(category.targetActivityId, 'numbers');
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
  const renderSubnav = (entry: typeof category, activeActivityId: string) => renderToStaticMarkup(
    React.createElement(CurriculumProvider, {
      manager, initialLevelId: '1P', children: React.createElement(PedagogicalSubnav, {
        category: entry, activeActivityId, onSelect: () => {},
      }),
    }),
  );
  const html = renderSubnav(category, 'vocal');
  assert.match(html, /aria-label="Activités de la catégorie ensemble"/);
  const labels = ids.map((id) => raw1p.activities.find((activity) => activity.id === id)!.labelFr);
  assert.deepEqual(Array.from(html.matchAll(/<button[^>]* title="([^"]+)"/g), (match) => match[1]), labels);
  assert.ok(html.includes(`title="${labels[1]}" aria-current="page"`));
  assert.match(html, /\bwhitespace-nowrap\b/);
  assert.doesNotMatch(html, /\b(?:truncate|overflow-x-auto)\b/);
  assert.ok(!html.includes(raw1p.activities.find((activity) => activity.id === 'memory')!.labelFr));
  assert.equal(renderSubnav(direct, 'alphabet'), '');
  const partial = validateCurriculum({ ...doc, activities: doc.activities.map((activity) =>
    ['vocal', 'calligraphy'].includes(activity.id) ? { ...activity, enabled: false } : activity) });
  assert.ok(partial.valid);
  const remaining = resolveCurriculumNavEntries(partial.curriculum, 28, 'dock').find((item) => item.id === 'ensemble')!;
  assert.equal(remaining.kind, 'activity');
  assert.deepEqual(remaining.activityIds, ['numbers']);
  assert.equal(resolveActivityLaunchTarget(partial.curriculum, 'vocal').ok, false);
});

test('La cible explicite prime sur l’ordre du lot et transmet sa difficulté', () => {
  const doc = fixture(0);
  const result = validateCurriculum({
    ...doc,
    themes: [home, { ...theme('menu', ['alphabet', 'numbers'], 1),
      target: { kind: 'activity', activityId: 'numbers', difficultyId: 'level-20' } }],
  });
  assert.ok(result.valid, JSON.stringify(result.issues));
  const menu = resolveCurriculumNavEntries(result.curriculum, 28, 'dock').find(({ id }) => id === 'menu')!;
  assert.deepEqual(menu.activityIds, ['alphabet', 'numbers']);
  assert.equal(menu.targetActivityId, 'numbers');
  assert.equal(menu.targetDifficultyId, 'level-20');
});

test('Fusion sous le titre, plage unique masquée et commandes numériques préservées', () => {
  const base = fixture(0);
  const original = raw1p.activities.find(({ id }) => id === 'numbers')!;
  function renderNumbers(difficulties: typeof original.difficulties, grouped = true) {
    const doc = {
      ...base,
      activities: base.activities.map((activity) => activity.id === 'numbers' ? { ...activity, difficulties } : activity),
      themes: [home, theme('mixte', ['numbers', 'calligraphy'], 1)],
    };
    const parsed = validateCurriculum(doc);
    assert.ok(parsed.valid, JSON.stringify(parsed.issues));
    const category = resolveCurriculumNavEntries(parsed.curriculum, 28, 'dock').find(({ id }) => id === 'mixte')!;
    const manager = createCurriculumManager({ '1P': doc });
    return renderToStaticMarkup(React.createElement(ProgressProvider, {
      manager,
      storage: null,
      children: React.createElement(CurriculumProvider, {
        manager,
        initialLevelId: '1P',
        children: React.createElement(PedagogicalSubnavContext.Provider, {
          value: grouped ? { category, activeActivityId: 'numbers', onSelect() {} } : null,
          children: React.createElement(NumbersView, { activityId: 'numbers' }),
        }),
      }),
    }));
  }

  const grouped = renderNumbers(original.difficulties.slice(0, 1));
  const order = ['<h1', 'aria-label="Activités de la catégorie mixte"', 'aria-label="Choisir un nombre',
    'aria-label="Changer de mode. Mode actuel : Apprendre"'];
  let previous = -1;
  for (const token of order) {
    const index = grouped.indexOf(token);
    assert.ok(index > previous, token);
    previous = index;
  }
  assert.match(grouped, /title="Les chiffres" aria-current="page"[^>]*>0 à 10<\/button>/);
  assert.doesNotMatch(grouped, /aria-label="Niveau des nombres"/);
  const multiDifficulty = renderNumbers(original.difficulties);
  assert.match(multiDifficulty, /aria-label="Niveau des nombres"/);
  assert.equal((multiDifficulty.match(/role="radio"/g) ?? []).length, 2);
  const standalone = renderNumbers(original.difficulties, false);
  assert.doesNotMatch(standalone, /aria-label="Activités de la catégorie/);
  assert.match(standalone, /aria-label="Niveau des nombres"/);
  for (const html of [grouped, standalone]) {
    assert.equal((html.match(/aria-haspopup="dialog"/g) ?? []).length, 2);
    assert.match(html, /aria-label="Choisir un nombre[^"]*" aria-haspopup="dialog"/);
    assert.match(html, /aria-label="Changer de mode\. Mode actuel : Apprendre" aria-haspopup="dialog" aria-expanded="false"/);
    assert.doesNotMatch(html.slice(html.indexOf(order[3])), />0 à 10</);
  }
});

test('Navigation 1P, 2P et 3P local, parcours conservés et plages numériques distinctes', () => {
  for (const raw of [raw1p, raw2p, DEFAULT_CURRICULUM_SOURCES['3P']].filter(Boolean)) {
    const result = validateCurriculum(raw);
    assert.ok(result.valid, JSON.stringify(result.issues));
    const curriculum = result.curriculum;
    const menus = resolveCurriculumNavEntries(curriculum, 28, 'dock').filter((menu) => menu.kind !== 'section');
    assert.ok(menus.length <= MAX_MAIN_PEDAGOGICAL_CATEGORIES);
    const availableIds = curriculum.activities.filter((activity) => activity.enabled).map(({ id }) => id);
    const visibleIds = menus.flatMap((menu) => menu.activityIds);
    const ranges = menus.find((menu) => menu.activityIds.includes('numbers-beginner'));
    if (ranges && curriculum.metadata.id === '3P') {
      assert.deepEqual(ranges.activityIds, ['numbers-beginner', 'numbers-intermediate', 'numbers-advanced']);
      assert.equal(ranges.targetActivityId, 'numbers-beginner');
      assert.ok(resolveActivityLaunchTarget(curriculum, 'numbers').ok);
      assert.deepEqual(availableIds.filter((id) => !visibleIds.includes(id)), ['numbers']);
    } else if (curriculum.metadata.id === '3P' && curriculum.annualPlan) {
      const plan = curriculum.annualPlan;
      const linkedIds = new Set(annualLessons(plan).flatMap((lesson) => lesson.activityIds ?? []));
      assert.deepEqual([...linkedIds].sort(), availableIds.sort());
      for (const id of linkedIds) assert.ok(resolveActivityLaunchTarget(curriculum, id).ok);
      assert.equal(menus.length, 3);
      for (const menu of menus) {
        assert.ok(menu.annualCollection && menu.annualCollection.length >= 2);
        for (const notion of menu.annualCollection) {
          assert.deepEqual({ unitId: notion.unit.id, lessonId: notion.lesson.id }, resolveAnnualLessonLocation(plan, notion.lessonId));
        }
      }
    } else {
      assert.deepEqual(visibleIds.sort(), availableIds.sort());
    }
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

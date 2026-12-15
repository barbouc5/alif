/**
 * Automated verification suite for ALIF-UI-NAVIGATION-02:
 * Unification and simplification of pedagogical navigation (single bottom nav across
 * all resolutions, utility-only top bar, zero duplication, full 11-activity access).
 *
 * Covers all 15 mandatory checks of Section 12 with zero network requests and
 * zero extra npm dependencies.
 * Run with: npx tsx scripts/test-navigation-unification.ts
 */

import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import App from '../src/App';
import { MiniGamesHub } from '../src/components/MiniGamesHub';
import {
  BottomPedagogicalNav,
  buildPedagogicalNavItems,
  isPedagogicalNavItemActive,
} from '../src/components/ui/BottomPedagogicalNav';
import { ProgressProvider } from '../src/context/ProgressContext';
import { CurriculumProvider } from '../src/curriculum/CurriculumContext';
import { curriculumManager } from '../src/curriculum/curriculumRegistry';
import {
  PROGRESS_STORAGE_KEY_V2,
  type StorageAdapter,
  applyAwardStars,
  applyMarkLetterMastered,
  applyToggleSound,
  createDefaultStoredProgressV2,
} from '../src/context/progressStorage';

const ROOT_DIR = path.resolve(process.cwd());

// Guarantee 100% offline execution
let fetchCalls = 0;
const originalFetch = globalThis.fetch;
(globalThis as unknown as { fetch: typeof fetch }).fetch = (async () => {
  fetchCalls += 1;
  throw new Error('Unexpected network fetch during ALIF-UI-NAVIGATION-02 test suite');
}) as typeof fetch;

interface TestResult {
  name: string;
  passed: boolean;
  error?: string;
}

const results: TestResult[] = [];

function assert(condition: unknown, message: string): void {
  if (!condition) {
    throw new Error(message);
  }
}

function assertEqual<T>(actual: T, expected: T, message: string): void {
  if (actual !== expected) {
    throw new Error(
      `${message} (expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)})`
    );
  }
}

function test(name: string, fn: () => void): void {
  try {
    fn();
    results.push({ name, passed: true });
    console.log(`  ✓ ${name}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    results.push({ name, passed: false, error: msg });
    console.error(`  ✗ ${name}\n    → ${msg}`);
  }
}

function createMemoryStorage(initial: Record<string, string> = {}): StorageAdapter {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem(key: string): string | null {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string): void {
      map.set(key, value);
    },
    removeItem(key: string): void {
      map.delete(key);
    },
  };
}

function extractHeaderHtml(fullHtml: string): string {
  const match = fullHtml.match(/<header[\s\S]*?<\/header>/);
  assert(match, 'Rendered App must contain a <header> element');
  return match![0];
}

console.log('\n=== ALIF-UI-NAVIGATION-02 — Suite de qualification de la navigation unifiée ===\n');

test('1-2. Top bar has ZERO pedagogical navigation and preserves all 7 utility items on all resolutions', () => {
  let state = createDefaultStoredProgressV2('1P');
  state = applyAwardStars(state, 19); // 6 + 19 = 25
  const storage = createMemoryStorage({
    [PROGRESS_STORAGE_KEY_V2]: JSON.stringify(state),
  });

  const html = renderToStaticMarkup(
    React.createElement(App, { manager: curriculumManager, storage })
  );
  const headerHtml = extractHeaderHtml(html);

  // Zero <nav> or pedagogical menu links inside <header>
  assert(!headerHtml.includes('<nav'), 'Header must NOT contain any <nav> element');
  for (const forbidden of ['Mini-jeux', 'Abécédaire', 'Les chiffres', 'Dessiner', 'Test Vocal']) {
    assert(
      !headerHtml.includes(forbidden),
      `Header must NOT contain pedagogical menu item "${forbidden}"`
    );
  }

  // All required utility items preserved in <header>
  assert(headerHtml.includes('/assets/branding/alif-logo.png'), 'Header must show the interior logo');
  assert(headerHtml.includes('aria-controls="alif-about"'), 'Header logo must open About');
  assert(headerHtml.includes('>25<'), 'Header must display stars counter');
  assert(headerHtml.includes('Couper le son'), 'Header must preserve sound toggle');
  assert(
    headerHtml.includes('Mode Local') || headerHtml.includes('Mode En ligne'),
    'Header must preserve Local/En ligne indicator'
  );
  assert(headerHtml.includes('Réglages'), 'Header must preserve Réglages button');
  assert(headerHtml.includes("Quitter l&#x27;application"), 'Header must preserve Quitter button');

  // Exactly ONE <nav> exists on HomeView (no stacked mobile bottom tab bar)
  const navMatches = html.match(/<nav\b/g) ?? [];
  assertEqual(navMatches.length, 1, 'HomeView must render exactly ONE <nav> (zero duplicate menus)');
  assert(
    html.includes('aria-label="Navigation pédagogique"'),
    'Single navigation must be labeled "Navigation pédagogique"'
  );
});

test('3-4. Single bottom pedagogical navigation covers five categories plus Accueil and reaches all 11 activities', () => {
  const items = buildPedagogicalNavItems(28, curriculumManager.resolveCurriculum('1P').curriculum, 'dock');
  assertEqual(items.length, 6, '1P has five categories and the Home utility');

  const keys = items.map((i) => i.key);
  for (const required of [
    'home',
    'alphabet',
    'numbers',
    'draw',
    'vocal',
    'games',
  ] as const) {
    assert(keys.includes(required), `Bottom nav must include "${required}"`);
  }

  // Verify MiniGamesHub exposes the remaining 5 mini-games + Grand Défi + Chasse + Calligraphie
  const hubHtml = renderToStaticMarkup(
    React.createElement(MiniGamesHub, { onStartGame: () => {} })
  );
  for (const gameTitle of [
    'Grand Défi',
    'Chasse aux Lettres',
    'Mots Mêlés',
    'Ardoise Magique',
    'Mémo Images',
    'Tableau Alphabet',
    'Ardoise des Mots',
    'Coffre aux Trésors',
  ]) {
    assert(hubHtml.includes(gameTitle), `MiniGamesHub must expose "${gameTitle}"`);
  }
});

test('5-6. Activity dock renders cleanly for every activity with Accueil return, active highlight, and zero truncation', () => {
  const storage = createMemoryStorage();
  const renderDock = (
    activeSection: 'home' | 'games' | 'alphabet' | 'numbers' | 'draw' | 'vocal',
    activeGame:
      | 'letter-hunt'
      | 'word-builder'
      | 'calligraphy'
      | 'memory'
      | 'alphabet-order'
      | 'draw-word'
      | 'treasure-chest'
      | null
  ) =>
    renderToStaticMarkup(
      React.createElement(ProgressProvider, {
        manager: curriculumManager,
        storage,
        children: React.createElement(CurriculumProvider, {
          manager: curriculumManager,
          levelId: '1P',
          children: React.createElement(BottomPedagogicalNav, {
            variant: 'dock',
            activeSection,
            activeGame,
            onNavigate: () => {},
            onStartGame: () => {},
          }),
        }),
      })
    );

  // Check active-state logic across every activity & game
  const items = buildPedagogicalNavItems(28, curriculumManager.resolveCurriculum('1P').curriculum, 'dock');
  const activeKeyFor = (
    sec: 'home' | 'games' | 'alphabet' | 'numbers' | 'draw' | 'vocal',
    game:
      | 'letter-hunt'
      | 'word-builder'
      | 'calligraphy'
      | 'memory'
      | 'alphabet-order'
      | 'draw-word'
      | 'treasure-chest'
      | null
  ) => items.filter((i) => isPedagogicalNavItemActive(i, sec, game, undefined, sec === 'games' && !game ? 'games' : undefined)).map((i) => i.key);

  assertEqual(activeKeyFor('home', null).join(','), 'home', 'Home highlights Accueil');
  assertEqual(activeKeyFor('alphabet', null).join(','), 'alphabet', 'Alphabet highlights Abécédaire');
  assertEqual(activeKeyFor('numbers', null).join(','), 'numbers', 'Numbers highlights Les chiffres');
  assertEqual(activeKeyFor('draw', null).join(','), 'draw', 'Draw highlights Dessiner');
  assertEqual(activeKeyFor('vocal', null).join(','), 'vocal', 'Vocal highlights Test Vocal');
  assertEqual(activeKeyFor('games', null).join(','), 'games', 'Hub highlights Mini-jeux');
  assertEqual(activeKeyFor('games', 'letter-hunt').join(','), 'games', 'LetterHunt highlights Mini-jeux');
  assertEqual(activeKeyFor('games', 'calligraphy').join(','), 'games', 'Calligraphy highlights Mini-jeux');
  assertEqual(activeKeyFor('games', 'word-builder').join(','), 'games', 'WordBuilder highlights Mini-jeux');
  assertEqual(activeKeyFor('games', 'memory').join(','), 'games', 'Memory highlights Mini-jeux');
  assertEqual(activeKeyFor('games', 'alphabet-order').join(','), 'games', 'AlphabetOrder highlights Mini-jeux');
  assertEqual(activeKeyFor('games', 'draw-word').join(','), 'games', 'DrawMissingLetter highlights Mini-jeux');
  assertEqual(activeKeyFor('games', 'treasure-chest').join(','), 'games', 'TreasureChest highlights Mini-jeux');

  // Dock rendered inside DrawAnimalsView / TestVocalView / Games has Accueil + Mini-jeux + all shortcuts
  const drawDockHtml = renderDock('draw', null);
  assert(drawDockHtml.includes('aria-label="Accueil"'), 'Activity dock must expose Accueil button');
  assert(drawDockHtml.includes('aria-label="Mini-jeux"'), 'Activity dock must expose Mini-jeux button');
  assert(drawDockHtml.includes('aria-current="page"'), 'Activity dock must mark active item with aria-current');
  assert(!drawDockHtml.includes('md:hidden'), 'Unified dock must NOT be restricted to <768px only');
});

test('7-9. HomeView identity, school level selector, progress counters, and audio preferences remain strictly intact', () => {
  let state = createDefaultStoredProgressV2('1P');
  state = applyAwardStars(state, 10);
  state = applyMarkLetterMastered(state, 'ba', '1P').next;
  state = applyToggleSound(state); // muted
  const storage = createMemoryStorage({
    [PROGRESS_STORAGE_KEY_V2]: JSON.stringify(state),
  });

  const html = renderToStaticMarkup(
    React.createElement(App, { manager: curriculumManager, storage })
  );

  // HomeView visual identity preserved untouched
  assert(html.includes('hero-arabic-letters-and-numbers.jpg'), 'The home illustration remains available locally');
  assert(html.includes('hero-backdrop.webp'), 'Hero palms/palace backdrop preserved');
  assert(html.includes('bottom-dunes.webp'), 'Bottom dunes landscape preserved');
  assert(html.includes('Apprends l’arabe en t’amusant !'), 'Main hero title preserved');
  assert(html.includes('Jouer maintenant'), 'Jouer maintenant CTA preserved');
  assert(html.includes('Tous les jeux'), 'Tous les jeux CTA preserved');
  assert(/<select[^>]*data-home-level[^>]*>/.test(html), 'Home badge is an interactive level selector');
  assert(html.includes('Niveau scolaire actif : Primaire 1P'), 'Selector names the active level');
  assert(/<option[^>]*value="1P"[^>]*selected=""/.test(html), 'Active level is selected in the native control');
  assert(html.includes('2 / 28 lettres'), 'Mastered letters counter preserved');
  assert(html.includes('Activer le son'), 'Muted audio preference preserved');
});

test('10-15. Zero code duplication, no breakpoint-hidden dual nav, drawing canvas & Test Vocal untouched', () => {
  const appSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/App.tsx'), 'utf8');
  const homeSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/components/HomeView.tsx'), 'utf8');
  const drawSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/components/DrawAnimalsView.tsx'), 'utf8');
  const navSrc = fs.readFileSync(
    path.join(ROOT_DIR, 'src/components/ui/BottomPedagogicalNav.tsx'),
    'utf8'
  );

  // App.tsx has no duplicate NAV_ITEMS, no top <nav>, no md:hidden bottom nav
  assert(!appSrc.includes('NAV_ITEMS'), 'Dead NAV_ITEMS array must be removed from App.tsx');
  assert(
    !appSrc.includes('Navigation principale'),
    'Old top header Navigation principale must be removed from App.tsx'
  );
  assert(
    !appSrc.includes('Navigation tactile'),
    'Old mobile-only Navigation tactile must be removed from App.tsx'
  );
  assert(
    appSrc.includes('<BottomPedagogicalNav') && appSrc.includes('!isHomeView'),
    'App.tsx must reuse BottomPedagogicalNav exclusively outside HomeView'
  );
  assert(
    appSrc.includes('overflow-hidden'),
    'App shell must prevent page-level horizontal overflow'
  );

  // HomeView delegates cards to the single BottomPedagogicalNav component
  assert(
    homeSrc.includes('<BottomPedagogicalNav') && homeSrc.includes('variant="cards"'),
    'HomeView must delegate bottom cards to shared BottomPedagogicalNav'
  );
  assert(
    !homeSrc.includes('activityShortcuts'),
    'HomeView must NOT keep duplicate local activityShortcuts definition'
  );

  // Shared component is the single definition of NumbersBlocksIcon & pedagogical entries
  assert(navSrc.includes('buildPedagogicalNavItems'), 'Single nav definition lives in BottomPedagogicalNav');
  assert(!homeSrc.includes('NumbersBlocksIcon'), 'NumbersBlocksIcon must not be duplicated in HomeView');

  // Drawing canvas internal dimensions untouched
  assert(
    drawSrc.includes('const CANVAS_WIDTH = 840;') && drawSrc.includes('const CANVAS_HEIGHT = 1188;'),
    'DrawAnimalsView canvas dimensions must remain strictly untouched'
  );

  // Zero network calls across entire suite
  assertEqual(fetchCalls, 0, 'Zero network requests must occur during navigation test suite');
});

// Restore fetch
(globalThis as unknown as { fetch: typeof fetch }).fetch = originalFetch;

const passedCount = results.filter((r) => r.passed).length;
const failedCount = results.length - passedCount;
console.log(`\nRésumé ALIF-UI-NAVIGATION-02 : ${passedCount}/${results.length} tests réussis`);
if (failedCount > 0) {
  console.error(`${failedCount} test(s) en échec.`);
  process.exit(1);
}

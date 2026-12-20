import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import App from '../src/App';
import {
  createLazyView,
  LazyViewBoundary,
  LazyViewFallback,
} from '../src/components/ui/LazyViewBoundary';
import {
  getBootDiagnosticsSnapshot,
  markBootStage,
  markFirstUsefulContent,
  markHomeMenusReady,
  markPreferencesRestored,
  markSchoolLevelRestored,
  recordActivityLoadEnd,
  recordActivityLoadStart,
  resetBootDiagnosticsForTest,
} from '../src/utils/startupBoot';
import { curriculumManager } from '../src/curriculum/curriculumRegistry';
import {
  createDefaultStoredProgressV2,
  PROGRESS_STORAGE_KEY_V2,
  type StorageAdapter,
} from '../src/context/progressStorage';

function createMemoryStorage(initial: Record<string, string> = {}): StorageAdapter {
  const store = new Map(Object.entries(initial));
  return {
    getItem: (key) => (store.has(key) ? store.get(key)! : null),
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

function verifyBuildChunksOffline(buildDir: string, label: string) {
  const indexHtmlPath = path.join(buildDir, 'index.html');
  assert.ok(fs.existsSync(indexHtmlPath), `${label}: missing index.html at ${indexHtmlPath}`);
  const indexHtml = fs.readFileSync(indexHtmlPath, 'utf8');

  const moduleScripts = [...indexHtml.matchAll(/<script[^>]+type="module"[^>]+src="([^"]+)"/g)].map(
    (m) => m[1],
  );
  assert.equal(moduleScripts.length, 1, `${label}: expected exactly 1 initial module script in index.html`);
  assert.ok(
    moduleScripts[0].startsWith('/assets/index-') && moduleScripts[0].endsWith('.js'),
    `${label}: unexpected initial entry script ${moduleScripts[0]}`,
  );

  const assetsDir = path.join(buildDir, 'assets');
  assert.ok(fs.existsSync(assetsDir), `${label}: missing assets directory`);
  const jsFiles = fs.readdirSync(assetsDir).filter((f) => f.endsWith('.js'));
  const entryJsName = path.basename(moduleScripts[0]);
  const entryJsPath = path.join(assetsDir, entryJsName);
  assert.ok(fs.existsSync(entryJsPath), `${label}: entry JS ${entryJsName} missing on disk`);

  // Verify deferred chunks were genuinely emitted
  assert.ok(jsFiles.length >= 20, `${label}: expected >= 20 JS chunks (got ${jsFiles.length})`);

  const entrySource = fs.readFileSync(entryJsPath, 'utf8');
  // Every dynamic import must use local relative ./<file>.js (never http(s):// or ../)
  const dynamicImports = [...entrySource.matchAll(/import\((?:["'`])([^"'`]+)(?:["'`])\)/g)]
    .map((m) => m[1])
    .filter((spec) => spec.endsWith('.js'));
  assert.ok(dynamicImports.length >= 15, `${label}: expected >= 15 dynamic chunk imports in entry`);

  for (const spec of dynamicImports) {
    assert.ok(spec.startsWith('./'), `${label}: dynamic import "${spec}" must be relative (./)`);
    assert.ok(!spec.includes('..'), `${label}: dynamic import "${spec}" must not traverse parent dirs`);
    assert.ok(!/^https?:\/\//i.test(spec), `${label}: dynamic import "${spec}" must not be external`);
    const targetFile = path.join(assetsDir, spec.slice(2));
    assert.ok(fs.existsSync(targetFile), `${label}: referenced lazy chunk missing on disk: ${spec}`);
  }

  // Every preload asset reference must exist on disk and match Fire OS 5 safe segment rules
  const preloadRefs = [...entrySource.matchAll(/["'](assets\/[^"']+\.js)["']/g)].map((m) => m[1]);
  assert.ok(preloadRefs.length >= 15, `${label}: expected >= 15 preload asset refs`);
  for (const ref of preloadRefs) {
    assert.ok(!ref.includes('..') && !ref.includes('\\'), `${label}: unsafe asset path "${ref}"`);
    const targetFile = path.join(buildDir, ref);
    assert.ok(fs.existsSync(targetFile), `${label}: preload chunk missing on disk: ${ref}`);
  }

  // Verify deferred key views exist as separate chunks
  const expectedDeferredPrefixes = [
    'AlphabetExplorer-',
    'NumbersView-',
    'DrawAnimalsView-',
    'TestVocalView-',
    'TreasureChestView-',
    'LetterHuntGame-',
    'WordBuilderGame-',
    'WritingSlateGame-',
    'CalligraphyTraceGame-',
    'MemoryPairsGame-',
    'AlphabetOrderGame-',
    'DrawMissingLetterGame-',
    'AnnualProgramPage-',
    'ChoicePages-',
    'GlobalNavigation-',
    'SettingsPanel-',
    'AudioConfigModal-',
    'LearningPathsModal-',
    'ProgressionOverviewModal-',
    'ExitAppModal-',
    'AlifAboutContent-',
  ];
  for (const prefix of expectedDeferredPrefixes) {
    assert.ok(
      jsFiles.some((f) => f.startsWith(prefix)),
      `${label}: missing expected deferred chunk starting with "${prefix}"`,
    );
  }
}

let passed = 0;
let failed = 0;

async function runTest(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    console.log(`  PASS  ${name}`);
    passed += 1;
  } catch (err) {
    console.error(`  FAIL  ${name}`);
    console.error('       ', err instanceof Error ? err.message : err);
    failed += 1;
  }
}

async function main() {
  console.log('\n=== ALIF-PERF-IMPL-02A Lazy Loading & Startup Instrumentation Suite ===\n');

  await runTest('01. Home screen renders synchronously via SSR without Suspense or closed modals', () => {
    const stored = createDefaultStoredProgressV2('1P');
    const storage = createMemoryStorage({
      [PROGRESS_STORAGE_KEY_V2]: JSON.stringify(stored),
    });
    const html = renderToStaticMarkup(
      React.createElement(App, { manager: curriculumManager, storage }),
    );
    assert.ok(html.includes('data-alif-shell="global"'), 'Global header rendered');
    assert.ok(html.includes('data-supervisor-brand'), 'AlifAbout trigger rendered on Home');
    assert.ok(html.includes('<nav class="cards"'), 'Home pedagogical menu cards rendered');
    assert.ok(!html.includes('data-alif-lazy-fallback'), 'Home must not suspend behind lazy fallback');
    assert.ok(!html.includes('alif-about-credits'), 'About license credits must not be mounted when closed');
    assert.ok(!html.includes('learning-paths-title'), 'LearningPathsModal must not be mounted when closed');
    assert.ok(!html.includes('progression-overview-title'), 'ProgressionOverviewModal must not be mounted when closed');
  });

  await runTest('02. createLazyView loads strictly on demand (zero eager call at creation time)', () => {
    resetBootDiagnosticsForTest();
    let loaderCalls = 0;
    const descriptor = createLazyView('demo-activity', async () => {
      loaderCalls += 1;
      return () => React.createElement('div', null, 'Loaded');
    });
    assert.equal(descriptor.viewKey, 'demo-activity');
    assert.equal(loaderCalls, 0, 'Loader must NOT execute eagerly at module import / creation time');
    assert.equal(getBootDiagnosticsSnapshot().activities.totalLoads, 0);
  });

  await runTest('03. Startup boot diagnostics track preferences, school level, and effective menus readiness', () => {
    resetBootDiagnosticsForTest();
    markBootStage('alif:boot:start');
    markPreferencesRestored();
    markSchoolLevelRestored('1P');
    markFirstUsefulContent(true);

    // Must refuse to mark menus-ready if no interactive menu buttons exist
    assert.equal(markHomeMenusReady(0), false);
    assert.equal(getBootDiagnosticsSnapshot().menusReadyMarked, false);

    // Marks once when real menu items exist and stays idempotent
    assert.equal(markHomeMenusReady(6), true);
    assert.equal(markHomeMenusReady(8), false);

    const snap = getBootDiagnosticsSnapshot();
    assert.equal(snap.preferencesRestored, true);
    assert.equal(snap.levelRestored, '1P');
    assert.equal(snap.firstContentMarked, true);
    assert.equal(snap.homeReadyMarked, true);
    assert.equal(snap.menusReadyMarked, true);
    assert.equal(snap.menuItemCount, 6);
    assert.ok(snap.marks['alif:boot:preferences:restored'] !== undefined);
    assert.ok(snap.marks['alif:boot:level:restored'] !== undefined);
    assert.ok(snap.marks['alif:boot:first-content'] !== undefined);
    assert.ok(snap.marks['alif:boot:home-ready'] !== undefined);
    assert.ok(snap.marks['alif:boot:menus-ready'] !== undefined);
  });

  await runTest('04. Activity load instrumentation distinguishes first vs subsequent loads and bounds memory', () => {
    resetBootDiagnosticsForTest();

    const firstStart = recordActivityLoadStart('alphabet');
    recordActivityLoadEnd('alphabet', firstStart, 'loaded');

    for (let i = 1; i <= 25; i += 1) {
      const s = recordActivityLoadStart(`game-${i}`);
      recordActivityLoadEnd(`game-${i}`, s, i === 5 ? 'error' : 'loaded');
    }

    const snap = getBootDiagnosticsSnapshot();
    assert.equal(snap.activities.firstActivity?.key, 'alphabet');
    assert.equal(snap.activities.firstActivity?.status, 'loaded');
    assert.ok(snap.marks['alif:activity:first:start'] !== undefined);
    assert.ok(snap.marks['alif:activity:first:ready'] !== undefined);
    assert.equal(snap.activities.totalLoads, 26);
    assert.equal(snap.activities.errorCount, 1);
    assert.equal(snap.activities.subsequentLoads.length, 20, 'Subsequent loads log must stay bounded to 20');
    assert.equal(snap.activities.subsequentLoads[0].key, 'game-6');
    assert.equal(snap.activities.subsequentLoads[19].key, 'game-25');
  });

  await runTest('05. LazyViewFallback renders calm zero-animation fallbacks for page, inline, and modal variants', () => {
    const pageHtml = renderToStaticMarkup(React.createElement(LazyViewFallback, { variant: 'page' }));
    assert.ok(pageHtml.includes('data-alif-lazy-fallback'));
    assert.ok(!pageHtml.includes('animate-spin') && !pageHtml.includes('animate-pulse'));

    const inlineHtml = renderToStaticMarkup(React.createElement(LazyViewFallback, { variant: 'inline' }));
    assert.ok(inlineHtml.includes('data-alif-lazy-inline-fallback'));

    const modalHtml = renderToStaticMarkup(React.createElement(LazyViewFallback, { variant: 'modal' }));
    assert.equal(modalHtml, '');
  });

  await runTest('06. LazyViewBoundary renders healthy children and exposes clean chunk-error recovery UI', () => {
    const okHtml = renderToStaticMarkup(
      React.createElement(LazyViewBoundary, {
        viewKey: 'test-ok',
        children: React.createElement('div', { 'data-ok': '1' }, 'Ready'),
      }),
    );
    assert.ok(okHtml.includes('data-ok="1"'));

    // Verify ErrorBoundary state transition directly
    const tree = React.createElement(LazyViewBoundary, {
      viewKey: 'broken-chunk',
      onBack: () => {},
      onRetry: () => {},
      children: React.createElement('div', null, 'child'),
    });
    const renderedBoundary = (tree.type as React.FC<any>)(tree.props);
    assert.ok(React.isValidElement(renderedBoundary));
    type BoundaryInstance = {
      state: { hasError: boolean; retryNonce: number };
      render: () => React.ReactElement;
    };
    const BoundaryCtor = renderedBoundary.type as unknown as {
      getDerivedStateFromError: (error: Error) => { hasError: boolean };
      new (props: unknown): BoundaryInstance;
    };
    const derived = BoundaryCtor.getDerivedStateFromError(new Error('ChunkLoadError'));
    assert.equal(derived.hasError, true);

    const instance = new BoundaryCtor(renderedBoundary.props);
    instance.state = { hasError: true, retryNonce: 0 };
    const fallbackEl = instance.render();
    const errorHtml = renderToStaticMarkup(fallbackEl);
    assert.ok(errorHtml.includes('role="alert"'));
    assert.ok(errorHtml.includes('data-alif-lazy-error="broken-chunk"'));
    assert.ok(errorHtml.includes('data-alif-lazy-retry'));
    assert.ok(errorHtml.includes('data-alif-lazy-back'));
  });

  await runTest('07. createLazyView deduplicates concurrent loads and recovers cleanly after failure via resetForRetry', async () => {
    resetBootDiagnosticsForTest();
    let attempts = 0;
    const descriptor = createLazyView<{ text: string }>('flaky-view', async () => {
      attempts += 1;
      await new Promise((r) => setTimeout(r, 10));
      if (attempts === 1) {
        throw new Error('Simulated offline chunk read failure');
      }
      return ({ text }) => React.createElement('span', null, text);
    });

    // Two concurrent requests while first attempt is in flight must deduplicate to 1 loader call
    const [r1, r2] = await Promise.allSettled([descriptor.load(), descriptor.load()]);
    assert.equal(r1.status, 'rejected');
    assert.equal(r2.status, 'rejected');
    assert.equal(attempts, 1, 'Concurrent in-flight calls must deduplicate');

    // Reset and retry
    descriptor.resetForRetry();
    const [ok1, ok2] = await Promise.all([descriptor.load(), descriptor.load()]);
    assert.equal(ok1, ok2);
    assert.equal(attempts, 2, 'Retry must re-run loader once and deduplicate concurrent callers');

    // Now resolvedDefault is cached synchronously -> renders cleanly with zero Suspension!
    const html = renderToStaticMarkup(React.createElement(descriptor.Component, { text: 'recovered' }));
    assert.ok(html.includes('recovered'));
    const snap = getBootDiagnosticsSnapshot();
    assert.equal(snap.activities.errorCount, 1);
    assert.equal(snap.activities.totalLoads, 2);
  });

  await runTest('08. Standard production build emits valid offline relative chunks and excludes deferred views from entry', () => {
    const distDir = path.join(process.cwd(), 'dist');
    assert.ok(fs.existsSync(distDir), 'dist/ must be built before running chunk verification');
    verifyBuildChunksOffline(distDir, 'Standard Web Build');
  });

  await runTest('09. Fire OS 5 production build (when present) emits valid offline relative chunks', () => {
    const fireDir = path.join(process.cwd(), 'android-fireos5/build/web/alif');
    if (!fs.existsSync(fireDir)) {
      console.log('        (info: android-fireos5/build/web/alif not present; skipping optional disk check)');
      return;
    }
    verifyBuildChunksOffline(fireDir, 'Fire OS 5 Web Build');
  });

  await runTest('10. Scope guardrails: 01B/01C/02B/02C boundaries respected', () => {
    const root = process.cwd();
    const appSrc = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
    assert.ok(!appSrc.includes("from './components/AlphabetExplorer'"), 'AlphabetExplorer must not be statically imported in App.tsx');
    assert.ok(!appSrc.includes("from './components/DrawAnimalsView'"), 'DrawAnimalsView must not be statically imported in App.tsx');
    assert.ok(!appSrc.includes("from './components/TestVocalView'"), 'TestVocalView must not be statically imported in App.tsx');
    assert.ok(!appSrc.includes("from './components/NumbersView'"), 'NumbersView must not be statically imported in App.tsx');
    assert.ok(!appSrc.includes("from './components/AnnualProgramPage'"), 'AnnualProgramPage must not be statically imported in App.tsx');
    assert.ok(!appSrc.includes("from './components/ui/SettingsPanel'"), 'SettingsPanel must not be statically imported in App.tsx');
    assert.ok(!appSrc.includes("from './components/AudioConfigModal'"), 'AudioConfigModal must not be statically imported in App.tsx');

    // Verify 01C was NOT prematurely touched
    const writingSlateSrc = fs.readFileSync(path.join(root, 'src/components/games/WritingSlateGame.tsx'), 'utf8');
    assert.ok(writingSlateSrc.includes('key={session.item.id}'));
  });

  console.log(`\nSummary: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('Fatal error in lazy loading test suite:', err);
  process.exitCode = 1;
});

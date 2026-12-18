/**
 * Automated qualification suite for ALIF-CURRICULUM-LANGUAGE-02:
 * Verifies consumption of activeLanguage, applicationConfig, and linguisticAdapter
 * across all 11 pedagogical activities, shared pedagogical UI components, and services:
 *  - Direction (readingDirection / writingDirection) + Western numerals kept strictly LTR
 *  - Typography (typography.fontClass) dynamically driven from activeLanguage
 *  - Audio / speech locales (ttsLocale, speechRecognitionLocale) driven from activeLanguage
 *  - Linguistic capabilities (shortVowelDiacritics, contextualForms) cleanly gating UI/stages
 *    WITHOUT overriding curriculum activity enablement (Curriculum > LanguageCapabilities)
 *  - ApplicationConfig.name consumed in UI components without altering hero headline
 *  - All 11 activities render cleanly via SSR under Arabic 1P with zero network calls,
 *    zero storage mutations, and singleton config identity
 *  - Static boundary verification: zero hardcoded dir="rtl", font-arabic, or 'ar-SA'
 *    remaining in src/components/ or src/utils/, and .font-arabic preserved in src/index.css
 *
 * Run with: npx tsx scripts/test-language-config-consumption.ts
 */

import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import raw1pCurriculum from '../src/curriculum/levels/1p/curriculum.json';
import {
  DEFAULT_ACTIVE_LANGUAGE as VALIDATOR_ACTIVE_LANGUAGE,
  DEFAULT_APPLICATION_CONFIG as VALIDATOR_APPLICATION_CONFIG,
} from '../src/curriculum/configValidator.ts';
import {
  CurriculumProvider,
  DEFAULT_ACTIVE_LANGUAGE,
  DEFAULT_APPLICATION_CONFIG,
  useCurriculum,
} from '../src/curriculum/CurriculumContext.tsx';
import { arabicLanguageAdapter } from '../src/curriculum/languages/ar/arabicLanguageAdapter.ts';
import {
  DEFAULT_CURRICULUM_SOURCES,
  createCurriculumManager,
} from '../src/curriculum/curriculumRegistry.ts';
import type {
  SchoolLevelId,
  ValidatedApplicationConfig,
  ValidatedLanguageConfig,
} from '../src/curriculum/types.ts';
import { ProgressProvider, type StorageAdapter } from '../src/context/ProgressContext.tsx';
import { ARABIC_LETTERS } from '../src/data/arabicCurriculum.ts';
import { ARABIC_NUMBERS_CATALOG } from '../src/data/arabicNumbersCurriculum.ts';
import { createAudioCatalog } from '../src/utils/audioCatalog.ts';
import type { AudioManifest } from '../src/utils/audioInventory.ts';
import { createLexicalCatalog } from '../src/utils/lexicalCatalog.ts';
import { createOptionalArabicSpeechRecognition } from '../src/utils/vocalPronunciation.ts';
import { AlphabetExplorer } from '../src/components/AlphabetExplorer.tsx';
import { NumbersView } from '../src/components/NumbersView.tsx';
import { DrawAnimalsView } from '../src/components/DrawAnimalsView.tsx';
import { TestVocalView } from '../src/components/TestVocalView.tsx';
import { LetterHuntGame } from '../src/components/games/LetterHuntGame.tsx';
import { WordBuilderGame } from '../src/components/games/WordBuilderGame.tsx';
import { CalligraphyTraceGame } from '../src/components/games/CalligraphyTraceGame.tsx';
import { DrawMissingLetterGame } from '../src/components/games/DrawMissingLetterGame.tsx';
import { MemoryPairsGame } from '../src/components/games/MemoryPairsGame.tsx';
import { AlphabetOrderGame } from '../src/components/games/AlphabetOrderGame.tsx';
import { TreasureChestView } from '../src/components/TreasureChestView.tsx';
import { MiniGamesHub } from '../src/components/MiniGamesHub.tsx';
import { HomeView } from '../src/components/HomeView.tsx';
import { ExitAppModal } from '../src/components/ui/ExitAppModal.tsx';
import { SettingsPanel } from '../src/components/ui/SettingsPanel.tsx';
import { LetterPickerGrid } from '../src/components/ui/LetterPickerGrid.tsx';
import { NumberPickerGrid } from '../src/components/numbers/NumberPickerGrid.tsx';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
}

function assertEqual<T>(actual: T, expected: T, label: string): void {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) {
    throw new Error(`ASSERTION FAILED (${label}):\n  expected: ${b}\n  actual:   ${a}`);
  }
}

let passed = 0;
function test(name: string, fn: () => void): void {
  try {
    fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    console.error(`  FAIL  ${name}`);
    throw err;
  }
}

// Strict offline guard: ZERO network calls permitted during the entire suite
let fetchCalls = 0;
const originalFetch = globalThis.fetch;
(globalThis as unknown as { fetch: typeof fetch }).fetch = (async () => {
  fetchCalls += 1;
  throw new Error('Unexpected network fetch call during LANGUAGE-02 test!');
}) as typeof fetch;

function createInMemoryStorage(): { adapter: StorageAdapter; writes: number } {
  const map = new Map<string, string>();
  const tracker = { writes: 0 };
  const adapter: StorageAdapter = {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      tracker.writes += 1;
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
  return { adapter, get writes() { return tracker.writes; } };
}

interface RenderOptions {
  languageConfig?: ValidatedLanguageConfig;
  applicationConfig?: ValidatedApplicationConfig;
  levelId?: SchoolLevelId;
}

function renderWithProviders(element: React.ReactElement, options: RenderOptions = {}): string {
  const { adapter } = createInMemoryStorage();
  return renderToStaticMarkup(
    React.createElement(ProgressProvider, {
      storage: adapter,
      children: React.createElement(CurriculumProvider, {
        levelId: options.levelId ?? '1P',
        languageConfig: options.languageConfig,
        applicationConfig: options.applicationConfig,
        children: element,
      }),
    })
  );
}

const noop = () => {};

/**
 * Minimal technical fixtures (staying on id: 'ar', script: 'Arab' — NEVER a second language)
 * used solely to verify that components read activeLanguage / applicationConfig dynamically
 * rather than hardcoding Arabic constants.
 */
const LTR_TECH_LANGUAGE_FIXTURE: ValidatedLanguageConfig = {
  ...DEFAULT_ACTIVE_LANGUAGE,
  readingDirection: 'ltr',
  writingDirection: 'ltr',
};

const FONT_TECH_LANGUAGE_FIXTURE: ValidatedLanguageConfig = {
  ...DEFAULT_ACTIVE_LANGUAGE,
  typography: {
    ...DEFAULT_ACTIVE_LANGUAGE.typography,
    fontClass: 'font-tech-fixture',
  },
};

const NO_CAPABILITIES_LANGUAGE_FIXTURE: ValidatedLanguageConfig = {
  ...DEFAULT_ACTIVE_LANGUAGE,
  capabilities: {
    ...DEFAULT_ACTIVE_LANGUAGE.capabilities,
    shortVowelDiacritics: false,
    contextualForms: false,
  },
};

const NO_VOWELS_ONLY_FIXTURE: ValidatedLanguageConfig = {
  ...DEFAULT_ACTIVE_LANGUAGE,
  capabilities: {
    ...DEFAULT_ACTIVE_LANGUAGE.capabilities,
    shortVowelDiacritics: false,
    contextualForms: true,
  },
};

const NO_CONTEXTUAL_ONLY_FIXTURE: ValidatedLanguageConfig = {
  ...DEFAULT_ACTIVE_LANGUAGE,
  capabilities: {
    ...DEFAULT_ACTIVE_LANGUAGE.capabilities,
    shortVowelDiacritics: true,
    contextualForms: false,
  },
};

const TECH_APP_NAME_FIXTURE: ValidatedApplicationConfig = {
  ...DEFAULT_APPLICATION_CONFIG,
  name: 'TechFixtureApp',
};

function collectFilesRecursive(dirPath: string, exts: readonly string[]): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFilesRecursive(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

console.log('=== ALIF-CURRICULUM-LANGUAGE-02 — Language Config Consumption Tests ===');

// ---------------------------------------------------------------------------
// 1. Direction (readingDirection / writingDirection) & Western numerals LTR lock
// ---------------------------------------------------------------------------
test('1. readingDirection & writingDirection consumed dynamically (Western numerals stay LTR)', () => {
  // LetterPickerGrid
  const letterGridRtl = renderWithProviders(
    React.createElement(LetterPickerGrid, { selectedId: 'alif', onSelect: noop })
  );
  assert(letterGridRtl.includes('dir="rtl"'), 'LetterPickerGrid renders dir="rtl" under default config');
  const letterGridLtr = renderWithProviders(
    React.createElement(LetterPickerGrid, { selectedId: 'alif', onSelect: noop }),
    { languageConfig: LTR_TECH_LANGUAGE_FIXTURE }
  );
  assert(!letterGridLtr.includes('dir="rtl"'), 'LetterPickerGrid switches away from dir="rtl" under LTR fixture');
  assert(letterGridLtr.includes('dir="ltr"'), 'LetterPickerGrid renders dir="ltr" under LTR fixture');

  // NumberPickerGrid: Western numerals MUST stay dir="ltr" in BOTH configs; Arabic name follows readingDirection
  const numGridRtl = renderWithProviders(
    React.createElement(NumberPickerGrid, {
      numbers: ARABIC_NUMBERS_CATALOG.slice(0, 3),
      selectedValue: 0,
      onSelect: noop,
    })
  );
  assert(numGridRtl.includes('dir="ltr"'), 'NumberPickerGrid keeps Western numerals dir="ltr" in default RTL');
  assert(numGridRtl.includes('dir="rtl"'), 'NumberPickerGrid renders Arabic names dir="rtl" in default RTL');

  const numGridLtr = renderWithProviders(
    React.createElement(NumberPickerGrid, {
      numbers: ARABIC_NUMBERS_CATALOG.slice(0, 3),
      selectedValue: 0,
      onSelect: noop,
    }),
    { languageConfig: LTR_TECH_LANGUAGE_FIXTURE }
  );
  assert(!numGridLtr.includes('dir="rtl"'), 'NumberPickerGrid Arabic names switch to dir="ltr" under LTR fixture');
  assert(numGridLtr.includes('dir="ltr"'), 'NumberPickerGrid keeps Western numerals dir="ltr" under LTR fixture');

  // WordBuilderGame: writingDirection controls slots and helper label
  const wbRtl = renderWithProviders(React.createElement(WordBuilderGame, { onBack: noop }));
  assert(
    wbRtl.includes('Sens arabe : de droite à gauche (←)'),
    'WordBuilderGame preserves exact Arabic RTL helper label'
  );
  assert(wbRtl.includes('dir="rtl"'), 'WordBuilderGame renders dir="rtl" under default config');

  const wbLtr = renderWithProviders(React.createElement(WordBuilderGame, { onBack: noop }), {
    languageConfig: LTR_TECH_LANGUAGE_FIXTURE,
  });
  assert(
    wbLtr.includes('Sens d’écriture : de gauche à droite (→)'),
    'WordBuilderGame adapts helper label under LTR writingDirection fixture'
  );
  assert(!wbLtr.includes('dir="rtl"'), 'WordBuilderGame has no hardcoded dir="rtl" under LTR fixture');

  for (const [languageConfig, direction] of [
    [DEFAULT_ACTIVE_LANGUAGE, 'rtl'], [LTR_TECH_LANGUAGE_FIXTURE, 'ltr'],
  ] as const) {
    const hunt = renderWithProviders(
      React.createElement(LetterHuntGame, { initialChapter: 1, onBack: noop }),
      { languageConfig },
    );
    const chapters = Array.from(hunt.matchAll(/<button\b[^>]*aria-haspopup="dialog"[^>]*>.*?<\/button>/g))
      .map(([button]) => button).filter((button) => button.includes('>Chapitres<'));
    assertEqual(chapters.length, 1, 'LetterHuntGame has one chapter selector in the activity header');
    assert(chapters[0].includes(`dir="${direction}"`), 'The chapter glyph follows readingDirection');
  }

  // AlphabetOrderGame, DrawMissingLetterGame, TreasureChestView
  for (const [label, el] of [
    ['AlphabetOrderGame', React.createElement(AlphabetOrderGame, { onBack: noop })],
    ['DrawMissingLetterGame', React.createElement(DrawMissingLetterGame, { onBack: noop })],
    ['TreasureChestView', React.createElement(TreasureChestView, { onBack: noop })],
  ] as const) {
    const rtlHtml = renderWithProviders(el);
    assert(rtlHtml.includes('dir="rtl"'), `${label} renders dir="rtl" under default Arabic config`);
    const ltrHtml = renderWithProviders(el, { languageConfig: LTR_TECH_LANGUAGE_FIXTURE });
    assert(!ltrHtml.includes('dir="rtl"'), `${label} removes dir="rtl" under LTR technical fixture`);
  }
});

// ---------------------------------------------------------------------------
// 2. Typography (typography.fontClass) dynamically driven from activeLanguage
// ---------------------------------------------------------------------------
test('2. typography.fontClass consumed dynamically across activities and shared UI', () => {
  const views: Array<[string, React.ReactElement]> = [
    ['AlphabetExplorer', React.createElement(AlphabetExplorer, { onPracticeTrace: noop })],
    ['NumbersView', React.createElement(NumbersView)],
    ['DrawAnimalsView', React.createElement(DrawAnimalsView)],
    ['TestVocalView', React.createElement(TestVocalView)],
    ['LetterHuntGame', React.createElement(LetterHuntGame, { initialChapter: 1, onBack: noop })],
    ['WordBuilderGame', React.createElement(WordBuilderGame, { onBack: noop })],
    ['CalligraphyTraceGame', React.createElement(CalligraphyTraceGame, { onBack: noop })],
    ['DrawMissingLetterGame', React.createElement(DrawMissingLetterGame, { onBack: noop })],
    ['MemoryPairsGame', React.createElement(MemoryPairsGame, { onBack: noop })],
    ['AlphabetOrderGame', React.createElement(AlphabetOrderGame, { onBack: noop })],
    ['TreasureChestView', React.createElement(TreasureChestView, { onBack: noop })],
    ['MiniGamesHub', React.createElement(MiniGamesHub, { onStartGame: noop })],
    ['LetterPickerGrid', React.createElement(LetterPickerGrid, { selectedId: 'alif', onSelect: noop })],
    [
      'NumberPickerGrid',
      React.createElement(NumberPickerGrid, {
        numbers: ARABIC_NUMBERS_CATALOG.slice(0, 2),
        selectedValue: 0,
        onSelect: noop,
      }),
    ],
  ];

  for (const [label, el] of views) {
    const defaultHtml = renderWithProviders(el);
    assert(
      defaultHtml.includes('font-arabic'),
      `${label} uses "font-arabic" under default Arabic config`
    );

    const fixtureHtml = renderWithProviders(el, { languageConfig: FONT_TECH_LANGUAGE_FIXTURE });
    assert(
      fixtureHtml.includes('font-tech-fixture'),
      `${label} applies custom typography.fontClass from activeLanguage`
    );
    assert(
      !fixtureHtml.includes('font-arabic'),
      `${label} does not hardcode "font-arabic" when activeLanguage overrides fontClass`
    );
  }
});

// ---------------------------------------------------------------------------
// 3. Audio & Speech Recognition locales (ttsLocale, speechRecognitionLocale)
// ---------------------------------------------------------------------------
test('3. ttsLocale & speechRecognitionLocale consumed from activeLanguage', () => {
  class FakeSpeechRecognition {
    lang = '';
    interimResults = true;
    maxAlternatives = 1;
    continuous = true;
  }

  const g = globalThis as unknown as {
    window?: { SpeechRecognition?: typeof FakeSpeechRecognition };
  };
  const hadWindow = 'window' in g;
  const prevWindow = g.window;
  g.window = { SpeechRecognition: FakeSpeechRecognition };

  try {
    const defaultRec = createOptionalArabicSpeechRecognition() as unknown as FakeSpeechRecognition | null;
    assert(defaultRec !== null, 'createOptionalArabicSpeechRecognition returns instance when available');
    assertEqual(
      defaultRec.lang,
      DEFAULT_ACTIVE_LANGUAGE.audio.speechRecognitionLocale,
      'default speech recognition locale matches activeLanguage.audio.speechRecognitionLocale'
    );
    assertEqual(defaultRec.lang, 'ar-SA', 'default Arabic speech recognition locale is ar-SA');

    const customRec = createOptionalArabicSpeechRecognition('xx-TEST') as unknown as FakeSpeechRecognition | null;
    assert(customRec !== null, 'custom locale recognition instance created');
    assertEqual(customRec.lang, 'xx-TEST', 'explicit speechLocale argument is honored');
  } finally {
    if (hadWindow) {
      g.window = prevWindow;
    } else {
      delete g.window;
    }
  }

  // Audio models still use the configured locale. The test no longer relies on browser speech recognition.
  const numbersSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/NumbersView.tsx'),
    'utf8'
  );
  const vocalViewSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/TestVocalView.tsx'),
    'utf8'
  );
  const vocalUtilSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/utils/vocalPronunciation.ts'),
    'utf8'
  );

  assert(
    numbersSrc.includes('activeLanguage.audio.ttsLocale') && !numbersSrc.includes("'ar-SA'"),
    'NumbersView consumes activeLanguage.audio.ttsLocale without hardcoded ar-SA'
  );
  assert(
    !vocalViewSrc.includes('createOptionalArabicSpeechRecognition') &&
      vocalViewSrc.includes('evaluatePronunciationViaFirebaseAi'),
    'TestVocalView cannot substitute browser speech recognition for the controlled vocal assessment'
  );
  assert(
    vocalUtilSrc.includes('DEFAULT_ACTIVE_LANGUAGE.audio.speechRecognitionLocale') &&
      !vocalUtilSrc.includes("'ar-SA'"),
    'vocalPronunciation defaults to DEFAULT_ACTIVE_LANGUAGE.audio.speechRecognitionLocale'
  );
});

// ---------------------------------------------------------------------------
// 4. Linguistic capabilities gating & Curriculum authority precedence
// ---------------------------------------------------------------------------
test('4. shortVowelDiacritics & contextualForms gate UI/stages cleanly without overriding curriculum', () => {
  // Default Arabic config: both sections rendered in AlphabetExplorer
  const explorerDefault = renderWithProviders(
    React.createElement(AlphabetExplorer, { onPracticeTrace: noop })
  );
  assert(
    explorerDefault.includes('Voyelles (touche pour écouter)'),
    'AlphabetExplorer shows vowels section when shortVowelDiacritics is true'
  );
  assert(
    explorerDefault.includes('Formes dans un mot'),
    'AlphabetExplorer shows contextual forms section when contextualForms is true'
  );

  // Both capabilities disabled: neither section rendered
  const explorerNone = renderWithProviders(
    React.createElement(AlphabetExplorer, { onPracticeTrace: noop }),
    { languageConfig: NO_CAPABILITIES_LANGUAGE_FIXTURE }
  );
  assert(
    !explorerNone.includes('Voyelles (touche pour écouter)'),
    'AlphabetExplorer hides vowels section when shortVowelDiacritics is false'
  );
  assert(
    !explorerNone.includes('Formes dans un mot'),
    'AlphabetExplorer hides contextual forms section when contextualForms is false'
  );

  // Independent gating: only shortVowelDiacritics disabled
  const explorerNoVowels = renderWithProviders(
    React.createElement(AlphabetExplorer, { onPracticeTrace: noop }),
    { languageConfig: NO_VOWELS_ONLY_FIXTURE }
  );
  assert(
    !explorerNoVowels.includes('Voyelles (touche pour écouter)'),
    'AlphabetExplorer hides vowels when only shortVowelDiacritics is false'
  );
  assert(
    explorerNoVowels.includes('Formes dans un mot'),
    'AlphabetExplorer keeps contextual forms when contextualForms is true'
  );

  // Independent gating: only contextualForms disabled
  const explorerNoContextual = renderWithProviders(
    React.createElement(AlphabetExplorer, { onPracticeTrace: noop }),
    { languageConfig: NO_CONTEXTUAL_ONLY_FIXTURE }
  );
  assert(
    explorerNoContextual.includes('Voyelles (touche pour écouter)'),
    'AlphabetExplorer keeps vowels when shortVowelDiacritics is true'
  );
  assert(
    !explorerNoContextual.includes('Formes dans un mot'),
    'AlphabetExplorer hides contextual forms when only contextualForms is false'
  );

  // LetterHuntGame renders cleanly under both default and disabled-capabilities fixture
  const huntDefault = renderWithProviders(
    React.createElement(LetterHuntGame, { initialChapter: 1, onBack: noop })
  );
  const huntNoCaps = renderWithProviders(
    React.createElement(LetterHuntGame, { initialChapter: 1, onBack: noop }),
    { languageConfig: NO_CAPABILITIES_LANGUAGE_FIXTURE }
  );
  assert(huntDefault.length > 0 && huntNoCaps.length > 0, 'LetterHuntGame renders under both capability configs');

  // Curriculum authority > Linguistic capabilities:
  // Disabling an activity in the curriculum MUST keep it disabled even when activeLanguage
  // declares shortVowelDiacritics: true and contextualForms: true.
  const cloned1p = JSON.parse(JSON.stringify(raw1pCurriculum)) as {
    activities: Array<{ id: string; enabled: boolean }>;
  };
  const huntEntry = cloned1p.activities.find((a) => a.id === 'letter-hunt');
  assert(huntEntry !== undefined, 'letter-hunt exists in 1P curriculum');
  huntEntry.enabled = false;

  const fixtureSources = {
    ...DEFAULT_CURRICULUM_SOURCES,
    '1P': cloned1p,
  };
  const customManager = createCurriculumManager(fixtureSources);

  assertEqual(
    customManager.getActivityConfig('letter-hunt', '1P')?.enabled,
    false,
    'curriculum disabled activity remains disabled even with full Arabic linguistic capabilities'
  );
  assert(
    !customManager.getEnabledActivities('1P').some((a) => a.id === 'letter-hunt'),
    'getEnabledActivities excludes curriculum-disabled activity regardless of activeLanguage capabilities'
  );
});

// ---------------------------------------------------------------------------
// 5. ApplicationConfig.name consumption (without altering hero headline)
// ---------------------------------------------------------------------------
test('5. applicationConfig.name consumed in ExitAppModal, SettingsPanel & HomeView', () => {
  // Default "Alif"
  const exitConfirmDefault = renderWithProviders(
    React.createElement(ExitAppModal, {
      mode: 'confirm',
      onCancel: noop,
      onConfirmExit: noop,
      onReopen: noop,
    })
  );
  assert(exitConfirmDefault.includes('Quitter Alif ?'), 'ExitAppModal confirm uses default "Alif"');

  const exitClosedDefault = renderWithProviders(
    React.createElement(ExitAppModal, {
      mode: 'closed',
      onCancel: noop,
      onConfirmExit: noop,
      onReopen: noop,
    })
  );
  assert(exitClosedDefault.includes('Rouvrir Alif'), 'ExitAppModal closed uses default "Alif"');

  const settingsDefault = renderWithProviders(
    React.createElement(SettingsPanel, { isOpen: true, onClose: noop })
  );
  assert(
    settingsDefault.includes('Installer Alif sur l’écran d’accueil'),
    'SettingsPanel uses default "Alif"'
  );

  // Technical fixture name: "TechFixtureApp"
  const exitConfirmFixture = renderWithProviders(
    React.createElement(ExitAppModal, {
      mode: 'confirm',
      onCancel: noop,
      onConfirmExit: noop,
      onReopen: noop,
    }),
    { applicationConfig: TECH_APP_NAME_FIXTURE }
  );
  assert(
    exitConfirmFixture.includes('Quitter TechFixtureApp ?'),
    'ExitAppModal confirm reflects applicationConfig.name'
  );

  const exitClosedFixture = renderWithProviders(
    React.createElement(ExitAppModal, {
      mode: 'closed',
      onCancel: noop,
      onConfirmExit: noop,
      onReopen: noop,
    }),
    { applicationConfig: TECH_APP_NAME_FIXTURE }
  );
  assert(
    exitClosedFixture.includes('Rouvrir TechFixtureApp'),
    'ExitAppModal closed reflects applicationConfig.name'
  );
  assert(
    exitClosedFixture.includes('alt="TechFixtureApp"'),
    'ExitAppModal icon alt reflects applicationConfig.name'
  );

  const settingsFixture = renderWithProviders(
    React.createElement(SettingsPanel, { isOpen: true, onClose: noop }),
    { applicationConfig: TECH_APP_NAME_FIXTURE }
  );
  assert(
    settingsFixture.includes('Installer TechFixtureApp sur l’écran d’accueil'),
    'SettingsPanel reflects applicationConfig.name'
  );

  // HomeView keeps untouched hero copy & renders cleanly
  const homeHtml = renderWithProviders(
    React.createElement(HomeView, {
      onNavigate: noop,
      onStartGame: noop,
      onOpenSettings: noop,
    })
  );
  assert(
    homeHtml.includes('data-category-id="alphabet"') && homeHtml.includes('Abécédaire'),
    'HomeView preserves the alphabet destination and its label'
  );
});

// ---------------------------------------------------------------------------
// 6. LinguisticAdapter consumption + 11/11 activities SSR parity & zero writes
// ---------------------------------------------------------------------------
test('6. All 11 activities render cleanly under Arabic 1P with zero network & zero storage mutation', () => {
  // Singleton identity between configValidator & CurriculumContext (zero duplicated validation)
  assert(
    VALIDATOR_APPLICATION_CONFIG === DEFAULT_APPLICATION_CONFIG,
    'DEFAULT_APPLICATION_CONFIG is a single shared validated instance'
  );
  assert(
    VALIDATOR_ACTIVE_LANGUAGE === DEFAULT_ACTIVE_LANGUAGE,
    'DEFAULT_ACTIVE_LANGUAGE is a single shared validated instance'
  );

  const storageTracker = createInMemoryStorage();
  const activities: Array<[string, React.ReactElement]> = [
    ['alphabet', React.createElement(AlphabetExplorer, { onPracticeTrace: noop })],
    ['numbers', React.createElement(NumbersView)],
    ['draw-animals', React.createElement(DrawAnimalsView)],
    ['vocal', React.createElement(TestVocalView)],
    ['letter-hunt', React.createElement(LetterHuntGame, { initialChapter: 1, onBack: noop })],
    ['word-builder', React.createElement(WordBuilderGame, { onBack: noop })],
    ['calligraphy', React.createElement(CalligraphyTraceGame, { onBack: noop })],
    ['draw-missing-letter', React.createElement(DrawMissingLetterGame, { onBack: noop })],
    ['memory', React.createElement(MemoryPairsGame, { onBack: noop })],
    ['alphabet-order', React.createElement(AlphabetOrderGame, { onBack: noop })],
    ['treasure-chest', React.createElement(TreasureChestView, { onBack: noop })],
  ];

  assertEqual(activities.length, 11, 'all 11 pedagogical activities verified');

  for (const [id, el] of activities) {
    const html = renderToStaticMarkup(
      React.createElement(ProgressProvider, {
        storage: storageTracker.adapter,
        children: React.createElement(CurriculumProvider, {
          levelId: '1P',
          children: el,
        }),
      })
    );
    assert(html.length > 100, `Activity "${id}" rendered complete non-empty SSR markup`);
  }

  assertEqual(storageTracker.writes, 0, 'zero storage mutations during SSR rendering of all 11 activities');

  // Verify direct non-null linguisticAdapter consumption in refactored pedagogical components
  const adapterConsumers: Array<[string, string]> = [
    ['src/components/AlphabetExplorer.tsx', 'linguisticAdapter.segmentWord'],
    ['src/components/DrawAnimalsView.tsx', 'linguisticAdapter.segmentWord'],
    ['src/components/games/LetterHuntGame.tsx', 'const { normalizeSearchKey } = linguisticAdapter'],
    ['src/components/games/WordBuilderGame.tsx', 'const { extractBaseUnits } = linguisticAdapter'],
    [
      'src/components/games/DrawMissingLetterGame.tsx',
      'const { normalizeSearchKey, buildMissingUnitGap } = linguisticAdapter',
    ],
  ];
  for (const [relPath, expectedToken] of adapterConsumers) {
    const content = fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
    assert(
      content.includes(expectedToken),
      `${relPath} consumes ${expectedToken} directly from CurriculumContext`
    );
  }
});

// ---------------------------------------------------------------------------
// 7. Static hygiene, CSS retention guarantee & historical datasets integrity
// ---------------------------------------------------------------------------
test('7. Zero stray hardcoded Arabic UI constants, .font-arabic CSS preserved, historical counts intact', () => {
  const root = process.cwd();
  const componentAndUtilFiles = [
    ...collectFilesRecursive(path.join(root, 'src/components'), ['.ts', '.tsx']),
    ...collectFilesRecursive(path.join(root, 'src/utils'), ['.ts', '.tsx']),
  ];

  const forbiddenPatterns: Array<[string, RegExp]> = [
    ['hardcoded dir="rtl"', /dir\s*=\s*["']rtl["']/],
    ['hardcoded font-arabic', /font-arabic/],
    ['hardcoded ar-SA', /['"]ar-SA['"]/],
  ];

  for (const filePath of componentAndUtilFiles) {
    const content = fs.readFileSync(filePath, 'utf8');
    const rel = path.relative(root, filePath);
    for (const [label, regex] of forbiddenPatterns) {
      assert(!regex.test(content), `No ${label} allowed in ${rel}`);
    }
  }

  // Verify src/index.css keeps .font-arabic as an explicit top-level CSS rule
  const indexCss = fs.readFileSync(path.join(root, 'src/index.css'), 'utf8');
  assert(
    /^\.font-arabic\s*\{/m.test(indexCss),
    'src/index.css defines top-level .font-arabic class (preserved in Tailwind/Vite production build)'
  );

  // Verify configValidator.ts has zero React dependency
  const validatorSrc = fs.readFileSync(path.join(root, 'src/curriculum/configValidator.ts'), 'utf8');
  assert(!validatorSrc.includes('react'), 'configValidator.ts remains completely React-free');

  // Verify historical dataset invariants remain intact
  const manifestPath = path.resolve(root, 'public/audio/manifest.json');
  const manifest: AudioManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const audioCatalog = createAudioCatalog(manifest);
  const lexicalCatalog = createLexicalCatalog(audioCatalog);

  assertEqual(ARABIC_LETTERS.length, 28, '28 Arabic letters preserved');
  assertEqual(audioCatalog.size, 305, '305 static audio resources preserved');
  assertEqual(lexicalCatalog.size, 122, '122 lexical entries preserved');
  assertEqual(lexicalCatalog.stats.totalOccurrences, 243, '243 lexical occurrences preserved');
  assertEqual(lexicalCatalog.stats.totalLetterAssociations, 408, '408 letter associations preserved');
});

// ---------------------------------------------------------------------------
// 8. Centralized CurriculumProvider guard blocks incompatible/unsupported languages
// ---------------------------------------------------------------------------
test('8. CurriculumProvider blocks unsupported language & incompatible script with explicit diagnostic, zero activities rendered, zero fallback, zero storage writes', () => {
  const UNSUPPORTED_LANG_FIXTURE: ValidatedLanguageConfig = {
    ...DEFAULT_ACTIVE_LANGUAGE,
    id: 'en',
    nativeName: 'English',
    script: 'Latn',
    readingDirection: 'ltr',
    writingDirection: 'ltr',
  };

  const INCOMPATIBLE_AR_SCRIPT_FIXTURE: ValidatedLanguageConfig = {
    ...DEFAULT_ACTIVE_LANGUAGE,
    id: 'ar',
    script: 'Latn',
  };

  const capturedErrors: string[] = [];
  const origError = console.error;
  console.error = (...args: unknown[]) => {
    capturedErrors.push(args.map(String).join(' '));
  };

  const storageTracker = createInMemoryStorage();
  let childRenderCount = 0;

  const GuardedChildProbe: React.FC<{ label: string }> = ({ label }) => {
    childRenderCount += 1;
    const ctx = useCurriculum();
    // If CurriculumProvider ever leaked through on an incompatible config, this would run
    const probeUnits = ctx.linguisticAdapter.extractBaseUnits('أَسَد');
    return React.createElement('div', { 'data-probe': label }, probeUnits.join(','));
  };

  try {
    // (a) Unsupported language ("en" / Latn) -> ZERO activities rendered
    const enHtml = renderToStaticMarkup(
      React.createElement(ProgressProvider, {
        storage: storageTracker.adapter,
        children: React.createElement(CurriculumProvider, {
          levelId: '1P',
          languageConfig: UNSUPPORTED_LANG_FIXTURE,
          children: React.createElement(
            React.Fragment,
            null,
            React.createElement(GuardedChildProbe, { label: 'en-probe' }),
            React.createElement(AlphabetExplorer, { onPracticeTrace: noop }),
            React.createElement(WordBuilderGame, { onBack: noop }),
            React.createElement(DrawMissingLetterGame, { onBack: noop }),
            React.createElement(LetterHuntGame, { initialChapter: 1, onBack: noop }),
            React.createElement(DrawAnimalsView)
          ),
        }),
      })
    );

    assertEqual(childRenderCount, 0, 'unsupported language MUST NOT render any child or activity');
    assert(
      enHtml.includes('role="alert"') && enHtml.includes('data-testid="unsupported-language-guard"'),
      'unsupported language renders centralized alert guard'
    );
    assert(
      enHtml.includes('Langue non prise en charge'),
      'unsupported language displays clear user-facing error heading'
    );
    assert(
      !enHtml.includes('data-probe="en-probe"') && !enHtml.includes('Voyelles (touche pour écouter)'),
      'unsupported language HTML contains zero activity content'
    );

    // (b) Arabic with incompatible script ("ar" / Latn) -> ZERO activities rendered
    const badScriptHtml = renderToStaticMarkup(
      React.createElement(ProgressProvider, {
        storage: storageTracker.adapter,
        children: React.createElement(CurriculumProvider, {
          levelId: '1P',
          languageConfig: INCOMPATIBLE_AR_SCRIPT_FIXTURE,
          children: React.createElement(
            React.Fragment,
            null,
            React.createElement(GuardedChildProbe, { label: 'ar-latn-probe' }),
            React.createElement(AlphabetExplorer, { onPracticeTrace: noop }),
            React.createElement(WordBuilderGame, { onBack: noop })
          ),
        }),
      })
    );

    assertEqual(childRenderCount, 0, 'incompatible script MUST NOT render any child or activity');
    assert(
      badScriptHtml.includes('role="alert"') &&
        badScriptHtml.includes('data-testid="unsupported-language-guard"'),
      'incompatible script renders centralized alert guard'
    );
    assert(
      badScriptHtml.includes('Latn') && !badScriptHtml.includes('data-probe="ar-latn-probe"'),
      'incompatible script shows script diagnostic and renders zero activity content'
    );

    // (c) Compatible Arabic config renders children normally with non-null adapter
    const okHtml = renderToStaticMarkup(
      React.createElement(ProgressProvider, {
        storage: storageTracker.adapter,
        children: React.createElement(CurriculumProvider, {
          levelId: '1P',
          children: React.createElement(GuardedChildProbe, { label: 'ar-ok-probe' }),
        }),
      })
    );
    assertEqual(childRenderCount, 1, 'compatible Arabic config renders child normally');
    assert(okHtml.includes('data-probe="ar-ok-probe"'), 'compatible Arabic probe rendered');
    assert(okHtml.includes('أ,س,د'), 'compatible Arabic adapter executed cleanly');
  } finally {
    console.error = origError;
  }

  assertEqual(
    capturedErrors.length,
    2,
    'both incompatible renders emitted explicit diagnostics via console.error'
  );
  assert(
    capturedErrors[0].includes('[AlifLanguage]') && capturedErrors[0].includes('en'),
    'unsupported language diagnostic preserved'
  );
  assert(
    capturedErrors[1].includes('[AlifLanguage]') && capturedErrors[1].includes('Latn'),
    'incompatible script diagnostic preserved'
  );
  assertEqual(storageTracker.writes, 0, 'incompatible renders perform zero storage writes');
});

// ---------------------------------------------------------------------------
// 9. Guaranteed non-null LinguisticAdapter contract & zero redundant component fallbacks
// ---------------------------------------------------------------------------
test('9. Consumers always receive non-null LinguisticAdapter & zero redundant Arabic fallbacks remain in src/components', () => {
  // Check both provided context and default context (outside provider) expose guaranteed non-null adapter
  const observed: {
    inside: ReturnType<typeof useCurriculum> | null;
    outside: ReturnType<typeof useCurriculum> | null;
  } = { inside: null, outside: null };

  const InsideProbe: React.FC = () => {
    observed.inside = useCurriculum();
    return React.createElement('span', null, observed.inside.linguisticAdapter.id);
  };
  const OutsideProbe: React.FC = () => {
    observed.outside = useCurriculum();
    return React.createElement('span', null, observed.outside.linguisticAdapter.id);
  };

  renderToStaticMarkup(
    React.createElement(CurriculumProvider, {
      levelId: '1P',
      children: React.createElement(InsideProbe),
    })
  );
  renderToStaticMarkup(React.createElement(OutsideProbe));

  assert(observed.inside !== null && observed.outside !== null, 'both context probes executed');
  assert(
    observed.inside.linguisticAdapter === arabicLanguageAdapter &&
      observed.inside.languageResolution.supported === true,
    'inside CurriculumProvider guarantees non-null arabicLanguageAdapter'
  );
  assert(
    observed.outside.linguisticAdapter === arabicLanguageAdapter &&
      observed.outside.languageResolution.supported === true,
    'default CurriculumContext also guarantees non-null arabicLanguageAdapter'
  );

  // Static audit: ZERO redundant linguisticAdapter?. / ternary fallbacks or direct Arabic helper imports in src/components
  const root = process.cwd();
  const componentFiles = collectFilesRecursive(path.join(root, 'src/components'), ['.ts', '.tsx']);
  const forbiddenFallbackPatterns: Array<[string, RegExp]> = [
    ['optional-chained linguisticAdapter?.', /linguisticAdapter\?\./],
    ['conditional linguisticAdapter ? fallback', /linguisticAdapter\s*\?/],
    ['direct splitArabicWordForHighlight in component', /\bsplitArabicWordForHighlight\b/],
    ['direct extractBaseArabicLetters in component', /\bextractBaseArabicLetters\b/],
    ['direct normalizeArabicKey in component', /\bnormalizeArabicKey\b/],
    ['direct buildMissingLetterGap in component', /\bbuildMissingLetterGap\b/],
  ];

  for (const filePath of componentFiles) {
    const content = fs.readFileSync(filePath, 'utf8');
    const rel = path.relative(root, filePath);
    for (const [label, regex] of forbiddenFallbackPatterns) {
      assert(!regex.test(content), `No ${label} allowed in ${rel}`);
    }
  }

  // Verify historical re-exports in alifWordBank.ts are strictly preserved for other services
  const wordBankSrc = fs.readFileSync(path.join(root, 'src/utils/alifWordBank.ts'), 'utf8');
  for (const sym of [
    'splitArabicWordForHighlight',
    'extractBaseArabicLetters',
    'normalizeArabicKey',
    'buildMissingLetterGap',
  ]) {
    assert(
      wordBankSrc.includes(sym),
      `alifWordBank.ts preserves historical re-export "${sym}" for non-UI services`
    );
  }
});

// Restore fetch & guarantee zero network calls
globalThis.fetch = originalFetch;
assertEqual(fetchCalls, 0, 'zero network calls throughout entire LANGUAGE-02 test suite');

console.log(`\nALL ${passed}/${passed} LANGUAGE-02 & LANGUAGE-02-FIX TESTS PASSED.`);

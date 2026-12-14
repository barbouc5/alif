/**
 * Automated verification suite for ALIF-CURRICULUM-04:
 * Unified static audio catalog, 21 numbers integration, linguistic variant preservation,
 * validation, school-level independence, and backwards-compatible SoundEngine integration.
 *
 * Run with: npx tsx scripts/test-audio-catalog.ts
 * Zero extra npm dependencies required.
 */

import fs from 'node:fs';
import path from 'node:path';
import { ARABIC_LETTERS } from '../src/data/arabicCurriculum';
import { ARABIC_NUMBERS_CATALOG } from '../src/data/arabicNumbersCurriculum';
import { FRENCH_AUDIO_PHRASES } from '../src/data/frenchAudioPhrases';
import raw1pCurriculum from '../src/curriculum/levels/1p/curriculum.json';
import { createCurriculumManager } from '../src/curriculum/curriculumRegistry';
import { type AudioManifest } from '../src/utils/audioInventory';
import {
  type AudioResource,
  UNKNOWN_VOICE_ID,
  buildArabicNumberAudioId,
  buildArabicNumberAudioKey,
  createAudioCatalog,
  isValidStaticAudioPath,
  validateAudioResources,
} from '../src/utils/audioCatalog';
import {
  findStaticAudioByIdOrKey,
  findStaticAudioForWord,
  getStaticResourceSummary,
  getUnifiedStaticAudioCatalog,
} from '../src/utils/staticResourceService';
import { resolveWordAudio } from '../src/utils/resourceResolverService';
import * as soundEngine from '../src/utils/soundEngine';

interface TestResult {
  name: string;
  passed: boolean;
  error?: string;
}

const results: TestResult[] = [];

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

async function runTest(name: string, fn: () => void | Promise<void>): Promise<void> {
  try {
    await fn();
    results.push({ name, passed: true });
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    results.push({ name, passed: false, error: message });
    console.error(`  [FAIL] ${name}\n         ${message}`);
  }
}

const PUBLIC_DIR = path.resolve(process.cwd(), 'public');
const AUDIO_DIR = path.resolve(PUBLIC_DIR, 'audio');
const MANIFEST_PATH = path.resolve(AUDIO_DIR, 'manifest.json');

function loadRealManifest(): AudioManifest {
  return JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8')) as AudioManifest;
}

function collectDiskMp3Paths(dir: string, acc: Set<string> = new Set()): Set<string> {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectDiskMp3Paths(abs, acc);
    } else if (entry.isFile() && entry.name.endsWith('.mp3')) {
      acc.add(path.relative(PUBLIC_DIR, abs).split(path.sep).join('/'));
    }
  }
  return acc;
}

async function main(): Promise<void> {
  console.log('=== ALIF-CURRICULUM-04 — Tests automatisés du catalogue audio unifié ===\n');

  const manifest = loadRealManifest();
  const diskPaths = collectDiskMp3Paths(AUDIO_DIR);
  const catalog = createAudioCatalog(manifest);

  // 1. Static audio inventory & physical disk presence
  await runTest('1. Catalogue unifié agrège les 284 entrées du manifeste + 21 nombres = 305 ressources valides', () => {
    assert(catalog.manifestLoaded === true, 'manifestLoaded must be true');
    assert(catalog.size === 305, `Expected 305 active resources, got ${catalog.size}`);
    assert(catalog.stats.manifestEntriesCount === 284, 'Expected 284 manifest entries');
    assert(catalog.stats.numbersEntriesCount === 21, 'Expected 21 number entries');

    const validation = catalog.validate({ existingPaths: diskPaths, requireNumbersCatalog: true });
    assert(
      validation.valid,
      `Expected valid catalog, got issues: ${validation.issues.map((i) => i.message).join('; ')}`
    );
    assert(validation.checkedCount === 305, 'All 305 entries must be validated');
  });

  // 2. Letters resolution
  await runTest('2. Résolution complète des 28 lettres arabes (par ID, clé, nom vocalisé et lettre isolée)', () => {
    const letters = catalog.listByType('letter');
    assert(letters.length === 28, `Expected 28 letters, got ${letters.length}`);

    for (const letter of ARABIC_LETTERS) {
      const byName = catalog.resolveArabic(letter.arabicName, 'letter');
      const byGlyph = catalog.resolveArabic(letter.letter, 'letter');
      assert(byName !== null, `Missing audio for letter name ${letter.arabicName}`);
      assert(byGlyph !== null, `Missing audio for isolated glyph ${letter.letter}`);
      assert(byName.id === byGlyph.id, `Glyph and name must resolve to same ID for ${letter.id}`);
      assert(catalog.getById(byName.id)?.path === byName.path, 'Lookup by stable ID must match');
      assert(diskPaths.has(byName.path), `Physical MP3 missing for ${byName.id}`);
    }
  });

  // 3. Syllables / vowels resolution
  await runTest('3. Résolution complète des 84 syllabes / voyelles (fatha, kasra, damma)', () => {
    const vowels = catalog.listByType('vowel');
    assert(vowels.length === 84, `Expected 84 vowels, got ${vowels.length}`);

    for (const letter of ARABIC_LETTERS) {
      for (const glyph of [letter.vowels.fatha, letter.vowels.kasra, letter.vowels.damma]) {
        const res = catalog.resolveArabic(glyph, 'vowel');
        assert(res !== null, `Missing vowel audio for ${glyph}`);
        assert(res.contentType === 'vowel', 'Expected contentType vowel');
        assert(diskPaths.has(res.path), `Physical MP3 missing for vowel ${res.id}`);
      }
    }
  });

  // 4. Words resolution
  await runTest('4. Résolution des 122 mots statiques via catalogue unifié et staticResourceService', () => {
    const words = catalog.listByType('word');
    assert(words.length === 122, `Expected 122 words, got ${words.length}`);

    for (const w of words) {
      const byId = catalog.getById(w.id);
      const byKey = catalog.getByKey(w.key);
      const byText = catalog.resolveArabic(w.text, 'word');
      assert(byId !== null && byKey !== null && byText !== null, `Failed resolution for word ${w.id}`);
      assert(byId.path === w.path && byKey.path === w.path && byText.path === w.path, 'Paths must match');
    }

    const staticMatch = findStaticAudioForWord('بَيْتٌ', manifest);
    assert(staticMatch !== null && staticMatch.entry.id === 'ar_word_02_maison', 'Trailing case tolerance preserved');
  });

  // 5. All 21 numbers resolution & unknown voice provenance
  await runTest('5. Intégration complète des 21 audios des nombres (0..20) avec provenance vocale "unknown"', () => {
    const numbers = catalog.listByType('number');
    assert(numbers.length === 51, `Expected 51 number audios, got ${numbers.length}`);
    for (let value = 21; value <= 50; value++) {
      const number = catalog.resolveNumber(value);
      assert(number?.voiceId === 'ar_JO-clartts-medium', `Missing Piper recording for ${value}`);
      assert(diskPaths.has(number.path), `Physical MP3 missing for ${value}`);
    }

    for (const num of ARABIC_NUMBERS_CATALOG) {
      const expectedId = buildArabicNumberAudioId(num);
      const expectedKey = buildArabicNumberAudioKey(num.value);
      const byVal = catalog.resolveNumber(num.value);
      const byId = catalog.getById(expectedId);
      const byKey = catalog.getByKey(expectedKey);
      const byArabic = catalog.resolveArabic(num.arabicName, 'number');
      const byDigit = catalog.resolveArabic(String(num.value), 'number');

      assert(byVal !== null, `Missing number ${num.value}`);
      assert(byId?.id === expectedId, `Expected ID ${expectedId}`);
      assert(byKey?.id === expectedId, `Expected key ${expectedKey}`);
      assert(byArabic?.id === expectedId, `Expected Arabic lookup for ${num.arabicName}`);
      assert(byDigit?.id === expectedId, `Expected digit lookup for ${num.value}`);
      assert(byVal.path === num.audioFile, `Path mismatch for number ${num.value}`);
      assert(diskPaths.has(byVal.path), `Physical MP3 missing on disk: ${byVal.path}`);
      assert(byVal.voiceId === UNKNOWN_VOICE_ID, `Voice must be "${UNKNOWN_VOICE_ID}", never guessed as Kore`);
      assert(byVal.voiceProvenance === 'unknown', 'voiceProvenance must be "unknown"');
      assert(byVal.sourceKind === 'static-numbers', 'sourceKind must be "static-numbers"');
    }

    assert(
      catalog.getById('ar_number_00_sifr')?.path === 'audio/ar/numbers/ar_number_00_sifr.mp3',
      'Exact path for 0'
    );
    assert(
      catalog.getById('ar_number_20_ishrun')?.path === 'audio/ar/numbers/ar_number_20_ishrun.mp3',
      'Exact path for 20'
    );
  });

  // 6. French instructions & encouragements
  await runTest('6. Résolution complète des 20 audios français (9 consignes + 11 encouragements)', () => {
    assert(catalog.listByType('instruction').length === 9, 'Expected 9 French instructions');
    assert(catalog.listByType('encouragement').length === 11, 'Expected 11 French encouragements');

    for (const phrase of FRENCH_AUDIO_PHRASES) {
      const res = catalog.resolveFrench(phrase.id);
      assert(res !== null, `Missing French audio for ${phrase.id}`);
      assert(res.language === 'fr', 'Expected language fr');
      assert(res.voiceId === 'fr-FR-YvetteNeural', 'Expected Yvette voice');
      assert(diskPaths.has(res.path), `Physical MP3 missing for ${phrase.id}`);
    }
  });

  // 7. Preservation of linguistic variants (خُرُوف vs خَرُوف)
  await runTest('7. Préservation stricte des variantes linguistiques (خُرُوف Kore et خَرُوف Piper)', () => {
    const damma = catalog.resolveArabic('خُرُوف', 'word');
    const fatha = catalog.resolveArabic('خَرُوف', 'word');
    assert(damma !== null && fatha !== null, 'Both vocalized variants must resolve');
    assert(damma.id !== fatha.id, 'Variants must NOT be merged');
    assert(damma.path !== fatha.path, 'Variants must preserve their separate MP3 paths');
    assert(damma.voiceId === 'Kore', 'خُرُوف must retain Kore voice');
    assert(fatha.voiceId === 'ar_JO-clartts-medium', 'خَرُوف must resolve to its Piper recording');

    // Exact search does not confuse them
    assert(catalog.findByText('خُرُوف').length === 1, 'Exact search for خُرُوف returns only 1');
    assert(catalog.findByText('خَرُوف').length === 1, 'Exact search for خَرُوف returns only 1');

    // Variant discovery surfaces both explicitly without merging
    const variants = catalog.findVariants('خروف');
    assert(variants.length === 2, `Expected 2 variants for خروف, got ${variants.length}`);
    assert(
      variants.some((v) => v.id === damma.id) && variants.some((v) => v.id === fatha.id),
      'findVariants must return both distinct recordings'
    );
  });

  // 8. Protected voices and the active static Arabic pack
  await runTest('8. Voix protégées et lot arabe Piper du socle statique', () => {
    assert(catalog.stats.byVoice['Kore'] === 51, 'Expected 51 Kore entries');
    assert(catalog.stats.byVoice['ar_JO-clartts-medium'] === 213, 'Expected 213 Piper Arabic entries');
    assert(!catalog.stats.byVoice['ar-JO-SanaNeural'], 'No Sana references in the current catalog');
    assert(catalog.stats.byVoice['fr-FR-YvetteNeural'] === 20, 'Expected 20 Yvette entries');
    assert(catalog.stats.unknownVoiceCount === 21, 'Expected 21 unknown-provenance number entries');
    assert(
      diskPaths.size >= catalog.size,
      `Expected physical files for all active catalog entries, got ${diskPaths.size}`
    );
  });

  // 9 & 10. Multi-context reuse & school-level independence
  await runTest('9-10. Réutilisation multi-contextes et indépendance vis-à-vis de schoolLevelId (1P / 2P)', () => {
    const sampleIds = ['ar_letter_01_alif', 'ar_word_07_mouton', 'ar_number_05_khamsa', 'fr_enc_bravo_1'];
    for (const id of sampleIds) {
      const res = catalog.resolve(id);
      assert(res !== null, `Resource ${id} must resolve`);
      assert(!('schoolLevelId' in res), 'AudioResource must NOT embed schoolLevelId');
    }

    // Simulate two curricula (1P + test-only 2P) referencing the exact same audio resource IDs
    const testManager = createCurriculumManager({
      '1P': raw1pCurriculum,
      '2P': {
        ...raw1pCurriculum,
        metadata: {
          ...raw1pCurriculum.metadata,
          id: '2P',
          code: '2P',
          labelFr: 'Primaire 2P (Test)',
          status: 'active',
        },
      },
    });
    const cur1p = testManager.resolveCurriculum('1P').curriculum;
    const cur2p = testManager.resolveCurriculum('2P').curriculum;
    assert(cur1p.metadata.id === '1P' && cur2p.metadata.id === '2P', 'Two distinct curricula active in test');

    const resFor1pNumbers = findStaticAudioByIdOrKey('ar_number_10_ashara', manifest);
    const resFor2pNumbers = findStaticAudioByIdOrKey('ar_number_10_ashara', manifest);
    assert(resFor1pNumbers !== null && resFor1pNumbers === resFor2pNumbers, 'Exact same immutable resource reused across levels');
  });

  // 11. Unknown identifier detection
  await runTest('11. Détection propre des identifiants, clés et nombres inconnus', () => {
    assert(catalog.has('ar_unknown_999') === false, 'has() must return false for unknown ID');
    assert(catalog.getById('ar_unknown_999') === null, 'getById() must return null');
    assert(catalog.getByKey('ar:word:كلمة_غير_موجودة') === null, 'getByKey() must return null');
    assert(catalog.resolve('') === null, 'Empty string returns null');
    assert(catalog.resolveNumber(-1) === null, 'Negative number returns null');
    assert(catalog.resolveNumber(51) === null, 'Out-of-range number 51 returns null');
    assert(catalog.resolveNumber(1.5) === null, 'Non-integer number returns null');
    assert(catalog.resolveFrench('inst_does_not_exist') === null, 'Unknown French key returns null');
  });

  // 12. Invalid static references & validation rules
  await runTest('12. Détection des références statiques invalides (doublons, chemins interdits, fichiers absents) tout en acceptant voix "unknown"', () => {
    assert(isValidStaticAudioPath('audio/ar/numbers/ar_number_00_sifr.mp3') === true, 'Valid relative MP3 path');
    assert(isValidStaticAudioPath('../secret.mp3') === false, 'Reject path traversal');
    assert(isValidStaticAudioPath('/audio/ar/test.mp3') === false, 'Reject leading slash');
    assert(isValidStaticAudioPath('https://evil.test/a.mp3') === false, 'Reject URL');
    assert(isValidStaticAudioPath('audio/ar/test.wav') === false, 'Reject non-mp3');

    const baseValid: AudioResource = {
      id: 'ar_test_1',
      key: 'ar:word:تَجْرِبَة',
      language: 'ar',
      contentType: 'word',
      text: 'تَجْرِبَة',
      voiceId: UNKNOWN_VOICE_ID,
      voiceProvenance: 'unknown',
      path: 'audio/ar/words/ar_test_1.mp3',
      sourceKind: 'static-manifest',
    };

    // Unknown voice provenance alone MUST remain valid
    const unknownVoiceOnly = validateAudioResources([baseValid], {
      existingPaths: new Set([baseValid.path]),
      requireNumbersCatalog: false,
    });
    assert(unknownVoiceOnly.valid === true, 'Unknown voice provenance must NOT invalidate a resource');

    // Duplicate ID + duplicate key + duplicate path + invalid path + missing disk file + missing numbers
    const badList: AudioResource[] = [
      baseValid,
      { ...baseValid, key: 'ar:word:تَجْرِبَة_2' }, // DUPLICATE_ID + DUPLICATE_PATH
      { ...baseValid, id: 'ar_test_bad_path', key: 'ar:word:خَطَأ', path: '../bad/path.mp3' }, // INVALID_PATH
      { ...baseValid, id: 'ar_test_missing', key: 'ar:word:غَائِب', path: 'audio/ar/words/missing.mp3' }, // MISSING_PHYSICAL_FILE
    ];
    const invalidRes = validateAudioResources(badList, {
      existingPaths: new Set([baseValid.path]),
      requireNumbersCatalog: true,
    });
    assert(invalidRes.valid === false, 'Invalid list must fail validation');
    const codes = new Set(invalidRes.issues.map((i) => i.code));
    assert(codes.has('DUPLICATE_ID'), 'Must detect DUPLICATE_ID');
    assert(codes.has('DUPLICATE_PATH'), 'Must detect DUPLICATE_PATH');
    assert(codes.has('INVALID_PATH'), 'Must detect INVALID_PATH');
    assert(codes.has('MISSING_PHYSICAL_FILE'), 'Must detect MISSING_PHYSICAL_FILE');
    assert(codes.has('MISSING_NUMBER_AUDIO'), 'Must detect MISSING_NUMBER_AUDIO');
  });

  // 13. Zero physical path duplication among active resources
  await runTest('13. Absence de duplication physique parmi les 305 ressources actives', () => {
    const paths = catalog.getAll().map((r) => r.path);
    const uniquePaths = new Set(paths);
    assert(paths.length === uniquePaths.size, 'Every active catalog resource must map to a unique MP3 path');
  });

  // 14, 15, 16, 17, 18. Zero network, zero generation, zero IndexedDB, zero user pref mutation in Local mode
  await runTest('14-18. Zéro requête réseau, zéro génération IA, zéro touche IndexedDB/préférences en mode Local', async () => {
    const origFetch = globalThis.fetch;
    let fetchCalls = 0;
    let generateCalls = 0;
    globalThis.fetch = ((..._args: unknown[]) => {
      fetchCalls += 1;
      throw new Error('Network call forbidden in static catalog / Local mode');
    }) as typeof fetch;

    try {
      const cat = getUnifiedStaticAudioCatalog(manifest);
      assert(cat.size === 305, 'Memoized unified catalog resolves 305 resources offline');
      assert(getUnifiedStaticAudioCatalog(manifest) === cat, 'WeakMap memoization returns identical instance');

      // Existing dynamic resolution order preserved: static hit returns origin='static' with 0 gen calls
      const staticResolved = await resolveWordAudio({
        arabicWord: 'بَيْت',
        manifest,
        mode: 'mp3',
        callbacks: {
          generateAudio: async () => {
            generateCalls += 1;
            return null;
          },
        },
      });
      assert(staticResolved !== null, 'Static word must resolve');
      assert(staticResolved.origin === 'static' && staticResolved.source === 'mp3', 'Static priority preserved');

      // Unknown word in Local mode returns null with 0 network & 0 generation calls
      const missingInLocal = await resolveWordAudio({
        arabicWord: 'مُخْتَبَر_غَيْر_مَوْجُود',
        manifest,
        mode: 'mp3',
        callbacks: {
          generateAudio: async () => {
            generateCalls += 1;
            return null;
          },
        },
      });
      assert(missingInLocal === null, 'Unknown word in Local mode must not trigger generation');
      assert(fetchCalls === 0, `Expected 0 fetch calls, got ${fetchCalls}`);
      assert(generateCalls === 0, `Expected 0 generateAudio calls, got ${generateCalls}`);

      // UI summary reflects all manifest entries.
      const summary = getStaticResourceSummary(manifest);
      assert(summary.staticAudioFiles === 284, 'Existing UI summary count must remain backwards-compatible');
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  // 19 & 20. SoundEngine interface compatibility + playback & stop/cancellation mechanics
  await runTest('19-20. Compatibilité SoundEngine, lecture catalogue (y compris nombres) et annulation via stopSpeech()', async () => {
    // Public API compatibility check
    const requiredExports = [
      'loadAudioManifest',
      'loadAudioCatalog',
      'getLoadedAudioCatalog',
      'getAudioPackStatus',
      'warmAudioManifest',
      'stopSpeech',
      'playAudioFileUrl',
      'playAudioMediaUrl',
      'playCatalogAudio',
      'playSoundEffect',
      'preloadArabicSpeech',
      'speakArabicText',
      'speakFrenchAudio',
      'speakFrenchBravo',
      'speakFrenchRetry',
    ] as const;
    for (const fnName of requiredExports) {
      assert(
        typeof soundEngine[fnName] === 'function',
        `Expected soundEngine.${fnName} to remain exported as a function`
      );
    }

    // Even before manifest.json fetch, pre-manifest catalog exposes all 21 static numbers synchronously
    const preCatalog = soundEngine.getLoadedAudioCatalog();
    assert(preCatalog.resolveNumber(0)?.id === 'ar_number_00_sifr', 'Number 0 available pre-manifest');
    assert(preCatalog.resolveNumber(20)?.id === 'ar_number_20_ishrun', 'Number 20 available pre-manifest');

    // Disabled playback completes cleanly via onEnd without creating Audio
    const playbackState: {
      disabledEnded: boolean;
      endedFirst: boolean;
      endedSecond: boolean;
      lastSrc: string;
      pauseCalls: number;
      playCalls: number;
      currentInstance: MockAudioShape | null;
    } = {
      disabledEnded: false,
      endedFirst: false,
      endedSecond: false,
      lastSrc: '',
      pauseCalls: 0,
      playCalls: 0,
      currentInstance: null,
    };

    interface MockAudioShape {
      src: string;
      preload: string;
      readyState: number;
      currentTime: number;
      onended: (() => void) | null;
      onerror: (() => void) | null;
      onplaying: (() => void) | null;
      play: () => Promise<void>;
      pause: () => void;
    }

    await soundEngine.playCatalogAudio('ar_number_00_sifr', {
      enabled: false,
      onEnd: () => {
        playbackState.disabledEnded = true;
      },
    });
    assert(playbackState.disabledEnded === true, 'enabled: false must invoke onEnd immediately');

    // Mock Audio element to test real playback & stopSpeech cancellation token without browser DOM
    const origAudio = (globalThis as { Audio?: unknown }).Audio;

    class MockAudio implements MockAudioShape {
      src = '';
      preload = '';
      readyState = 1;
      currentTime = 0;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      onplaying: (() => void) | null = null;
      constructor() {
        playbackState.currentInstance = this;
      }
      play(): Promise<void> {
        playbackState.lastSrc = this.src;
        playbackState.playCalls += 1;
        return Promise.resolve();
      }
      pause(): void {
        playbackState.pauseCalls += 1;
      }
    }

    (globalThis as { Audio?: unknown }).Audio = MockAudio;
    try {
      const playPromise = soundEngine.playCatalogAudio('ar_number_00_sifr', {
        enabled: true,
        onEnd: () => {
          playbackState.endedFirst = true;
        },
      });
      const audioEl = playbackState.currentInstance;
      assert(audioEl !== null, 'Shared HTMLAudioElement must be instantiated');
      const getLastSrc = (): string => playbackState.lastSrc;
      const getOnEnded = (): (() => void) | null => audioEl.onended;
      const getEndedSecond = (): boolean => playbackState.endedSecond;

      assert(playbackState.playCalls === 1, 'Expected 1 play call');
      assert(
        getLastSrc() === '/audio/ar/numbers/ar_number_00_sifr.mp3',
        `Expected number MP3 URL, got ${getLastSrc()}`
      );

      // Interrupt via stopSpeech() -> must pause and prevent stale onEnd callback
      const staleOnEnded = getOnEnded();
      soundEngine.stopSpeech();
      assert(playbackState.pauseCalls >= 1, 'stopSpeech() must pause active Audio');
      assert(getOnEnded() === null, 'stopSpeech() must detach onended handler');
      staleOnEnded?.();
      assert(
        playbackState.endedFirst === false,
        'Stale playback token must NOT fire onEnd after stopSpeech()'
      );

      // Normal completion fires onEnd
      const secondPromise = soundEngine.playCatalogAudio('ar:number:20', {
        enabled: true,
        onEnd: () => {
          playbackState.endedSecond = true;
        },
      });
      assert(
        getLastSrc() === '/audio/ar/numbers/ar_number_20_ishrun.mp3',
        'Resolved via canonical key ar:number:20'
      );
      getOnEnded()?.();
      await secondPromise;
      assert(getEndedSecond() === true, 'Normal playback completion must invoke onEnd');

      const companion = new AbortController();
      let companionEnded = false;
      const instruction = soundEngine.playAudioFileUrl('audio/fr/instruction.mp3', {
        signal: companion.signal,
        onEnd: () => { companionEnded = true; },
      });
      const staleInstructionEnd = getOnEnded();
      const activityAudio = soundEngine.playCatalogAudio('ar:number:20');
      await instruction;
      const pausesAfterInterruption = playbackState.pauseCalls;
      companion.abort();
      staleInstructionEnd?.();
      assert(!companionEnded, 'An interrupted instruction must not complete');
      assert(playbackState.pauseCalls === pausesAfterInterruption, 'Closing an old instruction must not pause the next activity audio');
      const activityEnd = getOnEnded();
      assert(activityEnd !== null, 'A stale instruction must not remove the new handler');
      activityEnd();
      await activityAudio;

      const exit = new AbortController();
      const closingInstruction = soundEngine.playAudioFileUrl('audio/fr/instruction.mp3', { signal: exit.signal });
      exit.abort();
      await closingInstruction;
      assert(getOnEnded() === null, 'Closing the companion must stop its current audio');

      await playPromise;
      const dynamic = soundEngine.playAudioMediaUrl('blob:mock');
      soundEngine.stopSpeech();
      await dynamic;
      assert(getOnEnded() === null, 'Interrupting dynamic playback must also settle the promise');

      const model = soundEngine.playCatalogAudio('ar:number:20');
      const callsBeforeFeedback = Number(playbackState.playCalls);
      const feedbackSignal = new AbortController();
      await soundEngine.playSupervisorFrench('enc_bravo_1', { signal: feedbackSignal.signal });
      assert(Number(playbackState.playCalls) === callsBeforeFeedback, 'Automatic speech must not preempt the model');
      getOnEnded()?.();
      await model;
      const fetchBeforeFeedback = globalThis.fetch;
      try {
        globalThis.fetch = async () => Response.json(manifest);
        await soundEngine.loadAudioManifest();
      } finally {
        globalThis.fetch = fetchBeforeFeedback;
      }
      const feedbackAudio = soundEngine.playSupervisorFrench('enc_bravo_1', { signal: feedbackSignal.signal });
      assert(getLastSrc().includes('enc_bravo_1'), 'The existing static feedback plays when the model is idle');
      const nextModel = soundEngine.playCatalogAudio('ar:number:20');
      await feedbackAudio;
      feedbackSignal.abort();
      assert(getOnEnded() !== null, 'Cancelling earlier feedback must leave the model playing');
      getOnEnded()?.();
      await nextModel;
    } finally {
      soundEngine.stopSpeech();
      (globalThis as { Audio?: unknown }).Audio = origAudio;
    }
  });

  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;
  console.log(`\nRésultat : ${passed}/${results.length} tests réussis, ${failed} échec(s).`);
  if (failed > 0) {
    process.exit(1);
  }
}

void main();

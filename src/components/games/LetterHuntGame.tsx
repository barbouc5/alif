import { useUiLocale } from '../../curriculum/UiLocaleContext';
import { PedagogicalFeedback, useSupervisorSpeech } from '../ui/SupervisorContext';
import { useReportPedagogicalExercise } from '../../curriculum/ActivePedagogyContext';
import { createPedagogicalSessionId } from '../../curriculum/progressionService';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Loader2,
  RefreshCw,
  RotateCcw,
  Star,
  Volume2,
  XCircle,
} from 'lucide-react';
import { ArabicLetter, CHAPTERS } from '../../data/arabicCurriculum';
import { useProgress } from '../../context/ProgressContext';
import { useCurriculum } from '../../curriculum/CurriculumContext';
import {
  buildCurriculumEnrichmentContext,
  filterWordEntriesByAllowedLexicalIds,
  resolveLetterHuntConfig,
  resolveToolInstanceConfig,
  type ResolvedLetterHuntConfig,
} from '../../curriculum/activityConfig';
import type { CurriculumResourceBundle } from '../../curriculum/curriculumResourceLoader';
import { AudioManifest, normalizeAudioText } from '../../utils/audioInventory';
import { useAudioConfig } from '../../utils/audioModeConfig';
import { AlifWordEntry } from '../../utils/alifWordBank';
import { buildLexicalId } from '../../utils/lexicalCatalog';
import type { ActivityInstanceId, LanguageCapabilities } from '../../curriculum/types';
import { requestLetterEnrichment } from '../../utils/dynamicEnrichmentService';
import {
  fetchNextPedagogicalWord,
  pickInitialLocalWordForLetter,
  playPedagogicalWord,
  resetLiveServiceCooldown,
} from '../../utils/pedagogicalContentService';
import {
  playSoundEffect,
  speakArabicText,
  stopSpeech,
} from '../../utils/soundEngine';
import { StoryIllustration } from '../StoryIllustration';
import { StandaloneActivityAction, ActivityStage } from '../ui/ActivityStage';
import { SlidingPanel } from '../ui/SlidingPanel';

type GamePhase = 'PLAYING' | 'ROUND_SUMMARY';

interface OptionTile {
  id: string;
  displayGlyph: string;
  nameFr: string;
  isCorrect: boolean;
}

interface RoundQuestion {
  target: ArabicLetter;
  promptHeading: string;
  promptDetail: string;
  spokenText: string;
  speechStyle: 'letter' | 'vowel' | 'word';
  wordEntry?: AlifWordEntry;
  options: OptionTile[];
}

interface LetterHuntGameProps {
  activityId?: ActivityInstanceId;
  initialChapter?: number | 'all';
  onBack: () => void;
}

function shuffleArray<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getScopedWordsForLetter(
  resources: CurriculumResourceBundle,
  letter: ArabicLetter,
  allowedLexicalIds: readonly string[] | null
): AlifWordEntry[] {
  const base = resources.getCompleteStaticWordsForLetter(letter);
  if (!allowedLexicalIds) return base;
  const filtered = filterWordEntriesByAllowedLexicalIds(
    base,
    allowedLexicalIds,
    resources.lexicalCatalog
  );
  return filtered.length > 0 ? filtered : base;
}

function buildWordStageQuestion(
  target: ArabicLetter,
  wordEntry: AlifWordEntry,
  resources: CurriculumResourceBundle,
  allowedLetters: readonly ArabicLetter[],
  choicesCount: number,
  normalizeKey: (input: string) => string,
  allowedLexicalIds: readonly string[] | null = null
): RoundQuestion {
  const targetNorm = normalizeKey(wordEntry.arabicWord);
  const distractorLimit = Math.max(1, choicesCount - 1);
  const distractorLetters = shuffleArray(allowedLetters.filter((l) => l.id !== target.id));
  const distractorTiles: OptionTile[] = [];
  const usedNorms = new Set<string>([targetNorm]);

  for (const letter of distractorLetters) {
    if (distractorTiles.length >= distractorLimit) break;
    const pool = getScopedWordsForLetter(resources, letter, allowedLexicalIds);
    const picked =
      pool.find((w) => !usedNorms.has(normalizeKey(w.arabicWord))) || pool[0];
    if (!picked) continue;
    const norm = normalizeKey(picked.arabicWord);
    if (usedNorms.has(norm)) continue;
    usedNorms.add(norm);
    distractorTiles.push({
      id: `${letter.id}_word_${norm}`,
      displayGlyph: picked.arabicWord,
      nameFr: picked.french,
      isCorrect: false,
    });
  }

  return {
    target,
    promptHeading: `Mot : ${wordEntry.french}`,
    promptDetail: wordEntry.translit
      ? `Prononciation : ${wordEntry.translit}`
      : `Contient la lettre ${target.nameFr} (${target.letter})`,
    spokenText: wordEntry.arabicWord,
    speechStyle: 'word',
    wordEntry,
    options: shuffleArray([
      {
        id: `${target.id}_word_${targetNorm}`,
        displayGlyph: wordEntry.arabicWord,
        nameFr: wordEntry.french,
        isCorrect: true,
      },
      ...distractorTiles,
    ]),
  };
}

/**
 * Visually similar Arabic letter families used when a curriculum enables
 * `preferConfusableDistractors: true` (e.g. consolidation of dotted pairs).
 */
const CONFUSABLE_LETTER_FAMILIES: Readonly<Record<string, readonly string[]>> = {
  alif: ['lam', 'dal', 'ra'],
  ba: ['ta', 'tha', 'nun', 'ya'],
  ta: ['ba', 'tha', 'nun', 'ya'],
  tha: ['ba', 'ta', 'nun', 'shin'],
  jim: ['ha', 'kha', 'ayn'],
  ha: ['jim', 'kha', 'ayn'],
  kha: ['jim', 'ha', 'ghayn'],
  dal: ['dhal', 'ra', 'zay'],
  dhal: ['dal', 'ra', 'zay'],
  ra: ['zay', 'dal', 'dhal', 'waw'],
  zay: ['ra', 'dal', 'dhal', 'waw'],
  sin: ['shin', 'sad', 'dad'],
  shin: ['sin', 'sad', 'dad', 'tha'],
  sad: ['dad', 'sin', 'shin', 'ta_emph'],
  dad: ['sad', 'sin', 'shin', 'dha_emph'],
  ta_emph: ['dha_emph', 'sad', 'dad'],
  dha_emph: ['ta_emph', 'sad', 'dad', 'dhal'],
  ayn: ['ghayn', 'ha', 'kha'],
  ghayn: ['ayn', 'ha', 'kha', 'fa'],
  fa: ['qaf', 'ghayn', 'waw'],
  qaf: ['fa', 'kaf', 'ghayn'],
  kaf: ['lam', 'qaf', 'dal'],
  lam: ['alif', 'kaf', 'nun'],
  mim: ['nun', 'ha_round', 'waw'],
  nun: ['ba', 'ta', 'tha', 'ya'],
  ha_round: ['ta', 'mim', 'waw'],
  waw: ['ra', 'zay', 'fa', 'qaf'],
  ya: ['ba', 'ta', 'tha', 'nun'],
};

function selectLetterDistractors(
  target: ArabicLetter,
  allowedLetters: readonly ArabicLetter[],
  count: number,
  preferConfusable: boolean
): ArabicLetter[] {
  const others = allowedLetters.filter((l) => l.id !== target.id);
  if (!preferConfusable) {
    return shuffleArray(others).slice(0, count);
  }
  const confusableIds = new Set(CONFUSABLE_LETTER_FAMILIES[target.id] ?? []);
  const confusables = shuffleArray(others.filter((l) => confusableIds.has(l.id)));
  const rest = shuffleArray(others.filter((l) => !confusableIds.has(l.id)));
  return [...confusables, ...rest].slice(0, count);
}

function buildQuestions(
  chapterFilter: number | 'all',
  manifest: AudioManifest | null,
  resources: CurriculumResourceBundle,
  config: ResolvedLetterHuntConfig,
  capabilities: Pick<LanguageCapabilities, 'shortVowelDiacritics' | 'contextualForms'>,
  normalizeKey: (input: string) => string
): RoundQuestion[] {
  const allowedLetters = config.letters;
  const totalRounds = config.questionsPerSession;
  const distractorCount = Math.max(1, Math.min(config.choicesCount - 1, allowedLetters.length - 1));

  if (chapterFilter !== 'all' && config.supportsChapterFilter) {
    const target =
      allowedLetters.find((l) => l.chapter === chapterFilter) || allowedLetters[0];
    const distractors = config.preferConfusableDistractors
      ? selectLetterDistractors(target, allowedLetters, allowedLetters.length - 1, true)
      : shuffleArray(allowedLetters.filter((l) => l.id !== target.id));

    const pickDistractors = (offset: number): ArabicLetter[] => {
      if (config.preferConfusableDistractors) {
        return selectLetterDistractors(target, allowedLetters, distractorCount, true);
      }
      const picked: ArabicLetter[] = [];
      const seen = new Set<string>();
      for (let k = 0; k < distractors.length && picked.length < distractorCount; k++) {
        const candidate = distractors[(offset + k) % distractors.length];
        if (!seen.has(candidate.id)) {
          seen.add(candidate.id);
          picked.push(candidate);
        }
      }
      return picked;
    };

    const stages: Array<{
      heading: string;
      detail: string;
      spoken: string;
      speechStyle: 'letter' | 'vowel';
      getGlyph: (l: ArabicLetter) => string;
    }> = [
      {
        heading: `Trouve « ${target.nameFr} »`,
        detail: `Forme isolée · Son [${target.phonetic}]`,
        spoken: target.arabicName,
        speechStyle: 'letter',
        getGlyph: (l) => l.letter,
      },
      ...(capabilities.shortVowelDiacritics
        ? [
            {
              heading: `« ${target.nameFr} » + Fatha`,
              detail: 'Voyelle courte [a] au-dessus',
              spoken: target.vowels.fatha,
              speechStyle: 'vowel' as const,
              getGlyph: (l: ArabicLetter) => l.vowels.fatha,
            },
            {
              heading: `« ${target.nameFr} » + Kasra`,
              detail: 'Voyelle courte [i] en dessous',
              spoken: target.vowels.kasra,
              speechStyle: 'vowel' as const,
              getGlyph: (l: ArabicLetter) => l.vowels.kasra,
            },
            {
              heading: `« ${target.nameFr} » + Damma`,
              detail: 'Voyelle courte [ou] en boucle',
              spoken: target.vowels.damma,
              speechStyle: 'vowel' as const,
              getGlyph: (l: ArabicLetter) => l.vowels.damma,
            },
          ]
        : []),
      ...(capabilities.contextualForms
        ? [
            {
              heading: `« ${target.nameFr} » au début`,
              detail: 'Forme initiale du mot',
              spoken: target.arabicName,
              speechStyle: 'letter' as const,
              getGlyph: (l: ArabicLetter) => l.forms.initial,
            },
            {
              heading: `« ${target.nameFr} » au milieu`,
              detail: 'Forme médiane du mot',
              spoken: target.arabicName,
              speechStyle: 'letter' as const,
              getGlyph: (l: ArabicLetter) => l.forms.medial,
            },
            {
              heading: `« ${target.nameFr} » à la fin`,
              detail: 'Forme finale du mot',
              spoken: target.arabicName,
              speechStyle: 'letter' as const,
              getGlyph: (l: ArabicLetter) => l.forms.final,
            },
          ]
        : []),
    ];

    const staticQuestions: RoundQuestion[] = stages.map((stage, idx) => {
      const others = pickDistractors(idx * distractorCount);
      const options: OptionTile[] = shuffleArray([
        {
          id: `${target.id}_${idx}`,
          displayGlyph: stage.getGlyph(target),
          nameFr: target.nameFr,
          isCorrect: true,
        },
        ...others.map((o) => ({
          id: `${o.id}_${idx}`,
          displayGlyph: stage.getGlyph(o),
          nameFr: o.nameFr,
          isCorrect: false,
        })),
      ]);

      return {
        target,
        promptHeading: stage.heading,
        promptDetail: stage.detail,
        spokenText: stage.spoken,
        speechStyle: stage.speechStyle,
        options,
      };
    });

    const dynamicWord = pickInitialLocalWordForLetter({
      scope: `${config.schoolLevelId}:${config.activityId}:chapter:${target.id}`,
      letter: target,
      manifest,
      purpose: 'vocabulary',
      staticPoolOverride: getScopedWordsForLetter(resources, target, config.allowedLexicalIds),
    });

    const allChapterQuestions = [
      ...staticQuestions,
      buildWordStageQuestion(
        target,
        dynamicWord,
        resources,
        allowedLetters,
        config.choicesCount,
        normalizeKey,
        config.allowedLexicalIds
      ),
    ];
    if (totalRounds <= allChapterQuestions.length) {
      return allChapterQuestions.slice(0, totalRounds);
    }
    const extended: RoundQuestion[] = [];
    while (extended.length < totalRounds) {
      extended.push(allChapterQuestions[extended.length % allChapterQuestions.length]);
    }
    return extended;
  }

  const selectedTargets: ArabicLetter[] = [];
  while (selectedTargets.length < totalRounds) {
    const batch = shuffleArray(allowedLetters);
    for (const letter of batch) {
      if (selectedTargets.length >= totalRounds) break;
      selectedTargets.push(letter);
    }
  }

  // Data-driven syllables, contextual forms & vocalized word recognition mode
  if (config.focusMode === 'syllables-and-forms') {
    const roundKinds: Array<
      'fatha' | 'kasra' | 'damma' | 'initial' | 'medial' | 'final' | 'word'
    > = [
      ...(capabilities.shortVowelDiacritics ? (['fatha', 'kasra', 'damma'] as const) : []),
      ...(capabilities.contextualForms ? (['initial', 'medial', 'final'] as const) : []),
      'word',
    ];

    return selectedTargets.map((target, idx) => {
      const kind = roundKinds[idx % roundKinds.length];
      if (kind === 'word') {
        const wordEntry = pickInitialLocalWordForLetter({
          scope: `${config.schoolLevelId}:${config.activityId}:word:${target.id}`,
          letter: target,
          manifest,
          purpose: 'vocabulary',
          staticPoolOverride: getScopedWordsForLetter(resources, target, config.allowedLexicalIds),
        });
        return buildWordStageQuestion(
          target,
          wordEntry,
          resources,
          allowedLetters,
          config.choicesCount,
          normalizeKey,
          config.allowedLexicalIds
        );
      }

      const others = selectLetterDistractors(
        target,
        allowedLetters,
        distractorCount,
        config.preferConfusableDistractors
      );

      if (kind === 'fatha' || kind === 'kasra' || kind === 'damma') {
        const vowelMeta =
          kind === 'fatha'
            ? { label: 'Fatha [a]', detail: 'Écoute la syllabe avec voyelle courte [a]' }
            : kind === 'kasra'
              ? { label: 'Kasra [i]', detail: 'Écoute la syllabe avec voyelle courte [i]' }
              : { label: 'Damma [ou]', detail: 'Écoute la syllabe avec voyelle courte [ou]' };
        const options: OptionTile[] = shuffleArray([
          {
            id: `${target.id}_${kind}_${idx}`,
            displayGlyph: target.vowels[kind],
            nameFr: `${target.nameFr} · ${vowelMeta.label}`,
            isCorrect: true,
          },
          ...others.map((o) => ({
            id: `${o.id}_${kind}_${idx}`,
            displayGlyph: o.vowels[kind],
            nameFr: o.nameFr,
            isCorrect: false,
          })),
        ]);
        return {
          target,
          promptHeading: `Syllabe : « ${target.nameFr} » + ${vowelMeta.label}`,
          promptDetail: vowelMeta.detail,
          spokenText: target.vowels[kind],
          speechStyle: 'vowel',
          options,
        };
      }

      const formMeta =
        kind === 'initial'
          ? { label: 'au début du mot', detail: 'Reconnais la forme initiale parmi des lettres proches' }
          : kind === 'medial'
            ? { label: 'au milieu du mot', detail: 'Reconnais la forme médiane parmi des lettres proches' }
            : { label: 'à la fin du mot', detail: 'Reconnais la forme finale parmi des lettres proches' };

      const options: OptionTile[] = shuffleArray([
        {
          id: `${target.id}_${kind}_${idx}`,
          displayGlyph: target.forms[kind],
          nameFr: target.nameFr,
          isCorrect: true,
        },
        ...others.map((o) => ({
          id: `${o.id}_${kind}_${idx}`,
          displayGlyph: o.forms[kind],
          nameFr: o.nameFr,
          isCorrect: false,
        })),
      ]);

      return {
        target,
        promptHeading: `« ${target.nameFr} » ${formMeta.label}`,
        promptDetail: formMeta.detail,
        spokenText: target.arabicName,
        speechStyle: 'letter',
        options,
      };
    });
  }

  return selectedTargets.map((target, idx) => {
    const others = selectLetterDistractors(
      target,
      allowedLetters,
      distractorCount,
      config.preferConfusableDistractors
    );
    const hintWord = pickInitialLocalWordForLetter({
      scope: `${config.schoolLevelId}:${config.activityId}:hint:${target.id}`,
      letter: target,
      manifest,
      purpose: 'vocabulary',
      staticPoolOverride: getScopedWordsForLetter(resources, target, config.allowedLexicalIds),
    });
    const options: OptionTile[] = shuffleArray([
      {
        id: `${target.id}_${idx}`,
        displayGlyph: target.letter,
        nameFr: target.nameFr,
        isCorrect: true,
      },
      ...others.map((o) => ({
        id: `${o.id}_${idx}`,
        displayGlyph: o.letter,
        nameFr: o.nameFr,
        isCorrect: false,
      })),
    ]);

    return {
      target,
      promptHeading: `« ${target.nameFr} »`,
      promptDetail: `Son [${target.phonetic}] · Exemple : ${hintWord.french} (${hintWord.arabicWord})`,
      spokenText: target.arabicName,
      speechStyle: 'letter',
      options,
    };
  });
}

export const LetterHuntGame: React.FC<LetterHuntGameProps> = ({
  activityId,
  initialChapter = 1,
  onBack,
}) => {
  const { t: uiTranslate, legacy: uiLegacy, locale } = useUiLocale();
  const { speakFrenchAudio, speakFrenchRetry } = useSupervisorSpeech();
  const {
    progress,
    markLetterMastered,
    recordPedagogicalEvent,
  } = useProgress();
  const [progressSessionId] = useState(createPedagogicalSessionId);
  const {
    activeCurriculum,
    activeLanguage,
    linguisticAdapter,
    activeResources,
    mergedManifest,
    contextEpoch,
  } = useCurriculum();
  const fontClass = activeLanguage.typography.fontClass;
  const readingDir = activeLanguage.readingDirection;
  const { normalizeSearchKey } = linguisticAdapter;
  const audioConfig = useAudioConfig();

  const instanceResolution = useMemo(
    () =>
      activityId
        ? resolveToolInstanceConfig(activeCurriculum, activityId, {
            resources: activeResources,
            expectedToolId: 'qcm-recognition',
          })
        : null,
    [activeCurriculum, activeResources, activityId]
  );

  const isInstanceUnavailable =
    Boolean(activityId) &&
    (!instanceResolution || !instanceResolution.ok || !instanceResolution.config.enabled);

  const config: ResolvedLetterHuntConfig = useMemo(() => {
    if (instanceResolution?.ok) {
      return instanceResolution.config as ResolvedLetterHuntConfig;
    }
    return resolveLetterHuntConfig(activeCurriculum, undefined, activeResources);
  }, [instanceResolution, activeCurriculum, activeResources]);

  const enrichmentContext = useMemo(
    () =>
      buildCurriculumEnrichmentContext(activeCurriculum, {
        activityId: config.activityId,
      }),
    [activeCurriculum, config.activityId]
  );
  const effectiveAudioMode =
    config.usesDynamicEnrichment || config.consumesDynamicCache
      ? audioConfig.mode
      : 'mp3';

  const availableChapters = useMemo(
    () =>
      config.letters.map((letter) => {
        const historical = CHAPTERS.find((c) => c.id === letter.chapter);
        return (
          historical ?? {
            id: letter.chapter,
            letterId: letter.id,
            title: `Chapitre ${letter.chapter} — ${letter.nameFr}`,
            letter: letter.letter,
            phonetic: letter.phonetic,
          }
        );
      }),
    [config.letters]
  );

  const normalizeChapterFilter = useCallback(
    (requested: number | 'all'): number | 'all' => {
      if (!config.supportsChapterFilter) return 'all';
      if (requested === 'all') return 'all';
      if (availableChapters.some((c) => c.id === requested)) return requested;
      return availableChapters[0]?.id ?? 'all';
    },
    [availableChapters, config.supportsChapterFilter]
  );

  const [chapterFilter, setChapterFilter] = useState<number | 'all'>(() =>
    normalizeChapterFilter(initialChapter)
  );
  const [phase, setPhase] = useState<GamePhase>('PLAYING');
  const [questions, setQuestions] = useState<RoundQuestion[]>(() =>
    buildQuestions(
      normalizeChapterFilter(initialChapter),
      mergedManifest,
      activeResources,
      config,
      activeLanguage.capabilities,
      normalizeSearchKey
    )
  );
  const [roundIdx, setRoundIdx] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [roundStatus, setRoundStatus] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [hadWrongAttempt, setHadWrongAttempt] = useState(false);
  const [earnedStarsInRun, setEarnedStarsInRun] = useState(0);
  const [isChapterDrawerOpen, setIsChapterDrawerOpen] = useState(false);
  const [isRefreshingWord, setIsRefreshingWord] = useState(false);

  const timerRef = useRef<number | null>(null);
  const refreshAbortRef = useRef<AbortController | null>(null);
  const selectionSeqRef = useRef(0);
  const contextEpochRef = useRef(contextEpoch);
  contextEpochRef.current = contextEpoch;
  const prevConfigSignatureRef = useRef<string>(config.configSignature);

  const speakQuestion = useCallback(
    (q: RoundQuestion) => {
      if (q.speechStyle === 'word' && q.wordEntry) {
        playPedagogicalWord(q.wordEntry, {
          enabled: progress.soundEnabled,
          fallbackPool: activeResources.getCompleteStaticWordsForLetter(q.target),
        });
        return;
      }
      speakArabicText(q.spokenText, {
        enabled: progress.soundEnabled,
        style: q.speechStyle,
      });
    },
    [activeResources, progress.soundEnabled]
  );

  const roundRunIdRef = useRef(0);
  const presentedKeyRef = useRef<string | null>(null);

  const getQuestionResourceMeta = useCallback((q: RoundQuestion) => {
    if (q.speechStyle === 'word' && q.wordEntry) {
      return {
        resourceId: buildLexicalId(normalizeAudioText(q.wordEntry.arabicWord)),
        contentType: 'word' as const,
      };
    }
    if (q.speechStyle === 'vowel') {
      const vowel = (['fatha', 'kasra', 'damma'] as const).find((key) => q.target.vowels[key] === q.spokenText);
      return {
        resourceId: `syl:${q.target.id}:${vowel ?? q.spokenText}`,
        contentType: 'syllable' as const,
      };
    }
    return {
      resourceId: q.target.id,
      contentType: 'letter' as const,
    };
  }, []);

  const launchRoundSet = useCallback(
    (targetFilter: number | 'all', speakFirst: boolean) => {
      selectionSeqRef.current += 1;
      roundRunIdRef.current += 1;
      presentedKeyRef.current = null;
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      refreshAbortRef.current?.abort();
      refreshAbortRef.current = null;
      setIsRefreshingWord(false);
      stopSpeech();

      const safeFilter = normalizeChapterFilter(targetFilter);
      const built = buildQuestions(
        safeFilter,
        mergedManifest,
        activeResources,
        config,
        activeLanguage.capabilities,
        normalizeSearchKey
      );
      setChapterFilter(safeFilter);
      setQuestions(built);
      setRoundIdx(0);
      setCorrectCount(0);
      setStreak(0);
      setSelectedId(null);
      setRoundStatus('idle');
      setHadWrongAttempt(false);
      setEarnedStarsInRun(0);
      setPhase('PLAYING');
      if (!isInstanceUnavailable) {
        recordPedagogicalEvent({
          type: 'activity_started',
          activityId: config.activityId,
          toolId: 'qcm-recognition',
          mode: config.focusMode,
          measurable: true,
        });
      }
      if (speakFirst && built[0]) {
        speakQuestion(built[0]);
      }
    },
    [
      activeLanguage.capabilities,
      activeResources,
      config,
      isInstanceUnavailable,
      mergedManifest,
      normalizeChapterFilter,
      normalizeSearchKey,
      recordPedagogicalEvent,
      speakQuestion,
    ]
  );

  useEffect(() => {
    launchRoundSet(initialChapter, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialChapter]);

  // Clean reset whenever active curriculum configuration changes
  useEffect(() => {
    if (prevConfigSignatureRef.current === config.configSignature) return;
    prevConfigSignatureRef.current = config.configSignature;
    launchRoundSet(normalizeChapterFilter(chapterFilter), false);
  }, [config.configSignature, chapterFilter, launchRoundSet, normalizeChapterFilter]);

  useEffect(() => {
    if (audioConfig.mode === 'gemini-live') {
      resetLiveServiceCooldown();
      return;
    }
    refreshAbortRef.current?.abort();
    refreshAbortRef.current = null;
    setIsRefreshingWord(false);
  }, [audioConfig.mode]);

  useEffect(() => {
    return () => {
      refreshAbortRef.current?.abort();
      if (timerRef.current) window.clearTimeout(timerRef.current);
      stopSpeech();
    };
  }, []);

  const currentQuestion = questions[roundIdx];

  useEffect(() => {
    if (isInstanceUnavailable || phase !== 'PLAYING' || !currentQuestion) return;
    const key = `${roundRunIdRef.current}:${roundIdx}`;
    if (presentedKeyRef.current === key) return;
    presentedKeyRef.current = key;
    const meta = getQuestionResourceMeta(currentQuestion);
    recordPedagogicalEvent({
      type: 'question_presented',
      activityId: config.activityId,
      toolId: 'qcm-recognition',
      mode: config.focusMode,
      resourceId: meta.resourceId,
      contentType: meta.contentType,
      measurable: true,
    });
  }, [
    config.activityId,
    config.focusMode,
    currentQuestion,
    getQuestionResourceMeta,
    isInstanceUnavailable,
    phase,
    recordPedagogicalEvent,
    roundIdx,
  ]);

  useEffect(() => {
    if (
      !isInstanceUnavailable &&
      effectiveAudioMode === 'gemini-live' &&
      config.usesDynamicEnrichment &&
      currentQuestion?.target
    ) {
      requestLetterEnrichment(currentQuestion.target, mergedManifest, {
        curriculumContext: enrichmentContext,
      });
    }
  }, [
    isInstanceUnavailable,
    effectiveAudioMode,
    config.usesDynamicEnrichment,
    currentQuestion?.target,
    mergedManifest,
    enrichmentContext,
  ]);

  const handleRefreshWordStage = useCallback(async () => {
    if (
      !currentQuestion ||
      currentQuestion.speechStyle !== 'word' ||
      roundStatus === 'correct'
    ) {
      return;
    }

    refreshAbortRef.current?.abort();
    const controller = new AbortController();
    refreshAbortRef.current = controller;
    const requestSeq = selectionSeqRef.current + 1;
    selectionSeqRef.current = requestSeq;
    const roundIdxAtRequest = roundIdx;
    const targetLetterAtRequest = currentQuestion.target;
    const epochAtRequest = contextEpochRef.current;
    setIsRefreshingWord(true);

    try {
      const { word } = await fetchNextPedagogicalWord({
        scope: `${config.schoolLevelId}:${config.activityId}:${targetLetterAtRequest.id}`,
        letter: targetLetterAtRequest,
        manifest: mergedManifest,
        currentArabicWord: currentQuestion.spokenText,
        purpose: 'audio-only', // Word stage displays text + audio (no SVG needed), requires exact audio
        staticPoolOverride: activeResources.getCompleteStaticWordsForLetter(targetLetterAtRequest),
        allowedLetterIds: config.allowedLetterIds,
        consumeDynamicCache: config.consumesDynamicCache,
        enableEnrichment: config.usesDynamicEnrichment,
        curriculumContext: enrichmentContext,
        mode: effectiveAudioMode,
        signal: controller.signal,
      });

      if (
        controller.signal.aborted ||
        selectionSeqRef.current !== requestSeq ||
        contextEpochRef.current !== epochAtRequest
      ) {
        return;
      }

      if (word) {
        stopSpeech();
        const refreshedQuestion = buildWordStageQuestion(
          targetLetterAtRequest,
          word,
          activeResources,
          config.letters,
          config.choicesCount,
          normalizeSearchKey,
          config.allowedLexicalIds
        );
        setQuestions((prev) =>
          prev.map((q, i) => (i === roundIdxAtRequest ? refreshedQuestion : q))
        );
        setSelectedId(null);
        setRoundStatus('idle');
        speakQuestion(refreshedQuestion);
      }
    } finally {
      if (refreshAbortRef.current === controller) {
        refreshAbortRef.current = null;
      }
      if (selectionSeqRef.current === requestSeq) {
        setIsRefreshingWord(false);
      }
    }
  }, [
    activeResources,
    config.activityId,
    config.allowedLetterIds,
    config.choicesCount,
    config.consumesDynamicCache,
    config.letters,
    config.usesDynamicEnrichment,
    currentQuestion,
    effectiveAudioMode,
    enrichmentContext,
    mergedManifest,
    normalizeSearchKey,
    roundIdx,
    roundStatus,
    speakQuestion,
  ]);

  const totalRounds = questions.length || config.questionsPerSession;

  const advanceRound = (nextCorrectCount: number, nextStars: number) => {
    if (roundIdx + 1 >= totalRounds) {
      const bonus =
        nextCorrectCount >= config.highScoreThreshold
          ? config.highScoreBonusStars
          : config.standardBonusStars;
      const totalAward = nextStars + bonus;
      setEarnedStarsInRun(totalAward);
      recordPedagogicalEvent({
        type: 'session_completed',
        activityId: config.activityId,
        toolId: 'qcm-recognition',
        mode: config.focusMode,
        score: nextCorrectCount,
        total: totalRounds,
        measurable: true,
        dedupeKey: `${progressSessionId}:lh_sess_${config.activityId}_${roundRunIdRef.current}`,
      }, config.schoolLevelId, { reward: { stars: totalAward, reason: `${config.labelFr} terminée (${nextCorrectCount}/${totalRounds}) !`, countGame: true } });
      playSoundEffect('fanfare', progress.soundEnabled);
      setPhase('ROUND_SUMMARY');
    } else {
      const nextIdx = roundIdx + 1;
      setRoundIdx(nextIdx);
      setSelectedId(null);
      setRoundStatus('idle');
      setHadWrongAttempt(false);
      speakQuestion(questions[nextIdx]);
    }
  };

  const handleOptionClick = (option: OptionTile) => {
    if (!currentQuestion || roundStatus === 'correct') return;
    setSelectedId(option.id);
    const meta = getQuestionResourceMeta(currentQuestion);

    if (option.isCorrect) {
      playSoundEffect('success', progress.soundEnabled);
      setRoundStatus('correct');
      const nextCorrect = hadWrongAttempt ? correctCount : correctCount + 1;
      const nextStreak = hadWrongAttempt ? 1 : streak + 1;
      const starsForHit = hadWrongAttempt ? config.retryRewardStars : config.rewardStars;
      const nextStars = earnedStarsInRun + starsForHit;

      setCorrectCount(nextCorrect);
      setStreak(nextStreak);
      setEarnedStarsInRun(nextStars);
      markLetterMastered(currentQuestion.target.id);

      recordPedagogicalEvent({
        type: 'answer_correct',
        activityId: config.activityId,
        toolId: 'qcm-recognition',
        mode: config.focusMode,
        resourceId: meta.resourceId,
        contentType: meta.contentType,
        firstTry: !hadWrongAttempt,
        measurable: true,
      });
      recordPedagogicalEvent({
        type: 'exercise_completed',
        activityId: config.activityId,
        toolId: 'qcm-recognition',
        mode: config.focusMode,
        resourceId: meta.resourceId,
        contentType: meta.contentType,
        measurable: true,
        dedupeKey: `${progressSessionId}:lh_ex_${config.activityId}_${roundRunIdRef.current}_${roundIdx}`,
      });

      const scheduledSeq = selectionSeqRef.current;
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        if (selectionSeqRef.current !== scheduledSeq) return;
        advanceRound(nextCorrect, nextStars);
      }, 1100);
    } else {
      playSoundEffect('tryAgain', progress.soundEnabled);
      speakFrenchRetry({ enabled: progress.soundEnabled });
      setRoundStatus('wrong');
      setHadWrongAttempt(true);
      setStreak(0);
      recordPedagogicalEvent({
        type: 'answer_incorrect',
        activityId: config.activityId,
        toolId: 'qcm-recognition',
        mode: config.focusMode,
        resourceId: meta.resourceId,
        contentType: meta.contentType,
        measurable: true,
      });
    }
  };

  const chapterLabel = useMemo(() => {
    if (chapterFilter === 'all') return `${availableChapters.length} chapitres`;
    return availableChapters.find((c) => c.id === chapterFilter)?.title || `Chapitre ${chapterFilter}`;
  }, [availableChapters, chapterFilter]);

  const activeChapterGlyph =
    chapterFilter === 'all'
      ? `${availableChapters[0]?.letter || 'أ'}-${availableChapters[availableChapters.length - 1]?.letter || 'ي'}`
      : availableChapters.find((c) => c.id === chapterFilter)?.letter || availableChapters[0]?.letter || 'أ';

  const nextChapterItem = useMemo(() => {
    if (typeof chapterFilter !== 'number' || !config.supportsChapterFilter) return null;
    const idx = availableChapters.findIndex((c) => c.id === chapterFilter);
    if (idx < 0 || idx + 1 >= availableChapters.length) return null;
    return availableChapters[idx + 1];
  }, [availableChapters, chapterFilter, config.supportsChapterFilter]);

  const optionsGridClass =
    config.choicesCount === 2
      ? 'grid-cols-2'
      : config.choicesCount === 3
      ? 'grid-cols-1 sm:grid-cols-3'
      : config.choicesCount === 4
      ? 'grid-cols-2 md:grid-cols-4'
      : 'grid-cols-2 md:grid-cols-3';

  useReportPedagogicalExercise({
    ...(currentQuestion ? getQuestionResourceMeta(currentQuestion) : {}),
    outcome: roundStatus === 'wrong' ? 'incorrect' : roundStatus === 'correct' ? 'correct' : undefined,
  });

  if (isInstanceUnavailable) {
    const errorMessage =
      instanceResolution && !instanceResolution.ok
        ? instanceResolution.message
        : `L'instance « ${activityId} » est désactivée ou indisponible dans ce programme.`;
    return (
      <ActivityStage
        title={uiTranslate("screens.alphabetExplorer.text009")}
        subtitle={uiLegacy(errorMessage)}
        onBack={onBack}
      >
        <div className="flex-1 min-h-0 bg-white border border-[#E2E8F0] rounded-2xl sm:rounded-3xl p-6 flex flex-col items-center justify-center text-center gap-3">
          <p className="text-base sm:text-lg font-bold text-[#0F172A]">{uiTranslate("screens.letterHuntGame.text001")}</p>
          <p className="text-xs sm:text-sm text-[#64748B] max-w-md">{uiLegacy(errorMessage)}</p>
        </div>
      </ActivityStage>
    );
  }

  const baseSubtitle =
    phase === 'PLAYING'
      ? `${chapterLabel} · Manche ${roundIdx + 1}/${totalRounds}`
      : chapterLabel;
  const stageSubtitle = config.descriptionFr
    ? `${config.descriptionFr} · ${baseSubtitle}`
    : baseSubtitle;

  return (
    <ActivityStage
      title={uiLegacy(config.labelFr)}
      subtitle={stageSubtitle}
      onBack={onBack}
      actions={
        <>
          <span className="min-h-[44px] px-2.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] inline-flex items-center gap-1 text-xs font-bold text-[#D97706] tabular-nums">
            <Star className="w-3.5 h-3.5 fill-[#F59E0B] text-[#D97706]" />
            +{earnedStarsInRun}
          </span>

          {config.supportsChapterFilter && (
            <button
              type="button"
              onClick={() => setIsChapterDrawerOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={isChapterDrawerOpen}
              className="min-h-[44px] px-3 rounded-xl bg-[#E0F2FE] border border-[#BAE6FD] hover:bg-[#BAE6FD]/60 text-[#0369A1] text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap active:scale-[0.98]"
            >
              <BookOpen className="w-4 h-4 shrink-0" />
              <span>{uiTranslate("screens.letterHuntGame.text002")}</span>
              <span dir={readingDir} aria-hidden="true" className={`${fontClass} text-sm text-[#B45309]`}>
                {activeChapterGlyph}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => launchRoundSet(chapterFilter, true)}
            aria-label={uiTranslate("screens.letterHuntGame.text012")}
            className="min-h-[44px] min-w-[44px] px-2.5 rounded-xl bg-white border border-[#CBD5E1] hover:bg-[#F1F5F9] text-[#0F172A] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap active:scale-[0.98]"
          >
            <RotateCcw className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">{uiTranslate("actions.playAgain")}</span>
          </button>
        </>
      }
    >
      {phase === 'ROUND_SUMMARY' ? (
        <div className="flex-1 min-h-0 flex items-center justify-center">
          <div className="w-full max-w-xl bg-white border border-[#E2E8F0] rounded-3xl p-5 sm:p-7 text-center space-y-4 shadow-xs">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-[#FEF3C7] flex items-center justify-center">
              <StoryIllustration id="star" className="w-12 h-12" />
            </div>

            <div>
              <p className="text-xs font-bold text-[#059669] mb-1">{chapterLabel}</p>
              <h2 className="text-xl sm:text-2xl font-bold text-[#0F172A]">
                <PedagogicalFeedback kind="success" text="Bravo jeune explorateur !" />
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-3 max-w-sm mx-auto">
              <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-3">
                <div className="text-xs text-[#64748B]">{uiTranslate("screens.letterHuntGame.text003")}</div>
                <div className="text-xl sm:text-2xl font-bold text-[#0F172A] tabular-nums">
                  {correctCount} / {totalRounds}
                </div>
              </div>
              <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-2xl p-3">
                <div className="text-xs text-[#92400E]">{uiTranslate("screens.letterHuntGame.text004")}</div>
                <div className="text-xl sm:text-2xl font-bold text-[#D97706] tabular-nums flex items-center justify-center gap-1">
                  <Star className="w-5 h-5 fill-[#F59E0B] text-[#D97706]" />
                  +{earnedStarsInRun}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => launchRoundSet(chapterFilter, true)}
                className="min-h-[48px] inline-flex items-center gap-2 px-5 py-2.5 bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-bold rounded-xl transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" />{uiTranslate("actions.playAgain")}</button>
              {nextChapterItem && (
                <button
                  type="button"
                  onClick={() => launchRoundSet(nextChapterItem.id, true)}
                  className="min-h-[48px] px-5 py-2.5 bg-[#059669] hover:bg-[#047857] text-white text-sm font-bold rounded-xl transition-colors whitespace-nowrap"
                >{uiTranslate("screens.letterHuntGame.text005", { p0: nextChapterItem.id })}</button>
              )}
              <StandaloneActivityAction>
                <button
                  type="button"
                  onClick={onBack}
                  className="min-h-[48px] px-5 py-2.5 bg-[#EEF2F6] hover:bg-[#E2E8F0] text-[#0F172A] text-sm font-bold rounded-xl transition-colors whitespace-nowrap"
                >{uiTranslate("screens.letterHuntGame.text006")}</button>
              </StandaloneActivityAction>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col bg-white border border-[#E2E8F0] rounded-3xl p-3 sm:p-5 gap-3">
          {/* Thin Progress Strip */}
          <div className="shrink-0 flex items-center gap-3">
            <div className="flex-1 h-2 bg-[#E2E8F0] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#0284C7] transition-transform duration-200 origin-left"
                style={{
                  transform: `scaleX(${(roundIdx + (roundStatus === 'correct' ? 1 : 0)) / totalRounds})`,
                }}
              />
            </div>
            <span className="text-xs font-bold text-[#475569] tabular-nums whitespace-nowrap">{uiTranslate("screens.letterHuntGame.text007", { p0: streak })}</span>
          </div>

          {currentQuestion && (
            <>
              {/* Prompt + Audio CTA */}
              <div className="shrink-0 flex flex-col sm:flex-row items-center justify-between gap-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl px-4 py-3">
                <div className="text-center sm:text-left min-w-0">
                  <h2 className="text-lg sm:text-2xl font-bold text-[#0F172A] truncate">
                    {uiLegacy(currentQuestion.promptHeading)}
                  </h2>
                  <p className="text-xs sm:text-sm text-[#475569] truncate">
                    {uiLegacy(currentQuestion.promptDetail)}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {currentQuestion.speechStyle === 'word' && (
                    <button
                      type="button"
                      onClick={() => void handleRefreshWordStage()}
                      disabled={roundStatus === 'correct' || isRefreshingWord}
                      aria-label={uiTranslate("screens.letterHuntGame.text013")}
                      title={uiTranslate("screens.letterHuntGame.text014")}
                      className="min-w-[46px] min-h-[48px] px-3 rounded-2xl border border-[#CBD5E1] bg-white hover:bg-[#F0F9FF] hover:border-[#7DD3FC] disabled:opacity-45 text-[#0369A1] inline-flex items-center justify-center transition-colors active:scale-[0.98]"
                    >
                      {isRefreshingWord ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <RefreshCw className="w-4 h-4" />
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => speakQuestion(currentQuestion)}
                    className="min-h-[48px] px-5 py-2.5 bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-bold rounded-2xl inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 active:scale-[0.98]"
                  >
                    <Volume2 className="w-5 h-5" />{uiTranslate("actions.listen")}</button>
                </div>
              </div>

              {/* Oversized Answer Tiles */}
              <div className={`flex-1 min-h-0 grid ${optionsGridClass} gap-3 sm:gap-4 items-stretch`}>
                {currentQuestion.options.map((opt) => {
                  const isSelected = selectedId === opt.id;
                  const showCorrect = roundStatus === 'correct' && opt.isCorrect;
                  const showWrong = roundStatus === 'wrong' && isSelected && !opt.isCorrect;
                  const isWord = opt.displayGlyph.length > 3;

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleOptionClick(opt)}
                      disabled={roundStatus === 'correct'}
                      className={`rounded-2xl border-2 flex flex-col items-center justify-center p-3 transition-transform duration-150 active:scale-[0.97] ${
                        showCorrect
                          ? 'bg-[#ECFDF5] border-[#059669] text-[#065F46]'
                          : showWrong
                          ? 'bg-[#FEF2F2] border-[#DC2626] text-[#991B1B]'
                          : 'bg-[#F8FAFC] border-[#CBD5E1] hover:border-[#0284C7] hover:bg-white text-[#0F172A]'
                      }`}
                    >
                      <span
                        className={`${fontClass} leading-none mb-1.5 ${
                          isWord ? 'text-3xl sm:text-4xl' : 'text-5xl sm:text-6xl'
                        }`}
                        dir={readingDir}
                      >
                        {opt.displayGlyph}
                      </span>
                      {showCorrect && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#059669] mt-1">
                          <CheckCircle2 className="w-4 h-4" />{uiTranslate("screens.letterHuntGame.text008")}</span>
                      )}
                      {showWrong && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#DC2626] mt-1">
                          <XCircle className="w-4 h-4" />
                          {uiLegacy(opt.nameFr)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Fixed-Height Feedback Strip */}
              <div className="shrink-0 min-h-[44px] flex items-center justify-center">
                {roundStatus === 'correct' ? (
                  <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-xs sm:text-sm font-bold">
                    <CheckCircle2 aria-label={uiTranslate("screens.letterHuntGame.text015")} className="w-5 h-5 text-[#059669] shrink-0" />
                    <PedagogicalFeedback kind="success"
                      spokenKey={locale.id === 'fr' && roundIdx + 1 < totalRounds ? 'annual.correct.fr' : undefined}
                      text={`Bravo ! C’est ${currentQuestion.target.nameFr} (${currentQuestion.target.letter}).`} />
                  </div>
                ) : roundStatus === 'wrong' ? (
                  <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs sm:text-sm font-medium">
                    <XCircle className="w-5 h-5 text-[#DC2626] shrink-0" />
                    <PedagogicalFeedback kind="hint" text={currentQuestion.target.tipFr} essential />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      speakFrenchAudio('inst_letter_hunt', { enabled: progress.soundEnabled })
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] hover:text-[#0369A1] transition-colors"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-[#0284C7]" />
                    <span>{uiTranslate("screens.letterHuntGame.text009")}</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {config.supportsChapterFilter && (
        <SlidingPanel
          isOpen={isChapterDrawerOpen}
          onClose={() => setIsChapterDrawerOpen(false)}
          title={uiTranslate("screens.letterHuntGame.text016")}
          subtitle={uiTranslate("screens.letterHuntGame.text017", { p0: availableChapters.length })}
          placement="bottom-md-right"
          widthClass="md:w-[420px]"
        >
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => {
                launchRoundSet('all', true);
                setIsChapterDrawerOpen(false);
              }}
              className={`w-full min-h-[48px] px-4 py-2.5 rounded-xl border-2 text-sm font-bold transition-colors ${
                chapterFilter === 'all'
                  ? 'bg-[#0284C7] text-white border-[#0369A1]'
                  : 'bg-[#F8FAFC] text-[#0F172A] border-[#CBD5E1] hover:bg-[#EEF2F6]'
              }`}
            >{uiTranslate("screens.letterHuntGame.text010", { p0: availableChapters.length })}</button>

            <div dir={readingDir} className="grid grid-cols-4 gap-2">
              {availableChapters.map((ch) => {
                const active = chapterFilter === ch.id;
                const mastered = progress.masteredLetterIds.includes(ch.letterId);
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => {
                      launchRoundSet(ch.id, true);
                      setIsChapterDrawerOpen(false);
                    }}
                    className={`min-h-[60px] rounded-xl border flex flex-col items-center justify-center p-1.5 transition-colors active:scale-[0.97] ${
                      active
                        ? 'bg-[#E0F2FE] border-2 border-[#0284C7] text-[#0369A1]'
                        : mastered
                        ? 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]'
                        : 'bg-[#F8FAFC] text-[#0F172A] border-[#CBD5E1] hover:bg-[#EEF2F6]'
                    }`}
                  >
                    <span className={`${fontClass} text-2xl font-bold leading-none mb-0.5`}>
                      {ch.letter}
                    </span>
                    <span className="text-[10px] font-semibold tabular-nums" dir="ltr">{uiTranslate("screens.letterHuntGame.text011", { p0: ch.id })}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </SlidingPanel>
      )}
    </ActivityStage>
  );
};

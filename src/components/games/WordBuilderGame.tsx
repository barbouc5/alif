import { matchesTileSequence } from '../../curriculum/tileAssembly';
import { useUiLocale } from '../../curriculum/UiLocaleContext';
import { PedagogicalFeedback, useSupervisorSpeech } from '../ui/SupervisorContext';
import { useReportPedagogicalExercise } from '../../curriculum/ActivePedagogyContext';
import { createPedagogicalSessionId } from '../../curriculum/progressionService';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Delete,
  Lightbulb,
  Loader2,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Star,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { ArabicLetter } from '../../data/arabicCurriculum';
import { useProgress } from '../../context/ProgressContext';
import { useCurriculum } from '../../curriculum/CurriculumContext';
import {
  buildCurriculumEnrichmentContext,
  resolveActiveDifficultyById,
  resolveCurriculumStaticWordEntries,
  resolveToolInstanceConfig,
  resolveWordBuilderConfig,
  type ResolvedWordBuilderConfig,
} from '../../curriculum/activityConfig';
import type { CurriculumResourceBundle } from '../../curriculum/curriculumResourceLoader';
import type { ActivityInstanceId } from '../../curriculum/types';
import { AudioManifest, normalizeAudioText } from '../../utils/audioInventory';
import { buildLexicalId } from '../../utils/lexicalCatalog';
import { AudioMode, useAudioConfig } from '../../utils/audioModeConfig';
import {
  AlifWordEntry,
  entryHasAudio,
} from '../../utils/alifWordBank';
import {
  hydrateAllDynamicWords,
  subscribeDynamicCache,
} from '../../utils/dynamicCacheService';
import {
  buildSessionWordDeck,
  fetchNextPedagogicalWord,
  playPedagogicalWord,
  resetLiveServiceCooldown,
} from '../../utils/pedagogicalContentService';
import {
  playSoundEffect,
  stopSpeech,
} from '../../utils/soundEngine';
import { StoryIllustration } from '../StoryIllustration';
import { WordVisual } from '../WordVisual';
import { StandaloneActivityAction, ActivityStage } from '../ui/ActivityStage';
import { SlidingPanel } from '../ui/SlidingPanel';

type GamePhase = 'PLAYING' | 'ROUND_SUMMARY';

interface BuilderWordItem {
  entry: AlifWordEntry;
  letters: string[];
}

interface TileToken {
  uid: string;
  letter: string;
}

interface WordBuilderGameProps {
  activityId?: ActivityInstanceId;
  initialDifficultyId?: string;
  onBack: () => void;
}

function shuffle<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function toBuilderItem(
  entry: AlifWordEntry,
  extractBaseUnits: (word: string) => string[]
): BuilderWordItem {
  return {
    entry,
    letters: extractBaseUnits(entry.arabicWord),
  };
}

function resolveStaticBaseline(
  resources: CurriculumResourceBundle,
  config: ResolvedWordBuilderConfig
): AlifWordEntry[] | undefined {
  return resolveCurriculumStaticWordEntries(resources, config.allowedLexicalIds);
}

function createWordDeck(
  manifest: AudioManifest | null,
  resources: CurriculumResourceBundle,
  mode: AudioMode,
  config: ResolvedWordBuilderConfig,
  extractBaseUnits: (word: string) => string[],
  requireDiacritics: boolean,
  dynamicEntries?: readonly AlifWordEntry[]
): BuilderWordItem[] {
  const entries = buildSessionWordDeck({
    scope: `${config.schoolLevelId}:${config.activityId}`,
    count: config.questionsPerSession,
    manifest,
    mode,
    minLetters: config.minWordLetters,
    maxLetters: config.maxWordLetters,
    staticPoolOverride: resolveStaticBaseline(resources, config),
    allowedLetterIds: config.allowedLetterIds,
    requireDiacritics,
    consumeDynamicCache: config.consumesDynamicCache,
    dynamicEntries,
  });
  return entries.map((entry) => toBuilderItem(entry, extractBaseUnits));
}

function buildBank(
  challenge: BuilderWordItem,
  distractorCount: number,
  allowedLetters: readonly ArabicLetter[]
): TileToken[] {
  const base: TileToken[] = challenge.letters.map((letter, idx) => ({
    uid: `${challenge.entry.id}_req_${idx}_${letter}`,
    letter,
  }));

  if (distractorCount > 0) {
    const extras = shuffle(
      allowedLetters.map((l) => l.letter).filter((ch) => !challenge.letters.includes(ch))
    ).slice(0, distractorCount);
    extras.forEach((letter, idx) => {
      base.push({ uid: `${challenge.entry.id}_dist_${idx}_${letter}`, letter });
    });
  }

  return shuffle(base);
}

export const WordBuilderGame: React.FC<WordBuilderGameProps> = ({
  activityId,
  initialDifficultyId,
  onBack,
}) => {
  const { t: uiTranslate, legacy: uiLegacy, word } = useUiLocale();
  const { speakFrenchAudio } = useSupervisorSpeech();
  const lastModel = useRef<Promise<void> | undefined>(undefined);
  const { progress, recordPedagogicalEvent } = useProgress();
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
  const writingDir = activeLanguage.writingDirection;
  const { extractBaseUnits } = linguisticAdapter;
  const wordContainsTargetUnit = linguisticAdapter.wordContainsTargetUnit;
  const audioConfig = useAudioConfig();

  const instanceResolution = useMemo(
    () =>
      activityId
        ? resolveToolInstanceConfig(activeCurriculum, activityId, {
            resources: activeResources,
            expectedToolId: 'tile-assembly',
            expectedMode: 'default',
          })
        : null,
    [activeCurriculum, activeResources, activityId]
  );

  const isInstanceUnavailable =
    Boolean(activityId) &&
    (!instanceResolution || !instanceResolution.ok || !instanceResolution.config.enabled);

  const config: ResolvedWordBuilderConfig = useMemo(() => {
    if (instanceResolution?.ok) {
      return instanceResolution.config as ResolvedWordBuilderConfig;
    }
    return resolveWordBuilderConfig(activeCurriculum, activeResources);
  }, [instanceResolution, activeCurriculum, activeResources]);

  const [selectedDifficultyId, setSelectedDifficultyId] = useState<string>(() =>
    initialDifficultyId && config.difficulties.some((d) => d.id === initialDifficultyId)
      ? initialDifficultyId
      : config.defaultDifficultyId
  );

  const activeDifficulty = useMemo(
    () =>
      resolveActiveDifficultyById(
        config.difficulties,
        selectedDifficultyId,
        config.defaultDifficultyId
      ).difficulty,
    [config.difficulties, selectedDifficultyId, config.defaultDifficultyId]
  );

  const enrichmentContext = useMemo(
    () =>
      buildCurriculumEnrichmentContext(activeCurriculum, {
        activityId: config.activityId,
        difficultyId: activeDifficulty.id,
        minWordLetters: config.minWordLetters,
        maxWordLetters: config.maxWordLetters,
      }),
    [activeCurriculum, config.activityId, activeDifficulty.id, config.minWordLetters, config.maxWordLetters]
  );
  const requireDiacritics = enrichmentContext.requireDiacritics === true;
  const effectiveAudioMode: AudioMode =
    config.usesDynamicEnrichment || config.consumesDynamicCache
      ? audioConfig.mode
      : 'mp3';

  const cachedDynamicRef = useRef<AlifWordEntry[]>([]);
  const [deck, setDeck] = useState<BuilderWordItem[]>(() =>
    createWordDeck(
      mergedManifest,
      activeResources,
      effectiveAudioMode,
      config,
      extractBaseUnits,
      requireDiacritics
    )
  );
  const [idx, setIdx] = useState(0);
  const [bank, setBank] = useState<TileToken[]>(() =>
    deck[0] ? buildBank(deck[0], activeDifficulty.distractorCount, config.letters) : []
  );
  const [placed, setPlaced] = useState<TileToken[]>([]);
  const [status, setStatus] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [phase, setPhase] = useState<GamePhase>('PLAYING');
  const [earnedStars, setEarnedStars] = useState(0);
  const [solvedCount, setSolvedCount] = useState(0);
  const [isOptionsOpen, setIsOptionsOpen] = useState(false);
  const [isRefreshingWord, setIsRefreshingWord] = useState(false);

  const refreshAbortRef = useRef<AbortController | null>(null);
  const selectionSeqRef = useRef(0);
  const contextEpochRef = useRef(contextEpoch);
  contextEpochRef.current = contextEpoch;
  const prevConfigSignatureRef = useRef<string>(config.configSignature);
  const prevResourcesPackReadyRef = useRef<boolean>(
    Boolean(mergedManifest) && activeResources.hasDeclaredPacks
  );
  const wbRunIdRef = useRef(1);
  const wbHadWrongRef = useRef(false);
  const wbPresentedKeyRef = useRef<string | null>(null);

  // Hydrate strictly complete entries from the shared persistent dynamic cache ONLY in Online mode
  useEffect(() => {
    if (effectiveAudioMode !== 'gemini-live' || !config.consumesDynamicCache) {
      cachedDynamicRef.current = [];
      return;
    }
    let active = true;
    const refreshCacheSnapshot = () => {
      void hydrateAllDynamicWords(mergedManifest)
        .then((items) => {
          if (!active) return;
          cachedDynamicRef.current = items.filter((i) => i.isComplete).map((i) => i.entry);
        })
        .catch(() => {});
    };
    refreshCacheSnapshot();
    const unsub = subscribeDynamicCache(refreshCacheSnapshot);
    return () => {
      active = false;
      unsub();
    };
  }, [effectiveAudioMode, config.consumesDynamicCache, mergedManifest]);

  const currentWord = deck[idx];

  const playWordEntry = useCallback(
    (entry: AlifWordEntry, onEnd?: () => void) => {
      playPedagogicalWord(entry, {
        onEnd,
        enabled: progress.soundEnabled,
        fallbackPool: [...activeResources.completeStaticWords],
      });
    },
    [activeResources.completeStaticWords, progress.soundEnabled]
  );

  const startRound = useCallback(
    (word: BuilderWordItem, distractorCount: number, speak = true) => {
      wbHadWrongRef.current = false;
      setBank(buildBank(word, distractorCount, config.letters));
      setPlaced([]);
      setStatus('idle');
      if (speak) {
        playWordEntry(word.entry);
      }
    },
    [config.letters, playWordEntry]
  );

  const startGame = useCallback(
    (distractorCount = activeDifficulty.distractorCount, speakFirst = true) => {
      selectionSeqRef.current += 1;
      wbRunIdRef.current += 1;
      wbPresentedKeyRef.current = null;
      refreshAbortRef.current?.abort();
      refreshAbortRef.current = null;
      setIsRefreshingWord(false);
      stopSpeech();

      const chosen = createWordDeck(
        mergedManifest,
        activeResources,
        effectiveAudioMode,
        config,
        extractBaseUnits,
        requireDiacritics,
        effectiveAudioMode === 'gemini-live' ? cachedDynamicRef.current : undefined
      );
      setDeck(chosen);
      setIdx(0);
      setEarnedStars(0);
      setSolvedCount(0);
      setPhase('PLAYING');
      if (!isInstanceUnavailable) {
        recordPedagogicalEvent({
          type: 'activity_started',
          activityId: config.activityId,
          toolId: 'tile-assembly',
          mode: 'default',
          difficultyId: activeDifficulty.id,
          measurable: true,
        });
      }
      if (chosen[0]) {
        startRound(chosen[0], distractorCount, speakFirst);
      }
    },
    [
      activeDifficulty.distractorCount,
      activeDifficulty.id,
      activeResources,
      config,
      effectiveAudioMode,
      extractBaseUnits,
      isInstanceUnavailable,
      mergedManifest,
      recordPedagogicalEvent,
      requireDiacritics,
      startRound,
    ]
  );

  useEffect(() => {
    if (deck[0]) {
      setBank(buildBank(deck[0], activeDifficulty.distractorCount, config.letters));
    }
    if (!isInstanceUnavailable) {
      recordPedagogicalEvent({
        type: 'activity_started',
        activityId: config.activityId,
        toolId: 'tile-assembly',
        mode: 'default',
        difficultyId: activeDifficulty.id,
        measurable: true,
      });
    }
    return () => {
      refreshAbortRef.current?.abort();
      stopSpeech();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (isInstanceUnavailable || phase !== 'PLAYING' || !currentWord) return;
    const key = `${wbRunIdRef.current}:${idx}:${currentWord.entry.arabicWord}`;
    if (wbPresentedKeyRef.current === key) return;
    wbPresentedKeyRef.current = key;
    recordPedagogicalEvent({
      type: 'question_presented',
      activityId: config.activityId,
      toolId: 'tile-assembly',
      mode: 'default',
      difficultyId: activeDifficulty.id,
      resourceId: buildLexicalId(normalizeAudioText(currentWord.entry.arabicWord)),
      contentType: 'word',
      measurable: true,
    });
  }, [
    activeDifficulty.id,
    config.activityId,
    currentWord,
    idx,
    isInstanceUnavailable,
    phase,
    recordPedagogicalEvent,
  ]);

  // Once declared curriculum packs & merged audio manifest finish loading,
  // refresh an untouched initial round so newly verified pack words appear immediately.
  useEffect(() => {
    const isNowReady = Boolean(mergedManifest) && activeResources.hasDeclaredPacks;
    if (isNowReady && !prevResourcesPackReadyRef.current) {
      prevResourcesPackReadyRef.current = true;
      if (idx === 0 && placed.length === 0 && solvedCount === 0 && status === 'idle') {
        startGame(activeDifficulty.distractorCount, false);
      }
    } else if (!isNowReady) {
      prevResourcesPackReadyRef.current = false;
    }
  }, [
    activeDifficulty.distractorCount,
    activeResources.hasDeclaredPacks,
    idx,
    mergedManifest,
    placed.length,
    solvedCount,
    startGame,
    status,
  ]);

  // Clean reset whenever active curriculum configuration or requested difficulty changes
  useEffect(() => {
    const targetDiffId =
      initialDifficultyId && config.difficulties.some((d) => d.id === initialDifficultyId)
        ? initialDifficultyId
        : config.defaultDifficultyId;
    if (prevConfigSignatureRef.current === config.configSignature) return;
    prevConfigSignatureRef.current = config.configSignature;
    const defaultDiff = resolveActiveDifficultyById(
      config.difficulties,
      targetDiffId,
      config.defaultDifficultyId
    ).difficulty;
    setSelectedDifficultyId(defaultDiff.id);
    startGame(defaultDiff.distractorCount, false);
  }, [config.configSignature, config.defaultDifficultyId, config.difficulties, initialDifficultyId, startGame]);

  // Clean reversion when user switches back to offline MP3 mode
  useEffect(() => {
    if (audioConfig.mode === 'gemini-live') {
      resetLiveServiceCooldown();
      return;
    }
    selectionSeqRef.current += 1;
    refreshAbortRef.current?.abort();
    refreshAbortRef.current = null;
    setIsRefreshingWord(false);

    if (currentWord && currentWord.entry.source === 'gemini-live') {
      stopSpeech();
      const replacement = createWordDeck(
        mergedManifest,
        activeResources,
        'mp3',
        config,
        extractBaseUnits,
        requireDiacritics
      )[0];
      if (replacement) {
        setDeck((prev) => prev.map((item, i) => (i === idx ? replacement : item)));
        startRound(replacement, activeDifficulty.distractorCount, false);
      }
    }
  }, [
    activeDifficulty.distractorCount,
    activeResources,
    audioConfig.mode,
    config,
    currentWord,
    extractBaseUnits,
    idx,
    mergedManifest,
    requireDiacritics,
    startRound,
  ]);

  /**
   * Refreshes ONLY the current word slot atomically without losing round index, stars, or difficulty mode.
   */
  const handleRefreshCurrentWord = useCallback(async () => {
    if (!currentWord || status === 'correct') return;

    refreshAbortRef.current?.abort();
    const controller = new AbortController();
    refreshAbortRef.current = controller;
    const requestSeq = selectionSeqRef.current + 1;
    selectionSeqRef.current = requestSeq;
    const slotIdxAtRequest = idx;
    const epochAtRequest = contextEpochRef.current;
    setIsRefreshingWord(true);

    try {
      const staticBaseline = resolveStaticBaseline(activeResources, config);
      const randomLetter =
        config.letters[Math.floor(Math.random() * config.letters.length)] || config.letters[0];
      const letterStaticBaseline = staticBaseline?.filter((entry) =>
        wordContainsTargetUnit(entry.arabicWord, randomLetter.letter)
      );

      const { word } = await fetchNextPedagogicalWord({
        scope: `${config.schoolLevelId}:${config.activityId}`,
        letter: randomLetter,
        manifest: mergedManifest,
        currentArabicWord: currentWord.entry.arabicWord,
        purpose: 'builder',
        minBaseLetters: config.minWordLetters,
        maxBaseLetters: config.maxWordLetters,
        staticPoolOverride:
          letterStaticBaseline && letterStaticBaseline.length > 0
            ? letterStaticBaseline
            : staticBaseline,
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

      const nextEntry =
        word &&
        extractBaseUnits(word.arabicWord).length >= config.minWordLetters &&
        extractBaseUnits(word.arabicWord).length <= config.maxWordLetters
          ? word
          : buildSessionWordDeck({
              scope: `${config.schoolLevelId}:${config.activityId}`,
              count: 1,
              manifest: mergedManifest,
              mode: 'mp3',
              minLetters: config.minWordLetters,
              maxLetters: config.maxWordLetters,
              staticPoolOverride: staticBaseline,
              requireDiacritics,
              consumeDynamicCache: false,
            })[0];

      if (
        controller.signal.aborted ||
        selectionSeqRef.current !== requestSeq ||
        contextEpochRef.current !== epochAtRequest
      ) {
        return;
      }

      if (nextEntry) {
        stopSpeech();
        const nextItem = toBuilderItem(nextEntry, extractBaseUnits);
        setDeck((prev) => prev.map((item, i) => (i === slotIdxAtRequest ? nextItem : item)));
        startRound(nextItem, activeDifficulty.distractorCount, true);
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
    activeDifficulty.distractorCount,
    activeResources,
    config,
    currentWord,
    effectiveAudioMode,
    enrichmentContext,
    extractBaseUnits,
    idx,
    mergedManifest,
    requireDiacritics,
    wordContainsTargetUnit,
    startRound,
    status,
  ]);

  const usedUids = useMemo(() => new Set(placed.map((p) => p.uid)), [placed]);

  const verifyAttempt = (nextPlaced: TileToken[], word: BuilderWordItem) => {
    if (nextPlaced.length < word.letters.length) return;
    const isMatch = matchesTileSequence(nextPlaced.map((tile) => tile.letter), word.letters);
    const resourceId = buildLexicalId(normalizeAudioText(word.entry.arabicWord));
    if (isMatch) {
      playSoundEffect('success', progress.soundEnabled);
      lastModel.current = new Promise(resolve => playWordEntry(word.entry, resolve));
      setStatus('correct');
      setEarnedStars((s) => s + config.rewardStars);
      setSolvedCount((c) => c + 1);
      recordPedagogicalEvent({
        type: 'answer_correct',
        activityId: config.activityId,
        toolId: 'tile-assembly',
        mode: 'default',
        difficultyId: activeDifficulty.id,
        resourceId,
        contentType: 'word',
        firstTry: !wbHadWrongRef.current,
        measurable: true,
      });
      recordPedagogicalEvent({
        type: 'exercise_completed',
        activityId: config.activityId,
        toolId: 'tile-assembly',
        mode: 'default',
        difficultyId: activeDifficulty.id,
        resourceId,
        contentType: 'word',
        measurable: true,
        dedupeKey: `${progressSessionId}:wb_ex_${config.activityId}_${wbRunIdRef.current}_${idx}`,
      });
    } else {
      wbHadWrongRef.current = true;
      playSoundEffect('tryAgain', progress.soundEnabled);
      speakFrenchAudio('retry_rtl', { enabled: progress.soundEnabled });
      setStatus('wrong');
      recordPedagogicalEvent({
        type: 'answer_incorrect',
        activityId: config.activityId,
        toolId: 'tile-assembly',
        mode: 'default',
        difficultyId: activeDifficulty.id,
        resourceId,
        contentType: 'word',
        measurable: true,
      });
    }
  };

  const handleSelectTile = (tile: TileToken) => {
    if (!currentWord || status === 'correct' || usedUids.has(tile.uid)) return;
    if (placed.length >= currentWord.letters.length) return;

    playSoundEffect('pop', progress.soundEnabled);
    const nextPlaced = [...placed, tile];
    setPlaced(nextPlaced);
    setStatus('idle');
    verifyAttempt(nextPlaced, currentWord);
  };

  const handleRemoveLast = () => {
    if (placed.length === 0 || status === 'correct') return;
    playSoundEffect('pop', progress.soundEnabled);
    setPlaced((prev) => prev.slice(0, -1));
    setStatus('idle');
  };

  const handleHint = () => {
    if (!currentWord || status === 'correct') return;
    const nextPos = placed.length;
    if (nextPos >= currentWord.letters.length) return;
    const expectedLetter = currentWord.letters[nextPos];
    const matchToken = bank.find((t) => t.letter === expectedLetter && !usedUids.has(t.uid));
    if (matchToken) {
      recordPedagogicalEvent({
        type: 'hint_used',
        activityId: config.activityId,
        toolId: 'tile-assembly',
        mode: 'default',
        difficultyId: activeDifficulty.id,
        resourceId: buildLexicalId(normalizeAudioText(currentWord.entry.arabicWord)),
        contentType: 'word',
        measurable: true,
      });
      handleSelectTile(matchToken);
    }
  };

  const handleNextWord = () => {
    if (idx + 1 >= deck.length) {
      const total = earnedStars + config.completionBonusStars;
      setEarnedStars(total);
      recordPedagogicalEvent({
        type: 'session_completed',
        activityId: config.activityId,
        toolId: 'tile-assembly',
        mode: 'default',
        difficultyId: activeDifficulty.id,
        score: solvedCount,
        total: deck.length,
        measurable: true,
        dedupeKey: `${progressSessionId}:wb_sess_${config.activityId}_${wbRunIdRef.current}`,
      }, config.schoolLevelId, { reward: { stars: total, reason: `Atelier des Mots terminé (${solvedCount}/${deck.length}) !`, countGame: true } });
      playSoundEffect('fanfare', progress.soundEnabled);
      setPhase('ROUND_SUMMARY');
    } else {
      const nextIdx = idx + 1;
      setIdx(nextIdx);
      startRound(deck[nextIdx], activeDifficulty.distractorCount, true);
    }
  };

  const handleModeSelect = (difficultyId: string) => {
    const resolved = resolveActiveDifficultyById(
      config.difficulties,
      difficultyId,
      config.defaultDifficultyId
    ).difficulty;
    setSelectedDifficultyId(resolved.id);
    if (currentWord && phase === 'PLAYING') {
      startRound(currentWord, resolved.distractorCount, false);
    }
    setIsOptionsOpen(false);
  };

  useReportPedagogicalExercise({
    difficultyId: activeDifficulty.id, contentType: 'word',
    resourceId: currentWord && buildLexicalId(normalizeAudioText(currentWord.entry.arabicWord)),
    outcome: status === 'wrong' ? 'incorrect' : status === 'correct' ? 'correct' : undefined,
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
          <p className="text-base sm:text-lg font-bold text-[#0F172A]">{uiTranslate("screens.wordBuilderGame.text001")}</p>
          <p className="text-xs sm:text-sm text-[#64748B] max-w-md">{uiLegacy(errorMessage)}</p>
        </div>
      </ActivityStage>
    );
  }

  const baseSubtitle =
    phase === 'PLAYING'
      ? `Mot ${idx + 1}/${deck.length} · ${activeDifficulty.shortLabel}`
      : 'Série terminée';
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
            +{earnedStars}
          </span>

          <button
            type="button"
            onClick={() => setIsOptionsOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={isOptionsOpen}
            className="min-h-[44px] px-3 rounded-xl bg-[#E0F2FE] border border-[#BAE6FD] hover:bg-[#BAE6FD]/60 text-[#0369A1] text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap active:scale-[0.98]"
          >
            <SlidersHorizontal className="w-4 h-4 shrink-0" />
            <span>{uiTranslate("actions.options")}</span>
          </button>

          <button
            type="button"
            onClick={() => startGame(activeDifficulty.distractorCount)}
            aria-label={uiTranslate("screens.wordBuilderGame.text011")}
            className="min-h-[44px] min-w-[44px] px-2.5 rounded-xl bg-white border border-[#CBD5E1] hover:bg-[#F1F5F9] text-[#0F172A] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap active:scale-[0.98]"
          >
            <RotateCcw className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">{uiTranslate("screens.wordBuilderGame.text002")}</span>
          </button>
        </>
      }
    >
      {phase === 'ROUND_SUMMARY' ? (
        <div className="flex-1 min-h-0 flex items-center justify-center">
          <div className="w-full max-w-xl bg-white border border-[#E2E8F0] rounded-3xl p-5 sm:p-7 text-center space-y-4">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-[#ECFDF5] flex items-center justify-center">
              <StoryIllustration id="book" className="w-12 h-12" />
            </div>
            <div>
              <p className="text-xs font-bold text-[#059669] mb-1">{uiTranslate("screens.wordBuilderGame.text003")}</p>
              <h2 className="text-xl sm:text-2xl font-bold text-[#0F172A]">
                <PedagogicalFeedback kind="success" afterModel={lastModel.current} text="Super constructeur de mots !" />
              </h2>
              <p className="text-sm text-[#475569] mt-1">{uiTranslate("screens.wordBuilderGame.text004", { p0: solvedCount })}</p>
            </div>

            <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-2xl p-3.5 max-w-xs mx-auto">
              <div className="text-xs text-[#92400E]">{uiTranslate("screens.wordBuilderGame.text005")}</div>
              <div className="text-2xl font-bold text-[#D97706] tabular-nums flex items-center justify-center gap-1.5">
                <Star className="w-5 h-5 fill-[#F59E0B] text-[#D97706]" />
                +{earnedStars}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => startGame(activeDifficulty.distractorCount)}
                className="min-h-[48px] inline-flex items-center gap-2 px-5 py-2.5 bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-bold rounded-xl transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" />{uiTranslate("screens.wordBuilderGame.text006")}</button>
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
        currentWord && (
          <div className="flex-1 min-h-0 flex flex-col justify-between bg-white border border-[#E2E8F0] rounded-3xl p-3 sm:p-5 gap-2.5">
            {/* Illustration + Target Word Banner */}
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl px-3.5 py-2.5">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white border border-[#E2E8F0] p-1.5 flex items-center justify-center shrink-0">
                  <WordVisual
                    visual={currentWord.entry.visual}
                    customOutline={currentWord.entry.customOutline}
                    className="w-full h-full"
                  />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] sm:text-xs font-medium text-[#64748B] break-words">
                    {currentWord.entry.translit ||
                      (currentWord.entry.source === 'gemini-live'
                        ? entryHasAudio(currentWord.entry)
                          ? uiTranslate("screens.wordBuilderGame.text012")
                          : uiTranslate("screens.drawAnimalsView.text025")
                        : uiTranslate("screens.alphabetExplorer.text002", { p0: currentWord.letters.length }))}
                  </p>
                  <h2 className="text-xl sm:text-2xl font-bold text-[#0F172A] break-words">
                    {word(currentWord.entry.arabicWord, currentWord.entry.french)}
                  </h2>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleRefreshCurrentWord()}
                  disabled={status === 'correct' || isRefreshingWord}
                  aria-label={uiTranslate("screens.wordBuilderGame.text013")}
                  title={uiTranslate("screens.wordBuilderGame.text014")}
                  className="min-w-[46px] min-h-[48px] px-3 rounded-2xl border border-[#CBD5E1] bg-white hover:bg-[#F0F9FF] hover:border-[#7DD3FC] disabled:opacity-45 text-[#0369A1] inline-flex items-center justify-center transition-colors active:scale-[0.98]"
                >
                  {isRefreshingWord ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <RefreshCw className="w-4 h-4" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => playWordEntry(currentWord.entry)}
                  disabled={!entryHasAudio(currentWord.entry)}
                  title={
                    entryHasAudio(currentWord.entry)
                      ? uiTranslate("screens.drawMissingLetterGame.text017")
                      : uiTranslate("screens.alphabetExplorer.text016")
                  }
                  className="min-h-[48px] inline-flex items-center gap-2 px-4 py-2 bg-[#0284C7] hover:bg-[#0369A1] disabled:bg-[#94A3B8] disabled:cursor-not-allowed text-white text-xs sm:text-sm font-bold rounded-2xl transition-colors whitespace-nowrap shrink-0 active:scale-[0.98]"
                >
                  {entryHasAudio(currentWord.entry) ? (
                    <>
                      <Volume2 className="w-5 h-5" />
                      Écouter
                    </>
                  ) : (
                    <>
                      <VolumeX className="w-5 h-5" />
                      Audio…
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* RTL Assembly Slots */}
            <div className="shrink-0 flex flex-col items-center justify-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  speakFrenchAudio('inst_word_builder', { enabled: progress.soundEnabled })
                }
                className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-medium text-[#64748B] hover:text-[#0369A1] transition-colors"
              >
                <Volume2 className="w-3.5 h-3.5 text-[#0284C7]" />
                <span>
                  {writingDir === 'rtl'
                    ? uiTranslate("screens.wordBuilderGame.text015")
                    : uiTranslate("screens.wordBuilderGame.text016")}
                </span>
              </button>
              <div
                dir={writingDir}
                className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3.5"
              >
                {currentWord.letters.map((_, slotIndex) => {
                  const token = placed[slotIndex];
                  return (
                    <div
                      key={slotIndex}
                      className={`w-16 h-18 sm:w-20 sm:h-22 rounded-2xl border-2 flex items-center justify-center transition-colors ${
                        status === 'correct'
                          ? 'bg-[#ECFDF5] border-[#059669] text-[#065F46]'
                          : status === 'wrong'
                          ? 'bg-[#FEF2F2] border-[#DC2626] text-[#991B1B]'
                          : token
                          ? 'bg-white border-[#0284C7] text-[#0F172A]'
                          : 'bg-[#F8FAFC] border-dashed border-[#CBD5E1] text-[#94A3B8]'
                      }`}
                    >
                      {token ? (
                        <span className={`${fontClass} text-3xl sm:text-4xl leading-none`}>
                          {token.letter}
                        </span>
                      ) : (
                        <span className="text-sm font-bold tabular-nums">{slotIndex + 1}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Letter Tile Bank */}
            <div className="flex flex-[1_0_auto] flex-col items-center justify-center gap-2">
              <p className="text-xs font-medium text-[#475569]">{uiTranslate("screens.wordBuilderGame.text007")}</p>
              <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
                {bank.map((tile) => {
                  const isUsed = usedUids.has(tile.uid);
                  return (
                    <button
                      key={tile.uid}
                      type="button"
                      onClick={() => handleSelectTile(tile)}
                      disabled={isUsed || status === 'correct'}
                      className={`w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border-2 flex items-center justify-center transition-transform duration-150 ${
                        isUsed
                          ? 'bg-[#F1F5F9] border-[#E2E8F0] text-[#CBD5E1] opacity-40 cursor-not-allowed'
                          : 'bg-[#F8FAFC] border-[#CBD5E1] hover:border-[#0284C7] hover:bg-white text-[#0F172A] active:scale-95'
                      }`}
                    >
                      <span className={`${fontClass} text-3xl sm:text-4xl leading-none`}>
                        {tile.letter}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Action & Status Bar */}
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[#E2E8F0]">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleRemoveLast}
                  disabled={placed.length === 0 || status === 'correct'}
                  className="min-h-[46px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EEF2F6] hover:bg-[#E2E8F0] disabled:opacity-40 text-xs sm:text-sm font-bold text-[#0F172A] transition-colors whitespace-nowrap"
                >
                  <Delete className="w-4 h-4" />{uiTranslate("actions.clear")}</button>
                <button
                  type="button"
                  onClick={handleHint}
                  disabled={status === 'correct' || placed.length >= currentWord.letters.length}
                  className="min-h-[46px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFFBEB] hover:bg-[#FEF3C7] disabled:opacity-40 text-xs sm:text-sm font-bold text-[#92400E] border border-[#FDE68A] transition-colors whitespace-nowrap"
                >
                  <Lightbulb className="w-4 h-4 text-[#D97706]" />{uiTranslate("actions.hint")}</button>
              </div>

              {status === 'correct' ? (
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#059669]">
                    <CheckCircle2 className="w-5 h-5 shrink-0" />
                    <span className={`${fontClass} text-xl leading-none`} dir={readingDir}>
                      {currentWord.entry.arabicWord}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={handleNextWord}
                    className="min-h-[46px] px-4 py-2 bg-[#059669] hover:bg-[#047857] text-white text-xs sm:text-sm font-bold rounded-xl transition-colors whitespace-nowrap"
                  >
                    {idx + 1 >= deck.length ? uiTranslate("screens.wordBuilderGame.text017") : uiTranslate("screens.wordBuilderGame.text018")}
                  </button>
                </div>
              ) : status === 'wrong' ? (
                <div className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#DC2626]">
                  <XCircle className="w-5 h-5 shrink-0" />
                  <PedagogicalFeedback kind="instruction" text="Essaie de droite à gauche !" essential />
                </div>
              ) : (
                <span className="text-xs font-medium text-[#64748B]">{uiTranslate("screens.wordBuilderGame.text008", { p0: currentWord.letters.length })}</span>
              )}
            </div>
          </div>
        )
      )}

      <SlidingPanel
        isOpen={isOptionsOpen}
        onClose={() => setIsOptionsOpen(false)}
        title={uiTranslate("screens.wordBuilderGame.text019")}
        subtitle={uiTranslate("screens.wordBuilderGame.text020")}
        placement="bottom-md-right"
        widthClass="md:w-[360px]"
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <p className="text-xs font-bold text-[#64748B] uppercase tracking-wide">{uiTranslate("screens.wordBuilderGame.text009")}</p>
            {config.difficulties.map((diff) => {
              const isSelected = activeDifficulty.id === diff.id;
              const desc =
                diff.distractorCount <= 0
                  ? 'Uniquement les lettres du mot'
                  : diff.distractorCount === 1
                  ? 'Avec 1 lettre piège en plus'
                  : `Avec ${diff.distractorCount} lettres pièges en plus`;
              return (
                <button
                  key={diff.id}
                  type="button"
                  onClick={() => handleModeSelect(diff.id)}
                  className={`w-full min-h-[52px] px-4 py-3 rounded-2xl border-2 text-left transition-colors ${
                    isSelected
                      ? 'bg-[#E0F2FE] border-[#0284C7] text-[#0369A1]'
                      : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#0F172A] hover:bg-[#EEF2F6]'
                  }`}
                >
                  <div className="text-sm font-bold">{uiLegacy(diff.labelFr)}</div>
                  <div className="text-xs opacity-80">{uiLegacy(desc)}</div>
                </button>
              );
            })}
          </div>

          <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-[#475569] leading-relaxed">{uiTranslate("screens.wordBuilderGame.text010")}</div>
        </div>
      </SlidingPanel>
    </ActivityStage>
  );
};

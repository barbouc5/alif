import { useUiLocale } from '../curriculum/UiLocaleContext';
import { useReportPedagogicalExercise } from '../curriculum/ActivePedagogyContext';
import { createPedagogicalSessionId } from '../curriculum/progressionService';
import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Calculator,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Headphones,
  LayoutGrid,
  Shuffle,
  Sparkles,
  Volume2,
} from 'lucide-react';
import {
  ARABIC_NUMBER_BY_VALUE,
  type ArabicNumberItem,
} from '../data/arabicNumbersCurriculum';
import { useProgress } from '../context/ProgressContext';
import { useCurriculum } from '../curriculum/CurriculumContext';
import { resolveWordAudio, type AudioUnavailableReason } from '../utils/resourceResolverService';
import {
  type ResolvedNumbersActivityConfig,
  type ResolvedNumbersDifficulty,
  resolveActiveNumbersDifficulty,
  resolveNumberAudioResource,
  resolveNumbersActivityConfig,
  resolveNumbersInstanceConfig,
} from '../curriculum/numbersConfig';
import type { ActivityInstanceId } from '../curriculum/types';
import {
  type NumberCycleState,
  buildNumberChoices,
  createInitialCycleState,
  drawNextFromCycle,
} from '../utils/numberCycleEngine';
import {
  getLoadedAudioCatalog,
  playCatalogAudio,
  playAudioMediaUrl,
  playSoundEffect,
  stopSpeech,
} from '../utils/soundEngine';
import { ActivityStage } from './ui/ActivityStage';
import { ActivityModeSelector } from './ui/ActivityModeSelector';
import { PedagogicalFeedback } from './ui/SupervisorContext';
import { PedagogicalSubnavContext } from './ui/PedagogicalSubnav';
import { SlidingPanel } from './ui/SlidingPanel';
import { NumberPickerGrid } from './numbers/NumberPickerGrid';
import {
  type CountingThemeDefinition,
  NumberQuantityVisual,
  pickRandomCountingTheme,
} from './numbers/NumberQuantityVisual';

type NumbersActivityMode = 'learn' | 'recognize' | 'listen' | 'count';

interface ChoiceQuestionState {
  target: ArabicNumberItem;
  options: number[];
  wrongGuesses: number[];
  solved: boolean;
  feedbackText: string | null;
  afterModel?: Promise<void>;
  afterVoice?: () => void;
  theme?: CountingThemeDefinition;
  /** Session epoch when this question was created (prevents stale rewards after config switch). */
  epoch: number;
  id: number;
}

const MODE_TABS: Array<{
  id: NumbersActivityMode;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'learn', label: 'Apprendre', shortLabel: 'Apprendre', icon: BookOpen },
  { id: 'recognize', label: 'Reconnaître', shortLabel: 'Reconnaître', icon: Eye },
  { id: 'listen', label: 'Écouter et choisir', shortLabel: 'Écouter', icon: Headphones },
  { id: 'count', label: 'Compter', shortLabel: 'Compter', icon: Calculator },
];

function getChoiceGridClassName(optionCount: number): string {
  if (optionCount <= 3) {
    return 'w-full max-w-lg grid grid-cols-3 gap-2.5 sm:gap-4';
  }
  if (optionCount === 4) {
    return 'w-full max-w-2xl grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-4';
  }
  return 'w-full max-w-2xl grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-4';
}

export interface NumbersViewProps {
  activityId?: ActivityInstanceId;
  initialDifficultyId?: string;
  onBack?: () => void;
}

export const NumbersView: React.FC<NumbersViewProps> = ({
  activityId,
  initialDifficultyId,
  onBack,
}) => {
  const { t: uiTranslate, legacy: uiLegacy } = useUiLocale();
  const { progress, setNumbersLevel, recordPedagogicalEvent } =
    useProgress();
  const [progressSessionId] = useState(createPedagogicalSessionId);
  const { activeCurriculum, activeLanguage, activeResources } = useCurriculum();
  const instanceSubnav = useContext(PedagogicalSubnavContext);
  const fontClass = activeLanguage.typography.fontClass;
  const readingDir = activeLanguage.readingDirection;
  const ttsLocale = activeLanguage.audio.ttsLocale;

  const instanceResolution = useMemo(
    () =>
      activityId
        ? resolveNumbersInstanceConfig(
            activeCurriculum,
            activityId,
            getLoadedAudioCatalog(),
            activeResources
          )
        : null,
    [activeCurriculum, activeResources, activityId]
  );

  const fallbackNumbersConfig = useMemo(
    () =>
      activityId
        ? null
        : resolveNumbersActivityConfig(activeCurriculum, getLoadedAudioCatalog(), activeResources),
    [activeCurriculum, activeResources, activityId]
  );

  const isInstanceUnavailable =
    Boolean(activityId) &&
    (!instanceResolution || !instanceResolution.ok || !instanceResolution.config.enabled);

  const numbersConfig: ResolvedNumbersActivityConfig = useMemo(() => {
    if (instanceResolution?.ok) {
      return instanceResolution.config;
    }
    if (fallbackNumbersConfig) {
      return fallbackNumbersConfig;
    }
    return resolveNumbersActivityConfig(activeCurriculum, getLoadedAudioCatalog(), activeResources);
  }, [instanceResolution, fallbackNumbersConfig, activeCurriculum, activeResources]);

  const isLegacyNumbersInstance = numbersConfig.activityId === 'numbers';

  const [localDifficultyId, setLocalDifficultyId] = useState<string | null>(() => {
    if (
      initialDifficultyId &&
      numbersConfig.difficulties.some((d) => d.id === initialDifficultyId)
    ) {
      return initialDifficultyId;
    }
    return isLegacyNumbersInstance ? null : numbersConfig.defaultDifficultyId;
  });

  const requestedDifficultyId =
    localDifficultyId ??
    (isLegacyNumbersInstance ? progress.numbersLevel : numbersConfig.defaultDifficultyId);

  const difficultyResolution = useMemo(
    () => resolveActiveNumbersDifficulty(numbersConfig, requestedDifficultyId),
    [numbersConfig, requestedDifficultyId]
  );

  const activeDifficulty: ResolvedNumbersDifficulty = difficultyResolution.difficulty;
  const activeDifficultyKey = `${numbersConfig.configSignature}|${activeDifficulty.id}`;
  const levelNumbers = activeDifficulty.numbers;
  const levelValues = activeDifficulty.values;
  const choicesCount = activeDifficulty.choicesCount;
  const rewardStars = activeDifficulty.rewardStars;

  const [mode, setMode] = useState<NumbersActivityMode>('learn');
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [audioStatus, setAudioStatus] = useState<AudioUnavailableReason | 'preparing' | null>(null);

  // Mode 1: Apprendre (always anchored to the active curriculum range)
  const [selectedValue, setSelectedValue] = useState<number>(() => levelNumbers[0].value);

  // Mode 2: Reconnaître
  const [recognizeTarget, setRecognizeTarget] = useState<ArabicNumberItem>(
    () => levelNumbers[0]
  );
  const [recognizeRevealed, setRecognizeRevealed] = useState<boolean>(false);

  // Mode 3: Écouter et choisir
  const [listenQuestion, setListenQuestion] = useState<ChoiceQuestionState | null>(null);

  // Mode 4: Compter
  const [countQuestion, setCountQuestion] = useState<ChoiceQuestionState | null>(null);

  // Independent non-repeating cycles per mode (strictly reset on curriculum or difficulty change)
  const learnRandomCycleRef = useRef<NumberCycleState>(
    createInitialCycleState(levelValues, levelNumbers[0].value)
  );
  const recognizeCycleRef = useRef<NumberCycleState>(createInitialCycleState(levelValues));
  const listenCycleRef = useRef<NumberCycleState>(createInitialCycleState(levelValues));
  const countCycleRef = useRef<NumberCycleState>(createInitialCycleState(levelValues));
  const lastCountThemeRef = useRef<CountingThemeDefinition['id'] | undefined>(undefined);
  const soundEnabledRef = useRef<boolean>(progress.soundEnabled);
  soundEnabledRef.current = progress.soundEnabled;

  // Monotonic epoch & timer registry to cancel late audio/rewards on config or mode switch
  const sessionEpochRef = useRef<number>(1);
  const questionIdRef = useRef(0);
  const audioRequestRef = useRef<AbortController | null>(null);
  const numberPlayback = useRef<Promise<void> | undefined>(undefined);
  const pendingTimersRef = useRef<Set<number>>(new Set());
  const numbersPresentedKeyRef = useRef<string | null>(null);
  const numbersSessionCompletedRef = useRef<Set<string>>(new Set());

  const clearPendingTimers = useCallback(() => {
    if (typeof window === 'undefined') {
      pendingTimersRef.current.clear();
      return;
    }
    for (const timerId of pendingTimersRef.current) {
      window.clearTimeout(timerId);
    }
    pendingTimersRef.current.clear();
  }, []);

  const scheduleTimer = useCallback((fn: () => void, delayMs: number, expectedEpoch: number) => {
    if (typeof window === 'undefined') return;
    const timerId = window.setTimeout(() => {
      pendingTimersRef.current.delete(timerId);
      if (sessionEpochRef.current !== expectedEpoch) return;
      fn();
    }, delayMs);
    pendingTimersRef.current.add(timerId);
  }, []);

  // Keep selected item strictly inside the active curriculum difficulty bounds
  const selectedItem: ArabicNumberItem = useMemo(() => {
    const exact = levelNumbers.find((n) => n.value === selectedValue);
    return exact ?? levelNumbers[0];
  }, [levelNumbers, selectedValue]);

  const effectiveRecognizeTarget: ArabicNumberItem = useMemo(() => {
    const inRange = levelNumbers.find((n) => n.value === recognizeTarget.value);
    return inRange ?? levelNumbers[0];
  }, [levelNumbers, recognizeTarget]);

  const fallbackToWebSpeech = useCallback(
    (item: ArabicNumberItem) => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          const language = ttsLocale.split('-')[0].toLowerCase();
          const voice = window.speechSynthesis.getVoices().find((candidate) =>
            candidate.localService && candidate.lang.toLowerCase().split(/[-_]/)[0] === language
          );
          if (!voice) return false;
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(item.arabicName);
          utter.voice = voice;
          utter.lang = ttsLocale;
          utter.rate = 0.85;
          window.speechSynthesis.speak(utter);
          return true;
        } catch {
          // Ignore speech synthesis failures on restricted WebViews
        }
      }
      return false;
    },
    [ttsLocale]
  );

  const speakNumberItem = useCallback(
    async (item: ArabicNumberItem) => {
      if (!soundEnabledRef.current) return;
      audioRequestRef.current?.abort();
      const request = new AbortController();
      audioRequestRef.current = request;
      stopSpeech();
      setIsSpeaking(true);
      setAudioStatus(null);
      const options = {
        onEnd: () => { if (!request.signal.aborted) setIsSpeaking(false); },
        onError: () => {
          if (request.signal.aborted) return;
          setIsSpeaking(false);
          if (!fallbackToWebSpeech(item)) setAudioStatus('temporary');
        },
      };

      const staticAudio = resolveNumberAudioResource(item.value, getLoadedAudioCatalog());
      if (staticAudio?.path) {
        numberPlayback.current = playCatalogAudio(staticAudio.key, options);
        return;
      }

      let reason: AudioUnavailableReason = 'temporary';
      const resolved = await resolveWordAudio({
        arabicWord: item.arabicName,
        manifest: null,
        signal: request.signal,
        onPending: () => { if (!request.signal.aborted) setAudioStatus('preparing'); },
        onUnavailable: (unavailable) => { reason = unavailable; },
      });
      if (request.signal.aborted) return;
      setAudioStatus(null);
      if (!soundEnabledRef.current) {
        setIsSpeaking(false);
        return;
      }
      if (resolved?.audioUrl) {
        numberPlayback.current = playAudioMediaUrl(resolved.audioUrl, `num:${item.value}`, options);
      } else {
        setIsSpeaking(false);
        if (!fallbackToWebSpeech(item)) setAudioStatus(reason);
      }
    },
    [fallbackToWebSpeech]
  );

  const stopAllAudio = useCallback(() => {
    clearPendingTimers();
    audioRequestRef.current?.abort();
    audioRequestRef.current = null;
    numberPlayback.current = undefined;
    stopSpeech();
    setIsSpeaking(false);
    setAudioStatus(null);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cleanup errors
      }
    }
  }, [clearPendingTimers]);

  const startNextRecognize = useCallback(
    (difficulty: ResolvedNumbersDifficulty, resetCycle = false) => {
      stopAllAudio();
      const baseState = resetCycle
        ? createInitialCycleState(difficulty.values)
        : recognizeCycleRef.current;
      const { value, nextState } = drawNextFromCycle(baseState, difficulty.values);
      recognizeCycleRef.current = nextState;
      const nextItem = ARABIC_NUMBER_BY_VALUE.get(value) || difficulty.numbers[0];
      setRecognizeTarget(nextItem);
      setRecognizeRevealed(false);
    },
    [stopAllAudio]
  );

  const startNextListen = useCallback(
    (difficulty: ResolvedNumbersDifficulty, autoPlay: boolean, resetCycle = false) => {
      stopAllAudio();
      const epoch = sessionEpochRef.current;
      const baseState = resetCycle
        ? createInitialCycleState(difficulty.values)
        : listenCycleRef.current;
      const { value, nextState } = drawNextFromCycle(baseState, difficulty.values);
      listenCycleRef.current = nextState;
      const nextItem = ARABIC_NUMBER_BY_VALUE.get(value) || difficulty.numbers[0];
      const options = buildNumberChoices(
        nextItem.value,
        difficulty.values,
        difficulty.choicesCount
      );
      setListenQuestion({
        target: nextItem,
        options,
        wrongGuesses: [],
        solved: false,
        feedbackText: null,
        epoch,
        id: ++questionIdRef.current,
      });
      if (autoPlay) {
        scheduleTimer(() => {
          speakNumberItem(nextItem);
        }, 120, epoch);
      }
    },
    [scheduleTimer, speakNumberItem, stopAllAudio]
  );

  const startNextCount = useCallback(
    (difficulty: ResolvedNumbersDifficulty, resetCycle = false) => {
      stopAllAudio();
      const epoch = sessionEpochRef.current;
      const baseState = resetCycle
        ? createInitialCycleState(difficulty.values)
        : countCycleRef.current;
      const { value, nextState } = drawNextFromCycle(baseState, difficulty.values);
      countCycleRef.current = nextState;
      const nextItem = ARABIC_NUMBER_BY_VALUE.get(value) || difficulty.numbers[0];
      const options = buildNumberChoices(
        nextItem.value,
        difficulty.values,
        difficulty.choicesCount
      );
      const theme = pickRandomCountingTheme(lastCountThemeRef.current);
      lastCountThemeRef.current = theme.id;
      setCountQuestion({
        target: nextItem,
        options,
        wrongGuesses: [],
        solved: false,
        feedbackText: null,
        theme,
        epoch,
        id: ++questionIdRef.current,
      });
    },
    [stopAllAudio]
  );

  const prevActivityScopeRef = useRef<string>(
    `${numbersConfig.schoolLevelId}|${numbersConfig.activityId}`
  );
  const prevInitialDifficultyRef = useRef<string | undefined>(initialDifficultyId);

  // Sync local difficulty override & mode if the target instance or explicit difficultyId changes in place
  useEffect(() => {
    const scope = `${numbersConfig.schoolLevelId}|${numbersConfig.activityId}`;
    const scopeChanged = prevActivityScopeRef.current !== scope;
    const initDiffChanged = prevInitialDifficultyRef.current !== initialDifficultyId;

    if (scopeChanged || initDiffChanged) {
      prevActivityScopeRef.current = scope;
      prevInitialDifficultyRef.current = initialDifficultyId;

      if (scopeChanged) {
        setMode('learn');
      }

      if (
        initialDifficultyId &&
        numbersConfig.difficulties.some((d) => d.id === initialDifficultyId)
      ) {
        setLocalDifficultyId(initialDifficultyId);
      } else {
        setLocalDifficultyId(isLegacyNumbersInstance ? null : numbersConfig.defaultDifficultyId);
      }
    }
  }, [
    numbersConfig.schoolLevelId,
    numbersConfig.activityId,
    numbersConfig.defaultDifficultyId,
    numbersConfig.difficulties,
    initialDifficultyId,
    isLegacyNumbersInstance,
  ]);

  // Reset cycles, pending timers, and active questions whenever the active curriculum, instance, or difficulty changes
  useEffect(() => {
    sessionEpochRef.current += 1;
    stopAllAudio();
    setIsPickerOpen(false);
    setRecognizeRevealed(false);

    if (isInstanceUnavailable) {
      return;
    }

    const nextSelected = activeDifficulty.values.includes(selectedValue)
      ? selectedValue
      : activeDifficulty.numbers[0].value;
    setSelectedValue(nextSelected);

    learnRandomCycleRef.current = createInitialCycleState(activeDifficulty.values, nextSelected);
    recognizeCycleRef.current = createInitialCycleState(activeDifficulty.values);
    listenCycleRef.current = createInitialCycleState(activeDifficulty.values);
    countCycleRef.current = createInitialCycleState(activeDifficulty.values);

    numbersPresentedKeyRef.current = null;
    recordPedagogicalEvent({
      type: 'activity_started',
      activityId: numbersConfig.activityId,
      toolId: 'number-explorer',
      mode: 'default',
      difficultyId: activeDifficulty.id,
      measurable: true,
    });

    startNextRecognize(activeDifficulty, true);
    startNextListen(activeDifficulty, mode === 'listen', true);
    startNextCount(activeDifficulty, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDifficultyKey, isInstanceUnavailable]);

  // Emit question_presented once per presented listen/count question
  useEffect(() => {
    if (isInstanceUnavailable) return;
    const activeQ =
      mode === 'listen' ? listenQuestion : mode === 'count' ? countQuestion : null;
    if (!activeQ) return;
    const key = `${mode}:${activeQ.id}`;
    if (numbersPresentedKeyRef.current === key) return;
    numbersPresentedKeyRef.current = key;
    recordPedagogicalEvent({
      type: 'question_presented',
      activityId: numbersConfig.activityId,
      toolId: 'number-explorer',
      mode: 'default',
      difficultyId: activeDifficulty.id,
      resourceId: `num:${activeQ.target.value}`,
      contentType: 'number',
      measurable: true,
    });
  }, [
    activeDifficulty.id,
    countQuestion,
    isInstanceUnavailable,
    listenQuestion,
    mode,
    numbersConfig.activityId,
    recordPedagogicalEvent,
  ]);

  // Stop speech and pending timers cleanly on unmount
  useEffect(() => {
    return () => {
      sessionEpochRef.current += 1;
      stopAllAudio();
    };
  }, [stopAllAudio]);

  const handleSelectDifficulty = (nextDifficultyId: string) => {
    if (nextDifficultyId === activeDifficulty.id) return;
    if (!numbersConfig.difficulties.some((d) => d.id === nextDifficultyId)) return;
    sessionEpochRef.current += 1;
    stopAllAudio();
    setIsPickerOpen(false);
    if (isLegacyNumbersInstance) {
      setLocalDifficultyId(null);
      setNumbersLevel(nextDifficultyId);
    } else {
      setLocalDifficultyId(nextDifficultyId);
    }
  };

  const handleSelectMode = (nextMode: NumbersActivityMode) => {
    if (nextMode === mode) return;
    stopAllAudio();
    setIsPickerOpen(false);
    setMode(nextMode);

    if (nextMode === 'recognize') {
      startNextRecognize(activeDifficulty, false);
    } else if (nextMode === 'listen') {
      startNextListen(activeDifficulty, true, false);
    } else if (nextMode === 'count') {
      startNextCount(activeDifficulty, false);
    }
  };

  // --- Mode 1: Apprendre handlers ---
  const handleSelectNumber = (item: ArabicNumberItem, closeDrawer = false) => {
    stopAllAudio();
    setSelectedValue(item.value);
    learnRandomCycleRef.current = {
      ...learnRandomCycleRef.current,
      lastValue: item.value,
    };
    if (closeDrawer) {
      setIsPickerOpen(false);
    }
    speakNumberItem(item);
  };

  const handleStepLearn = (delta: number) => {
    const idx = levelNumbers.findIndex((n) => n.value === selectedItem.value);
    const safeIdx = idx >= 0 ? idx : 0;
    const nextIdx = (safeIdx + delta + levelNumbers.length) % levelNumbers.length;
    handleSelectNumber(levelNumbers[nextIdx]);
  };

  const handleRandomLearn = () => {
    const { value, nextState } = drawNextFromCycle(learnRandomCycleRef.current, levelValues);
    learnRandomCycleRef.current = nextState;
    const item = ARABIC_NUMBER_BY_VALUE.get(value) || levelNumbers[0];
    handleSelectNumber(item);
  };

  // --- Mode 2: Reconnaître handlers ---
  const handleVerifyRecognize = () => {
    if (!recognizeRevealed) {
      setRecognizeRevealed(true);
    }
    speakNumberItem(effectiveRecognizeTarget);
  };

  // Let an already started question finish. A new question, replay or exit
  // invalidates the automatic replay, even if it uses the same number.
  const numberSuccess = (question: ChoiceQuestionState) => {
    clearPendingTimers();
    const request = audioRequestRef.current;
    return {
      afterModel: numberPlayback.current,
      afterVoice: () => {
        if (question.epoch === sessionEpochRef.current && audioRequestRef.current === request && !document.hidden) {
          void speakNumberItem(question.target);
        }
      },
    };
  };

  // --- Mode 3: Écouter et choisir handlers ---
  const handleChooseListenOption = (chosenValue: number) => {
    if (
      !listenQuestion ||
      listenQuestion.solved ||
      listenQuestion.epoch !== sessionEpochRef.current
    ) {
      return;
    }

    if (chosenValue === listenQuestion.target.value) {
      const epoch = sessionEpochRef.current;
      const resourceId = `num:${listenQuestion.target.value}`;
      const firstTry = listenQuestion.wrongGuesses.length === 0;
      playSoundEffect('success', progress.soundEnabled);
      recordPedagogicalEvent({
        type: 'answer_correct',
        activityId: numbersConfig.activityId,
        toolId: 'number-explorer',
        mode: 'default',
        difficultyId: activeDifficulty.id,
        resourceId,
        contentType: 'number',
        dedupeKey: `${progressSessionId}:listen-answer:${listenQuestion.id}`,
        firstTry,
        measurable: true,
      });
      recordPedagogicalEvent({
        type: 'exercise_completed',
        activityId: numbersConfig.activityId,
        toolId: 'number-explorer',
        mode: 'default',
        difficultyId: activeDifficulty.id,
        resourceId,
        contentType: 'number',
        measurable: true,
        dedupeKey: `${progressSessionId}:listen-exercise:${listenQuestion.id}`,
      }, numbersConfig.schoolLevelId, {
        reward: { stars: rewardStars, reason: `Bravo ! ${listenQuestion.target.display} se dit « ${listenQuestion.target.arabicName} » !`, countGame: true },
      });
      const sessKey = `${numbersConfig.activityId}|${activeDifficulty.id}|${epoch}`;
      if (!numbersSessionCompletedRef.current.has(sessKey)) {
        numbersSessionCompletedRef.current.add(sessKey);
        recordPedagogicalEvent({
          type: 'session_completed',
          activityId: numbersConfig.activityId,
          toolId: 'number-explorer',
          mode: 'default',
          difficultyId: activeDifficulty.id,
          measurable: true,
          dedupeKey: `${progressSessionId}:num_sess_${numbersConfig.activityId}_${activeDifficulty.id}_${epoch}`,
        });
      }
      const sequence = numberSuccess(listenQuestion);
      setListenQuestion((prev) =>
        prev && prev.epoch === epoch
          ? {
              ...prev,
              ...sequence,
              solved: true,
              feedbackText: 'Bravo ! Tu as trouvé le bon nombre !',
            }
          : prev
      );
    } else {
      playSoundEffect('tryAgain', progress.soundEnabled);
      if (!listenQuestion.wrongGuesses.includes(chosenValue)) {
        recordPedagogicalEvent({
          type: 'answer_incorrect',
          activityId: numbersConfig.activityId,
          toolId: 'number-explorer',
          mode: 'default',
          difficultyId: activeDifficulty.id,
          resourceId: `num:${listenQuestion.target.value}`,
          contentType: 'number',
          measurable: true,
        });
      }
      setListenQuestion((prev) =>
        prev
          ? {
              ...prev,
              wrongGuesses: prev.wrongGuesses.includes(chosenValue)
                ? prev.wrongGuesses
                : [...prev.wrongGuesses, chosenValue],
              feedbackText: 'Presque ! Écoute bien et réessaie.',
            }
          : prev
      );
    }
  };

  // --- Mode 4: Compter handlers ---
  const handleChooseCountOption = (chosenValue: number) => {
    if (
      !countQuestion ||
      countQuestion.solved ||
      countQuestion.epoch !== sessionEpochRef.current
    ) {
      return;
    }

    if (chosenValue === countQuestion.target.value) {
      const epoch = sessionEpochRef.current;
      const resourceId = `num:${countQuestion.target.value}`;
      const firstTry = countQuestion.wrongGuesses.length === 0;
      playSoundEffect('success', progress.soundEnabled);
      recordPedagogicalEvent({
        type: 'answer_correct',
        activityId: numbersConfig.activityId,
        toolId: 'number-explorer',
        mode: 'default',
        difficultyId: activeDifficulty.id,
        resourceId,
        contentType: 'number',
        dedupeKey: `${progressSessionId}:count-answer:${countQuestion.id}`,
        firstTry,
        measurable: true,
      });
      recordPedagogicalEvent({
        type: 'exercise_completed',
        activityId: numbersConfig.activityId,
        toolId: 'number-explorer',
        mode: 'default',
        difficultyId: activeDifficulty.id,
        resourceId,
        contentType: 'number',
        measurable: true,
        dedupeKey: `${progressSessionId}:count-exercise:${countQuestion.id}`,
      }, numbersConfig.schoolLevelId, {
        reward: { stars: rewardStars, reason: `Bravo ! Il y en a ${countQuestion.target.display} !`, countGame: true },
      });
      const sessKey = `${numbersConfig.activityId}|${activeDifficulty.id}|${epoch}`;
      if (!numbersSessionCompletedRef.current.has(sessKey)) {
        numbersSessionCompletedRef.current.add(sessKey);
        recordPedagogicalEvent({
          type: 'session_completed',
          activityId: numbersConfig.activityId,
          toolId: 'number-explorer',
          mode: 'default',
          difficultyId: activeDifficulty.id,
          measurable: true,
          dedupeKey: `${progressSessionId}:num_sess_${numbersConfig.activityId}_${activeDifficulty.id}_${epoch}`,
        });
      }
      const sequence = numberSuccess(countQuestion);
      setCountQuestion((prev) =>
        prev && prev.epoch === epoch
          ? {
              ...prev,
              ...sequence,
              solved: true,
              feedbackText: 'Super comptage ! Bravo !',
            }
          : prev
      );
    } else {
      playSoundEffect('tryAgain', progress.soundEnabled);
      if (!countQuestion.wrongGuesses.includes(chosenValue)) {
        recordPedagogicalEvent({
          type: 'answer_incorrect',
          activityId: numbersConfig.activityId,
          toolId: 'number-explorer',
          mode: 'default',
          difficultyId: activeDifficulty.id,
          resourceId: `num:${countQuestion.target.value}`,
          contentType: 'number',
          measurable: true,
        });
      }
      setCountQuestion((prev) =>
        prev
          ? {
              ...prev,
              wrongGuesses: prev.wrongGuesses.includes(chosenValue)
                ? prev.wrongGuesses
                : [...prev.wrongGuesses, chosenValue],
              feedbackText: 'Essaie encore ! Compte bien un par un.',
            }
          : prev
      );
    }
  };

  const evaluatedQuestion = mode === 'listen' ? listenQuestion : mode === 'count' ? countQuestion : null;
  useReportPedagogicalExercise({
    difficultyId: activeDifficulty.id, interaction: mode, contentType: 'number',
    resourceId: 'num:' + (mode === 'listen' ? listenQuestion?.target.value ?? selectedItem.value
      : mode === 'count' ? countQuestion?.target.value ?? selectedItem.value
      : mode === 'recognize' ? effectiveRecognizeTarget.value : selectedItem.value),
    outcome: evaluatedQuestion?.solved ? 'correct' : evaluatedQuestion?.wrongGuesses.length ? 'incorrect' : undefined,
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
          <p className="text-base sm:text-lg font-bold text-[#0F172A]">{uiTranslate("screens.numbersView.text001")}</p>
          <p className="text-xs sm:text-sm text-[#64748B] max-w-md">{uiLegacy(errorMessage)}</p>
        </div>
      </ActivityStage>
    );
  }

  const difficultySubtitle =
    activeDifficulty.titleFr === activeDifficulty.rangeLabelFr
      ? activeDifficulty.titleFr
      : `${activeDifficulty.titleFr} · ${activeDifficulty.rangeLabelFr}`;
  const stageSubtitle = numbersConfig.descriptionFr
    ? `${numbersConfig.descriptionFr} · ${difficultySubtitle}`
    : difficultySubtitle;

  const listenGridClass = getChoiceGridClassName(listenQuestion?.options.length ?? choicesCount);
  const countGridClass = getChoiceGridClassName(countQuestion?.options.length ?? choicesCount);
  const showDifficultySelector = !instanceSubnav || numbersConfig.difficulties.length > 1;

  return (
    <ActivityStage
      title={uiLegacy(numbersConfig.title)}
      subtitle={stageSubtitle}
      onBack={onBack}
      actions={(showDifficultySelector || mode === 'learn') && (
        <>
          {showDifficultySelector && (
            <div
              role="radiogroup"
              aria-label={uiTranslate("screens.numbersView.text011")}
              className="inline-flex items-center p-1 rounded-xl bg-[#EEF2F6] border border-[#CBD5E1] shrink-0"
            >
              {numbersConfig.difficulties.map((diff) => {
                const isActive = diff.id === activeDifficulty.id;
                return (
                  <button
                    key={diff.id}
                    type="button"
                    role="radio"
                    aria-checked={isActive}
                    onClick={() => handleSelectDifficulty(diff.id)}
                    className={`min-h-[36px] px-2.5 sm:px-3 rounded-lg text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-[#0284C7] text-white shadow-xs'
                        : 'text-[#334155] hover:text-[#0F172A]'
                    }`}
                  >
                    <span dir="ltr" className="tabular-nums [unicode-bidi:isolate]">
                      {uiLegacy(diff.rangeLabelFr)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {mode === 'learn' && (
            <button
              type="button"
              onClick={() => setIsPickerOpen(true)}
              aria-label={uiTranslate("screens.numbersView.text012", { p0: selectedItem.display })}
              aria-haspopup="dialog"
              aria-expanded={isPickerOpen}
              className="min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#0F172A] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <LayoutGrid className="w-4 h-4 text-[#0284C7] shrink-0" />
              <span className="hidden sm:inline">{uiTranslate("screens.numbersView.text002")}</span>
              <span
                dir="ltr"
                className="font-extrabold text-[#B45309] tabular-nums [unicode-bidi:isolate]"
              >
                {selectedItem.display}
              </span>
            </button>
          )}
        </>
      )}
    >
      {/* Main Activity Container */}
      <div className="flex-1 min-h-0 bg-white border border-[#E2E8F0] rounded-2xl sm:rounded-3xl p-3 sm:p-5 flex flex-col gap-3 overflow-hidden">
        <div className="flex shrink-0 items-center gap-2">
          <ActivityModeSelector modes={MODE_TABS} activeId={mode} onSelect={handleSelectMode} />
          {audioStatus && (
            <p role="status" className="min-w-0 text-xs font-medium text-slate-600">
              {audioStatus === 'preparing' ? uiTranslate("screens.numbersView.text013") :
                audioStatus === 'quota' ? uiTranslate("screens.numbersView.text014") :
                audioStatus === 'offline' ? uiTranslate("screens.numbersView.text015") :
                audioStatus === 'missing' ? uiTranslate("screens.numbersView.text016") :
                uiTranslate("screens.numbersView.text017")}
            </p>
          )}
        </div>

        {/* Scrollable Stage Body */}
        <div className="flex-1 min-h-0 overflow-y-auto flex flex-col justify-between gap-3">
          {/* ===================== MODE 1: APPRENDRE ===================== */}
          {mode === 'learn' && (
            <>
              <div className="flex flex-[1_0_auto] flex-col items-center justify-center gap-3 sm:gap-4 py-1">
                {/* Big Center Western Number + Vocalized Arabic Name */}
                <button
                  type="button"
                  onClick={() => speakNumberItem(selectedItem)}
                  aria-label={uiTranslate("screens.numbersView.text018", { p0: selectedItem.display })}
                  className="w-full max-w-md rounded-3xl bg-[#F0F9FF] border-2 border-[#BAE6FD] hover:border-[#0284C7] px-5 py-4 sm:py-5 flex flex-col items-center justify-center gap-1.5 transition-colors active:scale-[0.98]"
                >
                  <span
                    dir="ltr"
                    className="text-6xl sm:text-7xl lg:text-8xl font-extrabold text-[#0F172A] leading-none tabular-nums [unicode-bidi:isolate]"
                  >
                    {selectedItem.display}
                  </span>
                  <span
                    dir={readingDir}
                    className={`${fontClass} text-3xl sm:text-4xl font-bold text-[#0369A1] leading-snug`}
                  >
                    {selectedItem.arabicName}
                  </span>
                  <span className="mt-1 inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#0284C7] text-white text-xs sm:text-sm font-bold shadow-xs">
                    <Volume2 className={`w-4 h-4 shrink-0 ${isSpeaking ? 'animate-pulse' : ''}`} />
                    <span>{uiTranslate("actions.listen")}</span>
                  </span>
                </button>

                {/* Exact Quantity Visual */}
                <div className="w-full max-w-2xl flex items-center justify-center">
                  <NumberQuantityVisual
                    quantity={selectedItem.quantity}
                    theme="apple"
                    showCountHints
                  />
                </div>
              </div>

              <div className="shrink-0 grid grid-cols-3 gap-1.5 sm:gap-2 pt-2.5 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => handleStepLearn(-1)}
                  className="min-h-[48px] px-1 sm:px-3 rounded-xl bg-[#F8FAFC] hover:bg-[#EEF2F6] border border-[#CBD5E1] text-[#0F172A] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1 transition-colors active:scale-[0.98]"
                >
                  <ChevronLeft className="w-4 h-4 shrink-0" />
                  <span>{uiTranslate("actions.previous")}</span>
                </button>

                <button
                  type="button"
                  onClick={handleRandomLearn}
                  className="min-h-[48px] px-1 sm:px-3 rounded-xl bg-[#FFFBEB] hover:bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1 transition-colors active:scale-[0.98]"
                >
                  <Shuffle className="w-4 h-4 text-[#D97706] shrink-0" />
                  <span>{uiTranslate("screens.numbersView.text003")}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleStepLearn(1)}
                  className="min-h-[48px] px-1 sm:px-3 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1 transition-colors active:scale-[0.98]"
                >
                  <span>{uiTranslate("actions.next")}</span>
                  <ChevronRight className="w-4 h-4 shrink-0" />
                </button>
              </div>
            </>
          )}

          {/* ===================== MODE 2: RECONNAÎTRE ===================== */}
          {mode === 'recognize' && (
            <>
              <div className="flex flex-[1_0_auto] flex-col items-center justify-center gap-3 py-2 text-center sm:gap-4">
                <p className="text-sm sm:text-base font-bold text-[#475569]">{uiTranslate("screens.numbersView.text004")}</p>

                <div className="w-full max-w-sm rounded-3xl bg-[#F8FAFC] border-2 border-[#CBD5E1] px-6 py-6 sm:py-8 flex flex-col items-center justify-center gap-2">
                  <span
                    dir="ltr"
                    className="text-7xl sm:text-8xl font-extrabold text-[#0F172A] leading-none tabular-nums [unicode-bidi:isolate]"
                  >
                    {effectiveRecognizeTarget.display}
                  </span>

                  {recognizeRevealed && (
                    <div className="mt-2 flex flex-col items-center gap-2">
                      <span
                        dir={readingDir}
                        className={`${fontClass} text-3xl sm:text-4xl font-bold text-[#0369A1]`}
                      >
                        {effectiveRecognizeTarget.arabicName}
                      </span>
                      <button
                        type="button"
                        onClick={() => speakNumberItem(effectiveRecognizeTarget)}
                        className="min-h-[44px] px-4 rounded-xl bg-[#E0F2FE] hover:bg-[#BAE6FD] text-[#0369A1] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Volume2 className="w-4 h-4 shrink-0" />
                        <span>{uiTranslate("actions.listenAgain")}</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Revealed ONLY after pressing Vérifier */}
                {recognizeRevealed && (
                  <div className="w-full max-w-2xl flex items-center justify-center">
                    <NumberQuantityVisual
                      quantity={effectiveRecognizeTarget.quantity}
                      theme="star"
                      compact
                      showCountHints
                    />
                  </div>
                )}
              </div>

              <div className="shrink-0 grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2.5 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={handleVerifyRecognize}
                  className="min-h-[52px] px-4 rounded-2xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm sm:text-base font-bold inline-flex items-center justify-center gap-2 transition-colors active:scale-[0.98]"
                >
                  {recognizeRevealed ? (
                    <>
                      <Volume2 className="w-5 h-5 shrink-0" />
                      <span>{uiTranslate("screens.numbersView.text005")}</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-5 h-5 shrink-0" />
                      <span>{uiTranslate("screens.numbersView.text006")}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => startNextRecognize(activeDifficulty, false)}
                  className="min-h-[52px] px-4 rounded-2xl bg-[#EEF2F6] hover:bg-[#E2E8F0] text-[#0F172A] text-sm sm:text-base font-bold inline-flex items-center justify-center gap-2 transition-colors active:scale-[0.98]"
                >
                  <span>{uiTranslate("actions.next")}</span>
                  <ChevronRight className="w-5 h-5 shrink-0" />
                </button>
              </div>
            </>
          )}

          {/* ===================== MODE 3: ÉCOUTER ET CHOISIR ===================== */}
          {mode === 'listen' && listenQuestion && (
            <>
              <div className="flex flex-[1_0_auto] flex-col items-center justify-center gap-3 py-2 text-center sm:gap-4">
                <div className="flex flex-col items-center gap-2.5">
                  <p className="text-sm sm:text-base font-bold text-[#334155]">{uiTranslate("screens.numbersView.text007")}</p>
                  <button
                    type="button"
                    onClick={() => speakNumberItem(listenQuestion.target)}
                    className="min-h-[56px] px-6 py-3 rounded-2xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm sm:text-base font-bold inline-flex items-center justify-center gap-2.5 shadow-sm transition-transform active:scale-[0.97]"
                  >
                    <Volume2 className={`w-5 h-5 shrink-0 ${isSpeaking ? 'animate-pulse' : ''}`} />
                    <span>{uiTranslate("screens.numbersView.text008")}</span>
                  </button>
                </div>

                {/* Large Touch-Friendly Options (configured via curriculum choicesCount) */}
                <div className={listenGridClass} dir="ltr">
                  {listenQuestion.options.map((optVal) => {
                    const isCorrect = optVal === listenQuestion.target.value;
                    const isWrong = listenQuestion.wrongGuesses.includes(optVal);
                    const isValidatedCorrect = listenQuestion.solved && isCorrect;

                    return (
                      <button
                        key={optVal}
                        type="button"
                        onClick={() => handleChooseListenOption(optVal)}
                        disabled={listenQuestion.solved || isWrong}
                        className={`min-h-[84px] sm:min-h-[100px] rounded-2xl border-2 flex flex-col items-center justify-center transition-all active:scale-[0.96] ${
                          isValidatedCorrect
                            ? 'bg-[#ECFDF5] border-[#10B981] text-[#065F46] scale-[1.03] shadow-sm'
                            : isWrong
                            ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B] opacity-55 cursor-not-allowed'
                            : 'bg-[#F8FAFC] border-[#CBD5E1] hover:border-[#0284C7] hover:bg-[#F0F9FF] text-[#0F172A]'
                        }`}
                      >
                        <span
                          dir="ltr"
                          className="text-4xl sm:text-5xl font-extrabold leading-none tabular-nums [unicode-bidi:isolate]"
                        >
                          {optVal}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Feedback + Post-Success Arabic Name & Quantity */}
                {listenQuestion.feedbackText && (
                  <div
                    role="status"
                    aria-live="polite"
                    className={`w-full max-w-xl rounded-2xl border px-4 py-3 flex flex-col items-center gap-2 ${
                      listenQuestion.solved
                        ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                        : 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                    }`}
                  >
                    <div className="inline-flex items-center gap-2 text-sm font-bold">
                      {listenQuestion.solved ? (
                        <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0" />
                      ) : (
                        <Sparkles className="w-4 h-4 text-[#D97706] shrink-0" />
                      )}
                      <PedagogicalFeedback kind={listenQuestion.solved ? 'success' : 'failure'}
                        afterModel={listenQuestion.afterModel} afterVoice={listenQuestion.afterVoice}
                        messageKey={listenQuestion.solved ? 'feedback.numberListenCorrect' : 'feedback.numberListenWrong'}
                        audio={!listenQuestion.solved ? 'retry_2' : undefined}
                        eventKey={`${listenQuestion.id}:${listenQuestion.wrongGuesses.length}`} text={listenQuestion.feedbackText} />
                    </div>

                    {listenQuestion.solved && (
                      <>
                        <span
                          dir={readingDir}
                          className={`${fontClass} text-2xl sm:text-3xl font-bold text-[#0F172A]`}
                        >
                          {listenQuestion.target.arabicName}
                        </span>
                        <NumberQuantityVisual
                          quantity={listenQuestion.target.quantity}
                          theme="apple"
                          compact
                          showCountHints
                        />
                      </>
                    )}
                  </div>
                )}
              </div>

              <div className="shrink-0 flex justify-end pt-2.5 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => startNextListen(activeDifficulty, true, false)}
                  className="w-full sm:w-auto min-h-[50px] px-6 rounded-2xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm sm:text-base font-bold inline-flex items-center justify-center gap-2 transition-colors active:scale-[0.98]"
                >
                  <span>{uiTranslate("screens.numbersView.text009")}</span>
                  <ChevronRight className="w-5 h-5 shrink-0" />
                </button>
              </div>
            </>
          )}

          {/* ===================== MODE 4: COMPTER ===================== */}
          {mode === 'count' && countQuestion && (
            <>
              <div className="flex flex-[1_0_auto] flex-col items-center justify-center gap-3 py-1 text-center sm:gap-4">
                <p className="text-sm sm:text-base font-bold text-[#334155]">
                  {countQuestion.target.quantity === 0
                    ? countQuestion.theme?.zeroQuestionFr || uiTranslate("screens.numbersView.text019")
                    : countQuestion.theme?.questionFr || uiTranslate("screens.numbersView.text020")}
                </p>

                {/* Exact Unambiguous Quantity Illustration (no spoilers before solving) */}
                <div className="w-full max-w-2xl flex items-center justify-center">
                  <NumberQuantityVisual
                    quantity={countQuestion.target.quantity}
                    theme={countQuestion.theme?.id || 'chick'}
                    showCountHints={countQuestion.solved}
                  />
                </div>

                {/* Large Touch-Friendly Options (configured via curriculum choicesCount) */}
                <div className={countGridClass} dir="ltr">
                  {countQuestion.options.map((optVal) => {
                    const isCorrect = optVal === countQuestion.target.value;
                    const isWrong = countQuestion.wrongGuesses.includes(optVal);
                    const isValidatedCorrect = countQuestion.solved && isCorrect;

                    return (
                      <button
                        key={optVal}
                        type="button"
                        onClick={() => handleChooseCountOption(optVal)}
                        disabled={countQuestion.solved || isWrong}
                        className={`min-h-[80px] sm:min-h-[94px] rounded-2xl border-2 flex flex-col items-center justify-center transition-all active:scale-[0.96] ${
                          isValidatedCorrect
                            ? 'bg-[#ECFDF5] border-[#10B981] text-[#065F46] scale-[1.03] shadow-sm'
                            : isWrong
                            ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B] opacity-55 cursor-not-allowed'
                            : 'bg-[#F8FAFC] border-[#CBD5E1] hover:border-[#0284C7] hover:bg-[#F0F9FF] text-[#0F172A]'
                        }`}
                      >
                        <span
                          dir="ltr"
                          className="text-4xl sm:text-5xl font-extrabold leading-none tabular-nums [unicode-bidi:isolate]"
                        >
                          {optVal}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Validation Feedback + Arabic Name & Audio Replay */}
                {countQuestion.feedbackText && (
                  <div
                    role="status"
                    aria-live="polite"
                    className={`w-full max-w-xl rounded-2xl border px-4 py-2.5 flex flex-wrap items-center justify-center gap-3 ${
                      countQuestion.solved
                        ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                        : 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                    }`}
                  >
                    <div className="inline-flex items-center gap-2 text-sm font-bold">
                      {countQuestion.solved ? (
                        <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0" />
                      ) : (
                        <Sparkles className="w-4 h-4 text-[#D97706] shrink-0" />
                      )}
                      <PedagogicalFeedback kind={countQuestion.solved ? 'success' : 'failure'}
                        afterModel={countQuestion.afterModel} afterVoice={countQuestion.afterVoice}
                        messageKey={countQuestion.solved ? 'feedback.numberCountCorrect' : 'feedback.numberCountWrong'}
                        eventKey={`${countQuestion.id}:${countQuestion.wrongGuesses.length}`} text={countQuestion.feedbackText} />
                    </div>

                    {countQuestion.solved && (
                      <div className="inline-flex items-center gap-2.5">
                        <span
                          dir={readingDir}
                          className={`${fontClass} text-2xl sm:text-3xl font-bold text-[#0F172A]`}
                        >
                          {countQuestion.target.arabicName}
                        </span>
                        <button
                          type="button"
                          onClick={() => speakNumberItem(countQuestion.target)}
                          aria-label={uiTranslate("screens.numbersView.text021", { p0: countQuestion.target.display })}
                          className="min-h-[40px] px-3 rounded-xl bg-white border border-[#A7F3D0] hover:bg-[#D1FAE5] text-[#047857] text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                        >
                          <Volume2 className="w-4 h-4 shrink-0" />
                          <span>{uiTranslate("actions.listen")}</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="shrink-0 flex justify-end pt-2.5 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => startNextCount(activeDifficulty, false)}
                  className="w-full sm:w-auto min-h-[50px] px-6 rounded-2xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm sm:text-base font-bold inline-flex items-center justify-center gap-2 transition-colors active:scale-[0.98]"
                >
                  <span>{uiTranslate("screens.numbersView.text010")}</span>
                  <ChevronRight className="w-5 h-5 shrink-0" />
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Reusable Sliding Number Picker Drawer (keeps small screens spacious in 0–20 mode) */}
      <SlidingPanel
        isOpen={isPickerOpen}
        onClose={() => setIsPickerOpen(false)}
        title={uiTranslate("screens.numbersView.text022", { p0: activeDifficulty.rangeLabelFr })}
        subtitle={uiTranslate("screens.numbersView.text023")}
        placement="bottom-md-right"
        widthClass="md:w-[420px]"
      >
        <NumberPickerGrid
          numbers={levelNumbers}
          selectedValue={selectedItem.value}
          onSelect={(item) => handleSelectNumber(item, true)}
        />
      </SlidingPanel>
    </ActivityStage>
  );
};

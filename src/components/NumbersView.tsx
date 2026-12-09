import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  ArabicNumberItem,
  NUMBER_LEVELS,
  NumberLevelId,
  getNumberLevelDefinition,
  getNumbersForLevel,
} from '../data/arabicNumbersCurriculum';
import { useProgress } from '../context/ProgressContext';
import {
  NumberCycleState,
  buildNumberChoices,
  createInitialCycleState,
  drawNextFromCycle,
} from '../utils/numberCycleEngine';
import { playAudioFileUrl, playSoundEffect, stopSpeech } from '../utils/soundEngine';
import { ActivityStage } from './ui/ActivityStage';
import { EdgePullHandle } from './ui/EdgePullHandle';
import { SlidingPanel } from './ui/SlidingPanel';
import { NumberPickerGrid } from './numbers/NumberPickerGrid';
import {
  CountingThemeDefinition,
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
  theme?: CountingThemeDefinition;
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

export const NumbersView: React.FC = () => {
  const { progress, awardStars, incrementGamesPlayed, setNumbersLevel } = useProgress();
  const activeLevel: NumberLevelId = progress.numbersLevel;
  const levelDef = useMemo(() => getNumberLevelDefinition(activeLevel), [activeLevel]);
  const levelNumbers = useMemo(() => getNumbersForLevel(activeLevel), [activeLevel]);
  const levelValues = useMemo(() => levelNumbers.map((n) => n.value), [levelNumbers]);

  const [mode, setMode] = useState<NumbersActivityMode>('learn');
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  // Mode 1: Apprendre
  const [selectedValue, setSelectedValue] = useState<number>(0);

  // Mode 2: Reconnaître
  const [recognizeTarget, setRecognizeTarget] = useState<ArabicNumberItem>(
    () => levelNumbers[0]
  );
  const [recognizeRevealed, setRecognizeRevealed] = useState<boolean>(false);

  // Mode 3: Écouter et choisir
  const [listenQuestion, setListenQuestion] = useState<ChoiceQuestionState | null>(null);

  // Mode 4: Compter
  const [countQuestion, setCountQuestion] = useState<ChoiceQuestionState | null>(null);

  // Independent non-repeating cycles per mode (strictly reset on level change)
  const learnRandomCycleRef = useRef<NumberCycleState>(createInitialCycleState(levelValues, 0));
  const recognizeCycleRef = useRef<NumberCycleState>(createInitialCycleState(levelValues));
  const listenCycleRef = useRef<NumberCycleState>(createInitialCycleState(levelValues));
  const countCycleRef = useRef<NumberCycleState>(createInitialCycleState(levelValues));
  const lastCountThemeRef = useRef<CountingThemeDefinition['id'] | undefined>(undefined);
  const soundEnabledRef = useRef<boolean>(progress.soundEnabled);
  soundEnabledRef.current = progress.soundEnabled;

  const selectedItem: ArabicNumberItem =
    ARABIC_NUMBER_BY_VALUE.get(selectedValue) || levelNumbers[0];

  const speakNumberItem = useCallback((item: ArabicNumberItem) => {
    if (!soundEnabledRef.current) return;
    setIsSpeaking(true);
    void playAudioFileUrl(item.audioFile, {
      enabled: true,
      onEnd: () => setIsSpeaking(false),
      onError: () => {
        setIsSpeaking(false);
        // Graceful offline fallback via Web Speech API only if an audio file fails to load
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          try {
            window.speechSynthesis.cancel();
            const utter = new SpeechSynthesisUtterance(item.arabicName);
            utter.lang = 'ar-SA';
            utter.rate = 0.85;
            window.speechSynthesis.speak(utter);
          } catch {
            // Ignore speech synthesis failures on restricted WebViews
          }
        }
      },
    });
  }, []);

  const stopAllAudio = useCallback(() => {
    stopSpeech();
    setIsSpeaking(false);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cleanup errors
      }
    }
  }, []);

  const startNextRecognize = useCallback(
    (values: readonly number[], resetCycle = false) => {
      stopAllAudio();
      const baseState = resetCycle
        ? createInitialCycleState(values)
        : recognizeCycleRef.current;
      const { value, nextState } = drawNextFromCycle(baseState, values);
      recognizeCycleRef.current = nextState;
      const nextItem = ARABIC_NUMBER_BY_VALUE.get(value) || getNumbersForLevel(activeLevel)[0];
      setRecognizeTarget(nextItem);
      setRecognizeRevealed(false);
    },
    [activeLevel, stopAllAudio]
  );

  const startNextListen = useCallback(
    (values: readonly number[], autoPlay: boolean, resetCycle = false) => {
      stopAllAudio();
      const baseState = resetCycle
        ? createInitialCycleState(values)
        : listenCycleRef.current;
      const { value, nextState } = drawNextFromCycle(baseState, values);
      listenCycleRef.current = nextState;
      const nextItem = ARABIC_NUMBER_BY_VALUE.get(value) || getNumbersForLevel(activeLevel)[0];
      const options = buildNumberChoices(nextItem.value, values, 3);
      setListenQuestion({
        target: nextItem,
        options,
        wrongGuesses: [],
        solved: false,
        feedbackText: null,
      });
      if (autoPlay) {
        window.setTimeout(() => {
          speakNumberItem(nextItem);
        }, 120);
      }
    },
    [activeLevel, speakNumberItem, stopAllAudio]
  );

  const startNextCount = useCallback(
    (values: readonly number[], resetCycle = false) => {
      stopAllAudio();
      const baseState = resetCycle
        ? createInitialCycleState(values)
        : countCycleRef.current;
      const { value, nextState } = drawNextFromCycle(baseState, values);
      countCycleRef.current = nextState;
      const nextItem = ARABIC_NUMBER_BY_VALUE.get(value) || getNumbersForLevel(activeLevel)[0];
      const options = buildNumberChoices(nextItem.value, values, 3);
      const theme = pickRandomCountingTheme(lastCountThemeRef.current);
      lastCountThemeRef.current = theme.id;
      setCountQuestion({
        target: nextItem,
        options,
        wrongGuesses: [],
        solved: false,
        feedbackText: null,
        theme,
      });
    },
    [activeLevel, stopAllAudio]
  );

  // Reset cycles and active questions whenever the pedagogical level changes
  useEffect(() => {
    stopAllAudio();
    const values = getNumbersForLevel(activeLevel).map((n) => n.value);

    setSelectedValue((curr) => (curr > levelDef.max ? 0 : curr));
    learnRandomCycleRef.current = createInitialCycleState(values, selectedValue <= levelDef.max ? selectedValue : 0);
    recognizeCycleRef.current = createInitialCycleState(values);
    listenCycleRef.current = createInitialCycleState(values);
    countCycleRef.current = createInitialCycleState(values);

    startNextRecognize(values, true);
    startNextListen(values, mode === 'listen', true);
    startNextCount(values, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLevel]);

  // Stop speech cleanly on unmount
  useEffect(() => {
    return () => {
      stopAllAudio();
    };
  }, [stopAllAudio]);

  const handleSelectLevel = (nextLevel: NumberLevelId) => {
    if (nextLevel === activeLevel) return;
    stopAllAudio();
    setIsPickerOpen(false);
    setNumbersLevel(nextLevel);
  };

  const handleSelectMode = (nextMode: NumbersActivityMode) => {
    if (nextMode === mode) return;
    stopAllAudio();
    setIsPickerOpen(false);
    setMode(nextMode);

    if (nextMode === 'recognize') {
      startNextRecognize(levelValues, false);
    } else if (nextMode === 'listen') {
      startNextListen(levelValues, true, false);
    } else if (nextMode === 'count') {
      startNextCount(levelValues, false);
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
    const nextIdx = (idx + delta + levelNumbers.length) % levelNumbers.length;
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
    speakNumberItem(recognizeTarget);
  };

  // --- Mode 3: Écouter et choisir handlers ---
  const handleChooseListenOption = (chosenValue: number) => {
    if (!listenQuestion || listenQuestion.solved) return;

    if (chosenValue === listenQuestion.target.value) {
      playSoundEffect('success', progress.soundEnabled);
      awardStars(1, `Bravo ! ${listenQuestion.target.display} se dit « ${listenQuestion.target.arabicName} » !`);
      incrementGamesPlayed();
      setListenQuestion((prev) =>
        prev
          ? {
              ...prev,
              solved: true,
              feedbackText: 'Bravo ! Tu as trouvé le bon nombre !',
            }
          : prev
      );
      window.setTimeout(() => {
        speakNumberItem(listenQuestion.target);
      }, 320);
    } else {
      playSoundEffect('tryAgain', progress.soundEnabled);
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
    if (!countQuestion || countQuestion.solved) return;

    if (chosenValue === countQuestion.target.value) {
      playSoundEffect('success', progress.soundEnabled);
      awardStars(1, `Bravo ! Il y en a ${countQuestion.target.display} !`);
      incrementGamesPlayed();
      setCountQuestion((prev) =>
        prev
          ? {
              ...prev,
              solved: true,
              feedbackText: 'Super comptage ! Bravo !',
            }
          : prev
      );
      window.setTimeout(() => {
        speakNumberItem(countQuestion.target);
      }, 320);
    } else {
      playSoundEffect('tryAgain', progress.soundEnabled);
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

  return (
    <ActivityStage
      title="Les chiffres — الأَرْقَام"
      subtitle={`${levelDef.titleFr} · ${levelDef.label}`}
      actions={
        <>
          {/* Compact Level Selector: 0 à 10 | 0 à 20 */}
          <div
            role="radiogroup"
            aria-label="Niveau des nombres"
            className="inline-flex items-center p-1 rounded-xl bg-[#EEF2F6] border border-[#CBD5E1] shrink-0"
          >
            {NUMBER_LEVELS.map((lvl) => {
              const isActive = lvl.id === activeLevel;
              return (
                <button
                  key={lvl.id}
                  type="button"
                  role="radio"
                  aria-checked={isActive}
                  onClick={() => handleSelectLevel(lvl.id)}
                  className={`min-h-[36px] px-2.5 sm:px-3 rounded-lg text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-[#0284C7] text-white shadow-xs'
                      : 'text-[#334155] hover:text-[#0F172A]'
                  }`}
                >
                  <span dir="ltr" className="tabular-nums [unicode-bidi:isolate]">
                    {lvl.label}
                  </span>
                </button>
              );
            })}
          </div>

          {mode === 'learn' && (
            <button
              type="button"
              onClick={() => setIsPickerOpen(true)}
              aria-expanded={isPickerOpen}
              className="min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#0F172A] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <LayoutGrid className="w-4 h-4 text-[#0284C7] shrink-0" />
              <span className="hidden sm:inline">Nombres</span>
              <span
                dir="ltr"
                className="font-extrabold text-[#B45309] tabular-nums [unicode-bidi:isolate]"
              >
                {selectedItem.display}
              </span>
            </button>
          )}
        </>
      }
    >
      {/* Main Activity Container */}
      <div className="flex-1 min-h-0 bg-white border border-[#E2E8F0] rounded-2xl sm:rounded-3xl p-3 sm:p-5 flex flex-col gap-3 overflow-hidden">
        {/* 4 Pedagogical Mode Tabs (horizontally scrollable on small phones) */}
        <nav
          aria-label="Modes d'apprentissage des nombres"
          className="shrink-0 flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-1 border-b border-[#E2E8F0]"
        >
          {MODE_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectMode(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`min-h-[44px] px-3 sm:px-4 py-2 rounded-xl border text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors active:scale-[0.98] ${
                  isActive
                    ? 'bg-[#E0F2FE] border-[#0284C7] text-[#0369A1]'
                    : 'bg-[#F8FAFC] border-transparent text-[#475569] hover:bg-[#EEF2F6] hover:text-[#0F172A]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">{tab.label}</span>
                <span className="sm:hidden">{tab.shortLabel}</span>
              </button>
            );
          })}
        </nav>

        {/* Scrollable Stage Body */}
        <div className="flex-1 min-h-0 overflow-y-auto flex flex-col justify-between gap-3">
          {/* ===================== MODE 1: APPRENDRE ===================== */}
          {mode === 'learn' && (
            <>
              <div className="flex-1 flex flex-col items-center justify-center gap-3 sm:gap-4 py-1">
                {/* Big Center Western Number + Vocalized Arabic Name */}
                <button
                  type="button"
                  onClick={() => speakNumberItem(selectedItem)}
                  aria-label={`Écouter le nombre ${selectedItem.display} en arabe`}
                  className="w-full max-w-md rounded-3xl bg-[#F0F9FF] border-2 border-[#BAE6FD] hover:border-[#0284C7] px-5 py-4 sm:py-5 flex flex-col items-center justify-center gap-1.5 transition-colors active:scale-[0.98]"
                >
                  <span
                    dir="ltr"
                    className="text-6xl sm:text-7xl lg:text-8xl font-extrabold text-[#0F172A] leading-none tabular-nums [unicode-bidi:isolate]"
                  >
                    {selectedItem.display}
                  </span>
                  <span
                    dir="rtl"
                    className="font-arabic text-3xl sm:text-4xl font-bold text-[#0369A1] leading-snug"
                  >
                    {selectedItem.arabicName}
                  </span>
                  <span className="mt-1 inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#0284C7] text-white text-xs sm:text-sm font-bold shadow-xs">
                    <Volume2 className={`w-4 h-4 shrink-0 ${isSpeaking ? 'animate-pulse' : ''}`} />
                    <span>Écouter</span>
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

              {/* Navigation Controls: Précédent · Aléatoire · Choisir · Suivant */}
              <div className="shrink-0 grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2.5 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => handleStepLearn(-1)}
                  className="min-h-[48px] px-3 rounded-xl bg-[#F8FAFC] hover:bg-[#EEF2F6] border border-[#CBD5E1] text-[#0F172A] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98]"
                >
                  <ChevronLeft className="w-4 h-4 shrink-0" />
                  <span>Précédent</span>
                </button>

                <button
                  type="button"
                  onClick={handleRandomLearn}
                  className="min-h-[48px] px-3 rounded-xl bg-[#FFFBEB] hover:bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98]"
                >
                  <Shuffle className="w-4 h-4 text-[#D97706] shrink-0" />
                  <span>Aléatoire</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsPickerOpen(true)}
                  className="min-h-[48px] px-3 rounded-xl bg-white hover:bg-[#F8FAFC] border border-[#CBD5E1] text-[#0F172A] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98]"
                >
                  <LayoutGrid className="w-4 h-4 text-[#0284C7] shrink-0" />
                  <span dir="ltr" className="tabular-nums [unicode-bidi:isolate]">
                    {levelDef.label}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleStepLearn(1)}
                  className="min-h-[48px] px-3 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98]"
                >
                  <span>Suivant</span>
                  <ChevronRight className="w-4 h-4 shrink-0" />
                </button>
              </div>
            </>
          )}

          {/* ===================== MODE 2: RECONNAÎTRE ===================== */}
          {mode === 'recognize' && (
            <>
              <div className="flex-1 flex flex-col items-center justify-center gap-4 py-2 text-center">
                <p className="text-sm sm:text-base font-bold text-[#475569]">
                  Quel est ce nombre en arabe ?
                </p>

                <div className="w-full max-w-sm rounded-3xl bg-[#F8FAFC] border-2 border-[#CBD5E1] px-6 py-6 sm:py-8 flex flex-col items-center justify-center gap-2">
                  <span
                    dir="ltr"
                    className="text-7xl sm:text-8xl font-extrabold text-[#0F172A] leading-none tabular-nums [unicode-bidi:isolate]"
                  >
                    {recognizeTarget.display}
                  </span>

                  {recognizeRevealed && (
                    <div className="mt-2 flex flex-col items-center gap-2">
                      <span
                        dir="rtl"
                        className="font-arabic text-3xl sm:text-4xl font-bold text-[#0369A1]"
                      >
                        {recognizeTarget.arabicName}
                      </span>
                      <button
                        type="button"
                        onClick={() => speakNumberItem(recognizeTarget)}
                        className="min-h-[44px] px-4 rounded-xl bg-[#E0F2FE] hover:bg-[#BAE6FD] text-[#0369A1] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Volume2 className="w-4 h-4 shrink-0" />
                        <span>Réécouter</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Revealed ONLY after pressing Vérifier */}
                {recognizeRevealed && (
                  <div className="w-full max-w-2xl flex items-center justify-center">
                    <NumberQuantityVisual
                      quantity={recognizeTarget.quantity}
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
                      <span>Réécouter la réponse</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-5 h-5 shrink-0" />
                      <span>Vérifier</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => startNextRecognize(levelValues, false)}
                  className="min-h-[52px] px-4 rounded-2xl bg-[#EEF2F6] hover:bg-[#E2E8F0] text-[#0F172A] text-sm sm:text-base font-bold inline-flex items-center justify-center gap-2 transition-colors active:scale-[0.98]"
                >
                  <span>Suivant</span>
                  <ChevronRight className="w-5 h-5 shrink-0" />
                </button>
              </div>
            </>
          )}

          {/* ===================== MODE 3: ÉCOUTER ET CHOISIR ===================== */}
          {mode === 'listen' && listenQuestion && (
            <>
              <div className="flex-1 flex flex-col items-center justify-center gap-4 py-2 text-center">
                <div className="flex flex-col items-center gap-2.5">
                  <p className="text-sm sm:text-base font-bold text-[#334155]">
                    Écoute et trouve le bon nombre.
                  </p>
                  <button
                    type="button"
                    onClick={() => speakNumberItem(listenQuestion.target)}
                    className="min-h-[56px] px-6 py-3 rounded-2xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm sm:text-base font-bold inline-flex items-center justify-center gap-2.5 shadow-sm transition-transform active:scale-[0.97]"
                  >
                    <Volume2 className={`w-5 h-5 shrink-0 ${isSpeaking ? 'animate-pulse' : ''}`} />
                    <span>Écouter le nombre</span>
                  </button>
                </div>

                {/* 3 Large Touch-Friendly Options */}
                <div
                  className="w-full max-w-lg grid grid-cols-3 gap-2.5 sm:gap-4"
                  dir="ltr"
                >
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
                      <span>{listenQuestion.feedbackText}</span>
                    </div>

                    {listenQuestion.solved && (
                      <>
                        <span
                          dir="rtl"
                          className="font-arabic text-2xl sm:text-3xl font-bold text-[#0F172A]"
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
                  onClick={() => startNextListen(levelValues, true, false)}
                  className="w-full sm:w-auto min-h-[50px] px-6 rounded-2xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm sm:text-base font-bold inline-flex items-center justify-center gap-2 transition-colors active:scale-[0.98]"
                >
                  <span>Question suivante</span>
                  <ChevronRight className="w-5 h-5 shrink-0" />
                </button>
              </div>
            </>
          )}

          {/* ===================== MODE 4: COMPTER ===================== */}
          {mode === 'count' && countQuestion && (
            <>
              <div className="flex-1 flex flex-col items-center justify-center gap-3.5 py-1 text-center">
                <p className="text-sm sm:text-base font-bold text-[#334155]">
                  {countQuestion.target.quantity === 0
                    ? countQuestion.theme?.zeroQuestionFr || 'Combien y a-t-il d’objets dans le panier ?'
                    : countQuestion.theme?.questionFr || 'Combien y a-t-il d’objets ?'}
                </p>

                {/* Exact Unambiguous Quantity Illustration (no spoilers before solving) */}
                <div className="w-full max-w-2xl flex items-center justify-center">
                  <NumberQuantityVisual
                    quantity={countQuestion.target.quantity}
                    theme={countQuestion.theme?.id || 'chick'}
                    showCountHints={countQuestion.solved}
                  />
                </div>

                {/* 3 Large Touch-Friendly Options */}
                <div
                  className="w-full max-w-lg grid grid-cols-3 gap-2.5 sm:gap-4"
                  dir="ltr"
                >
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
                      <span>{countQuestion.feedbackText}</span>
                    </div>

                    {countQuestion.solved && (
                      <div className="inline-flex items-center gap-2.5">
                        <span
                          dir="rtl"
                          className="font-arabic text-2xl sm:text-3xl font-bold text-[#0F172A]"
                        >
                          {countQuestion.target.arabicName}
                        </span>
                        <button
                          type="button"
                          onClick={() => speakNumberItem(countQuestion.target)}
                          aria-label={`Réécouter ${countQuestion.target.display} en arabe`}
                          className="min-h-[40px] px-3 rounded-xl bg-white border border-[#A7F3D0] hover:bg-[#D1FAE5] text-[#047857] text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                        >
                          <Volume2 className="w-4 h-4 shrink-0" />
                          <span>Écouter</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="shrink-0 flex justify-end pt-2.5 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => startNextCount(levelValues, false)}
                  className="w-full sm:w-auto min-h-[50px] px-6 rounded-2xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm sm:text-base font-bold inline-flex items-center justify-center gap-2 transition-colors active:scale-[0.98]"
                >
                  <span>Exercice suivant</span>
                  <ChevronRight className="w-5 h-5 shrink-0" />
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Reusable Sliding Number Picker Drawer (keeps small screens spacious in 0–20 mode) */}
      {mode === 'learn' && (
        <EdgePullHandle
          isVisible={!isPickerOpen}
          onOpen={() => setIsPickerOpen(true)}
          label={levelDef.label}
          icon={
            <span
              dir="ltr"
              className="font-extrabold text-sm leading-none text-[#FDE68A] tabular-nums [unicode-bidi:isolate]"
            >
              {selectedItem.display}
            </span>
          }
          ariaLabel="Ouvrir la grille des nombres"
        />
      )}

      <SlidingPanel
        isOpen={isPickerOpen}
        onClose={() => setIsPickerOpen(false)}
        title={`Les nombres (${levelDef.label})`}
        subtitle="Touche un nombre pour l’écouter"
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

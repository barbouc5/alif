import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eraser,
  Eye,
  EyeOff,
  Grid2x2,
  GripHorizontal,
  GripVertical,
  Info,
  PenTool,
  Play,
  RefreshCw,
  Shuffle,
  Star,
  Volume2,
  X,
} from 'lucide-react';
import { ARABIC_LETTERS, ArabicLetter } from '../../data/arabicCurriculum';
import { getWordsForLetter, SlateWordItem } from '../../data/wordSlateBank';
import { useProgress } from '../../context/ProgressContext';
import { playSoundEffect, playVoiceCue, speakArabicText } from '../../utils/soundEngine';
import { StoryIllustration } from '../StoryIllustration';

type SlatePhase = 'PICK_LETTER' | 'DRAW_WORD';
type SlateDrawerId = 'mission' | 'letters' | null;

interface DrawMissingLetterGameProps {
  onBack: () => void;
}

const INK_COLORS = [
  { id: 'cobalt', label: 'Bleu Cobalt', hex: '#0284C7' },
  { id: 'amber', label: 'Or Solaire', hex: '#D97706' },
  { id: 'emerald', label: 'Émeraude', hex: '#059669' },
];

export const DrawMissingLetterGame: React.FC<DrawMissingLetterGameProps> = ({ onBack }) => {
  const { progress, awardStars, markLetterMastered, incrementGamesPlayed } = useProgress();

  const [phase, setPhase] = useState<SlatePhase>('PICK_LETTER');
  const [selectedLetter, setSelectedLetter] = useState<ArabicLetter>(ARABIC_LETTERS[0]);
  const [wordIndex, setWordIndex] = useState(0);
  const [showGuide, setShowGuide] = useState(true);
  const [inkHex, setInkHex] = useState(INK_COLORS[0].hex);
  const [hitWaypoints, setHitWaypoints] = useState<boolean[]>([]);
  const [strokeLength, setStrokeLength] = useState(0);
  const [completed, setCompleted] = useState(false);
  const [isAnimatingDemo, setIsAnimatingDemo] = useState(false);
  const [wordsSolvedCount, setWordsSolvedCount] = useState(0);
  const [feedbackHint, setFeedbackHint] = useState<string | null>(null);

  // Both contextual side panels are collapsed by default so the drawing slate uses full width
  const [openDrawer, setOpenDrawer] = useState<SlateDrawerId>(null);
  const [lastDrawer, setLastDrawer] = useState<Exclude<SlateDrawerId, null>>('mission');
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const demoTimerRef = useRef<number | null>(null);
  const completedRef = useRef(false);

  const wordsForLetter = useMemo(
    () => getWordsForLetter(selectedLetter.id),
    [selectedLetter.id]
  );

  const currentWord: SlateWordItem = wordsForLetter[wordIndex % wordsForLetter.length];

  const allTargets = useMemo(
    () => [...selectedLetter.tracePoints, ...(selectedLetter.traceDots || [])],
    [selectedLetter]
  );

  const toggleDrawer = (panel: Exclude<SlateDrawerId, null>) => {
    setLastDrawer(panel);
    setOpenDrawer((prev) => (prev === panel ? null : panel));
  };

  const closeDrawer = useCallback(() => {
    setOpenDrawer(null);
  }, []);

  useEffect(() => {
    if (!openDrawer) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeDrawer();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openDrawer, closeDrawer]);

  const clearSlate = useCallback(() => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
    setHitWaypoints(new Array(allTargets.length).fill(false));
    setStrokeLength(0);
    setCompleted(false);
    completedRef.current = false;
    setFeedbackHint(null);
    isDrawingRef.current = false;
    lastPointRef.current = null;
  }, [allTargets.length]);

  useEffect(() => {
    clearSlate();
  }, [selectedLetter.id, wordIndex, clearSlate]);

  useEffect(() => {
    return () => {
      if (demoTimerRef.current) window.clearInterval(demoTimerRef.current);
    };
  }, []);

  const triggerCompletion = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    setCompleted(true);
    setFeedbackHint(null);
    setWordsSolvedCount((c) => c + 1);
    playSoundEffect('success', progress.soundEnabled);
    speakArabicText(currentWord.arabicWord, {
      enabled: progress.soundEnabled,
      style: 'word',
      onEnd: () => {
        playVoiceCue('enc_bravo_1', { enabled: progress.soundEnabled });
      },
    });
    awardStars(3, `Mot « ${currentWord.french} » complété à la main !`);
    markLetterMastered(selectedLetter.id);
    incrementGamesPlayed();
  }, [
    awardStars,
    currentWord.arabicWord,
    currentWord.french,
    incrementGamesPlayed,
    markLetterMastered,
    progress.soundEnabled,
    selectedLetter.id,
  ]);

  const handleChooseLetter = (letter: ArabicLetter) => {
    const candidateWords = getWordsForLetter(letter.id);
    const nextWordIdx = candidateWords.length > 0 ? Math.floor(Math.random() * candidateWords.length) : 0;
    const chosenWord = candidateWords[nextWordIdx];

    setSelectedLetter(letter);
    setWordIndex(nextWordIdx);
    setPhase('DRAW_WORD');
    setOpenDrawer(null);

    const playTarget = () =>
      speakArabicText(letter.arabicName, {
        enabled: progress.soundEnabled,
        style: 'letter',
        onEnd: () => {
          if (chosenWord) {
            speakArabicText(chosenWord.arabicWord, {
              enabled: progress.soundEnabled,
              style: 'word',
            });
          }
        },
      });

    if (phase === 'PICK_LETTER') {
      playVoiceCue('cue_draw_missing', {
        enabled: progress.soundEnabled,
        onEnd: playTarget,
      });
    } else {
      playTarget();
    }
  };

  const handleRandomLetter = () => {
    const random = ARABIC_LETTERS[Math.floor(Math.random() * ARABIC_LETTERS.length)];
    handleChooseLetter(random);
  };

  const handleGenerateNewWord = () => {
    if (wordsForLetter.length === 0) return;
    let nextIdx = 0;
    if (wordsForLetter.length > 1) {
      const candidateIndices = wordsForLetter
        .map((_, i) => i)
        .filter((i) => i !== wordIndex);
      nextIdx = candidateIndices[Math.floor(Math.random() * candidateIndices.length)];
    }
    const nextWord = wordsForLetter[nextIdx];
    setWordIndex(nextIdx);
    clearSlate();
    speakArabicText(nextWord.arabicWord, {
      enabled: progress.soundEnabled,
      style: 'word',
    });
  };

  const getRelativeCoords = (
    e: React.PointerEvent<HTMLCanvasElement>
  ): { px: number; py: number; normX: number; normY: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const px = (e.clientX - rect.left) * scaleX;
    const py = (e.clientY - rect.top) * scaleY;
    const normX = ((e.clientX - rect.left) / rect.width) * 100;
    const normY = ((e.clientY - rect.top) / rect.height) * 100;
    return { px, py, normX, normY };
  };

  const checkWaypoints = (normX: number, normY: number) => {
    if (completedRef.current) return;
    setHitWaypoints((prev) => {
      let changed = false;
      const next = prev.map((alreadyHit, i) => {
        if (alreadyHit) return true;
        const pt = allTargets[i];
        if (!pt) return false;
        const dist = Math.hypot(normX - pt.x, normY - pt.y);
        if (dist <= 15) {
          changed = true;
          return true;
        }
        return false;
      });

      if (changed) {
        const hitCount = next.filter(Boolean).length;
        const threshold = Math.max(1, Math.ceil(allTargets.length * 0.72));
        if (hitCount >= threshold) {
          triggerCompletion();
        }
      }
      return changed ? next : prev;
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isAnimatingDemo) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const coords = getRelativeCoords(e);
    if (!coords) return;
    isDrawingRef.current = true;
    lastPointRef.current = { x: coords.px, y: coords.py };
    setFeedbackHint(null);

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (ctx) {
      ctx.fillStyle = inkHex;
      ctx.beginPath();
      ctx.arc(coords.px, coords.py, 10, 0, Math.PI * 2);
      ctx.fill();
    }
    setStrokeLength((len) => len + 12);
    checkWaypoints(coords.normX, coords.normY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || isAnimatingDemo) return;
    const coords = getRelativeCoords(e);
    if (!coords) return;

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (ctx && lastPointRef.current) {
      const segLen = Math.hypot(
        coords.px - lastPointRef.current.x,
        coords.py - lastPointRef.current.y
      );
      ctx.strokeStyle = inkHex;
      ctx.lineWidth = 20;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
      ctx.lineTo(coords.px, coords.py);
      ctx.stroke();
      setStrokeLength((len) => len + segLen);
    }

    lastPointRef.current = { x: coords.px, y: coords.py };
    checkWaypoints(coords.normX, coords.normY);
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
    lastPointRef.current = null;
  };

  const handleManualValidate = () => {
    if (completedRef.current) return;
    if (strokeLength < 90) {
      playSoundEffect('tryAgain', progress.soundEnabled);
      setFeedbackHint('Dessine la lettre manquante sur l’ardoise avant de valider.');
      return;
    }
    triggerCompletion();
  };

  const playDemoStroke = () => {
    if (isAnimatingDemo) return;
    clearSlate();
    setIsAnimatingDemo(true);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) {
      setIsAnimatingDemo(false);
      return;
    }

    const pts = selectedLetter.tracePoints;
    let step = 0;

    demoTimerRef.current = window.setInterval(() => {
      if (step >= pts.length - 1) {
        if (selectedLetter.traceDots) {
          selectedLetter.traceDots.forEach((d) => {
            ctx.fillStyle = '#F59E0B';
            ctx.beginPath();
            ctx.arc((d.x / 100) * canvas.width, (d.y / 100) * canvas.height, 10, 0, Math.PI * 2);
            ctx.fill();
          });
        }
        if (demoTimerRef.current) window.clearInterval(demoTimerRef.current);
        window.setTimeout(() => {
          setIsAnimatingDemo(false);
        }, 700);
        return;
      }

      const p1 = pts[step];
      const p2 = pts[step + 1];
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 16;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo((p1.x / 100) * canvas.width, (p1.y / 100) * canvas.height);
      ctx.lineTo((p2.x / 100) * canvas.width, (p2.y / 100) * canvas.height);
      ctx.stroke();
      step += 1;
    }, 240);
  };

  const handleEdgePointerDown = (e: React.PointerEvent) => {
    swipeStartRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleEdgePointerUp = (
    e: React.PointerEvent,
    action: 'open' | 'close',
    panelIfOpen?: Exclude<SlateDrawerId, null>
  ) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start) return;

    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const isSwipeLeft = dx < -32 && Math.abs(dx) > Math.abs(dy);
    const isSwipeRight = dx > 36 && Math.abs(dx) > Math.abs(dy);
    const isSwipeUp = dy < -32 && Math.abs(dy) > Math.abs(dx);
    const isSwipeDown = dy > 36 && Math.abs(dy) > Math.abs(dx);

    if (action === 'open' && (isSwipeLeft || isSwipeUp)) {
      setOpenDrawer(panelIfOpen || lastDrawer);
    } else if (action === 'close' && (isSwipeRight || isSwipeDown)) {
      closeDrawer();
    }
  };

  const hitCount = hitWaypoints.filter(Boolean).length;
  const percentDone =
    allTargets.length > 0 ? Math.min(100, Math.round((hitCount / allTargets.length) * 100)) : 0;

  if (phase === 'PICK_LETTER') {
    return (
      <section className="max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E2E8F0]">
          <button
            onClick={onBack}
            className="min-h-[44px] inline-flex items-center gap-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] py-2 px-3 rounded-lg hover:bg-[#EEF2F6] transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            Retour aux mini-jeux
          </button>

          {wordsSolvedCount > 0 && (
            <span className="text-xs sm:text-sm font-medium text-[#059669] tabular-nums">
              {wordsSolvedCount} mot{wordsSolvedCount > 1 ? 's' : ''} complété{wordsSolvedCount > 1 ? 's' : ''}
            </span>
          )}
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-6 space-y-4 sm:space-y-5">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
            <div>
              <p className="text-xs sm:text-sm font-medium text-[#0284C7] mb-0.5">
                Mini-jeu 06 · Écriture &amp; vocabulaire sur ardoise
              </p>
              <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-[#0F172A] mb-1">
                L’Ardoise des Mots
              </h1>
              <p className="text-xs sm:text-sm text-[#475569] max-w-2xl">
                Choisis une lettre arabe ci-dessous : un mot contenant cette lettre apparaîtra sur l’ardoise avec un trou à compléter en dessinant la lettre à la main !
              </p>
            </div>

            <button
              onClick={handleRandomLetter}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs sm:text-sm font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <Shuffle className="w-4 h-4" />
              Lettre au hasard
            </button>
          </div>

          {/* 28 Arabic Letters Chooser (RTL) */}
          <div className="grid grid-cols-4 min-[520px]:grid-cols-7 gap-2" dir="rtl">
            {ARABIC_LETTERS.map((item) => {
              const isMastered = progress.masteredLetterIds.includes(item.id);
              const count = getWordsForLetter(item.id).length;
              return (
                <button
                  key={item.id}
                  onClick={() => handleChooseLetter(item)}
                  className={`min-h-[74px] sm:min-h-[82px] rounded-xl sm:rounded-2xl border p-2 flex flex-col items-center justify-between transition-colors active:scale-95 ${
                    isMastered
                      ? 'bg-[#ECFDF5] border-[#A7F3D0] hover:border-[#059669] text-[#065F46]'
                      : 'bg-[#F8FAFC] border-[#E2E8F0] hover:border-[#0284C7] hover:bg-white text-[#0F172A]'
                  }`}
                >
                  <div className="w-full flex items-center justify-between text-[10px] font-medium text-[#64748B]">
                    <span>{item.order}</span>
                    {isMastered && <CheckCircle2 className="w-3.5 h-3.5 text-[#059669]" />}
                  </div>

                  <span className="font-arabic text-2xl sm:text-3xl leading-none my-0.5">
                    {item.letter}
                  </span>

                  <span className="text-[11px] font-semibold truncate max-w-full">
                    {item.nameFr} · {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    );
  }

  const activeDrawerTitle =
    openDrawer === 'mission'
      ? `Alphabet manquant à dessiner · Son [${selectedLetter.phonetic}]`
      : openDrawer === 'letters'
      ? `Changer d’alphabet rapidement (${selectedLetter.order}/28)`
      : '';

  return (
    <section className="relative max-w-6xl mx-auto px-3 sm:px-6 pt-3 sm:pt-4 pb-14 sm:pb-6 space-y-2.5 sm:space-y-3">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#E2E8F0]">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-[#475569] hover:text-[#0F172A] py-2 px-3 rounded-xl hover:bg-[#EEF2F6] transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            Mini-jeux
          </button>
          <button
            type="button"
            onClick={() => setPhase('PICK_LETTER')}
            className="min-h-[44px] inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#0284C7] hover:text-[#0369A1] py-2 px-3 rounded-xl bg-[#E0F2FE]/60 hover:bg-[#E0F2FE] transition-colors whitespace-nowrap"
          >
            <Grid2x2 className="w-4 h-4" />
            Choisir un autre alphabet
          </button>
        </div>

        <div className="flex items-center gap-2.5 text-xs sm:text-sm font-medium text-[#334155] tabular-nums">
          <span>
            Lettre : {selectedLetter.nameFr} ({selectedLetter.letter})
          </span>
          <span aria-hidden="true">·</span>
          <span>Réussis : {wordsSolvedCount}</span>
        </div>
      </div>

      {/* Collapsible Contextual Drawer Handles (Closed by default for Full-Page Slate) */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-1.5 sm:p-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 flex-1 min-w-0">
          {/* Handle 1: Alphabet manquant à dessiner · Son [...] */}
          <button
            type="button"
            onClick={() => toggleDrawer('mission')}
            aria-expanded={openDrawer === 'mission'}
            className={`min-h-[44px] px-3 py-1.5 rounded-xl border text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              openDrawer === 'mission'
                ? 'bg-[#E0F2FE] border-2 border-[#0284C7] text-[#0369A1]'
                : 'bg-[#F8FAFC] border-[#CBD5E1] hover:bg-[#EEF2F6] text-[#0F172A]'
            }`}
          >
            <Info className="w-4 h-4 text-[#0284C7] shrink-0" />
            <span>Alphabet manquant à dessiner · Son [{selectedLetter.phonetic}]</span>
            {openDrawer === 'mission' ? (
              <ChevronUp className="w-4 h-4 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 shrink-0" />
            )}
          </button>

          {/* Handle 2: Changer d’alphabet rapidement (X/28) */}
          <button
            type="button"
            onClick={() => toggleDrawer('letters')}
            aria-expanded={openDrawer === 'letters'}
            className={`min-h-[44px] px-3 py-1.5 rounded-xl border text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              openDrawer === 'letters'
                ? 'bg-[#E0F2FE] border-2 border-[#0284C7] text-[#0369A1]'
                : 'bg-[#F8FAFC] border-[#CBD5E1] hover:bg-[#EEF2F6] text-[#0F172A]'
            }`}
          >
            <span className="font-arabic text-base leading-none shrink-0" dir="rtl">
              {selectedLetter.letter}
            </span>
            <span>Changer d’alphabet rapidement ({selectedLetter.order}/28)</span>
            {openDrawer === 'letters' ? (
              <ChevronUp className="w-4 h-4 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 shrink-0" />
            )}
          </button>
        </div>

        {/* Direct Quick Sound for Missing Letter */}
        <button
          type="button"
          onClick={() =>
            speakArabicText(selectedLetter.arabicName, {
              enabled: progress.soundEnabled,
              style: 'letter',
            })
          }
          className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#EEF2F6] hover:bg-[#E2E8F0] text-xs sm:text-sm font-bold text-[#0F172A] whitespace-nowrap shrink-0"
        >
          <Volume2 className="w-4 h-4 text-[#0284C7]" />
          <span>Son lettre</span>
        </button>
      </div>

      {/* Full-Width Word Prompt + Drawing Slate Workspace */}
      <div className="w-full bg-white border border-[#E2E8F0] rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 space-y-3.5">
        {/* Top Row inside Full-Width Slate Card: Generated Word Banner + RTL Word Prompt */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-stretch">
          <div className="md:col-span-7 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 sm:p-3.5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-3 min-w-0">
              <StoryIllustration
                id={currentWord.illustrationId}
                className="w-12 h-12 sm:w-14 sm:h-14 shrink-0"
              />
              <div className="min-w-0">
                <p className="text-[11px] sm:text-xs font-medium text-[#64748B] truncate">
                  Mot généré avec « {selectedLetter.nameFr} »
                </p>
                <p className="text-base sm:text-lg font-bold text-[#0F172A] truncate">
                  {currentWord.french}{' '}
                  <span className="text-xs sm:text-sm font-normal text-[#64748B]">
                    ({currentWord.translit})
                  </span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  speakArabicText(currentWord.arabicWord, {
                    enabled: progress.soundEnabled,
                    style: 'word',
                  })
                }
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <Volume2 className="w-4 h-4" />
                Écouter
              </button>
              {wordsForLetter.length > 1 && (
                <button
                  type="button"
                  onClick={handleGenerateNewWord}
                  title="Générer un nom aléatoire"
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#CBD5E1] hover:bg-[#EEF2F6] text-[#0F172A] text-xs sm:text-sm font-medium transition-colors whitespace-nowrap"
                >
                  <RefreshCw className="w-4 h-4 text-[#0284C7]" />
                  Mot aléatoire
                </button>
              )}
            </div>
          </div>

          {/* RTL Missing-Letter Word Prompt */}
          <div
            dir="rtl"
            className={`md:col-span-5 rounded-2xl border-2 px-4 py-2.5 flex items-center justify-center gap-2 flex-wrap transition-colors ${
              completed
                ? 'bg-[#ECFDF5] border-[#059669]'
                : 'bg-white border-[#CBD5E1]'
            }`}
          >
            {currentWord.beforeGap && (
              <span className="font-arabic text-3xl sm:text-4xl font-bold text-[#0F172A] leading-normal">
                {currentWord.beforeGap}
              </span>
            )}

            <span
              className={`min-w-[54px] h-13 sm:h-14 px-2.5 rounded-xl border-2 flex items-center justify-center font-arabic text-3xl sm:text-4xl font-bold transition-colors ${
                completed
                  ? 'bg-white border-[#059669] text-[#059669]'
                  : 'bg-[#E0F2FE]/60 border-dashed border-[#0284C7] text-[#0284C7]'
              }`}
              aria-label={
                completed
                  ? `Lettre ${selectedLetter.nameFr} complétée`
                  : `Emplacement de la lettre manquante ${selectedLetter.nameFr}`
              }
            >
              {completed ? selectedLetter.letter : <PenTool className="w-5 h-5" />}
            </span>

            {currentWord.afterGap && (
              <span className="font-arabic text-3xl sm:text-4xl font-bold text-[#0F172A] leading-normal">
                {currentWord.afterGap}
              </span>
            )}
          </div>
        </div>

        {/* Interactive Handwriting Slate (Never unmounted or cleared on drawer toggle) */}
        <div className="relative aspect-square w-full max-w-[min(420px,max(220px,calc(100dvh-320px)))] mx-auto rounded-2xl bg-[#F8FAFC] border-2 border-[#CBD5E1] overflow-hidden select-none touch-none">
          <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-[#CBD5E1] pointer-events-none" />
          <div className="absolute inset-y-0 left-1/2 border-l border-dashed border-[#E2E8F0] pointer-events-none" />

          {/* Optional Ghosted Letter & Guide Waypoints */}
          {showGuide && (
            <>
              <div
                className="absolute inset-0 flex items-center justify-center pointer-events-none select-none"
                aria-hidden="true"
              >
                <span className="font-arabic text-[180px] sm:text-[220px] leading-none text-[#CBD5E1]/55">
                  {selectedLetter.letter}
                </span>
              </div>

              <svg
                viewBox="0 0 100 100"
                className="absolute inset-0 w-full h-full pointer-events-none"
                aria-hidden="true"
              >
                {selectedLetter.tracePoints.length > 1 && (
                  <polyline
                    fill="none"
                    stroke="#94A3B8"
                    strokeWidth="1.2"
                    strokeDasharray="2 2"
                    points={selectedLetter.tracePoints.map((p) => `${p.x},${p.y}`).join(' ')}
                  />
                )}
                {allTargets.map((pt, i) => {
                  const isHit = hitWaypoints[i];
                  const isStart = i === 0;
                  return (
                    <circle
                      key={i}
                      cx={pt.x}
                      cy={pt.y}
                      r={isStart ? 3.5 : 2.5}
                      fill={isHit ? '#059669' : isStart ? '#D97706' : '#CBD5E1'}
                      stroke="#FFFFFF"
                      strokeWidth="0.9"
                    />
                  );
                })}
              </svg>
            </>
          )}

          <canvas
            ref={canvasRef}
            width={600}
            height={600}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="relative z-10 w-full h-full cursor-crosshair touch-none"
          />
        </div>

        {/* Inline Feedback / Completion Banner */}
        {feedbackHint && !completed && (
          <p className="text-xs sm:text-sm font-medium text-[#D97706] bg-[#FFFBEB] border border-[#FDE68A] rounded-xl px-3.5 py-2 text-center">
            {feedbackHint}
          </p>
        )}

        {completed && (
          <div className="p-3.5 rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-[#065F46] font-semibold text-xs sm:text-sm">
              <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0" />
              <span>
                Bravo ! Le mot{' '}
                <span className="font-arabic text-lg mx-1" dir="rtl">
                  {currentWord.arabicWord}
                </span>{' '}
                ({currentWord.french}) est complet ! (+3 étoiles)
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {wordsForLetter.length > 1 && (
                <button
                  type="button"
                  onClick={handleGenerateNewWord}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  Nouveau mot avec {selectedLetter.nameFr}
                </button>
              )}
              <button
                type="button"
                onClick={handleRandomLetter}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#A7F3D0] text-[#065F46] text-xs sm:text-sm font-semibold hover:bg-[#F0FDF4] transition-colors whitespace-nowrap"
              >
                Autre lettre
              </button>
            </div>
          </div>
        )}

        {/* Slate Controls + Direct Validate Button */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-[#E2E8F0]">
          <div className="flex items-center gap-2">
            {INK_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setInkHex(c.hex)}
                title={c.label}
                aria-label={c.label}
                className={`w-11 h-11 rounded-xl border-2 transition-transform ${
                  inkHex === c.hex ? 'border-[#0F172A] scale-110' : 'border-white'
                }`}
                style={{ backgroundColor: c.hex }}
              />
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowGuide((g) => !g)}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] hover:bg-[#EEF2F6] text-[#0F172A] text-xs sm:text-sm font-medium transition-colors whitespace-nowrap"
            >
              {showGuide ? (
                <>
                  <EyeOff className="w-4 h-4 text-[#475569]" />
                  Masquer modèle
                </>
              ) : (
                <>
                  <Eye className="w-4 h-4 text-[#0284C7]" />
                  Afficher modèle
                </>
              )}
            </button>
            <button
              type="button"
              onClick={playDemoStroke}
              disabled={isAnimatingDemo}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FFFBEB] hover:bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-xs sm:text-sm font-medium transition-colors whitespace-nowrap"
            >
              <Play className="w-4 h-4 text-[#D97706]" />
              Voir le tracé
            </button>
            <button
              type="button"
              onClick={clearSlate}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#EEF2F6] hover:bg-[#E2E8F0] text-[#0F172A] text-xs sm:text-sm font-medium transition-colors whitespace-nowrap"
            >
              <Eraser className="w-4 h-4" />
              Effacer
            </button>
            {!completed && (
              <button
                type="button"
                onClick={handleManualValidate}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs sm:text-sm font-bold transition-colors whitespace-nowrap"
              >
                <CheckCircle2 className="w-4 h-4" />
                Valider
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Visible Pull-Handle Tabs when Both Drawers are Collapsed */}
      {openDrawer === null && (
        <>
          <button
            type="button"
            onClick={() => toggleDrawer(lastDrawer)}
            onPointerDown={handleEdgePointerDown}
            onPointerUp={(e) => handleEdgePointerUp(e, 'open', lastDrawer)}
            aria-label="Déployer les options et la liste des lettres"
            className="hidden md:flex fixed right-0 top-1/2 -translate-y-1/2 z-30 min-h-[120px] px-2.5 py-3 rounded-l-2xl bg-white border border-r-0 border-[#CBD5E1] shadow-md hover:bg-[#F8FAFC] flex-col items-center justify-center gap-2 text-[#334155] touch-none"
          >
            <GripVertical className="w-4 h-4 text-[#0284C7]" />
            <span className="font-arabic text-lg font-bold text-[#B45309] leading-none">
              {selectedLetter.letter}
            </span>
          </button>

          <button
            type="button"
            onClick={() => toggleDrawer(lastDrawer)}
            onPointerDown={handleEdgePointerDown}
            onPointerUp={(e) => handleEdgePointerUp(e, 'open', lastDrawer)}
            aria-label="Déployer les options et la liste des lettres"
            className="md:hidden fixed bottom-2 left-1/2 -translate-x-1/2 z-30 min-h-[44px] px-5 py-2 rounded-full bg-white border border-[#CBD5E1] shadow-md flex items-center gap-2 text-xs font-bold text-[#0F172A] touch-none whitespace-nowrap"
          >
            <GripHorizontal className="w-4 h-4 text-[#0284C7]" />
            <span>Aide &amp; Alphabet</span>
          </button>
        </>
      )}

      {/* Light Backdrop when a Drawer is Open */}
      {openDrawer !== null && (
        <div
          aria-hidden="true"
          onClick={closeDrawer}
          className="fixed inset-0 z-40 bg-[#0F172A]/25 transition-opacity duration-200"
        />
      )}

      {/* Contextual Sliding Drawer */}
      <aside
        aria-label={activeDrawerTitle || 'Panneau contextuel'}
        aria-hidden={openDrawer === null}
        className={`fixed z-50 bg-white border-[#CBD5E1] shadow-2xl transition-transform duration-200 ease-out flex flex-col
          inset-x-0 bottom-0 max-h-[82dvh] rounded-t-3xl border-t
          md:inset-y-0 md:left-auto md:right-0 md:w-[420px] md:max-w-[90vw] md:max-h-none md:rounded-t-none md:rounded-l-3xl md:border-t-0 md:border-l
          ${
            openDrawer !== null
              ? 'translate-y-0 md:translate-x-0 pointer-events-auto'
              : 'translate-y-full md:translate-y-0 md:translate-x-full pointer-events-none'
          }`}
      >
        {/* Drawer Header with Swipe-to-Close */}
        <div
          onPointerDown={handleEdgePointerDown}
          onPointerUp={(e) => handleEdgePointerUp(e, 'close')}
          className="px-4 sm:px-5 pt-2.5 pb-3 border-b border-[#E2E8F0] shrink-0 touch-none"
        >
          <div className="md:hidden w-12 h-1.5 rounded-full bg-[#CBD5E1] mx-auto mb-2.5" />
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm sm:text-base font-bold text-[#0F172A] truncate">
              {activeDrawerTitle}
            </h2>
            <button
              type="button"
              onClick={closeDrawer}
              aria-label="Fermer le panneau"
              className="min-w-[44px] min-h-[44px] px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] hover:bg-[#EEF2F6] text-xs font-bold text-[#0F172A] inline-flex items-center justify-center gap-1.5 shrink-0"
            >
              <X className="w-4 h-4" />
              <span>Fermer</span>
            </button>
          </div>

          {/* Contextual Quick Tab Switcher inside Drawer */}
          <div className="grid grid-cols-2 gap-1.5 mt-2.5">
            <button
              type="button"
              onClick={() => toggleDrawer('mission')}
              className={`min-h-[40px] px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-colors truncate ${
                openDrawer === 'mission'
                  ? 'bg-[#E0F2FE] border-[#0284C7] text-[#0369A1]'
                  : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Alphabet à dessiner
            </button>
            <button
              type="button"
              onClick={() => toggleDrawer('letters')}
              className={`min-h-[40px] px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-colors truncate ${
                openDrawer === 'letters'
                  ? 'bg-[#E0F2FE] border-[#0284C7] text-[#0369A1]'
                  : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              28 lettres ({selectedLetter.order}/28)
            </button>
          </div>
        </div>

        {/* Drawer Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
          {openDrawer === 'mission' && (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-[#64748B] mb-0.5">
                    Alphabet manquant à dessiner · Son [{selectedLetter.phonetic}]
                  </p>
                  <h3 className="text-2xl font-bold text-[#0F172A]">
                    {selectedLetter.nameFr} ({selectedLetter.letter})
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    speakArabicText(selectedLetter.arabicName, {
                      enabled: progress.soundEnabled,
                      style: 'letter',
                    })
                  }
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EEF2F6] hover:bg-[#E2E8F0] text-xs sm:text-sm font-semibold text-[#0F172A] whitespace-nowrap"
                >
                  <Volume2 className="w-4 h-4 text-[#0284C7]" />
                  Son lettre
                </button>
              </div>

              <p className="text-sm text-[#475569] leading-relaxed bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-3.5">
                {selectedLetter.tipFr}
              </p>

              {showGuide && (
                <div>
                  <div className="flex items-center justify-between text-xs font-semibold text-[#334155] mb-1.5 tabular-nums">
                    <span>Précision du tracé</span>
                    <span>{percentDone}%</span>
                  </div>
                  <div className="w-full h-2.5 bg-[#E2E8F0] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#059669] transition-transform duration-150 origin-left"
                      style={{ transform: `scaleX(${percentDone / 100})` }}
                    />
                  </div>
                </div>
              )}

              {!completed && (
                <div className="space-y-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      handleManualValidate();
                      closeDrawer();
                    }}
                    className="w-full min-h-[46px] py-2.5 px-4 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-bold transition-colors"
                  >
                    Valider mon dessin pour compléter le mot
                  </button>
                  <p className="text-xs text-[#64748B] flex items-center gap-1.5">
                    <Star className="w-4 h-4 text-[#D97706] shrink-0" />
                    Dessine « {selectedLetter.nameFr} » à la main sur l’ardoise pour gagner +3 étoiles !
                  </p>
                </div>
              )}
            </div>
          )}

          {openDrawer === 'letters' && (
            <div className="space-y-3">
              <p className="text-xs text-[#64748B]">
                Touche une lettre pour charger immédiatement un nouveau mot sur l’ardoise :
              </p>
              <div className="grid grid-cols-4 min-[520px]:grid-cols-7 gap-2" dir="rtl">
                {ARABIC_LETTERS.map((item) => {
                  const isActive = item.id === selectedLetter.id;
                  const isMastered = progress.masteredLetterIds.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleChooseLetter(item)}
                      title={item.nameFr}
                      className={`min-h-[58px] rounded-xl border-2 p-1.5 flex flex-col items-center justify-center gap-0.5 transition-colors active:scale-95 ${
                        isActive
                          ? 'bg-[#0284C7] text-white border-[#0369A1]'
                          : isMastered
                          ? 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0] hover:border-[#059669]'
                          : 'bg-[#F8FAFC] text-[#0F172A] border-[#E2E8F0] hover:bg-[#EEF2F6]'
                      }`}
                    >
                      <span className="font-arabic text-2xl leading-none">{item.letter}</span>
                      <span
                        className={`text-[10px] font-semibold truncate max-w-full ${
                          isActive ? 'text-white/95' : 'text-[#64748B]'
                        }`}
                      >
                        {item.nameFr}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Drawer Bottom Close Bar */}
        <div className="px-4 sm:px-5 py-3 border-t border-[#E2E8F0] bg-[#F8FAFC] shrink-0">
          <button
            type="button"
            onClick={closeDrawer}
            className="w-full min-h-[46px] rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-sm font-bold transition-colors"
          >
            Revenir à l’ardoise
          </button>
        </div>
      </aside>
    </section>
  );
};

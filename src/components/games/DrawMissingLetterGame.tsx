import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eraser,
  Eye,
  EyeOff,
  Grid2x2,
  PenTool,
  Play,
  RefreshCw,
  Shuffle,
  Star,
  Volume2,
} from 'lucide-react';
import { ARABIC_LETTERS, ArabicLetter } from '../../data/arabicCurriculum';
import { getWordsForLetter, SlateWordItem } from '../../data/wordSlateBank';
import { useProgress } from '../../context/ProgressContext';
import { playSoundEffect, speakArabicText } from '../../utils/soundEngine';
import { StoryIllustration } from '../StoryIllustration';

type SlatePhase = 'PICK_LETTER' | 'DRAW_WORD';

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

  const hitCount = hitWaypoints.filter(Boolean).length;
  const percentDone =
    allTargets.length > 0 ? Math.min(100, Math.round((hitCount / allTargets.length) * 100)) : 0;

  if (phase === 'PICK_LETTER') {
    return (
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] py-2 px-3 rounded-lg hover:bg-[#EEF2F6] transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            Retour aux mini-jeux
          </button>

          {wordsSolvedCount > 0 && (
            <span className="text-sm font-medium text-[#059669] tabular-nums">
              {wordsSolvedCount} mot{wordsSolvedCount > 1 ? 's' : ''} complété{wordsSolvedCount > 1 ? 's' : ''}
            </span>
          )}
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-[#0284C7] mb-1">
                Mini-jeu 06 · Écriture &amp; vocabulaire sur ardoise
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold text-[#0F172A] mb-2">
                L’Ardoise des Mots
              </h1>
              <p className="text-[#475569] max-w-2xl">
                Choisis une lettre arabe ci-dessous : un mot contenant cette lettre apparaîtra sur l’ardoise avec un trou à compléter en dessinant la lettre à la main !
              </p>
            </div>

            <button
              onClick={handleRandomLetter}
              className="inline-flex items-center gap-2 px-5 py-3 bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <Shuffle className="w-4 h-4" />
              Lettre au hasard
            </button>
          </div>

          {/* 28 Arabic Letters Chooser (RTL) */}
          <div className="grid grid-cols-4 sm:grid-cols-7 gap-2.5 sm:gap-3" dir="rtl">
            {ARABIC_LETTERS.map((item) => {
              const isMastered = progress.masteredLetterIds.includes(item.id);
              const count = getWordsForLetter(item.id).length;
              return (
                <button
                  key={item.id}
                  onClick={() => handleChooseLetter(item)}
                  className={`min-h-[96px] rounded-2xl border p-3 flex flex-col items-center justify-between transition-colors active:scale-95 ${
                    isMastered
                      ? 'bg-[#ECFDF5] border-[#A7F3D0] hover:border-[#059669] text-[#065F46]'
                      : 'bg-[#F8FAFC] border-[#E2E8F0] hover:border-[#0284C7] hover:bg-white text-[#0F172A]'
                  }`}
                >
                  <div className="w-full flex items-center justify-between text-[11px] font-medium text-[#64748B]">
                    <span>{item.order}</span>
                    {isMastered && <CheckCircle2 className="w-3.5 h-3.5 text-[#059669]" />}
                  </div>

                  <span className="font-arabic text-3xl sm:text-4xl leading-none my-1">
                    {item.letter}
                  </span>

                  <span className="text-xs font-semibold truncate max-w-full">
                    {item.nameFr} · {count} mots
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6 pb-4 border-b border-[#E2E8F0]">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] py-2 px-3 rounded-lg hover:bg-[#EEF2F6] transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            Mini-jeux
          </button>
          <button
            onClick={() => setPhase('PICK_LETTER')}
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#0284C7] hover:text-[#0369A1] py-2 px-3 rounded-lg bg-[#E0F2FE]/60 hover:bg-[#E0F2FE] transition-colors whitespace-nowrap"
          >
            <Grid2x2 className="w-4 h-4" />
            Choisir un autre alphabet
          </button>
        </div>

        <div className="flex items-center gap-3 text-sm font-medium text-[#334155] tabular-nums">
          <span>
            Lettre choisie : {selectedLetter.nameFr} ({selectedLetter.letter})
          </span>
          <span aria-hidden="true">·</span>
          <span>Mots réussis : {wordsSolvedCount}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Generated Word + Drawing Slate */}
        <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-2xl p-5 sm:p-7 space-y-5">
          {/* Word with Missing Letter Banner */}
          <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <StoryIllustration
                id={currentWord.illustrationId}
                className="w-16 h-16 shrink-0"
              />
              <div>
                <p className="text-xs font-medium text-[#64748B] mb-0.5">
                  Mot généré avec « {selectedLetter.nameFr} »
                </p>
                <p className="text-lg font-bold text-[#0F172A]">
                  {currentWord.french}{' '}
                  <span className="text-sm font-normal text-[#64748B]">
                    ({currentWord.translit})
                  </span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() =>
                  speakArabicText(currentWord.arabicWord, {
                    enabled: progress.soundEnabled,
                    style: 'word',
                  })
                }
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <Volume2 className="w-4 h-4" />
                Écouter le mot
              </button>
              {wordsForLetter.length > 1 && (
                <button
                  onClick={handleGenerateNewWord}
                  title="Générer un nom aléatoire"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-[#CBD5E1] hover:bg-[#EEF2F6] text-[#0F172A] text-sm font-medium transition-colors whitespace-nowrap"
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
            className={`rounded-2xl border-2 px-5 py-4 flex items-center justify-center gap-2.5 flex-wrap transition-colors ${
              completed
                ? 'bg-[#ECFDF5] border-[#059669]'
                : 'bg-white border-[#CBD5E1]'
            }`}
          >
            {currentWord.beforeGap && (
              <span className="font-arabic text-4xl sm:text-5xl font-bold text-[#0F172A] leading-normal">
                {currentWord.beforeGap}
              </span>
            )}

            <span
              className={`min-w-[64px] h-16 px-3 rounded-xl border-2 flex items-center justify-center font-arabic text-4xl sm:text-5xl font-bold transition-colors ${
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
              {completed ? selectedLetter.letter : <PenTool className="w-6 h-6" />}
            </span>

            {currentWord.afterGap && (
              <span className="font-arabic text-4xl sm:text-5xl font-bold text-[#0F172A] leading-normal">
                {currentWord.afterGap}
              </span>
            )}
          </div>

          {/* Interactive Handwriting Slate */}
          <div className="relative aspect-square max-w-[400px] mx-auto rounded-2xl bg-[#F8FAFC] border-2 border-[#CBD5E1] overflow-hidden select-none touch-none">
            <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-[#CBD5E1] pointer-events-none" />
            <div className="absolute inset-y-0 left-1/2 border-l border-dashed border-[#E2E8F0] pointer-events-none" />

            {/* Optional Ghosted Letter & Guide Waypoints */}
            {showGuide && (
              <>
                <div
                  className="absolute inset-0 flex items-center justify-center pointer-events-none select-none"
                  aria-hidden="true"
                >
                  <span className="font-arabic text-[190px] sm:text-[220px] leading-none text-[#CBD5E1]/55">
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

          {/* Slate Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E2E8F0]">
            <div className="flex items-center gap-2">
              {INK_COLORS.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setInkHex(c.hex)}
                  title={c.label}
                  aria-label={c.label}
                  className={`w-9 h-9 rounded-xl border-2 transition-transform ${
                    inkHex === c.hex ? 'border-[#0F172A] scale-110' : 'border-white'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setShowGuide((g) => !g)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] hover:bg-[#EEF2F6] text-[#0F172A] text-sm font-medium transition-colors whitespace-nowrap"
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
                onClick={playDemoStroke}
                disabled={isAnimatingDemo}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#FFFBEB] hover:bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-sm font-medium transition-colors whitespace-nowrap"
              >
                <Play className="w-4 h-4 text-[#D97706]" />
                Voir le tracé
              </button>
              <button
                onClick={clearSlate}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#EEF2F6] hover:bg-[#E2E8F0] text-[#0F172A] text-sm font-medium transition-colors whitespace-nowrap"
              >
                <Eraser className="w-4 h-4" />
                Effacer
              </button>
            </div>
          </div>
        </div>

        {/* Right: Mission, Progress & Quick Letter Switch */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-[#64748B] mb-1">
                  Alphabet manquant à dessiner · Son [{selectedLetter.phonetic}]
                </p>
                <h2 className="text-2xl font-bold text-[#0F172A]">
                  {selectedLetter.nameFr} ({selectedLetter.letter})
                </h2>
              </div>

              <button
                onClick={() =>
                  speakArabicText(selectedLetter.arabicName, {
                    enabled: progress.soundEnabled,
                    style: 'letter',
                  })
                }
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#EEF2F6] hover:bg-[#E2E8F0] text-sm font-semibold text-[#0F172A] whitespace-nowrap"
              >
                <Volume2 className="w-4 h-4 text-[#0284C7]" />
                Son lettre
              </button>
            </div>

            <p className="text-sm text-[#475569] leading-relaxed">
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

            {feedbackHint && !completed && (
              <p className="text-xs font-medium text-[#D97706] bg-[#FFFBEB] border border-[#FDE68A] rounded-xl px-3.5 py-2.5">
                {feedbackHint}
              </p>
            )}

            {completed ? (
              <div className="p-4 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] space-y-3">
                <div className="flex items-center gap-2 text-[#065F46] font-semibold text-sm">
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
                      onClick={handleGenerateNewWord}
                      className="px-4 py-2.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-sm font-semibold transition-colors whitespace-nowrap"
                    >
                      Nouveau mot avec {selectedLetter.nameFr}
                    </button>
                  )}
                  <button
                    onClick={handleRandomLetter}
                    className="px-4 py-2.5 rounded-xl bg-white border border-[#A7F3D0] text-[#065F46] text-sm font-semibold hover:bg-[#F0FDF4] transition-colors whitespace-nowrap"
                  >
                    Autre lettre
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <button
                  onClick={handleManualValidate}
                  className="w-full py-3 px-4 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold transition-colors whitespace-nowrap"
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

          {/* Quick 28-Letter Switcher */}
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
            <h3 className="text-sm font-semibold text-[#0F172A] mb-3">
              Changer d’alphabet rapidement
            </h3>
            <div className="grid grid-cols-7 gap-1.5" dir="rtl">
              {ARABIC_LETTERS.map((item) => {
                const isActive = item.id === selectedLetter.id;
                const isMastered = progress.masteredLetterIds.includes(item.id);
                return (
                  <button
                    key={item.id}
                    onClick={() => handleChooseLetter(item)}
                    title={item.nameFr}
                    className={`h-11 rounded-lg border text-lg font-arabic flex items-center justify-center transition-colors ${
                      isActive
                        ? 'bg-[#0284C7] text-white border-[#0284C7]'
                        : isMastered
                        ? 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0] hover:border-[#059669]'
                        : 'bg-[#F8FAFC] text-[#0F172A] border-[#E2E8F0] hover:bg-[#EEF2F6]'
                    }`}
                  >
                    {item.letter}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

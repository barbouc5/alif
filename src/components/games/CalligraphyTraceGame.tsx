import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Eraser,
  Play,
  Star,
  Volume2,
} from 'lucide-react';
import { ARABIC_LETTERS, ArabicLetter } from '../../data/arabicCurriculum';
import { useProgress } from '../../context/ProgressContext';
import { playSoundEffect, playVoiceCue, speakArabicText } from '../../utils/soundEngine';
import { SafeImage } from '../SafeImage';

type GamePhase = 'INTRO' | 'PLAYING';

interface CalligraphyTraceGameProps {
  initialLetterId?: string;
  onBack: () => void;
}

const INK_COLORS = [
  { id: 'cobalt', label: 'Bleu Cobalt', hex: '#0284C7' },
  { id: 'amber', label: 'Or Solaire', hex: '#D97706' },
  { id: 'emerald', label: 'Émeraude', hex: '#059669' },
];

export const CalligraphyTraceGame: React.FC<CalligraphyTraceGameProps> = ({
  initialLetterId,
  onBack,
}) => {
  const { progress, awardStars, markLetterMastered, incrementGamesPlayed } = useProgress();
  const [phase, setPhase] = useState<GamePhase>(initialLetterId ? 'PLAYING' : 'INTRO');

  const initialIdx = Math.max(
    0,
    ARABIC_LETTERS.findIndex((l) => l.id === initialLetterId)
  );
  const [letterIdx, setLetterIdx] = useState(initialIdx);
  const [inkHex, setInkHex] = useState(INK_COLORS[0].hex);
  const [hitWaypoints, setHitWaypoints] = useState<boolean[]>([]);
  const [completed, setCompleted] = useState(false);
  const [isAnimatingDemo, setIsAnimatingDemo] = useState(false);
  const [showLetterPicker, setShowLetterPicker] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const demoTimerRef = useRef<number | null>(null);

  const currentLetter: ArabicLetter = ARABIC_LETTERS[letterIdx] || ARABIC_LETTERS[0];

  const allTargets = [
    ...currentLetter.tracePoints,
    ...(currentLetter.traceDots || []),
  ];

  const clearSlate = useCallback(() => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
    setHitWaypoints(new Array(allTargets.length).fill(false));
    setCompleted(false);
    isDrawingRef.current = false;
    lastPointRef.current = null;
  }, [allTargets.length]);

  useEffect(() => {
    clearSlate();
  }, [letterIdx, clearSlate]);

  useEffect(() => {
    return () => {
      if (demoTimerRef.current) window.clearInterval(demoTimerRef.current);
    };
  }, []);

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
    setHitWaypoints((prev) => {
      let changed = false;
      const next = prev.map((alreadyHit, i) => {
        if (alreadyHit) return true;
        const pt = allTargets[i];
        if (!pt) return false;
        const dist = Math.hypot(normX - pt.x, normY - pt.y);
        if (dist <= 13) {
          changed = true;
          return true;
        }
        return false;
      });

      if (changed) {
        const hitCount = next.filter(Boolean).length;
        const threshold = Math.max(1, Math.ceil(allTargets.length * 0.75));
        if (!completed && hitCount >= threshold) {
          setCompleted(true);
          playSoundEffect('success', progress.soundEnabled);
          speakArabicText(currentLetter.arabicName, {
            enabled: progress.soundEnabled,
            style: 'letter',
            onEnd: () => {
              playVoiceCue('enc_bravo_1', { enabled: progress.soundEnabled });
            },
          });
          awardStars(3, `Tracé réussi pour ${currentLetter.nameFr} !`);
          markLetterMastered(currentLetter.id);
          incrementGamesPlayed();
        }
      }
      return changed ? next : prev;
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const coords = getRelativeCoords(e);
    if (!coords) return;
    isDrawingRef.current = true;
    lastPointRef.current = { x: coords.px, y: coords.py };

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (ctx) {
      ctx.fillStyle = inkHex;
      ctx.beginPath();
      ctx.arc(coords.px, coords.py, 10, 0, Math.PI * 2);
      ctx.fill();
    }
    checkWaypoints(coords.normX, coords.normY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const coords = getRelativeCoords(e);
    if (!coords) return;

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (ctx && lastPointRef.current) {
      ctx.strokeStyle = inkHex;
      ctx.lineWidth = 20;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
      ctx.lineTo(coords.px, coords.py);
      ctx.stroke();
    }

    lastPointRef.current = { x: coords.px, y: coords.py };
    checkWaypoints(coords.normX, coords.normY);
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
    lastPointRef.current = null;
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

    const pts = currentLetter.tracePoints;
    let step = 0;

    demoTimerRef.current = window.setInterval(() => {
      if (step >= pts.length - 1) {
        // Draw dots at the end if any
        if (currentLetter.traceDots) {
          currentLetter.traceDots.forEach((d) => {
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

  if (phase === 'INTRO') {
    return (
      <section className="max-w-5xl mx-auto px-3 sm:px-6 py-4 sm:py-6">
        <button
          onClick={onBack}
          className="min-h-[44px] inline-flex items-center gap-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] mb-3 sm:mb-4 py-2 px-3 rounded-lg hover:bg-[#EEF2F6] transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          Retour aux mini-jeux
        </button>

        <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-5 bg-[#EEF2F6]">
            <SafeImage
              src="/src/assets/images/game_calligraphy_trace_1796453063879.jpg"
              alt="Ardoise tactile pour tracer les lettres arabes"
              className="w-full h-40 sm:h-48 lg:h-full object-cover"
              fallbackLabel="L'Ardoise Magique"
            />
          </div>
          <div className="lg:col-span-7 p-4 sm:p-6 lg:p-8 flex flex-col justify-between gap-4">
            <div>
              <p className="text-xs sm:text-sm font-medium text-[#0284C7] mb-1">
                Mini-jeu 03 · Calligraphie guidée
              </p>
              <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-[#0F172A] mb-2">
                L’Ardoise Magique
              </h1>
              <p className="text-xs sm:text-sm text-[#475569] leading-relaxed mb-4">
                Suis les points lumineux du doigt ou à la souris pour dessiner chaque lettre arabe avec grâce. Tu peux regarder la démonstration animée avant d’essayer, et changer de couleur d’encre !
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E2E8F0]">
              <div className="text-xs sm:text-sm text-[#64748B]">
                28 lettres guidées · +3 étoiles par lettre tracée
              </div>
              <button
                onClick={() => {
                  playSoundEffect('pop', progress.soundEnabled);
                  playVoiceCue('cue_trace_letter', { enabled: progress.soundEnabled });
                  setPhase('PLAYING');
                }}
                className="min-h-[44px] px-5 py-2.5 bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold rounded-xl transition-colors whitespace-nowrap"
              >
                Ouvrir l’ardoise
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const hitCount = hitWaypoints.filter(Boolean).length;
  const percentDone =
    allTargets.length > 0 ? Math.min(100, Math.round((hitCount / allTargets.length) * 100)) : 0;

  return (
    <section className="max-w-5xl mx-auto px-3 sm:px-6 py-3 sm:py-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3 sm:mb-4 pb-3 border-b border-[#E2E8F0]">
        <button
          onClick={onBack}
          className="min-h-[44px] inline-flex items-center gap-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] py-2 px-3 rounded-lg hover:bg-[#EEF2F6] transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          Retour aux mini-jeux
        </button>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setLetterIdx((i) => (i - 1 + ARABIC_LETTERS.length) % ARABIC_LETTERS.length)}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-white border border-[#E2E8F0] hover:bg-[#EEF2F6] text-[#0F172A]"
            aria-label="Lettre précédente"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <span className="text-xs sm:text-sm font-semibold text-[#0F172A] tabular-nums px-1.5">
            Lettre {currentLetter.order} / 28 · {currentLetter.nameFr}
          </span>
          <button
            onClick={() => setLetterIdx((i) => (i + 1) % ARABIC_LETTERS.length)}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-white border border-[#E2E8F0] hover:bg-[#EEF2F6] text-[#0F172A]"
            aria-label="Lettre suivante"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
        {/* Interactive Canvas Slate */}
        <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-2xl p-3 sm:p-5">
          <div className="relative aspect-square w-full max-w-[min(420px,max(230px,calc(100dvh-230px)))] mx-auto rounded-2xl bg-[#F8FAFC] border-2 border-[#CBD5E1] overflow-hidden select-none touch-none">
            {/* Baseline writing guides */}
            <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-[#CBD5E1] pointer-events-none" />
            <div className="absolute inset-y-0 left-1/2 border-l border-dashed border-[#E2E8F0] pointer-events-none" />

            {/* Ghosted Letter Shape */}
            <div
              className="absolute inset-0 flex items-center justify-center pointer-events-none select-none"
              aria-hidden="true"
            >
              <span className="font-arabic text-[210px] sm:text-[240px] leading-none text-[#CBD5E1]/55">
                {currentLetter.letter}
              </span>
            </div>

            {/* Interactive Guide Waypoints */}
            <svg
              viewBox="0 0 100 100"
              className="absolute inset-0 w-full h-full pointer-events-none"
              aria-hidden="true"
            >
              {currentLetter.tracePoints.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#94A3B8"
                  strokeWidth="1.2"
                  strokeDasharray="2 2"
                  points={currentLetter.tracePoints.map((p) => `${p.x},${p.y}`).join(' ')}
                />
              )}
              {allTargets.map((pt, i) => {
                const isHit = hitWaypoints[i];
                const isStart = i === 0;
                return (
                  <g key={i}>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isStart ? 3.5 : 2.5}
                      fill={isHit ? '#059669' : isStart ? '#D97706' : '#CBD5E1'}
                      stroke="#FFFFFF"
                      strokeWidth="0.9"
                    />
                  </g>
                );
              })}
            </svg>

            {/* Drawing Canvas */}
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

          {/* Slate Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 mt-3.5 pt-3 border-t border-[#E2E8F0]">
            <div className="flex items-center gap-2">
              {INK_COLORS.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setInkHex(c.hex)}
                  title={c.label}
                  aria-label={c.label}
                  className={`w-10 h-10 rounded-xl border-2 transition-transform ${
                    inkHex === c.hex ? 'border-[#0F172A] scale-110' : 'border-white'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={playDemoStroke}
                disabled={isAnimatingDemo}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FFFBEB] hover:bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-xs sm:text-sm font-medium transition-colors whitespace-nowrap"
              >
                <Play className="w-4 h-4 text-[#D97706]" />
                Voir le tracé
              </button>
              <button
                onClick={clearSlate}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#EEF2F6] hover:bg-[#E2E8F0] text-[#0F172A] text-xs sm:text-sm font-medium transition-colors whitespace-nowrap"
              >
                <Eraser className="w-4 h-4" />
                Effacer
              </button>
            </div>
          </div>
        </div>

        {/* Right Concept & Progress Deck */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3 mb-3">
              <div>
                <p className="text-xs font-medium text-[#64748B] mb-0.5">
                  Lettre à tracer · Son [{currentLetter.phonetic}]
                </p>
                <h2 className="text-xl sm:text-2xl font-bold text-[#0F172A]">
                  {currentLetter.nameFr}
                </h2>
              </div>
              <button
                onClick={() =>
                  speakArabicText(currentLetter.arabicName, {
                    enabled: progress.soundEnabled,
                    style: 'letter',
                  })
                }
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EEF2F6] hover:bg-[#E2E8F0] text-xs sm:text-sm font-semibold text-[#0F172A] whitespace-nowrap"
              >
                <Volume2 className="w-4 h-4 text-[#0284C7]" />
                Écouter
              </button>
            </div>

            <p className="text-xs sm:text-sm text-[#475569] leading-relaxed mb-4">
              {currentLetter.tipFr}
            </p>

            <div className="mb-3">
              <div className="flex items-center justify-between text-xs font-semibold text-[#334155] mb-1.5 tabular-nums">
                <span>Points suivis sur le guide</span>
                <span>{percentDone}%</span>
              </div>
              <div className="w-full h-2.5 bg-[#E2E8F0] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#059669] transition-transform duration-150 origin-left"
                  style={{ transform: `scaleX(${percentDone / 100})` }}
                />
              </div>
            </div>

            {completed ? (
              <div className="p-3.5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] space-y-2.5">
                <div className="flex items-center gap-2 text-[#065F46] font-semibold text-xs sm:text-sm">
                  <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0" />
                  <span>Superbe calligraphie ! Tu as gagné 3 étoiles.</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => setLetterIdx((i) => (i + 1) % ARABIC_LETTERS.length)}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
                  >
                    Lettre suivante
                  </button>
                  <button
                    onClick={clearSlate}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#A7F3D0] text-[#065F46] text-xs sm:text-sm font-semibold hover:bg-[#F0FDF4] transition-colors whitespace-nowrap"
                  >
                    Tracer encore
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#64748B] flex items-center gap-1.5">
                <Star className="w-4 h-4 text-[#D97706] shrink-0" />
                Commence par le point doré et trace la forme jusqu’à 75% !
              </p>
            )}
          </div>

          {/* Collapsible Quick Letter Picker */}
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-5">
            <button
              type="button"
              onClick={() => setShowLetterPicker((v) => !v)}
              aria-expanded={showLetterPicker}
              className="w-full min-h-[40px] flex items-center justify-between gap-2 text-sm font-semibold text-[#0F172A]"
            >
              <span>Choisir une autre lettre ({currentLetter.order}/28)</span>
              {showLetterPicker ? (
                <ChevronUp className="w-4 h-4 text-[#64748B]" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#64748B]" />
              )}
            </button>

            {showLetterPicker && (
              <div className="grid grid-cols-7 gap-1.5 mt-3" dir="rtl">
                {ARABIC_LETTERS.map((item, i) => {
                  const isActive = i === letterIdx;
                  const isMastered = progress.masteredLetterIds.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      onClick={() => setLetterIdx(i)}
                      className={`h-10 sm:h-11 rounded-lg border text-lg font-arabic flex items-center justify-center transition-colors ${
                        isActive
                          ? 'bg-[#0284C7] text-white border-[#0284C7]'
                          : isMastered
                          ? 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0] hover:border-[#059669]'
                          : 'bg-[#F8FAFC] text-[#0F172A] border-[#E2E8F0] hover:bg-[#EEF2F6]'
                      }`}
                      title={item.nameFr}
                    >
                      {item.letter}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

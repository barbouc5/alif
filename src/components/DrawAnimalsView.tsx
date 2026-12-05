import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eraser,
  PenTool,
  RefreshCw,
  Star,
  Trash2,
  Undo2,
  Volume2,
} from 'lucide-react';
import { ARABIC_LETTERS, ArabicLetter } from '../data/arabicCurriculum';
import {
  ANIMAL_SHAPES,
  AnimalTemplate,
  getAnimalsForLetter,
} from '../data/animalDrawingBank';
import { useProgress } from '../context/ProgressContext';
import { playSoundEffect, speakArabicText } from '../utils/soundEngine';

interface Point {
  x: number;
  y: number;
}

interface DrawingStroke {
  mode: 'pen' | 'eraser';
  color: string;
  width: number;
  points: Point[];
}

const CANVAS_WIDTH = 840;
const CANVAS_HEIGHT = 1188; // Exact 210:297 A4 portrait ratio

const COLOR_PALETTE = [
  { id: 'ink', label: 'Noir', hex: '#0F172A' },
  { id: 'blue', label: 'Bleu', hex: '#0284C7' },
  { id: 'red', label: 'Rouge', hex: '#DC2626' },
  { id: 'green', label: 'Vert', hex: '#059669' },
  { id: 'amber', label: 'Jaune', hex: '#D97706' },
  { id: 'orange', label: 'Orange', hex: '#EA580C' },
  { id: 'purple', label: 'Violet', hex: '#7C3AED' },
  { id: 'pink', label: 'Rose', hex: '#DB2777' },
];

const BRUSH_SIZES = [
  { id: 'thin', label: 'Fin', size: 6, dotPx: 6 },
  { id: 'medium', label: 'Moyen', size: 14, dotPx: 11 },
  { id: 'thick', label: 'Épais', size: 24, dotPx: 16 },
];

const ARABIC_DIACRITIC_REGEX = /[\u064B-\u065F\u0670]/;

function splitArabicClusters(word: string): string[] {
  const clusters: string[] = [];
  for (const ch of word) {
    if (ARABIC_DIACRITIC_REGEX.test(ch) && clusters.length > 0) {
      clusters[clusters.length - 1] += ch;
    } else {
      clusters.push(ch);
    }
  }
  return clusters;
}

function drawStrokeOnContext(ctx: CanvasRenderingContext2D, stroke: DrawingStroke) {
  if (stroke.points.length === 0) return;

  ctx.save();
  if (stroke.mode === 'eraser') {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.strokeStyle = 'rgba(0,0,0,1)';
    ctx.fillStyle = 'rgba(0,0,0,1)';
  } else {
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = stroke.color;
    ctx.fillStyle = stroke.color;
  }

  ctx.lineWidth = stroke.width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (stroke.points.length === 1) {
    const pt = stroke.points[0];
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, stroke.width / 2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
    for (let i = 1; i < stroke.points.length; i++) {
      ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

export const DrawAnimalsView: React.FC = () => {
  const { progress, awardStars, markLetterMastered, incrementGamesPlayed } = useProgress();

  const [letterIdx, setLetterIdx] = useState(0);
  const [animalIdx, setAnimalIdx] = useState(0);

  const [toolMode, setToolMode] = useState<'pen' | 'eraser'>('pen');
  const [activeColor, setActiveColor] = useState<string>(COLOR_PALETTE[1].hex);
  const [brushSize, setBrushSize] = useState<number>(BRUSH_SIZES[1].size);
  const [strokes, setStrokes] = useState<DrawingStroke[]>([]);
  const [finishedRewarded, setFinishedRewarded] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeStrokeRef = useRef<DrawingStroke | null>(null);
  const isDrawingRef = useRef(false);

  const selectedLetter: ArabicLetter = ARABIC_LETTERS[letterIdx] || ARABIC_LETTERS[0];
  const animalsForLetter: AnimalTemplate[] = useMemo(
    () => getAnimalsForLetter(selectedLetter.id),
    [selectedLetter.id]
  );
  const currentAnimal: AnimalTemplate =
    animalsForLetter[animalIdx % animalsForLetter.length] || animalsForLetter[0];
  const shapeGeometry = ANIMAL_SHAPES[currentAnimal.shape];

  const redrawAllStrokes = useCallback((allStrokes: DrawingStroke[]) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const s of allStrokes) {
      drawStrokeOnContext(ctx, s);
    }
  }, []);

  useEffect(() => {
    redrawAllStrokes(strokes);
  }, [strokes, redrawAllStrokes]);

  const handleClearSheet = useCallback(() => {
    setStrokes([]);
    setFinishedRewarded(false);
    activeStrokeRef.current = null;
    isDrawingRef.current = false;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }, []);

  const announceLetterAndAnimal = useCallback(
    (letter: ArabicLetter, animal: AnimalTemplate) => {
      speakArabicText(letter.arabicName, {
        enabled: progress.soundEnabled,
        style: 'letter',
        onEnd: () => {
          speakArabicText(animal.arabicWord, {
            enabled: progress.soundEnabled,
            style: 'word',
          });
        },
      });
    },
    [progress.soundEnabled]
  );

  const selectLetterByIndex = (nextIdx: number) => {
    const normalized = (nextIdx + ARABIC_LETTERS.length) % ARABIC_LETTERS.length;
    const nextLetter = ARABIC_LETTERS[normalized];
    const nextAnimals = getAnimalsForLetter(nextLetter.id);
    setLetterIdx(normalized);
    setAnimalIdx(0);
    handleClearSheet();
    if (nextAnimals[0]) {
      announceLetterAndAnimal(nextLetter, nextAnimals[0]);
    }
  };

  const handleNextAnimal = () => {
    if (animalsForLetter.length <= 1) {
      speakArabicText(currentAnimal.arabicWord, {
        enabled: progress.soundEnabled,
        style: 'word',
      });
      return;
    }
    const nextIdx = (animalIdx + 1) % animalsForLetter.length;
    const nextAnimal = animalsForLetter[nextIdx];
    setAnimalIdx(nextIdx);
    handleClearSheet();
    speakArabicText(nextAnimal.arabicWord, {
      enabled: progress.soundEnabled,
      style: 'word',
    });
  };

  const handleUndo = () => {
    if (strokes.length === 0) return;
    playSoundEffect('pop', progress.soundEnabled);
    setStrokes((prev) => prev.slice(0, -1));
  };

  const handleFinishDrawing = () => {
    if (strokes.length === 0 || finishedRewarded) return;
    setFinishedRewarded(true);
    playSoundEffect('success', progress.soundEnabled);
    speakArabicText(currentAnimal.arabicWord, {
      enabled: progress.soundEnabled,
      style: 'word',
    });
    awardStars(2, `Super dessin : ${currentAnimal.french} !`);
    markLetterMastered(selectedLetter.id);
    incrementGamesPlayed();
  };

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>): Point | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getCanvasPoint(e);
    if (!pt) return;

    isDrawingRef.current = true;
    const effectiveWidth = toolMode === 'eraser' ? Math.max(24, brushSize * 2) : brushSize;
    const stroke: DrawingStroke = {
      mode: toolMode,
      color: activeColor,
      width: effectiveWidth,
      points: [pt],
    };
    activeStrokeRef.current = stroke;

    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) {
      drawStrokeOnContext(ctx, stroke);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !activeStrokeRef.current) return;
    const pt = getCanvasPoint(e);
    if (!pt) return;

    const stroke = activeStrokeRef.current;
    const prevPt = stroke.points[stroke.points.length - 1];
    stroke.points.push(pt);

    const ctx = canvasRef.current?.getContext('2d');
    if (ctx && prevPt) {
      drawStrokeOnContext(ctx, {
        mode: stroke.mode,
        color: stroke.color,
        width: stroke.width,
        points: [prevPt, pt],
      });
    }
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current || !activeStrokeRef.current) return;
    const completedStroke = activeStrokeRef.current;
    activeStrokeRef.current = null;
    isDrawingRef.current = false;

    setStrokes((prev) => [...prev, completedStroke]);
  };

  const wordClusters = useMemo(
    () => splitArabicClusters(currentAnimal.arabicWord),
    [currentAnimal.arabicWord]
  );

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Page Header & Letter Navigation */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-[#0284C7] mb-1">
            Atelier créatif · Feuille A4 en pointillés
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0F172A]">
            Dessiner les animaux de l’alphabet
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => selectLetterByIndex(letterIdx - 1)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-[#CBD5E1] hover:bg-[#EEF2F6] text-sm font-semibold text-[#0F172A] transition-colors whitespace-nowrap"
          >
            <ChevronLeft className="w-4 h-4" />
            Lettre précédente
          </button>
          <button
            onClick={() => selectLetterByIndex(letterIdx + 1)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-[#CBD5E1] hover:bg-[#EEF2F6] text-sm font-semibold text-[#0F172A] transition-colors whitespace-nowrap"
          >
            Lettre suivante
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Workspace: Left A4 Interactive Slate + Right Controls & Alphabet Selector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Virtual A4 Sheet */}
        <div className="lg:col-span-7 space-y-4">
          {/* Animal & Letter Header Banner */}
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <button
                onClick={() =>
                  speakArabicText(selectedLetter.arabicName, {
                    enabled: progress.soundEnabled,
                    style: 'letter',
                  })
                }
                title={`Écouter la lettre ${selectedLetter.nameFr}`}
                className="w-14 h-14 rounded-2xl bg-[#FFFBEB] border-2 border-[#F59E0B] flex items-center justify-center font-arabic text-3xl font-bold text-[#B45309] shrink-0"
              >
                {selectedLetter.letter}
              </button>

              <div>
                <div className="text-xs font-medium text-[#64748B] mb-0.5">
                  Lettre {selectedLetter.nameFr} ·{' '}
                  {currentAnimal.startsWithLetter
                    ? 'Commence par cette lettre'
                    : 'Contient cette lettre'}
                </div>
                <div className="flex flex-wrap items-baseline gap-3">
                  <span
                    className="font-arabic text-3xl sm:text-4xl font-bold text-[#0F172A] leading-tight"
                    dir="rtl"
                  >
                    {wordClusters.map((cluster, idx) => {
                      const isMatch = cluster.startsWith(currentAnimal.targetChar);
                      return (
                        <span
                          key={idx}
                          className={
                            isMatch
                              ? 'text-[#D97706] underline decoration-2 underline-offset-8'
                              : undefined
                          }
                        >
                          {cluster}
                        </span>
                      );
                    })}
                  </span>
                  <span className="text-lg font-bold text-[#0F172A]">
                    {currentAnimal.french}
                  </span>
                  <span className="text-sm text-[#64748B]">
                    ({currentAnimal.translit})
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() =>
                  speakArabicText(currentAnimal.arabicWord, {
                    enabled: progress.soundEnabled,
                    style: 'word',
                  })
                }
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <Volume2 className="w-4 h-4" />
                Écouter
              </button>
              <button
                onClick={handleNextAnimal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#EEF2F6] hover:bg-[#E2E8F0] text-[#0F172A] text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <RefreshCw className="w-4 h-4 text-[#0284C7]" />
                Autre animal ({(animalIdx % animalsForLetter.length) + 1}/{animalsForLetter.length})
              </button>
            </div>
          </div>

          {/* Virtual A4 Paper Sheet (210:297) */}
          <div className="bg-[#E2E8F0]/60 p-3 sm:p-5 rounded-3xl border border-[#CBD5E1]">
            <div className="relative aspect-[210/297] w-full max-w-[600px] mx-auto bg-white rounded-xl border border-[#CBD5E1] shadow-sm overflow-hidden select-none touch-none">
              {/* Dotted Animal Contour SVG filling A4 Space */}
              <svg
                viewBox="0 0 210 297"
                className="absolute inset-0 w-full h-full pointer-events-none z-0"
                aria-label={`Contour en pointillés : ${currentAnimal.french}`}
              >
                <g
                  fill="none"
                  stroke="#64748B"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray="2.2 5.4"
                >
                  {shapeGeometry.paths.map((d, i) => (
                    <path key={`p-${i}`} d={d} />
                  ))}
                  {shapeGeometry.circles?.map((c, i) => (
                    <circle key={`c-${i}`} cx={c.cx} cy={c.cy} r={c.r} />
                  ))}
                  {shapeGeometry.ellipses?.map((el, i) => (
                    <ellipse
                      key={`e-${i}`}
                      cx={el.cx}
                      cy={el.cy}
                      rx={el.rx}
                      ry={el.ry}
                    />
                  ))}
                </g>
              </svg>

              {/* Transparent Ink Canvas Layer */}
              <canvas
                ref={canvasRef}
                width={CANVAS_WIDTH}
                height={CANVAS_HEIGHT}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className={`relative z-10 w-full h-full touch-none ${
                  toolMode === 'eraser' ? 'cursor-cell' : 'cursor-crosshair'
                }`}
              />
            </div>
          </div>
        </div>

        {/* Right: Drawing Tools & 28-Letter Selector */}
        <div className="lg:col-span-5 space-y-5">
          {/* Drawing Tools Panel */}
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 sm:p-6 space-y-5">
            <h2 className="text-lg font-bold text-[#0F172A]">Outils de dessin</h2>

            {/* Color Palette */}
            <div>
              <p className="text-xs font-semibold text-[#64748B] mb-2.5">
                Couleur du crayon
              </p>
              <div className="grid grid-cols-4 gap-2.5">
                {COLOR_PALETTE.map((c) => {
                  const isActive = toolMode === 'pen' && activeColor === c.hex;
                  return (
                    <button
                      key={c.id}
                      onClick={() => {
                        setActiveColor(c.hex);
                        setToolMode('pen');
                      }}
                      aria-label={c.label}
                      title={c.label}
                      className={`h-11 rounded-xl border-2 flex items-center justify-center gap-1.5 text-xs font-semibold transition-transform ${
                        isActive
                          ? 'border-[#0F172A] scale-105 bg-[#F8FAFC] text-[#0F172A]'
                          : 'border-[#E2E8F0] hover:border-[#CBD5E1] text-[#475569]'
                      }`}
                    >
                      <span
                        className="w-5 h-5 rounded-full shrink-0 border border-black/10"
                        style={{ backgroundColor: c.hex }}
                      />
                      <span className="truncate">{c.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Stroke Thickness Selector */}
            <div>
              <p className="text-xs font-semibold text-[#64748B] mb-2.5">
                Épaisseur du trait
              </p>
              <div className="grid grid-cols-3 gap-2">
                {BRUSH_SIZES.map((b) => {
                  const isSelected = brushSize === b.size;
                  return (
                    <button
                      key={b.id}
                      onClick={() => setBrushSize(b.size)}
                      className={`h-11 px-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-semibold transition-colors ${
                        isSelected
                          ? 'bg-[#E0F2FE] border-[#0284C7] text-[#0369A1]'
                          : 'bg-[#F8FAFC] border-[#E2E8F0] hover:bg-[#EEF2F6] text-[#334155]'
                      }`}
                    >
                      <span
                        className="rounded-full bg-current shrink-0"
                        style={{ width: b.dotPx, height: b.dotPx }}
                      />
                      <span>{b.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Mode (Pen vs Eraser) + Undo + Clear */}
            <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[#E2E8F0]">
              <button
                onClick={() => setToolMode('pen')}
                className={`h-11 px-3 rounded-xl border inline-flex items-center justify-center gap-2 text-sm font-semibold transition-colors whitespace-nowrap ${
                  toolMode === 'pen'
                    ? 'bg-[#0284C7] border-[#0284C7] text-white'
                    : 'bg-[#F8FAFC] border-[#CBD5E1] hover:bg-[#EEF2F6] text-[#0F172A]'
                }`}
              >
                <PenTool className="w-4 h-4" />
                Crayon
              </button>

              <button
                onClick={() => setToolMode('eraser')}
                className={`h-11 px-3 rounded-xl border inline-flex items-center justify-center gap-2 text-sm font-semibold transition-colors whitespace-nowrap ${
                  toolMode === 'eraser'
                    ? 'bg-[#0F172A] border-[#0F172A] text-white'
                    : 'bg-[#F8FAFC] border-[#CBD5E1] hover:bg-[#EEF2F6] text-[#0F172A]'
                }`}
              >
                <Eraser className="w-4 h-4" />
                Gomme
              </button>

              <button
                onClick={handleUndo}
                disabled={strokes.length === 0}
                className="h-11 px-3 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#EEF2F6] disabled:opacity-45 inline-flex items-center justify-center gap-2 text-sm font-semibold text-[#0F172A] transition-colors whitespace-nowrap"
              >
                <Undo2 className="w-4 h-4" />
                Annuler
              </button>

              <button
                onClick={() => {
                  playSoundEffect('pop', progress.soundEnabled);
                  handleClearSheet();
                }}
                disabled={strokes.length === 0}
                className="h-11 px-3 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#FEF2F2] hover:border-[#FECACA] hover:text-[#B91C1C] disabled:opacity-45 inline-flex items-center justify-center gap-2 text-sm font-semibold text-[#0F172A] transition-colors whitespace-nowrap"
              >
                <Trash2 className="w-4 h-4" />
                Effacer tout
              </button>
            </div>

            {/* Celebration Reward Button */}
            {finishedRewarded ? (
              <div className="p-3.5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] flex items-center gap-2.5 text-sm font-semibold text-[#065F46]">
                <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0" />
                <span>Bravo pour ton dessin ! +2 étoiles ajoutées.</span>
              </div>
            ) : (
              <button
                onClick={handleFinishDrawing}
                disabled={strokes.length === 0}
                className="w-full h-11 px-4 rounded-xl bg-[#059669] hover:bg-[#047857] disabled:opacity-45 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <Star className="w-4 h-4 fill-white" />
                J’ai fini mon dessin ! (+2 étoiles)
              </button>
            )}
          </div>

          {/* 28-Letter Alphabet Selector */}
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-base font-bold text-[#0F172A]">
                Choisir une lettre de l’alphabet
              </h2>
              <span className="text-xs font-medium text-[#64748B] tabular-nums">
                {selectedLetter.order} / 28
              </span>
            </div>

            <div className="grid grid-cols-7 gap-1.5" dir="rtl">
              {ARABIC_LETTERS.map((item, i) => {
                const isActive = i === letterIdx;
                return (
                  <button
                    key={item.id}
                    onClick={() => selectLetterByIndex(i)}
                    title={item.nameFr}
                    className={`h-11 rounded-xl border font-arabic text-xl flex items-center justify-center transition-colors ${
                      isActive
                        ? 'bg-[#0284C7] border-[#0284C7] text-white font-bold'
                        : 'bg-[#F8FAFC] border-[#E2E8F0] hover:border-[#0284C7] hover:bg-white text-[#0F172A]'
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

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Eraser,
  GripHorizontal,
  GripVertical,
  PenTool,
  RefreshCw,
  SlidersHorizontal,
  Star,
  Trash2,
  Undo2,
  Volume2,
  X,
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

type DrawerPanelId = 'tools' | 'animal' | 'letters';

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

  // All 3 collapsible panels start collapsed by default to maximize A4 drawing area
  const [openPanel, setOpenPanel] = useState<DrawerPanelId | null>(null);
  const [lastPanel, setLastPanel] = useState<DrawerPanelId>('tools');

  const [toolMode, setToolMode] = useState<'pen' | 'eraser'>('pen');
  const [activeColor, setActiveColor] = useState<string>(COLOR_PALETTE[1].hex);
  const [brushSize, setBrushSize] = useState<number>(BRUSH_SIZES[1].size);
  const [strokes, setStrokes] = useState<DrawingStroke[]>([]);
  const [finishedRewarded, setFinishedRewarded] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeStrokeRef = useRef<DrawingStroke | null>(null);
  const isDrawingRef = useRef(false);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  const selectedLetter: ArabicLetter = ARABIC_LETTERS[letterIdx] || ARABIC_LETTERS[0];
  const animalsForLetter: AnimalTemplate[] = useMemo(
    () => getAnimalsForLetter(selectedLetter.id),
    [selectedLetter.id]
  );
  const currentAnimal: AnimalTemplate =
    animalsForLetter[animalIdx % animalsForLetter.length] || animalsForLetter[0];
  const shapeGeometry = ANIMAL_SHAPES[currentAnimal.shape];

  const wordClusters = useMemo(
    () => splitArabicClusters(currentAnimal.arabicWord),
    [currentAnimal.arabicWord]
  );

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

  const togglePanel = (panel: DrawerPanelId) => {
    setLastPanel(panel);
    setOpenPanel((prev) => (prev === panel ? null : panel));
  };

  const closePanel = useCallback(() => {
    setOpenPanel(null);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && openPanel !== null) {
        closePanel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [openPanel, closePanel]);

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

  // Canvas drawing handlers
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

  // Touch swipe handlers for handles & drawer edge
  const handleEdgePointerDown = (e: React.PointerEvent) => {
    swipeStartRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleEdgePointerUp = (
    e: React.PointerEvent,
    action: 'open' | 'close',
    panelIfOpen?: DrawerPanelId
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
      setOpenPanel(panelIfOpen || lastPanel);
    } else if (action === 'close' && (isSwipeRight || isSwipeDown)) {
      closePanel();
    }
  };

  const activePanelTitle =
    openPanel === 'tools'
      ? `Outils de dessin et Lettre ${selectedLetter.nameFr}`
      : openPanel === 'animal'
      ? currentAnimal.startsWithLetter
        ? 'Commence par cette lettre'
        : 'Contient cette lettre'
      : openPanel === 'letters'
      ? 'Choisir une lettre de l’alphabet'
      : '';

  return (
    <section
      aria-label="Atelier de dessin A4"
      className="relative max-w-6xl mx-auto px-2 sm:px-5 pt-2 sm:pt-3 pb-12 sm:pb-4 space-y-2 sm:space-y-2.5"
    >
      {/* Compact Top Handle Bar — All 3 Collapsible Drawer Triggers + Direct Listen */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-1.5 sm:p-2 flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
        <div className="flex flex-wrap items-center gap-1.5 flex-1 min-w-0">
          {/* Handle 1: Outils de dessin et Lettre [Alif] */}
          <button
            type="button"
            onClick={() => togglePanel('tools')}
            aria-expanded={openPanel === 'tools'}
            className={`min-h-[44px] px-2.5 xl:px-3 py-1 rounded-xl border text-xs xl:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              openPanel === 'tools'
                ? 'bg-[#0284C7] border-[#0284C7] text-white'
                : 'bg-[#F8FAFC] border-[#CBD5E1] hover:bg-[#EEF2F6] text-[#0F172A]'
            }`}
          >
            <span
              className="w-3 h-3 rounded-full border border-black/15 shrink-0"
              style={{ backgroundColor: toolMode === 'eraser' ? '#FFFFFF' : activeColor }}
              aria-hidden="true"
            />
            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
            <span>Outils de dessin et Lettre {selectedLetter.nameFr}</span>
            {openPanel === 'tools' ? (
              <ChevronUp className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 shrink-0" />
            )}
          </button>

          {/* Handle 2: Commence par cette lettre / Contient cette lettre */}
          <button
            type="button"
            onClick={() => togglePanel('animal')}
            aria-expanded={openPanel === 'animal'}
            className={`min-h-[44px] px-2.5 xl:px-3 py-1 rounded-xl border text-xs xl:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              openPanel === 'animal'
                ? 'bg-[#0284C7] border-[#0284C7] text-white'
                : 'bg-[#F8FAFC] border-[#CBD5E1] hover:bg-[#EEF2F6] text-[#0F172A]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span>
              {currentAnimal.startsWithLetter
                ? 'Commence par cette lettre'
                : 'Contient cette lettre'}
            </span>
            <span
              className={`hidden xl:inline text-xs font-medium ${
                openPanel === 'animal' ? 'text-white/90' : 'text-[#64748B]'
              }`}
            >
              · {currentAnimal.french}
            </span>
            {openPanel === 'animal' ? (
              <ChevronUp className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 shrink-0" />
            )}
          </button>

          {/* Handle 3: Choisir une lettre de l’alphabet */}
          <button
            type="button"
            onClick={() => togglePanel('letters')}
            aria-expanded={openPanel === 'letters'}
            className={`min-h-[44px] px-2.5 xl:px-3 py-1 rounded-xl border text-xs xl:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              openPanel === 'letters'
                ? 'bg-[#0284C7] border-[#0284C7] text-white'
                : 'bg-[#F8FAFC] border-[#CBD5E1] hover:bg-[#EEF2F6] text-[#0F172A]'
            }`}
          >
            <span className="font-arabic text-base leading-none shrink-0" dir="rtl">
              {selectedLetter.letter}
            </span>
            <span>Choisir une lettre de l’alphabet</span>
            <span
              className={`hidden xl:inline text-xs tabular-nums ${
                openPanel === 'letters' ? 'text-white/90' : 'text-[#64748B]'
              }`}
            >
              ({selectedLetter.order}/28)
            </span>
            {openPanel === 'letters' ? (
              <ChevronUp className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 shrink-0" />
            )}
          </button>
        </div>

        {/* Direct Quick Audio & Undo (always handy without opening panels) */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleUndo}
            disabled={strokes.length === 0}
            aria-label="Annuler le dernier tracé"
            title="Annuler le dernier tracé"
            className="min-w-[44px] min-h-[44px] px-2.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#EEF2F6] disabled:opacity-40 text-[#0F172A] inline-flex items-center justify-center transition-colors"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() =>
              speakArabicText(currentAnimal.arabicWord, {
                enabled: progress.soundEnabled,
                style: 'word',
              })
            }
            aria-label={`Écouter ${currentAnimal.french}`}
            className="min-h-[44px] px-3 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs xl:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Volume2 className="w-4 h-4 shrink-0" />
            <span>Écouter</span>
          </button>
        </div>
      </div>

      {/* Maximized Virtual A4 Sheet Workspace */}
      <div className="bg-[#E2E8F0]/65 px-2 sm:px-4 py-2 sm:py-3 rounded-2xl sm:rounded-3xl border border-[#CBD5E1] flex flex-col items-center justify-center">
        <div className="a4-sheet-frame relative mx-auto bg-white rounded-xl border border-[#CBD5E1] shadow-sm overflow-hidden select-none touch-none">
          {/* Quiet Animal Corner Watermark / Label inside top of sheet (non-blocking) */}
          <div className="absolute top-2.5 inset-x-3 z-0 flex items-center justify-between gap-2 pointer-events-none">
            <span className="text-xs sm:text-sm font-semibold text-[#475569]">
              {currentAnimal.french}
            </span>
            <span
              className="font-arabic text-xl sm:text-2xl font-bold text-[#0F172A]/85"
              dir="rtl"
            >
              {wordClusters.map((cluster, idx) => {
                const isMatch = cluster.startsWith(currentAnimal.targetChar);
                return (
                  <span
                    key={idx}
                    className={
                      isMatch
                        ? 'text-[#D97706] underline decoration-2 underline-offset-4'
                        : undefined
                    }
                  >
                    {cluster}
                  </span>
                );
              })}
            </span>
          </div>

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

          {/* Persistent Transparent Ink Canvas Layer (never unmounted or cleared on drawer toggle) */}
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

      {/* Visible Touch Pull-Handles when all panels are collapsed */}
      {openPanel === null && (
        <>
          {/* Right-edge pull tab for Landscape / Tablet / Desktop */}
          <button
            type="button"
            onClick={() => togglePanel(lastPanel)}
            onPointerDown={handleEdgePointerDown}
            onPointerUp={(e) => handleEdgePointerUp(e, 'open', lastPanel)}
            aria-label="Déployer le panneau outils et lettres"
            className="hidden md:flex fixed right-0 top-1/2 -translate-y-1/2 z-30 min-h-[120px] px-2 py-3 rounded-l-2xl bg-white border border-r-0 border-[#CBD5E1] shadow-md hover:bg-[#F8FAFC] flex-col items-center justify-center gap-2 text-[#334155] touch-none"
          >
            <GripVertical className="w-4 h-4 text-[#0284C7]" />
            <span className="font-arabic text-lg font-bold text-[#B45309] leading-none">
              {selectedLetter.letter}
            </span>
          </button>

          {/* Bottom-edge pull handle for Portrait Tablets & Phones */}
          <button
            type="button"
            onClick={() => togglePanel(lastPanel)}
            onPointerDown={handleEdgePointerDown}
            onPointerUp={(e) => handleEdgePointerUp(e, 'open', lastPanel)}
            aria-label="Déployer le panneau outils et lettres"
            className="md:hidden fixed bottom-2 left-1/2 -translate-x-1/2 z-30 min-h-[44px] px-5 py-2 rounded-full bg-white border border-[#CBD5E1] shadow-md flex items-center gap-2 text-xs font-semibold text-[#0F172A] touch-none whitespace-nowrap"
          >
            <GripHorizontal className="w-4 h-4 text-[#0284C7]" />
            <span>Outils &amp; Lettres</span>
          </button>
        </>
      )}

      {/* Light Backdrop when a drawer is open */}
      {openPanel !== null && (
        <div
          aria-hidden="true"
          onClick={closePanel}
          className="fixed inset-0 z-40 bg-[#0F172A]/25 transition-opacity duration-200"
        />
      )}

      {/* Sliding Drawer (Right-Side Sheet on md+, Bottom Sheet on Portrait < md) */}
      <aside
        aria-label={activePanelTitle || 'Panneau de dessin'}
        aria-hidden={openPanel === null}
        className={`fixed z-50 bg-white border-[#CBD5E1] shadow-2xl transition-transform duration-200 ease-out flex flex-col
          inset-x-0 bottom-0 max-h-[82dvh] rounded-t-3xl border-t
          md:inset-y-0 md:left-auto md:right-0 md:w-[400px] md:max-w-[90vw] md:max-h-none md:rounded-t-none md:rounded-l-3xl md:border-t-0 md:border-l
          ${
            openPanel !== null
              ? 'translate-y-0 md:translate-x-0 pointer-events-auto'
              : 'translate-y-full md:translate-y-0 md:translate-x-full pointer-events-none'
          }`}
      >
        {/* Drag / Swipe Handle Header inside Drawer */}
        <div
          onPointerDown={handleEdgePointerDown}
          onPointerUp={(e) => handleEdgePointerUp(e, 'close')}
          className="px-4 sm:px-5 pt-2.5 pb-3 border-b border-[#E2E8F0] shrink-0 touch-none"
        >
          <div className="md:hidden w-12 h-1.5 rounded-full bg-[#CBD5E1] mx-auto mb-2.5" />

          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base sm:text-lg font-bold text-[#0F172A] truncate">
              {activePanelTitle}
            </h2>
            <button
              type="button"
              onClick={closePanel}
              aria-label="Fermer le panneau"
              className="min-w-[44px] min-h-[44px] px-3 rounded-xl bg-[#EEF2F6] hover:bg-[#E2E8F0] text-[#0F172A] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
              <span>Fermer</span>
            </button>
          </div>

          {/* Quick Drawer Switcher Tabs inside Drawer */}
          <div className="grid grid-cols-3 gap-1.5 mt-3 p-1 rounded-xl bg-[#F1F5F9]">
            <button
              type="button"
              onClick={() => setOpenPanel('tools')}
              className={`min-h-[40px] px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors truncate ${
                openPanel === 'tools'
                  ? 'bg-white text-[#0284C7] shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Outils &amp; {selectedLetter.nameFr}
            </button>
            <button
              type="button"
              onClick={() => setOpenPanel('animal')}
              className={`min-h-[40px] px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors truncate ${
                openPanel === 'animal'
                  ? 'bg-white text-[#0284C7] shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Animal
            </button>
            <button
              type="button"
              onClick={() => setOpenPanel('letters')}
              className={`min-h-[40px] px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors truncate ${
                openPanel === 'letters'
                  ? 'bg-white text-[#0284C7] shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Alphabet (28)
            </button>
          </div>
        </div>

        {/* Scrollable Drawer Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {/* PANEL 1: Outils de dessin et Lettre [Alif] */}
          {openPanel === 'tools' && (
            <>
              {/* Highlighted Selected Letter Card */}
              <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-2xl p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      speakArabicText(selectedLetter.arabicName, {
                        enabled: progress.soundEnabled,
                        style: 'letter',
                      })
                    }
                    className="w-12 h-12 rounded-xl bg-white border-2 border-[#F59E0B] flex items-center justify-center font-arabic text-3xl font-bold text-[#B45309] shrink-0"
                    title={`Écouter la lettre ${selectedLetter.nameFr}`}
                  >
                    {selectedLetter.letter}
                  </button>
                  <div>
                    <div className="text-sm font-bold text-[#0F172A]">
                      Lettre {selectedLetter.nameFr}
                    </div>
                    <div className="text-xs text-[#92400E]">
                      Son [{selectedLetter.phonetic}] · {selectedLetter.order}/28
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    speakArabicText(selectedLetter.arabicName, {
                      enabled: progress.soundEnabled,
                      style: 'letter',
                    })
                  }
                  className="min-h-[44px] px-3.5 rounded-xl bg-white border border-[#FDE68A] hover:bg-[#FEF3C7] text-[#92400E] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Volume2 className="w-4 h-4" />
                  Écouter
                </button>
              </div>

              {/* Color Palette */}
              <div>
                <p className="text-xs font-semibold text-[#64748B] mb-2">
                  Couleur du crayon
                </p>
                <div className="grid grid-cols-4 gap-2">
                  {COLOR_PALETTE.map((c) => {
                    const isActive = toolMode === 'pen' && activeColor === c.hex;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setActiveColor(c.hex);
                          setToolMode('pen');
                        }}
                        aria-label={c.label}
                        className={`min-h-[44px] px-2 rounded-xl border-2 flex items-center justify-center gap-1.5 text-xs font-semibold transition-transform ${
                          isActive
                            ? 'border-[#0F172A] scale-[1.03] bg-[#F8FAFC] text-[#0F172A]'
                            : 'border-[#E2E8F0] hover:border-[#CBD5E1] text-[#475569]'
                        }`}
                      >
                        <span
                          className="w-4 h-4 rounded-full shrink-0 border border-black/10"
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
                <p className="text-xs font-semibold text-[#64748B] mb-2">
                  Épaisseur du trait
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {BRUSH_SIZES.map((b) => {
                    const isSelected = brushSize === b.size;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setBrushSize(b.size)}
                        className={`min-h-[44px] px-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-semibold transition-colors ${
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

              {/* Pen, Eraser, Undo, Clear */}
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setToolMode('pen')}
                  className={`min-h-[44px] px-3 rounded-xl border inline-flex items-center justify-center gap-2 text-sm font-semibold transition-colors whitespace-nowrap ${
                    toolMode === 'pen'
                      ? 'bg-[#0284C7] border-[#0284C7] text-white'
                      : 'bg-[#F8FAFC] border-[#CBD5E1] hover:bg-[#EEF2F6] text-[#0F172A]'
                  }`}
                >
                  <PenTool className="w-4 h-4" />
                  Crayon
                </button>

                <button
                  type="button"
                  onClick={() => setToolMode('eraser')}
                  className={`min-h-[44px] px-3 rounded-xl border inline-flex items-center justify-center gap-2 text-sm font-semibold transition-colors whitespace-nowrap ${
                    toolMode === 'eraser'
                      ? 'bg-[#0F172A] border-[#0F172A] text-white'
                      : 'bg-[#F8FAFC] border-[#CBD5E1] hover:bg-[#EEF2F6] text-[#0F172A]'
                  }`}
                >
                  <Eraser className="w-4 h-4" />
                  Gomme
                </button>

                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={strokes.length === 0}
                  className="min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#EEF2F6] disabled:opacity-45 inline-flex items-center justify-center gap-2 text-sm font-semibold text-[#0F172A] transition-colors whitespace-nowrap"
                >
                  <Undo2 className="w-4 h-4" />
                  Annuler
                </button>

                <button
                  type="button"
                  onClick={() => {
                    playSoundEffect('pop', progress.soundEnabled);
                    handleClearSheet();
                  }}
                  disabled={strokes.length === 0}
                  className="min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#FEF2F2] hover:border-[#FECACA] hover:text-[#B91C1C] disabled:opacity-45 inline-flex items-center justify-center gap-2 text-sm font-semibold text-[#0F172A] transition-colors whitespace-nowrap"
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
                  type="button"
                  onClick={handleFinishDrawing}
                  disabled={strokes.length === 0}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#059669] hover:bg-[#047857] disabled:opacity-45 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Star className="w-4 h-4 fill-white" />
                  J’ai fini mon dessin ! (+2 étoiles)
                </button>
              )}
            </>
          )}

          {/* PANEL 2: Commence par cette lettre (Animal & Prononciation) */}
          {openPanel === 'animal' && (
            <div className="space-y-4">
              <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-4 space-y-3">
                <div className="text-xs font-semibold text-[#0284C7]">
                  Lettre {selectedLetter.nameFr} ({selectedLetter.letter}) ·{' '}
                  {currentAnimal.startsWithLetter
                    ? 'Commence par cette lettre'
                    : 'Contient cette lettre'}
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-2xl font-bold text-[#0F172A]">
                      {currentAnimal.french}
                    </div>
                    <div className="text-sm text-[#64748B]">
                      Prononciation : {currentAnimal.translit}
                    </div>
                  </div>
                  <div
                    className="font-arabic text-4xl font-bold text-[#0F172A] leading-tight"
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
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    speakArabicText(currentAnimal.arabicWord, {
                      enabled: progress.soundEnabled,
                      style: 'word',
                    })
                  }
                  className="min-h-[48px] px-4 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Volume2 className="w-5 h-5" />
                  Écouter le mot « {currentAnimal.french} »
                </button>

                <button
                  type="button"
                  onClick={handleNextAnimal}
                  className="min-h-[48px] px-4 rounded-xl bg-[#EEF2F6] hover:bg-[#E2E8F0] text-[#0F172A] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <RefreshCw className="w-4 h-4 text-[#0284C7]" />
                  Autre animal ({(animalIdx % animalsForLetter.length) + 1}/
                  {animalsForLetter.length})
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => selectLetterByIndex(letterIdx - 1)}
                  className="min-h-[44px] px-3 rounded-xl bg-white border border-[#CBD5E1] hover:bg-[#EEF2F6] text-xs sm:text-sm font-semibold text-[#0F172A] inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Lettre précédente
                </button>
                <button
                  type="button"
                  onClick={() => selectLetterByIndex(letterIdx + 1)}
                  className="min-h-[44px] px-3 rounded-xl bg-white border border-[#CBD5E1] hover:bg-[#EEF2F6] text-xs sm:text-sm font-semibold text-[#0F172A] inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  Lettre suivante
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* PANEL 3: Choisir une lettre de l’alphabet */}
          {openPanel === 'letters' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => selectLetterByIndex(letterIdx - 1)}
                  className="min-h-[44px] px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] hover:bg-[#EEF2F6] text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Précédente
                </button>
                <span className="text-xs font-semibold text-[#64748B] tabular-nums">
                  {selectedLetter.nameFr} · {selectedLetter.order} / 28
                </span>
                <button
                  type="button"
                  onClick={() => selectLetterByIndex(letterIdx + 1)}
                  className="min-h-[44px] px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] hover:bg-[#EEF2F6] text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  Suivante
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-4 sm:grid-cols-7 gap-2" dir="rtl">
                {ARABIC_LETTERS.map((item, i) => {
                  const isActive = i === letterIdx;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => selectLetterByIndex(i)}
                      title={item.nameFr}
                      className={`min-h-[48px] rounded-xl border font-arabic text-2xl flex flex-col items-center justify-center py-1 transition-colors ${
                        isActive
                          ? 'bg-[#0284C7] border-[#0284C7] text-white font-bold'
                          : 'bg-[#F8FAFC] border-[#E2E8F0] hover:border-[#0284C7] hover:bg-white text-[#0F172A]'
                      }`}
                    >
                      <span className="leading-none">{item.letter}</span>
                      <span
                        className={`text-[10px] font-sans leading-tight mt-0.5 truncate max-w-full px-0.5 ${
                          isActive ? 'text-white/90' : 'text-[#64748B]'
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

        {/* Sticky Bottom Return-to-Drawing Button */}
        <div className="p-3 sm:p-4 border-t border-[#E2E8F0] bg-[#F8FAFC] shrink-0">
          <button
            type="button"
            onClick={closePanel}
            className="w-full min-h-[44px] px-4 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-sm font-semibold transition-colors whitespace-nowrap"
          >
            Revenir à la feuille A4
          </button>
        </div>
      </aside>
    </section>
  );
};

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eraser,
  LayoutGrid,
  PenTool,
  RefreshCw,
  SlidersHorizontal,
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
import {
  playSoundEffect,
  speakArabicText,
  speakFrenchAudio,
  stopSpeech,
} from '../utils/soundEngine';
import { ActivityStage } from './ui/ActivityStage';
import { EdgePullHandle } from './ui/EdgePullHandle';
import { LetterPickerGrid } from './ui/LetterPickerGrid';
import { SlidingPanel } from './ui/SlidingPanel';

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
const CANVAS_HEIGHT = 1188;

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

  useEffect(() => {
    return () => stopSpeech();
  }, []);

  const togglePanel = (panel: DrawerPanelId) => {
    setLastPanel(panel);
    setOpenPanel((prev) => (prev === panel ? null : panel));
  };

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

  const selectLetterByIndex = (nextIdx: number, closeAfter = false) => {
    const normalized = (nextIdx + ARABIC_LETTERS.length) % ARABIC_LETTERS.length;
    const nextLetter = ARABIC_LETTERS[normalized];
    const nextAnimals = getAnimalsForLetter(nextLetter.id);
    setLetterIdx(normalized);
    setAnimalIdx(0);
    handleClearSheet();
    if (closeAfter) {
      setOpenPanel(null);
    }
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
      onEnd: () => {
        speakFrenchAudio('enc_draw_success', { enabled: progress.soundEnabled });
      },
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

  const activePanelTitle =
    openPanel === 'tools'
      ? `Outils & Lettre ${selectedLetter.nameFr}`
      : openPanel === 'animal'
      ? currentAnimal.startsWithLetter
        ? 'Commence par cette lettre'
        : 'Contient cette lettre'
      : 'Choisir une lettre';

  return (
    <ActivityStage
      title={`Dessiner · ${currentAnimal.french}`}
      subtitle={`Lettre ${selectedLetter.nameFr} (${selectedLetter.letter}) · ${selectedLetter.order}/28`}
      actions={
        <>
          <button
            type="button"
            onClick={() => togglePanel('tools')}
            aria-expanded={openPanel === 'tools'}
            className="min-h-[44px] px-2.5 sm:px-3 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#0F172A] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <span
              className="w-3 h-3 rounded-full border border-black/15 shrink-0"
              style={{ backgroundColor: toolMode === 'eraser' ? '#FFFFFF' : activeColor }}
              aria-hidden="true"
            />
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
            <span>Outils</span>
          </button>

          <button
            type="button"
            onClick={() => togglePanel('animal')}
            aria-expanded={openPanel === 'animal'}
            className="min-h-[44px] px-2.5 sm:px-3 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#0F172A] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#059669] shrink-0" />
            <span className="hidden sm:inline">Mot</span>
          </button>

          <button
            type="button"
            onClick={() => togglePanel('letters')}
            aria-expanded={openPanel === 'letters'}
            className="min-h-[44px] px-2.5 sm:px-3 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#0F172A] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <LayoutGrid className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
            <span className="font-arabic text-base leading-none text-[#B45309]" dir="rtl">
              {selectedLetter.letter}
            </span>
          </button>

          <button
            type="button"
            onClick={handleUndo}
            disabled={strokes.length === 0}
            aria-label="Annuler le dernier tracé"
            className="min-w-[44px] min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] disabled:opacity-40 text-[#0F172A] inline-flex items-center justify-center"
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
            className="min-h-[44px] px-3 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Volume2 className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Écouter</span>
          </button>
        </>
      }
    >
      {/* Maximized Virtual A4 Sheet Workspace */}
      <div className="flex-1 min-h-0 bg-[#E2E8F0]/65 px-2 py-2 rounded-2xl sm:rounded-3xl border border-[#CBD5E1] flex items-center justify-center overflow-hidden">
        <div className="a4-sheet-frame relative mx-auto bg-white rounded-xl border border-[#CBD5E1] shadow-sm overflow-hidden select-none touch-none">
          <div className="absolute top-2 inset-x-3 z-0 flex items-center justify-between gap-2 pointer-events-none">
            <span className="text-xs sm:text-sm font-bold text-[#475569]">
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

          <svg
            viewBox="0 0 210 297"
            className="absolute inset-0 w-full h-full pointer-events-none z-0"
            aria-label={`Contour : ${currentAnimal.french}`}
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
                <ellipse key={`e-${i}`} cx={el.cx} cy={el.cy} rx={el.rx} ry={el.ry} />
              ))}
            </g>
          </svg>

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

      <EdgePullHandle
        isVisible={openPanel === null}
        onOpen={() => setOpenPanel(lastPanel)}
        label="Outils & Lettres"
        badgeGlyph={selectedLetter.letter}
        ariaLabel="Déployer les outils et lettres"
      />

      <SlidingPanel
        isOpen={openPanel !== null}
        onClose={() => setOpenPanel(null)}
        title={activePanelTitle}
        placement="bottom-md-right"
        widthClass="md:w-[410px]"
      >
        <div className="space-y-4">
          {/* Quick Switcher inside Drawer */}
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#F1F5F9]">
            {(
              [
                { id: 'tools', label: 'Outils' },
                { id: 'animal', label: 'Mot & Dessin' },
                { id: 'letters', label: '28 lettres' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setLastPanel(tab.id);
                  setOpenPanel(tab.id);
                }}
                className={`min-h-[42px] px-2 rounded-lg text-xs font-bold transition-colors truncate ${
                  openPanel === tab.id
                    ? 'bg-white text-[#0284C7] shadow-xs'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {openPanel === 'tools' && (
            <div className="space-y-4">
              <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-2xl p-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      speakArabicText(selectedLetter.arabicName, {
                        enabled: progress.soundEnabled,
                        style: 'letter',
                      })
                    }
                    className="w-12 h-12 rounded-xl bg-white border-2 border-[#F59E0B] flex items-center justify-center font-arabic text-3xl font-bold text-[#B45309] shrink-0"
                  >
                    {selectedLetter.letter}
                  </button>
                  <div>
                    <div className="text-sm font-bold text-[#0F172A]">
                      {selectedLetter.nameFr}
                    </div>
                    <div className="text-xs text-[#92400E]">
                      Son [{selectedLetter.phonetic}]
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
                  className="min-h-[44px] px-3 rounded-xl bg-white border border-[#FDE68A] text-[#92400E] text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Volume2 className="w-4 h-4" />
                  Écouter
                </button>
              </div>

              <div>
                <p className="text-xs font-bold text-[#64748B] mb-2">Couleurs</p>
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
                        className={`min-h-[46px] px-2 rounded-xl border-2 flex items-center justify-center gap-1.5 text-xs font-bold transition-transform ${
                          isActive
                            ? 'border-[#0F172A] scale-[1.03] bg-[#F8FAFC] text-[#0F172A]'
                            : 'border-[#E2E8F0] text-[#475569]'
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

              <div>
                <p className="text-xs font-bold text-[#64748B] mb-2">Taille du crayon</p>
                <div className="grid grid-cols-3 gap-2">
                  {BRUSH_SIZES.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setBrushSize(b.size)}
                      className={`min-h-[44px] px-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-bold ${
                        brushSize === b.size
                          ? 'bg-[#E0F2FE] border-[#0284C7] text-[#0369A1]'
                          : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#334155]'
                      }`}
                    >
                      <span
                        className="rounded-full bg-current shrink-0"
                        style={{ width: b.dotPx, height: b.dotPx }}
                      />
                      <span>{b.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setToolMode('pen')}
                  className={`min-h-[46px] px-3 rounded-xl border inline-flex items-center justify-center gap-2 text-sm font-bold ${
                    toolMode === 'pen'
                      ? 'bg-[#0284C7] border-[#0284C7] text-white'
                      : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#0F172A]'
                  }`}
                >
                  <PenTool className="w-4 h-4" />
                  Crayon
                </button>
                <button
                  type="button"
                  onClick={() => setToolMode('eraser')}
                  className={`min-h-[46px] px-3 rounded-xl border inline-flex items-center justify-center gap-2 text-sm font-bold ${
                    toolMode === 'eraser'
                      ? 'bg-[#0F172A] border-[#0F172A] text-white'
                      : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#0F172A]'
                  }`}
                >
                  <Eraser className="w-4 h-4" />
                  Gomme
                </button>
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={strokes.length === 0}
                  className="min-h-[46px] px-3 rounded-xl border border-[#CBD5E1] bg-white disabled:opacity-45 inline-flex items-center justify-center gap-2 text-sm font-bold text-[#0F172A]"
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
                  className="min-h-[46px] px-3 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#FEF2F2] hover:text-[#B91C1C] disabled:opacity-45 inline-flex items-center justify-center gap-2 text-sm font-bold text-[#0F172A]"
                >
                  <Trash2 className="w-4 h-4" />
                  Effacer
                </button>
              </div>

              {finishedRewarded ? (
                <div className="p-3 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] flex items-center gap-2 text-sm font-bold text-[#065F46]">
                  <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0" />
                  <span>Bravo ! +2 étoiles ajoutées.</span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleFinishDrawing}
                  disabled={strokes.length === 0}
                  className="w-full min-h-[50px] px-4 rounded-xl bg-[#059669] hover:bg-[#047857] disabled:opacity-45 text-white text-sm font-bold inline-flex items-center justify-center gap-2"
                >
                  <Star className="w-4 h-4 fill-white" />
                  J’ai fini ! (+2 ★)
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  speakFrenchAudio('inst_draw_animals', { enabled: progress.soundEnabled })
                }
                className="w-full min-h-[44px] px-4 rounded-xl bg-[#E0F2FE] hover:bg-[#BAE6FD] text-[#0369A1] text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <Volume2 className="w-4 h-4 shrink-0" />
                <span>Écouter la consigne</span>
              </button>
            </div>
          )}

          {openPanel === 'animal' && (
            <div className="space-y-4">
              <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xl font-bold text-[#0F172A]">
                    {currentAnimal.french}
                  </div>
                  <div className="text-xs font-medium text-[#64748B]">
                    {currentAnimal.translit}
                  </div>
                </div>
                <div className="font-arabic text-4xl font-bold text-[#0F172A]" dir="rtl">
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

              <button
                type="button"
                onClick={() =>
                  speakArabicText(currentAnimal.arabicWord, {
                    enabled: progress.soundEnabled,
                    style: 'word',
                  })
                }
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-bold inline-flex items-center justify-center gap-2"
              >
                <Volume2 className="w-5 h-5" />
                Écouter « {currentAnimal.french} »
              </button>

              <button
                type="button"
                onClick={handleNextAnimal}
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#EEF2F6] hover:bg-[#E2E8F0] text-[#0F172A] text-sm font-bold inline-flex items-center justify-center gap-2"
              >
                <RefreshCw className="w-4 h-4 text-[#0284C7]" />
                Autre modèle ({(animalIdx % animalsForLetter.length) + 1}/{animalsForLetter.length})
              </button>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => selectLetterByIndex(letterIdx - 1)}
                  className="min-h-[46px] px-3 rounded-xl bg-white border border-[#CBD5E1] text-xs font-bold text-[#0F172A] inline-flex items-center justify-center gap-1"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Précédente
                </button>
                <button
                  type="button"
                  onClick={() => selectLetterByIndex(letterIdx + 1)}
                  className="min-h-[46px] px-3 rounded-xl bg-white border border-[#CBD5E1] text-xs font-bold text-[#0F172A] inline-flex items-center justify-center gap-1"
                >
                  Suivante
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {openPanel === 'letters' && (
            <LetterPickerGrid
              selectedId={selectedLetter.id}
              completedIds={progress.masteredLetterIds}
              onSelect={(_, idx) => selectLetterByIndex(idx, true)}
            />
          )}
        </div>
      </SlidingPanel>
    </ActivityStage>
  );
};
